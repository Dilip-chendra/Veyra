import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { ReviewerAccessService } from "@/lib/services/reviewerAccessService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isFounderOrAdmin =
    session.role === "ADMIN" ||
    (session.email && session.email.toLowerCase() === "dilip.madagari@gmail.com");

  if (!isFounderOrAdmin) {
    const { RiskService } = await import("@/lib/services/riskService");
    await RiskService.logAbuseEvent({
      userId: session.userId,
      eventType: "UNAUTHORIZED_ADMIN_ACCESS_ATTEMPT",
      severity: "HIGH",
      metadata: { attemptedRoute: "/api/admin/reviewer-access" },
      actionTaken: "BLOCKED",
    });
    return NextResponse.json({ error: "Forbidden: Administrator privileges required." }, { status: 403 });
  }

  try {
    const record = await ReviewerAccessService.getReviewerAccessRecord();
    return NextResponse.json({
      success: true,
      reviewerGrant: record,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch reviewer grant record" }, { status: 500 });
  }
}
