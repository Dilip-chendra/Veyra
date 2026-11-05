import { db, ensureDatabaseSchema } from "../db.ts";
import { DeviceService } from "./deviceService.ts";

export type TrialEligibilityReason =
  | "PAID_ENTITLEMENT_ACTIVE"
  | "ACCOUNT_TRIAL_ALREADY_USED"
  | "DEVICE_TRIAL_ALREADY_USED"
  | "TRIAL_ELIGIBLE"
  | "REVIEW_REQUIRED";

export interface TrialEligibilityResult {
  allowed: boolean;
  reason: TrialEligibilityReason;
  message?: string;
  deviceTrialAlreadyUsed: boolean;
  requiresPayment: boolean;
  freeRemaining?: number;
  activeSubscription?: {
    plan: string;
    interviewsRemaining: number;
  } | null;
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

export class TrialEligibilityService {
  public static readonly DEVICE_TRIAL_LIMIT_MESSAGE =
    "You've reached the free-trial limit on this device. A free trial has already been used on this device. Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial. Choose a plan to continue using Veyrai.";

  /**
   * Central evaluation of trial eligibility across user account, active subscriptions, and device hardware records.
   * Priority invariant: Paid users are NEVER blocked by device trial restrictions.
   */
  public static async evaluateTrialEligibility(params: {
    userId: string;
    installationId?: string | null;
    req?: Request | null;
  }): Promise<TrialEligibilityResult> {
    const { userId, installationId, req } = params;
    await ensureDatabaseSchema().catch(() => {});

    // -------------------------------------------------------------
    // RULE 0: Founder & Co-Founder Account Exemption
    // dilip.madagari@gmail.com & sudhavalli.ommurali@gmail.com have permanent demonstration access with zero trial consumption
    // -------------------------------------------------------------
    const founderEmail = (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
    const userObj = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, role: true },
    }).catch(() => null);

    const emailNorm = userObj?.email?.trim().toLowerCase();
    if (emailNorm === founderEmail || emailNorm === "sudhavalli.ommurali@gmail.com" || userObj?.role === "COFOUNDER") {
      return {
        allowed: true,
        reason: "TRIAL_ELIGIBLE",
        deviceTrialAlreadyUsed: false,
        requiresPayment: false,
        freeRemaining: 9999,
      };
    }

    // -------------------------------------------------------------
    // RULE 1: Paid access priority
    // Legitimate paying users with active subscriptions or purchased credits are NEVER blocked by trial limits.
    // -------------------------------------------------------------
    try {
      const activeSub = await db.subscription.findFirst({
        where: {
          userId,
          status: "ACTIVE",
          currentPeriodEnd: { gt: new Date() },
        },
      }).catch(() => null);

      if (activeSub && activeSub.interviewsUsed < activeSub.interviewsIncluded) {
        return {
          allowed: true,
          reason: "PAID_ENTITLEMENT_ACTIVE",
          deviceTrialAlreadyUsed: false,
          requiresPayment: false,
          activeSubscription: {
            plan: activeSub.plan,
            interviewsRemaining: Math.max(0, activeSub.interviewsIncluded - activeSub.interviewsUsed),
          },
        };
      }
    } catch {
      // Non-fatal
    }

    try {
      const paidCredit = await db.interviewEntitlement.findFirst({
        where: {
          userId,
          source: "PURCHASE",
          status: { in: ["AVAILABLE", "RESERVED"] },
        },
      }).catch(() => null);

      if (paidCredit) {
        return {
          allowed: true,
          reason: "PAID_ENTITLEMENT_ACTIVE",
          deviceTrialAlreadyUsed: false,
          requiresPayment: false,
        };
      }
    } catch {
      // Non-fatal
    }

    // -------------------------------------------------------------
    // RULE 2: Account-level free trial check
    // Has this user account itself already consumed a free trial?
    // -------------------------------------------------------------
    try {
      // Check if user has an active unconsumed FREE, PROMO, or REFERRAL entitlement
      const availableEntitlement = await db.interviewEntitlement.findFirst({
        where: {
          userId,
          source: { in: ["FREE", "PROMO", "REFERRAL"] },
          status: "AVAILABLE",
        },
      }).catch(() => null);

      if (availableEntitlement) {
        // Genuine referral or welcome entitlement is ready — device recognition must NOT block!
        return {
          allowed: true,
          reason: "TRIAL_ELIGIBLE",
          deviceTrialAlreadyUsed: false,
          requiresPayment: false,
          freeRemaining: 1,
        };
      }

      const consumedEntitlement = await db.interviewEntitlement.findFirst({
        where: {
          userId,
          source: { in: ["FREE", "PROMO", "REFERRAL"] },
          status: "CONSUMED",
        },
      }).catch(() => null);

      if (consumedEntitlement) {
        return {
          allowed: false,
          reason: "ACCOUNT_TRIAL_ALREADY_USED",
          message: "Your 1 free calibration interview is complete. Please choose a subscription plan to continue practicing.",
          deviceTrialAlreadyUsed: false,
          requiresPayment: true,
          freeRemaining: 0,
        };
      }

      // Check if user has an existing completed or active interview
      const existingInterview = await db.interview.findFirst({
        where: {
          userId,
          status: { in: ["COMPLETED", "IN_PROGRESS"] },
        },
      }).catch(() => null);

      if (existingInterview) {
        return {
          allowed: false,
          reason: "ACCOUNT_TRIAL_ALREADY_USED",
          message: "Your 1 free calibration interview is complete. Please choose a subscription plan to continue practicing.",
          deviceTrialAlreadyUsed: false,
          requiresPayment: true,
          freeRemaining: 0,
        };
      }
    } catch {
      // Non-fatal
    }

    // -------------------------------------------------------------
    // RULE 3: Device-level persistent trial check
    // Has this physical device or browser instance already consumed a free trial?
    // -------------------------------------------------------------
    let resolvedInstallationId = installationId;
    if (!resolvedInstallationId && req) {
      resolvedInstallationId = DeviceService.extractInstallationId(req);
    }

    if (resolvedInstallationId) {
      try {
        const isDeviceConsumed = await DeviceService.isDeviceTrialConsumed(resolvedInstallationId);
        if (isDeviceConsumed) {
          return {
            allowed: false,
            reason: "DEVICE_TRIAL_ALREADY_USED",
            message: this.DEVICE_TRIAL_LIMIT_MESSAGE,
            deviceTrialAlreadyUsed: true,
            requiresPayment: true,
            freeRemaining: 0,
          };
        }

        const device = await db.deviceInstance.findUnique({
          where: { installationId: resolvedInstallationId },
          include: {
            deviceTrials: {
              where: { status: "CONSUMED" },
            },
          },
        }).catch(() => null);

        if (device) {
          const hasConsumedOnDevice =
            device.hasConsumedTrial ||
            (device.deviceTrials && device.deviceTrials.length > 0);

          if (hasConsumedOnDevice) {
            return {
              allowed: false,
              reason: "DEVICE_TRIAL_ALREADY_USED",
              message: this.DEVICE_TRIAL_LIMIT_MESSAGE,
              deviceTrialAlreadyUsed: true,
              requiresPayment: true,
              freeRemaining: 0,
            };
          }

          // Check multi-account cluster linked to this device
          const clusterMembers = await db.identityClusterMember.findMany({
            where: { deviceInstanceId: device.id },
            include: { cluster: true },
          }).catch(() => []);

          for (const member of clusterMembers) {
            if (
              member.cluster &&
              member.cluster.freeEntitlementsClaimed > 0 &&
              member.userId !== userId
            ) {
              return {
                allowed: false,
                reason: "DEVICE_TRIAL_ALREADY_USED",
                message: this.DEVICE_TRIAL_LIMIT_MESSAGE,
                deviceTrialAlreadyUsed: true,
                requiresPayment: true,
                freeRemaining: 0,
              };
            }
          }
        }
      } catch (err: any) {
        console.warn("[TrialEligibilityService] Device evaluation warning:", err?.message);
      }
    }

    // -------------------------------------------------------------
    // RULE 4: Clean device and eligible user
    // -------------------------------------------------------------
    return {
      allowed: true,
      reason: "TRIAL_ELIGIBLE",
      deviceTrialAlreadyUsed: false,
      requiresPayment: false,
      freeRemaining: 1,
    };
  }

  /**
   * Records that the device and user have consumed their free trial session.
   * Creates an immutable DeviceTrialRecord and sets hasConsumedTrial on DeviceInstance.
   */
  public static async recordTrialConsumption(params: {
    userId: string;
    installationId: string;
    interviewSessionId?: string | null;
    req?: Request | null;
  }): Promise<void> {
    const { userId, installationId, interviewSessionId, req } = params;

    // Never mark device or user trial consumed for founder or co-founder demonstration accounts
    const founderEmail = (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
    const userObj = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, role: true },
    }).catch(() => null);

    const emailNorm = userObj?.email?.trim().toLowerCase();
    if (emailNorm === founderEmail || emailNorm === "sudhavalli.ommurali@gmail.com" || userObj?.role === "COFOUNDER") {
      return;
    }

    let userAgent = "";
    let ipAddress = "";

    if (req) {
      userAgent = req.headers.get("user-agent") || "";
      const forwarded = req.headers.get("x-forwarded-for");
      ipAddress = forwarded ? forwarded.split(",")[0].trim() : "";
    }

    try {
      await DeviceService.markDeviceTrialConsumed({
        installationId,
        userId,
        interviewSessionId,
        userAgent,
        ipAddress,
      });

      // Update IdentityCluster if present
      const { IdentityClusterService } = await import("./identityClusterService.ts");
      await IdentityClusterService.recordClusterFreeClaim(userId).catch(() => {});
    } catch (err: any) {
      console.warn("[TrialEligibilityService] Failed to record trial consumption:", err?.message);
    }
  }

  /**
   * Helper to check if a user is eligible to claim a free trial on a given device.
   */
  public static async canUserClaimFreeTrial(userId: string, installationId?: string | null): Promise<boolean> {
    const res = await this.evaluateTrialEligibility({ userId, installationId });
    return res.allowed && res.reason === "TRIAL_ELIGIBLE";
  }
}
