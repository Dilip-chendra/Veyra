import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { GoogleIndexingService } from "@/lib/services/googleIndexingService";
import { JobService } from "@/lib/services/jobService";
import {
  DELETED_JOB_STATUSES,
  NO_STORE_CACHE_HEADERS,
  invalidateJobCaches,
  isJobDeletedRecord,
} from "@/lib/services/jobCacheService";
import { syncSectionsToJobData } from "@/lib/data/jobSections";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await params;
    const body = await req.json();

    const existingJob = await db.job.findUnique({
      where: { id },
      include: { company: true, category: true },
    });

    if (!existingJob) {
      return NextResponse.json(
        { error: "Job opportunity not found." },
        { status: 404, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    const ALLOWED_STATUSES = ["DRAFT", "PUBLISHED", "PAUSED", "CLOSED", "DELETED", "EXPIRED", "ARCHIVED", "TRASH"];
    if (body.status !== undefined && !ALLOWED_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { error: `Invalid job status "${body.status}".` },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    // Explicitly deleting via PATCH delegates to transactional deletion
    if (body.status === "DELETED" || body.status === "TRASH") {
      const delRes = await JobService.deleteJobTransactional({
        idOrSlug: id,
        actorUserId: founder.userId,
        actorEmail: founder.email,
        permanent: false,
      });
      return NextResponse.json(
        {
          success: true,
          alreadyDeleted: delRes.alreadyDeleted,
          job: delRes.job,
        },
        { headers: NO_STORE_CACHE_HEADERS }
      );
    }

    // Explicit soft-deleted restore (strictly to DRAFT, never directly to PUBLISHED)
    if (isJobDeletedRecord(existingJob)) {
      if (body.restore === true) {
        const restored = await db.$transaction(async (tx) => {
          const check = await tx.job.updateMany({
            where: {
              id,
              OR: [{ deletedAt: { not: null } }, { status: { in: [...DELETED_JOB_STATUSES] } }],
            },
            data: {
              status: "DRAFT",
              deletedAt: null,
              deletedBy: null,
            },
          });
          if (check.count === 0) return null;
          await tx.deletedJobSlug.deleteMany({
            where: { slug: existingJob.slug, reason: "SOFT_DELETED" },
          });
          await tx.adminAuditLog.create({
            data: {
              adminUserId: founder.userId,
              adminEmail: founder.email,
              action: "RESTORE_JOB",
              targetType: "JOB",
              targetId: id,
              metadata: JSON.stringify({ slug: existingJob.slug, restoredTo: "DRAFT" }),
            },
          });
          return tx.job.findUnique({ where: { id } });
        }, { maxWait: 10000, timeout: 15000 });

        if (!restored) {
          return NextResponse.json(
            { error: "Job is no longer eligible for restoration." },
            { status: 409, headers: NO_STORE_CACHE_HEADERS }
          );
        }

        await invalidateJobCaches({
          id,
          slug: existingJob.slug,
          categorySlug: existingJob.category?.slug,
          companySlug: existingJob.company?.slug,
          reason: "RESTORE_JOB",
        });

        return NextResponse.json({ success: true, job: restored }, { headers: NO_STORE_CACHE_HEADERS });
      }

      return NextResponse.json(
        { error: "Deleted job cannot be modified or republished." },
        { status: 409, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    const updateData: any = {};
    if (body.title !== undefined) updateData.title = body.title.trim();
    if (body.status !== undefined) updateData.status = body.status;
    if (body.featured !== undefined) updateData.featured = Boolean(body.featured);
    if (body.hasReferral !== undefined) updateData.hasReferral = Boolean(body.hasReferral);
    if (body.referralNote !== undefined) updateData.referralNote = body.referralNote ? body.referralNote.trim() : null;
    if (body.location !== undefined) updateData.location = body.location;
    if (body.streetAddress !== undefined) updateData.streetAddress = body.streetAddress ? body.streetAddress.trim() : null;
    if (body.addressLocality !== undefined) updateData.addressLocality = body.addressLocality ? body.addressLocality.trim() : null;
    if (body.addressRegion !== undefined) updateData.addressRegion = body.addressRegion ? body.addressRegion.trim() : null;
    if (body.postalCode !== undefined) updateData.postalCode = body.postalCode ? body.postalCode.trim() : null;
    if (body.addressCountry !== undefined) updateData.addressCountry = body.addressCountry ? body.addressCountry.trim() : "IN";
    if (body.applicantLocationRequirements !== undefined) updateData.applicantLocationRequirements = body.applicantLocationRequirements ? body.applicantLocationRequirements.trim() : "India";
    if (body.workMode !== undefined) updateData.workMode = body.workMode;
    if (body.employmentType !== undefined) updateData.employmentType = body.employmentType;
    if (body.experienceLevel !== undefined) updateData.experienceLevel = body.experienceLevel;
    if (body.experienceRequirement !== undefined) updateData.experienceRequirement = body.experienceRequirement;
    if (body.salaryRange !== undefined) updateData.salaryRange = body.salaryRange;
    if (body.salaryCurrency !== undefined) updateData.salaryCurrency = body.salaryCurrency;
    if (body.applicationType !== undefined) {
      updateData.applicationType = body.applicationType;
      if (body.applicationType === "REFERRAL_ONLY") {
        updateData.hasReferral = true;
      }
    }
    if (body.applicationUrl !== undefined) updateData.applicationUrl = body.applicationUrl ? body.applicationUrl.trim() : null;
    if (body.applicationEmail !== undefined) updateData.applicationEmail = body.applicationEmail ? body.applicationEmail.trim() : null;
    if (body.applicationInstructions !== undefined) updateData.applicationInstructions = body.applicationInstructions ? body.applicationInstructions.trim() : null;
    if (body.logoBackground !== undefined) {
      updateData.logoBackground = body.logoBackground;
      // Also sync to company if existingJob has companyId
      if (existingJob.companyId) {
        await db.company.update({
          where: { id: existingJob.companyId },
          data: { logoBackground: body.logoBackground },
        }).catch(() => {});
      }
    }

    if (body.categoryIds !== undefined || body.categoryId !== undefined) {
      if (Array.isArray(body.categoryIds) && body.categoryIds.length > 0) {
        updateData.categoryId = body.categoryIds[0];
        const matchedCategories = await db.jobCategory.findMany({
          where: { id: { in: body.categoryIds } },
          select: { id: true, name: true, slug: true },
        });
        const categoriesList = body.categoryIds
          .map((cid: string) => matchedCategories.find((c) => c.id === cid))
          .filter(Boolean);
        updateData.categories = JSON.stringify(categoriesList);
      } else if (body.categoryId) {
        updateData.categoryId = body.categoryId;
        const cat = await db.jobCategory.findUnique({
          where: { id: body.categoryId },
          select: { id: true, name: true, slug: true },
        });
        if (cat) {
          updateData.categories = JSON.stringify([cat]);
        }
      }
    } else if (body.categories !== undefined) {
      updateData.categories = typeof body.categories === "string" ? body.categories : JSON.stringify(body.categories);
    }
    if (body.aboutRole !== undefined) updateData.aboutRole = body.aboutRole;
    if (body.customSections !== undefined) {
      try {
        const sectionsArray = Array.isArray(body.customSections)
          ? body.customSections
          : (typeof body.customSections === "string" ? JSON.parse(body.customSections) : []);
        if (Array.isArray(sectionsArray)) {
          const synced = syncSectionsToJobData(sectionsArray);
          updateData.customSections = synced.customSections;
          if (body.responsibilities === undefined) updateData.responsibilities = synced.responsibilities;
          if (body.requiredQualifications === undefined) updateData.requiredQualifications = synced.requiredQualifications;
          if (body.preferredQualifications === undefined) updateData.preferredQualifications = synced.preferredQualifications;
          if (body.requiredSkills === undefined) updateData.requiredSkills = synced.requiredSkills;
          if (body.benefits === undefined) updateData.benefits = synced.benefits;
        }
      } catch {}
    }
    if (body.responsibilities !== undefined) {
      updateData.responsibilities = Array.isArray(body.responsibilities)
        ? JSON.stringify(body.responsibilities)
        : body.responsibilities;
    }
    if (body.requiredSkills !== undefined) {
      updateData.requiredSkills = Array.isArray(body.requiredSkills)
        ? JSON.stringify(body.requiredSkills)
        : body.requiredSkills;
    }
    if (body.requiredQualifications !== undefined) {
      updateData.requiredQualifications = Array.isArray(body.requiredQualifications)
        ? JSON.stringify(body.requiredQualifications)
        : body.requiredQualifications;
    }
    if (body.preferredQualifications !== undefined) {
      updateData.preferredQualifications = Array.isArray(body.preferredQualifications)
        ? JSON.stringify(body.preferredQualifications)
        : body.preferredQualifications;
    }
    if (body.benefits !== undefined) {
      updateData.benefits = Array.isArray(body.benefits)
        ? JSON.stringify(body.benefits)
        : body.benefits;
    }
    if (body.applicationDeadline !== undefined) {
      updateData.applicationDeadline = body.applicationDeadline ? new Date(body.applicationDeadline) : null;
    }
    if (body.lastVerifiedAt !== undefined) {
      updateData.lastVerifiedAt = new Date();
    }

    // Slug management: check if slug changed
    let slugChanged = false;
    let oldSlug = existingJob.slug;
    if (body.slug && body.slug.trim()) {
      const sanitizedSlug = body.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
      if (sanitizedSlug && sanitizedSlug !== existingJob.slug) {
        const conflicting = await db.job.findUnique({ where: { slug: sanitizedSlug } });
        if (conflicting && conflicting.id !== id) {
          return NextResponse.json({ error: "The requested URL slug is already in use by another job." }, { status: 400 });
        }

        updateData.slug = sanitizedSlug;
        slugChanged = true;
      }
    }

    const updatedCount = await db.$transaction(async (tx) => {
      const res = await tx.job.updateMany({
        where: {
          id,
          deletedAt: null,
          status: { notIn: [...DELETED_JOB_STATUSES] },
        },
        data: updateData,
      });
      if (res.count === 0) return 0;

      if (slugChanged && updateData.slug && updateData.slug !== oldSlug) {
        // Prevent redirect loops (remove reverse redirect if switching back to an old slug)
        await tx.jobSlugRedirect.deleteMany({
          where: { fromSlug: updateData.slug },
        });
        // Flatten any existing chains that pointed to oldSlug
        await tx.jobSlugRedirect.updateMany({
          where: { toSlug: oldSlug },
          data: { toSlug: updateData.slug },
        });
        await tx.jobSlugRedirect.upsert({
          where: { fromSlug: oldSlug },
          create: { fromSlug: oldSlug, toSlug: updateData.slug },
          update: { toSlug: updateData.slug },
        });
      }
      return res.count;
    }, { maxWait: 10000, timeout: 15000 });

    if (updatedCount === 0) {
      return NextResponse.json(
        { error: "Job was concurrently deleted and cannot be updated." },
        { status: 409, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    const job = await db.job.findUnique({
      where: { id },
      include: { company: { select: { slug: true } }, category: { select: { slug: true } } },
    });

    if (!job) {
      return NextResponse.json(
        { error: "Job opportunity not found." },
        { status: 404, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    // Google Indexing API synchronization
    const effectiveStatus = job.status;
    const finalSlug = job.slug;

    if (effectiveStatus === "PUBLISHED") {
      if (slugChanged) {
        GoogleIndexingService.notifyJobDeleted(oldSlug).catch(() => {});
      }
      GoogleIndexingService.notifyJobUpdated(finalSlug).catch(() => {});
    } else if (existingJob.status === "PUBLISHED" && effectiveStatus !== "PUBLISHED") {
      GoogleIndexingService.notifyJobDeleted(oldSlug).catch(() => {});
    }

    let extraCategorySlugs: string[] = [];
    try {
      const parsedCats = JSON.parse(job.categories || "[]");
      if (Array.isArray(parsedCats)) {
        extraCategorySlugs = parsedCats.map((c: any) => c?.slug).filter(Boolean);
      }
    } catch {}

    await invalidateJobCaches({
      id,
      slug: finalSlug,
      oldSlug: slugChanged ? oldSlug : null,
      categorySlug: job.category?.slug,
      companySlug: job.company?.slug,
      extraCategorySlugs,
      reason: `PATCH_JOB_${effectiveStatus}`,
    });

    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: "UPDATE_JOB",
        targetType: "JOB",
        targetId: id,
        metadata: JSON.stringify({ updateData, slugChanged, oldSlug }),
      },
    });

    return NextResponse.json({ success: true, job }, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to update job" },
      { status, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "deleted"; // soft delete ("deleted"/"trash") or "permanent"

    const result = await JobService.deleteJobTransactional({
      idOrSlug: id,
      actorUserId: founder.userId,
      actorEmail: founder.email,
      permanent: mode === "permanent",
    });

    if (!result.found) {
      return NextResponse.json(
        { error: "Job opportunity not found." },
        { status: 404, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        alreadyDeleted: result.alreadyDeleted,
        mode: result.mode,
        job: result.job || null,
        invalidated: result.invalidated,
        message:
          result.mode === "permanent"
            ? "Job permanently deleted, caches invalidated, and public URL removed (HTTP 404)."
            : "Job deleted, caches invalidated, and public URL disabled (HTTP 404).",
      },
      { headers: NO_STORE_CACHE_HEADERS }
    );
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to delete job" },
      { status, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
