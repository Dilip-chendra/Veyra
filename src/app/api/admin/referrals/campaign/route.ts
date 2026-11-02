import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { ReferralRewardService } from "@/lib/services/referralRewardService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const metrics = await ReferralRewardService.getCampaignMetrics();
    return NextResponse.json(metrics);
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to load campaign settings" }, { status });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const body = await req.json();

    const updated = await db.referralCampaignConfig.upsert({
      where: { id: "DEFAULT" },
      create: {
        id: "DEFAULT",
        enabled: typeof body.enabled === "boolean" ? body.enabled : true,
        welcomeRewardCredits: Number(body.welcomeRewardCredits) || 1,
        referrerRewardCredits: Number(body.referrerRewardCredits) || 1,
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        maxRewardedReferrals: body.maxRewardedReferrals ? Number(body.maxRewardedReferrals) : null,
        attributionWindowDays: Number(body.attributionWindowDays) || 90,
        allowExistingAccountClaim: Boolean(body.allowExistingAccountClaim),
        requireEmailVerification: Boolean(body.requireEmailVerification),
        suspiciousRiskThreshold: Number(body.suspiciousRiskThreshold) || 70,
      },
      update: {
        enabled: typeof body.enabled === "boolean" ? body.enabled : true,
        welcomeRewardCredits: Number(body.welcomeRewardCredits) || 1,
        referrerRewardCredits: Number(body.referrerRewardCredits) || 1,
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        maxRewardedReferrals: body.maxRewardedReferrals ? Number(body.maxRewardedReferrals) : null,
        attributionWindowDays: Number(body.attributionWindowDays) || 90,
        allowExistingAccountClaim: Boolean(body.allowExistingAccountClaim),
        requireEmailVerification: Boolean(body.requireEmailVerification),
        suspiciousRiskThreshold: Number(body.suspiciousRiskThreshold) || 70,
      },
    });

    // Record audit log
    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: "UPDATE_REFERRAL_CAMPAIGN_CONFIG",
        targetType: "REFERRAL_CAMPAIGN",
        targetId: "DEFAULT",
        metadata: JSON.stringify(body),
      },
    });

    return NextResponse.json({ success: true, config: updated });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to update campaign settings" }, { status });
  }
}
