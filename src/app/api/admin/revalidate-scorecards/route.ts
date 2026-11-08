import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { HistoricalAuditService } from "@/lib/services/historicalAuditService";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || (session.role !== "ADMIN" && session.role !== "COFOUNDER")) {
    return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const searchParams = req.nextUrl.searchParams;
  const maxRecords = parseInt(searchParams.get("max") || "50", 10);

  const result = await HistoricalAuditService.auditHistoricalReports({
    dryRun: true,
    maxRecords,
  });

  return NextResponse.json({
    message: "Historical scorecard audit preview (dry-run)",
    ...result,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || (session.role !== "ADMIN" && session.role !== "COFOUNDER")) {
    return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const dryRun = body.dryRun === true;
  const maxRecords = typeof body.maxRecords === "number" ? body.maxRecords : 50;

  const result = await HistoricalAuditService.auditHistoricalReports({
    dryRun,
    maxRecords,
  });

  return NextResponse.json({
    message: dryRun
      ? "Historical scorecard audit preview (dry-run)"
      : "Historical scorecard revalidation completed",
    ...result,
  });
}
