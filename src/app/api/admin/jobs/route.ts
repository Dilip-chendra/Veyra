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

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();

    const primaryCatId = (Array.isArray(body.categoryIds) && body.categoryIds.length > 0)
      ? body.categoryIds[0]
      : body.categoryId;

    if (!body.title || !body.companyId || !primaryCatId || !body.aboutRole) {
      return NextResponse.json({ error: "Missing required job fields" }, { status: 400 });
    }

    // Resolve categories list
    let categoriesList: Array<{ id: string; name: string; slug: string }> = [];
    if (Array.isArray(body.categoryIds) && body.categoryIds.length > 0) {
      const matched = await db.jobCategory.findMany({
        where: { id: { in: body.categoryIds } },
        select: { id: true, name: true, slug: true },
      });
      categoriesList = body.categoryIds
        .map((cid: string) => matched.find((c) => c.id === cid))
        .filter(Boolean) as Array<{ id: string; name: string; slug: string }>;
    } else if (primaryCatId) {
      const cat = await db.jobCategory.findUnique({
        where: { id: primaryCatId },
        select: { id: true, name: true, slug: true },
      });
      if (cat) categoriesList = [cat];
    }

    // Generate slug from title + company
    const company = await db.company.findUnique({ where: { id: body.companyId } });
    if (!company) {
      return NextResponse.json({ error: "Selected company does not exist" }, { status: 400 });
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
        location: body.location || "Bengaluru, India",
        streetAddress: body.streetAddress?.trim() || null,
        addressLocality: body.addressLocality?.trim() || null,
        addressRegion: body.addressRegion?.trim() || null,
        postalCode: body.postalCode?.trim() || null,
        addressCountry: body.addressCountry?.trim() || "IN",
        applicantLocationRequirements: body.applicantLocationRequirements?.trim() || "India",
        workMode: body.workMode || "ONSITE",
        employmentType: body.employmentType || "FULL_TIME",
        experienceLevel: body.experienceLevel || "FRESHER",
        experienceRequirement: body.experienceRequirement || null,
        educationRequirement: body.educationRequirement || null,
        graduationYear: body.graduationYear || null,
        salaryRange: body.salaryRange || null,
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
        metadata: JSON.stringify({ title: job.title, slug: job.slug, company: company.name }),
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
