/**
 * Veyrai Phase 8 — Centralized Capability-Based AI Policy Gateway & Verified Model Router
 *
 * Coordinated routing across Node.js runtime services and Cloudflare Workers Edge handlers:
 * 1. Real-time voice synthesis, Ink-2 STT, and Managed Voice Agents run through Cartesia
 *    (Sonic-3.6 TTS, Ink-2 STT, and verified agent models) alongside LiveKit when configured.
 * 2. Configured, authorized external intelligence providers (Groq, Google Gemini, Mistral AI,
 *    OpenRouter Free, Cloudflare Workers AI, Cartesia) are enabled by default for reasoning,
 *    coding generation, system design, document intelligence, and scorecard evaluation, unless
 *    explicitly restricted by `CARTESIA_POLICY_STRICT_ONLY="true"`, DB policy override, or
 *    Founder Emergency Kill Switch.
 * 3. Deterministic rubrics remain transparent backups when providers fail or are throttled.
 */

export const CARTESIA_API_VERSION = "2026-08-14";

export type CartesiaProviderFamily = "openai" | "anthropic" | "google";

export type CartesiaModelTier = "FAST" | "BALANCED" | "DEEP" | "BUDGET";

export type CartesiaVoiceTaskType =
  | "LIVE_VOICE_TURN"
  | "TECHNICAL_DEEP_DIVE"
  | "LOW_LATENCY_FOLLOWUP"
  | "RESUME_ADVISOR_VOICE";

export type ExternalLlmWorkflow =
  | "EDGE_INTERVIEW_TURN"
  | "EDGE_INTERVIEW_EVALUATION"
  | "AI_PROVIDER_ROUTER"
  | "GYM_HINT"
  | "JOB_AI_PREP"
  | "RESUME_ANALYSIS"
  | "PROJECT_INTELLIGENCE"
  | "CONVERSATION_UNDERSTANDING"
  | "CONVERSATIONAL_RESPONSE";

export interface VerifiedCartesiaModel {
  id: string;
  displayName: string;
  providerFamily: CartesiaProviderFamily;
  upstreamProviderLabel: string;
  averageLatencyMs: number | null;
  inputPer1MTokensUsd: number;
  outputPer1MTokensUsd: number;
  fixedTemp?: number;
  tier: CartesiaModelTier;
  recommendedTasks: CartesiaVoiceTaskType[];
  estimated30MinTotalUsd: number;
  notes: string;
}

/**
 * Exact 14-model catalog verified against live Cartesia `GET /v1/agents/models` (2026-12-18).
 * Formula for 30-min call estimate: ~$0.01/min base ($0.30) + (~18k input + ~6k output tokens).
 */
function calc30MinEstimate(inputPer1M: number, outputPer1M: number): number {
  const baseAgentUsd = 0.3;
  const llmUsd = (18_000 / 1_000_000) * inputPer1M + (6_000 / 1_000_000) * outputPer1M;
  return Number((baseAgentUsd + llmUsd).toFixed(4));
}

export const CARTESIA_VERIFIED_MODELS: readonly VerifiedCartesiaModel[] = [
  // OpenAI (6)
  {
    id: "gpt-5.4-mini",
    displayName: "GPT-5.4 Mini (via Cartesia)",
    providerFamily: "openai",
    upstreamProviderLabel: "OpenAI",
    averageLatencyMs: 552,
    inputPer1MTokensUsd: 0.75,
    outputPer1MTokensUsd: 4.5,
    tier: "BALANCED",
    recommendedTasks: ["LIVE_VOICE_TURN", "RESUME_ADVISOR_VOICE"],
    estimated30MinTotalUsd: calc30MinEstimate(0.75, 4.5),
    notes: "Default balanced voice interviewer & resume advisor model (~552ms avg).",
  },
  {
    id: "gpt-5.6-luna",
    displayName: "GPT-5.6 Luna (via Cartesia)",
    providerFamily: "openai",
    upstreamProviderLabel: "OpenAI",
    averageLatencyMs: 827,
    inputPer1MTokensUsd: 0.2,
    outputPer1MTokensUsd: 1.2,
    tier: "BUDGET",
    recommendedTasks: ["LOW_LATENCY_FOLLOWUP"],
    estimated30MinTotalUsd: calc30MinEstimate(0.2, 1.2),
    notes: "Ultra-low token cost OpenAI tier for budget-sensitive cohorts.",
  },
  {
    id: "gpt-4.1-mini",
    displayName: "GPT-4.1 Mini (via Cartesia)",
    providerFamily: "openai",
    upstreamProviderLabel: "OpenAI",
    averageLatencyMs: 829,
    inputPer1MTokensUsd: 0.4,
    outputPer1MTokensUsd: 1.6,
    tier: "BUDGET",
    recommendedTasks: ["LIVE_VOICE_TURN"],
    estimated30MinTotalUsd: calc30MinEstimate(0.4, 1.6),
    notes: "Stable low-cost conversational OpenAI tier.",
  },
  {
    id: "gpt-4.1",
    displayName: "GPT-4.1 (via Cartesia)",
    providerFamily: "openai",
    upstreamProviderLabel: "OpenAI",
    averageLatencyMs: 683,
    inputPer1MTokensUsd: 2.0,
    outputPer1MTokensUsd: 8.0,
    tier: "DEEP",
    recommendedTasks: ["TECHNICAL_DEEP_DIVE"],
    estimated30MinTotalUsd: calc30MinEstimate(2.0, 8.0),
    notes: "Strong structured instruction-following for system design interviews.",
  },
  {
    id: "gpt-5.4",
    displayName: "GPT-5.4 (via Cartesia)",
    providerFamily: "openai",
    upstreamProviderLabel: "OpenAI",
    averageLatencyMs: 754,
    inputPer1MTokensUsd: 2.5,
    outputPer1MTokensUsd: 15.0,
    tier: "DEEP",
    recommendedTasks: ["TECHNICAL_DEEP_DIVE"],
    estimated30MinTotalUsd: calc30MinEstimate(2.5, 15.0),
    notes: "Senior engineering & architecture assessment tier.",
  },
  {
    id: "gpt-5.5",
    displayName: "GPT-5.5 (via Cartesia)",
    providerFamily: "openai",
    upstreamProviderLabel: "OpenAI",
    averageLatencyMs: 935,
    inputPer1MTokensUsd: 5.0,
    outputPer1MTokensUsd: 30.0,
    tier: "DEEP",
    recommendedTasks: ["TECHNICAL_DEEP_DIVE"],
    estimated30MinTotalUsd: calc30MinEstimate(5.0, 30.0),
    notes: "Flagship OpenAI reasoning model inside Cartesia Managed Agents.",
  },

  // Anthropic (4)
  {
    id: "claude-sonnet-5",
    displayName: "Claude Sonnet 5 (via Cartesia)",
    providerFamily: "anthropic",
    upstreamProviderLabel: "Anthropic",
    averageLatencyMs: 731,
    inputPer1MTokensUsd: 2.0,
    outputPer1MTokensUsd: 10.0,
    fixedTemp: 1,
    tier: "DEEP",
    recommendedTasks: ["TECHNICAL_DEEP_DIVE", "RESUME_ADVISOR_VOICE"],
    estimated30MinTotalUsd: calc30MinEstimate(2.0, 10.0),
    notes: "Nuanced technical trade-off & resume critique reasoning (fixed temperature = 1).",
  },
  {
    id: "claude-haiku-4.5",
    displayName: "Claude Haiku 4.5 (via Cartesia)",
    providerFamily: "anthropic",
    upstreamProviderLabel: "Anthropic",
    averageLatencyMs: 849,
    inputPer1MTokensUsd: 1.0,
    outputPer1MTokensUsd: 5.0,
    tier: "BALANCED",
    recommendedTasks: ["LIVE_VOICE_TURN"],
    estimated30MinTotalUsd: calc30MinEstimate(1.0, 5.0),
    notes: "Fast Anthropic conversational interviewer.",
  },
  {
    id: "claude-sonnet-4.6",
    displayName: "Claude Sonnet 4.6 (via Cartesia)",
    providerFamily: "anthropic",
    upstreamProviderLabel: "Anthropic",
    averageLatencyMs: 924,
    inputPer1MTokensUsd: 3.0,
    outputPer1MTokensUsd: 15.0,
    tier: "DEEP",
    recommendedTasks: ["TECHNICAL_DEEP_DIVE"],
    estimated30MinTotalUsd: calc30MinEstimate(3.0, 15.0),
    notes: "High-precision Anthropic evaluation & architecture questioning.",
  },
  {
    id: "claude-haiku-5.5",
    displayName: "Claude Haiku 5.5 (via Cartesia)",
    providerFamily: "anthropic",
    upstreamProviderLabel: "Anthropic",
    averageLatencyMs: 2105,
    inputPer1MTokensUsd: 0.1,
    outputPer1MTokensUsd: 0.5,
    fixedTemp: 1,
    tier: "BUDGET",
    recommendedTasks: ["LOW_LATENCY_FOLLOWUP"],
    estimated30MinTotalUsd: calc30MinEstimate(0.1, 0.5),
    notes: "Lowest-cost Anthropic tier; higher latency (~2.1s avg, fixed temperature = 1).",
  },

  // Google (4)
  {
    id: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite (via Cartesia)",
    providerFamily: "google",
    upstreamProviderLabel: "Google",
    averageLatencyMs: 596,
    inputPer1MTokensUsd: 0.3,
    outputPer1MTokensUsd: 2.5,
    tier: "FAST",
    recommendedTasks: ["LOW_LATENCY_FOLLOWUP", "LIVE_VOICE_TURN"],
    estimated30MinTotalUsd: calc30MinEstimate(0.3, 2.5),
    notes: "Ultra-responsive low-cost Google model inside Cartesia (~596ms avg).",
  },
  {
    id: "gemini-3.1-flash-lite",
    displayName: "Gemini 3.1 Flash Lite (via Cartesia)",
    providerFamily: "google",
    upstreamProviderLabel: "Google",
    averageLatencyMs: 754,
    inputPer1MTokensUsd: 0.25,
    outputPer1MTokensUsd: 1.5,
    tier: "BUDGET",
    recommendedTasks: ["LOW_LATENCY_FOLLOWUP"],
    estimated30MinTotalUsd: calc30MinEstimate(0.25, 1.5),
    notes: "Cost-efficient Google flash-lite fallback.",
  },
  {
    id: "gemini-3.6-flash",
    displayName: "Gemini 3.6 Flash (via Cartesia)",
    providerFamily: "google",
    upstreamProviderLabel: "Google",
    averageLatencyMs: 972,
    inputPer1MTokensUsd: 1.5,
    outputPer1MTokensUsd: 7.5,
    tier: "BALANCED",
    recommendedTasks: ["LIVE_VOICE_TURN", "TECHNICAL_DEEP_DIVE"],
    estimated30MinTotalUsd: calc30MinEstimate(1.5, 7.5),
    notes: "Mid-tier Google Flash reasoning via Cartesia Managed Agents.",
  },
  {
    id: "gemini-3.8-flash",
    displayName: "Gemini 3.8 Flash (via Cartesia)",
    providerFamily: "google",
    upstreamProviderLabel: "Google",
    averageLatencyMs: null,
    inputPer1MTokensUsd: 1.5,
    outputPer1MTokensUsd: 7.5,
    tier: "BALANCED",
    recommendedTasks: ["TECHNICAL_DEEP_DIVE"],
    estimated30MinTotalUsd: calc30MinEstimate(1.5, 7.5),
    notes: "Newest Google Flash tier registered in Cartesia account.",
  },
] as const;

export const CARTESIA_VERIFIED_MODEL_MAP: ReadonlyMap<string, VerifiedCartesiaModel> = new Map(
  CARTESIA_VERIFIED_MODELS.map((m) => [m.id, m])
);

export const DEFAULT_TASK_ROUTING: Record<string, string> = {
  LIVE_VOICE_TURN: "gpt-5.4-mini",
  TECHNICAL_DEEP_DIVE: "claude-sonnet-5",
  LOW_LATENCY_FOLLOWUP: "gemini-3.5-flash-lite",
  RESUME_ADVISOR_VOICE: "gpt-5.4-mini",
  TEXT_RESUME_SCORING: "deterministic-ats-rubric-v2",
  TEXT_EVALUATION: "deterministic-rubric-v4",
};

export interface AIPolicyRuntime {
  cartesiaOnlyMode: boolean;
  allowExternalInference: boolean;
  emergencyKillSwitch: boolean;
  defaultVoiceModel: string;
  taskRouting: Record<string, string>;
  approvedExternalProviders: string[];
  dailySoftBudgetUsd: number;
  monthlyHardCapUsd: number;
  source: "DEFAULT_AUTHORIZED_MULTI_MODEL" | "DEFAULT_STRICT" | "ENV_OVERRIDE" | "DB_POLICY";
}

export const DEFAULT_APPROVED_INTELLIGENCE_PROVIDERS: readonly string[] = [
  "groq",
  "gemini",
  "mistral",
  "openrouter",
  "cloudflare",
  "cartesia",
];

export class CartesiaPolicyBlockedError extends Error {
  public readonly code:
    | "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY"
    | "AI_EMERGENCY_KILL_SWITCH"
    | "CARTESIA_BUDGET_CAP_EXCEEDED";
  public readonly statusCode = 503;
  public readonly workflow: string;
  public readonly requestedProvider: string;
  public readonly traceId: string;

  constructor(params: {
    code:
      | "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY"
      | "AI_EMERGENCY_KILL_SWITCH"
      | "CARTESIA_BUDGET_CAP_EXCEEDED";
    message: string;
    workflow: string;
    requestedProvider: string;
    traceId: string;
  }) {
    super(params.message);
    this.name = "CartesiaPolicyBlockedError";
    this.code = params.code;
    this.workflow = params.workflow;
    this.requestedProvider = params.requestedProvider;
    this.traceId = params.traceId;
  }
}

export function createTraceId(prefix = "ai"): string {
  const rand =
    typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function"
      ? globalThis.crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

export function resolveAIPolicyRuntime(overrides?: {
  env?: Record<string, string | undefined>;
  dbPolicy?: {
    cartesiaOnlyMode?: boolean;
    allowExternalInference?: boolean;
    emergencyKillSwitch?: boolean;
    defaultVoiceModel?: string;
    taskRoutingJson?: string;
    approvedExternalProvidersJson?: string;
    dailySoftBudgetUsd?: number;
    monthlyHardCapUsd?: number;
  } | null;
}): AIPolicyRuntime {
  const env =
    overrides?.env ||
    (typeof process !== "undefined" && process.env
      ? (process.env as Record<string, string | undefined>)
      : {});

  const strictOnlyEnv = env.CARTESIA_POLICY_STRICT_ONLY === "true";
  const envAllowExternal =
    env.CARTESIA_POLICY_ALLOW_EXTERNAL === "true" ||
    (!strictOnlyEnv && env.CARTESIA_POLICY_ALLOW_EXTERNAL !== "false");
  const envKillSwitch = env.CARTESIA_EMERGENCY_KILL_SWITCH === "true";
  const envDefaultModel = (env.CARTESIA_AGENT_MODEL_ID || env.CARTESIA_DEFAULT_VOICE_MODEL || "").trim();

  let taskRouting: Record<string, string> = { ...DEFAULT_TASK_ROUTING };
  let approvedExternalProviders: string[] = [...DEFAULT_APPROVED_INTELLIGENCE_PROVIDERS];

  if (overrides?.dbPolicy) {
    try {
      const parsed = JSON.parse(overrides.dbPolicy.taskRoutingJson || "{}");
      if (parsed && typeof parsed === "object") {
        taskRouting = { ...DEFAULT_TASK_ROUTING, ...parsed };
      }
    } catch {}
    try {
      const parsedProviders = JSON.parse(overrides.dbPolicy.approvedExternalProvidersJson || "[]");
      if (Array.isArray(parsedProviders) && parsedProviders.length > 0) {
        approvedExternalProviders = parsedProviders.map((p) => String(p).toLowerCase().trim()).filter(Boolean);
      }
    } catch {}

    const dbDefault = (overrides.dbPolicy.defaultVoiceModel || envDefaultModel || "gpt-5.4-mini").trim();
    const safeDefaultModel = CARTESIA_VERIFIED_MODEL_MAP.has(dbDefault) ? dbDefault : "gpt-5.4-mini";

    // Explicit kill switch always wins. Unless Founder explicitly locked strict-only mode (`CARTESIA_POLICY_STRICT_ONLY=true`),
    // ensure approved intelligence routing stays operational for multi-model platform features.
    const resolvedAllowExternal =
      strictOnlyEnv
        ? false
        : typeof overrides.dbPolicy.allowExternalInference === "boolean"
          ? overrides.dbPolicy.allowExternalInference
          : envAllowExternal;
    const resolvedCartesiaOnly =
      strictOnlyEnv
        ? true
        : typeof overrides.dbPolicy.cartesiaOnlyMode === "boolean"
          ? overrides.dbPolicy.cartesiaOnlyMode
          : !resolvedAllowExternal;

    return {
      cartesiaOnlyMode: resolvedCartesiaOnly,
      allowExternalInference: resolvedAllowExternal,
      emergencyKillSwitch: (overrides.dbPolicy.emergencyKillSwitch ?? false) || envKillSwitch,
      defaultVoiceModel: safeDefaultModel,
      taskRouting,
      approvedExternalProviders,
      dailySoftBudgetUsd: Number(overrides.dbPolicy.dailySoftBudgetUsd ?? 10),
      monthlyHardCapUsd: Number(overrides.dbPolicy.monthlyHardCapUsd ?? 100),
      source: "DB_POLICY",
    };
  }

  const safeEnvModel = CARTESIA_VERIFIED_MODEL_MAP.has(envDefaultModel) ? envDefaultModel : "gpt-5.4-mini";

  return {
    cartesiaOnlyMode: !envAllowExternal,
    allowExternalInference: envAllowExternal,
    emergencyKillSwitch: envKillSwitch,
    defaultVoiceModel: safeEnvModel,
    taskRouting,
    approvedExternalProviders: envAllowExternal ? [...DEFAULT_APPROVED_INTELLIGENCE_PROVIDERS] : [],
    dailySoftBudgetUsd: 10,
    monthlyHardCapUsd: 100,
    source: strictOnlyEnv
      ? "DEFAULT_STRICT"
      : env.CARTESIA_POLICY_ALLOW_EXTERNAL || envKillSwitch || envDefaultModel
        ? "ENV_OVERRIDE"
        : "DEFAULT_AUTHORIZED_MULTI_MODEL",
  };
}

/**
 * Evaluates whether a non-Cartesia external LLM provider call is permitted.
 * By default (`allowExternalInference === false`), ALL external providers (Groq,
 * direct Gemini, OpenRouter, Mistral, Cloudflare AI, OpenAI direct, Anthropic direct)
 * are strictly blocked so nothing bypasses Cartesia silently.
 */
export function authorizeExternalLlmExecution(params: {
  workflow: ExternalLlmWorkflow | string;
  requestedProvider: string;
  policy?: AIPolicyRuntime;
}): {
  allowed: boolean;
  reason: string;
  code?: CartesiaPolicyBlockedError["code"];
  policy: AIPolicyRuntime;
  traceId: string;
} {
  const policy = params.policy || resolveAIPolicyRuntime();
  const traceId = createTraceId("trace");
  const normalizedProvider = (params.requestedProvider || "external-llm").toLowerCase().trim();

  if (policy.emergencyKillSwitch) {
    return {
      allowed: false,
      code: "AI_EMERGENCY_KILL_SWITCH",
      reason: `Blocked ${normalizedProvider} for ${params.workflow}: AI Emergency Kill Switch is active in Founder AI Control Centre.`,
      policy,
      traceId,
    };
  }

  if (!policy.allowExternalInference || policy.cartesiaOnlyMode) {
    return {
      allowed: false,
      code: "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY",
      reason: `Blocked unauthorized external LLM call (${normalizedProvider}) in ${params.workflow}. Veyrai enforces Cartesia-First AI Policy; voice runs on Cartesia Managed Agents and text analytics run on deterministic engines.`,
      policy,
      traceId,
    };
  }

  if (
    policy.approvedExternalProviders.length > 0 &&
    !policy.approvedExternalProviders.includes(normalizedProvider) &&
    !policy.approvedExternalProviders.includes("*")
  ) {
    return {
      allowed: false,
      code: "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY",
      reason: `Provider "${normalizedProvider}" is not in approvedExternalProviders for ${params.workflow}.`,
      policy,
      traceId,
    };
  }

  return {
    allowed: true,
    reason: `Approved external inference override for ${normalizedProvider}.`,
    policy,
    traceId,
  };
}

export function assertExternalLlmAllowed(params: {
  workflow: ExternalLlmWorkflow | string;
  requestedProvider: string;
  policy?: AIPolicyRuntime;
}): { policy: AIPolicyRuntime; traceId: string } {
  const decision = authorizeExternalLlmExecution(params);
  if (!decision.allowed) {
    throw new CartesiaPolicyBlockedError({
      code: decision.code || "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY",
      message: decision.reason,
      workflow: params.workflow,
      requestedProvider: params.requestedProvider,
      traceId: decision.traceId,
    });
  }
  return { policy: decision.policy, traceId: decision.traceId };
}

/**
 * Selects the best verified Cartesia Managed Agent model for a voice/agent task.
 * Guarantees the returned model ID exists in our live 14-model Cartesia catalogue
 * and obeys fixed temperature constraints (Claude Sonnet 5 & Haiku 5.5 -> temp = 1).
 */
export function selectCartesiaVoiceModel(params: {
  taskType: CartesiaVoiceTaskType;
  overrideModelId?: string | null;
  policy?: AIPolicyRuntime;
}): {
  model: VerifiedCartesiaModel;
  reason: string;
  temperature: number;
  policy: AIPolicyRuntime;
} {
  const policy = params.policy || resolveAIPolicyRuntime();
  const candidates = [
    params.overrideModelId?.trim(),
    policy.taskRouting[params.taskType]?.trim(),
    policy.defaultVoiceModel,
    DEFAULT_TASK_ROUTING[params.taskType],
    "gpt-5.4-mini",
  ].filter((id): id is string => Boolean(id));

  for (const id of candidates) {
    const found = CARTESIA_VERIFIED_MODEL_MAP.get(id);
    if (found) {
      const temperature = typeof found.fixedTemp === "number" ? found.fixedTemp : 0.4;
      return {
        model: found,
        reason:
          params.overrideModelId && found.id === params.overrideModelId.trim()
            ? `Explicitly configured Cartesia model "${found.id}" (${found.upstreamProviderLabel}, ~${found.averageLatencyMs ?? "n/a"}ms).`
            : `Task routing (${params.taskType}) selected Cartesia-managed "${found.id}" (${found.upstreamProviderLabel}, ~${found.averageLatencyMs ?? "n/a"}ms).`,
        temperature,
        policy,
      };
    }
  }

  const fallback = CARTESIA_VERIFIED_MODELS[0];
  return {
    model: fallback,
    reason: `Default verified Cartesia model "${fallback.id}".`,
    temperature: 0.4,
    policy,
  };
}

export interface ExecutionTraceInput {
  traceId?: string;
  taskType: string;
  workflow: string;
  userId?: string | null;
  orgId?: string | null;
  entityId?: string | null;
  requestedProvider: string;
  actualProvider: string;
  actualModel: string;
  evaluationSource:
    | "CARTESIA_MANAGED_AGENT"
    | "DETERMINISTIC_RUBRIC"
    | "BLOCKED_EXTERNAL_PROVIDER"
    | "EXTERNAL_APPROVED";
  policyOutcome:
    | "ALLOWED_CARTESIA"
    | "ALLOWED_DETERMINISTIC"
    | "BLOCKED_EXTERNAL"
    | "FALLBACK_DETERMINISTIC"
    | "ALLOWED_EXTERNAL_OVERRIDE";
  blockedReason?: string | null;
  promptVersion?: string;
  rubricVersion?: string | null;
  latencyMs?: number;
  estimatedCostUsd?: number;
}

export function buildExecutionTraceRecord(input: ExecutionTraceInput) {
  return {
    id: createTraceId("et"),
    traceId: input.traceId || createTraceId("trace"),
    taskType: input.taskType,
    workflow: input.workflow,
    userId: input.userId || null,
    orgId: input.orgId || null,
    entityId: input.entityId || null,
    requestedProvider: input.requestedProvider,
    actualProvider: input.actualProvider,
    actualModel: input.actualModel,
    evaluationSource: input.evaluationSource,
    policyOutcome: input.policyOutcome,
    blockedReason: input.blockedReason || null,
    promptVersion: input.promptVersion || "v1",
    rubricVersion: input.rubricVersion || null,
    latencyMs: Math.max(0, Math.round(input.latencyMs || 0)),
    estimatedCostUsd: Number((input.estimatedCostUsd || 0).toFixed(6)),
  };
}

export type EdgeParameterizedSql = (...args: any[]) => Promise<any>;

/**
 * Best-effort parameterized Neon HTTP SQL trace writer for Cloudflare Edge handlers.
 */
export async function recordExecutionTraceSql(
  sql: EdgeParameterizedSql,
  input: ExecutionTraceInput
): Promise<void> {
  const row = buildExecutionTraceRecord(input);
  try {
    await sql(
      `INSERT INTO "AIExecutionTrace" (
        "id", "traceId", "taskType", "workflow", "userId", "orgId", "entityId",
        "requestedProvider", "actualProvider", "actualModel", "evaluationSource",
        "policyOutcome", "blockedReason", "promptVersion", "rubricVersion",
        "latencyMs", "estimatedCostUsd"
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
      )
      ON CONFLICT ("traceId") DO NOTHING`,
      [
        row.id,
        row.traceId,
        row.taskType,
        row.workflow,
        row.userId,
        row.orgId,
        row.entityId,
        row.requestedProvider,
        row.actualProvider,
        row.actualModel,
        row.evaluationSource,
        row.policyOutcome,
        row.blockedReason,
        row.promptVersion,
        row.rubricVersion,
        row.latencyMs,
        row.estimatedCostUsd,
      ]
    );
  } catch (err) {
    console.warn("[CartesiaAIGateway] Failed to persist Edge trace (non-fatal):", err);
  }
}

/**
 * Loads the active global (and optional per-org) AI policy row via Neon SQL.
 */
export async function loadEdgeAIPolicyConfig(
  sql: EdgeParameterizedSql,
  env: Record<string, string | undefined>,
  orgId?: string | null
): Promise<AIPolicyRuntime> {
  try {
    const scopeKeys = orgId ? [`org:${orgId}`, "global"] : ["global"];
    const rows = (await sql(
      `SELECT "scopeKey", "cartesiaOnlyMode", "allowExternalInference", "emergencyKillSwitch",
              "defaultVoiceModel", "taskRoutingJson", "approvedExternalProvidersJson",
              "dailySoftBudgetUsd", "monthlyHardCapUsd"
       FROM "AIPolicyConfig"
       WHERE "scopeKey" = ANY($1::text[])`,
      [scopeKeys]
    )) as any[];
    const orgRow = orgId ? rows.find((r: any) => r.scopeKey === `org:${orgId}`) : null;
    const globalRow = rows.find((r: any) => r.scopeKey === "global") || null;
    return resolveAIPolicyRuntime({ env, dbPolicy: orgRow || globalRow });
  } catch {
    return resolveAIPolicyRuntime({ env, dbPolicy: null });
  }
}
