import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { JobService } from "@/lib/services/jobService";
import { GoogleIndexingService } from "@/lib/services/googleIndexingService";
import { NO_STORE_CACHE_HEADERS, invalidateJobCaches } from "@/lib/services/jobCacheService";
import { syncSectionsToJobData } from "@/lib/data/jobSections";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "ALL";
    const search = searchParams.get("search") || undefined;
    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || 20;

    const data = await JobService.getAdminJobs({ status, search, page, limit });
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Admin authorization failed" }, { status });
  }
}

async function logJobPublishFailure(
  founder: { userId: string; email: string },
  reason: string,
  details?: Record<string, unknown>
) {
  try {
    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: "JOB_PUBLISH_FAILED",
        targetType: "JOB",
        targetId: null,
        metadata: JSON.stringify({ reason, ...(details || {}) }).slice(0, 1500),
      },
    });
  } catch {}
}

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();

    const requestedCategoryIds: string[] = Array.isArray(body.categoryIds)
      ? body.categoryIds.map((v: unknown) => String(v || "").trim()).filter(Boolean)
      : body.categoryId
      ? [String(body.categoryId).trim()]
      : [];

    if (!body.title?.trim() || !body.companyId || !body.aboutRole?.trim()) {
      await logJobPublishFailure(founder, "MISSING_REQUIRED_FIELDS", {
        hasTitle: Boolean(body.title?.trim()),
        hasCompanyId: Boolean(body.companyId),
        hasAboutRole: Boolean(body.aboutRole?.trim()),
      });
      return NextResponse.json(
        { error: "Title, company, and About the Role are required." },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    if (requestedCategoryIds.length === 0) {
      await logJobPublishFailure(founder, "MISSING_CATEGORIES");
      return NextResponse.json(
        { error: "Please select at least one category." },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    // Idempotent duplicate request protection when clientRequestId / Idempotency-Key is supplied
    const clientRequestId =
      req.headers.get("x-idempotency-key")?.trim() ||
      (typeof body.clientRequestId === "string" ? body.clientRequestId.trim() : "");
    if (clientRequestId) {
      const priorAudit = await db.adminAuditLog.findFirst({
        where: {
          action: "CREATE_JOB",
          metadata: { contains: clientRequestId },
        },
        orderBy: { createdAt: "desc" },
      }).catch(() => null);
      if (priorAudit?.targetId) {
        const existingIdempotentJob = await db.job.findUnique({ where: { id: priorAudit.targetId } });
        if (existingIdempotentJob) {
          return NextResponse.json(
            { success: true, deduplicated: true, job: existingIdempotentJob },
            { headers: NO_STORE_CACHE_HEADERS }
          );
        }
      }
    }

    // Validate selected categories exist in database (fail loudly if JobCategory catalog is missing)
    const totalCatalogCount = await db.jobCategory.count();
    if (totalCatalogCount === 0) {
      await logJobPublishFailure(founder, "SYSTEM_TAXONOMY_EMPTY");
      return NextResponse.json(
        {
          error: "Job categories taxonomy is empty in the database. Run Baseline Integrity Repair in Founder Infrastructure before publishing.",
          code: "TAXONOMY_MISSING",
        },
        { status: 503, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    const matchedCats = await db.jobCategory.findMany({
      where: { id: { in: requestedCategoryIds } },
      select: { id: true, name: true, slug: true },
    });
    const categoriesList = requestedCategoryIds
      .map((cid) => matchedCats.find((c) => c.id === cid))
      .filter((c): c is { id: string; name: string; slug: string } => Boolean(c));

    if (categoriesList.length === 0) {
      await logJobPublishFailure(founder, "INVALID_CATEGORY_IDS", { requestedCategoryIds });
      return NextResponse.json(
        { error: "Selected category IDs do not exist in database taxonomy." },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }
    const primaryCatId = categoriesList[0].id;

    // Validate application mode requirements consistently with frontend
    const appType = String(body.applicationType || "EXTERNAL").toUpperCase();
    if (appType === "EXTERNAL" && !body.applicationUrl?.trim()) {
      await logJobPublishFailure(founder, "MISSING_APPLICATION_URL");
      return NextResponse.json(
        { error: "Official application URL is required for external career portal mode." },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }
    if (appType === "EMAIL" && !body.applicationEmail?.trim()) {
      await logJobPublishFailure(founder, "MISSING_APPLICATION_EMAIL");
      return NextResponse.json(
        { error: "Application email is required for direct email mode." },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    // Generate slug from title + company
    const company = await db.company.findUnique({ where: { id: body.companyId } });
    if (!company) {
      await logJobPublishFailure(founder, "COMPANY_NOT_FOUND", { companyId: body.companyId });
      return NextResponse.json(
        { error: "Selected company does not exist" },
        { status: 400, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    // Persist or update company logo if provided and company doesn't have one or updated
    if (body.logoUrl && (!company.logoUrl || body.logoUrl !== company.logoUrl)) {
      try {
        await db.company.update({
          where: { id: company.id },
          data: {
            logoUrl: body.logoUrl,
            logoStatus: "FOUND",
            logoLastFetchedAt: new Date(),
            ...(company.websiteUrl ? {} : body.websiteUrl ? { websiteUrl: body.websiteUrl } : {}),
          },
        });
      } catch (err) {
        console.warn("[POST /api/admin/jobs] Company logo sync notice:", err);
      }
    }

    const baseSlug = `${company.slug}-${body.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
    let uniqueSlug = baseSlug;
    let counter = 1;
    while (
      (await db.job.findUnique({ where: { slug: uniqueSlug } })) ||
      (await db.deletedJobSlug.findUnique({ where: { slug: uniqueSlug } }).catch(() => null))
    ) {
      uniqueSlug = `${baseSlug}-${counter++}`;
    }

    let customSectionsStr = "[]";
    let responsibilitiesStr = JSON.stringify(body.responsibilities || []);
    let requiredQualificationsStr = JSON.stringify(body.requiredQualifications || []);
    let preferredQualificationsStr = JSON.stringify(body.preferredQualifications || []);
    let requiredSkillsStr = JSON.stringify(body.requiredSkills || []);
    let benefitsStr = JSON.stringify(body.benefits || []);

    if (body.customSections) {
      try {
        const sectionsArray = Array.isArray(body.customSections)
          ? body.customSections
          : (typeof body.customSections === "string" ? JSON.parse(body.customSections) : []);
        if (Array.isArray(sectionsArray) && sectionsArray.length > 0) {
          const synced = syncSectionsToJobData(sectionsArray);
          customSectionsStr = synced.customSections;
          if (!body.responsibilities || body.responsibilities.length === 0) responsibilitiesStr = synced.responsibilities;
          if (!body.requiredQualifications || body.requiredQualifications.length === 0) requiredQualificationsStr = synced.requiredQualifications;
          if (!body.preferredQualifications || body.preferredQualifications.length === 0) preferredQualificationsStr = synced.preferredQualifications;
          if (!body.requiredSkills || body.requiredSkills.length === 0) requiredSkillsStr = synced.requiredSkills;
          if (!body.benefits || body.benefits.length === 0) benefitsStr = synced.benefits;
        }
      } catch {}
    }

    const job = await db.job.create({
      data: {
        title: body.title.trim(),
        slug: uniqueSlug,
        companyId: body.companyId,
        categoryId: primaryCatId,
        categories: JSON.stringify(categoriesList),
        location: body.location?.trim() || "Not Specified",
        streetAddress: body.streetAddress?.trim() || null,
        addressLocality: body.addressLocality?.trim() || null,
        addressRegion: body.addressRegion?.trim() || null,
        postalCode: body.postalCode?.trim() || null,
        addressCountry: body.addressCountry?.trim() || "IN",
        applicantLocationRequirements: body.applicantLocationRequirements?.trim() || "India",
        workMode: body.workMode || "NOT_SPECIFIED",
        employmentType: body.employmentType || "FULL_TIME",
        experienceLevel: body.experienceLevel || "NOT_SPECIFIED",
        experienceRequirement: body.experienceRequirement?.trim() || null,
        educationRequirement: body.educationRequirement?.trim() || null,
        graduationYear: body.graduationYear?.trim() || null,
        salaryRange: body.salaryRange?.trim() || null,
        salaryCurrency: body.salaryCurrency || "INR",
        openingsCount: body.openingsCount ? Number(body.openingsCount) : null,
        aboutRole: body.aboutRole,
        aboutCompany: body.aboutCompany || company.description,
        responsibilities: responsibilitiesStr,
        requiredQualifications: requiredQualificationsStr,
        preferredQualifications: preferredQualificationsStr,
        requiredSkills: requiredSkillsStr,
        toolsAndTechnologies: JSON.stringify(body.toolsAndTechnologies || []),
        benefits: benefitsStr,
        customSections: customSectionsStr,
        applicationType: body.applicationType || "EXTERNAL",
        applicationUrl: body.applicationUrl ? body.applicationUrl.trim() : null,
        applicationEmail: body.applicationEmail ? body.applicationEmail.trim() : null,
        applicationInstructions: body.applicationInstructions || null,
        applicationDeadline: body.applicationDeadline ? new Date(body.applicationDeadline) : null,
        originalSource: body.originalSource || "Admin Created",
        featured: Boolean(body.featured),
        hasReferral: body.applicationType === "REFERRAL_ONLY" ? true : Boolean(body.hasReferral),
        referralNote: body.referralNote?.trim() || null,
        status: body.status || "PUBLISHED",
        logoBackground: body.logoBackground || "LIGHT",
      },
    });

    // Audit log
    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: "CREATE_JOB",
        targetType: "JOB",
        targetId: job.id,
        metadata: JSON.stringify({
          title: job.title,
          slug: job.slug,
          company: company.name,
          clientRequestId: clientRequestId || undefined,
        }),
      },
    });

    // Notify Google Indexing API and invalidate caches if published
    await invalidateJobCaches({
      id: job.id,
      slug: job.slug,
      companySlug: company.slug,
      extraCategorySlugs: categoriesList.map((c) => c.slug),
      reason: "CREATE_JOB",
    });

    if (job.status === "PUBLISHED") {
      GoogleIndexingService.notifyJobUpdated(job.slug).catch(() => {});
    }

    return NextResponse.json({ success: true, job }, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to create job" }, { status });
  }
}
