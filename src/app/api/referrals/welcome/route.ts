import { NextRequest, NextResponse } from "next/server";
import { ReferralRewardService } from "@/lib/services/referralRewardService";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  PartnerReferralService,
  REFERRAL_ATTRIBUTION_COOKIE,
  DEFAULT_ATTRIBUTION_WINDOW_DAYS,
} from "@/lib/services/partnerReferralService";
import { EnvConfig } from "@/lib/config/env";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code") || searchParams.get("ref");

    if (!code) {
      return NextResponse.json({ error: "Referral code is required." }, { status: 400 });
    }

    const [codeInfo, metrics, session] = await Promise.all([
      ReferralRewardService.resolveReferralCode(code),
      ReferralRewardService.getCampaignMetrics(),
      getSessionFromRequest(req),
    ]);

    // Record visit click with 15-min deduplication
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const userAgent = req.headers.get("user-agent") || "";
    const visitorId = searchParams.get("vid") || undefined;

    let token = null;
    if (codeInfo.isPartner && codeInfo.partnerId) {
      const clickRes = await PartnerReferralService.recordClick({
        code,
        anonymousVisitorId: visitorId,
        landingPage: `/referral/${code}`,
        ipAddress,
        userAgent,
      }).catch(() => null);
      if (clickRes?.token) token = clickRes.token;
    }

    // Real social proof counts
    const [totalUsers, totalInterviewsCompleted] = await Promise.all([
      db.user.count(),
      db.interview.count({ where: { status: "COMPLETED" } }),
    ]);

    let existingUserData = null;
    if (session?.userId) {
      const user = await db.user.findUnique({
        where: { id: session.userId },
        select: {
          id: true,
          name: true,
          email: true,
          referralCode: true,
          entitlements: {
            where: { status: "AVAILABLE" },
            select: { id: true, source: true },
          },
          referralReceived: {
            select: { id: true, rewardGranted: true },
          },
        },
      });

      if (user) {
        existingUserData = {
          userId: user.id,
          name: user.name,
          email: user.email,
          availableCredits: user.entitlements.length,
          alreadyHasReferral: Boolean(user.referralReceived),
          userReferralCode: user.referralCode || user.id,
        };
      }
    }

    const response = NextResponse.json({
      codeInfo,
      campaign: {
        isActive: metrics.config.isActive,
        welcomeCredits: metrics.config.welcomeRewardCredits || 1,
        referrerCredits: metrics.config.referrerRewardCredits || 1,
        startDate: metrics.config.startDate,
        endDate: metrics.config.endDate,
        remainingRewards: metrics.remainingRewards,
        allowExistingAccountClaim: metrics.config.allowExistingAccountClaim,
      },
      socialProof: {
        registeredMembers: totalUsers,
        interviewsCompleted: totalInterviewsCompleted,
      },
      existingUser: existingUserData,
    });

    // Set secure first-party attribution cookie
    const cookieValue = token || codeInfo.code;
    response.cookies.set({
      name: REFERRAL_ATTRIBUTION_COOKIE,
      value: cookieValue,
      maxAge: (metrics.config.attributionWindowDays || DEFAULT_ATTRIBUTION_WINDOW_DAYS) * 24 * 60 * 60,
      path: "/",
      httpOnly: false, // Accessible to client-side signup flow
      sameSite: "lax",
      secure: EnvConfig.isProduction(),
    });

    return response;
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to resolve referral offer" }, { status: 500 });
  }
}

/**
   * Existing account referral offer claim (if allowed by campaign policy)
   */
export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session?.userId) {
      return NextResponse.json({ error: "Authentication required to claim offer" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const code = body.code || body.ref;

    if (!code) {
      return NextResponse.json({ error: "Referral code required" }, { status: 400 });
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const userAgent = req.headers.get("user-agent") || "";

    const rewardRes = await ReferralRewardService.processReferralWelcomeReward({
      referredUserId: session.userId,
      referralCode: code,
      ipAddress,
      userAgent,
    });

    if (!rewardRes.success) {
      return NextResponse.json({ error: rewardRes.reason }, { status: 400 });
    }

    return NextResponse.json(rewardRes);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to claim referral reward" }, { status: 500 });
  }
}
