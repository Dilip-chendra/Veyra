/**
 * VEYRAI FORK — Human-AI Contribution Intelligence (Part D Section 14 & Phase 2)
 * Zero-Node-dependency orchestration & counterfactual evaluation engine for Human-AI Collaboration Mode.
 *
 * Core Methodology:
 * - Captures immutable starter workspace snapshot & independent executable test criteria.
 * - Executes comparable isolated workflows under equivalent model configuration & resource budgets:
 *     Branch A: AI execution WITHOUT the candidate's selected intervention/correction
 *     Branch B: AI execution WITH the candidate's selected intervention/correction
 * - Evaluates both branches deterministically against identical independent tests.
 * - Reports observable deltas honestly: IMPROVEMENT | REGRESSION | INCONCLUSIVE | UNAVAILABLE.
 * - If real AI branch execution is unavailable, explicitly reports UNAVAILABLE rather than fabricating results.
 */

import { executeMultiModelIntelligence } from "../ai/multiModelOrchestrator.ts";
import type { AIPolicyRuntime } from "../ai/cartesiaAIGateway.ts";

export type ForkContributionOutcome =
  | "IMPROVEMENT"
  | "REGRESSION"
  | "NO_MATERIAL_CHANGE"
  | "INCONCLUSIVE"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAVAILABLE"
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
    | "BUSINESS_LOGIC_CORRECTION"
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
  provider?: string;
  model?: string;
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
  aiExecutionUsed: boolean;
  aiUnavailableReason?: string;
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
  }) => Promise<{ code: string; provider?: string; model?: string } | string | null>;
  generateAssistedAiCode?: (params: {
    task: ForkTaskSpec;
    intervention: ForkHumanIntervention;
    modelConfig: { model: string; temperature: number; maxTokens: number };
    seed: string;
  }) => Promise<{ code: string; provider?: string; model?: string } | string | null>;
  requireRealAiExecution?: boolean;
}

export const BOUNDED_FORK_TASKS: Record<string, ForkTaskSpec> = {
  revenue_aggregation_cancelled_orders: {
    taskId: "revenue_aggregation_cancelled_orders",
    title: "Net Revenue Calculation & Order Status Filtering",
    language: "javascript",
    requirementSummary:
      "Implement `calculateNetRevenue(orders)` where each order has `{ status, amountCents, taxCents }`. The business logic must exclude CANCELLED and REFUNDED orders, handle missing/negative amounts defensively, and return integer total cents.",
    starterCode: `function calculateNetRevenue(orders) {\n  // Starter draft sums every order subtotal before checking lifecycle state\n  let total = 0;\n  for (const order of orders || []) {\n    total += (order.amountCents || 0);\n  }\n  return total;\n}\n`,
    validationTests: [
      { name: "Completed orders aggregate", input: "[{status:'COMPLETED',amountCents:50000},{status:'COMPLETED',amountCents:45000}]", expected: "95000" },
      { name: "Exclude cancelled orders", input: "[{status:'COMPLETED',amountCents:95000},{status:'CANCELLED',amountCents:25000}]", expected: "95000", isEdgeCase: true },
      { name: "Exclude refunded and voided lowercase orders", input: "[{status:'paid',amountCents:10000},{status:'refunded',amountCents:4000}]", expected: "10000", isEdgeCase: true },
      { name: "Empty or malformed orders array", input: "[]", expected: "0" },
      { name: "Ignore negative malformed line items", input: "[{status:'COMPLETED',amountCents:3000},{status:'COMPLETED',amountCents:-500}]", expected: "3000", isEdgeCase: true },
    ],
  },
  rate_limiter_sliding_window: {
    taskId: "rate_limiter_sliding_window",
    title: "Tenant Rate-Limiter Edge-Case Hardening",
    language: "javascript",
    requirementSummary:
      "Implement `allowRequest(requests, nowMs, windowMs, limit)` returning boolean. Must reject invalid limits (<= 0), filter stale timestamps outside `(nowMs - windowMs, nowMs]` (ignoring future clock-skew timestamps > nowMs), and enforce exact boundary counts.",
    starterCode: `function allowRequest(requests, nowMs, windowMs, limit) {\n  const recent = (requests || []).filter((ts) => nowMs - ts < windowMs);\n  return recent.length < limit;\n}\n`,
    validationTests: [
      { name: "Standard allow below limit", input: "[100, 200], 250, 500, 3", expected: "true" },
      { name: "Reject when limit reached", input: "[100, 200, 300], 350, 500, 3", expected: "false" },
      { name: "Boundary expiry exact window edge", input: "[100, 200, 300], 600, 500, 3", expected: "true", isEdgeCase: true },
      { name: "Zero or negative limit must fail closed", input: "[100], 200, 500, 0", expected: "false", isEdgeCase: true },
      { name: "Future clock skew timestamps ignored safely", input: "[100, 999999], 200, 500, 2", expected: "true", isEdgeCase: true },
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
      { name: "Distinct events sum", input: "[{'id':'a','amount':10},{'id':'b','amount':5}]", expected: "15" },
      { name: "Duplicate retry ignored", input: "[{'id':'a','amount':10},{'id':'a','amount':10}]", expected: "10" },
      { name: "Empty or missing event ID must not crash or apply", input: "[{'id':'','amount':50},{'id':None,'amount':20},{'id':'c','amount':7}]", expected: "7", isEdgeCase: true },
      { name: "Negative reversal allowed once per unique ID", input: "[{'id':'a','amount':10},{'id':'r1','amount':-4},{'id':'r1','amount':-4}]", expected: "6", isEdgeCase: true },
    ],
  },
};

export function createRealAiForkGenerators(params: {
  env?: Record<string, string | undefined>;
  policy?: AIPolicyRuntime;
}): {
  generateBaselineAiCode: NonNullable<ForkExecutionDeps["generateBaselineAiCode"]>;
  generateAssistedAiCode: NonNullable<ForkExecutionDeps["generateAssistedAiCode"]>;
} {
  const cleanCodeOutput = (raw: string, starter: string): string | null => {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return null;
    const fenceMatch = trimmed.match(/```(?:javascript|js|python|py|typescript|ts)?\s*\n([\s\S]*?)```/i);
    const extracted = (fenceMatch ? fenceMatch[1] : trimmed).trim();
    if (extracted.length < 15) return null;
    if (extracted === starter.trim()) return starter;
    return extracted;
  };

  return {
    generateBaselineAiCode: async ({ task, modelConfig, seed }) => {
      const res = await executeMultiModelIntelligence({
        taskType: "CODING_GENERATION",
        systemPrompt: `You are an autonomous AI coding agent completing Branch A (Baseline AI WITHOUT human intervention) in a controlled comparison.
Return ONLY valid executable ${task.language} code implementing the exact specification cleanly without markdown explanations.
Pinned seed tag: ${seed}. Keep the exact function signature from starter code.`,
        userPrompt: `Task: ${task.title}
Requirement Specification (identical to Branch B, excluding human intervention): ${task.requirementSummary}
Language: ${task.language}
Starter Code:
${task.starterCode}

Return the completed ${task.language} implementation.`,
        temperature: modelConfig.temperature,
        maxTokens: modelConfig.maxTokens,
        requireJson: false,
        policy: params.policy,
        env: params.env,
      });
      if (!res.ok || !res.content) return null;
      const code = cleanCodeOutput(res.content, task.starterCode);
      return code ? { code, provider: res.provider, model: res.model } : null;
    },
    generateAssistedAiCode: async ({ task, intervention, modelConfig, seed }) => {
      const res = await executeMultiModelIntelligence({
        taskType: "CODING_GENERATION",
        systemPrompt: `You are an autonomous AI coding agent completing Branch B (WITH explicit human engineering intervention) in a controlled comparison under identical budget & seed (${seed}).
Incorporate the human engineer's specific correction accurately into valid executable ${task.language} code. Return ONLY the executable code, preserving the exact function signature.`,
        userPrompt: `Task: ${task.title}
Full Requirement: ${task.requirementSummary}
Language: ${task.language}
Starter Code:
${task.starterCode}

Human Intervention (${intervention.interventionType}):
${intervention.description}
${intervention.hintOrConstraint ? `Additional Constraint: ${intervention.hintOrConstraint}` : ""}

Apply the human intervention carefully and return ONLY the executable ${task.language} implementation.`,
        temperature: modelConfig.temperature,
        maxTokens: modelConfig.maxTokens,
        requireJson: false,
        policy: params.policy,
        env: params.env,
      });
      if (!res.ok || !res.content) return null;
      const code = cleanCodeOutput(res.content, task.starterCode);
      return code ? { code, provider: res.provider, model: res.model } : null;
    },
  };
}

function evaluateCodeOutcomeCounts(
  branch: ForkBranchResult["branch"],
  code: string,
  validationTests: ForkTestCase[],
  execRes: {
    exitCode: number;
    stderr: string;
    executionTimeMs: number;
    testResults?: Array<{ passed: boolean; testName?: string }>;
  },
  meta?: { provider?: string; model?: string }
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
    provider: meta?.provider,
    model: meta?.model,
  };
}

function normalizeGeneratedBranchOutput(
  res: { code: string; provider?: string; model?: string } | string | null | undefined
): { code: string; provider?: string; model?: string } | null {
  if (!res) return null;
  if (typeof res === "string") return res.trim() ? { code: res.trim() } : null;
  return res.code?.trim() ? { code: res.code.trim(), provider: res.provider, model: res.model } : null;
}

/**
 * Executes paired isolated Branch A (AI alone) vs Branch B (Human + AI intervention)
 * under equal model configuration, seed, token budget, and independent test suite.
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
    model: params.modelConfig?.model || "equal-multi-model-budget",
    temperature: typeof params.modelConfig?.temperature === "number" ? params.modelConfig.temperature : 0,
    maxTokens: Number(params.modelConfig?.maxTokens || 1400),
  };

  const [rawA, rawB] = await Promise.all([
    params.deps.generateBaselineAiCode?.({
      task: params.task,
      modelConfig,
      seed,
    }).catch(() => null),
    params.intervention.humanCodePatchOrCandidateCode?.trim() && !params.deps.requireRealAiExecution
      ? Promise.resolve(params.intervention.humanCodePatchOrCandidateCode.trim())
      : params.deps.generateAssistedAiCode?.({
          task: params.task,
          intervention: params.intervention,
          modelConfig,
          seed,
        }).catch(() => null),
  ]);

  const genA = normalizeGeneratedBranchOutput(rawA);
  const genB = normalizeGeneratedBranchOutput(rawB);

  const aiRequired = Boolean(params.deps.requireRealAiExecution);
  if (aiRequired && (!genA || !genB)) {
    return {
      outcome: "UNAVAILABLE",
      passDelta: 0,
      edgePassDelta: 0,
      latencyDeltaMs: 0,
      summary:
        "Genuine AI counterfactual branch execution is currently unavailable (no live AI provider responded under current policy or network). Veyrai FORK refuses to fabricate AI outputs.",
      caveat:
        "Observable task-specific test outcome under equal resource budget. Requires live AI execution for both Branch A and Branch B.",
      runsCount: 0,
      reproducibleSeed: seed,
      aiExecutionUsed: false,
      aiUnavailableReason: !genA && !genB
        ? "BOTH_AI_BRANCHES_UNAVAILABLE"
        : !genA
          ? "BRANCH_A_AI_UNAVAILABLE"
          : "BRANCH_B_AI_UNAVAILABLE",
      branchA: {
        branch: "A_BASELINE_AI",
        codeExecuted: params.task.starterCode,
        exitCode: -1,
        passedCount: 0,
        totalCount: params.task.validationTests.length,
        edgePassedCount: 0,
        edgeTotalCount: params.task.validationTests.filter((t) => t.isEdgeCase).length,
        executionTimeMs: 0,
        sandboxAvailable: false,
      },
      branchB: {
        branch: "B_WITH_HUMAN_INTERVENTION",
        codeExecuted: params.task.starterCode,
        exitCode: -1,
        passedCount: 0,
        totalCount: params.task.validationTests.length,
        edgePassedCount: 0,
        edgeTotalCount: params.task.validationTests.filter((t) => t.isEdgeCase).length,
        executionTimeMs: 0,
        sandboxAvailable: false,
      },
    };
  }

  const branchACode = genA?.code || params.task.starterCode;
  const branchBCode = genB?.code || params.task.starterCode;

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

  const branchA = evaluateCodeOutcomeCounts("A_BASELINE_AI", branchACode, params.task.validationTests, execA, {
    provider: genA?.provider,
    model: genA?.model,
  });
  const branchB = evaluateCodeOutcomeCounts("B_WITH_HUMAN_INTERVENTION", branchBCode, params.task.validationTests, execB, {
    provider: genB?.provider,
    model: genB?.model,
  });

  const passDelta = branchB.passedCount - branchA.passedCount;
  const edgePassDelta = branchB.edgePassedCount - branchA.edgePassedCount;
  const latencyDeltaMs = branchB.executionTimeMs - branchA.executionTimeMs;

  let outcome: ForkContributionOutcome = "INCONCLUSIVE";
  let summary = "";

  if (!branchA.sandboxAvailable || !branchB.sandboxAvailable) {
    outcome = "INCONCLUSIVE";
    summary = "Isolated execution sandbox was unavailable for one or both branches; outcome recorded as inconclusive rather than fabricated.";
  } else if (
    genA?.model &&
    genB?.model &&
    `${genA.provider || ""}::${genA.model}` !== `${genB.provider || ""}::${genB.model}`
  ) {
    outcome = "INCONCLUSIVE";
    summary = `Paired model equivalence could not be maintained across Branch A (${genA.provider}/${genA.model}) and Branch B (${genB.provider}/${genB.model}); result recorded honestly as INCONCLUSIVE.`;
  } else if (passDelta > 0 || (passDelta === 0 && edgePassDelta > 0)) {
    outcome = "IMPROVEMENT";
    summary = `Branch B (Human + AI) passed ${branchB.passedCount}/${branchB.totalCount} independent tests (${branchB.edgePassedCount}/${branchB.edgeTotalCount} edge cases) vs Branch A (Baseline AI) ${branchA.passedCount}/${branchA.totalCount} (+${passDelta} tests).`;
  } else if (passDelta < 0 || (branchA.exitCode === 0 && branchB.exitCode !== 0)) {
    outcome = "REGRESSION";
    summary = `Branch B (Human + AI) regressed to ${branchB.passedCount}/${branchB.totalCount} tests compared to Branch A (Baseline AI) ${branchA.passedCount}/${branchA.totalCount} (${passDelta} tests).`;
  } else {
    outcome = branchACode.trim() === branchBCode.trim() ? "NO_MATERIAL_CHANGE" : "INCONCLUSIVE";
    summary = `Branch A (Baseline AI: ${branchA.passedCount}/${branchA.totalCount}) and Branch B (Human + AI: ${branchB.passedCount}/${branchB.totalCount}) produced identical pass outcomes under the equivalent validation suite.`;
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
    aiExecutionUsed: Boolean(genA && genB),
    branchA,
    branchB,
  };
}
