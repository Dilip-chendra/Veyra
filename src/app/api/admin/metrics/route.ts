import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { AdminService } from "@/lib/services/adminService";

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
      metadata: { attemptedRoute: "/api/admin/metrics" },
      actionTaken: "BLOCKED",
    });
    return NextResponse.json({ error: "Forbidden: Administrator privileges required." }, { status: 403 });
  }

  try {
    const data = await AdminService.getSystemMetrics();
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch admin metrics" }, { status: 500 });
  }
}
