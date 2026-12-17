import { db, ensureDatabaseSchema } from "../db.ts";
import { RazorpayService } from "./razorpayService.ts";
import { DemoAccountService, LIFETIME_DEMO_GRANT_SOURCE } from "./demoAccountService.ts";

export const INITIAL_FREE_CREDITS = 1;
export const PRICE_PER_INTERVIEW_PAISE = 10000; // Single interview: ₹100 (10,000 paise)
export const PRICE_PER_INTERVIEW_INR = 100;
export const PAYMENT_CURRENCY = "INR";

export interface OneTimeProductConfig {
  id: "single" | "pack";
  name: string;
  priceInr: number;
  pricePaise: number;
  credits: number;
  effectivePricePerInterviewInr: number;
  savingsInr: number;
  badge?: string;
  description: string;
}

export const ONE_TIME_PRODUCTS: Record<string, OneTimeProductConfig> = {
  single: {
    id: "single",
    name: "Single Interview",
    priceInr: 100,
    pricePaise: 10000,
    credits: 1,
    effectivePricePerInterviewInr: 100,
    savingsInr: 0,
    description: "1 full-length adaptive AI interview session with instant diagnostic scorecard.",
  },
  pack: {
    id: "pack",
    name: "Interview Pack",
    priceInr: 300,
    pricePaise: 30000,
    credits: 4,
    effectivePricePerInterviewInr: 75,
    savingsInr: 100,
    badge: "Save ₹100",
    description: "4 full-length adaptive AI interview sessions (₹75/interview). No expiration.",
  },
};

export interface PlanConfig {
  id: string; // "starter" | "pro" | "premium"
  name: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  monthlyPaise: number;
  annualPaise: number;
  monthlyInterviews: number;
  annualInterviews: number;
  description: string;
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<string, PlanConfig> = {
  starter: {
    id: "starter",
    name: "Starter",
    monthlyPriceInr: 499,
    annualPriceInr: 4990,
    monthlyPriceUsd: 9,
    annualPriceUsd: 90,
    monthlyPaise: 49900,
    annualPaise: 499000,
    monthlyInterviews: 8,
    annualInterviews: 96,
    description: "Essential interview calibration for targeted job searches.",
    features: [
      "8 Full-Length Adaptive AI Interviews per month (96/year on annual plan)",
      "All Modes: Technical, Live Coding, System Design, Behavioral",
      "Resume & GitHub context grounding",
      "Interactive code execution in 8 languages",
      "Instant rubric scorecards & diagnostic analysis",
      "Detailed gap remediation plan",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyPriceInr: 999,
    annualPriceInr: 9990,
    monthlyPriceUsd: 19,
    annualPriceUsd: 190,
    monthlyPaise: 99900,
    annualPaise: 999000,
    monthlyInterviews: 25,
    annualInterviews: 300,
    description: "Intensive preparation for active technical interview rounds.",
    features: [
      "25 Full-Length Adaptive AI Interviews per month (300/year on annual plan)",
      "All Interview Modes + Project Defense & System Design",
      "Elena Rostova & Marcus Vance executive personas",
      "Whiteboard architecture & live canvas diagramming",
      "Deep skill trajectory & weakness drill tracking",
      "Priority AI inference & ultra-low latency voice",
    ],
  },
  premium: {
    id: "premium",
    name: "Premium",
    monthlyPriceInr: 1999,
    annualPriceInr: 19990,
    monthlyPriceUsd: 39,
    annualPriceUsd: 390,
    monthlyPaise: 199900,
    annualPaise: 1999000,
    monthlyInterviews: 60,
    annualInterviews: 720,
    description: "Maximum mastery for career transitions and staff-level interviews.",
    features: [
      "60 Full-Length Adaptive AI Interviews per month (720/year on annual plan)",
      "Comprehensive multi-round mock simulation loops",
      "Custom company interview rubrics (Google, Meta, Amazon styles)",
      "Unlimited micro-drills & targeted answer repairs",
      "Full exportable candidate diagnostic PDF reports",
      "Dedicated high-speed voice & LLM streaming channels",
    ],
  },
};

export class PaymentRequiredError extends Error {
  public statusCode = 402;
  public code = "PAYMENT_REQUIRED";
  public pricePaise = PRICE_PER_INTERVIEW_PAISE;
  public priceInr = PRICE_PER_INTERVIEW_INR;
  public currency = PAYMENT_CURRENCY;

  constructor(message = "Your 1 free interview is complete. Please choose a subscription plan to continue practicing.") {
    super(message);
    this.name = "PaymentRequiredError";
  }
}

export class DeviceTrialLimitError extends Error {
  public statusCode = 403;
  public code = "DEVICE_TRIAL_ALREADY_USED";
  public deviceTrialAlreadyUsed = true;
  public requiresPayment = true;

  constructor(
    message = "You've reached the free-trial limit on this device. A free trial has already been used on this device. Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial. Choose a plan to continue using Veyrai."
  ) {
    super(message);
    this.name = "DeviceTrialLimitError";
  }
}

export type InterviewAccessStatusCode =
  | "FOUNDER_UNLIMITED"
  | "DEMO_CREDITS_AVAILABLE"
  | "DEMO_CREDITS_EXHAUSTED"
  | "FREE_TRIAL_AVAILABLE"
  | "FREE_TRIAL_EXHAUSTED"
  | "DEVICE_TRIAL_ALREADY_USED"
  | "PURCHASED_CREDITS_AVAILABLE"
  | "REFERRAL_CREDITS_AVAILABLE"
  | "ACTIVE_SUBSCRIPTION"
  | "INTERVIEW_IN_PROGRESS"
  | "VERIFICATION_REQUIRED"
  | "ACCESS_DENIED";

export interface InterviewAccessStatus {
  statusCode: InterviewAccessStatusCode;
  canStartInterview: boolean;
  accessType: "FOUNDER_UNLIMITED" | "FREE" | "PURCHASE" | "SUBSCRIPTION" | "RESUME" | "NONE";
  freeRemaining: number;
  referralRemaining?: number;
  paidRemaining: number;
  subscriptionRemaining: number;
  totalRemaining: number;
  freeConsumed: number;
  paidConsumed: number;
  subscriptionConsumed: number;
  headline: string;
  subtext: string;
  supportingText?: string;
  ctaLabel: string;
  ctaAction: "START_FOUNDER" | "START_FREE" | "START_PAID" | "START_SUBSCRIPTION" | "RESUME" | "UNLOCK_INTERVIEW" | "VERIFY" | "DENIED";
  isDeviceLimit: boolean;
  deviceTrialAlreadyUsed: boolean;
  deviceTrialMessage?: string;
  isFounderDemo?: boolean;
  isDemoAccount?: boolean;
  demoRemaining?: number;
  activeSubscription?: {
    plan: string;
    interval: string;
    status: string;
    interviewsIncluded: number;
    interviewsUsed: number;
    interviewsRemaining: number;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  } | null;
  activeInterviewId?: string | null;
  pricePaise: number;
  priceInr: number;
  currency: string;
}

export interface UserEntitlementsSummary {
  freeRemaining: number;
  referralRemaining?: number;
  paidRemaining: number;
  subscriptionRemaining: number;
  totalRemaining: number;
  freeConsumed: number;
  paidConsumed: number;
  subscriptionConsumed: number;
  requiresPayment: boolean;
  deviceTrialAlreadyUsed?: boolean;
  deviceTrialMessage?: string;
  isDemoAccount?: boolean;
  demoRemaining?: number;
  activeSubscription?: {
    plan: string;
    interval: string;
    status: string;
    interviewsIncluded: number;
    interviewsUsed: number;
    interviewsRemaining: number;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  } | null;
  statusCode?: InterviewAccessStatusCode;
  canStartInterview?: boolean;
  accessType?: "FOUNDER_UNLIMITED" | "FREE" | "PURCHASE" | "SUBSCRIPTION" | "RESUME" | "NONE";
  headline?: string;
  subtext?: string;
  supportingText?: string;
  ctaLabel?: string;
  ctaAction?: string;
  isDeviceLimit?: boolean;
  activeInterviewId?: string | null;
  oneTimeProducts?: Record<string, OneTimeProductConfig>;
  pricePaise: number;
  priceInr: number;
  currency: string;
}

export class EntitlementService {
  /**
   * Automatically reconciles historical interview records with entitlement tracking.
   * If a user has completed or in-progress interviews in db.interview, accurately links
   * and marks the free entitlement as CONSUMED, preventing false eligible states.
   */
  public static async reconcileHistoricalEntitlements(userId: string, tx?: any): Promise<void> {
    const client = tx || db;
    try {
      // Exemption: Platform founder and co-founder demonstrations never consume or invalidate trial status
      const founderEmail = (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
      const user = await client.user.findUnique({
        where: { id: userId },
        select: { email: true, role: true },
      }).catch(() => null);

      const userNormalized = user?.email?.trim().toLowerCase();
      if (userNormalized === founderEmail || userNormalized === "sudhavalli.ommurali@gmail.com" || user?.role === "COFOUNDER") {
        return;
      }

      const historicalInterview = await client.interview.findFirst({
        where: {
          userId,
          status: { in: ["COMPLETED", "IN_PROGRESS"] },
          turns: { some: {} },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, createdAt: true },
      });

      if (!historicalInterview) return;

      const existingEntitlements = await client.interviewEntitlement.findMany({
        where: { userId },
      });

      if (existingEntitlements.length === 0) {
        // Seed directly as CONSUMED for historical accuracy
        await client.interviewEntitlement.create({
          data: {
            userId,
            source: "FREE",
            status: "CONSUMED",
            consumedAt: historicalInterview.createdAt,
            interviewSessionId: historicalInterview.id,
          },
        });
      } else {
        // If an existing FREE entitlement was erroneously marked AVAILABLE or RESERVED, heal it to CONSUMED
        const availableFree = existingEntitlements.find(
          (e: any) =>
            (e.source === "FREE" || e.source === "PROMO" || e.source === "REFERRAL") &&
            (e.status === "AVAILABLE" || e.status === "RESERVED")
        );
        if (availableFree) {
          await client.interviewEntitlement.update({
            where: { id: availableFree.id },
            data: {
              status: "CONSUMED",
              consumedAt: historicalInterview.createdAt,
              interviewSessionId: historicalInterview.id,
            },
          });
        }
      }
    } catch (err: any) {
      console.warn("[EntitlementService] Reconciliation non-fatal warning:", err?.message);
    }
  }

  /**
   * Idempotently ensure that a user has their initial 1 free lifetime interview credit.
   * If the user already has historical interview usage or any entitlement rows, do nothing or reconcile.
   */
  public static async ensureInitialEntitlements(userId: string, tx?: any, installationId?: string | null): Promise<void> {
    const client = tx || db;

    // Check if user already has historical interview usage
    const historicalInterview = await client.interview.findFirst({
      where: {
        userId,
        status: { in: ["COMPLETED", "IN_PROGRESS"] },
        turns: { some: {} },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, createdAt: true },
    }).catch(() => null);

    if (historicalInterview) {
      await this.reconcileHistoricalEntitlements(userId, client);
      return;
    }

    const existingCount = await client.interviewEntitlement.count({
      where: { userId },
    }).catch(() => 0);

    if (existingCount === 0) {
      // Shared device support: Device recognition no longer withholds initial account entitlement.
      // Every genuine new account receives their initial complimentary calibration entitlement.
      const user = await client.user.findUnique({
        where: { id: userId },
        select: { id: true, phone: true, phoneVerified: true, trustState: true },
      }).catch(() => null);

      if (!user) return;

      // If user account is explicitly restricted or suspended, do not grant free credits
      if (user.trustState === "RESTRICTED" || user.trustState === "SUSPENDED") {
        return;
      }

      // Check phone deduplication: If a verified phone record exists for this number and belongs to another primary user
      if (user.phone) {
        const existingVerifiedPhone = await client.verifiedPhone.findUnique({
          where: { phoneNumber: user.phone },
        }).catch(() => null);

        if (existingVerifiedPhone && existingVerifiedPhone.primaryUserId !== userId && existingVerifiedPhone.hasClaimedFreeEntitlement) {
          console.warn(`[EntitlementService] Duplicate phone ${user.phone} for user ${userId}. Free entitlement denied.`);
          return;
        }
      }

      // Check if user is part of a restricted or already-claimed identity cluster (e.g. hardware farming ring)
      try {
        const { IdentityClusterService } = await import("./identityClusterService.ts");
        const clusterEval = await IdentityClusterService.evaluateClusterEntitlement(userId);
        if (clusterEval && (clusterEval.isRestricted || !clusterEval.canClaimFreeQuota)) {
          console.warn(`[EntitlementService] Cluster quota restricted for user ${userId}. Free entitlement held.`);
          return;
        }
      } catch {}

      // Grant exactly 1 free lifetime interview credit to every eligible candidate
      const freeCredits = [{
        userId,
        source: "FREE",
        status: "AVAILABLE",
        phoneIdentity: user.phone || null,
      }];

      await client.interviewEntitlement.createMany({
        data: freeCredits,
      }).catch(() => {});

      try {
        const { IdentityClusterService } = await import("./identityClusterService.ts");
        await IdentityClusterService.recordClusterFreeClaim(userId);
      } catch {}

      await db.interviewEntitlementEvent.create({
        data: {
          userId,
          eventType: "GRANTED",
          source: "FREE",
          quantity: INITIAL_FREE_CREDITS,
          idempotencyKey: `init_free_${userId}`,
          details: JSON.stringify({ initial: true, phone: user.phone }),
        },
      }).catch(() => {});
    }
  }

  /**
   * Central server-authoritative decision engine determining candidate interview access.
   * Returns a structured decision object covering free, purchased, and subscription entitlements.
   * Invariant: Paid users (Subscriptions & Purchased credits) are NEVER blocked by free-trial limits.
   */
  public static async getInterviewAccessStatus(
    userId: string,
    deviceContextOrInstallationId?: any
  ): Promise<InterviewAccessStatus> {
    let installationId: string | null = null;
    if (typeof deviceContextOrInstallationId === "string") {
      installationId = deviceContextOrInstallationId;
    } else if (deviceContextOrInstallationId?.installationId) {
      installationId = deviceContextOrInstallationId.installationId;
    }

    // 0. Auto-reconcile historical usage & ensure initial entitlement
    await this.reconcileHistoricalEntitlements(userId);
    await this.ensureInitialEntitlements(userId, null, installationId);

    // Check and apply temporary reviewer access if authorized evaluation account
    try {
      const { ReviewerAccessService } = await import("./reviewerAccessService.ts");
      await ReviewerAccessService.ensureReviewerAccess(userId);
    } catch {}

    try {
      await DemoAccountService.ensureLifetimeDemoGrant(userId);
    } catch {}

    // Ensure one-time lifetime demo grant if this is an authorized demo account
    try {
      await DemoAccountService.ensureLifetimeDemoGrant(userId);
    } catch {}

    // 1. Fetch user trust profile
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, trustState: true, role: true },
    }).catch(() => null);

    // FOUNDER & CO-FOUNDER EXEMPTION: Unrestricted access for dilip.madagari@gmail.com and sudhavalli.ommurali@gmail.com
    const founderEmail = (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
    const userEmailNorm = user?.email?.trim().toLowerCase();
    const isFounder = Boolean(userEmailNorm && userEmailNorm === founderEmail);
    const isCoFounder = Boolean(userEmailNorm && userEmailNorm === "sudhavalli.ommurali@gmail.com") || user?.role === "COFOUNDER";
    const isLeadershipDemo = isFounder || isCoFounder;

    if (isLeadershipDemo) {
      const activeInterview = await db.interview.findFirst({
        where: {
          userId,
          status: { in: ["IN_PROGRESS", "SCHEDULED", "READY", "WAITING_FOR_INPUT", "PROCESSING_INPUT"] },
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true },
      }).catch(() => null);

      return {
        statusCode: "FOUNDER_UNLIMITED",
        canStartInterview: true,
        accessType: "FOUNDER_UNLIMITED",
        freeRemaining: 9999,
        referralRemaining: 0,
        paidRemaining: 9999,
        subscriptionRemaining: 9999,
        totalRemaining: 9999,
        freeConsumed: 0,
        paidConsumed: 0,
        subscriptionConsumed: 0,
        headline: isCoFounder ? "Co-Founder Unlimited Access" : "Founder Unlimited Access",
        subtext: isCoFounder
          ? "Platform co-founder demonstration privileges active. Unrestricted access to all interview modes with zero credit consumption."
          : "Platform creator & demonstration privileges active. Unrestricted access to all interview modes with zero credit consumption.",
        ctaLabel: isCoFounder ? "Start Interview (Co-Founder Unlimited)" : "Start Demo Interview (Unlimited)",
        ctaAction: "START_FOUNDER",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeInterviewId: activeInterview?.id || null,
        isFounderDemo: true,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    const isRestricted = user?.trustState === "RESTRICTED" || user?.trustState === "SUSPENDED";
    if (isRestricted) {
      return {
        statusCode: "ACCESS_DENIED",
        canStartInterview: false,
        accessType: "NONE",
        freeRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed: 0,
        paidConsumed: 0,
        subscriptionConsumed: 0,
        headline: "Account Access Restricted",
        subtext: "Your account is currently restricted from launching AI interviews. Please contact support.",
        ctaLabel: "Account Restricted",
        ctaAction: "DENIED",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // 2. Fetch active subscription
    const activeSub = await db.subscription.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        currentPeriodEnd: { gt: new Date() },
      },
    }).catch(() => null);

    let subscriptionRemaining = 0;
    let subscriptionConsumed = 0;
    let activeSubscriptionData = null;

    if (activeSub) {
      subscriptionRemaining = Math.max(0, activeSub.interviewsIncluded - activeSub.interviewsUsed);
      subscriptionConsumed = activeSub.interviewsUsed;
      activeSubscriptionData = {
        plan: activeSub.plan,
        interval: activeSub.interval,
        status: activeSub.status,
        interviewsIncluded: activeSub.interviewsIncluded,
        interviewsUsed: activeSub.interviewsUsed,
        interviewsRemaining: subscriptionRemaining,
        currentPeriodEnd: activeSub.currentPeriodEnd.toISOString(),
        cancelAtPeriodEnd: activeSub.cancelAtPeriodEnd,
      };
    }

    // 3. Fetch entitlements from db
    const entitlements = await db.interviewEntitlement.findMany({
      where: { userId },
      select: {
        source: true,
        status: true,
      },
    }).catch(() => []);

    let freeTrialRemaining = 0;
    let freeTrialReserved = 0;
    let freeTrialConsumed = 0;

    let referralRemaining = 0;
    let referralReserved = 0;
    let referralConsumed = 0;

    let promoRemaining = 0;
    let promoConsumed = 0;

    let paidRemaining = 0;
    let paidConsumed = 0;

    let demoRemaining = 0;
    let demoReserved = 0;
    let demoConsumed = 0;

    for (const item of entitlements) {
      if (item.source === "FREE") {
        if (item.status === "AVAILABLE") {
          freeTrialRemaining++;
        } else if (item.status === "CONSUMED") {
          freeTrialConsumed++;
        } else if (item.status === "RESERVED") {
          freeTrialReserved++;
        }
      } else if (item.source === "REFERRAL") {
        if (item.status === "AVAILABLE") {
          referralRemaining++;
        } else if (item.status === "CONSUMED") {
          referralConsumed++;
        } else if (item.status === "RESERVED") {
          referralReserved++;
        }
      } else if (item.source === "PROMO") {
        if (item.status === "AVAILABLE") {
          promoRemaining++;
        } else if (item.status === "CONSUMED") {
          promoConsumed++;
        }
      } else if (item.source === "PURCHASE") {
        if (item.status === "AVAILABLE") {
          paidRemaining++;
        } else if (item.status === "CONSUMED") {
          paidConsumed++;
        }
      } else if (item.source === LIFETIME_DEMO_GRANT_SOURCE || item.source === "DEMO_GRANT") {
        if (item.status === "AVAILABLE") {
          demoRemaining++;
        } else if (item.status === "CONSUMED") {
          demoConsumed++;
        } else if (item.status === "RESERVED") {
          demoReserved++;
        }
      }
    }

    const isDemoAccount = DemoAccountService.isLifetimeDemoEmail(user?.email);

    // 4. Check historical interview completion in Interview table
    // Important: Historical interview count ONLY affects the one-time signup trial,
    // NEVER legitimately earned referral credits or purchased credits!
    const completedInterviewsCount = await db.interview.count({
      where: { userId, status: "COMPLETED" },
    }).catch(() => 0);

    const hasAccountUsedFreeTrial = freeTrialConsumed > 0 || completedInterviewsCount > 0 || freeTrialReserved > 0;
    if (hasAccountUsedFreeTrial) {
      freeTrialRemaining = 0;
    }

    // 5. Check device-level trial consumption
    let deviceTrialAlreadyUsed = false;
    let deviceTrialMessage: string | undefined = undefined;

    if (installationId) {
      try {
        const { DeviceService } = await import("./deviceService.ts");
        const isDeviceConsumed = await DeviceService.isDeviceTrialConsumed(installationId);
        
        // Fair device rule: Device trial limit blocks an additional free trial on an already-consumed device.
        // It NEVER denies or blocks earned referral credits, purchased credits, demo grants, or subscriptions!
        if (isDeviceConsumed) {
          freeTrialRemaining = 0;
          if (referralRemaining === 0 && paidRemaining === 0 && demoRemaining === 0 && subscriptionRemaining === 0) {
            deviceTrialAlreadyUsed = true;
            deviceTrialMessage = "You've reached the free-trial limit on this device. Choose a plan or earn free interviews with Refer & Earn.";
          }
        } else {
          // Check multi-account cluster linked to device
          const device = await db.deviceInstance.findUnique({
            where: { installationId },
            include: {
              deviceTrials: { where: { status: "CONSUMED" } },
              clusterMembers: { include: { cluster: true } },
            },
          }).catch(() => null);

          if (device) {
            const hasConsumedOnDevice = device.hasConsumedTrial || (device.deviceTrials && device.deviceTrials.length > 0);
            if (hasConsumedOnDevice) {
              freeTrialRemaining = 0;
              if (referralRemaining === 0 && paidRemaining === 0 && demoRemaining === 0 && subscriptionRemaining === 0) {
                deviceTrialAlreadyUsed = true;
                deviceTrialMessage = "You've reached the free-trial limit on this device. Choose a plan to continue using Veyrai.";
              }
            }
          }
        }
      } catch (err: any) {
        console.warn("[EntitlementService] Device check warning:", err?.message);
      }
    }

    // Backward-compatible freeRemaining includes trial + referral + promo
    const freeRemaining = freeTrialRemaining + referralRemaining + promoRemaining;
    const freeConsumed = freeTrialConsumed + referralConsumed + promoConsumed;
    const totalRemaining = freeRemaining + paidRemaining + subscriptionRemaining + demoRemaining;

    // Check active interview in progress or unstarted scheduled session (within last 24h)
    const activeInterview = await db.interview.findFirst({
      where: {
        userId,
        status: { in: ["IN_PROGRESS", "SCHEDULED", "READY", "WAITING_FOR_INPUT", "PROCESSING_INPUT"] },
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true },
    }).catch(() => null);

    // -------------------------------------------------------------
    // PRIORITY 1: Active Subscription Allowance
    // -------------------------------------------------------------
    if (subscriptionRemaining > 0 && activeSub) {
      const isReviewer = activeSub.plan === "REVIEWER";
      return {
        statusCode: "ACTIVE_SUBSCRIPTION",
        canStartInterview: true,
        accessType: "SUBSCRIPTION",
        freeRemaining,
        paidRemaining,
        subscriptionRemaining,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: isReviewer
          ? "Reviewer Complimentary Access Active"
          : "Active Subscription Allowance Available",
        subtext: isReviewer
          ? `Partnership evaluation active. You have full access to mock interviews, coding challenges, and system design exercises (${subscriptionRemaining} sessions remaining • Expires ${new Date(activeSub.currentPeriodEnd).toLocaleDateString()}).`
          : `You have ${subscriptionRemaining} of ${activeSub.interviewsIncluded} interviews remaining under your ${activeSub.plan} plan.`,
        ctaLabel: isReviewer
          ? `Start Review Interview (${subscriptionRemaining} Left)`
          : `Start Interview (${subscriptionRemaining} Left)`,
        ctaAction: "START_SUBSCRIPTION",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: activeSubscriptionData,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 1.2: VEYRAI FOUNDING ACCESS — 8 MONTHS FREE
    // Strictly honors individual activation expiry + published monthly fair-use cap.
    // Never auto-renews or charges users silently.
    // -------------------------------------------------------------
    try {
      const { FoundingAccessService } = await import("./foundingAccessService.ts");
      const foundingStatus = await FoundingAccessService.getUserFoundingStatus(userId);
      if (foundingStatus.isActive && foundingStatus.grant) {
        if (!foundingStatus.fairUseCapReached) {
          return {
            statusCode: "ACTIVE_SUBSCRIPTION",
            canStartInterview: true,
            accessType: "SUBSCRIPTION",
            freeRemaining,
            paidRemaining,
            subscriptionRemaining: foundingStatus.remainingThis30DayCycle,
            totalRemaining: foundingStatus.remainingThis30DayCycle + paidRemaining,
            freeConsumed,
            paidConsumed,
            subscriptionConsumed: foundingStatus.usedThis30DayCycle,
            headline: "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
            subtext: `${foundingStatus.remainingThis30DayCycle} of ${foundingStatus.grant.monthlyFairUseCap} fair-use interviews remaining this 30-day cycle • Expires ${foundingStatus.grant.expiresAt.toLocaleDateString()} • No card required & zero auto-renewal.`,
            ctaLabel: `Start Founding Access Interview (${foundingStatus.remainingThis30DayCycle} Left This Cycle)`,
            ctaAction: "START_SUBSCRIPTION",
            isDeviceLimit: false,
            deviceTrialAlreadyUsed: false,
            activeSubscription: {
              plan: "FOUNDING_ACCESS_8M",
              interval: "8_months_free",
              status: "ACTIVE",
              interviewsIncluded: foundingStatus.grant.monthlyFairUseCap,
              interviewsUsed: foundingStatus.usedThis30DayCycle,
              interviewsRemaining: foundingStatus.remainingThis30DayCycle,
              currentPeriodEnd: foundingStatus.grant.expiresAt.toISOString(),
              cancelAtPeriodEnd: true,
            },
            activeInterviewId: activeInterview?.id || null,
            pricePaise: PRICE_PER_INTERVIEW_PAISE,
            priceInr: PRICE_PER_INTERVIEW_INR,
            currency: PAYMENT_CURRENCY,
          };
        } else if (paidRemaining <= 0) {
          return {
            statusCode: "FREE_TRIAL_EXHAUSTED",
            canStartInterview: false,
            accessType: "NONE",
            freeRemaining: 0,
            paidRemaining: 0,
            subscriptionRemaining: 0,
            totalRemaining: 0,
            freeConsumed,
            paidConsumed,
            subscriptionConsumed: foundingStatus.usedThis30DayCycle,
            headline: "Monthly Fair-Use Cap Reached (VEYRAI FOUNDING ACCESS)",
            subtext: `You have completed ${foundingStatus.usedThis30DayCycle} of ${foundingStatus.grant.monthlyFairUseCap} interviews in this 30-day Founding Access cycle. To protect you from surprise charges, access pauses cleanly until the next cycle or optional credit pack purchase.`,
            ctaLabel: "Fair-Use Cap Reached",
            ctaAction: "UNLOCK_INTERVIEW",
            isDeviceLimit: false,
            deviceTrialAlreadyUsed: false,
            activeSubscription: {
              plan: "FOUNDING_ACCESS_8M",
              interval: "8_months_free",
              status: "CAP_REACHED",
              interviewsIncluded: foundingStatus.grant.monthlyFairUseCap,
              interviewsUsed: foundingStatus.usedThis30DayCycle,
              interviewsRemaining: 0,
              currentPeriodEnd: foundingStatus.grant.expiresAt.toISOString(),
              cancelAtPeriodEnd: true,
            },
            activeInterviewId: activeInterview?.id || null,
            pricePaise: PRICE_PER_INTERVIEW_PAISE,
            priceInr: PRICE_PER_INTERVIEW_INR,
            currency: PAYMENT_CURRENCY,
          };
        }
      }
    } catch {}

    // -------------------------------------------------------------
    // PRIORITY 1.8: Limited Lifetime Demo Account Allowance
    // Invariant: Non-expiring, finite (3 credits), decreases strictly with use
    // -------------------------------------------------------------
    if (demoRemaining > 0) {
      return {
        statusCode: "DEMO_CREDITS_AVAILABLE",
        canStartInterview: true,
        accessType: "PURCHASE",
        isDemoAccount: true,
        demoRemaining,
        freeRemaining,
        referralRemaining,
        paidRemaining: paidRemaining + demoRemaining,
        subscriptionRemaining: 0,
        totalRemaining,
        freeConsumed,
        paidConsumed: paidConsumed + demoConsumed,
        subscriptionConsumed,
        headline: `Lifetime Demo Account (${demoRemaining} Session${demoRemaining > 1 ? "s" : ""} Available)`,
        subtext: "Platform demonstration privileges active: 3 lifetime practice interview sessions with full AI evaluation and rubrics.",
        ctaLabel: `Start Demo Interview (${demoRemaining} Left)`,
        ctaAction: "START_PAID",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 2: Purchased One-Time Credits (Single or Pack)
    // Invariant: Device trial limits NEVER block paid credits!
    // -------------------------------------------------------------
    if (paidRemaining > 0) {
      return {
        statusCode: "PURCHASED_CREDITS_AVAILABLE",
        canStartInterview: true,
        accessType: "PURCHASE",
        freeRemaining,
        referralRemaining,
        paidRemaining,
        subscriptionRemaining: 0,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: `${paidRemaining} Interview Credit${paidRemaining > 1 ? "s" : ""} Available`,
        subtext: "You can start your full-length adaptive interview with your purchased credits.",
        ctaLabel: `Start Interview (${paidRemaining} Available)`,
        ctaAction: "START_PAID",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 2.5: Earned Student Referral & Partner Credits
    // Invariant: Device limits & trial exhaustion NEVER block earned credits!
    // -------------------------------------------------------------
    if (referralRemaining > 0) {
      return {
        statusCode: "REFERRAL_CREDITS_AVAILABLE",
        canStartInterview: true,
        accessType: "FREE",
        freeRemaining,
        referralRemaining,
        paidRemaining,
        subscriptionRemaining: 0,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: `${referralRemaining} Free Referral Interview${referralRemaining > 1 ? "s" : ""} Available`,
        subtext: "Complimentary mock interview session earned through the Veyrai Refer & Earn program.",
        ctaLabel: referralRemaining === 1 ? "Start 1 Free Interview" : `Start Interview (${referralRemaining} Available)`,
        ctaAction: "START_FREE",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 3: In-Progress or Scheduled Interview Session Resume
    // -------------------------------------------------------------
    if (activeInterview) {
      const isScheduled = activeInterview.status === "SCHEDULED";
      return {
        statusCode: "INTERVIEW_IN_PROGRESS",
        canStartInterview: true,
        accessType: "RESUME",
        freeRemaining,
        paidRemaining,
        subscriptionRemaining,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: isScheduled ? "Interview Session Ready" : "Interview Session in Progress",
        subtext: isScheduled
          ? "You have a scheduled interview session ready to launch. You can enter now without using additional credits."
          : "You have an active interview session in progress. You can resume it now.",
        ctaLabel: isScheduled ? "Enter Interview Room" : "Resume Active Interview",
        ctaAction: "RESUME",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeInterviewId: activeInterview.id,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 4: Device-level free trial exhausted
    // -------------------------------------------------------------
    if (deviceTrialAlreadyUsed) {
      return {
        statusCode: "DEVICE_TRIAL_ALREADY_USED",
        canStartInterview: false,
        accessType: "NONE",
        freeRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: "Free interview limit reached",
        subtext: "You've already used your free interview. You can purchase additional interview credits or choose a subscription to continue.",
        supportingText: "You've reached the free-trial limit on this device.",
        ctaLabel: "Unlock Interview",
        ctaAction: "UNLOCK_INTERVIEW",
        isDeviceLimit: true,
        deviceTrialAlreadyUsed: true,
        deviceTrialMessage,
        activeSubscription: null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 4.8: Lifetime Demo Account Allowance Exhausted
    // -------------------------------------------------------------
    if (isDemoAccount && demoRemaining === 0 && totalRemaining === 0) {
      return {
        statusCode: "DEMO_CREDITS_EXHAUSTED",
        canStartInterview: false,
        accessType: "NONE",
        isDemoAccount: true,
        demoRemaining: 0,
        freeRemaining: 0,
        referralRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed,
        paidConsumed: paidConsumed + demoConsumed,
        subscriptionConsumed,
        headline: "Lifetime Demo Allowance Exhausted",
        subtext: "You have completed your 3 allocated demo interviews. Purchase additional interview credits or choose a subscription to continue.",
        ctaLabel: "Purchase Credits",
        ctaAction: "UNLOCK_INTERVIEW",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 5: Account-level free trial exhausted
    // -------------------------------------------------------------
    if (hasAccountUsedFreeTrial) {
      return {
        statusCode: "FREE_TRIAL_EXHAUSTED",
        canStartInterview: false,
        accessType: "NONE",
        freeRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed: Math.max(1, freeConsumed),
        paidConsumed,
        subscriptionConsumed,
        headline: "Free interview limit reached",
        subtext: "You've already used your free interview. You can purchase additional interview credits or choose a subscription to continue.",
        ctaLabel: "Unlock Interview",
        ctaAction: "UNLOCK_INTERVIEW",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    // -------------------------------------------------------------
    // PRIORITY 6: Eligible New User with 1 Free Lifetime Interview
    // Only grant FREE_TRIAL_AVAILABLE when ensureInitialEntitlements actually seeded free quota
    // (never override cluster-held, duplicate-phone, or exhausted zero-credit states!)
    // -------------------------------------------------------------
    if (user && freeRemaining <= 0) {
      return {
        statusCode: "FREE_TRIAL_EXHAUSTED",
        canStartInterview: false,
        accessType: "NONE",
        freeRemaining: 0,
        referralRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: "Free interview quota unavailable",
        subtext:
          "Free calibration quota is unavailable on this account or identity cluster. Unlock single interviews, choose a plan, or earn referral credits to continue.",
        ctaLabel: "Unlock Interview",
        ctaAction: "UNLOCK_INTERVIEW",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        pricePaise: PRICE_PER_INTERVIEW_PAISE,
        priceInr: PRICE_PER_INTERVIEW_INR,
        currency: PAYMENT_CURRENCY,
      };
    }

    const effectiveFreeRemaining = freeRemaining > 0 ? freeRemaining : 1;
    return {
      statusCode: "FREE_TRIAL_AVAILABLE",
      canStartInterview: true,
      accessType: "FREE",
      freeRemaining: effectiveFreeRemaining,
      paidRemaining: 0,
      subscriptionRemaining: 0,
      totalRemaining: effectiveFreeRemaining,
      freeConsumed: 0,
      paidConsumed: 0,
      subscriptionConsumed: 0,
      headline: "1 free interview available",
      subtext: "1 Free Lifetime Calibration Session Available (100% Free • No Credit Card Required)",
      ctaLabel: "Start 1 Free Interview",
      ctaAction: "START_FREE",
      isDeviceLimit: false,
      deviceTrialAlreadyUsed: false,
      activeSubscription: null,
      pricePaise: PRICE_PER_INTERVIEW_PAISE,
      priceInr: PRICE_PER_INTERVIEW_INR,
      currency: PAYMENT_CURRENCY,
    };
  }

  /**
   * Get the entitlement balance summary for a user, including active subscription allowances.
   * Delegates directly to authoritative getInterviewAccessStatus.
   */
  public static async getEntitlements(userId: string, installationId?: string | null): Promise<UserEntitlementsSummary> {
    const accessStatus = await this.getInterviewAccessStatus(userId, installationId);

    return {
      freeRemaining: accessStatus.freeRemaining,
      referralRemaining: accessStatus.referralRemaining ?? 0,
      paidRemaining: accessStatus.paidRemaining,
      subscriptionRemaining: accessStatus.subscriptionRemaining,
      totalRemaining: accessStatus.totalRemaining,
      freeConsumed: accessStatus.freeConsumed,
      paidConsumed: accessStatus.paidConsumed,
      subscriptionConsumed: accessStatus.subscriptionConsumed,
      requiresPayment: !accessStatus.canStartInterview,
      deviceTrialAlreadyUsed: accessStatus.deviceTrialAlreadyUsed,
      deviceTrialMessage: accessStatus.deviceTrialMessage,
      isDemoAccount: accessStatus.isDemoAccount,
      demoRemaining: accessStatus.demoRemaining,
      activeSubscription: accessStatus.activeSubscription,
      statusCode: accessStatus.statusCode,
      canStartInterview: accessStatus.canStartInterview,
      accessType: accessStatus.accessType,
      headline: accessStatus.headline,
      subtext: accessStatus.subtext,
      supportingText: accessStatus.supportingText,
      ctaLabel: accessStatus.ctaLabel,
      ctaAction: accessStatus.ctaAction,
      isDeviceLimit: accessStatus.isDeviceLimit,
      activeInterviewId: accessStatus.activeInterviewId,
      oneTimeProducts: ONE_TIME_PRODUCTS,
      pricePaise: PRICE_PER_INTERVIEW_PAISE,
      priceInr: PRICE_PER_INTERVIEW_INR,
      currency: PAYMENT_CURRENCY,
    };
  }

  /**
   * Atomically reserve one available interview credit for a user.
   * Priority: Active Subscription Allowance first, then PURCHASE credit, then FREE / PROMO / REFERRAL credit.
   * Throws PaymentRequiredError or DeviceTrialLimitError if no credits are available.
   */
  public static async reserveCredit(userId: string, installationId?: string | null) {
    try {
      const { ReviewerAccessService } = await import("./reviewerAccessService.ts");
      await ReviewerAccessService.ensureReviewerAccess(userId);
    } catch {}

    try {
      await DemoAccountService.ensureLifetimeDemoGrant(userId);
    } catch {}

    // Founder & Co-Founder Exemption: Platform leadership demonstration accounts bypass all credit checks
    const founderEmail = (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
    const userAccount = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, role: true },
    }).catch(() => null);

    const userEmailNormalized = userAccount?.email?.trim().toLowerCase();
    const isExemptLeader =
      userEmailNormalized === founderEmail ||
      userEmailNormalized === "sudhavalli.ommurali@gmail.com" ||
      userAccount?.role === "COFOUNDER";

    if (isExemptLeader) {
      return {
        id: "founder_unlimited_demo_credit",
        userId,
        source: "FOUNDER",
        status: "RESERVED",
        reservedAt: new Date(),
        consumedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }

    // Ensure user initial entitlements and reconcile history OUTSIDE transaction to prevent pool contention
    await this.ensureInitialEntitlements(userId, null, installationId);

    // Pre-flight check: Account restriction
    const preCheckUser = await db.user.findUnique({
      where: { id: userId },
      select: { trustState: true },
    });
    if (preCheckUser?.trustState === "RESTRICTED" || preCheckUser?.trustState === "SUSPENDED") {
      throw new PaymentRequiredError("Account is currently restricted.");
    }

    // Check if user has an active VEYRAI FOUNDING ACCESS — 8 MONTHS FREE grant under fair-use cap
    try {
      const { FoundingAccessService } = await import("./foundingAccessService.ts");
      const foundingStatus = await FoundingAccessService.getUserFoundingStatus(userId);
      if (foundingStatus.isActive && foundingStatus.grant && !foundingStatus.fairUseCapReached) {
        await db.$executeRawUnsafe(
          `UPDATE "FoundingAccessGrant" SET "totalInterviewsUsed" = "totalInterviewsUsed" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = $1`,
          foundingStatus.grant.id
        ).catch(() => {});
        return {
          id: foundingStatus.grant.id,
          userId,
          source: "FOUNDING_ACCESS_8M",
          status: "RESERVED",
          reservedAt: new Date(),
          consumedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
    } catch {}

    // Check if user has an active subscription with remaining allowance BEFORE starting the atomic transaction
    let activeSubId: string | null = null;
    try {
      const activeSub = await db.subscription.findFirst({
        where: {
          userId,
          status: "ACTIVE",
          currentPeriodEnd: { gt: new Date() },
        },
      });
      if (activeSub && activeSub.interviewsUsed < activeSub.interviewsIncluded) {
        activeSubId = activeSub.id;
      }
    } catch {
      // Table may not exist yet or query failed
    }

    let isDeviceConsumed = false;
    if (installationId) {
      try {
        const { DeviceService } = await import("./deviceService.ts");
        isDeviceConsumed = await DeviceService.isDeviceTrialConsumed(installationId);
      } catch {}
    }

    return await db.$transaction(async (tx) => {
      // 1. Prioritize active SUBSCRIPTION allowance if found outside transaction
      if (activeSubId) {
        const updatedSub = await tx.subscription.updateMany({
          where: {
            id: activeSubId,
            status: "ACTIVE",
            currentPeriodEnd: { gt: new Date() },
          },
          data: {
            interviewsUsed: { increment: 1 },
          },
        });

        if (updatedSub.count > 0) {
          // Create an explicit SUBSCRIPTION entitlement marked as RESERVED
          const subEntitlement = await tx.interviewEntitlement.create({
            data: {
              userId,
              source: "SUBSCRIPTION",
              status: "RESERVED",
              reservedAt: new Date(),
            },
          });

          return subEntitlement;
        }
      }

      // 2. Prioritize PURCHASE credits (One-time purchased credits)
      let candidate = await tx.interviewEntitlement.findFirst({
        where: {
          userId,
          status: "AVAILABLE",
          source: "PURCHASE",
        },
        orderBy: { createdAt: "asc" },
      });

      // 2b. Check DEMO_GRANT credits (Authorized lifetime demonstration allowance)
      if (!candidate) {
        candidate = await tx.interviewEntitlement.findFirst({
          where: {
            userId,
            status: "AVAILABLE",
            source: LIFETIME_DEMO_GRANT_SOURCE,
          },
          orderBy: { createdAt: "asc" },
        });
      }

      // 3. Fall back to REFERRAL credits (Earned student referral credits)
      if (!candidate) {
        candidate = await tx.interviewEntitlement.findFirst({
          where: {
            userId,
            status: "AVAILABLE",
            source: "REFERRAL",
          },
          orderBy: { createdAt: "asc" },
        });
      }

      // 4. Fall back to PROMO / FREE trial credits (blocked if device trial limit already reached)
      if (!candidate) {
        if (isDeviceConsumed) {
          throw new DeviceTrialLimitError(
            "You've reached the free-trial limit on this device. Choose a plan to continue using Veyrai."
          );
        }
        candidate = await tx.interviewEntitlement.findFirst({
          where: {
            userId,
            status: "AVAILABLE",
            source: { in: ["PROMO", "FREE"] },
          },
          orderBy: { createdAt: "asc" },
        });
      }

      if (!candidate) {
        throw new PaymentRequiredError("No available interview credits. Please purchase interview credits or choose a subscription plan to continue.");
      }

      // 5. Mark as RESERVED atomically with conditional WHERE check
      const updateRes = await tx.interviewEntitlement.updateMany({
        where: {
          id: candidate.id,
          status: "AVAILABLE",
        },
        data: {
          status: "RESERVED",
          reservedAt: new Date(),
        },
      });

      if (updateRes.count === 0) {
        throw new PaymentRequiredError("Credit already reserved by concurrent request.");
      }

      return {
        ...candidate,
        status: "RESERVED",
        reservedAt: new Date(),
      };
    }, { timeout: 15000, maxWait: 8000 });
  }

  /**
   * Finalize consumption of a reserved credit and attach it to the interview session.
   * Creates an immutable FreeUsageLedger / InterviewEntitlementEvent record.
   */
  public static async consumeCredit(entitlementId: string, interviewSessionId?: string | null, tx?: any) {
    if (entitlementId === "founder_unlimited_demo_credit" || entitlementId.startsWith("founder_")) {
      return {
        id: entitlementId,
        status: "CONSUMED",
        source: "FOUNDER",
        consumedAt: new Date(),
        interviewSessionId: interviewSessionId || null,
      };
    }

    const client = tx || db;
    const data: any = {
      status: "CONSUMED",
      consumedAt: new Date(),
    };
    if (interviewSessionId) {
      data.interviewSessionId = interviewSessionId;
    }
    const updated = await client.interviewEntitlement.update({
      where: { id: entitlementId },
      data,
    });

    // Record immutable consumption ledger entry
    await client.interviewEntitlementEvent.create({
      data: {
        userId: updated.userId,
        entitlementId: updated.id,
        eventType: "CONSUMED",
        source: updated.source,
        quantity: 1,
        idempotencyKey: `consume_${updated.id}_${interviewSessionId || Date.now()}`,
        details: JSON.stringify({ interviewSessionId }),
      },
    }).catch(() => {});

    return updated;
  }

  /**
   * Release a reserved credit back to AVAILABLE if interview creation aborts or fails.
   */
  public static async releaseCredit(entitlementId: string, tx?: any) {
    if (entitlementId === "founder_unlimited_demo_credit" || entitlementId.startsWith("founder_")) {
      return;
    }

    const client = tx || db;
    const current = await client.interviewEntitlement.findUnique({
      where: { id: entitlementId },
      select: { id: true, userId: true, source: true },
    });

    if (current && current.source === "SUBSCRIPTION") {
      // Revert the incremented interviewsUsed on the active subscription using db (outside tx)
      try {
        const activeSub = await db.subscription.findFirst({
          where: { userId: current.userId, status: "ACTIVE" },
        });
        if (activeSub && activeSub.interviewsUsed > 0) {
          await db.subscription.update({
            where: { id: activeSub.id },
            data: { interviewsUsed: { decrement: 1 } },
          });
        }
      } catch (err: any) {
        console.warn("[EntitlementService] Revert subscription allowance warning:", err?.message);
      }
    }

    const updated = await client.interviewEntitlement.update({
      where: { id: entitlementId },
      data: {
        status: "AVAILABLE",
        reservedAt: null,
        releasedAt: new Date(),
      },
    });

    // Record reversal in ledger
    await client.interviewEntitlementEvent.create({
      data: {
        userId: updated.userId,
        entitlementId: updated.id,
        eventType: "REVERSED",
        source: updated.source,
        quantity: 1,
        idempotencyKey: `release_${updated.id}_${Date.now()}`,
      },
    }).catch(() => {});

    return updated;
  }

  /**
   * Create a Razorpay Order for purchasing interview credit(s).
   * Supports 'single' (₹100, 1 credit) and 'pack' (₹300, 4 credits).
   */
  public static async createOrderForInterview(
    userId: string,
    productIdOrNotes?: string | Record<string, string>,
    additionalNotes?: Record<string, string>
  ) {
    let productId = "single";
    let notes: Record<string, string> = {};

    if (typeof productIdOrNotes === "string") {
      productId = productIdOrNotes.toLowerCase();
      notes = additionalNotes || {};
    } else if (productIdOrNotes && typeof productIdOrNotes === "object") {
      notes = productIdOrNotes;
      if (notes.productId && typeof notes.productId === "string") {
        productId = notes.productId.toLowerCase();
      }
    }

    const product = ONE_TIME_PRODUCTS[productId];
    if (!product) {
      const err: any = new Error(
        `Invalid product identifier: '${productId}'. Supported one-time products are 'single' (₹100, 1 interview) and 'pack' (₹300, 4 interviews).`
      );
      err.status = 400;
      throw err;
    }

    const rzpOrder = await RazorpayService.createOrder({
      amount: product.pricePaise,
      currency: PAYMENT_CURRENCY,
      receipt: `rcpt_iv_${product.id}_${Date.now()}_${userId.slice(-6)}`,
      notes: {
        userId,
        productId: product.id,
        productName: product.name,
        credits: String(product.credits),
        purpose: "INTERVIEW_CREDIT",
        ...notes,
      },
    });

    const paymentOrder = await db.paymentOrder.create({
      data: {
        userId,
        razorpayOrderId: rzpOrder.order_id,
        amount: product.pricePaise,
        currency: PAYMENT_CURRENCY,
        status: "CREATED",
        purpose: "INTERVIEW_CREDIT",
        productId: product.id,
        credits: product.credits,
      },
    });

    return {
      orderId: rzpOrder.order_id,
      amount: product.pricePaise,
      currency: PAYMENT_CURRENCY,
      keyId: rzpOrder.key_id,
      paymentOrderId: paymentOrder.id,
      productId: product.id,
      credits: product.credits,
    };
  }

  /**
   * Verify signature and grant PURCHASE interview credit(s) idempotently.
   * Grants 1 credit for 'single' (₹100) and 4 credits for 'pack' (₹300).
   */
  public static async verifyAndGrantCredit(params: {
    userId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    const { userId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = params;

    // 1. Verify cryptographic HMAC-SHA256 signature
    const isValid = RazorpayService.verifyPaymentSignature({
      order_id: razorpayOrderId,
      payment_id: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isValid) {
      const err: any = new Error("Invalid payment signature.");
      err.status = 400;
      throw err;
    }

    // 2. Atomic database update and credit grant
    const result = await db.$transaction(async (tx) => {
      const order = await tx.paymentOrder.findUnique({
        where: { razorpayOrderId },
      });

      if (!order) {
        // Fallback for orders created outside or in isolated testing
        const createdOrder = await tx.paymentOrder.create({
          data: {
            userId,
            razorpayOrderId,
            razorpayPaymentId,
            amount: PRICE_PER_INTERVIEW_PAISE,
            currency: PAYMENT_CURRENCY,
            status: "PAID",
            purpose: "INTERVIEW_CREDIT",
            productId: "single",
            credits: 1,
            paidAt: new Date(),
          },
        });

        const entitlement = await tx.interviewEntitlement.create({
          data: {
            userId,
            source: "PURCHASE",
            status: "AVAILABLE",
            paymentOrderId: createdOrder.id,
            razorpayPaymentId,
          },
        });

        return {
          order: createdOrder,
          entitlements: [entitlement],
          creditsGranted: 1,
          granted: true,
        };
      }

      if (order.userId !== userId) {
        const err: any = new Error("Order does not belong to the authenticated user.");
        err.status = 403;
        throw err;
      }

      // Check if already processed (Idempotent)
      if (order.status === "PAID") {
        const existingEntitlements = await tx.interviewEntitlement.findMany({
          where: { paymentOrderId: order.id },
        });

        if (existingEntitlements.length > 0) {
          return {
            order,
            entitlements: existingEntitlements,
            creditsGranted: existingEntitlements.length,
            granted: false, // Already granted previously
          };
        }
      }

      // Update order to PAID
      const updatedOrder = await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: "PAID",
          razorpayPaymentId,
          paidAt: new Date(),
        },
      });

      const creditsToGrant = order.credits || (order.amount === 30000 ? 4 : 1);
      const newEntitlements = [];

      for (let i = 0; i < creditsToGrant; i++) {
        const ent = await tx.interviewEntitlement.create({
          data: {
            userId,
            source: "PURCHASE",
            status: "AVAILABLE",
            paymentOrderId: updatedOrder.id,
            razorpayPaymentId,
          },
        });
        newEntitlements.push(ent);
      }

      await tx.interviewEntitlementEvent.create({
        data: {
          userId,
          eventType: "GRANTED",
          source: "PURCHASE",
          quantity: creditsToGrant,
          idempotencyKey: `purchase_${updatedOrder.id}`,
          details: JSON.stringify({
            razorpayPaymentId,
            productId: updatedOrder.productId,
            credits: creditsToGrant,
          }),
        },
      }).catch(() => {});

      return {
        order: updatedOrder,
        entitlement: newEntitlements[0],
        entitlements: newEntitlements,
        creditsGranted: creditsToGrant,
        granted: true,
      };
    });

    // Partner Referral Commission Conversion
    try {
      const { PartnerReferralService } = await import("./partnerReferralService.ts");
      const grossAmount = (result.order?.amount || PRICE_PER_INTERVIEW_PAISE) / 100;
      await PartnerReferralService.processPaymentConversion({
        paymentId: razorpayPaymentId,
        orderId: razorpayOrderId,
        userId,
        grossAmount,
        currency: PAYMENT_CURRENCY,
        metadata: { source: "verifyPayment" },
      });
    } catch (e: any) {
      console.warn("[PartnerCommission] Failed in verifyPayment:", e?.message);
    }

    return result;
  }

  /**
   * Process Razorpay webhook events idempotently.
   */
  public static async processWebhook(rawBody: string, signature: string) {
    // 1. Verify webhook signature
    const isValid = RazorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      const err: any = new Error("Invalid webhook signature.");
      err.status = 400;
      throw err;
    }

    const payload = JSON.parse(rawBody);
    const eventId = payload.event_id || payload.id || `evt_${Date.now()}_${Math.random()}`;
    const eventType = payload.event || "unknown";

    // 2. Check for duplicate webhook event
    const existingEvent = await db.paymentWebhookEvent.findUnique({
      where: { eventId },
    });

    if (existingEvent) {
      return { duplicate: true, eventId, eventType };
    }

    // 3. Handle payment captured or order paid
    if (eventType === "payment.captured" || eventType === "order.paid") {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderEntity = payload.payload?.order?.entity;

      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id;

      if (orderId && paymentId) {
        await db.$transaction(async (tx) => {
          const order = await tx.paymentOrder.findUnique({
            where: { razorpayOrderId: orderId },
          });

          if (order && order.status !== "PAID") {
            await tx.paymentOrder.update({
              where: { id: order.id },
              data: {
                status: "PAID",
                razorpayPaymentId: paymentId,
                paidAt: new Date(),
              },
            });

            // Grant credits if not already granted
            const existingCount = await tx.interviewEntitlement.count({
              where: { paymentOrderId: order.id },
            });

            const targetCredits = order.credits || (order.amount === 30000 ? 4 : 1);
            const remainingToGrant = Math.max(0, targetCredits - existingCount);

            for (let i = 0; i < remainingToGrant; i++) {
              await tx.interviewEntitlement.create({
                data: {
                  userId: order.userId,
                  source: "PURCHASE",
                  status: "AVAILABLE",
                  paymentOrderId: order.id,
                  razorpayPaymentId: paymentId,
                },
              });
            }

            if (remainingToGrant > 0) {
              await tx.interviewEntitlementEvent.create({
                data: {
                  userId: order.userId,
                  eventType: "GRANTED",
                  source: "PURCHASE",
                  quantity: remainingToGrant,
                  idempotencyKey: `webhook_purchase_${order.id}_${eventId}`,
                  details: JSON.stringify({
                    paymentId,
                    productId: order.productId,
                    credits: remainingToGrant,
                  }),
                },
              }).catch(() => {});
            }
          }
        });

        // Partner Commission Conversion
        try {
          const { PartnerReferralService } = await import("./partnerReferralService.ts");
          const order = await db.paymentOrder.findFirst({
            where: { razorpayOrderId: orderId },
          });
          if (order?.userId) {
            const gross = (order.amount || paymentEntity?.amount || 0) / 100;
            await PartnerReferralService.processPaymentConversion({
              paymentId,
              orderId,
              userId: order.userId,
              grossAmount: gross,
              currency: order.currency || "INR",
              metadata: { source: "webhook", eventType },
            });
          }
        } catch (e: any) {
          console.warn("[PartnerCommission] Webhook conversion failed:", e?.message);
        }
      }
    }

    // Handle payment failures
    if (eventType === "payment.failed") {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id;
      if (orderId) {
        await db.paymentOrder.updateMany({
          where: { razorpayOrderId: orderId, status: "CREATED" },
          data: { status: "FAILED" },
        }).catch(() => {});
      }
    }

    // Handle refunds
    if (eventType === "refund.processed") {
      const paymentEntity = payload.payload?.payment?.entity;
      const paymentId = paymentEntity?.id;
      if (paymentId) {
        await db.$transaction(async (tx) => {
          const order = await tx.paymentOrder.findFirst({
            where: { razorpayPaymentId: paymentId },
          });
          if (order) {
            await tx.paymentOrder.update({
              where: { id: order.id },
              data: { status: "REFUNDED" },
            });

            const revoked = await tx.interviewEntitlement.updateMany({
              where: { paymentOrderId: order.id, status: "AVAILABLE" },
              data: { status: "RELEASED", releasedAt: new Date() },
            });

            await tx.interviewEntitlementEvent.create({
              data: {
                userId: order.userId,
                eventType: "REVOKED",
                source: "PURCHASE",
                quantity: revoked.count,
                idempotencyKey: `refund_${order.id}_${eventId}`,
                details: JSON.stringify({ paymentId, refundedCount: revoked.count }),
              },
            }).catch(() => {});
          }
        });

        // Partner Referral Commission Reversal
        try {
          const { PartnerReferralService } = await import("./partnerReferralService.ts");
          await PartnerReferralService.processRefundOrChargeback({
            paymentId,
            reason: "Razorpay refund webhook processed",
          });
        } catch (e: any) {
          console.warn("[PartnerCommission] Webhook refund reversal failed:", e?.message);
        }
      }
    }

    // Handle Razorpay subscription webhook events
    if (eventType === "subscription.activated" || eventType === "subscription.charged") {
      const subEntity = payload.payload?.subscription?.entity;
      const paymentEntity = payload.payload?.payment?.entity;
      const notes = subEntity?.notes || paymentEntity?.notes || {};
      const userId = notes.userId;
      const planId = notes.planId || "starter";
      const interval = (notes.interval === "yearly" ? "yearly" : "monthly") as "monthly" | "yearly";

      if (userId) {
        const plan = SUBSCRIPTION_PLANS[planId.toLowerCase()] || SUBSCRIPTION_PLANS.starter;
        const interviewsIncluded = interval === "yearly" ? plan.annualInterviews : plan.monthlyInterviews;
        const now = new Date();
        const durationDays = interval === "yearly" ? 365 : 30;
        const currentPeriodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

        await db.$transaction(async (tx) => {
          let existingSub = await tx.subscription.findFirst({
            where: { userId },
            orderBy: { createdAt: "desc" },
          });

          if (existingSub) {
            await tx.subscription.update({
              where: { id: existingSub.id },
              data: {
                plan: plan.name.toUpperCase(),
                interval,
                status: "ACTIVE",
                interviewsIncluded,
                interviewsUsed: 0,
                currentPeriodStart: now,
                currentPeriodEnd,
                cancelAtPeriodEnd: false,
                razorpaySubscriptionId: subEntity?.id || null,
                razorpayPaymentId: paymentEntity?.id || null,
              },
            });
          } else {
            await tx.subscription.create({
              data: {
                userId,
                plan: plan.name.toUpperCase(),
                interval,
                status: "ACTIVE",
                interviewsIncluded,
                interviewsUsed: 0,
                currentPeriodStart: now,
                currentPeriodEnd,
                cancelAtPeriodEnd: false,
                razorpaySubscriptionId: subEntity?.id || null,
                razorpayPaymentId: paymentEntity?.id || null,
              },
            });
          }

          await tx.interviewEntitlementEvent.create({
            data: {
              userId,
              eventType: "GRANTED",
              source: "SUBSCRIPTION",
              quantity: interviewsIncluded,
              idempotencyKey: `webhook_sub_${eventId}`,
              details: JSON.stringify({ eventType, planId: plan.id, interval }),
            },
          }).catch(() => {});
        });

        // Partner Referral Subscription Conversion
        try {
          const { PartnerReferralService } = await import("./partnerReferralService.ts");
          const subPaymentId = paymentEntity?.id;
          const amountPaise = paymentEntity?.amount || 0;
          if (subPaymentId && amountPaise > 0) {
            await PartnerReferralService.processPaymentConversion({
              paymentId: subPaymentId,
              userId,
              grossAmount: amountPaise / 100,
              currency: paymentEntity?.currency || "INR",
              metadata: { source: "subscription.charged", planId, interval },
            });
          }
        } catch (e: any) {
          console.warn("[PartnerCommission] Subscription webhook conversion failed:", e?.message);
        }
      }
    } else if (eventType === "subscription.cancelled" || eventType === "subscription.halted") {
      const subEntity = payload.payload?.subscription?.entity;
      if (subEntity?.id) {
        await db.subscription.updateMany({
          where: { razorpaySubscriptionId: subEntity.id },
          data: { status: "CANCELLED", cancelAtPeriodEnd: true },
        });
      }
    } else if (eventType === "subscription.completed" || eventType === "subscription.expired") {
      const subEntity = payload.payload?.subscription?.entity;
      if (subEntity?.id) {
        await db.subscription.updateMany({
          where: { razorpaySubscriptionId: subEntity.id },
          data: { status: "EXPIRED", cancelAtPeriodEnd: true },
        });
      }
    } else if (eventType === "subscription.pending" || eventType === "subscription.paused") {
      const subEntity = payload.payload?.subscription?.entity;
      if (subEntity?.id) {
        await db.subscription.updateMany({
          where: { razorpaySubscriptionId: subEntity.id },
          data: { status: "PAST_DUE" },
        });
      }
    }

    // 4. Record event
    await db.paymentWebhookEvent.create({
      data: {
        eventId,
        eventType,
      },
    });

    return { success: true, eventId, eventType };
  }

  /**
   * Create Razorpay Order for starting or renewing a recurring subscription plan.
   */
  public static async createSubscriptionOrder(params: {
    userId: string;
    planId: "starter" | "pro" | "premium";
    interval: "monthly" | "yearly";
    notes?: Record<string, string>;
  }) {
    const { userId, planId, interval, notes } = params;
    const plan = SUBSCRIPTION_PLANS[planId.toLowerCase()];
    if (!plan) {
      const err: any = new Error(`Invalid plan identifier: ${planId}`);
      err.status = 400;
      throw err;
    }

    const amountPaise = interval === "yearly" ? plan.annualPaise : plan.monthlyPaise;
    const interviewsIncluded = interval === "yearly" ? plan.annualInterviews : plan.monthlyInterviews;

    const rzpOrder = await RazorpayService.createOrder({
      amount: amountPaise,
      currency: PAYMENT_CURRENCY,
      receipt: `sub_${plan.id}_${interval.slice(0, 1)}_${Date.now()}_${userId.slice(-6)}`,
      notes: {
        userId,
        planId: plan.id,
        planName: plan.name,
        interval,
        interviewsIncluded: String(interviewsIncluded),
        purpose: "SUBSCRIPTION",
        ...notes,
      },
    });

    const paymentOrder = await db.paymentOrder.create({
      data: {
        userId,
        razorpayOrderId: rzpOrder.order_id,
        amount: amountPaise,
        currency: PAYMENT_CURRENCY,
        status: "CREATED",
        purpose: `SUBSCRIPTION_${plan.name.toUpperCase()}_${interval.toUpperCase()}`,
      },
    });

    return {
      orderId: rzpOrder.order_id,
      amount: amountPaise,
      currency: PAYMENT_CURRENCY,
      keyId: rzpOrder.key_id,
      paymentOrderId: paymentOrder.id,
      plan: {
        id: plan.id,
        name: plan.name,
        interval,
        interviewsIncluded,
        amountPaise,
        amountInr: interval === "yearly" ? plan.annualPriceInr : plan.monthlyPriceInr,
      },
    };
  }

  /**
   * Verify signature and activate or extend a user's subscription.
   */
  public static async verifyAndActivateSubscription(params: {
    userId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    planId: "starter" | "pro" | "premium";
    interval: "monthly" | "yearly";
  }) {
    const { userId, razorpayOrderId, razorpayPaymentId, razorpaySignature, planId, interval } = params;
    const plan = SUBSCRIPTION_PLANS[planId.toLowerCase()];
    if (!plan) {
      const err: any = new Error(`Invalid plan identifier: ${planId}`);
      err.status = 400;
      throw err;
    }

    // 1. Verify HMAC signature
    const isValid = RazorpayService.verifyPaymentSignature({
      order_id: razorpayOrderId,
      payment_id: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isValid) {
      const err: any = new Error("Invalid payment signature.");
      err.status = 400;
      throw err;
    }

    const interviewsIncluded = interval === "yearly" ? plan.annualInterviews : plan.monthlyInterviews;
    const now = new Date();
    const periodDurationMs = interval === "yearly" ? 365 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    const currentPeriodEnd = new Date(now.getTime() + periodDurationMs);

    return await db.$transaction(async (tx) => {
      // Mark payment order as PAID
      await tx.paymentOrder.updateMany({
        where: { razorpayOrderId },
        data: {
          status: "PAID",
          razorpayPaymentId,
          paidAt: now,
        },
      });

      // Find or create Subscription record
      let subscription = await tx.subscription.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
      });

      if (subscription) {
        subscription = await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            plan: plan.name.toUpperCase(),
            interval,
            status: "ACTIVE",
            interviewsIncluded,
            interviewsUsed: 0, // Reset usage counter on new paid period
            currentPeriodStart: now,
            currentPeriodEnd,
            cancelAtPeriodEnd: false,
            razorpayPaymentId,
            razorpayOrderId,
          },
        });
      } else {
        subscription = await tx.subscription.create({
          data: {
            userId,
            plan: plan.name.toUpperCase(),
            interval,
            status: "ACTIVE",
            interviewsIncluded,
            interviewsUsed: 0,
            currentPeriodStart: now,
            currentPeriodEnd,
            cancelAtPeriodEnd: false,
            razorpayPaymentId,
            razorpayOrderId,
          },
        });
      }

      // Record entitlement event in ledger
      await tx.interviewEntitlementEvent.create({
        data: {
          userId,
          eventType: "GRANTED",
          source: "SUBSCRIPTION",
          quantity: interviewsIncluded,
          idempotencyKey: `sub_activate_${subscription.id}_${razorpayPaymentId}`,
          details: JSON.stringify({
            plan: plan.id,
            interval,
            razorpayPaymentId,
            razorpayOrderId,
            currentPeriodEnd,
          }),
        },
      }).catch(() => {});

      return subscription;
    });
  }

  /**
   * Cancel subscription at current billing period end
   */
  public static async cancelSubscription(userId: string) {
    const sub = await db.subscription.findFirst({
      where: { userId, status: "ACTIVE" },
    });
    if (!sub) {
      throw new Error("No active subscription found to cancel.");
    }
    return await db.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: true },
    });
  }

  /**
   * Get active subscription for a user
   */
  public static async getSubscription(userId: string) {
    return await db.subscription.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }).catch(() => null);
  }
}

