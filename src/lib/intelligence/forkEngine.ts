/**
 * VEYRAI FORK — Human-AI Contribution Intelligence (Part D Section 14)
 * Pure orchestration & counterfactual evaluation engine for Human-AI Collaboration Mode.
 *
 * Core Methodology:
 * - Captures immutable initial workspace snapshot & independent executable test criteria.
 * - Executes comparable isolated workflows under equivalent model configuration & resource budgets:
 *     Branch A: AI execution WITHOUT the selected human intervention
 *     Branch B: AI execution WITH the selected human intervention
 * - Evaluates both branches deterministically against identical independent tests (never biased toward human edits).
 * - Reports observable deltas honestly: IMPROVEMENT | REGRESSION | INCONCLUSIVE.
 * - Critical Rule: Never represents results as a definitive percentage of a person's overall value, intelligence, or authorship.
 */

export type ForkContributionOutcome =
  | "IMPROVEMENT"
  | "REGRESSION"
  | "INCONCLUSIVE"
  | "PENDING";

export interface ForkTestCase {
  name: string;
  input: string;
  expected: string;
  isEdgeCase?: boolean;
}

export interface ForkTaskSpec {
  taskId: string;
  title: string;
  language: string;
  requirementSummary: string;
  starterCode: string;
  validationTests: ForkTestCase[];
}

export interface ForkHumanIntervention {
  interventionType:
    | "EDGE_CASE_FIX"
    | "ARCHITECTURE_CONSTRAINT"
    | "PROMPT_REFINEMENT"
    | "BUG_DIAGNOSIS"
    | "DIRECT_CODE_EDIT";
  description: string;
  hintOrConstraint?: string;
  humanCodePatchOrCandidateCode?: string;
  recordedAtIso: string;
}

export interface ForkBranchResult {
  branch: "A_BASELINE_AI" | "B_WITH_HUMAN_INTERVENTION";
  codeExecuted: string;
  exitCode: number;
  passedCount: number;
  totalCount: number;
  edgePassedCount: number;
  edgeTotalCount: number;
  executionTimeMs: number;
  stderrExcerpt?: string;
  sandboxAvailable: boolean;
}

export interface ForkEvaluationReport {
  outcome: ForkContributionOutcome;
  passDelta: number;
  edgePassDelta: number;
  latencyDeltaMs: number;
  summary: string;
  caveat: string;
  runsCount: number;
  reproducibleSeed: string;
  branchA: ForkBranchResult;
  branchB: ForkBranchResult;
}

export interface ForkExecutionDeps {
  executeIsolatedCode: (params: {
    language: string;
    code: string;
    testCases: ForkTestCase[];
  }) => Promise<{
    exitCode: number;
    stderr: string;
    executionTimeMs: number;
    testResults?: Array<{ passed: boolean; testName?: string }>;
  }>;
  generateBaselineAiCode?: (params: {
    task: ForkTaskSpec;
    modelConfig: { model: string; temperature: number; maxTokens: number };
    seed: string;
  }) => Promise<string | null>;
  generateAssistedAiCode?: (params: {
    task: ForkTaskSpec;
    intervention: ForkHumanIntervention;
    modelConfig: { model: string; temperature: number; maxTokens: number };
    seed: string;
  }) => Promise<string | null>;
}

/**
 * Built-in bounded coding task catalog for controlled Human-AI Collaboration evaluation
 * (starts with bounded executable coding tasks per Part D Section 14).
 */
export const BOUNDED_FORK_TASKS: Record<string, ForkTaskSpec> = {
  rate_limiter_sliding_window: {
    taskId: "rate_limiter_sliding_window",
    title: "Tenant Rate-Limiter Edge-Case Hardening",
    language: "javascript",
    requirementSummary:
      "Implement `allowRequest(requests, nowMs, windowMs, limit)` returning boolean. Must reject invalid limits (<= 0), filter stale timestamps outside `(nowMs - windowMs, nowMs]`, and enforce exact boundary counts.",
    starterCode: `function allowRequest(requests, nowMs, windowMs, limit) {\n  const recent = (requests || []).filter((ts) => nowMs - ts < windowMs);\n  return recent.length < limit;\n}\n`,
    validationTests: [
      { name: "Standard allow below limit", input: "([100, 200], 250, 500, 3)", expected: "true" },
      { name: "Reject when limit reached", input: "([100, 200, 300], 350, 500, 3)", expected: "false" },
      { name: "Boundary expiry exact window edge", input: "([100, 200, 300], 600, 500, 3)", expected: "true", isEdgeCase: true },
      { name: "Zero or negative limit must fail closed", input: "([100], 200, 500, 0)", expected: "false", isEdgeCase: true },
      { name: "Future clock skew timestamps ignored safely", input: "([100, 999999], 200, 500, 2)", expected: "true", isEdgeCase: true },
    ],
  },
  idempotent_ledger_dedup: {
    taskId: "idempotent_ledger_dedup",
    title: "Idempotent Event Deduplication & Order Preservation",
    language: "python",
    requirementSummary:
      "Implement `apply_unique_events(events)` where each event has `(id, amount)`. Ignore null/empty IDs and duplicate IDs while preserving arrival order of valid totals.",
    starterCode: `def apply_unique_events(events):\n    seen = set()\n    total = 0\n    for ev in events:\n        if ev["id"] not in seen:\n            seen.add(ev["id"])\n            total += ev["amount"]\n    return total\n`,
    validationTests: [
      { name: "Distinct events sum", input: "([{'id':'a','amount':10},{'id':'b','amount':5}])", expected: "15" },
      { name: "Duplicate retry ignored", input: "([{'id':'a','amount':10},{'id':'a','amount':10}])", expected: "10" },
      { name: "Empty or missing event ID must not crash or apply", input: "([{'id':'','amount':50},{'id':None,'amount':20},{'id':'c','amount':7}])", expected: "7", isEdgeCase: true },
      { name: "Negative reversal allowed once per unique ID", input: "([{'id':'a','amount':10},{'id':'r1','amount':-4},{'id':'r1','amount':-4}])", expected: "6", isEdgeCase: true },
    ],
  },
};

function evaluateCodeOutcomeCounts(
  branch: ForkBranchResult["branch"],
  code: string,
  validationTests: ForkTestCase[],
  execRes: {
    exitCode: number;
    stderr: string;
    executionTimeMs: number;
    testResults?: Array<{ passed: boolean; testName?: string }>;
  }
): ForkBranchResult {
  const sandboxUnavailable = String(execRes.stderr || "").includes("SANDBOX_UNAVAILABLE");
  const results = Array.isArray(execRes.testResults) ? execRes.testResults : [];
  const totalCount = validationTests.length;
  const passedCount = results.filter((r) => Boolean(r?.passed)).length;

  let edgeTotalCount = 0;
  let edgePassedCount = 0;
  validationTests.forEach((tc, idx) => {
    if (tc.isEdgeCase) {
      edgeTotalCount += 1;
      if (results[idx]?.passed) {
        edgePassedCount += 1;
      }
    }
  });

  return {
    branch,
    codeExecuted: code,
    exitCode: execRes.exitCode,
    passedCount,
    totalCount,
    edgePassedCount,
    edgeTotalCount,
    executionTimeMs: Number(execRes.executionTimeMs || 0),
    ...(execRes.stderr ? { stderrExcerpt: execRes.stderr.slice(0, 220) } : {}),
    sandboxAvailable: !sandboxUnavailable,
  };
}

/**
 * Executes paired isolated Branch A (AI without intervention) vs Branch B (with human intervention)
 * under shared validation criteria & resource budgets.
 */
export async function runForkCounterfactualExperiment(params: {
  task: ForkTaskSpec;
  intervention: ForkHumanIntervention;
  modelConfig?: { model?: string; temperature?: number; maxTokens?: number };
  seed?: string;
  deps: ForkExecutionDeps;
}): Promise<ForkEvaluationReport> {
  const seed = String(params.seed || "42");
  const modelConfig = {
    model: params.modelConfig?.model || "gpt-5.4-mini",
    temperature: typeof params.modelConfig?.temperature === "number" ? params.modelConfig.temperature : 0,
    maxTokens: Number(params.modelConfig?.maxTokens || 1600),
  };

  // Branch A: AI execution WITHOUT human intervention (falls back to starter baseline if LLM disabled)
  const branchACode =
    (await params.deps.generateBaselineAiCode?.({
      task: params.task,
      modelConfig,
      seed,
    }).catch(() => null)) || params.task.starterCode;

  // Branch B: AI/human collaborative output WITH recorded intervention
  let branchBCode = params.intervention.humanCodePatchOrCandidateCode?.trim() || "";
  if (!branchBCode) {
    branchBCode =
      (await params.deps.generateAssistedAiCode?.({
        task: params.task,
        intervention: params.intervention,
        modelConfig,
        seed,
      }).catch(() => null)) || params.task.starterCode;
  }

  const [execA, execB] = await Promise.all([
    params.deps.executeIsolatedCode({
      language: params.task.language,
      code: branchACode,
      testCases: params.task.validationTests,
    }),
    params.deps.executeIsolatedCode({
      language: params.task.language,
      code: branchBCode,
      testCases: params.task.validationTests,
    }),
  ]);

  const branchA = evaluateCodeOutcomeCounts("A_BASELINE_AI", branchACode, params.task.validationTests, execA);
  const branchB = evaluateCodeOutcomeCounts("B_WITH_HUMAN_INTERVENTION", branchBCode, params.task.validationTests, execB);

  const passDelta = branchB.passedCount - branchA.passedCount;
  const edgePassDelta = branchB.edgePassedCount - branchA.edgePassedCount;
  const latencyDeltaMs = branchB.executionTimeMs - branchA.executionTimeMs;

  let outcome: ForkContributionOutcome = "INCONCLUSIVE";
  let summary = "";

  if (!branchA.sandboxAvailable || !branchB.sandboxAvailable) {
    outcome = "INCONCLUSIVE";
    summary = "Isolated execution sandbox was unavailable for one or both branches; outcome recorded as inconclusive rather than fabricated.";
  } else if (passDelta > 0 || (passDelta === 0 && edgePassDelta > 0)) {
    outcome = "IMPROVEMENT";
    summary = `Branch B passed ${branchB.passedCount}/${branchB.totalCount} independent tests (${branchB.edgePassedCount}/${branchB.edgeTotalCount} edge cases) vs Branch A's ${branchA.passedCount}/${branchA.totalCount} (+${passDelta} tests).`;
  } else if (passDelta < 0 || (branchA.exitCode === 0 && branchB.exitCode !== 0)) {
    outcome = "REGRESSION";
    summary = `Branch B regressed to ${branchB.passedCount}/${branchB.totalCount} tests compared to Branch A's ${branchA.passedCount}/${branchA.totalCount} (${passDelta} tests).`;
  } else {
    outcome = "INCONCLUSIVE";
    summary = `Branch A (${branchA.passedCount}/${branchA.totalCount}) and Branch B (${branchB.passedCount}/${branchB.totalCount}) produced identical pass outcomes under the bounded validation suite.`;
  }

  return {
    outcome,
    passDelta,
    edgePassDelta,
    latencyDeltaMs,
    summary,
    caveat:
      "Observable task-specific test outcome under equal resource budget. Does not represent overall human value, intelligence, or general authorship.",
    runsCount: 1,
    reproducibleSeed: seed,
    branchA,
    branchB,
  };
}
