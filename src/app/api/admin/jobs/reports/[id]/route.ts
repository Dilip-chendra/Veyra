import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await props.params;
    const body = await req.json();
    const action = body.action || "RESOLVE"; // RESOLVE | DISMISS | EXPIRE_JOB

    const report = await db.jobReport.findUnique({
      where: { id },
      include: { job: true },
    });

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (action === "EXPIRE_JOB" && report.jobId) {
      await db.job.update({
        where: { id: report.jobId },
        data: { status: "EXPIRED" },
      });
      await db.jobReport.update({
        where: { id },
        data: { status: "RESOLVED" },
      });
      return NextResponse.json({ success: true, message: "Job marked as expired and report resolved" });
    }

    const updated = await db.jobReport.update({
      where: { id },
      data: {
        status: action === "DISMISS" ? "DISMISSED" : "RESOLVED",
      },
    });

    return NextResponse.json({ success: true, report: updated });
  } catch (error: any) {
    const statusCode = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to update report" }, { status: statusCode });
  }
}
