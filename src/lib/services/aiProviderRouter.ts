export type AITaskType =
  | "CARTESIA_MANAGED_AGENT_VOICE"
  | "FAST_INTERVIEW_TURN"
  | "STANDARD_INTERVIEW_TURN"
  | "DEEP_EVALUATION"
  | "WEB_SCRAPE"
  | "GITHUB_REPO_ANALYSIS"
  | "TRANSACTIONAL_EMAIL"
  | "FALLBACK_INFERENCE";

export interface ProviderHealth {
  provider: string;
  configured: boolean;
  status: "HEALTHY" | "DEGRADED" | "UNAVAILABLE" | "NOT_CONFIGURED";
  latencyMs?: number;
  lastChecked: string;
  activeModel?: string;
  error?: string;
}

export interface RouterDecision {
  provider: "cartesia_managed_agent" | "groq" | "openrouter" | "gemini" | "mistral" | "cloudflare" | "huggingface";
  model: string;
  isFree: boolean;
  reason: string;
}

import { GeminiProvider } from "./geminiProvider.ts";
import { EnvConfig } from "../config/env.ts";
import {
  CartesiaModelDiscoveryService,
  type ManagedInterviewProfile,
} from "./cartesiaModelDiscoveryService.ts";
import {
  authorizeExternalLlmExecution,
  CartesiaPolicyBlockedError,
  resolveAIPolicyRuntime,
} from "../ai/cartesiaAIGateway.ts";

export class AIProviderRouter {
  private static getCircuitBreakers(): Record<string, { failures: number; openUntil: number }> {
    const g = globalThis as any;
    if (!g.__veyraCircuitBreakers) {
      g.__veyraCircuitBreakers = {
        groq: { failures: 0, openUntil: 0 },
        openrouter: { failures: 0, openUntil: 0 },
        gemini: { failures: 0, openUntil: 0 },
        mistral: { failures: 0, openUntil: 0 },
        cloudflare: { failures: 0, openUntil: 0 },
        huggingface: { failures: 0, openUntil: 0 },
      };
    }
    return g.__veyraCircuitBreakers;
  }

  public static isFreeOnly(): boolean {
    return (
      process.env.STRICT_FREE_MODE === "true" ||
      process.env.FREE_ONLY === "true" ||
      process.env.AI_FREE_ONLY === "true" ||
      process.env.NODE_ENV === "production"
    );
  }

  public static recordFailure(provider: string, isRateLimit = false) {
    const cbs = this.getCircuitBreakers();
    const cb = cbs[provider] || { failures: 0, openUntil: 0 };
    cb.failures += 1;
    // Fast-open circuit for 60s on auth rejection (401/403) or rate-limit / server spike (429/503)
    if (isRateLimit || cb.failures >= 2) {
      cb.openUntil = Date.now() + 60000;
      console.warn(`[AIProviderRouter] Circuit opened for ${provider} (${isRateLimit ? "rate-limit/auth/server failure" : `${cb.failures} failures`}) until ${new Date(cb.openUntil).toLocaleTimeString()}.`);
    }
    cbs[provider] = cb;
  }

  public static recordSuccess(provider: string) {
    const cbs = this.getCircuitBreakers();
    const cb = cbs[provider];
    if (cb) {
      cb.failures = 0;
      cb.openUntil = 0;
    }
  }

  public static isCircuitOpen(provider: string): boolean {
    const cbs = this.getCircuitBreakers();
    const cb = cbs[provider];
    if (!cb) return false;
    if (cb.openUntil > Date.now()) return true;
    if (cb.openUntil > 0 && cb.openUntil <= Date.now()) {
      cb.failures = 0;
      cb.openUntil = 0;
      return false;
    }
    return false;
  }

  /**
   * Asserts that a requested provider and model comply with FREE_ONLY policy.
   * Throws an error to prevent outbound requests to paid models.
   */
  public static async assertModelIsFree(provider: string, model: string): Promise<void> {
    if (!this.isFreeOnly()) return;

    if (provider === "openrouter") {
      const isKnownFree =
        model === "openrouter/free" ||
        model.endsWith(":free") ||
        model === "stealth/space-bunny-alpha";

      if (!isKnownFree) {
        throw new Error(
          `[FREE_ONLY_POLICY_VIOLATION] Blocked paid model "${model}" on ${provider}. FREE_ONLY mode prohibits paid models.`
        );
      }
    }

    if (provider === "huggingface") {
      throw new Error(
        `[FREE_ONLY_POLICY_VIOLATION] Hugging Face router incurs token micro-fees via DeepInfra; blocked in strict FREE_ONLY mode.`
      );
    }
  }

  /**
   * Selects the optimal provider and model based on task, latency, and quota policy.
   */
  public static selectRoute(task: AITaskType): RouterDecision {
    const hasGroq = Boolean(process.env.GROQ_API_KEY) && !this.isCircuitOpen("groq");
    const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY) && !this.isCircuitOpen("openrouter");
    const hasMistral = Boolean(process.env.MISTRAL_API_KEY) && !this.isCircuitOpen("mistral");
    const hasCloudflare = Boolean(process.env.CLOUDFLARE_API_KEY && process.env.CLOUDFLARE_ACCOUNT_ID) && !this.isCircuitOpen("cloudflare");
    const hasGemini = Boolean(process.env.GEMINI_API_KEY) && !this.isCircuitOpen("gemini");

    switch (task) {
      case "CARTESIA_MANAGED_AGENT_VOICE":
        if (EnvConfig.isCartesiaManagedAgentsEnabled() && EnvConfig.getCartesiaApiKey()) {
          return {
            provider: "cartesia_managed_agent",
            model: EnvConfig.getCartesiaConfig().preferredModelId || "dynamic:/v1/agents/models",
            isFree: false, // Funded by Cartesia Startup Grant Prepaid Voice Agent Dollars
            reason: "Full-duplex Managed Agent voice conversation funded by Cartesia Startup Program allocation",
          };
        }
        // Fallback smoothly to standalone AIProviderRouter text turn + Cartesia Sonic/Ink
        if (hasCloudflare) {
          return {
            provider: "cloudflare",
            model: "@cf/meta/llama-3.1-8b-instruct",
            isFree: true,
            reason: "Managed Agents disabled or unavailable; using standalone Cloudflare + Sonic/Ink",
          };
        }
        break;

      case "FAST_INTERVIEW_TURN":
        // Prioritize ultra-low latency (<600ms) for spoken candidate turns across free providers
        if (hasGroq) {
          return {
            provider: "groq",
            model: "openai/gpt-oss-20b",
            isFree: true,
            reason: "Groq LPU ultra-fast free tier for live interview turns",
          };
        }
        if (hasGemini) {
          return {
            provider: "gemini",
            model: "gemini-flash-lite-latest",
            isFree: true,
            reason: "Fast multimodal intelligence via Google Gemini Flash Lite",
          };
        }
        if (hasCloudflare) {
          return {
            provider: "cloudflare",
            model: "@cf/meta/llama-3.1-8b-instruct",
            isFree: true,
            reason: "Ultra-low latency inference (<600ms) on Cloudflare Workers AI edge",
          };
        }
        if (hasMistral) {
          return {
            provider: "mistral",
            model: "ministral-8b-latest",
            isFree: true,
            reason: "Fast conversational fallback on Mistral",
          };
        }
        if (hasOpenRouter) {
          return {
            provider: "openrouter",
            model: "openrouter/free",
            isFree: true,
            reason: "Zero-cost conversational reasoning via OpenRouter Free Tier",
          };
        }
        break;

      case "STANDARD_INTERVIEW_TURN":
      case "DEEP_EVALUATION":
        if (hasGemini) {
          return {
            provider: "gemini",
            model: "gemini-flash-lite-latest",
            isFree: true,
            reason: "High reasoning capability on Google Gemini 3.5 Flash",
          };
        }
        if (hasCloudflare) {
          return {
            provider: "cloudflare",
            model: "@cf/meta/llama-3.1-8b-instruct",
            isFree: true,
            reason: "Cloudflare edge inference evaluation fallback",
          };
        }
        if (hasGroq) {
          return {
            provider: "groq",
            model: "qwen/qwen3.8-27b",
            isFree: true,
            reason: "High-throughput evaluation on Groq LPU",
          };
        }
        if (hasOpenRouter) {
          return {
            provider: "openrouter",
            model: "openrouter/free",
            isFree: true,
            reason: "Verified free dynamic model via OpenRouter",
          };
        }
        if (hasMistral) {
          return {
            provider: "mistral",
            model: "ministral-8b-latest",
            isFree: true,
            reason: "Solid evaluation fallback on Mistral",
          };
        }
        break;

      case "FALLBACK_INFERENCE":
      default:
        if (hasCloudflare) {
          return {
            provider: "cloudflare",
            model: "@cf/meta/llama-3.1-8b-instruct",
            isFree: true,
            reason: "Rapid edge inference on Cloudflare Workers AI",
          };
        }
        if (hasGemini) {
          return {
            provider: "gemini",
            model: "gemini-flash-lite-latest",
            isFree: true,
            reason: "Universal fallback on Gemini 3.5 Flash",
          };
        }
        if (hasGroq) {
          return {
            provider: "groq",
            model: "qwen/qwen3.8-27b",
            isFree: true,
            reason: "Fast fallback on Groq",
          };
        }
        if (hasOpenRouter) {
          return {
            provider: "openrouter",
            model: "openrouter/free",
            isFree: true,
            reason: "Universal free fallback model on OpenRouter",
          };
        }
        if (hasMistral) {
          return {
            provider: "mistral",
            model: "ministral-8b-latest",
            isFree: true,
            reason: "Lightweight fallback on Mistral",
          };
        }
    }

    // Default primary
    return {
      provider: "cloudflare",
      model: "@cf/meta/llama-3.1-8b-instruct",
      isFree: true,
      reason: "Universal primary edge model on Cloudflare Workers AI",
    };
  }

  /**
   * Executes unified Chat Completion across the routed provider.
   */
  public static async executeChat(params: {
    task: AITaskType;
    workflow?: string;
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
    maxTokens?: number;
    jsonMode?: boolean;
    env?: Record<string, string | undefined>;
  }): Promise<{ content: string; provider: string; model: string; latencyMs: number }> {
    const route = this.selectRoute(params.task);
    const workflow = params.workflow || params.task || "AI_PROVIDER_ROUTER";
    const resolvedPolicy = params.env
      ? resolveAIPolicyRuntime({ env: params.env })
      : undefined;

    // Policy Gate: enforces kill switch, approved provider allowlist, and strict Cartesia mode when active
    const policyDecision = authorizeExternalLlmExecution({
      workflow,
      requestedProvider: route.provider,
      policy: resolvedPolicy,
    });
    if (policyDecision.allowed && params.task !== "CARTESIA_MANAGED_AGENT_VOICE") {
      try {
        const { executeMultiModelIntelligence } = await import("../ai/multiModelOrchestrator.ts");
        const taskKey = String(params.task);
        const mmTask =
          taskKey === "DEEP_EVALUATION"
            ? "SCORECARD_EVALUATION"
            : taskKey === "STRUCTURED_CODE_ANALYSIS"
            ? "CODING_GENERATION"
            : taskKey === "FAST_INTERVIEW_TURN"
            ? "OPENING_QUESTION"
            : taskKey === "FALLBACK_INFERENCE" || taskKey === "REALTIME_SUMMARIZATION"
            ? "SCORECARD_SECOND_PASS"
            : "ADAPTIVE_FOLLOWUP";
        const mmRes = await executeMultiModelIntelligence({
          taskType: mmTask,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          requireJson: params.jsonMode ?? false,
          policy: resolvedPolicy,
          env: params.env,
        });
        if (mmRes.ok && mmRes.content) {
          return {
            content: mmRes.content,
            provider: mmRes.provider,
            model: mmRes.model,
            latencyMs: mmRes.latencyMs,
          };
        }
      } catch {
        // Fall through to legacy single-provider chain
      }
    }
    if (!policyDecision.allowed) {
      throw new CartesiaPolicyBlockedError({
        code: policyDecision.code || "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY",
        message: policyDecision.reason,
        workflow,
        requestedProvider: route.provider,
        traceId: policyDecision.traceId,
      });
    }

    const start = Date.now();

    // 1. Try Primary Route
    try {
      if (this.isCircuitOpen(route.provider)) {
        throw new Error(`Circuit open for primary provider ${route.provider}`);
      }
      const res = await this.callProvider(route.provider, route.model, params);
      this.recordSuccess(route.provider);
      return {
        content: res,
        provider: route.provider,
        model: route.model,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      console.warn(`[AIProviderRouter] Route ${route.provider}/${route.model} failed:`, err.message);
      const isRateLimit =
        err.message.includes("429") ||
        err.message.includes("503") ||
        err.message.includes("401") ||
        err.message.includes("403") ||
        err.message.toLowerCase().includes("rate limit") ||
        err.message.toLowerCase().includes("forbidden") ||
        err.message.toLowerCase().includes("high demand");
      this.recordFailure(route.provider, isRateLimit);

      // 2. Automated Circuit Fallback in order of reliability & speed
      const fallbacks: ("cloudflare" | "gemini" | "openrouter" | "mistral" | "groq")[] = [
        "cloudflare",
        "gemini",
        "openrouter",
        "mistral",
        "groq",
      ];
      for (const fallback of fallbacks) {
        if (fallback === route.provider || this.isCircuitOpen(fallback)) continue;
        try {
          const fallbackModel =
            fallback === "cloudflare"
              ? "@cf/meta/llama-3.1-8b-instruct"
              : fallback === "gemini"
              ? "gemini-flash-lite-latest"
              : fallback === "openrouter"
              ? "openrouter/free"
              : fallback === "mistral"
              ? "ministral-8b-latest"
              : "qwen/qwen3.8-27b";

          console.log(`[AIProviderRouter] Falling back to ${fallback}/${fallbackModel}...`);
          const res = await this.callProvider(fallback, fallbackModel, params);
          this.recordSuccess(fallback);
          return {
            content: res,
            provider: fallback,
            model: fallbackModel,
            latencyMs: Date.now() - start,
          };
        } catch (fbErr: any) {
          console.warn(`[AIProviderRouter] Fallback ${fallback} failed:`, fbErr.message);
          const isRateLimitFb =
            fbErr.message.includes("429") ||
            fbErr.message.includes("503") ||
            fbErr.message.includes("401") ||
            fbErr.message.includes("403") ||
            fbErr.message.toLowerCase().includes("rate limit") ||
            fbErr.message.toLowerCase().includes("forbidden") ||
            fbErr.message.toLowerCase().includes("high demand");
          this.recordFailure(fallback, isRateLimitFb);
        }
      }

      throw new Error(`[ALL_AI_PROVIDERS_UNAVAILABLE] All configured AI providers failed to process ${params.task}`);
    }
  }

  private static async callProvider(
    provider: string,
    model: string,
    params: {
      task?: AITaskType;
      systemPrompt: string;
      userPrompt: string;
      temperature?: number;
      maxTokens?: number;
      jsonMode?: boolean;
    }
  ): Promise<string> {
    // Strict FREE_ONLY policy guard
    await this.assertModelIsFree(provider, model);

    const messages = [
      { role: "system", content: params.systemPrompt },
      { role: "user", content: params.userPrompt },
    ];

    const providerTimeoutMs = params.task === "FAST_INTERVIEW_TURN" ? 4000 : 8000;

    if (provider === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: params.temperature ?? 0.3,
          max_tokens: params.maxTokens ?? 1024,
          response_format: params.jsonMode ? { type: "json_object" } : undefined,
        }),
        signal: AbortSignal.timeout(providerTimeoutMs),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 503) this.recordFailure("groq", true);
        throw new Error(`Groq HTTP ${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      return data.choices?.[0]?.message?.content || "";
    }

    if (provider === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world",
          "X-Title": "Veyrai Interviewer",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: params.temperature ?? 0.3,
          max_tokens: params.maxTokens ?? 1024,
          response_format: params.jsonMode ? { type: "json_object" } : undefined,
        }),
        signal: AbortSignal.timeout(providerTimeoutMs),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 503) this.recordFailure("openrouter", true);
        throw new Error(`OpenRouter HTTP ${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content || data.choices?.[0]?.message?.reasoning || "";
      return content;
    }

    if (provider === "mistral") {
      const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.MISTRAL_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: params.temperature ?? 0.3,
          max_tokens: params.maxTokens ?? 1024,
          response_format: params.jsonMode ? { type: "json_object" } : undefined,
        }),
        signal: AbortSignal.timeout(providerTimeoutMs),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 503) this.recordFailure("mistral", true);
        throw new Error(`Mistral HTTP ${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      return data.choices?.[0]?.message?.content || "";
    }

    if (provider === "cloudflare") {
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.CLOUDFLARE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages,
            max_tokens: params.maxTokens ?? 1024,
          }),
          signal: AbortSignal.timeout(providerTimeoutMs),
        }
      );
      const neurons = res.headers.get("cf-ai-neurons");
      if (neurons) {
        console.log(`[Cloudflare Workers AI] Quota neurons consumed: ${neurons}`);
      }
      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 503) {
          this.recordFailure("cloudflare", true);
          throw new Error(`Cloudflare Workers AI unavailable (HTTP ${res.status})`);
        }
        throw new Error(`Cloudflare HTTP ${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      const content =
        data.result?.response ??
        data.result?.choices?.[0]?.message?.content ??
        data.result;
      if (typeof content === "string") return content;
      if (typeof content === "object" && content !== null) return JSON.stringify(content);
      return String(content ?? "");
    }

    if (provider === "gemini") {
      try {
        const resp = await GeminiProvider.generateContent(
          {
            systemPrompt: params.systemPrompt,
            userPrompt: params.userPrompt,
            temperature: params.temperature,
            maxTokens: params.maxTokens,
            jsonMode: params.jsonMode,
          },
          model
        );
        return resp.text;
      } catch (err: any) {
        if (err.message.includes("429") || err.message.includes("503")) {
          this.recordFailure("gemini", true);
        }
        throw err;
      }
    }

    throw new Error(`Unsupported provider: ${provider}`);
  }

  /**
   * Health Diagnostics across all 10 services.
   */
  public static async checkAllHealth(): Promise<Record<string, ProviderHealth>> {
    const health: Record<string, ProviderHealth> = {};

    // 1. Groq
    if (process.env.GROQ_API_KEY) {
      const start = Date.now();
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "qwen/qwen3.8-27b",
            messages: [{ role: "user", content: "Ping" }],
            max_tokens: 5,
          }),
        });
        health.groq = {
          provider: "Groq LPU",
          configured: true,
          status: res.ok ? "HEALTHY" : "DEGRADED",
          latencyMs: Date.now() - start,
          activeModel: "qwen/qwen3.8-27b",
          lastChecked: new Date().toISOString(),
        };
      } catch (e: any) {
        health.groq = {
          provider: "Groq LPU",
          configured: true,
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.groq = { provider: "Groq LPU", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 2. OpenRouter
    if (process.env.OPENROUTER_API_KEY) {
      const start = Date.now();
      try {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "openrouter/free",
            messages: [{ role: "user", content: "Ping" }],
            max_tokens: 5,
          }),
        });
        health.openrouter = {
          provider: "OpenRouter Unified (Free Tier)",
          configured: true,
          status: res.ok ? "HEALTHY" : "DEGRADED",
          latencyMs: Date.now() - start,
          activeModel: "openrouter/free",
          lastChecked: new Date().toISOString(),
        };
      } catch (e: any) {
        health.openrouter = {
          provider: "OpenRouter Unified (Free Tier)",
          configured: true,
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.openrouter = { provider: "OpenRouter Unified (Free Tier)", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 3. Mistral
    if (process.env.MISTRAL_API_KEY) {
      const start = Date.now();
      try {
        const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.MISTRAL_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "ministral-8b-latest",
            messages: [{ role: "user", content: "Ping" }],
            max_tokens: 5,
          }),
        });
        health.mistral = {
          provider: "Mistral AI",
          configured: true,
          status: res.ok ? "HEALTHY" : "DEGRADED",
          latencyMs: Date.now() - start,
          activeModel: "ministral-8b-latest",
          lastChecked: new Date().toISOString(),
        };
      } catch (e: any) {
        health.mistral = {
          provider: "Mistral AI",
          configured: true,
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.mistral = { provider: "Mistral AI", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 4. Cloudflare Workers AI
    if (process.env.CLOUDFLARE_API_KEY && process.env.CLOUDFLARE_ACCOUNT_ID) {
      const start = Date.now();
      try {
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/meta/llama-3.1-8b-instruct`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.CLOUDFLARE_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messages: [{ role: "user", content: "Ping" }],
              max_tokens: 5,
            }),
          }
        );
        health.cloudflare = {
          provider: "Cloudflare Workers AI",
          configured: true,
          status: res.ok ? "HEALTHY" : "DEGRADED",
          latencyMs: Date.now() - start,
          activeModel: "@cf/meta/llama-3.1-8b-instruct",
          lastChecked: new Date().toISOString(),
        };
      } catch (e: any) {
        health.cloudflare = {
          provider: "Cloudflare Workers AI",
          configured: true,
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.cloudflare = { provider: "Cloudflare Workers AI", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 5. Google Gemini Direct
    if (process.env.GEMINI_API_KEY) {
      const start = Date.now();
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: "Ping" }] }],
            }),
            signal: AbortSignal.timeout(8000),
          }
        );
        health.gemini = {
          provider: "Google Gemini AI Studio",
          configured: true,
          status: res.ok ? "HEALTHY" : "DEGRADED",
          latencyMs: Date.now() - start,
          activeModel: "gemini-2.5-flash",
          lastChecked: new Date().toISOString(),
        };
      } catch (e: any) {
        health.gemini = {
          provider: "Google Gemini AI Studio",
          configured: true,
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.gemini = { provider: "Google Gemini AI Studio", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 6. GitHub
    if (process.env.GITHUB_TOKEN) {
      const start = Date.now();
      try {
        const res = await fetch("https://api.github.com/user", {
          headers: {
            Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
            "User-Agent": "Veyrai-Platform",
          },
        });
        health.github = {
          provider: "GitHub REST API v3",
          configured: true,
          status: res.ok ? "HEALTHY" : "DEGRADED",
          latencyMs: Date.now() - start,
          lastChecked: new Date().toISOString(),
        };
      } catch (e: any) {
        health.github = {
          provider: "GitHub REST API v3",
          configured: true,
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.github = { provider: "GitHub REST API v3", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 7. Firecrawl
    if (process.env.FIRECRAWL_API_KEY) {
      health.firecrawl = {
        provider: "Firecrawl Web Intelligence",
        configured: true,
        status: "HEALTHY",
        lastChecked: new Date().toISOString(),
      };
    } else {
      health.firecrawl = { provider: "Firecrawl Web Intelligence", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 8. Resend
    if (process.env.RESEND_API_KEY) {
      health.resend = {
        provider: "Resend Email Infrastructure",
        configured: true,
        status: "HEALTHY",
        lastChecked: new Date().toISOString(),
      };
    } else {
      health.resend = { provider: "Resend Email Infrastructure", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 9. Cartesia Standalone (Sonic + Ink)
    if (process.env.CARTESIA_API_KEY) {
      health.cartesia = {
        provider: "Cartesia Sonic-3.6 & Ink-2",
        configured: true,
        status: "HEALTHY",
        lastChecked: new Date().toISOString(),
      };
    } else {
      health.cartesia = { provider: "Cartesia Sonic-3.6 & Ink-2", configured: false, status: "NOT_CONFIGURED", lastChecked: new Date().toISOString() };
    }

    // 10. Cartesia Managed Agents + Dynamic Hosted LLM Catalogue
    if (process.env.CARTESIA_API_KEY) {
      const maStart = Date.now();
      try {
        const catalogue = await CartesiaModelDiscoveryService.discoverModels();
        health.cartesia_managed_agents = {
          provider: "Cartesia Managed Agents",
          configured: EnvConfig.isCartesiaManagedAgentsEnabled(),
          status:
            catalogue.models.length > 0
              ? EnvConfig.isCartesiaManagedAgentsEnabled()
                ? "HEALTHY"
                : "DEGRADED"
              : "UNAVAILABLE",
          latencyMs: Date.now() - maStart,
          activeModel: catalogue.models[0]?.id || undefined,
          lastChecked: new Date().toISOString(),
          error: !EnvConfig.isCartesiaManagedAgentsEnabled()
            ? "Feature flag CARTESIA_MANAGED_AGENTS_ENABLED=false (standalone mode active)"
            : catalogue.error,
        };
      } catch (e: any) {
        health.cartesia_managed_agents = {
          provider: "Cartesia Managed Agents",
          configured: EnvConfig.isCartesiaManagedAgentsEnabled(),
          status: "UNAVAILABLE",
          lastChecked: new Date().toISOString(),
          error: e.message,
        };
      }
    } else {
      health.cartesia_managed_agents = {
        provider: "Cartesia Managed Agents",
        configured: false,
        status: "NOT_CONFIGURED",
        lastChecked: new Date().toISOString(),
      };
    }

    return health;
  }

  /**
   * Resolves a validated Managed Agent routing recommendation without treating
   * Managed Agents as a general-purpose backend Chat Completions endpoint.
   */
  public static async getManagedAgentRoutingPlan(
    profile: ManagedInterviewProfile = "FAST_INTERVIEW"
  ) {
    if (!EnvConfig.isCartesiaManagedAgentsEnabled() || !EnvConfig.getCartesiaApiKey()) {
      return {
        useManagedAgent: false,
        fallbackRoute: this.selectRoute("FAST_INTERVIEW_TURN"),
        reason: "CARTESIA_MANAGED_AGENTS_ENABLED is disabled or CARTESIA_API_KEY missing.",
      };
    }

    const recommendation = await CartesiaModelDiscoveryService.selectBestModelForProfile(profile);
    return {
      useManagedAgent: true,
      agentProvider: "cartesia_managed_agent" as const,
      recommendation,
      fallbackRoute: this.selectRoute("FAST_INTERVIEW_TURN"),
    };
  }

  /**
   * Scrapes web content and formats as markdown using Firecrawl Web Intelligence (v2 API).
   */
  public static async scrapeUrlWithFirecrawl(url: string): Promise<string> {
    const apiKey = process.env.FIRECRAWL_API_KEY;
    if (!apiKey) {
      throw new Error("FIRECRAWL_API_KEY not configured");
    }

    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url,
        formats: ["markdown"],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Firecrawl scrape failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const markdown = data.data?.markdown || data.markdown || "";
    return markdown;
  }

  /**
   * Dispatches transactional emails via Resend.
   */
  public static async sendTransactionalEmail(params: {
    to: string;
    subject: string;
    html: string;
  }): Promise<string> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error("RESEND_API_KEY not configured");
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Veyrai <onboarding@resend.dev>",
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend email dispatch failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    return data.id;
  }
}
