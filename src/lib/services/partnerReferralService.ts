import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "../db.ts";
import { EnvConfig } from "../config/env.ts";
import { normalizeEmail } from "../auth.ts";

export const REFERRAL_ATTRIBUTION_COOKIE = "veyra_ref_attr";
export const DEFAULT_ATTRIBUTION_WINDOW_DAYS = 90;

export interface AttributionTokenPayload {
  partnerId: string;
  referralCode: string;
  visitorId: string;
  timestamp: number;
}

export class PartnerReferralService {
  /**
   * Generates a tamper-proof signed attribution token for client cookies
   */
  public static signAttributionToken(payload: AttributionTokenPayload): string {
    const secret = EnvConfig.getAuthSecret();
    const dataStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = crypto
      .createHmac("sha256", secret)
      .update(dataStr)
      .digest("base64url");
    return `${dataStr}.${signature}`;
  }

  /**
   * Verifies and decodes a signed attribution token
   */
  public static verifyAttributionToken(token: string): AttributionTokenPayload | null {
    try {
      if (!token || typeof token !== "string" || !token.includes(".")) {
        return null;
      }
      const [dataStr, signature] = token.split(".");
      if (!dataStr || !signature) return null;

      const secret = EnvConfig.getAuthSecret();
      const expectedSig = crypto
        .createHmac("sha256", secret)
        .update(dataStr)
        .digest("base64url");

      if (
        signature.length !== expectedSig.length ||
        !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))
      ) {
        return null;
      }

      const payload = JSON.parse(
        Buffer.from(dataStr, "base64url").toString("utf-8")
      ) as AttributionTokenPayload;

      if (!payload.partnerId || !payload.referralCode || !payload.timestamp) {
        return null;
      }

      return payload;
    } catch {
      return null;
    }
  }

  /**
   * Generates a one-way privacy-safe hash of an IP address
   */
  public static hashIpAddress(ipAddress?: string): string | null {
    if (!ipAddress) return null;
    return crypto.createHash("sha256").update(ipAddress.trim()).digest("hex").slice(0, 32);
  }

  /**
   * Resolves a referral code or promo code to an active Partner record
   */
  public static async resolvePartner(code: string) {
    if (!code || typeof code !== "string") return null;
    const cleanCode = code.trim().toUpperCase();

    // Query by referralCode or promoCode
    const partner = await db.partner.findFirst({
      where: {
        OR: [
          { referralCode: cleanCode },
          { promoCode: cleanCode },
        ],
      },
    });

    if (!partner) return null;

    // Check active status
    if (partner.status !== "ACTIVE") {
      return null;
    }

    // Check agreement time boundaries
    const now = new Date();
    if (partner.agreementStartDate && partner.agreementStartDate > now) {
      return null;
    }
    if (partner.agreementEndDate && partner.agreementEndDate < now) {
      return null;
    }

    return partner;
  }

  /**
   * Records a referral link visit / click with 15-minute deduplication
   */
  public static async recordClick(params: {
    code: string;
    anonymousVisitorId?: string;
    landingPage?: string;
    referrerUrl?: string;
    ipAddress?: string;
    userAgent?: string;
    campaign?: string;
  }): Promise<{
    success: boolean;
    token?: string;
    partner?: { id: string; name: string; referralCode: string };
    message?: string;
  }> {
    const { code, landingPage = "/", referrerUrl, ipAddress, userAgent, campaign } = params;
    const partner = await this.resolvePartner(code);

    if (!partner) {
      return { success: false, message: "Invalid or inactive referral code." };
    }

    const visitorId = params.anonymousVisitorId || crypto.randomUUID();
    const ipHash = this.hashIpAddress(ipAddress);
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);

    // Deduplicate rapid repeat clicks from the same visitor or IP
    const recentClick = await db.referralClick.findFirst({
      where: {
        partnerId: partner.id,
        clickedAt: { gte: fifteenMinutesAgo },
        OR: [
          { anonymousVisitorId: visitorId },
          ...(ipHash ? [{ ipHash }] : []),
        ],
      },
    });

    if (!recentClick) {
      await db.referralClick.create({
        data: {
          partnerId: partner.id,
          referralCode: partner.referralCode,
          anonymousVisitorId: visitorId,
          landingPage: landingPage.slice(0, 255),
          referrerUrl: referrerUrl ? referrerUrl.slice(0, 500) : null,
          campaign: campaign ? campaign.slice(0, 100) : null,
          ipHash,
          userAgent: userAgent ? userAgent.slice(0, 255) : null,
        },
      });
    }

    const token = this.signAttributionToken({
      partnerId: partner.id,
      referralCode: partner.referralCode,
      visitorId,
      timestamp: Date.now(),
    });

    return {
      success: true,
      token,
      partner: {
        id: partner.id,
        name: partner.name,
        referralCode: partner.referralCode,
      },
    };
  }

  /**
   * Attaches a lifetime attribution to a new user account upon registration.
   *
   * Attribution Rules:
   * 1. If user is already attributed in PostgreSQL, it is PERMANENT. Never overwrite.
   * 2. Self-referrals (user email == partner email) are strictly rejected.
   * 3. Attributed partner must be active.
   * 4. Pre-registration attribution window (default 90 days) is checked against the click timestamp.
   * 5. Creates a ReferralAttribution record and logs a SIGNUP ReferralEvent.
   */
  public static async attributeUserSignup(params: {
    userId: string;
    userEmail: string;
    tokenOrCode?: string;
    ipAddress?: string;
  }): Promise<{ success: boolean; partnerId?: string; reason?: string }> {
    const { userId, userEmail, tokenOrCode, ipAddress } = params;

    // Check if user already has an attribution in PostgreSQL (lifetime account lock)
    const existing = await db.referralAttribution.findUnique({
      where: { referredUserId: userId },
    });

    if (existing) {
      return {
        success: false,
        reason: "User already has permanent attribution locked.",
        partnerId: existing.partnerId || undefined,
      };
    }

    if (!tokenOrCode || typeof tokenOrCode !== "string") {
      return { success: false, reason: "No referral attribution provided." };
    }

    let partnerId: string | null = null;
    let visitorId: string | null = null;
    let clickTimestamp: number | null = null;
    let source: "LINK" | "PROMO_CODE" = "LINK";

    // Attempt token verification first
    const verified = this.verifyAttributionToken(tokenOrCode);
    if (verified) {
      partnerId = verified.partnerId;
      visitorId = verified.visitorId;
      clickTimestamp = verified.timestamp;
    } else {
      // Fallback to direct referral code / promo code lookup
      const partner = await this.resolvePartner(tokenOrCode);
      if (partner) {
        partnerId = partner.id;
        source = partner.promoCode?.toUpperCase() === tokenOrCode.trim().toUpperCase() ? "PROMO_CODE" : "LINK";
      }
    }

    if (!partnerId) {
      return { success: false, reason: "Could not resolve active partner from attribution." };
    }

    const partner = await db.partner.findUnique({
      where: { id: partnerId },
    });

    if (!partner || partner.status !== "ACTIVE") {
      return { success: false, reason: "Partner is inactive or does not exist." };
    }

    // Prevent self-referral
    if (normalizeEmail(partner.email) === normalizeEmail(userEmail)) {
      return { success: false, reason: "Self-referrals are not permitted." };
    }

    // Check pre-registration attribution window (default 90 days)
    if (clickTimestamp) {
      const windowDays = partner.attributionWindowDays || DEFAULT_ATTRIBUTION_WINDOW_DAYS;
      const windowMs = windowDays * 24 * 60 * 60 * 1000;
      if (Date.now() - clickTimestamp > windowMs) {
        return { success: false, reason: "Referral attribution token has expired." };
      }
    }

    // Permanently link in PostgreSQL
    await db.referralAttribution.create({
      data: {
        referredUserId: userId,
        partnerId: partner.id,
        anonymousVisitorId: visitorId,
        attributionSource: source,
        attributionStatus: "ACTIVE",
        status: "PENDING",
        ipAddress: ipAddress || "",
        attributedAt: new Date(),
      },
    });

    // Record server-side product signup event
    await db.referralEvent.create({
      data: {
        partnerId: partner.id,
        userId,
        eventType: "SIGNUP",
        eventReference: userId,
        metadata: JSON.stringify({
          source,
          visitorId,
          attributedAt: new Date().toISOString(),
        }),
      },
    });

    return {
      success: true,
      partnerId: partner.id,
    };
  }

  /**
   * Tracks product activity from referred users (interviews, practice, etc.)
   */
  public static async trackProductActivity(params: {
    userId: string;
    eventType: "FIRST_INTERVIEW_COMPLETED" | "INTERVIEW_COMPLETED" | "CODING_PRACTICE" | "SYSTEM_DESIGN_PRACTICE";
    eventReference?: string;
    metadata?: Record<string, any>;
  }): Promise<boolean> {
    const { userId, eventType, eventReference, metadata = {} } = params;

    const attribution = await db.referralAttribution.findUnique({
      where: { referredUserId: userId },
    });

    if (!attribution || !attribution.partnerId) {
      return false;
    }

    // Deduplication check for one-time milestone events
    if (eventType === "FIRST_INTERVIEW_COMPLETED") {
      const existingFirst = await db.referralEvent.findFirst({
        where: {
          userId,
          eventType: "FIRST_INTERVIEW_COMPLETED",
        },
      });
      if (existingFirst) {
        return false;
      }
    }

    await db.referralEvent.create({
      data: {
        partnerId: attribution.partnerId,
        userId,
        eventType,
        eventReference: eventReference || null,
        metadata: JSON.stringify(metadata),
      },
    });

    return true;
  }

  /**
   * Processes a successful paid conversion (Razorpay payment / subscription)
   * Calculates commission according to partner agreement policy (LIFETIME, FIRST_PURCHASE, or FIXED_DURATION)
   */
  public static async processPaymentConversion(params: {
    paymentId: string;
    orderId?: string;
    userId: string;
    grossAmount: number | Prisma.Decimal;
    currency?: string;
    productType?: string;
    metadata?: Record<string, any>;
  }): Promise<{ success: boolean; conversionId?: string; commissionAmount?: string; reason?: string }> {
    const { paymentId, orderId, userId, grossAmount, currency = "INR", metadata = {} } = params;

    // 1. Idempotency check: don't process the same payment twice
    const existingConversion = await db.partnerConversion.findUnique({
      where: { paymentId },
    });
    if (existingConversion) {
      return {
        success: true,
        conversionId: existingConversion.id,
        commissionAmount: existingConversion.commissionAmount.toFixed(2),
        reason: "Payment already attributed and processed.",
      };
    }

    // 2. Check if user is attributed to a partner
    const attribution = await db.referralAttribution.findUnique({
      where: { referredUserId: userId },
    });

    if (!attribution || !attribution.partnerId) {
      return { success: false, reason: "User has no partner referral attribution." };
    }

    // 3. Load partner agreement
    const partner = await db.partner.findUnique({
      where: { id: attribution.partnerId },
    });

    if (!partner || partner.status !== "ACTIVE") {
      return { success: false, reason: "Attributed partner is inactive or not found." };
    }

    const now = new Date();
    if (partner.agreementStartDate && partner.agreementStartDate > now) {
      return { success: false, reason: "Partner agreement start date is in the future." };
    }
    if (partner.agreementEndDate && partner.agreementEndDate < now) {
      return { success: false, reason: "Partner agreement has expired." };
    }

    const grossDecimal = new Prisma.Decimal(grossAmount.toString());
    const rateDecimal = new Prisma.Decimal(partner.commissionRate.toString());
    let eligibleRevenue = grossDecimal;
    let commissionDecimal = new Prisma.Decimal(0);
    const duration = partner.commissionDuration || "LIFETIME";

    // 4. Commission eligibility checks based on duration policy
    let isEligible = true;

    if (duration === "FIRST_PURCHASE") {
      const previousConversions = await db.partnerConversion.count({
        where: {
          userId,
          partnerId: partner.id,
          status: { in: ["APPROVED", "PAID", "PENDING"] },
        },
      });
      if (previousConversions > 0) {
        isEligible = false;
      }
    } else if (duration === "FIXED_DURATION") {
      // Check fixed duration (default 365 days from attribution date if not specified)
      let durationDays = 365;
      try {
        const meta = JSON.parse(partner.metadata || "{}");
        if (meta.fixedDurationDays && Number(meta.fixedDurationDays) > 0) {
          durationDays = Number(meta.fixedDurationDays);
        }
      } catch {}

      const cutoffDate = new Date(attribution.attributedAt.getTime() + durationDays * 24 * 60 * 60 * 1000);
      if (now > cutoffDate) {
        isEligible = false;
      }
    }

    // 5. Calculate commission amount
    if (isEligible) {
      if (partner.commissionType === "FIXED") {
        commissionDecimal = rateDecimal;
      } else {
        // PERCENTAGE
        commissionDecimal = grossDecimal.mul(rateDecimal).div(100);
      }
    } else {
      eligibleRevenue = new Prisma.Decimal(0);
      commissionDecimal = new Prisma.Decimal(0);
    }

    // Round to 2 decimal places
    commissionDecimal = new Prisma.Decimal(commissionDecimal.toFixed(2));

    const conversion = await db.partnerConversion.create({
      data: {
        partnerId: partner.id,
        userId,
        paymentId,
        orderId: orderId || null,
        grossAmount: grossDecimal,
        eligibleRevenue,
        currency,
        commissionRate: rateDecimal,
        commissionAmount: commissionDecimal,
        commissionDuration: duration,
        status: isEligible && commissionDecimal.gt(0) ? "PENDING" : "APPROVED",
        convertedAt: now,
      },
    });

    // Record server-side event
    await db.referralEvent.create({
      data: {
        partnerId: partner.id,
        userId,
        eventType: "PAID_CONVERSION",
        eventReference: paymentId,
        metadata: JSON.stringify({
          grossAmount: grossDecimal.toString(),
          commissionAmount: commissionDecimal.toString(),
          currency,
          duration,
          isEligible,
          ...metadata,
        }),
      },
    });

    return {
      success: true,
      conversionId: conversion.id,
      commissionAmount: commissionDecimal.toFixed(2),
    };
  }

  /**
   * Handles refund or chargeback on an attributed payment
   */
  public static async processRefundOrChargeback(params: {
    paymentId: string;
    reason?: string;
    isChargeback?: boolean;
  }): Promise<{ success: boolean; message?: string }> {
    const { paymentId, reason = "Refund issued", isChargeback = false } = params;

    const conversion = await db.partnerConversion.findUnique({
      where: { paymentId },
    });

    if (!conversion) {
      return { success: false, message: "No conversion record found for payment." };
    }

    if (conversion.status === "REVERSED") {
      return { success: true, message: "Conversion already reversed." };
    }

    await db.partnerConversion.update({
      where: { id: conversion.id },
      data: {
        status: "REVERSED",
        reversalReason: reason,
      },
    });

    await db.referralEvent.create({
      data: {
        partnerId: conversion.partnerId,
        userId: conversion.userId,
        eventType: isChargeback ? "CHARGEBACK" : "REFUND",
        eventReference: paymentId,
        metadata: JSON.stringify({
          originalCommissionAmount: conversion.commissionAmount.toString(),
          reason,
        }),
      },
    });

    return { success: true };
  }

  /**
   * Records a partner payout in PostgreSQL
   */
  public static async recordPayout(params: {
    partnerId: string;
    amount: number | Prisma.Decimal;
    currency?: string;
    payoutReference?: string;
    periodStart: Date;
    periodEnd: Date;
    notes?: string;
  }) {
    const { partnerId, amount, currency = "INR", payoutReference, periodStart, periodEnd, notes } = params;
    const amountDecimal = new Prisma.Decimal(amount.toString());

    return db.partnerPayout.create({
      data: {
        partnerId,
        amount: amountDecimal,
        currency,
        payoutStatus: "COMPLETED",
        payoutReference: payoutReference || null,
        periodStart,
        periodEnd,
        paidAt: new Date(),
        notes: notes || null,
      },
    });
  }

  /**
   * Computes comprehensive founder dashboard overview metrics querying real PostgreSQL records
   */
  public static async getOverviewMetrics() {
    const totalPartners = await db.partner.count();
    const activePartners = await db.partner.count({ where: { status: "ACTIVE" } });
    const totalClicks = await db.referralClick.count();

    const totalAttributions = await db.referralAttribution.count({
      where: { partnerId: { not: null } },
    });

    const totalConversions = await db.partnerConversion.count();
    const approvedConversions = await db.partnerConversion.count({
      where: { status: { in: ["APPROVED", "PAID", "PENDING"] } },
    });

    // Aggregate monetary values using Decimal
    const revenueAggr = await db.partnerConversion.aggregate({
      _sum: {
        grossAmount: true,
        eligibleRevenue: true,
        commissionAmount: true,
      },
      where: {
        status: { in: ["APPROVED", "PAID", "PENDING"] },
      },
    });

    const pendingCommissionAggr = await db.partnerConversion.aggregate({
      _sum: { commissionAmount: true },
      where: { status: "PENDING" },
    });

    const approvedCommissionAggr = await db.partnerConversion.aggregate({
      _sum: { commissionAmount: true },
      where: { status: "APPROVED" },
    });

    const paidPayoutsAggr = await db.partnerPayout.aggregate({
      _sum: { amount: true },
      where: { payoutStatus: "COMPLETED" },
    });

    const totalInterviewsReferred = await db.referralEvent.count({
      where: {
        eventType: { in: ["FIRST_INTERVIEW_COMPLETED", "INTERVIEW_COMPLETED"] },
      },
    });

    const totalRevenue = revenueAggr._sum.grossAmount?.toNumber() || 0;
    const totalCommissions = revenueAggr._sum.commissionAmount?.toNumber() || 0;
    const pendingCommissions = pendingCommissionAggr._sum.commissionAmount?.toNumber() || 0;
    const approvedCommissions = approvedCommissionAggr._sum.commissionAmount?.toNumber() || 0;
    const totalPaidPayouts = paidPayoutsAggr._sum.amount?.toNumber() || 0;

    const clickToSignupRate = totalClicks > 0 ? ((totalAttributions / totalClicks) * 100).toFixed(2) + "%" : "0%";
    const signupToPaidRate = totalAttributions > 0 ? ((approvedConversions / totalAttributions) * 100).toFixed(2) + "%" : "0%";

    return {
      partners: {
        total: totalPartners,
        active: activePartners,
        inactive: totalPartners - activePartners,
      },
      traffic: {
        clicks: totalClicks,
        attributions: totalAttributions,
        clickToSignupRate,
        signupToPaidRate,
      },
      financials: {
        totalRevenue,
        totalCommissions,
        pendingCommissions,
        approvedCommissions,
        totalPaidPayouts,
        currency: "INR",
      },
      activity: {
        totalInterviewsReferred,
        totalConversions,
      },
    };
  }

  /**
   * Retrieves partner performance summary for a specific partner ID
   */
  public static async getPartnerPerformanceSummary(partnerId: string) {
    const partner = await db.partner.findUnique({
      where: { id: partnerId },
    });

    if (!partner) return null;

    const clicksCount = await db.referralClick.count({ where: { partnerId } });
    const signupsCount = await db.referralAttribution.count({ where: { partnerId } });
    const conversionsCount = await db.partnerConversion.count({
      where: { partnerId, status: { in: ["APPROVED", "PAID", "PENDING"] } },
    });
    const completedInterviewsCount = await db.referralEvent.count({
      where: { partnerId, eventType: { in: ["FIRST_INTERVIEW_COMPLETED", "INTERVIEW_COMPLETED"] } },
    });

    const revenueAggr = await db.partnerConversion.aggregate({
      _sum: {
        grossAmount: true,
        commissionAmount: true,
      },
      where: { partnerId, status: { in: ["APPROVED", "PAID", "PENDING"] } },
    });

    const payoutsAggr = await db.partnerPayout.aggregate({
      _sum: { amount: true },
      where: { partnerId, payoutStatus: "COMPLETED" },
    });

    const totalGross = revenueAggr._sum.grossAmount?.toNumber() || 0;
    const totalCommission = revenueAggr._sum.commissionAmount?.toNumber() || 0;
    const totalPaid = payoutsAggr._sum.amount?.toNumber() || 0;
    const pendingBalance = Math.max(0, totalCommission - totalPaid);

    return {
      partner,
      metrics: {
        clicks: clicksCount,
        signups: signupsCount,
        completedInterviews: completedInterviewsCount,
        conversions: conversionsCount,
        totalGrossRevenue: totalGross,
        totalEarnedCommission: totalCommission,
        totalPaidPayouts: totalPaid,
        pendingBalance,
        conversionRate: clicksCount > 0 ? ((signupsCount / clicksCount) * 100).toFixed(2) + "%" : "0%",
      },
    };
  }
}
