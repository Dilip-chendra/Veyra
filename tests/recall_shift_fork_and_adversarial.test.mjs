import test from "node:test";
import assert from "node:assert/strict";
import {
  applyLongitudinalRecallUpdate,
  buildLiveRecallInterviewContext,
  evaluateRecallDrillAttempt,
  extractConceptSignalsFromEvidence,
  generateTargetedRecallDrill,
} from "../src/lib/intelligence/recallEngine.ts";
import {
  evaluateShiftResponse,
  generateDynamicShiftScenarioWithAI,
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
  // First failure -> ONE_TIME_SLIP (DEVELOPING, never prematurely labeled permanent failure)
  const state1 = applyLongitudinalRecallUpdate({
    existing: null,
    observation: obs[0],
    sourceType: "INTERVIEW",
    sourceId: "iv_1",
    observedAtIso: new Date(t0).toISOString(),
  });
  assert.equal(state1.masteryStatus, "DEVELOPING");
  assert.equal(state1.patternClassification, "ONE_TIME_SLIP");
  assert.equal(state1.isPrivate, true, "RECALL must remain private by default");

  // Second failure 5 days later -> REPEATED_MISUNDERSTANDING / STRUGGLING
  const state2 = applyLongitudinalRecallUpdate({
    existing: state1,
    observation: obs[0],
    sourceType: "INTERVIEW",
    sourceId: "iv_2",
    observedAtIso: new Date(t0 + 5 * 86_400_000).toISOString(),
  });
  assert.equal(state2.failureCount, 2);
  assert.equal(state2.masteryStatus, "STRUGGLING");
  assert.equal(state2.patternClassification, "REPEATED_MISUNDERSTANDING");

  // Targeted drill generated specifically for composite_indexes
  const drill = generateTargetedRecallDrill({
    conceptKey: state2.conceptKey,
    subConcept: state2.subConcept,
    misunderstandingType: state2.misunderstandingType,
    failureCount: state2.failureCount,
  });
  assert.equal(drill.subConcept, "composite_indexes");
  assert.equal(drill.avoidsExactRepetition, true);
  assert.match(drill.practicalTask, /composite|column|leftmost/i);

  const passEval = evaluateRecallDrillAttempt({
    conceptKey: state2.conceptKey,
    subConcept: state2.subConcept,
    previousRecord: state2,
    candidateResponse:
      "We order equality predicates tenant_id and status before the range predicate created_at because the B-tree leftmost prefix requires equality columns first, trading slight insert overhead for fast index range scans.",
  });
  assert.equal(passEval.passed, true);
  assert.equal(passEval.updatedRecord.patternClassification, "RECENTLY_IMPROVED");

  // Recursion base case & call stack diagnosis + live interview diagnostic initialization
  const recObs = extractConceptSignalsFromEvidence({
    sourceId: "iv_rec_1",
    gaps: [{ area: "Recursion", reason: "Missed recursive termination base case causing infinite stack depth overflow." }],
  });
  assert.ok(recObs.some((r) => r.conceptKey === "recursion_and_call_stack"));
  const freshDiagnostic = buildLiveRecallInterviewContext({
    records: [],
    role: "Software Engineer",
    isVerifiedHiringSession: false,
  });
  assert.equal(freshDiagnostic.mode, "DIAGNOSTIC_INIT");
  assert.match(freshDiagnostic.directive, /DIAGNOSTIC/i);

  // Subsequent mastery contradiction test: Retained state later fails -> CONTESTED / REQUIRES_REASSESSMENT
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
    observedAtIso: new Date(t0 + 60 * 86_400_000).toISOString(),
  });
  assert.equal(contestedState.masteryStatus, "CONTESTED");
  assert.equal(contestedState.patternClassification, "REQUIRES_REASSESSMENT");
  assert.equal(contestedState.contradictionCount, 1);
  assert.ok(contestedState.decayFactor < 0.5, "60-day elapsed window adjusts descriptive recencyWeight downward");
});

test("Veyrai SHIFT: differentiates projects (E-Commerce vs AI-Business-Builder) and prevents repetitive domain reuse", async () => {
  const shiftEcom = generateShiftedScenario({
    projectName: "ShopEase E-Commerce Platform",
    projectDescription:
      "Built high-traffic e-commerce cart, checkout inventory locking with Postgres transactions, and Redis product caching.",
    projectStack: ["Next.js", "PostgreSQL", "Redis"],
    targetRole: "Backend Developer",
  });

  const shiftAi = generateShiftedScenario({
    projectName: "AI-Business-Builder",
    projectDescription:
      "Autonomous AI-powered business operating system using LangGraph orchestration, FastAPI workers, Playwright browser automation, and Groq/Ollama routing.",
    projectStack: ["Python", "FastAPI", "Playwright", "Next.js"],
    targetRole: "AI Engineer",
    previousTransformedDomains: [shiftEcom.scenario.transformedDomain],
  });

  assert.equal(shiftEcom.understoodProject.sourceDomain, "ecommerce_platform");
  assert.equal(shiftAi.understoodProject.sourceDomain, "ai_agent_orchestration");
  assert.notEqual(shiftAi.scenario.transformedDomain, shiftEcom.scenario.transformedDomain);
  assert.notEqual(shiftAi.scenario.scenarioPrompt, shiftEcom.scenario.scenarioPrompt);
  assert.match(shiftAi.scenario.scenarioPrompt, /AI-Business-Builder|FastAPI|Playwright|orchestrat/i);
  assert.ok(shiftEcom.scenario.constraints.length >= 2);
  assert.ok(shiftAi.scenario.adaptiveProbes.length >= 2);

  const domainPhrase = shiftEcom.scenario.transformedDomain.replace(/_/g, " ");
  const adaptive = evaluateShiftResponse({
    scenario: shiftEcom.scenario,
    candidateResponse: `Unlike my prior app, for ${domainPhrase} (${shiftEcom.scenario.transformedTitle}) I would enforce atomic lock leases with idempotency keys, fencing stale retries via backoff, and bounded queue backpressure as an explicit latency trade-off.`,
  });
  assert.equal(adaptive.verdict, "ADAPTIVE_TRANSFER");
  assert.ok(adaptive.transferScore >= 75);

  const shallow = evaluateShiftResponse({
    scenario: shiftEcom.scenario,
    candidateResponse: "Yes, I always use SQL tables and Redis endpoints in my project like normal.",
  });
  assert.equal(shallow.verdict, "SURFACE_RECALL");

  // Policy-disabled external AI gracefully returns deterministic fallback marked clearly as DETERMINISTIC_FALLBACK
  const noAiShift = await generateDynamicShiftScenarioWithAI({
    bundle: {
      projectName: "AI-Business-Builder",
      projectDescription: "Autonomous workflow orchestration with browser automation and API retries.",
      projectStack: ["Python", "FastAPI", "Playwright"],
      targetRole: "AI Engineer",
    },
    env: {},
    policy: {
      cartesiaOnlyMode: true,
      allowExternalInference: false,
      emergencyKillSwitch: true,
      defaultVoiceModel: "sonic-3.6",
      taskRouting: {},
      approvedExternalProviders: [],
      dailySoftBudgetUsd: 0,
      monthlyHardCapUsd: 0,
    },
  });
  assert.equal(noAiShift.scenario.generationMode, "DETERMINISTIC_FALLBACK");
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

  // Genuine AI execution path required when requireRealAiExecution=true (refuses fabrication when AI unavailable)
  const noAiFork = await runForkCounterfactualExperiment({
    task: BOUNDED_FORK_TASKS.revenue_aggregation_cancelled_orders,
    intervention: {
      interventionType: "BUSINESS_LOGIC_CORRECTION",
      description: "Exclude CANCELLED and REFUNDED statuses from net revenue sum",
      recordedAtIso: new Date().toISOString(),
    },
    deps: {
      requireRealAiExecution: true,
      generateBaselineAiCode: async () => null,
      generateAssistedAiCode: async () => null,
      executeIsolatedCode: mockExec,
    },
  });
  assert.equal(noAiFork.outcome, "UNAVAILABLE");
  assert.match(noAiFork.summary, /unavailable/i);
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
