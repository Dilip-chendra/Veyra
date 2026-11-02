import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { ReferralRewardService } from "@/lib/services/referralRewardService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    const isFounderOrAdmin =
      session?.role === "ADMIN" ||
      (typeof session?.email === "string" && session.email.toLowerCase() === "dilip.madagari@gmail.com");

    if (!isFounderOrAdmin) {
      return NextResponse.json({ error: "Unauthorized: Admin privileges required" }, { status: 403 });
    }

    const result = await ReferralRewardService.reconcileReferralRewards();

    return NextResponse.json({
      success: true,
      message: `Referral reconciliation complete. ${result.reconciledCount} missing rewards repaired.`,
      ...result,
    });
  } catch (error: any) {
    console.error("[Referrals Reconcile API Error]:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to reconcile referral rewards" },
      { status: 500 }
    );
  }
}
