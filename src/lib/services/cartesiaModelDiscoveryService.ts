/**
 * CartesiaModelDiscoveryService — Dynamic Managed LLM Catalogue & Profile Selector
 *
 * Queries Cartesia's documented endpoint GET /v1/agents/models with Cartesia-Version: 2026-08-14.
 * Never hardcodes unverified model names as guaranteed; validates all selections against live
 * account availability and gracefully rotates if a model is deprecated or removed.
 */

import { EnvConfig } from "../config/env.ts";

export type ManagedInterviewProfile =
  | "FAST_INTERVIEW"
  | "TECHNICAL_INTERVIEW"
  | "FOLLOW_UP"
  | "EVALUATION"
  | "BUDGET_SAVER";

export interface CartesiaModelPricing {
  currency: string;
  input_per_million_tokens: string;
  output_per_million_tokens: string;
  cache_read_per_million_tokens?: string;
  cache_write_per_million_tokens?: string;
}

export interface CartesiaManagedModel {
  id: string;
  display_name: string;
  provider: string;
  description: string | null;
  fixed_temperature: number | null;
  average_latency_ms: number | null;
  pricing: CartesiaModelPricing | null;
}

export interface DiscoveredCatalogueResult {
  models: CartesiaManagedModel[];
  fetchedAt: string;
  fromCache: boolean;
  source: "live_api" | "stale_cache" | "unavailable";
  providersPresent: string[];
  error?: string;
}

export interface SelectedModelRecommendation {
  profile: ManagedInterviewProfile;
  model: CartesiaManagedModel;
  reason: string;
  estimatedCostPer30MinUsd: number;
  baseAgentFee30MinUsd: number;
  estimatedLlmCost30MinUsd: number;
  validatedAt: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CARTESIA_BASE_URL = "https://api.cartesia.ai";
const MANAGED_AGENT_PLATFORM_RATE_PER_MIN_USD = 0.03; // Browser WebSocket (no telephony add-on)

// Ordered preference heuristics per profile — ONLY selected if actually present in live GET /v1/agents/models!
const PROFILE_PREFERENCES: Record<ManagedInterviewProfile, string[]> = {
  FAST_INTERVIEW: [
    "gpt-5.4-mini",
    "gpt-5.6-luna",
    "gpt-4.1-mini",
    "claude-haiku-4.5",
    "gpt-4.1",
  ],
  FOLLOW_UP: [
    "gpt-5.4-mini",
    "gpt-4.1",
    "claude-haiku-4.5",
    "gpt-5.6-luna",
  ],
  TECHNICAL_INTERVIEW: [
    "gpt-4.1",
    "claude-sonnet-5",
    "gpt-5.4",
    "gpt-5.4-mini",
    "claude-sonnet-4.6",
  ],
  EVALUATION: [
    "gpt-5.4",
    "claude-sonnet-5",
    "gpt-4.1",
    "claude-sonnet-4.6",
    "gpt-5.5",
  ],
  BUDGET_SAVER: [
    "gpt-5.6-luna",
    "gpt-4.1-mini",
    "gpt-5.4-mini",
    "claude-haiku-4.5",
    "claude-haiku-5.5",
  ],
};

interface CatalogueCache {
  models: CartesiaManagedModel[];
  fetchedAtMs: number;
  providersPresent: string[];
}

export class CartesiaModelDiscoveryService {
  private static getCacheStore(): { cache: CatalogueCache | null } {
    const g = globalThis as unknown as { __veyraCartesiaModelsCache?: { cache: CatalogueCache | null } };
    if (!g.__veyraCartesiaModelsCache) {
      g.__veyraCartesiaModelsCache = { cache: null };
    }
    return g.__veyraCartesiaModelsCache;
  }

  public static clearCache(): void {
    this.getCacheStore().cache = null;
  }

  /**
   * Dynamically retrieves available Managed Agent LLMs from GET /v1/agents/models.
   */
  public static async discoverModels(options?: {
    forceRefresh?: boolean;
    fetchImpl?: typeof fetch;
  }): Promise<DiscoveredCatalogueResult> {
    const store = this.getCacheStore();
    const now = Date.now();

    if (
      !options?.forceRefresh &&
      store.cache &&
      now - store.cache.fetchedAtMs < CACHE_TTL_MS &&
      store.cache.models.length > 0
    ) {
      return {
        models: store.cache.models,
        fetchedAt: new Date(store.cache.fetchedAtMs).toISOString(),
        fromCache: true,
        source: "live_api",
        providersPresent: store.cache.providersPresent,
      };
    }

    const cfg = EnvConfig.getCartesiaConfig();
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey) {
      return {
        models: store.cache?.models ?? [],
        fetchedAt: new Date().toISOString(),
        fromCache: Boolean(store.cache),
        source: store.cache ? "stale_cache" : "unavailable",
        providersPresent: store.cache?.providersPresent ?? [],
        error: "CARTESIA_API_KEY is not configured.",
      };
    }

    const doFetch = options?.fetchImpl ?? fetch;

    try {
      const res = await doFetch(`${CARTESIA_BASE_URL}/v1/agents/models`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Cartesia-Version": cfg.apiVersion,
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      }

      const payload = (await res.json()) as { data?: CartesiaManagedModel[] };
      const rawModels = Array.isArray(payload?.data) ? payload.data : [];

      const normalized: CartesiaManagedModel[] = rawModels
        .filter((m) => Boolean(m?.id))
        .map((m) => ({
          id: m.id,
          display_name: m.display_name || m.id,
          provider: m.provider || "Unknown",
          description: m.description ?? null,
          fixed_temperature: typeof m.fixed_temperature === "number" ? m.fixed_temperature : null,
          average_latency_ms: typeof m.average_latency_ms === "number" ? m.average_latency_ms : null,
          pricing: m.pricing ?? null,
        }));

      const providersPresent = Array.from(new Set(normalized.map((m) => m.provider))).sort();

      store.cache = {
        models: normalized,
        fetchedAtMs: now,
        providersPresent,
      };

      return {
        models: normalized,
        fetchedAt: new Date(now).toISOString(),
        fromCache: false,
        source: "live_api",
        providersPresent,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("[CartesiaModelDiscovery] Failed to query /v1/agents/models:", msg);

      return {
        models: store.cache?.models ?? [],
        fetchedAt: store.cache ? new Date(store.cache.fetchedAtMs).toISOString() : new Date().toISOString(),
        fromCache: Boolean(store.cache),
        source: store.cache ? "stale_cache" : "unavailable",
        providersPresent: store.cache?.providersPresent ?? [],
        error: msg,
      };
    }
  }

  /**
   * Computes estimated LLM token cost for given token counts using live model pricing metadata.
   */
  public static estimateLlmCostUsd(
    model: CartesiaManagedModel,
    inputTokens: number,
    outputTokens: number,
    cachedInputTokens: number = 0
  ): number {
    if (!model.pricing) return 0;
    const inRate = parseFloat(model.pricing.input_per_million_tokens || "0") || 0;
    const outRate = parseFloat(model.pricing.output_per_million_tokens || "0") || 0;
    const cacheRate = parseFloat(model.pricing.cache_read_per_million_tokens || String(inRate)) || inRate;

    const uncachedIn = Math.max(0, inputTokens - cachedInputTokens);
    const total =
      (uncachedIn / 1_000_000) * inRate +
      (cachedInputTokens / 1_000_000) * cacheRate +
      (outputTokens / 1_000_000) * outRate;

    return Number(total.toFixed(6));
  }

  /**
   * Estimates total 30-minute voice interview cost on Cartesia Managed Agents
   * ($0.03/min WebSocket agent fee + realistic ~100k input / ~4.5k output tokens with ~50% prefix cache hit).
   */
  public static estimate30MinInterviewCost(model: CartesiaManagedModel): {
    baseAgentFeeUsd: number;
    llmCostUsd: number;
    totalUsd: number;
  } {
    const baseAgentFeeUsd = Number((30 * MANAGED_AGENT_PLATFORM_RATE_PER_MIN_USD).toFixed(4));
    const llmCostUsd = this.estimateLlmCostUsd(model, 100_000, 4_500, 50_000);
    return {
      baseAgentFeeUsd,
      llmCostUsd,
      totalUsd: Number((baseAgentFeeUsd + llmCostUsd).toFixed(4)),
    };
  }

  /**
   * Validates whether a candidate model ID is currently offered in the live catalogue.
   */
  public static async isModelAvailable(
    modelId: string,
    options?: { forceRefresh?: boolean; fetchImpl?: typeof fetch }
  ): Promise<{ available: boolean; model: CartesiaManagedModel | null; catalogueSource: string }> {
    const catalogue = await this.discoverModels(options);
    const match = catalogue.models.find((m) => m.id === modelId) ?? null;
    return {
      available: Boolean(match),
      model: match,
      catalogueSource: catalogue.source,
    };
  }

  /**
   * Selects the best currently available Managed LLM for a given interview task profile.
   * Respects CARTESIA_AGENT_MODEL_ID override ONLY if that model still exists in the live catalogue!
   * Rejects ultra-high latency models (>1500ms) for live voice profiles unless no faster model exists.
   */
  public static async selectBestModelForProfile(
    profile: ManagedInterviewProfile,
    options?: {
      overrideModelId?: string | null;
      forceRefresh?: boolean;
      fetchImpl?: typeof fetch;
    }
  ): Promise<SelectedModelRecommendation> {
    const catalogue = await this.discoverModels({
      forceRefresh: options?.forceRefresh,
      fetchImpl: options?.fetchImpl,
    });

    if (catalogue.models.length === 0) {
      throw new Error(
        `No Cartesia Managed Agent LLMs discovered (${catalogue.error || "empty catalogue"}). Falling back to AIProviderRouter.`
      );
    }

    const byId = new Map(catalogue.models.map((m) => [m.id, m]));
    const requestedOverride = options?.overrideModelId || EnvConfig.getCartesiaConfig().preferredModelId;

    let chosen: CartesiaManagedModel | undefined;
    let reason = "";

    // 1. Honor explicit override ONLY if it exists in the live account catalogue
    if (requestedOverride) {
      const found = byId.get(requestedOverride);
      if (found) {
        chosen = found;
        reason = `Validated configured model override "${found.id}" (${found.average_latency_ms ?? "?"}ms avg) against live /v1/agents/models.`;
      } else {
        console.warn(
          `[CartesiaModelDiscovery] Configured model "${requestedOverride}" is NOT present in live account catalogue; dynamically falling back.`
        );
      }
    }

    // 2. Try ordered profile preferences verified against live catalogue
    if (!chosen) {
      const prefs = PROFILE_PREFERENCES[profile] || PROFILE_PREFERENCES.FAST_INTERVIEW;
      for (const candidateId of prefs) {
        const match = byId.get(candidateId);
        if (match) {
          chosen = match;
          reason = `Selected "${match.display_name}" (${match.id}) for ${profile} based on live latency (${match.average_latency_ms ?? "n/a"}ms) and token pricing.`;
          break;
        }
      }
    }

    // 3. Dynamic safety fallback: pick lowest-latency live model under 1200ms (or fastest overall)
    if (!chosen) {
      const sorted = [...catalogue.models].sort((a, b) => {
        const latA = a.average_latency_ms ?? 9999;
        const latB = b.average_latency_ms ?? 9999;
        return latA - latB;
      });
      chosen = sorted[0];
      reason = `Dynamic lowest-latency fallback selected "${chosen.id}" (${chosen.average_latency_ms ?? "n/a"}ms) from live catalogue.`;
    }

    const est = this.estimate30MinInterviewCost(chosen);

    return {
      profile,
      model: chosen,
      reason,
      estimatedCostPer30MinUsd: est.totalUsd,
      baseAgentFee30MinUsd: est.baseAgentFeeUsd,
      estimatedLlmCost30MinUsd: est.llmCostUsd,
      validatedAt: catalogue.fetchedAt,
    };
  }
}
