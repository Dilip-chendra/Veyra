import { db } from "../db.ts";
import { RiskService } from "./riskService.ts";
import { RateLimitService } from "./rateLimitService.ts";

export class PromoService {
  /**
   * Seed default promotional campaigns if not present
   */
  public static async ensureDefaultCampaigns() {
    const defaultCodes = [
      {
        code: "VEYRA1YEAR",
        campaign: "1-Year Launch Campaign",
        creditsGranted: 50,
        maxRedemptions: 5000,
        onePerIdentity: true,
      },
      {
        code: "VEYRAPRO",
        campaign: "Pro Community Launch",
        creditsGranted: 3,
        maxRedemptions: 10000,
        onePerIdentity: true,
      },
    ];

    for (const item of defaultCodes) {
      await db.promoCode.upsert({
        where: { code: item.code },
        update: {},
        create: {
          code: item.code,
          campaign: item.campaign,
          creditsGranted: item.creditsGranted,
          maxRedemptions: item.maxRedemptions,
          onePerIdentity: item.onePerIdentity,
          isActive: true,
        },
      });
    }
  }

  /**
   * Redeem a promotional code with identity-binding and anti-farming protection
   */
  public static async redeemPromo(params: {
    userId: string;
    code: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{
    success: boolean;
    creditsGranted: number;
    campaign: string;
    message: string;
  }> {
    await this.ensureDefaultCampaigns();

    const cleanCode = (params.code || "").trim().toUpperCase();
    if (!cleanCode) {
      throw new Error("Promo code is required.");
    }

    // Rate Limiting: Max 5 promo attempts per 15 minutes per user
    await RateLimitService.assertRateLimit(
      `promo_attempt:user:${params.userId}`,
      5,
      900,
      "Too many promo attempts. Please try again later."
    );

    const user = await db.user.findUnique({
      where: { id: params.userId },
      include: {
        verifiedPhones: true,
        riskProfile: true,
      },
    });

    if (!user) {
      throw new Error("User account not found.");
    }

    // Gated requirement: Verified Phone identity is required for promotional claims
    if (!user.phoneVerified || !user.phone) {
      throw new Error("Phone verification is required before redeeming promotional codes.");
    }

    // Check risk profile
    if (user.trustState === "RESTRICTED" || user.trustState === "SUSPENDED") {
      throw new Error("Your account is restricted from redeeming promotional codes. Please contact support.");
    }

    const promo = await db.promoCode.findUnique({
      where: { code: cleanCode },
    });

    if (!promo || !promo.isActive) {
      throw new Error("Invalid or inactive promotional code.");
    }

    if (promo.expiresAt && new Date() > promo.expiresAt) {
      throw new Error("This promotional code has expired.");
    }

    if (promo.currentRedemptions >= promo.maxRedemptions) {
      throw new Error("This promotional campaign has reached its maximum capacity.");
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // CRITICAL IDENTITY CHECK: ONE REDEMPTION PER VERIFIED PHONE IDENTITY
    // ─────────────────────────────────────────────────────────────────────────────
    if (promo.onePerIdentity) {
      // 1. Check if this exact user already redeemed this promo
      const existingUserRedemption = await db.promoRedemption.findUnique({
        where: {
          promoCodeId_userId: {
            promoCodeId: promo.id,
            userId: user.id,
          },
        },
      });

      if (existingUserRedemption) {
        throw new Error("You have already redeemed this promotional code on your account.");
      }

      // 2. Check if ANY other account sharing this verified phone number redeemed this promo
      const phoneRedemption = await db.promoRedemption.findFirst({
        where: {
          promoCodeId: promo.id,
          verifiedPhoneNumber: user.phone,
        },
      });

      if (phoneRedemption) {
        await RiskService.logAbuseEvent({
          userId: user.id,
          identityId: user.phone,
          eventType: "PROMO_CODE_REUSE_ATTEMPT",
          severity: "HIGH",
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
          metadata: { promoCode: cleanCode, phone: user.phone },
          actionTaken: "BLOCKED",
        });

        throw new Error(
          "This promotional offer has already been redeemed for this verified phone identity."
        );
      }
    }

    // Atomic transaction: Increment count, record redemption, grant entitlements
    return await db.$transaction(async (tx) => {
      // Create redemption record
      await tx.promoRedemption.create({
        data: {
          promoCodeId: promo.id,
          userId: user.id,
          verifiedPhoneNumber: user.phone,
        },
      });

      // Update promo redemption count
      await tx.promoCode.update({
        where: { id: promo.id },
        data: { currentRedemptions: { increment: 1 } },
      });

      // Grant interview credits
      const entitlementsToCreate = Array.from({ length: promo.creditsGranted }).map(() => ({
        userId: user.id,
        source: "PROMO",
        status: "AVAILABLE",
        phoneIdentity: user.phone,
      }));

      await tx.interviewEntitlement.createMany({
        data: entitlementsToCreate,
      });

      // Record immutable ledger event
      const idempotencyKey = `promo_${promo.id}_${user.id}_${Date.now()}`;
      await tx.interviewEntitlementEvent.create({
        data: {
          userId: user.id,
          eventType: "PROMO_GRANTED",
          source: "PROMO",
          quantity: promo.creditsGranted,
          idempotencyKey,
          details: JSON.stringify({ code: cleanCode, campaign: promo.campaign }),
        },
      });

      return {
        success: true,
        creditsGranted: promo.creditsGranted,
        campaign: promo.campaign,
        message: `Successfully redeemed! ${promo.creditsGranted} interview credit(s) added to your account.`,
      };
    });
  }
}
