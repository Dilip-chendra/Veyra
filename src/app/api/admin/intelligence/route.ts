import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { AnalyticsService, type AnalyticsTimeframe } from "@/lib/services/analyticsService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const { searchParams } = new URL(req.url);
    const rawTf = searchParams.get("timeframe") || "30d";
    const timeframe: AnalyticsTimeframe =
      rawTf === "7d" || rawTf === "30d" || rawTf === "90d" || rawTf === "all" ? rawTf : "30d";

    const intelligence = await AnalyticsService.getFounderIntelligence(timeframe);
    return NextResponse.json({ success: true, intelligence });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to compute Founder Intelligence" },
      { status: err?.statusCode || 500 }
    );
  }
}
