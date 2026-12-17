/**
 * FoundingAccessService — VEYRAI FOUNDING ACCESS — 8 MONTHS FREE
 *
 * Implements transparent 8-month free access from individual activation date:
 * - Zero subscription charge during offer period
 * - Zero payment card required
 * - Zero automatic paid renewal (hard invariant: autoRenew = false)
 * - Zero surprise invoices (stops cleanly at published fair-use cap)
 * - No fake countdowns or fake remaining seat counters
 * - Configurable eligibility, window dates, capacity, fair-use caps, and expiry notifications
 */

import crypto from "crypto";
import { db } from "../db.ts";
import { recordLiveAnalyticsEventPrisma } from "../analytics/liveAnalyticsLedger.ts";

export type FoundingOfferStatus = "ACTIVE" | "PAUSED" | "CLOSED";

export interface FoundingAccessConfigData {
  id: string;
  offerName: string;
  status: FoundingOfferStatus;
  freeMonthsDuration: number;
  maxFoundingAccounts: number;
  eligibleAccountTypes: Array<"CANDIDATE" | "EMPLOYER">;
  candidateFairUseMonthlyCap: number;
  employerPilotCap: number;
  requireEmailVerification: boolean;
  oneGrantPerDevice: boolean;
  notifyBeforeExpiryDays: number;
  offerStartsAt: Date | null;
  offerClosesAt: Date | null;
}

export interface FoundingAccessGrantRecord {
  id: string;
  userId: string;
  accountType: "CANDIDATE" | "EMPLOYER";
  status: "ACTIVE" | "EXPIRED" | "UPGRADED" | "REVOKED";
  activatedAt: Date;
  expiresAt: Date;
  autoRenew: boolean;
  paymentCardRequired: boolean;
  explicitRenewalConsent: boolean;
  monthlyFairUseCap: number;
  totalInterviewsUsed: number;
  expiryNotificationSentAt: Date | null;
  upgradedPlan: string | null;
  upgradedAt: Date | null;
  deviceInstallationId: string | null;
}

export interface UserFoundingStatus {
  hasGrant: boolean;
  isActive: boolean;
  isExpired: boolean;
  fairUseCapReached: boolean;
  grant: FoundingAccessGrantRecord | null;
  config: FoundingAccessConfigData;
  usedThis30DayCycle: number;
  remainingThis30DayCycle: number;
  daysRemaining: number;
  needsExpiryNotification: boolean;
  estimatedAiCostUsd: number;
}

export const DEFAULT_FOUNDING_ACCESS_CONFIG: FoundingAccessConfigData = {
  id: "FOUNDING_ACCESS_8M",
  offerName: "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
  status: "ACTIVE",
  freeMonthsDuration: 8,
  maxFoundingAccounts: 500,
  eligibleAccountTypes: ["CANDIDATE", "EMPLOYER"],
  candidateFairUseMonthlyCap: 12,
  employerPilotCap: 25,
  requireEmailVerification: true,
  oneGrantPerDevice: true,
  notifyBeforeExpiryDays: 14,
  offerStartsAt: null,
  offerClosesAt: null,
};

export function addCalendarMonths(start: Date, months: number): Date {
  const result = new Date(start.getTime());
  const originalDay = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + months);
  // Clamp month-end overflow (e.g., Jan 31 + 1 month -> Feb 28/29 instead of Mar 3)
  if (result.getUTCDate() < originalDay) {
    result.setUTCDate(0);
  }
  return result;
}

const FOUNDING_CACHE_TTL_MS = 30_000;
let cachedConfig: { expiresAt: number; value: FoundingAccessConfigData } | null = null;
let cachedSeatSummary: {
  expiresAt: number;
  value: {
    config: FoundingAccessConfigData;
    activatedGenuineAccounts: number;
    remainingCapacity: number;
    offerCurrentlyOpen: boolean;
  };
} | null = null;

export class FoundingAccessService {
  public static clearCache(): void {
    cachedConfig = null;
    cachedSeatSummary = null;
  }

  /**
   * Retrieves configurable VEYRAI FOUNDING ACCESS settings from DB (or safe defaults).
   */
  public static async getConfig(): Promise<FoundingAccessConfigData> {
    if (cachedConfig && cachedConfig.expiresAt > Date.now()) {
      return cachedConfig.value;
    }
    try {
      const rows = (await db.$queryRawUnsafe(
        `SELECT * FROM "FoundingAccessConfig" WHERE "id" = 'FOUNDING_ACCESS_8M' LIMIT 1`
      )) as Array<Record<string, any>>;

      if (!rows || rows.length === 0) {
        await db.$executeRawUnsafe(
          `INSERT INTO "FoundingAccessConfig" ("id", "offerName", "status", "freeMonthsDuration", "maxFoundingAccounts", "eligibleAccountTypes", "candidateFairUseMonthlyCap", "employerPilotCap", "requireEmailVerification", "oneGrantPerDevice", "notifyBeforeExpiryDays")
           VALUES ('FOUNDING_ACCESS_8M', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT ("id") DO NOTHING`,
          DEFAULT_FOUNDING_ACCESS_CONFIG.offerName,
          DEFAULT_FOUNDING_ACCESS_CONFIG.status,
          DEFAULT_FOUNDING_ACCESS_CONFIG.freeMonthsDuration,
          DEFAULT_FOUNDING_ACCESS_CONFIG.maxFoundingAccounts,
          DEFAULT_FOUNDING_ACCESS_CONFIG.eligibleAccountTypes.join(","),
          DEFAULT_FOUNDING_ACCESS_CONFIG.candidateFairUseMonthlyCap,
          DEFAULT_FOUNDING_ACCESS_CONFIG.employerPilotCap,
          DEFAULT_FOUNDING_ACCESS_CONFIG.requireEmailVerification,
          DEFAULT_FOUNDING_ACCESS_CONFIG.oneGrantPerDevice,
          DEFAULT_FOUNDING_ACCESS_CONFIG.notifyBeforeExpiryDays
        ).catch(() => {});
        return { ...DEFAULT_FOUNDING_ACCESS_CONFIG };
      }

      const row = rows[0];
      const types = String(row.eligibleAccountTypes || "CANDIDATE,EMPLOYER")
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s): s is "CANDIDATE" | "EMPLOYER" => s === "CANDIDATE" || s === "EMPLOYER");

      const cfg: FoundingAccessConfigData = {
        id: row.id,
        offerName: row.offerName || DEFAULT_FOUNDING_ACCESS_CONFIG.offerName,
        status: (row.status as FoundingOfferStatus) || "ACTIVE",
        freeMonthsDuration: Number(row.freeMonthsDuration) || 8,
        maxFoundingAccounts: Number(row.maxFoundingAccounts) || 500,
        eligibleAccountTypes: types.length > 0 ? types : ["CANDIDATE", "EMPLOYER"],
        candidateFairUseMonthlyCap: Number(row.candidateFairUseMonthlyCap) || 12,
        employerPilotCap: Number(row.employerPilotCap) || 25,
        requireEmailVerification: Boolean(row.requireEmailVerification ?? true),
        oneGrantPerDevice: Boolean(row.oneGrantPerDevice ?? true),
        notifyBeforeExpiryDays: Number(row.notifyBeforeExpiryDays) || 14,
        offerStartsAt: row.offerStartsAt ? new Date(row.offerStartsAt) : null,
        offerClosesAt: row.offerClosesAt ? new Date(row.offerClosesAt) : null,
      };
      cachedConfig = { expiresAt: Date.now() + FOUNDING_CACHE_TTL_MS, value: cfg };
      return cfg;
    } catch {
      return { ...DEFAULT_FOUNDING_ACCESS_CONFIG };
    }
  }

  public static async updateConfig(
    updates: Partial<Omit<FoundingAccessConfigData, "id">>
  ): Promise<FoundingAccessConfigData> {
    const current = await this.getConfig();
    const merged: FoundingAccessConfigData = {
      ...current,
      ...updates,
    };

    await db.$executeRawUnsafe(
      `INSERT INTO "FoundingAccessConfig" ("id", "offerName", "status", "freeMonthsDuration", "maxFoundingAccounts", "eligibleAccountTypes", "candidateFairUseMonthlyCap", "employerPilotCap", "requireEmailVerification", "oneGrantPerDevice", "notifyBeforeExpiryDays", "offerStartsAt", "offerClosesAt", "updatedAt")
       VALUES ('FOUNDING_ACCESS_8M', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP)
       ON CONFLICT ("id") DO UPDATE SET
         "offerName" = EXCLUDED."offerName",
         "status" = EXCLUDED."status",
         "freeMonthsDuration" = EXCLUDED."freeMonthsDuration",
         "maxFoundingAccounts" = EXCLUDED."maxFoundingAccounts",
         "eligibleAccountTypes" = EXCLUDED."eligibleAccountTypes",
         "candidateFairUseMonthlyCap" = EXCLUDED."candidateFairUseMonthlyCap",
         "employerPilotCap" = EXCLUDED."employerPilotCap",
         "requireEmailVerification" = EXCLUDED."requireEmailVerification",
         "oneGrantPerDevice" = EXCLUDED."oneGrantPerDevice",
         "notifyBeforeExpiryDays" = EXCLUDED."notifyBeforeExpiryDays",
         "offerStartsAt" = EXCLUDED."offerStartsAt",
         "offerClosesAt" = EXCLUDED."offerClosesAt",
         "updatedAt" = CURRENT_TIMESTAMP`,
      merged.offerName,
      merged.status,
      merged.freeMonthsDuration,
      merged.maxFoundingAccounts,
      merged.eligibleAccountTypes.join(","),
      merged.candidateFairUseMonthlyCap,
      merged.employerPilotCap,
      merged.requireEmailVerification,
      merged.oneGrantPerDevice,
      merged.notifyBeforeExpiryDays,
      merged.offerStartsAt,
      merged.offerClosesAt
    );

    this.clearCache();
    return this.getConfig();
  }

  /**
   * Computes authentic seat utilization excluding test-quarantined accounts.
   */
  public static async getRealSeatSummary(): Promise<{
    config: FoundingAccessConfigData;
    activatedGenuineAccounts: number;
    remainingCapacity: number;
    offerCurrentlyOpen: boolean;
  }> {
    if (cachedSeatSummary && cachedSeatSummary.expiresAt > Date.now()) {
      return cachedSeatSummary.value;
    }
    const config = await this.getConfig();
    let activatedGenuineAccounts = 0;

    try {
      const countRows = (await db.$queryRawUnsafe(
        `SELECT COUNT(*)::int AS cnt
         FROM "FoundingAccessGrant" fg
         LEFT JOIN "AccountClassificationRecord" acr ON acr."userId" = fg."userId"
         WHERE COALESCE(acr."excludedFromAnalytics", false) = false`
      )) as Array<{ cnt: number }>;
      activatedGenuineAccounts = Number(countRows?.[0]?.cnt || 0);
    } catch {
      activatedGenuineAccounts = 0;
    }

    const now = new Date();
    const withinWindow =
      (!config.offerStartsAt || now >= config.offerStartsAt) &&
      (!config.offerClosesAt || now <= config.offerClosesAt);
    const remainingCapacity = Math.max(0, config.maxFoundingAccounts - activatedGenuineAccounts);

    const summary = {
      config,
      activatedGenuineAccounts,
      remainingCapacity,
      offerCurrentlyOpen: config.status === "ACTIVE" && withinWindow && remainingCapacity > 0,
    };
    cachedSeatSummary = { expiresAt: Date.now() + FOUNDING_CACHE_TTL_MS, value: summary };
    return summary;
  }

  /**
   * Evaluates a user's Founding Access status, current 30-day fair-use usage,
   * expiry countdown, and AI operating cost.
   */
  public static async getUserFoundingStatus(userId: string): Promise<UserFoundingStatus> {
    const config = await this.getConfig();
    const defaultStatus: UserFoundingStatus = {
      hasGrant: false,
      isActive: false,
      isExpired: false,
      fairUseCapReached: false,
      grant: null,
      config,
      usedThis30DayCycle: 0,
      remainingThis30DayCycle: 0,
      daysRemaining: 0,
      needsExpiryNotification: false,
      estimatedAiCostUsd: 0,
    };

    if (!userId) return defaultStatus;

    try {
      const rows = (await db.$queryRawUnsafe(
        `SELECT * FROM "FoundingAccessGrant" WHERE "userId" = $1 LIMIT 1`,
        userId
      )) as Array<Record<string, any>>;

      if (!rows || rows.length === 0) return defaultStatus;

      const r = rows[0];
      const activatedAt = new Date(r.activatedAt);
      const expiresAt = new Date(r.expiresAt);
      const now = new Date();
      const isExpired = now >= expiresAt || r.status === "EXPIRED";

      if (isExpired && r.status === "ACTIVE") {
        // Transition cleanly to EXPIRED without auto-renewal or charges
        await db.$executeRawUnsafe(
          `UPDATE "FoundingAccessGrant" SET "status" = 'EXPIRED', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = $1`,
          r.id
        ).catch(() => {});
      }

      const cycleStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const usedThis30DayCycle = await db.interview
        .count({
          where: {
            userId,
            createdAt: { gte: cycleStart },
            status: { in: ["IN_PROGRESS", "ACTIVE_INTERVIEW", "COMPLETED", "WAITING_FOR_INPUT", "PROCESSING_INPUT"] },
          },
        })
        .catch(() => 0);

      const cap = Number(r.monthlyFairUseCap) || config.candidateFairUseMonthlyCap;
      const remainingThis30DayCycle = Math.max(0, cap - usedThis30DayCycle);
      const fairUseCapReached = remainingThis30DayCycle <= 0;
      const daysRemaining = isExpired
        ? 0
        : Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
      const needsExpiryNotification =
        !isExpired && daysRemaining <= config.notifyBeforeExpiryDays && !r.expiryNotificationSentAt;

      const usageAgg = await db.usageRecord
        .aggregate({
          where: { userId },
          _sum: { costUsd: true },
        })
        .catch(() => ({ _sum: { costUsd: 0 } }));

      const grant: FoundingAccessGrantRecord = {
        id: r.id,
        userId: r.userId,
        accountType: r.accountType === "EMPLOYER" ? "EMPLOYER" : "CANDIDATE",
        status: isExpired ? "EXPIRED" : r.status,
        activatedAt,
        expiresAt,
        autoRenew: false, // Hard invariant: never auto-renews
        paymentCardRequired: false,
        explicitRenewalConsent: Boolean(r.explicitRenewalConsent),
        monthlyFairUseCap: cap,
        totalInterviewsUsed: Number(r.totalInterviewsUsed) || 0,
        expiryNotificationSentAt: r.expiryNotificationSentAt ? new Date(r.expiryNotificationSentAt) : null,
        upgradedPlan: r.upgradedPlan || null,
        upgradedAt: r.upgradedAt ? new Date(r.upgradedAt) : null,
        deviceInstallationId: r.deviceInstallationId || null,
      };

      return {
        hasGrant: true,
        isActive: !isExpired && grant.status === "ACTIVE",
        isExpired,
        fairUseCapReached,
        grant,
        config,
        usedThis30DayCycle,
        remainingThis30DayCycle,
        daysRemaining,
        needsExpiryNotification,
        estimatedAiCostUsd: Number((usageAgg._sum?.costUsd || 0).toFixed(4)),
      };
    } catch {
      return defaultStatus;
    }
  }

  /**
   * Activates VEYRAI FOUNDING ACCESS — 8 MONTHS FREE for an eligible account.
   * Requires zero payment card, sets autoRenew = false, enforces fair-use caps and anti-abuse.
   */
  public static async activateFoundingAccess(params: {
    userId: string;
    installationId?: string | null;
  }): Promise<{
    activated: boolean;
    alreadyActive?: boolean;
    error?: string;
    status: UserFoundingStatus;
  }> {
    const existing = await this.getUserFoundingStatus(params.userId);
    if (existing.hasGrant) {
      return {
        activated: false,
        alreadyActive: existing.isActive,
        error: existing.isExpired
          ? "Your 8-month Founding Access period has concluded. Explicit upgrade consent is required to select a plan."
          : undefined,
        status: existing,
      };
    }

    const seatSummary = await this.getRealSeatSummary();
    const { config } = seatSummary;

    if (config.status !== "ACTIVE") {
      return {
        activated: false,
        error: `Founding Access campaign is currently ${config.status.toLowerCase()}.`,
        status: existing,
      };
    }

    const now = new Date();
    if (config.offerStartsAt && now < config.offerStartsAt) {
      return {
        activated: false,
        error: `Founding Access opens on ${config.offerStartsAt.toISOString().slice(0, 10)}.`,
        status: existing,
      };
    }
    if (config.offerClosesAt && now > config.offerClosesAt) {
      return {
        activated: false,
        error: "The Founding Access enrollment window has closed.",
        status: existing,
      };
    }
    if (seatSummary.remainingCapacity <= 0) {
      return {
        activated: false,
        error: "All configured Founding Access allocations have been claimed.",
        status: existing,
      };
    }

    const user = await db.user.findUnique({
      where: { id: params.userId },
      select: { id: true, role: true, emailVerified: true, trustState: true },
    });

    if (!user) {
      return { activated: false, error: "User account not found.", status: existing };
    }

    const accountType: "CANDIDATE" | "EMPLOYER" =
      user.role === "EMPLOYER" ? "EMPLOYER" : "CANDIDATE";

    if (!config.eligibleAccountTypes.includes(accountType)) {
      return {
        activated: false,
        error: `${accountType} accounts are not included in this Founding Access cohort.`,
        status: existing,
      };
    }

    if (config.requireEmailVerification && !user.emailVerified && user.role !== "ADMIN" && user.role !== "COFOUNDER") {
      return {
        activated: false,
        error: "Please verify your email address before activating VEYRAI FOUNDING ACCESS — 8 MONTHS FREE.",
        status: existing,
      };
    }

    if (config.oneGrantPerDevice && params.installationId) {
      const deviceRows = (await db.$queryRawUnsafe(
        `SELECT "id" FROM "FoundingAccessGrant" WHERE "deviceInstallationId" = $1 LIMIT 1`,
        params.installationId
      ).catch(() => [])) as Array<{ id: string }>;
      if (deviceRows.length > 0) {
        return {
          activated: false,
          error: "A Founding Access 8-Month grant has already been activated on this device.",
          status: existing,
        };
      }
    }

    const activatedAt = new Date();
    const expiresAt = addCalendarMonths(activatedAt, config.freeMonthsDuration);
    const fairUseCap =
      accountType === "EMPLOYER" ? config.employerPilotCap : config.candidateFairUseMonthlyCap;
    const grantId = `fa_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;

    await db.$executeRawUnsafe(
      `INSERT INTO "FoundingAccessGrant" ("id", "userId", "accountType", "status", "activatedAt", "expiresAt", "autoRenew", "paymentCardRequired", "explicitRenewalConsent", "monthlyFairUseCap", "totalInterviewsUsed", "deviceInstallationId")
       VALUES ($1, $2, $3, 'ACTIVE', $4, $5, false, false, false, $6, 0, $7)`,
      grantId,
      user.id,
      accountType,
      activatedAt,
      expiresAt,
      fairUseCap,
      params.installationId || null
    );

    await db.auditEvent
      .create({
        data: {
          userId: user.id,
          action: "FOUNDING_ACCESS_8M_ACTIVATED",
          details: JSON.stringify({
            grantId,
            accountType,
            activatedAt: activatedAt.toISOString(),
            expiresAt: expiresAt.toISOString(),
            freeMonthsDuration: config.freeMonthsDuration,
            fairUseCap,
            autoRenew: false,
            paymentCardRequired: false,
          }),
        },
      })
      .catch(() => {});

    this.clearCache();
    await recordLiveAnalyticsEventPrisma(db as any, {
      eventType: "FOUNDING_ACCESS_ACTIVATION",
      entityId: grantId,
      userId: user.id,
      metadata: { accountType },
    }).catch(() => {});
    const updated = await this.getUserFoundingStatus(user.id);
    return {
      activated: true,
      status: updated,
    };
  }

  /**
   * Explicitly records user consent before transitioning onto a paid plan after/near expiry.
   */
  public static async recordExplicitUpgradeConsent(params: {
    userId: string;
    targetPlan: string;
  }): Promise<void> {
    await db.$executeRawUnsafe(
      `UPDATE "FoundingAccessGrant"
       SET "explicitRenewalConsent" = true,
           "upgradedPlan" = $2,
           "upgradedAt" = CURRENT_TIMESTAMP,
           "status" = 'UPGRADED',
           "updatedAt" = CURRENT_TIMESTAMP
       WHERE "userId" = $1`,
      params.userId,
      params.targetPlan
    );

    this.clearCache();

    await db.auditEvent
      .create({
        data: {
          userId: params.userId,
          action: "FOUNDING_ACCESS_EXPLICIT_UPGRADE_CONSENT",
          details: JSON.stringify({
            targetPlan: params.targetPlan,
            consentedAt: new Date().toISOString(),
          }),
        },
      })
      .catch(() => {});
  }
}
