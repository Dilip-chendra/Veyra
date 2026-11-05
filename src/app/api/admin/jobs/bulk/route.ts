import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { GoogleIndexingService } from "@/lib/services/googleIndexingService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();

    const { action, jobIds } = body as {
      action: "PUBLISH" | "UNPUBLISH" | "ARCHIVE" | "TRASH" | "RESTORE" | "DELETE";
      jobIds: string[];
    };

    if (!Array.isArray(jobIds) || jobIds.length === 0) {
      return NextResponse.json({ error: "No jobs selected." }, { status: 400 });
    }

    const jobs = await db.job.findMany({
      where: { id: { in: jobIds } },
      select: { id: true, slug: true, title: true, status: true },
    });

    if (jobs.length === 0) {
      return NextResponse.json({ error: "No matching jobs found." }, { status: 404 });
    }

    if (action === "PUBLISH") {
      await db.job.updateMany({
        where: { id: { in: jobIds } },
        data: { status: "PUBLISHED", lastVerifiedAt: new Date() },
      });

      // Submit URL_UPDATED to Google Indexing API for each published job
      Promise.allSettled(
        jobs.map((j) => GoogleIndexingService.notifyJobUpdated(j.slug))
      ).catch(() => {});
    } else if (action === "UNPUBLISH") {
      await db.job.updateMany({
        where: { id: { in: jobIds } },
        data: { status: "DRAFT" },
      });

      // Submit URL_DELETED to Google Indexing API
      Promise.allSettled(
        jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))
      ).catch(() => {});
    } else if (action === "ARCHIVE") {
      await db.job.updateMany({
        where: { id: { in: jobIds } },
        data: { status: "ARCHIVED" },
      });

      Promise.allSettled(
        jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))
      ).catch(() => {});
    } else if (action === "TRASH") {
      await db.job.updateMany({
        where: { id: { in: jobIds } },
        data: { status: "TRASH" },
      });

      Promise.allSettled(
        jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))
      ).catch(() => {});
    } else if (action === "RESTORE") {
      await db.job.updateMany({
        where: { id: { in: jobIds } },
        data: { status: "DRAFT" },
      });
    } else if (action === "DELETE") {
      // Permanent removal: Record tombstone in DeletedJobSlug and delete records
      for (const j of jobs) {
        await db.deletedJobSlug
          .upsert({
            where: { slug: j.slug },
            create: { slug: j.slug, jobTitle: j.title, reason: "PERMANENTLY_REMOVED" },
            update: { deletedAt: new Date() },
          })
          .catch(() => {});
      }

      // Delete associated entities
      await db.jobView.deleteMany({ where: { jobId: { in: jobIds } } }).catch(() => {});
      await db.savedJob.deleteMany({ where: { jobId: { in: jobIds } } }).catch(() => {});
      await db.jobApplication.deleteMany({ where: { jobId: { in: jobIds } } }).catch(() => {});
      await db.jobReport.deleteMany({ where: { jobId: { in: jobIds } } }).catch(() => {});

      await db.job.deleteMany({ where: { id: { in: jobIds } } });

      Promise.allSettled(
        jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))
      ).catch(() => {});
    } else {
      return NextResponse.json({ error: "Invalid action specified." }, { status: 400 });
    }

    // Log admin action
    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: `BULK_${action}_JOBS`,
        targetType: "JOB_BULK",
        targetId: `count_${jobIds.length}`,
        metadata: JSON.stringify({ action, count: jobIds.length, jobIds }),
      },
    });

    return NextResponse.json({
      success: true,
      action,
      count: jobIds.length,
      message: `Successfully executed ${action} on ${jobIds.length} job(s).`,
    });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to execute bulk action" }, { status });
  }
}
