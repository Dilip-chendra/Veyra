import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { ReferralRewardService } from "@/lib/services/referralRewardService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const result = await ReferralRewardService.reconcileReferralRewards();

    return NextResponse.json({
      success: true,
      message: `Referral reconciliation complete. ${result.reconciledCount} missing rewards repaired.`,
      ...result,
    });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json(
      { error: error?.message || "Failed to reconcile referral rewards" },
      { status }
    );
  }
}
