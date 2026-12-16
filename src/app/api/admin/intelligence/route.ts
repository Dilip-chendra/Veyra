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
    if (searchParams.get("export") === "csv") {
      const ov = intelligence.overview || ({} as any);
      const um = intelligence.userMetrics || ({} as any);
      const im = intelligence.interviewMetrics || ({} as any);
      const fm = intelligence.financialMetrics || ({} as any);
      const csvLines = [
        ["metric_key", "value", "timeframe"],
        ["genuine_registered_users", String(ov.genuineRegisteredUsers ?? um.genuineRegisteredUsers ?? 0), timeframe],
        ["active_users_30d", String(um.activeUsers30d ?? ov.genuineActiveUsers ?? 0), timeframe],
        ["completed_interviews", String(ov.completedGenuineInterviews ?? im.completedInterviews ?? 0), timeframe],
        ["confirmed_revenue_inr", String(ov.confirmedRevenueInr ?? fm.confirmedRevenueInr ?? 0), timeframe],
      ]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
      return new NextResponse(csvLines, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="veyrai_founder_intelligence_${timeframe}.csv"`,
        },
      });
    }
    return NextResponse.json({ success: true, intelligence });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to compute Founder Intelligence" },
      { status: err?.statusCode || 500 }
    );
  }
}
