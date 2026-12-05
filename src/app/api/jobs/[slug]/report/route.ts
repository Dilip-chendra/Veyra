import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";
import { NO_STORE_CACHE_HEADERS } from "@/lib/services/jobCacheService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await getSessionFromRequest(req);
    const body = await req.json().catch(() => ({}));

    if (!body.reason) {
      return NextResponse.json({ error: "Report reason is required" }, { status: 400, headers: NO_STORE_CACHE_HEADERS });
    }

    const report = await JobService.reportJob(slug, {
      reason: body.reason,
      details: body.details,
      reporterEmail: body.reporterEmail || session?.email,
      userId: session?.userId,
    });

    return NextResponse.json({ success: true, reportId: report.id }, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    console.error("[API Report Job Error]:", error);
    const status = error?.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to submit report" },
      { status, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
