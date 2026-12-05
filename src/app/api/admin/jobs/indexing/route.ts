import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { GoogleIndexingService, IndexingNotificationType } from "@/lib/services/googleIndexingService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);

    const now = new Date();
    const baseUrl = "https://veyrai.world";

    const [jobs, redirects, tombstones] = await Promise.all([
      db.job.findMany({
        where: { deletedAt: null },
        include: {
          company: { select: { id: true, name: true, slug: true, logoUrl: true } },
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.jobSlugRedirect.findMany(),
      db.deletedJobSlug.findMany({ orderBy: { deletedAt: "desc" } }),
    ]);

    const urls = jobs.map((j) => `${baseUrl}/jobs/${j.slug}`);
    const tombstoneUrls = tombstones.map((t) => `${baseUrl}/jobs/${t.slug}`);
    const allUrls = Array.from(new Set([...urls, ...tombstoneUrls]));

    const indexingLogs = await GoogleIndexingService.getLatestIndexingLogs(allUrls);

    let publishedCount = 0;
    let eligibleCount = 0;
    let expiredCount = 0;
    let draftCount = 0;
    let archivedCount = 0;
    let notifiedCount = 0;
    let errorCount = 0;

    const mappedJobs = jobs.map((job) => {
      const isExpired = Boolean(job.applicationDeadline && new Date(job.applicationDeadline) < now);
      const isEligible = job.status === "PUBLISHED" && !isExpired;
      const canonicalUrl = `${baseUrl}/jobs/${job.slug}`;
      const log = indexingLogs[canonicalUrl] || null;

      if (job.status === "PUBLISHED") {
        publishedCount++;
        if (isEligible) {
          eligibleCount++;
        } else {
          expiredCount++;
        }
      } else if (job.status === "DRAFT") {
        draftCount++;
      } else if (
        job.status === "ARCHIVED" ||
        job.status === "TRASH" ||
        job.status === "DELETED" ||
        job.status === "PAUSED" ||
        job.status === "CLOSED"
      ) {
        archivedCount++;
      }

      if (log?.success) {
        notifiedCount++;
      } else if (log && !log.success) {
        errorCount++;
      }

      return {
        id: job.id,
        title: job.title,
        slug: job.slug,
        status: job.status,
        company: job.company,
        category: job.category,
        location: job.location,
        workMode: job.workMode,
        employmentType: job.employmentType,
        applicationDeadline: job.applicationDeadline,
        applicationUrl: job.applicationUrl,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
        canonicalUrl,
        isEligible,
        isExpired,
        sitemapIncluded: isEligible,
        indexingStatus: log,
      };
    });

    const mappedTombstones = tombstones.map((t) => {
      const canonicalUrl = `${baseUrl}/jobs/${t.slug}`;
      return {
        id: t.id,
        title: t.jobTitle,
        slug: t.slug,
        status: "DELETED_TOMBSTONE_410",
        reason: t.reason,
        deletedAt: t.deletedAt,
        canonicalUrl,
        sitemapIncluded: false,
        indexingStatus: indexingLogs[canonicalUrl] || null,
      };
    });

    return NextResponse.json({
      configured: GoogleIndexingService.isConfigured(),
      summary: {
        totalJobs: jobs.length,
        publishedCount,
        eligibleCount,
        expiredCount,
        draftCount,
        archivedCount,
        tombstoneCount: tombstones.length,
        redirectCount: redirects.length,
        notifiedCount,
        errorCount,
      },
      jobs: mappedJobs,
      tombstones: mappedTombstones,
      redirects,
    });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Admin authorization failed" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();
    const action = body.action as string;

    if (!action) {
      return NextResponse.json({ error: "Missing required action" }, { status: 400 });
    }

    const baseUrl = "https://veyrai.world";

    switch (action) {
      case "NOTIFY_UPDATED": {
        const slug = body.slug?.trim();
        if (!slug) {
          return NextResponse.json({ error: "Missing job slug" }, { status: 400 });
        }
        const result = await GoogleIndexingService.notifyJobUpdated(slug, baseUrl, {
          skipVerification: Boolean(body.skipVerification),
          adminEmail: founder.email,
        });
        return NextResponse.json({ success: true, result });
      }

      case "NOTIFY_DELETED": {
        const slug = body.slug?.trim();
        if (!slug) {
          return NextResponse.json({ error: "Missing job slug" }, { status: 400 });
        }
        const result = await GoogleIndexingService.notifyJobDeleted(slug, baseUrl, {
          adminEmail: founder.email,
        });
        return NextResponse.json({ success: true, result });
      }

      case "INSPECT_METADATA": {
        const url = body.url?.trim() || (body.slug ? `${baseUrl}/jobs/${body.slug}` : "");
        if (!url) {
          return NextResponse.json({ error: "Missing URL to inspect" }, { status: 400 });
        }
        const metadata = await GoogleIndexingService.getNotificationStatus(url);
        return NextResponse.json({ success: true, url, metadata });
      }

      case "VERIFY_SCHEMA": {
        const url = body.url?.trim() || (body.slug ? `${baseUrl}/jobs/${body.slug}` : "");
        if (!url) {
          return NextResponse.json({ error: "Missing URL to verify" }, { status: 400 });
        }
        const verification = await GoogleIndexingService.verifyUrlReadiness(url);
        return NextResponse.json({ success: true, url, verification });
      }

      case "BATCH_SYNC_ALL": {
        const now = new Date();
        const publishedJobs = await db.job.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            OR: [
              { applicationDeadline: null },
              { applicationDeadline: { gte: now } },
            ],
          },
          select: { slug: true },
        });

        const items = publishedJobs.map((j) => ({
          slug: j.slug,
          type: "URL_UPDATED" as IndexingNotificationType,
        }));

        const batchResult = await GoogleIndexingService.batchNotifyJobs(
          items,
          baseUrl,
          350,
          founder.email
        );

        return NextResponse.json({
          success: true,
          action: "BATCH_SYNC_ALL",
          ...batchResult,
        });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to process indexing action" }, { status });
  }
}
