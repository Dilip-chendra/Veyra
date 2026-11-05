import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { GoogleIndexingService } from "@/lib/services/googleIndexingService";
import { syncSectionsToJobData } from "@/lib/data/jobSections";

export const runtime = "nodejs";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await params;
    const body = await req.json();

    const existingJob = await db.job.findUnique({
      where: { id },
      include: { company: true },
    });

    if (!existingJob) {
      return NextResponse.json({ error: "Job opportunity not found." }, { status: 404 });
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
    if (body.slug && body.slug.trim() && body.slug.trim() !== existingJob.slug) {
      const sanitizedSlug = body.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
      const conflicting = await db.job.findUnique({ where: { slug: sanitizedSlug } });
      if (conflicting && conflicting.id !== id) {
        return NextResponse.json({ error: "The requested URL slug is already in use by another job." }, { status: 400 });
      }

      updateData.slug = sanitizedSlug;
      slugChanged = true;

      // Create permanent 301 redirect entry in JobSlugRedirect
      await db.jobSlugRedirect.upsert({
        where: { fromSlug: oldSlug },
        create: {
          fromSlug: oldSlug,
          toSlug: sanitizedSlug,
        },
        update: {
          toSlug: sanitizedSlug,
        },
      }).catch(() => {});
    }

    const job = await db.job.update({
      where: { id },
      data: updateData,
    });

    // Google Indexing API synchronization
    const effectiveStatus = updateData.status || existingJob.status;
    const finalSlug = updateData.slug || existingJob.slug;

    if (effectiveStatus === "PUBLISHED") {
      // If slug changed, delete old URL and publish new URL
      if (slugChanged) {
        GoogleIndexingService.notifyJobDeleted(oldSlug).catch(() => {});
      }
      GoogleIndexingService.notifyJobUpdated(finalSlug).catch(() => {});
    } else if (existingJob.status === "PUBLISHED" && effectiveStatus !== "PUBLISHED") {
      // Job unpublished / archived / moved to trash
      GoogleIndexingService.notifyJobDeleted(oldSlug).catch(() => {});
    }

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

    return NextResponse.json({ success: true, job });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to update job" }, { status });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "trash"; // "trash" (soft delete) or "permanent"

    const job = await db.job.findUnique({
      where: { id },
      select: { id: true, slug: true, title: true, status: true },
    });

    if (!job) {
      return NextResponse.json({ error: "Job opportunity not found." }, { status: 404 });
    }

    if (mode === "permanent") {
      // 1. Record 410 Gone tombstone in DeletedJobSlug
      await db.deletedJobSlug
        .upsert({
          where: { slug: job.slug },
          create: {
            slug: job.slug,
            jobTitle: job.title,
            reason: "PERMANENTLY_REMOVED",
          },
          update: {
            deletedAt: new Date(),
          },
        })
        .catch(() => {});

      // 2. Clean up relations
      await db.jobView.deleteMany({ where: { jobId: id } }).catch(() => {});
      await db.savedJob.deleteMany({ where: { jobId: id } }).catch(() => {});
      await db.jobApplication.deleteMany({ where: { jobId: id } }).catch(() => {});
      await db.jobReport.deleteMany({ where: { jobId: id } }).catch(() => {});

      // 3. Delete job record
      await db.job.delete({ where: { id } });

      // 4. Notify Google Indexing API of permanent removal
      GoogleIndexingService.notifyJobDeleted(job.slug).catch(() => {});

      await db.adminAuditLog.create({
        data: {
          adminUserId: founder.userId,
          adminEmail: founder.email,
          action: "PERMANENT_DELETE_JOB",
          targetType: "JOB",
          targetId: id,
          metadata: JSON.stringify({ slug: job.slug, title: job.title }),
        },
      });

      return NextResponse.json({
        success: true,
        mode: "permanent",
        message: "Job permanently removed with 410 tombstone recorded and Google de-indexing submitted.",
      });
    } else {
      // Soft Delete: Move to Trash
      const updated = await db.job.update({
        where: { id },
        data: { status: "TRASH" },
      });

      // Submit URL_DELETED to remove from Google index while in trash
      GoogleIndexingService.notifyJobDeleted(job.slug).catch(() => {});

      await db.adminAuditLog.create({
        data: {
          adminUserId: founder.userId,
          adminEmail: founder.email,
          action: "TRASH_JOB",
          targetType: "JOB",
          targetId: id,
          metadata: JSON.stringify({ slug: job.slug }),
        },
      });

      return NextResponse.json({
        success: true,
        mode: "trash",
        job: updated,
        message: "Job moved to Trash. It can be restored at any time.",
      });
    }
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to delete job" }, { status });
  }
}
