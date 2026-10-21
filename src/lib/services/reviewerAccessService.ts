import { db } from "../db.ts";
import { normalizeEmail, maskEmail } from "../auth.ts";

export const AUTHORIZED_REVIEWER_EMAIL = "nandavoice559@gmail.com";
export const REVIEWER_GRANT_REASON = "Partnership evaluation — Veyrai reviewer access";
export const REVIEWER_GRANT_DURATION_DAYS = 7;
export const REVIEWER_GRANT_DURATION_MS = REVIEWER_GRANT_DURATION_DAYS * 24 * 60 * 60 * 1000;
export const REVIEWER_DEFAULT_INTERVIEWS = 50;

export interface ReviewerAccessStatusResult {
  authorized: boolean;
  activated: boolean;
  status:
    | "ACTIVE"
    | "EXPIRED"
    | "PENDING_REGISTRATION"
    | "PENDING_EMAIL_VERIFICATION"
    | "PAID_SUBSCRIPTION_PRESERVED"
    | "UNAUTHORIZED";
  startsAt?: Date | null;
  expiresAt?: Date | null;
  daysRemaining?: number;
  reason: string;
  interviewsIncluded?: number;
  interviewsUsed?: number;
  interviewsRemaining?: number;
}

export interface AdminReviewerRecord {
  targetEmailMasked: string;
  authorized: boolean;
  accountCreated: boolean;
  emailVerified: boolean;
  status:
    | "ACTIVE"
    | "EXPIRED"
    | "PENDING_REGISTRATION"
    | "PENDING_EMAIL_VERIFICATION"
    | "PAID_SUBSCRIPTION_PRESERVED";
  startsAt: string | null;
  expiresAt: string | null;
  daysRemaining: number;
  reason: string;
  interviewsIncluded?: number;
  interviewsUsed?: number;
  interviewsRemaining?: number;
  grantId?: string | null;
}

export class ReviewerAccessService {
  /**
   * Evaluates and applies the temporary reviewer access grant for an authenticated user.
   * Server-authoritative, idempotent, and non-destructive.
   */
  public static async ensureReviewerAccess(userId: string): Promise<ReviewerAccessStatusResult | null> {
    if (!userId) return null;

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        trustState: true,
      },
    }).catch(() => null);

    if (!user) return null;

    // Requirement 1 & 4: Only for exact authorized reviewer email
    const normalizedUserEmail = normalizeEmail(user.email);
    if (normalizedUserEmail !== AUTHORIZED_REVIEWER_EMAIL) {
      return null;
    }

    // Requirement 5: Require normal authentication and email verification
    if (!user.emailVerified) {
      return {
        authorized: true,
        activated: false,
        status: "PENDING_EMAIL_VERIFICATION",
        reason: "Account exists but email is not verified. Normal email verification is required.",
      };
    }

    // Requirement 8: If the user already has a paid subscription, do not downgrade or modify it
    const activePaidSub = await db.subscription.findFirst({
      where: {
        userId: user.id,
        status: "ACTIVE",
        plan: { in: ["STARTER", "PRO", "PREMIUM"] },
        currentPeriodEnd: { gt: new Date() },
      },
    }).catch(() => null);

    if (activePaidSub) {
      return {
        authorized: true,
        activated: false,
        status: "PAID_SUBSCRIPTION_PRESERVED",
        startsAt: activePaidSub.currentPeriodStart,
        expiresAt: activePaidSub.currentPeriodEnd,
        reason: "Active paid subscription preserved without modification or downgrade.",
      };
    }

    // Requirement 9: Idempotency check. If already granted, reuse original start and expiry!
    const existingGrant = await db.subscription.findFirst({
      where: {
        userId: user.id,
        plan: "REVIEWER",
      },
      orderBy: { createdAt: "asc" },
    }).catch(() => null);

    const now = new Date();

    if (existingGrant) {
      const isExpired = existingGrant.currentPeriodEnd <= now;
      const msRemaining = Math.max(0, existingGrant.currentPeriodEnd.getTime() - now.getTime());
      const daysRemaining = Math.ceil(msRemaining / (24 * 60 * 60 * 1000));

      if (isExpired && existingGrant.status === "ACTIVE") {
        // Requirement 7: Mark expired
        await db.subscription.update({
          where: { id: existingGrant.id },
          data: { status: "EXPIRED" },
        }).catch(() => {});
      }

      return {
        authorized: true,
        activated: !isExpired,
        status: isExpired ? "EXPIRED" : "ACTIVE",
        startsAt: existingGrant.currentPeriodStart,
        expiresAt: existingGrant.currentPeriodEnd,
        daysRemaining: isExpired ? 0 : daysRemaining,
        reason: REVIEWER_GRANT_REASON,
        interviewsIncluded: existingGrant.interviewsIncluded,
        interviewsUsed: existingGrant.interviewsUsed,
        interviewsRemaining: Math.max(0, existingGrant.interviewsIncluded - existingGrant.interviewsUsed),
      };
    }

    // Activate fresh 7-day grant from this exact moment
    const startsAt = now;
    const expiresAt = new Date(startsAt.getTime() + REVIEWER_GRANT_DURATION_MS);

    const newSub = await db.subscription.create({
      data: {
        userId: user.id,
        plan: "REVIEWER",
        interval: "7_days",
        status: "ACTIVE",
        interviewsIncluded: REVIEWER_DEFAULT_INTERVIEWS,
        interviewsUsed: 0,
        currentPeriodStart: startsAt,
        currentPeriodEnd: expiresAt,
        cancelAtPeriodEnd: true,
        razorpaySubscriptionId: `sub_reviewer_${user.id}`,
        razorpayOrderId: REVIEWER_GRANT_REASON,
      },
    });

    // Record entitlement event for auditability (Requirement 6)
    await db.interviewEntitlementEvent.create({
      data: {
        userId: user.id,
        eventType: "GRANTED",
        source: "ADMIN",
        quantity: REVIEWER_DEFAULT_INTERVIEWS,
        idempotencyKey: `reviewer_grant_${user.id}`,
        details: JSON.stringify({
          reason: REVIEWER_GRANT_REASON,
          startsAt: startsAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          durationDays: REVIEWER_GRANT_DURATION_DAYS,
          authorizedEmailMasked: maskEmail(user.email),
        }),
      },
    }).catch(() => {});

    // Record audit event (Requirement 6)
    await db.auditEvent.create({
      data: {
        userId: user.id,
        action: "REVIEWER_ACCESS_ACTIVATED",
        details: JSON.stringify({
          reason: REVIEWER_GRANT_REASON,
          startsAt: startsAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          durationDays: REVIEWER_GRANT_DURATION_DAYS,
          subscriptionId: newSub.id,
        }),
      },
    }).catch(() => {});

    return {
      authorized: true,
      activated: true,
      status: "ACTIVE",
      startsAt,
      expiresAt,
      daysRemaining: REVIEWER_GRANT_DURATION_DAYS,
      reason: REVIEWER_GRANT_REASON,
      interviewsIncluded: REVIEWER_DEFAULT_INTERVIEWS,
      interviewsUsed: 0,
      interviewsRemaining: REVIEWER_DEFAULT_INTERVIEWS,
    };
  }

  /**
   * Returns admin-visible record showing the grant's status and expiry,
   * without exposing passwords, hashes, tokens, or sensitive account info. (Requirement 10)
   */
  public static async getReviewerAccessRecord(): Promise<AdminReviewerRecord> {
    const maskedEmail = maskEmail(AUTHORIZED_REVIEWER_EMAIL);

    const user = await db.user.findUnique({
      where: { email: AUTHORIZED_REVIEWER_EMAIL },
      select: {
        id: true,
        email: true,
        emailVerified: true,
      },
    }).catch(() => null);

    if (!user) {
      return {
        targetEmailMasked: maskedEmail,
        authorized: true,
        accountCreated: false,
        emailVerified: false,
        status: "PENDING_REGISTRATION",
        startsAt: null,
        expiresAt: null,
        daysRemaining: 7,
        reason: REVIEWER_GRANT_REASON,
      };
    }

    if (!user.emailVerified) {
      return {
        targetEmailMasked: maskedEmail,
        authorized: true,
        accountCreated: true,
        emailVerified: false,
        status: "PENDING_EMAIL_VERIFICATION",
        startsAt: null,
        expiresAt: null,
        daysRemaining: 7,
        reason: REVIEWER_GRANT_REASON,
      };
    }

    const sub = await db.subscription.findFirst({
      where: {
        userId: user.id,
        plan: "REVIEWER",
      },
      orderBy: { createdAt: "asc" },
    }).catch(() => null);

    if (!sub) {
      return {
        targetEmailMasked: maskedEmail,
        authorized: true,
        accountCreated: true,
        emailVerified: true,
        status: "ACTIVE",
        startsAt: null,
        expiresAt: null,
        daysRemaining: 7,
        reason: REVIEWER_GRANT_REASON,
      };
    }

    const now = new Date();
    const isExpired = sub.currentPeriodEnd <= now;
    const msRemaining = Math.max(0, sub.currentPeriodEnd.getTime() - now.getTime());
    const daysRemaining = Math.ceil(msRemaining / (24 * 60 * 60 * 1000));

    return {
      targetEmailMasked: maskedEmail,
      authorized: true,
      accountCreated: true,
      emailVerified: true,
      status: isExpired ? "EXPIRED" : "ACTIVE",
      startsAt: sub.currentPeriodStart.toISOString(),
      expiresAt: sub.currentPeriodEnd.toISOString(),
      daysRemaining: isExpired ? 0 : daysRemaining,
      reason: REVIEWER_GRANT_REASON,
      interviewsIncluded: sub.interviewsIncluded,
      interviewsUsed: sub.interviewsUsed,
      interviewsRemaining: Math.max(0, sub.interviewsIncluded - sub.interviewsUsed),
      grantId: sub.id,
    };
  }
}
