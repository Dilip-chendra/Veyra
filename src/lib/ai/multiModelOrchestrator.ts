/**
 * Veyrai Phase 8 — Capability-Based Multi-Model AI Orchestration Engine
 *
 * Strictly Edge- and Node-compatible (fetch-only, zero Node fs/child_process imports).
 * Replaces the single-provider default block with explicit multi-provider capability
 * routing across all configured free/approved models:
 *   - Mistral AI (`codestral-latest`, `mistral-medium-latest`, `ministral-8b-latest`)
 *   - Groq (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`)
 *   - Google Gemini (`gemini-2.5-flash`, `gemini-flash-lite-latest`, `gemini-3-flash-preview`)
 *   - OpenRouter Free (`openrouter/free` across GPT/Claude/DeepSeek/Qwen free tiers)
 *   - Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct`)
 *   - Cartesia (`sonic-3.6` TTS, `ink-2` STT, Managed Voice Agents) handled on voice lanes.
 */

import type { AIPolicyRuntime } from "./cartesiaAIGateway.ts";

export type MultiModelTaskType =
  | "CODING_GENERATION"
  | "SYSTEM_DESIGN_GENERATION"
  | "ADAPTIVE_FOLLOWUP"
  | "OPENING_QUESTION"
  | "SCORECARD_EVALUATION"
  | "SCORECARD_SECOND_PASS"
  | "DOCUMENT_EXTRACTION"
  | "PROJECT_VERIFICATION"
  | "GITHUB_ANALYSIS"
  | "ROUND_INTENT_CLASSIFICATION";

export type IntelligenceProviderId =
  | "groq"
  | "gemini"
  | "mistral"
  | "openrouter"
  | "cloudflare";

export interface ModelCapabilitySpec {
  provider: IntelligenceProviderId;
  providerLabel: string;
  model: string;
  tier: "REASONING_STRONG" | "BALANCED" | "FAST_ECONOMICAL";
  supportsStructuredJson: boolean;
  maxContextTokens: number;
  estimatedInputPer1MUsd: number;
  estimatedOutputPer1MUsd: number;
  notes: string;
}

export const INTELLIGENCE_MODEL_CATALOG: readonly ModelCapabilitySpec[] = [
  {
    provider: "mistral",
    providerLabel: "Mistral AI",
    model: "codestral-latest",
    tier: "REASONING_STRONG",
    supportsStructuredJson: true,
    maxContextTokens: 256000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Specialist code synthesis, test-case reasoning, and algorithmic debugging model.",
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "openai/gpt-oss-120b",
    tier: "REASONING_STRONG",
    supportsStructuredJson: true,
    maxContextTokens: 128000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "High-speed 120B reasoning model on Groq LPU for architecture, coding, and evaluation.",
  },
  {
    provider: "gemini",
    providerLabel: "Google Gemini",
    model: "gemini-flash-latest",
    tier: "REASONING_STRONG",
    supportsStructuredJson: true,
    maxContextTokens: 1000000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Live-verified Gemini Flash strong reasoning, document extraction & system design model.",
  },
  {
    provider: "mistral",
    providerLabel: "Mistral AI",
    model: "mistral-medium-latest",
    tier: "BALANCED",
    supportsStructuredJson: true,
    maxContextTokens: 128000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Balanced structured JSON reasoning for assessments and verification.",
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "qwen/qwen3.8-27b",
    tier: "BALANCED",
    supportsStructuredJson: true,
    maxContextTokens: 128000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Fast Qwen 3.8 27B instruction-following model on Groq.",
  },
  {
    provider: "gemini",
    providerLabel: "Google Gemini",
    model: "gemini-3-flash-preview",
    tier: "BALANCED",
    supportsStructuredJson: true,
    maxContextTokens: 1000000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Fast Gemini 3 Flash preview for nuanced second-pass verification and adaptive probes.",
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "openai/gpt-oss-20b",
    tier: "FAST_ECONOMICAL",
    supportsStructuredJson: true,
    maxContextTokens: 128000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Sub-second conversational follow-ups, opening questions, and lightweight extraction.",
  },
  {
    provider: "gemini",
    providerLabel: "Google Gemini",
    model: "gemini-flash-lite-latest",
    tier: "FAST_ECONOMICAL",
    supportsStructuredJson: true,
    maxContextTokens: 1000000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Economical low-latency Gemini tier for fast turns and extraction.",
  },
  {
    provider: "mistral",
    providerLabel: "Mistral AI",
    model: "ministral-8b-latest",
    tier: "FAST_ECONOMICAL",
    supportsStructuredJson: true,
    maxContextTokens: 128000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Fast economical Mistral model for routine prompts.",
  },
  {
    provider: "openrouter",
    providerLabel: "OpenRouter",
    model: "openrouter/free",
    tier: "BALANCED",
    supportsStructuredJson: true,
    maxContextTokens: 128000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Free multi-model router fallback across authorized open/frontier models.",
  },
  {
    provider: "cloudflare",
    providerLabel: "Cloudflare Workers AI",
    model: "@cf/meta/llama-3.1-8b-instruct",
    tier: "FAST_ECONOMICAL",
    supportsStructuredJson: false,
    maxContextTokens: 32000,
    estimatedInputPer1MUsd: 0,
    estimatedOutputPer1MUsd: 0,
    notes: "Edge-native free Llama fallback when upstream REST gateways throttle.",
  },
];

interface ProviderRuntimeMetrics {
  requests: number;
  successes: number;
  failures: number;
  failoversFrom: number;
  consecutiveErrors: number;
  openUntilMs: number;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  lastLatencyMs: number | null;
  totalLatencyMs: number;
  tokensEstimated: number;
  lastUsedAt: string | null;
}

const g = globalThis as unknown as {
  __veyraiMultiModelStats?: Record<IntelligenceProviderId, ProviderRuntimeMetrics>;
  __veyraiPromptDedupCache?: Map<string, { expiresAt: number; payload: MultiModelExecutionResult }>;
  __veyraiFailoverEvents?: Array<{
    at: string;
    taskType: string;
    fromProvider: string;
    toProvider: string;
    reason: string;
  }>;
};

function getStatsMap(): Record<IntelligenceProviderId, ProviderRuntimeMetrics> {
  if (!g.__veyraiMultiModelStats) {
    const empty = (): ProviderRuntimeMetrics => ({
      requests: 0,
      successes: 0,
      failures: 0,
      failoversFrom: 0,
      consecutiveErrors: 0,
      openUntilMs: 0,
      lastErrorCode: null,
      lastErrorMessage: null,
      lastLatencyMs: null,
      totalLatencyMs: 0,
      tokensEstimated: 0,
      lastUsedAt: null,
    });
    g.__veyraiMultiModelStats = {
      groq: empty(),
      gemini: empty(),
      mistral: empty(),
      openrouter: empty(),
      cloudflare: empty(),
    };
  }
  return g.__veyraiMultiModelStats;
}

function getDedupCache() {
  if (!g.__veyraiPromptDedupCache) {
    g.__veyraiPromptDedupCache = new Map();
  }
  return g.__veyraiPromptDedupCache;
}

function getFailoverLog() {
  if (!g.__veyraiFailoverEvents) {
    g.__veyraiFailoverEvents = [];
  }
  return g.__veyraiFailoverEvents;
}

export function resetMultiModelTelemetryForTests(): void {
  g.__veyraiMultiModelStats = undefined;
  g.__veyraiPromptDedupCache = new Map();
  g.__veyraiFailoverEvents = [];
}

function readEnvVal(env: Record<string, string | undefined>, key: string): string | undefined {
  const fromArg = env?.[key];
  if (typeof fromArg === "string" && fromArg.trim()) return fromArg.trim();
  if (typeof process !== "undefined" && process.env) {
    const fromProc = process.env[key];
    if (typeof fromProc === "string" && fromProc.trim()) return fromProc.trim();
  }
  return undefined;
}

export function isProviderConfiguredInEnv(
  provider: IntelligenceProviderId,
  env: Record<string, string | undefined> = {}
): boolean {
  switch (provider) {
    case "groq":
      return Boolean(readEnvVal(env, "GROQ_API_KEY"));
    case "gemini":
      return Boolean(readEnvVal(env, "GEMINI_API_KEY"));
    case "mistral":
      return Boolean(readEnvVal(env, "MISTRAL_API_KEY"));
    case "openrouter":
      return Boolean(readEnvVal(env, "OPENROUTER_API_KEY"));
    case "cloudflare":
      return Boolean(readEnvVal(env, "CLOUDFLARE_ACCOUNT_ID") && readEnvVal(env, "CLOUDFLARE_API_KEY"));
    default:
      return false;
  }
}

export function recordProviderSuccess(
  provider: IntelligenceProviderId,
  latencyMs: number,
  estimatedTokens = 0
): void {
  const s = getStatsMap()[provider];
  if (!s) return;
  s.requests += 1;
  s.successes += 1;
  s.consecutiveErrors = 0;
  s.openUntilMs = 0;
  s.lastErrorCode = null;
  s.lastErrorMessage = null;
  s.lastLatencyMs = latencyMs;
  s.totalLatencyMs += Math.max(0, latencyMs);
  s.tokensEstimated += Math.max(0, estimatedTokens);
  s.lastUsedAt = new Date().toISOString();
}

export function recordProviderFailure(
  provider: IntelligenceProviderId,
  errorCode: string,
  errorMessage: string,
  statusCode?: number
): void {
  const s = getStatsMap()[provider];
  if (!s) return;
  s.requests += 1;
  s.failures += 1;
  s.consecutiveErrors += 1;
  s.lastErrorCode = errorCode;
  s.lastErrorMessage = errorMessage.slice(0, 200);
  s.lastUsedAt = new Date().toISOString();

  // Circuit breaker cooldown tuned by failure mode
  if (statusCode === 401 || statusCode === 402 || statusCode === 403 || /invalid api key|unauthorized|credit|quota exhausted|payment required/i.test(errorMessage)) {
    s.openUntilMs = Date.now() + 300_000;
  } else if (statusCode === 429 || /rate limit/i.test(errorMessage)) {
    s.openUntilMs = Date.now() + 45_000;
  } else if (s.consecutiveErrors >= 2 || (statusCode !== undefined && statusCode >= 500)) {
    s.openUntilMs = Date.now() + 30_000;
  }
}

export function isProviderCircuitOpen(provider: IntelligenceProviderId, nowMs = Date.now()): boolean {
  const s = getStatsMap()[provider];
  if (!s) return false;
  if (s.openUntilMs > nowMs) return true;
  if (s.openUntilMs > 0 && s.openUntilMs <= nowMs) {
    s.openUntilMs = 0;
    s.consecutiveErrors = 0;
  }
  return false;
}

/**
 * Capability-based model route selector. Never calls all models simultaneously;
 * returns an ordered candidate chain from best fit -> economical fallbacks.
 */
export function selectCapabilityModelChain(params: {
  taskType: MultiModelTaskType;
  attempt?: number;
  policy?: AIPolicyRuntime;
  env?: Record<string, string | undefined>;
  preferredProvider?: IntelligenceProviderId;
  preferredModel?: string;
  strictPreferredProvider?: boolean;
}): ModelCapabilitySpec[] {
  const env = params.env || {};
  const approvedList = params.policy?.approvedExternalProviders || [];
  const approvedSet = new Set(approvedList.map((p) => p.toLowerCase()));
  const allowAll = approvedSet.size === 0 || approvedSet.has("*");
  const attempt = params.attempt ?? 1;

  if (params.preferredProvider && params.preferredModel) {
    const exact = INTELLIGENCE_MODEL_CATALOG.find(
      (m) => m.provider === params.preferredProvider && m.model === params.preferredModel
    );
    const providerAllowed = allowAll || approvedSet.has(params.preferredProvider);
    const providerReady =
      exact &&
      providerAllowed &&
      isProviderConfiguredInEnv(params.preferredProvider, env) &&
      !isProviderCircuitOpen(params.preferredProvider);
    if (params.strictPreferredProvider) {
      return providerReady && exact ? [exact] : [];
    }
    if (providerReady && exact) {
      const rest = selectCapabilityModelChain({
        taskType: params.taskType,
        attempt: params.attempt,
        policy: params.policy,
        env,
      }).filter((m) => !(m.provider === exact.provider && m.model === exact.model));
      return [exact, ...rest];
    }
  }

  const isHeavyReasoning =
    params.taskType === "CODING_GENERATION" ||
    params.taskType === "SYSTEM_DESIGN_GENERATION" ||
    params.taskType === "SCORECARD_EVALUATION" ||
    params.taskType === "SCORECARD_SECOND_PASS" ||
    params.taskType === "DOCUMENT_EXTRACTION";

  let orderedKeys: Array<{ provider: IntelligenceProviderId; model: string }>;

  if (params.taskType === "CODING_GENERATION") {
    orderedKeys =
      attempt >= 2
        ? [
            { provider: "gemini", model: "gemini-flash-latest" },
            { provider: "groq", model: "openai/gpt-oss-120b" },
            { provider: "gemini", model: "gemini-3-flash-preview" },
            { provider: "mistral", model: "codestral-latest" },
            { provider: "openrouter", model: "openrouter/free" },
            { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct" },
          ]
        : [
            { provider: "groq", model: "openai/gpt-oss-120b" },
            { provider: "gemini", model: "gemini-flash-latest" },
            { provider: "groq", model: "qwen/qwen3.8-27b" },
            { provider: "gemini", model: "gemini-3-flash-preview" },
            { provider: "mistral", model: "codestral-latest" },
            { provider: "openrouter", model: "openrouter/free" },
            { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct" },
          ];
  } else if (isHeavyReasoning) {
    orderedKeys =
      attempt >= 2
        ? [
            { provider: "gemini", model: "gemini-flash-latest" },
            { provider: "groq", model: "openai/gpt-oss-120b" },
            { provider: "gemini", model: "gemini-3-flash-preview" },
            { provider: "mistral", model: "mistral-medium-latest" },
            { provider: "openrouter", model: "openrouter/free" },
            { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct" },
          ]
        : [
            { provider: "groq", model: "openai/gpt-oss-120b" },
            { provider: "gemini", model: "gemini-flash-latest" },
            { provider: "gemini", model: "gemini-3-flash-preview" },
            { provider: "mistral", model: "mistral-medium-latest" },
            { provider: "openrouter", model: "openrouter/free" },
            { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct" },
          ];
  } else {
    // Fast economical models for conversational turns, openings, intent checks
    orderedKeys = [
      { provider: "groq", model: "openai/gpt-oss-20b" },
      { provider: "groq", model: "qwen/qwen3.8-27b" },
      { provider: "gemini", model: "gemini-flash-lite-latest" },
      { provider: "mistral", model: "ministral-8b-latest" },
      { provider: "openrouter", model: "openrouter/free" },
      { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct" },
    ];
  }

  const catalogByKey = new Map(
    INTELLIGENCE_MODEL_CATALOG.map((m) => [`${m.provider}::${m.model}`, m])
  );

  const chain: ModelCapabilitySpec[] = [];
  for (const item of orderedKeys) {
    if (!allowAll && !approvedSet.has(item.provider)) continue;
    if (!isProviderConfiguredInEnv(item.provider, env)) continue;
    if (isProviderCircuitOpen(item.provider)) continue;
    const spec = catalogByKey.get(`${item.provider}::${item.model}`);
    if (spec) chain.push(spec);
  }

  return chain;
}

export function repairAndParseJson(raw: string): Record<string, any> | null {
  const txt = String(raw || "").trim();
  if (!txt) return null;

  const tryParse = (candidate: string) => {
    try {
      const parsed = JSON.parse(candidate);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(txt);
  if (direct) return direct;

  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    const p = tryParse(fenced[1].trim());
    if (p) return p;
  }

  const first = txt.indexOf("{");
  const last = txt.lastIndexOf("}");
  if (first >= 0 && last > first) {
    const sliced = txt.slice(first, last + 1);
    const p = tryParse(sliced);
    if (p) return p;
    // Repair trailing commas before } or ]
    const repaired = sliced.replace(/,\s*([}\]])/g, "$1");
    const p2 = tryParse(repaired);
    if (p2) return p2;
  }

  return null;
}

export interface MultiModelExecutionResult {
  ok: boolean;
  content?: string;
  parsedJson?: Record<string, any> | null;
  provider: string;
  providerId?: IntelligenceProviderId;
  model: string;
  latencyMs: number;
  failoverCount: number;
  attemptedProviders: string[];
  errorCode?: string;
  error?: string;
}

async function callSingleModelEndpoint(params: {
  spec: ModelCapabilitySpec;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  requireJson: boolean;
  timeoutMs: number;
  env: Record<string, string | undefined>;
}): Promise<{ ok: boolean; content?: string; statusCode?: number; errorCode?: string; error?: string }> {
  const { spec, env } = params;
  try {
    if (spec.provider === "groq") {
      const key = readEnvVal(env, "GROQ_API_KEY")!;
      const body: Record<string, unknown> = {
        model: spec.model,
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
        temperature: params.temperature,
        max_tokens: params.maxTokens,
      };
      if (params.requireJson) body.response_format = { type: "json_object" };
      if (spec.model.startsWith("openai/gpt-oss")) {
        body.reasoning_effort = params.maxTokens >= 1200 && spec.model.includes("120b") ? "medium" : "low";
      }
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(params.timeoutMs),
      });
      if (!res.ok) {
        return { ok: false, statusCode: res.status, errorCode: `HTTP_${res.status}`, error: `Groq/${spec.model} HTTP ${res.status}` };
      }
      const json: any = await res.json();
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        return { ok: false, errorCode: "EMPTY_OUTPUT", error: `Groq/${spec.model} empty content` };
      }
      return { ok: true, content };
    }

    if (spec.provider === "mistral") {
      const key = readEnvVal(env, "MISTRAL_API_KEY")!;
      const body: Record<string, unknown> = {
        model: spec.model,
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
        temperature: params.temperature,
        max_tokens: params.maxTokens,
      };
      if (params.requireJson) body.response_format = { type: "json_object" };
      const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(params.timeoutMs),
      });
      if (!res.ok) {
        return { ok: false, statusCode: res.status, errorCode: `HTTP_${res.status}`, error: `Mistral/${spec.model} HTTP ${res.status}` };
      }
      const json: any = await res.json();
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        return { ok: false, errorCode: "EMPTY_OUTPUT", error: `Mistral/${spec.model} empty content` };
      }
      return { ok: true, content };
    }

    if (spec.provider === "gemini") {
      const key = readEnvVal(env, "GEMINI_API_KEY")!;
      const genConfig: Record<string, unknown> = {
        temperature: params.temperature,
        maxOutputTokens: params.maxTokens,
      };
      if (params.requireJson) genConfig.responseMimeType = "application/json";
      if (spec.model.startsWith("gemini-3")) {
        genConfig.thinkingConfig = { thinkingBudget: 512 };
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(spec.model)}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: params.systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
            generationConfig: genConfig,
          }),
          signal: AbortSignal.timeout(params.timeoutMs),
        }
      );
      if (!res.ok) {
        return { ok: false, statusCode: res.status, errorCode: `HTTP_${res.status}`, error: `Gemini/${spec.model} HTTP ${res.status}` };
      }
      const json: any = await res.json();
      const content = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof content !== "string" || !content.trim()) {
        return { ok: false, errorCode: "EMPTY_OUTPUT", error: `Gemini/${spec.model} empty content` };
      }
      return { ok: true, content };
    }

    if (spec.provider === "openrouter") {
      const key = readEnvVal(env, "OPENROUTER_API_KEY")!;
      const payload: Record<string, unknown> = {
        model: spec.model,
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
        temperature: params.temperature,
        max_tokens: params.maxTokens,
      };
      if (params.requireJson) payload.response_format = { type: "json_object" };
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
          "HTTP-Referer": "https://veyrai.world",
          "X-Title": "Veyrai Platform",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(params.timeoutMs),
      });
      if (!res.ok) {
        return { ok: false, statusCode: res.status, errorCode: `HTTP_${res.status}`, error: `OpenRouter HTTP ${res.status}` };
      }
      const json: any = await res.json();
      const content = json?.choices?.[0]?.message?.content || json?.choices?.[0]?.message?.reasoning;
      if (typeof content !== "string" || !content.trim()) {
        return { ok: false, errorCode: "EMPTY_OUTPUT", error: "OpenRouter empty content" };
      }
      return { ok: true, content };
    }

    if (spec.provider === "cloudflare") {
      const acc = readEnvVal(env, "CLOUDFLARE_ACCOUNT_ID")!;
      const key = readEnvVal(env, "CLOUDFLARE_API_KEY")!;
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acc)}/ai/run/${spec.model}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            messages: [
              { role: "system", content: params.systemPrompt },
              { role: "user", content: params.userPrompt },
            ],
            max_tokens: params.maxTokens,
          }),
          signal: AbortSignal.timeout(params.timeoutMs),
        }
      );
      if (!res.ok) {
        return { ok: false, statusCode: res.status, errorCode: `HTTP_${res.status}`, error: `CloudflareAI HTTP ${res.status}` };
      }
      const json: any = await res.json();
      const content = json?.result?.response || json?.result?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        return { ok: false, errorCode: "EMPTY_OUTPUT", error: "CloudflareAI empty content" };
      }
      return { ok: true, content };
    }

    return { ok: false, errorCode: "UNSUPPORTED_PROVIDER", error: "Unsupported provider" };
  } catch (err: any) {
    const msg = String(err?.message || "request timeout");
    const code = /timeout|abort/i.test(msg) ? "TIMEOUT" : "NETWORK_ERROR";
    return { ok: false, errorCode: code, error: `${spec.providerLabel}/${spec.model}: ${msg}` };
  }
}

export async function executeMultiModelIntelligence(params: {
  taskType: MultiModelTaskType;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  requireJson?: boolean;
  attempt?: number;
  timeoutMs?: number;
  deduplicateWindowMs?: number;
  policy?: AIPolicyRuntime;
  env?: Record<string, string | undefined>;
  preferredProvider?: IntelligenceProviderId;
  preferredModel?: string;
  strictPreferredProvider?: boolean;
  customCaller?: (spec: ModelCapabilitySpec) => Promise<{ ok: boolean; content?: string; statusCode?: number; errorCode?: string; error?: string }>;
}): Promise<MultiModelExecutionResult> {
  const env = params.env || {};
  const requireJson = params.requireJson ?? true;
  const startMs = Date.now();

  if (params.policy?.emergencyKillSwitch) {
    return {
      ok: false,
      provider: "PolicyGuard",
      model: "kill-switch",
      latencyMs: 0,
      failoverCount: 0,
      attemptedProviders: [],
      errorCode: "AI_EMERGENCY_KILL_SWITCH",
      error: "AI Emergency Kill Switch is active in Founder Control Centre.",
    };
  }

  if (params.policy && (params.policy.cartesiaOnlyMode || params.policy.allowExternalInference === false)) {
    return {
      ok: false,
      provider: "PolicyGuard",
      model: "cartesia-policy-guard",
      latencyMs: 0,
      failoverCount: 0,
      attemptedProviders: [],
      errorCode: "AI_POLICY_EXTERNAL_BLOCKED",
      error: "External non-Cartesia LLM execution is disabled by Founder AI Control Policy.",
    };
  }

  // Deduplication check for identical repeated prompt within short window
  const dedupMs = params.deduplicateWindowMs ?? 15_000;
  const cacheKey = `${params.taskType}::${params.preferredProvider || ""}::${params.preferredModel || ""}::${Boolean(params.strictPreferredProvider)}::${params.systemPrompt.slice(0, 120)}::${params.userPrompt.slice(0, 400)}`;
  const dedupCache = getDedupCache();
  if (dedupMs > 0) {
    const hit = dedupCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...hit.payload, latencyMs: 1 };
    }
  }

  const chain = selectCapabilityModelChain({
    taskType: params.taskType,
    attempt: params.attempt,
    policy: params.policy,
    env,
    preferredProvider: params.preferredProvider,
    preferredModel: params.preferredModel,
    strictPreferredProvider: params.strictPreferredProvider,
  });

  if (chain.length === 0) {
    return {
      ok: false,
      provider: params.strictPreferredProvider && params.preferredProvider ? params.preferredProvider : "none",
      model: params.strictPreferredProvider && params.preferredModel ? params.preferredModel : "unavailable",
      latencyMs: Date.now() - startMs,
      failoverCount: 0,
      attemptedProviders: [],
      errorCode: "AI_PROVIDERS_UNAVAILABLE",
      error: "No authorized configured AI providers currently healthy or available.",
    };
  }

  const attemptedProviders: string[] = [];
  const errors: string[] = [];
  const timeoutMs =
    params.timeoutMs ??
    (params.taskType === "ADAPTIVE_FOLLOWUP" || params.taskType === "OPENING_QUESTION" ? 7500 : 12000);

  let prevFailedProvider: string | null = null;
  let failoverCount = 0;

  for (let i = 0; i < chain.length; i++) {
    const spec = chain[i];
    const label = `${spec.provider}/${spec.model}`;
    attemptedProviders.push(label);

    if (prevFailedProvider) {
      failoverCount += 1;
      const s = getStatsMap()[spec.provider];
      if (s) s.failoversFrom += 1;
      const log = getFailoverLog();
      log.unshift({
        at: new Date().toISOString(),
        taskType: params.taskType,
        fromProvider: prevFailedProvider,
        toProvider: label,
        reason: errors[errors.length - 1] || "upstream failure",
      });
      if (log.length > 40) log.length = 40;
    }

    const tCall = Date.now();
    const res = params.customCaller
      ? await params.customCaller(spec)
      : await callSingleModelEndpoint({
          spec,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          temperature: params.temperature ?? 0.35,
          maxTokens: params.maxTokens ?? 2200,
          requireJson,
          timeoutMs,
          env,
        });

    if (res.ok && res.content) {
      const parsedJson = requireJson ? repairAndParseJson(res.content) : null;
      if (requireJson && !parsedJson) {
        const msg = `${label}: malformed non-JSON output`;
        errors.push(msg);
        recordProviderFailure(spec.provider, "MALFORMED_JSON", msg);
        prevFailedProvider = label;
        continue;
      }

      const callLatency = Date.now() - tCall;
      const estTokens = Math.ceil((params.systemPrompt.length + params.userPrompt.length + res.content.length) / 4);
      recordProviderSuccess(spec.provider, callLatency, estTokens);

      const finalResult: MultiModelExecutionResult = {
        ok: true,
        content: res.content,
        parsedJson,
        provider: spec.providerLabel,
        providerId: spec.provider,
        model: spec.model,
        latencyMs: Date.now() - startMs,
        failoverCount,
        attemptedProviders,
      };

      if (dedupMs > 0 && (params.temperature ?? 0.35) <= 0.3) {
        if (dedupCache.size > 60) dedupCache.clear();
        dedupCache.set(cacheKey, { expiresAt: Date.now() + dedupMs, payload: finalResult });
      }
      return finalResult;
    }

    const errMsg = res.error || `${label} failed`;
    errors.push(errMsg);
    recordProviderFailure(spec.provider, res.errorCode || "PROVIDER_ERROR", errMsg, res.statusCode);
    prevFailedProvider = label;
  }

  return {
    ok: false,
    provider: "none",
    model: "unavailable",
    latencyMs: Date.now() - startMs,
    failoverCount,
    attemptedProviders,
    errorCode: "AI_PROVIDERS_UNAVAILABLE",
    error: errors.join(" | "),
  };
}

export function getMultiModelTelemetrySnapshot(env: Record<string, string | undefined> = {}) {
  const stats = getStatsMap();
  const providers: IntelligenceProviderId[] = ["groq", "gemini", "mistral", "openrouter", "cloudflare"];
  return {
    providers: providers.map((id) => {
      const m = stats[id];
      const configured = isProviderConfiguredInEnv(id, env);
      const circuitOpen = isProviderCircuitOpen(id);
      const status = !configured
        ? "NOT_CONFIGURED"
        : circuitOpen
          ? "CIRCUIT_OPEN"
          : m.consecutiveErrors > 0
            ? "DEGRADED"
            : "HEALTHY";
      return {
        providerId: id,
        configured,
        status,
        circuitOpen,
        requests: m.requests,
        successes: m.successes,
        failures: m.failures,
        errorRatePct: m.requests > 0 ? Number(((m.failures / m.requests) * 100).toFixed(1)) : 0,
        avgLatencyMs: m.successes > 0 ? Math.round(m.totalLatencyMs / m.successes) : null,
        lastLatencyMs: m.lastLatencyMs,
        tokensEstimated: m.tokensEstimated,
        lastErrorCode: m.lastErrorCode,
        lastErrorMessage: m.lastErrorMessage,
        lastUsedAt: m.lastUsedAt,
      };
    }),
    recentFailovers: [...getFailoverLog()],
    catalogSize: INTELLIGENCE_MODEL_CATALOG.length,
  };
}
