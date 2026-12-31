import test from "node:test";
import assert from "node:assert/strict";
import {
  applyLongitudinalRecallUpdate,
  evaluateRecallDrillAttempt,
  extractConceptSignalsFromEvidence,
  generateTargetedRecallDrill,
} from "../src/lib/intelligence/recallEngine.ts";
import {
  evaluateShiftResponse,
  generateShiftedScenario,
} from "../src/lib/intelligence/shiftEngine.ts";
import {
  BOUNDED_FORK_TASKS,
  runForkCounterfactualExperiment,
} from "../src/lib/intelligence/forkEngine.ts";
import { resolveVeyraiModuleFlags } from "../src/lib/config/moduleFlags.ts";
import {
  handleForkExperimentsGetOrPost,
  handleIntelligenceFlagsGet,
  handleRecallProfileGet,
  handleShiftScenariosGetOrPost,
} from "../src/cloudflare/edgeIntelligenceSuites.ts";
import { createSessionToken } from "../src/lib/auth.ts";

const noopCtx = { waitUntil: () => {} };

test("Veyrai RECALL: pinpoints exact SQL indexing misunderstanding and updates longitudinal mastery with decay and contradictions", () => {
  const obs = extractConceptSignalsFromEvidence({
    sourceId: "iv_1",
    gaps: [
      {
        area: "Database Indexing",
        reason: "Candidate missed composite index column ordering (leftmost prefix rule) on multi-column queries.",
      },
    ],
  });
  assert.ok(obs.length >= 1);
  assert.equal(obs[0].conceptKey, "database_indexing");
  assert.equal(obs[0].subConcept, "composite_indexes");
  assert.equal(obs[0].outcome, "FAIL");

  const t0 = 1_750_000_000_000;
  // First failure -> STRUGGLING / ISOLATED_SLIP
  const state1 = applyLongitudinalRecallUpdate({
    existing: null,
    observation: obs[0],
    sourceType: "INTERVIEW",
    sourceId: "iv_1",
    nowMs: t0,
  });
  assert.equal(state1.masteryStatus, "STRUGGLING");
  assert.equal(state1.patternClassification, "ISOLATED_SLIP");
  assert.equal(state1.isPrivate, true, "RECALL must remain private by default");

  // Second failure 5 days later -> REPEATED_MISUNDERSTANDING
  const state2 = applyLongitudinalRecallUpdate({
    existing: state1,
    observation: obs[0],
    sourceType: "INTERVIEW",
    sourceId: "iv_2",
    nowMs: t0 + 5 * 86_400_000,
  });
  assert.equal(state2.failureCount, 2);
  assert.equal(state2.patternClassification, "REPEATED_MISUNDERSTANDING");

  // Targeted drill generated specifically for composite_indexes
  const drill = generateTargetedRecallDrill(state2, 7);
  assert.equal(drill.subConcept, "composite_indexes");
  assert.equal(drill.avoidsExactRepetition, true);
  assert.match(drill.task || drill.practicalTask, /composite|column|leftmost/i);

  const passEval = evaluateRecallDrillAttempt({
    drill,
    candidateResponse:
      "We order equality predicates tenant_id and status before the range predicate created_at because the B-tree leftmost prefix requires equality columns first, trading slight insert overhead for fast index range scans.",
  });
  assert.equal(passEval.passed, true);

  // Subsequent mastery contradiction test: Retained state later fails -> CONTESTED
  const retainedState = {
    conceptKey: "database_indexing",
    subConcept: "composite_indexes",
    misunderstandingType: "composite_edge_case",
    masteryStatus: "RETAINED",
    retentionScore: 0.9,
    failureCount: 0,
    successCount: 3,
    contradictionCount: 0,
    lastEvidenceAt: new Date(t0).toISOString(),
    evidenceTimeline: [],
  };
  const contestedState = applyLongitudinalRecallUpdate({
    existing: retainedState,
    observation: obs[0],
    sourceType: "INTERVIEW",
    sourceId: "iv_late",
    nowMs: t0 + 60 * 86_400_000,
  });
  assert.equal(contestedState.masteryStatus, "CONTESTED");
  assert.equal(contestedState.contradictionCount, 1);
  assert.ok(contestedState.decayFactor < 0.5, "60-day stale evidence must apply exponential decay");
});

test("Veyrai SHIFT: transforms e-commerce concurrency experience into unfamiliar domain scenarios and differentiates transfer vs recall", () => {
  const shift = generateShiftedScenario({
    projectName: "ShopEase E-Commerce Platform",
    projectDescription:
      "Built high-traffic e-commerce cart, checkout inventory locking with Postgres transactions, and Redis product caching.",
    projectStack: ["Next.js", "PostgreSQL", "Redis"],
  });

  assert.equal(shift.understoodProject.sourceDomain, "ecommerce_platform");
  assert.notEqual(shift.scenario.transformedDomain, "ecommerce_platform");
  assert.ok(shift.scenario.constraints.length >= 2);
  assert.ok(shift.scenario.adaptiveProbes.length >= 2);

  const adaptive = evaluateShiftResponse({
    scenario: shift.scenario,
    candidateResponse:
      shift.scenario.transformedDomain.includes("hospital")
        ? "Unlike an e-commerce cart, clinical triage equipment and patient procedure room slots require atomic transactions that roll back both locks immediately if confirmation TTL expires before completing across clinic kiosks."
        : "Unlike simple cart items, fulfillment warehouse scanners offline must use partitioned zone quotas and monotonic conflict reconciliation when bursts reconnect after Wi-Fi drops instead of failing the pick.",
  });
  assert.equal(adaptive.verdict, "ADAPTIVE_TRANSFER");
  assert.ok(adaptive.transferScore >= 75);

  const shallow = evaluateShiftResponse({
    scenario: shift.scenario,
    candidateResponse: "Yes, I would just use SQL transactions and Redis in my app like usual.",
  });
  assert.equal(shallow.verdict, "NOT_ASSESSED");
});

test("Veyrai FORK: executes paired isolated Branch A vs Branch B counterfactuals cleanly with honest verdicts", async () => {
  const task = BOUNDED_FORK_TASKS.rate_limiter_sliding_window;

  const mockExec = async ({ code, testCases }) => {
    const handlesZeroLimit = code.includes("limit <= 0");
    const handlesFutureTs = code.includes("ts <= nowMs");
    return {
      exitCode: 0,
      stderr: "",
      executionTimeMs: 42,
      testResults: testCases.map((tc) => {
        if (tc.name.includes("Zero")) return { testName: tc.name, passed: handlesZeroLimit };
        if (tc.name.includes("Future")) return { testName: tc.name, passed: handlesFutureTs };
        return { testName: tc.name, passed: true };
      }),
    };
  };

  // Improvement when Branch B adds zero-limit & clock-skew guards
  const improved = await runForkCounterfactualExperiment({
    task,
    intervention: {
      interventionType: "EDGE_CASE_FIX",
      description: "Reject limit <= 0 and guard future clock-skew timestamps",
      humanCodePatchOrCandidateCode: `function allowRequest(requests, nowMs, windowMs, limit) {\n  if (limit <= 0) return false;\n  const recent = (requests || []).filter((ts) => ts <= nowMs && nowMs - ts < windowMs);\n  return recent.length < limit;\n}\n`,
      recordedAtIso: new Date().toISOString(),
    },
    deps: { executeIsolatedCode: mockExec },
  });
  assert.equal(improved.outcome, "IMPROVEMENT");
  assert.equal(improved.passDelta, 2);
  assert.equal(improved.branchA.passedCount, 3);
  assert.equal(improved.branchB.passedCount, 5);
  assert.match(improved.caveat, /Does not represent overall human value/i);

  // Regression when Branch B breaks existing behavior
  const regressed = await runForkCounterfactualExperiment({
    task,
    intervention: {
      interventionType: "DIRECT_CODE_EDIT",
      description: "Broken revision",
      humanCodePatchOrCandidateCode: "function allowRequest() { return false; }",
      recordedAtIso: new Date().toISOString(),
    },
    deps: {
      executeIsolatedCode: async ({ code, testCases }) => ({
        exitCode: 0,
        stderr: "",
        executionTimeMs: 25,
        testResults: testCases.map((tc) => ({
          testName: tc.name,
          passed: !code.includes("return false; }"),
        })),
      }),
    },
  });
  assert.equal(regressed.outcome, "REGRESSION");
  assert.ok(regressed.passDelta < 0);

  // Sandbox unavailable -> INCONCLUSIVE (never fabricated)
  const unavailable = await runForkCounterfactualExperiment({
    task,
    intervention: {
      interventionType: "EDGE_CASE_FIX",
      description: "Fix boundary",
      humanCodePatchOrCandidateCode: task.starterCode,
      recordedAtIso: new Date().toISOString(),
    },
    deps: {
      executeIsolatedCode: async () => ({
        exitCode: 1,
        stderr: "SANDBOX_UNAVAILABLE",
        executionTimeMs: 10,
      }),
    },
  });
  assert.equal(unavailable.outcome, "INCONCLUSIVE");
});

test("Module Flag Gating & Edge Privacy Isolation: unfinished modules fail closed when disabled and enforce owner privacy when enabled", async () => {
  const prodFlags = resolveVeyraiModuleFlags({
    VEYRAI_MODULE_FLAGS: JSON.stringify({ integrityV2: true, recall: false, shift: false, fork: false }),
  });
  assert.equal(prodFlags.recall, false);
  assert.equal(prodFlags.shift, false);
  assert.equal(prodFlags.fork, false);

  const secret = process.env.AUTH_SECRET || "flag-test-secret-0123456789abcdef";
  process.env.AUTH_SECRET = secret;
  const tokA = await createSessionToken({ userId: "usr_a", email: "alice@example.test", role: "CANDIDATE" }, secret);
  const tokB = await createSessionToken({ userId: "usr_b", email: "bob@example.test", role: "CANDIDATE" }, secret);

  const makeSql = (roleUser = "CANDIDATE") => {
    const fn = async (q) => {
      const s = String(q);
      if (s.includes('FROM "SessionRecord"')) {
        return [{ id: "sr", userId: roleUser === "B" ? "usr_b" : "usr_a", isRevoked: false, expiresAt: new Date(Date.now() + 86400_000).toISOString(), lastActiveAt: new Date().toISOString() }];
      }
      if (s.includes('FROM "User"')) {
        return [{ id: roleUser === "B" ? "usr_b" : "usr_a", email: roleUser === "B" ? "bob@example.test" : "alice@example.test", role: "CANDIDATE", orgId: null, emailVerified: new Date().toISOString(), trustState: "TRUSTED_ACTIVE" }];
      }
      return [];
    };
    fn.transaction = async (items) => Promise.all(items);
    return fn;
  };

  const disabledEnv = {
    AUTH_SECRET: secret,
    VEYRAI_MODULE_FLAGS: JSON.stringify({ integrityV2: true, recall: false, shift: false, fork: false }),
  };

  const flagsRes = await handleIntelligenceFlagsGet(
    new Request("https://veyrai.world/api/intelligence/flags", { headers: { cookie: `veyra_session=${tokA}` } }),
    disabledEnv,
    noopCtx,
    makeSql()
  );
  assert.equal(flagsRes.status, 200);
  const flagsJson = await flagsRes.json();
  assert.equal(flagsJson.flags.recall, false);

  // Disabled endpoints return 403 MODULE_*_DISABLED cleanly
  const [rRes, sRes, fRes] = await Promise.all([
    handleRecallProfileGet(new Request("https://veyrai.world/api/recall/profile", { headers: { cookie: `veyra_session=${tokA}` } }), disabledEnv, noopCtx, makeSql()),
    handleShiftScenariosGetOrPost(new Request("https://veyrai.world/api/shift/scenarios", { headers: { cookie: `veyra_session=${tokA}` } }), disabledEnv, noopCtx, makeSql()),
    handleForkExperimentsGetOrPost(new Request("https://veyrai.world/api/fork/experiments", { headers: { cookie: `veyra_session=${tokA}` } }), disabledEnv, noopCtx, makeSql()),
  ]);
  assert.equal(rRes.status, 403);
  assert.equal(sRes.status, 403);
  assert.equal(fRes.status, 403);

  // Enabled RECALL blocks cross-candidate profile snooping with 403
  const enabledEnv = {
    AUTH_SECRET: secret,
    VEYRAI_MODULE_FLAGS: JSON.stringify({ integrityV2: true, recall: true, shift: true, fork: true }),
  };
  const crossUserRecall = await handleRecallProfileGet(
    new Request("https://veyrai.world/api/recall/profile?userId=usr_a", { headers: { cookie: `veyra_session=${tokB}` } }),
    enabledEnv,
    noopCtx,
    makeSql("B")
  );
  assert.equal(crossUserRecall.status, 403);
});
