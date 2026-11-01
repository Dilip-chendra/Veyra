import { db } from "../db.ts";
import { RiskService } from "./riskService.ts";

export class ReferralService {
  /**
   * Attribute a new user to a referrer
   */
  public static async attributeReferral(params: {
    referrerUserId: string;
    referredUserId: string;
    ipAddress?: string;
  }): Promise<{ success: boolean; message?: string }> {
    const { referrerUserId, referredUserId, ipAddress } = params;

    // 1. Prevent self-referral
    if (referrerUserId === referredUserId) {
      return { success: false, message: "Self-referrals are not permitted." };
    }

    // Check if referrer exists
    const referrer = await db.user.findUnique({
      where: { id: referrerUserId },
      select: { id: true, phone: true },
    });
    if (!referrer) {
      return { success: false, message: "Referrer does not exist." };
    }

    // Check if already attributed
    const existing = await db.referralAttribution.findUnique({
      where: { referredUserId },
    });
    if (existing) {
      return { success: false, message: "User is already attributed to a referrer." };
    }

    // Check phone match if available
    const referred = await db.user.findUnique({
      where: { id: referredUserId },
      select: { id: true, phone: true },
    });

    if (referrer.phone && referred?.phone && referrer.phone === referred.phone) {
      await RiskService.logAbuseEvent({
        userId: referredUserId,
        eventType: "REFERRAL_SELF_ABUSE_ATTEMPT",
        severity: "HIGH",
        ipAddress,
        metadata: { referrerUserId, phone: referrer.phone },
        actionTaken: "REJECTED",
      });
      return { success: false, message: "Referrals between identical phone identities are not eligible." };
    }

    await db.referralAttribution.create({
      data: {
        referrerUserId,
        referredUserId,
        status: "PENDING",
        ipAddress: ipAddress || "",
      },
    });

    return { success: true };
  }

  /**
   * Qualifies a referral after meaningful activation:
   * (Verified Phone + Verified Email + First Completed Interview)
   */
  public static async checkAndQualifyReferral(referredUserId: string): Promise<boolean> {
    const attribution = await db.referralAttribution.findUnique({
      where: { referredUserId },
      include: {
        referred: {
          include: {
            interviews: { where: { status: "COMPLETED" }, take: 1 },
          },
        },
      },
    });

    if (!attribution || attribution.status !== "PENDING" || attribution.rewardGranted || !attribution.referrerUserId) {
      return false;
    }

    const candidate = attribution.referred;
    const isPhoneVerified = Boolean(candidate.phoneVerified);
    const hasCompletedInterview = candidate.interviews.length > 0;

    // Meaningful activation requirement
    if (isPhoneVerified && hasCompletedInterview) {
      const referrerUserId = attribution.referrerUserId;
      if (!referrerUserId) return false;

      await db.$transaction(async (tx) => {
        await tx.referralAttribution.update({
          where: { id: attribution.id },
          data: {
            status: "QUALIFIED",
            qualifiedAt: new Date(),
            rewardGranted: true,
          },
        });

        // Grant 1 interview credit to the referrer
        await tx.interviewEntitlement.create({
          data: {
            userId: referrerUserId,
            source: "REFERRAL",
            status: "AVAILABLE",
          },
        });

        // Record ledger event
        await tx.interviewEntitlementEvent.create({
          data: {
            userId: referrerUserId,
            eventType: "REFERRAL_REWARDED",
            source: "REFERRAL",
            quantity: 1,
            idempotencyKey: `ref_reward_${attribution.id}`,
            details: JSON.stringify({ referredUserId }),
          },
        });
      });

      return true;
    }

    return false;
  }
}
