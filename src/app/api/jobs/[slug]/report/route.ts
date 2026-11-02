import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await getSessionFromRequest(req);
    const body = await req.json().catch(() => ({}));

    if (!body.reason) {
      return NextResponse.json({ error: "Report reason is required" }, { status: 400 });
    }

    const report = await JobService.reportJob(slug, {
      reason: body.reason,
      details: body.details,
      reporterEmail: body.reporterEmail || session?.email,
      userId: session?.userId,
    });

    return NextResponse.json({ success: true, reportId: report.id });
  } catch (error: any) {
    console.error("[API Report Job Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to submit report" }, { status: 500 });
  }
}
