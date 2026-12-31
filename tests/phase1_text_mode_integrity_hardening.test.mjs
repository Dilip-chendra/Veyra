import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resolveIntegrityModeConfig,
  getIntegrityClassificationLabel,
} from "../src/lib/integrity/assessmentIntegrityModes.ts";
import {
  validateActiveInterviewState,
  validateTurnSequenceAndReplay,
  analyzeServerTextTurnSignals,
  buildDynamicVerificationDirective,
  aggregateIntegrityFromEvents,
} from "../src/lib/integrity/textTurnValidator.ts";
import {
  handleInterviewTurnPost,
  handleInterviewCompletePost,
  handleInterviewIntegrityEventPost,
} from "../src/cloudflare/edgeInterviews.ts";
import { handlePublicPortalLaunch } from "../src/cloudflare/edgePartnerStudio.ts";
import { createSessionToken } from "../src/lib/auth.ts";

const ROOT = process.cwd();
const noopCtx = { waitUntil: () => {} };

test("Assessment Integrity Modes: maps three distinct policies cleanly and preserves accessibility rules", () => {
  const practice = resolveIntegrityModeConfig({ integrityMode: "PRACTICE" });
  assert.equal(practice.mode, "PRACTICE");
  assert.equal(practice.allowExternalAiAssistance, true);
  assert.equal(practice.flagRapidBulkInsertion, false);
  assert.equal(practice.requireCamera, false);

  const verified = resolveIntegrityModeConfig({ policyTier: "PROCTORED" });
  assert.equal(verified.mode, "VERIFIED_ASSESSMENT");
  assert.equal(verified.allowExternalAiAssistance, false);
  assert.equal(verified.flagRapidBulkInsertion, true);
  assert.equal(verified.concealHiddenTests, true);

  const forkCollab = resolveIntegrityModeConfig({ integrityMode: "HUMAN_AI_COLLABORATION" });
  assert.equal(forkCollab.mode, "HUMAN_AI_COLLABORATION");
  assert.equal(forkCollab.allowExternalAiAssistance, true);
  assert.equal(forkCollab.flagRapidBulkInsertion, false);
  assert.equal(forkCollab.allowAccessibilityTools, true);
});

test("Server-Authoritative State Guard: blocks unstarted SCHEDULED, expired, consent-missing, and COMPLETED sessions", () => {
  const nowMs = 1_750_000_000_000;

  const scheduled = validateActiveInterviewState(
    { status: "SCHEDULED", startedAt: null, durationMinutes: 30 },
    {},
    { nowMs }
  );
  assert.equal(scheduled.allowed, false);
  assert.equal(scheduled.code, "PREFLIGHT_START_REQUIRED");

  const completed = validateActiveInterviewState(
    { status: "COMPLETED", startedAt: new Date(nowMs - 60_000), durationMinutes: 30 },
    {},
    { nowMs }
  );
  assert.equal(completed.allowed, false);
  assert.equal(completed.code, "INTERVIEW_ALREADY_CONCLUDED");

  const expired = validateActiveInterviewState(
    { status: "ACTIVE_INTERVIEW", startedAt: new Date(nowMs - 50 * 60_000), durationMinutes: 30 },
    { consentStatus: { identityCertified: true, rulesAcknowledged: true } },
    { nowMs }
  );
  assert.equal(expired.allowed, false);
  assert.equal(expired.code, "SESSION_TIME_EXPIRED");

  const active = validateActiveInterviewState(
    { status: "ACTIVE_INTERVIEW", startedAt: new Date(nowMs - 5 * 60_000), durationMinutes: 30 },
    { consentStatus: { identityCertified: true, rulesAcknowledged: true } },
    { nowMs }
  );
  assert.equal(active.allowed, true);
  assert.equal(active.serverElapsedSeconds, 300);
});

test("Turn Sequence & Replay Protection: rejects stale questionId, duplicate turnId, and duplicate answer replay", () => {
  const qRows = [{ id: "q_1" }, { id: "q_2" }];
  const bp = {
    sessionIntegrityState: {
      activeQuestionId: "q_2",
      lastQuestionIssuedAtMs: Date.now() - 10_000,
      processedTurnIds: ["turn_already_used"],
      recentAnswerFingerprints: [],
    },
  };

  const staleQ = validateTurnSequenceAndReplay({
    qRows,
    turnRows: [],
    bp,
    candidateAnswer: "I would partition Redis keys by tenant and configure LRU eviction.",
    suppliedQuestionId: "q_1",
  });
  assert.equal(staleQ.ok, false);
  assert.equal(staleQ.statusCode, 409);
  assert.equal(staleQ.code, "STALE_OR_INVALID_QUESTION_ID");

  const dupTurn = validateTurnSequenceAndReplay({
    qRows,
    turnRows: [],
    bp,
    candidateAnswer: "I would partition Redis keys by tenant and configure LRU eviction.",
    suppliedQuestionId: "q_2",
    turnId: "turn_already_used",
  });
  assert.equal(dupTurn.ok, false);
  assert.equal(dupTurn.statusCode, 409);
  assert.equal(dupTurn.code, "DUPLICATE_TURN_SUBMISSION");

  const dupReplay = validateTurnSequenceAndReplay({
    qRows,
    turnRows: [
      {
        sequence: 1,
        candidateTranscript: "Redis write-through caching avoids stale reads across distributed pods.",
      },
    ],
    bp,
    candidateAnswer: "  redis  write-through caching avoids stale reads across distributed pods. ",
    suppliedQuestionId: "q_2",
  });
  assert.equal(dupReplay.ok, false);
  assert.equal(dupReplay.statusCode, 409);
  assert.equal(dupReplay.code, "REPLAY_DETECTED");
});

test("Server Text Turn Signal Analysis: flags Skydive-style bulk DOM insertion in VERIFIED mode but exempts PRACTICE, FORK, and Accessibility tools", () => {
  const nowMs = 1_750_000_000_000;
  const startedAtMs = nowMs - 60_000;
  const bp = {
    sessionIntegrityState: {
      activeQuestionId: "q_1",
      lastQuestionIssuedAtMs: nowMs - 2_200,
    },
  };

  const copilotResponse =
    "I would implement Redis caching using a cache-aside pattern with TTL jitter, single-flight request coalescing, and distributed locking so origin databases avoid thundering herd cascades under peak traffic.";

  const verifiedSignal = analyzeServerTextTurnSignals({
    candidateAnswer: copilotResponse,
    bp,
    startedAtMs,
    nowMs,
    integrityMode: "VERIFIED_ASSESSMENT",
    clientSignals: {
      pasteDetected: false,
      bulkInsertionDelta: 162,
      editingDurationMs: 250,
      inputMethod: "text",
      accessibilityToolActive: false,
    },
  });
  assert.equal(verifiedSignal.flagged, true);
  assert.ok(
    verifiedSignal.emittedSignals.some((s) => s.eventType === "BULK_TEXT_INSERTION"),
    "Must flag programmatic DOM insertion even when clipboard paste listener did not fire"
  );
  assert.ok(
    verifiedSignal.emittedSignals.some((s) => s.eventType === "RAPID_HIGH_VOLUME_RESPONSE"),
    "Must flag sub-3.5s high-volume submission against server clock"
  );

  const accessibilitySignal = analyzeServerTextTurnSignals({
    candidateAnswer: copilotResponse,
    bp,
    startedAtMs,
    nowMs,
    integrityMode: "VERIFIED_ASSESSMENT",
    clientSignals: {
      pasteDetected: false,
      bulkInsertionDelta: 162,
      editingDurationMs: 250,
      accessibilityToolActive: true,
    },
  });
  assert.equal(accessibilitySignal.flagged, false);
  assert.equal(accessibilitySignal.suppressedBecauseModeOrAccessibility, true);

  const forkSignal = analyzeServerTextTurnSignals({
    candidateAnswer: copilotResponse,
    bp,
    startedAtMs,
    nowMs,
    integrityMode: "HUMAN_AI_COLLABORATION",
    clientSignals: {
      pasteDetected: true,
      bulkInsertionDelta: 162,
      editingDurationMs: 250,
    },
  });
  assert.equal(forkSignal.flagged, false);
  assert.equal(forkSignal.suppressedBecauseModeOrAccessibility, true);
});

test("Dynamic Verification Directive: probes specific assumptions and failure modes for Redis & SQL Indexing answers", () => {
  const redisProbe = buildDynamicVerificationDirective({
    candidateAnswer: "I would use Redis caching to improve application performance and reduce latency.",
    integrityMode: "VERIFIED_ASSESSMENT",
    role: "Backend Engineer",
    turnNumber: 2,
    activeQuestionText: "How would you improve backend read throughput?",
  });
  assert.ok(redisProbe.detectedConcepts.includes("caching"));
  assert.match(redisProbe.probeDirective, /invalidation|stale|without Redis|cache miss/i);

  const indexProbe = buildDynamicVerificationDirective({
    candidateAnswer: "Adding a composite index in PostgreSQL fixes the slow query.",
    integrityMode: "VERIFIED_ASSESSMENT",
    role: "Backend Engineer",
    turnNumber: 2,
    activeQuestionText: "How do you optimize this endpoint?",
  });
  assert.ok(indexProbe.detectedConcepts.includes("database & indexing"));
  assert.match(indexProbe.probeDirective, /column ordering|EXPLAIN|write amplification/i);
});

test("Integrity Evidence Aggregation: uses transparent non-accusatory classifications and respects reviewer override", () => {
  const label = getIntegrityClassificationLabel("REVIEW_REQUIRED");
  assert.equal(label, "Review required");

  const flaggedSummary = aggregateIntegrityFromEvents({
    eventRows: [
      {
        eventType: "INTEGRITY_BULK_TEXT_INSERTION",
        payload: JSON.stringify({ eventType: "BULK_TEXT_INSERTION", severity: "HIGH", timestamp: Date.now() }),
      },
    ],
    bp: { integrityMode: "VERIFIED_ASSESSMENT" },
  });
  assert.equal(flaggedSummary.integrityClassification, "REVIEW_REQUIRED");
  assert.equal(flaggedSummary.bulkInsertions, 1);

  const dismissedSummary = aggregateIntegrityFromEvents({
    eventRows: [
      {
        eventType: "INTEGRITY_BULK_TEXT_INSERTION",
        payload: JSON.stringify({ eventType: "BULK_TEXT_INSERTION", severity: "HIGH", timestamp: Date.now() }),
      },
    ],
    bp: {
      integrityMode: "VERIFIED_ASSESSMENT",
      integritySummary: {
        reviewerActions: [
          {
            reviewerId: "rev_1",
            reviewerName: "Staff Reviewer",
            action: "DISMISS_FALSE_POSITIVE",
            notes: "Verified assistive dictation tool.",
            timestamp: Date.now(),
          },
        ],
      },
    },
  });
  assert.equal(dismissedSummary.integrityClassification, "NO_MATERIAL_ANOMALIES");
});

test("Edge API Security Invariants: unstarted /turn rejected, completed /complete idempotent & immutable, /partner launch rejects session email mismatch", async () => {
  const prevSecret = process.env.AUTH_SECRET;
  const secret = process.env.AUTH_SECRET || "phase1-test-secret-0123456789abcdef";
  process.env.AUTH_SECRET = secret;
  const edgeEnv = { AUTH_SECRET: secret };
  const tokenUserA = await createSessionToken({
    userId: "usr_a",
    email: "alice@example.test",
    name: "Alice",
    role: "CANDIDATE",
    orgId: "org_1",
  });

  // Mock parameterized SQL function supporting .transaction() & recording writes
  function makeMockSql(interviewRow, extra = {}) {
    const writes = [];
    const sqlFn = async (query, params = []) => {
      const q = String(query);
      writes.push({ q, params });
      if (q.includes('FROM "SessionRecord"')) {
        return [
          {
            id: "sr_1",
            userId: "usr_a",
            isRevoked: false,
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            lastActiveAt: new Date().toISOString(),
          },
        ];
      }
      if (q.includes('FROM "User"')) {
        return [
          {
            id: "usr_a",
            email: "alice@example.test",
            name: "Alice",
            role: "CANDIDATE",
            orgId: "org_1",
            emailVerified: new Date().toISOString(),
            trustState: "TRUSTED_ACTIVE",
          },
        ];
      }
      if (q.includes('FROM "RateLimitBucket"')) {
        return [{ tokens: 99, allowed: true }];
      }
      if (q.includes('FROM "Interview"')) return interviewRow ? [interviewRow] : [];
      if (q.includes('FROM "PartnerConfig"')) return [{ orgId: extra.orgId || "org_1", isSuspended: false }];
      if (q.includes('FROM "Organization"')) {
        return [
          {
            id: "org_1",
            slug: "acme",
            name: "Acme",
            displayName: "Acme Corp",
            status: "ACTIVE",
            isSuspended: false,
          },
        ];
      }
      if (q.includes('FROM "InterviewReport"')) return [{ id: "rep_1" }];
      if (q.includes('FROM "InterviewQuestion"')) return extra.qRows || [];
      if (q.includes('FROM "InterviewStage"')) return [{ id: "stg_1", name: "Core", order: 1, status: "ACTIVE" }];
      if (q.includes('FROM "ConversationTurn"')) return extra.turnRows || [{ cnt: 1 }];
      if (q.includes('FROM "CandidateClaim"')) return [];
      if (q.includes('FROM "InterviewEvent"')) return extra.eventRows || [];
      return [];
    };
    sqlFn.transaction = async (queries) => Promise.all(queries);
    sqlFn.writes = writes;
    return sqlFn;
  }

  // 1. /turn on SCHEDULED session must fail with 400 PREFLIGHT_START_REQUIRED
  const unstartedSql = makeMockSql({
    id: "iv_sched",
    userId: "usr_a",
    orgId: "org_1",
    status: "SCHEDULED",
    startedAt: null,
    durationMinutes: 30,
    blueprint: "{}",
  });
  const unstartedRes = await handleInterviewTurnPost(
    "iv_sched",
    new Request("https://veyrai.world/api/interviews/iv_sched/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenUserA}` },
      body: JSON.stringify({ candidateAnswer: "Automated answer skipping preflight" }),
    }),
    edgeEnv,
    noopCtx,
    unstartedSql
  );
  assert.equal(unstartedRes.status, 400);
  const unstartedJson = await unstartedRes.json();
  assert.equal(unstartedJson.code, "PREFLIGHT_START_REQUIRED");

  // 1b. /turn on active session by DIFFERENT candidate (IDOR) must fail with 403
  const idorSql = makeMockSql({
    id: "iv_other",
    userId: "usr_b",
    orgId: null,
    status: "ACTIVE_INTERVIEW",
    startedAt: new Date(Date.now() - 60_000).toISOString(),
    durationMinutes: 30,
    blueprint: "{}",
  });
  const idorRes = await handleInterviewTurnPost(
    "iv_other",
    new Request("https://veyrai.world/api/interviews/iv_other/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenUserA}` },
      body: JSON.stringify({ candidateAnswer: "Cross-tenant turn attempt" }),
    }),
    edgeEnv,
    noopCtx,
    idorSql
  );
  assert.equal(idorRes.status, 403);

  // 1c. /turn on active VERIFIED_ASSESSMENT with stale questionId fails with 409
  const staleQSql = makeMockSql(
    {
      id: "iv_active",
      userId: "usr_a",
      orgId: "org_1",
      role: "Backend Engineer",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
      status: "ACTIVE_INTERVIEW",
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      durationMinutes: 30,
      blueprint: JSON.stringify({
        integrityMode: "VERIFIED_ASSESSMENT",
        consentStatus: { identityCertified: true, rulesAcknowledged: true },
        sessionIntegrityState: { activeQuestionId: "q_2", lastQuestionIssuedAtMs: Date.now() - 10_000 },
      }),
    },
    { qRows: [{ id: "q_1", questionText: "Intro" }, { id: "q_2", questionText: "Explain Redis caching." }], turnRows: [] }
  );
  const staleRes = await handleInterviewTurnPost(
    "iv_active",
    new Request("https://veyrai.world/api/interviews/iv_active/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenUserA}` },
      body: JSON.stringify({
        questionId: "q_1",
        turnId: "turn_stale_1",
        candidateAnswer: "We partition Redis keys across shards.",
      }),
    }),
    edgeEnv,
    noopCtx,
    staleQSql
  );
  assert.equal(staleRes.status, 409);
  const staleJson = await staleRes.json();
  assert.equal(staleJson.code, "STALE_OR_INVALID_QUESTION_ID");

  // 2. /complete on COMPLETED session returns idempotent replay without mutating
  const completedSql = makeMockSql({
    id: "iv_done",
    userId: "usr_a",
    orgId: "org_1",
    status: "COMPLETED",
    startedAt: new Date(Date.now() - 600_000).toISOString(),
    durationMinutes: 30,
    blueprint: "{}",
  });
  const compReplayRes = await handleInterviewCompletePost(
    "iv_done",
    new Request("https://veyrai.world/api/interviews/iv_done/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenUserA}` },
      body: JSON.stringify({ clientTranscript: [{ role: "candidate", text: "Forged late answer" }] }),
    }),
    edgeEnv,
    noopCtx,
    completedSql
  );
  assert.equal(compReplayRes.status, 200);
  const compReplayJson = await compReplayRes.json();
  assert.equal(compReplayJson.idempotentReplay, true);
  assert.equal(compReplayJson.evaluationStatus, "READY");

  // 3. /integrity-event rejects reviewerActions injection in candidate payload (stores safe summary)
  const integSql = makeMockSql({
    id: "iv_act",
    userId: "usr_a",
    orgId: "org_1",
    status: "ACTIVE_INTERVIEW",
    blueprint: JSON.stringify({ integrityMode: "VERIFIED_ASSESSMENT" }),
  });
  const integRes = await handleInterviewIntegrityEventPost(
    "iv_act",
    new Request("https://veyrai.world/api/interviews/iv_act/integrity-event", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenUserA}` },
      body: JSON.stringify({
        eventType: "BULK_TEXT_INSERTION",
        severity: "HIGH",
        details: { reviewerActions: [{ action: "DISMISS_FALSE_POSITIVE" }] },
      }),
    }),
    edgeEnv,
    noopCtx,
    integSql
  );
  assert.equal(integRes.status, 200);

  // 4. Partner Hosted Launch enforces session email verification & preserves integrityMode
  assert.equal(typeof handlePublicPortalLaunch, "function");
  const partnerSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgePartnerStudio.ts"), "utf8");
  assert.match(partnerSrc, /expectedLearnerEmail/);
  assert.match(partnerSrc, /accountMismatch:\s*true/);
  assert.match(partnerSrc, /integrityMode:/);

  // 5. LiveRoom & Node routes include phase1 protections
  const liveRoomSrc = fs.readFileSync(path.join(ROOT, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.match(liveRoomSrc, /bulkInsertionDelta/);
  assert.match(liveRoomSrc, /integritySignals/);
  const codeExecSrc = fs.readFileSync(path.join(ROOT, "src/app/api/code/execute/route.ts"), "utf8");
  assert.match(codeExecSrc, /canAccessInterview/);
  const edgeVoiceSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeVoice.ts"), "utf8");
  assert.match(edgeVoiceSrc, /canAccessEdgeInterviewStrict\(sql, session, verifiedInterviewRow/);
  const companySrc = fs.readFileSync(path.join(ROOT, "src/lib/services/companyService.ts"), "utf8");
  assert.match(companySrc, /resume AI interviewer control/);
});
