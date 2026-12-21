export type GeminiBillingMode = "STRICT_FREE" | "PROGRAM_CREDITS" | "NORMAL_PAID";

export interface GeminiRequestParams {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
}

export interface GeminiResponse {
  text: string;
  model: string;
  latencyMs: number;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  costClassification: "FREE_TIER" | "PROGRAM_CREDITS" | "PAID_ESTIMATED";
}

/**
 * GeminiProvider — First-Class Google AI / Gemini Cloud Provider
 * 
 * Implements clean isolation, structured outputs, usage telemetry,
 * exponential backoff, and strict quota/billing mode governance.
 */
export class GeminiProvider {
  public static getBillingMode(): GeminiBillingMode {
    const mode = process.env.AI_BILLING_MODE;
    if (mode === "PROGRAM_CREDITS") return "PROGRAM_CREDITS";
    if (mode === "NORMAL_PAID") return "NORMAL_PAID";
    return "STRICT_FREE"; // Default: zero-cost preservation
  }

  public static getActiveModel(): string {
    return process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  }

  public static getProjectId(): string | undefined {
    return process.env.GEMINI_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
  }

  public static getLocation(): string {
    return process.env.GEMINI_LOCATION || "us-central1";
  }

  /**
   * Asserts whether a model execution is permitted under the active billing policy.
   */
  public static assertPolicyCompliance(model: string): void {
    const mode = this.getBillingMode();
    const strictFree =
      process.env.STRICT_FREE_MODE === "true" ||
      process.env.FREE_ONLY === "true" ||
      mode === "STRICT_FREE";

    if (strictFree) {
      // In strict free mode, verify model is free-tier eligible
      const freeEligible =
        model.includes("flash") ||
        model.includes("latest") ||
        model.startsWith("gemini-1.5-flash") ||
        model.startsWith("gemini-2.0-flash") ||
        model.startsWith("gemini-2.5-flash") ||
        model.startsWith("gemini-3-flash") ||
        model.startsWith("gemini-3.5-flash") ||
        model.startsWith("gemini-3.8-flash");

      if (!freeEligible) {
        throw new Error(
          `[POLICY_VIOLATION] Model "${model}" is not permitted under STRICT_FREE mode. Use PROGRAM_CREDITS or NORMAL_PAID mode.`
        );
      }
    }
  }

  /**
   * Generates content using Google Gemini API with telemetry and error backoff.
   */
  public static async generateContent(
    params: GeminiRequestParams,
    overrideModel?: string
  ): Promise<GeminiResponse> {
    const model = overrideModel || this.getActiveModel();
    this.assertPolicyCompliance(model);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured in environment");
    }

    const start = Date.now();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const body = {
      contents: [
        {
          role: "user",
          parts: [{ text: `${params.systemPrompt}\n\n${params.userPrompt}` }],
        },
      ],
      generationConfig: {
        temperature: params.temperature ?? 0.3,
        maxOutputTokens: params.maxTokens ?? 1024,
        responseMimeType: params.jsonMode ? "application/json" : undefined,
      },
    };

    let attempt = 0;
    const maxAttempts = 2;

    while (attempt < maxAttempts) {
      attempt++;
      try {
        const controller = new AbortController();
        const timeoutMs = 8000;
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        if (params.signal) {
          params.signal.addEventListener("abort", () => controller.abort());
        }

        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (!res.ok) {
          const errText = await res.text();
          if ((res.status === 429 || res.status === 503) && attempt < maxAttempts) {
            console.warn(`[GeminiProvider] Transient HTTP ${res.status}, backing off 1000ms...`);
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          throw new Error(`Gemini HTTP ${res.status}: ${errText}`);
        }

        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const usage = {
          promptTokens: data.usageMetadata?.promptTokenCount || 0,
          completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
          totalTokens: data.usageMetadata?.totalTokenCount || 0,
        };

        const mode = this.getBillingMode();
        const costClassification =
          mode === "PROGRAM_CREDITS"
            ? "PROGRAM_CREDITS"
            : mode === "NORMAL_PAID"
            ? "PAID_ESTIMATED"
            : "FREE_TIER";

        return {
          text,
          model,
          latencyMs: Date.now() - start,
          usage,
          costClassification,
        };
      } catch (err: any) {
        if (attempt >= maxAttempts) {
          throw err;
        }
      }
    }

    throw new Error(`[GeminiProvider] Failed to generate content after ${maxAttempts} attempts`);
  }

  /**
   * Health check diagnostic for Gemini service.
   */
  public static async checkHealth(): Promise<{
    configured: boolean;
    status: "HEALTHY" | "DEGRADED" | "UNAVAILABLE" | "NOT_CONFIGURED";
    latencyMs?: number;
    model: string;
    billingMode: GeminiBillingMode;
    error?: string;
  }> {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = this.getActiveModel();
    const billingMode = this.getBillingMode();

    if (!apiKey) {
      return {
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        billingMode,
      };
    }

    const start = Date.now();
    try {
      const result = await this.generateContent({
        systemPrompt: "You are a health checker.",
        userPrompt: "Respond with PONG.",
        maxTokens: 50,
      });

      return {
        configured: true,
        status: result.text.includes("PONG") ? "HEALTHY" : "DEGRADED",
        latencyMs: Date.now() - start,
        model,
        billingMode,
      };
    } catch (e: any) {
      return {
        configured: true,
        status: "UNAVAILABLE",
        latencyMs: Date.now() - start,
        model,
        billingMode,
        error: e.message,
      };
    }
  }
}
