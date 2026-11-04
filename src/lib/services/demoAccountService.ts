import { db } from "../db.ts";
import { normalizeEmail, maskEmail } from "../auth.ts";

/**
 * Veyrai — Limited Lifetime Demo Account Service
 *
 * Provides a secure, server-authoritative, idempotent demo entitlement mechanism
 * for designated product demonstration accounts (e.g. dilipcreation427@gmail.com).
 *
 * Invariants & Security Boundaries:
 * 1. Finite Allowance: Grants exactly 3 lifetime interview credits. NEVER unlimited.
 * 2. Strict Idempotency: Grant is ledger-backed via InterviewEntitlementEvent with a unique
 *    idempotency key. Cannot be granted more than once regardless of logins or deployments.
 * 3. No Replenishment: Credits do NOT expire, do NOT replenish daily/weekly/monthly/on-login,
 *    and strictly decrease as interviews are launched and conducted.
 * 4. Full Verification & Execution: Grants full access across Technical, Live Coding,
 *    System Design, and Face-to-Face modes while preserving all server-side evaluations.
 */

export const DEFAULT_LIFETIME_DEMO_EMAILS = [
  "dilipcreation427@gmail.com",
];

export const LIFETIME_DEMO_CREDITS_DEFAULT = 3;
export const LIFETIME_DEMO_GRANT_SOURCE = "DEMO_GRANT";
export const LIFETIME_DEMO_IDEMPOTENCY_PREFIX = "lifetime_demo_grant_v1_";

export interface DemoAccountStatus {
  isDemoAccount: boolean;
  totalGranted: number;
  remainingCredits: number;
  consumedCredits: number;
  reservedCredits: number;
  canStartInterview: boolean;
  grantIdempotencyKey?: string | null;
  grantedAt?: string | null;
}

export class DemoAccountService {
  /**
   * Resolves the list of authorized lifetime demo account emails.
   */
  public static getAuthorizedDemoEmails(): string[] {
    const envVal = process.env.LIFETIME_DEMO_EMAILS?.trim();
    if (envVal) {
      const parsed = envVal
        .split(",")
        .map((e) => normalizeEmail(e))
        .filter(Boolean);
      if (parsed.length > 0) return parsed;
    }
    return DEFAULT_LIFETIME_DEMO_EMAILS.map((e) => normalizeEmail(e));
  }

  /**
   * Checks whether the given email corresponds to an authorized lifetime demo account.
   */
  public static isLifetimeDemoEmail(email: string | null | undefined): boolean {
    if (!email) return false;
    const clean = normalizeEmail(email);
    return this.getAuthorizedDemoEmails().includes(clean);
  }

  /**
   * Evaluates and applies the one-time lifetime demo credit grant for an authorized demo user.
   * Strictly idempotent: guarantees credits are minted exactly once in the ledger.
   */
  public static async ensureLifetimeDemoGrant(userId: string): Promise<{
    isDemo: boolean;
    alreadyGranted: boolean;
    newlyGranted: boolean;
    remaining: number;
  }> {
    if (!userId) {
      return { isDemo: false, alreadyGranted: false, newlyGranted: false, remaining: 0 };
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, trustState: true },
    }).catch(() => null);

    if (!user || !this.isLifetimeDemoEmail(user.email)) {
      return { isDemo: false, alreadyGranted: false, newlyGranted: false, remaining: 0 };
    }

    const idempotencyKey = `${LIFETIME_DEMO_IDEMPOTENCY_PREFIX}${user.id}`;

    // Fast-path idempotency check: query ledger event
    const existingEvent = await db.interviewEntitlementEvent.findUnique({
      where: { idempotencyKey },
    }).catch(() => null);

    if (existingEvent) {
      // Query remaining available credits
      const availableCount = await db.interviewEntitlement.count({
        where: {
          userId: user.id,
          source: LIFETIME_DEMO_GRANT_SOURCE,
          status: "AVAILABLE",
        },
      }).catch(() => 0);

      return {
        isDemo: true,
        alreadyGranted: true,
        newlyGranted: false,
        remaining: availableCount,
      };
    }

    // Secondary check: verify if DEMO_GRANT entitlements already exist in db
    const existingDemoCount = await db.interviewEntitlement.count({
      where: {
        userId: user.id,
        source: LIFETIME_DEMO_GRANT_SOURCE,
      },
    }).catch(() => 0);

    if (existingDemoCount > 0) {
      // Heal missing ledger event to maintain strict record integrity
      await db.interviewEntitlementEvent.create({
        data: {
          userId: user.id,
          eventType: "GRANTED",
          source: LIFETIME_DEMO_GRANT_SOURCE,
          quantity: existingDemoCount,
          idempotencyKey,
          details: JSON.stringify({
            reason: "Lifetime Demo Allowance (Reconciled)",
            restored: true,
          }),
        },
      }).catch(() => {});

      const availableCount = await db.interviewEntitlement.count({
        where: {
          userId: user.id,
          source: LIFETIME_DEMO_GRANT_SOURCE,
          status: "AVAILABLE",
        },
      }).catch(() => 0);

      return {
        isDemo: true,
        alreadyGranted: true,
        newlyGranted: false,
        remaining: availableCount,
      };
    }

    // Apply the one-time lifetime demo grant atomically inside a database transaction
    const grantResult = await db.$transaction(async (tx) => {
      // 1. Create ledger event with unique idempotencyKey
      await tx.interviewEntitlementEvent.create({
        data: {
          userId: user.id,
          eventType: "GRANTED",
          source: LIFETIME_DEMO_GRANT_SOURCE,
          quantity: LIFETIME_DEMO_CREDITS_DEFAULT,
          idempotencyKey,
          details: JSON.stringify({
            reason: "Lifetime Demo Allowance for platform demonstration and partner review",
            grantedCredits: LIFETIME_DEMO_CREDITS_DEFAULT,
            grantedAt: new Date().toISOString(),
          }),
        },
      });

      // 2. Mint the exact configured number of non-expiring demo entitlements
      const entitlementsToCreate = Array.from({ length: LIFETIME_DEMO_CREDITS_DEFAULT }, () => ({
        userId: user.id,
        source: LIFETIME_DEMO_GRANT_SOURCE,
        status: "AVAILABLE" as const,
      }));

      for (const ent of entitlementsToCreate) {
        await tx.interviewEntitlement.create({
          data: ent,
        });
      }

      // 3. Ensure demo account trustState allows full platform exploration
      if (user.trustState === "IDENTITY_UNVERIFIED") {
        await tx.user.update({
          where: { id: user.id },
          data: {
            trustState: "EMAIL_VERIFIED",
          },
        });
      }

      return { success: true };
    }).catch((txErr: any) => {
      console.error("[DemoAccountService] Transaction error during demo grant:", txErr.message);
      return { success: false };
    });

    if (grantResult.success) {
      console.log(
        `[DemoAccountService] Idempotently granted ${LIFETIME_DEMO_CREDITS_DEFAULT} lifetime demo credits to ${maskEmail(user.email)} (userId: ${user.id})`
      );
      return {
        isDemo: true,
        alreadyGranted: false,
        newlyGranted: true,
        remaining: LIFETIME_DEMO_CREDITS_DEFAULT,
      };
    }

    return {
      isDemo: true,
      alreadyGranted: false,
      newlyGranted: false,
      remaining: 0,
    };
  }

  /**
   * Retrieves comprehensive demonstration status and usage metrics for a user.
   */
  public static async getDemoAccountStatus(userId: string): Promise<DemoAccountStatus> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    }).catch(() => null);

    if (!user || !this.isLifetimeDemoEmail(user.email)) {
      return {
        isDemoAccount: false,
        totalGranted: 0,
        remainingCredits: 0,
        consumedCredits: 0,
        reservedCredits: 0,
        canStartInterview: false,
      };
    }

    const entitlements = await db.interviewEntitlement.findMany({
      where: {
        userId: user.id,
        source: LIFETIME_DEMO_GRANT_SOURCE,
      },
      select: {
        id: true,
        status: true,
        createdAt: true,
        consumedAt: true,
      },
    }).catch(() => []);

    const remainingCredits = entitlements.filter((e) => e.status === "AVAILABLE").length;
    const reservedCredits = entitlements.filter((e) => e.status === "RESERVED").length;
    const consumedCredits = entitlements.filter((e) => e.status === "CONSUMED").length;

    const event = await db.interviewEntitlementEvent.findUnique({
      where: { idempotencyKey: `${LIFETIME_DEMO_IDEMPOTENCY_PREFIX}${user.id}` },
      select: { createdAt: true, idempotencyKey: true },
    }).catch(() => null);

    return {
      isDemoAccount: true,
      totalGranted: entitlements.length,
      remainingCredits,
      consumedCredits,
      reservedCredits,
      canStartInterview: remainingCredits > 0,
      grantIdempotencyKey: event?.idempotencyKey || null,
      grantedAt: event?.createdAt?.toISOString() || null,
    };
  }
}
