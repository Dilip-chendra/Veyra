import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { invalidateJobCaches } from "@/lib/services/jobCacheService";
import { GoogleIndexingService } from "@/lib/services/googleIndexingService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await props.params;
    const body = await req.json();
    const action = body.action || "RESOLVE"; // RESOLVE | DISMISS | EXPIRE_JOB

    const report = await db.jobReport.findUnique({
      where: { id },
      include: {
        job: {
          include: {
            company: { select: { slug: true } },
            category: { select: { slug: true } },
          },
        },
      },
    });

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (action === "EXPIRE_JOB" && report.jobId) {
      await db.job.updateMany({
        where: { id: report.jobId, deletedAt: null },
        data: { status: "CLOSED" },
      });
      await db.jobReport.update({
        where: { id },
        data: { status: "RESOLVED" },
      });
      if (report.job) {
        await invalidateJobCaches({
          id: report.job.id,
          slug: report.job.slug,
          companySlug: report.job.company?.slug,
          categorySlug: report.job.category?.slug,
          reason: "EXPIRE_JOB_FROM_REPORT",
        });
        GoogleIndexingService.notifyJobDeleted(report.job.slug).catch(() => {});
      }
      return NextResponse.json({ success: true, message: "Job marked as closed and report resolved" });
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
