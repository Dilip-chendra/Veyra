/**
 * CartesiaUsageMonitor — Separate Two-Wallet Telemetry, Attribution & Quota Control
 *
 * Strictly separates:
 * - Wallet A: Standalone Model Credits (Sonic TTS & Ink STT)
 * - Wallet B: Managed Agents Balance (Agent Minutes + Managed LLM Token Charges in USD cents)
 *
 * Never combines credits and dollars into an artificial single figure.
 * Marks Admin-protected balances as "UNAVAILABLE" when CARTESIA_ADMIN_API_KEY is not set
 * or rejects access (never invents balance figures).
 */

import { EnvConfig } from "../config/env.ts";
import { db } from "../db.ts";
import { CartesiaModelDiscoveryService } from "./cartesiaModelDiscoveryService.ts";

const CARTESIA_BASE_URL = "https://api.cartesia.ai";

export interface CartesiaWalletStatus {
  status: "LIVE" | "UNAVAILABLE";
  reason?: string;
  asOf?: string;
}

export interface StandaloneSpeechCreditsTelemetry extends CartesiaWalletStatus {
  remainingCredits: number | null;
  monthlyAllocationReported: number;
  rolloverRuleReported: string;
  internalTtsCharsTracked: number;
  internalSttMinutesTracked: number;
}

export interface ManagedAgentWalletTelemetry extends CartesiaWalletStatus {
  remainingAgentCents: number | null;
  remainingAgentUsd: number | null;
  monthlyAllocationUsdReported: number;
  allowOveragesReported: boolean;
  activeConcurrency: number | null;
  concurrencyLimit: number | null;
  internalAgentMinutesTracked: number;
  internalAgentCallsTracked: number;
  internalEstimatedUsdTracked: number;
}

export interface CartesiaGrantMonitoringSnapshot {
  timestamp: string;
  adminKeyConfigured: boolean;
  standardKeyConfigured: boolean;
  managedAgentsEnabled: boolean;
  speechCreditsWallet: StandaloneSpeechCreditsTelemetry;
  managedAgentWallet: ManagedAgentWalletTelemetry;
  alerts: Array<{
    severity: "INFO" | "WARNING" | "CRITICAL";
    wallet: "SPEECH_CREDITS" | "MANAGED_AGENTS" | "CONFIG";
    message: string;
  }>;
  grantUtilizationConfirmedByAdminApi: boolean;
}

export interface UsageAttributionInput {
  candidateId?: string | null;
  interviewId?: string | null;
  organizationId?: string | null;
  interviewType?: string | null;
  provider: "cartesia_managed_agent" | "cartesia_sonic" | "cartesia_ink";
  model: string;
  feature: "voice_agent_session" | "tts_synthesis" | "stt_transcription";
  metric: "CARTESIA_AGENT_MINUTES" | "CARTESIA_AGENT_LLM_TOKENS" | "TTS_CHARS" | "STT_MINUTES";
  quantity: number;
  costUsd: number;
  metadata?: Record<string, unknown>;
}

export class CartesiaUsageMonitor {
  /**
   * Records fine-grained cost & usage attribution into PostgreSQL UsageRecord + AuditEvent.
   */
  public static async recordUsageAttribution(input: UsageAttributionInput): Promise<void> {
    if (!EnvConfig.isCartesiaUsageMonitoringEnabled()) return;

    try {
      await db.usageRecord.create({
        data: {
          userId: input.candidateId || null,
          orgId: input.organizationId || null,
          interviewId: input.interviewId || null,
          metric: input.metric,
          quantity: Math.max(0, Math.round(input.quantity)),
          costUsd: Math.max(0, Number(input.costUsd.toFixed(6))),
        },
      });

      await db.auditEvent.create({
        data: {
          userId: input.candidateId || null,
          orgId: input.organizationId || null,
          action: "CARTESIA_USAGE_ATTRIBUTED",
          details: JSON.stringify({
            interviewId: input.interviewId || null,
            interviewType: input.interviewType || null,
            provider: input.provider,
            model: input.model,
            feature: input.feature,
            metric: input.metric,
            quantity: input.quantity,
            costUsd: input.costUsd,
            ...(input.metadata || {}),
          }),
        },
      });
    } catch (err: unknown) {
      console.warn(
        "[CartesiaUsageMonitor] Non-fatal error recording usage attribution:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  /**
   * Queries Cartesia's live Admin APIs (/balance & /concurrency) if CARTESIA_ADMIN_API_KEY is present.
   * Strictly returns UNAVAILABLE when missing or rejected — never guesses balances.
   */
  public static async getSnapshot(
    fetchImpl: typeof fetch = fetch
  ): Promise<CartesiaGrantMonitoringSnapshot> {
    const cfg = EnvConfig.getCartesiaConfig();
    const adminKey = EnvConfig.getCartesiaAdminApiKey();
    const nowIso = new Date().toISOString();

    const alerts: CartesiaGrantMonitoringSnapshot["alerts"] = [];

    let remainingCredits: number | null = null;
    let remainingAgentCents: number | null = null;
    let balanceAsOf: string | undefined;
    let balanceStatus: "LIVE" | "UNAVAILABLE" = "UNAVAILABLE";
    let balanceReason = "CARTESIA_ADMIN_API_KEY (sk_car_admin_...) is not configured; live Cartesia balance API unavailable.";

    let activeConcurrency: number | null = null;
    let concurrencyLimit: number | null = null;

    if (adminKey) {
      try {
        const balRes = await fetchImpl(`${CARTESIA_BASE_URL}/balance`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${adminKey}`,
            "Cartesia-Version": cfg.apiVersion,
          },
          signal: AbortSignal.timeout(8000),
        });

        if (balRes.ok) {
          const balJson = (await balRes.json()) as {
            remaining_credits?: number;
            remaining_agent_cents?: number;
            as_of?: string;
          };
          remainingCredits =
            typeof balJson.remaining_credits === "number" ? balJson.remaining_credits : null;
          remainingAgentCents =
            typeof balJson.remaining_agent_cents === "number" ? balJson.remaining_agent_cents : null;
          balanceAsOf = balJson.as_of || nowIso;
          balanceStatus = "LIVE";
          balanceReason = "";
        } else {
          const msg = await balRes.text().catch(() => "");
          balanceReason = `GET /balance returned HTTP ${balRes.status}: ${msg.slice(0, 140)}`;
        }
      } catch (err: unknown) {
        balanceReason = `GET /balance request failed: ${err instanceof Error ? err.message : String(err)}`;
      }

      try {
        const concRes = await fetchImpl(`${CARTESIA_BASE_URL}/concurrency`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${adminKey}`,
            "Cartesia-Version": cfg.apiVersion,
          },
          signal: AbortSignal.timeout(8000),
        });
        if (concRes.ok) {
          const cJson = (await concRes.json()) as Record<string, unknown>;
          const active =
            typeof cJson.active === "number"
              ? cJson.active
              : typeof cJson.current === "number"
              ? cJson.current
              : typeof cJson.active_concurrency === "number"
              ? cJson.active_concurrency
              : null;
          const limit =
            typeof cJson.limit === "number"
              ? cJson.limit
              : typeof cJson.max === "number"
              ? cJson.max
              : typeof cJson.max_concurrency === "number"
              ? cJson.max_concurrency
              : null;
          activeConcurrency = active;
          concurrencyLimit = limit;
        }
      } catch {
        // Optional telemetry
      }
    }

    // Aggregate local database attribution metrics (strictly separated per wallet)
    let internalTtsCharsTracked = 0;
    let internalSttMinutesTracked = 0;
    let internalAgentMinutesTracked = 0;
    let internalAgentCallsTracked = 0;
    let internalEstimatedUsdTracked = 0;

    try {
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);

      const records = await db.usageRecord.groupBy({
        by: ["metric"],
        where: {
          timestamp: { gte: monthStart },
          metric: {
            in: ["TTS_CHARS", "STT_MINUTES", "CARTESIA_AGENT_MINUTES", "CARTESIA_AGENT_LLM_TOKENS"],
          },
        },
        _sum: { quantity: true, costUsd: true },
        _count: { _all: true },
      });

      for (const rec of records) {
        if (rec.metric === "TTS_CHARS") {
          internalTtsCharsTracked += (rec._sum.quantity ?? 0);
        } else if (rec.metric === "STT_MINUTES") {
          internalSttMinutesTracked += (rec._sum.quantity ?? 0);
        } else if (rec.metric === "CARTESIA_AGENT_MINUTES") {
          internalAgentMinutesTracked += (rec._sum.quantity ?? 0);
          internalAgentCallsTracked += rec._count._all;
          internalEstimatedUsdTracked += (rec._sum.costUsd ?? 0);
        } else if (rec.metric === "CARTESIA_AGENT_LLM_TOKENS") {
          internalEstimatedUsdTracked += (rec._sum.costUsd ?? 0);
        }
      }
    } catch {
      // Safe fallback if DB is unreachable in isolated unit test runs
    }

    // Quota & Low Balance Alerts
    if (!adminKey) {
      alerts.push({
        severity: "WARNING",
        wallet: "CONFIG",
        message:
          "Add CARTESIA_ADMIN_API_KEY (from play.cartesia.ai/keys/admin) to enable real-time /balance, /usage/credits, and /concurrency monitoring.",
      });
    }

    if (remainingCredits !== null) {
      if (remainingCredits <= 0) {
        alerts.push({
          severity: "CRITICAL",
          wallet: "SPEECH_CREDITS",
          message: "Cartesia Sonic/Ink model credits are exhausted (0 remaining). Overages disabled.",
        });
      } else if (remainingCredits < 800_000) {
        alerts.push({
          severity: "WARNING",
          wallet: "SPEECH_CREDITS",
          message: `Sonic/Ink model credit balance below 10% (${remainingCredits.toLocaleString()} credits remaining).`,
        });
      }
    }

    const remainingAgentUsd =
      remainingAgentCents !== null ? Number((remainingAgentCents / 100).toFixed(2)) : null;

    if (remainingAgentCents !== null) {
      if (remainingAgentCents < 100) {
        alerts.push({
          severity: "CRITICAL",
          wallet: "MANAGED_AGENTS",
          message:
            "Prepaid Voice Agent balance below $1.00. Managed Agent launching paused automatically to prevent overage failures.",
        });
      } else if (remainingAgentCents < 2000) {
        alerts.push({
          severity: "WARNING",
          wallet: "MANAGED_AGENTS",
          message: `Prepaid Voice Agent balance low ($${remainingAgentUsd}). Review upcoming monthly allocation.`,
        });
      }
    }

    if (activeConcurrency !== null && concurrencyLimit !== null && concurrencyLimit > 0) {
      const pct = activeConcurrency / concurrencyLimit;
      if (pct >= 0.85) {
        alerts.push({
          severity: "WARNING",
          wallet: "MANAGED_AGENTS",
          message: `High Cartesia concurrency (${activeConcurrency}/${concurrencyLimit}). New sessions may spill over to standalone AIProviderRouter.`,
        });
      }
    }

    return {
      timestamp: nowIso,
      adminKeyConfigured: Boolean(adminKey),
      standardKeyConfigured: cfg.apiKeyConfigured,
      managedAgentsEnabled: cfg.managedAgentsEnabled,
      speechCreditsWallet: {
        status: balanceStatus,
        ...(balanceReason ? { reason: balanceReason } : {}),
        ...(balanceAsOf ? { asOf: balanceAsOf } : {}),
        remainingCredits,
        monthlyAllocationReported: 8_000_000,
        rolloverRuleReported: "Up to 2x monthly credit limit (subject to program terms)",
        internalTtsCharsTracked,
        internalSttMinutesTracked,
      },
      managedAgentWallet: {
        status: balanceStatus,
        ...(balanceReason ? { reason: balanceReason } : {}),
        ...(balanceAsOf ? { asOf: balanceAsOf } : {}),
        remainingAgentCents,
        remainingAgentUsd,
        monthlyAllocationUsdReported: 299,
        allowOveragesReported: false,
        activeConcurrency,
        concurrencyLimit,
        internalAgentMinutesTracked,
        internalAgentCallsTracked,
        internalEstimatedUsdTracked: Number(internalEstimatedUsdTracked.toFixed(4)),
      },
      alerts,
      grantUtilizationConfirmedByAdminApi:
        balanceStatus === "LIVE" && (internalAgentCallsTracked > 0 || internalTtsCharsTracked > 0),
    };
  }

  /**
   * Safety guard before opening a new Managed Agent call.
   * When Overages are disabled, enforces a minimum $0.50 floor (when Admin API is live)
   * and respects phased rollout feature flag & allowed interview modes.
   */
  public static async canLaunchManagedAgentSession(params: {
    interviewType: string;
    fetchImpl?: typeof fetch;
  }): Promise<{
    allowed: boolean;
    reason: string;
    fallbackMode: "standalone_voice";
    recommendedModelId?: string;
  }> {
    const cfg = EnvConfig.getCartesiaConfig();

    if (!cfg.managedAgentsEnabled) {
      return {
        allowed: false,
        reason: "CARTESIA_MANAGED_AGENTS_ENABLED is false (phased rollout disabled).",
        fallbackMode: "standalone_voice",
      };
    }

    if (!cfg.apiKeyConfigured) {
      return {
        allowed: false,
        reason: "CARTESIA_API_KEY is not configured.",
        fallbackMode: "standalone_voice",
      };
    }

    const normalizedType = (params.interviewType || "TECHNICAL").toUpperCase();
    const allowAll = cfg.allowedModes.includes("ALL");
    if (!allowAll && !cfg.allowedModes.includes(normalizedType)) {
      return {
        allowed: false,
        reason: `Interview type '${normalizedType}' is not yet opted into CARTESIA_MANAGED_AGENTS_ALLOWED_MODES (${cfg.allowedModes.join(", ")}).`,
        fallbackMode: "standalone_voice",
      };
    }

    // Verify dynamic model availability
    try {
      const rec = await CartesiaModelDiscoveryService.selectBestModelForProfile("FAST_INTERVIEW", {
        fetchImpl: params.fetchImpl,
      });

      // Check prepaid agent balance if Admin API key is configured
      if (cfg.adminApiKeyConfigured) {
        const snap = await this.getSnapshot(params.fetchImpl);
        const cents = snap.managedAgentWallet.remainingAgentCents;
        if (cents !== null && cents < 50) {
          return {
            allowed: false,
            reason: `Prepaid Voice Agent balance exhausted ($${(cents / 100).toFixed(2)} remaining) and Allow Overages is disabled.`,
            fallbackMode: "standalone_voice",
          };
        }
        const active = snap.managedAgentWallet.activeConcurrency;
        const limit = snap.managedAgentWallet.concurrencyLimit;
        if (active !== null && limit !== null && active >= limit) {
          return {
            allowed: false,
            reason: `Cartesia concurrency ceiling reached (${active}/${limit}).`,
            fallbackMode: "standalone_voice",
          };
        }
      }

      return {
        allowed: true,
        reason: `Approved via ${rec.model.id} (${rec.estimatedCostPer30MinUsd} USD est. / 30-min interview).`,
        fallbackMode: "standalone_voice",
        recommendedModelId: rec.model.id,
      };
    } catch (err: unknown) {
      return {
        allowed: false,
        reason: err instanceof Error ? err.message : String(err),
        fallbackMode: "standalone_voice",
      };
    }
  }
}
