import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { GoogleIndexingService } from "@/lib/services/googleIndexingService";
import { JobService } from "@/lib/services/jobService";
import {
  DELETED_JOB_STATUSES,
  NO_STORE_CACHE_HEADERS,
  invalidateJobCaches,
} from "@/lib/services/jobCacheService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();

    const { action, jobIds } = body as {
      action: "PUBLISH" | "UNPUBLISH" | "PAUSE" | "CLOSE" | "ARCHIVE" | "TRASH" | "RESTORE" | "DELETE";
      jobIds: string[];
    };

    if (!Array.isArray(jobIds) || jobIds.length === 0) {
      return NextResponse.json({ error: "No jobs selected." }, { status: 400, headers: NO_STORE_CACHE_HEADERS });
    }

    const jobs = await db.job.findMany({
      where: { id: { in: jobIds } },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        deletedAt: true,
        company: { select: { slug: true } },
        category: { select: { slug: true } },
      },
    });

    if (jobs.length === 0 && action !== "DELETE" && action !== "TRASH") {
      return NextResponse.json({ error: "No matching jobs found." }, { status: 404, headers: NO_STORE_CACHE_HEADERS });
    }

    if (action === "PUBLISH") {
      const nonDeletedIds = jobs
        .filter((j) => !j.deletedAt && !DELETED_JOB_STATUSES.includes(j.status as any))
        .map((j) => j.id);

      await db.job.updateMany({
        where: {
          id: { in: nonDeletedIds },
          deletedAt: null,
          status: { notIn: [...DELETED_JOB_STATUSES] },
        },
        data: { status: "PUBLISHED", lastVerifiedAt: new Date() },
      });

      Promise.allSettled(
        jobs
          .filter((j) => nonDeletedIds.includes(j.id))
          .map((j) => GoogleIndexingService.notifyJobUpdated(j.slug))
      ).catch(() => {});
    } else if (action === "UNPUBLISH") {
      await db.job.updateMany({
        where: { id: { in: jobIds }, deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } },
        data: { status: "DRAFT" },
      });

      Promise.allSettled(jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))).catch(() => {});
    } else if (action === "PAUSE") {
      await db.job.updateMany({
        where: { id: { in: jobIds }, deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } },
        data: { status: "PAUSED" },
      });

      Promise.allSettled(jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))).catch(() => {});
    } else if (action === "CLOSE") {
      await db.job.updateMany({
        where: { id: { in: jobIds }, deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } },
        data: { status: "CLOSED" },
      });

      Promise.allSettled(jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))).catch(() => {});
    } else if (action === "ARCHIVE") {
      await db.job.updateMany({
        where: { id: { in: jobIds }, deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } },
        data: { status: "ARCHIVED" },
      });

      Promise.allSettled(jobs.map((j) => GoogleIndexingService.notifyJobDeleted(j.slug))).catch(() => {});
    } else if (action === "TRASH") {
      for (const jid of jobIds) {
        await JobService.deleteJobTransactional({
          idOrSlug: jid,
          actorUserId: founder.userId,
          actorEmail: founder.email,
          permanent: false,
        });
      }
    } else if (action === "RESTORE") {
      await db.$transaction(async (tx) => {
        await tx.job.updateMany({
          where: {
            id: { in: jobIds },
            OR: [{ deletedAt: { not: null } }, { status: { in: [...DELETED_JOB_STATUSES] } }],
          },
          data: { status: "DRAFT", deletedAt: null, deletedBy: null },
        });
        await tx.deletedJobSlug.deleteMany({
          where: {
            slug: { in: jobs.map((j) => j.slug) },
            reason: "SOFT_DELETED",
          },
        });
      }, { maxWait: 10000, timeout: 15000 });
    } else if (action === "DELETE") {
      for (const jid of jobIds) {
        await JobService.deleteJobTransactional({
          idOrSlug: jid,
          actorUserId: founder.userId,
          actorEmail: founder.email,
          permanent: true,
        });
      }
    } else {
      return NextResponse.json({ error: "Invalid action specified." }, { status: 400, headers: NO_STORE_CACHE_HEADERS });
    }

    for (const j of jobs) {
      await invalidateJobCaches({
        id: j.id,
        slug: j.slug,
        companySlug: j.company?.slug,
        categorySlug: j.category?.slug,
        reason: `BULK_${action}`,
      });
    }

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

    return NextResponse.json(
      {
        success: true,
        action,
        count: jobIds.length,
        message: `Successfully executed ${action} on ${jobIds.length} job(s).`,
      },
      { headers: NO_STORE_CACHE_HEADERS }
    );
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to execute bulk action" },
      { status, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
