import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { PartnerReferralService } from "@/lib/services/partnerReferralService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);

    const metrics = await PartnerReferralService.getOverviewMetrics();

    return NextResponse.json({
      success: true,
      founder: {
        email: founder.email,
        name: founder.name,
      },
      metrics,
    });
  } catch (err: any) {
    const statusCode = err.statusCode || (err.name === "FounderAuthorizationError" ? 403 : 500);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch referral overview metrics." },
      { status: statusCode }
    );
  }
}
