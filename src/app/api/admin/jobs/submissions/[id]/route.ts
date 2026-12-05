import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { invalidateJobCaches } from "@/lib/services/jobCacheService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await params;
    const body = await req.json();

    const submission = await db.jobSubmission.findUnique({ where: { id } });
    if (!submission) {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    const action = body.action; // "APPROVE" or "REJECT"
    const adminNotes = body.adminNotes || "";

    if (action === "REJECT") {
      const updated = await db.jobSubmission.update({
        where: { id },
        data: {
          status: "REJECTED",
          adminNotes,
        },
      });
      return NextResponse.json({ success: true, submission: updated });
    }

    if (action === "APPROVE") {
      // Find or create company
      const companySlug = submission.companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      let company = await db.company.findUnique({ where: { slug: companySlug } });
      if (!company) {
        company = await db.company.create({
          data: {
            name: submission.companyName,
            slug: companySlug,
            description: `${submission.companyName} is actively hiring through Veyrai Jobs.`,
            verified: true,
          },
        });
      }

      // Find or default category
      let category = await db.jobCategory.findFirst({
        where: { name: { contains: submission.jobCategory, mode: "insensitive" } },
      });
      if (!category) {
        category = (await db.jobCategory.findFirst())!;
      }

      // Generate unique slug
      const baseSlug = `${company.slug}-${submission.jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
      let uniqueSlug = baseSlug;
      let counter = 1;
      while (await db.job.findUnique({ where: { slug: uniqueSlug } })) {
        uniqueSlug = `${baseSlug}-${counter++}`;
      }

      let parsedSkills: string[] = [];
      try {
        parsedSkills = JSON.parse(submission.skills || "[]");
      } catch {
        parsedSkills = [];
      }

      const job = await db.job.create({
        data: {
          title: submission.jobTitle,
          slug: uniqueSlug,
          companyId: company.id,
          categoryId: category.id,
          location: submission.location,
          workMode: submission.workMode,
          employmentType: submission.employmentType,
          experienceLevel: submission.experience.includes("0") || submission.experience.toLowerCase().includes("fresher") ? "FRESHER" : "ZERO_TO_ONE",
          experienceRequirement: submission.experience,
          salaryRange: submission.salary,
          aboutRole: submission.jobDescription,
          aboutCompany: company.description,
          requiredSkills: JSON.stringify(parsedSkills),
          applicationType: "EXTERNAL",
          applicationUrl: submission.applicationUrl,
          originalSource: `Submitted by ${submission.submitterName} (${submission.submitterRole})`,
          status: "PUBLISHED",
        },
      });

      const updated = await db.jobSubmission.update({
        where: { id },
        data: {
          status: "APPROVED",
          adminNotes,
        },
      });

      await invalidateJobCaches({
        id: job.id,
        slug: job.slug,
        companySlug: company.slug,
        categorySlug: category.slug,
        reason: "APPROVE_SUBMISSION",
      });

      await db.adminAuditLog.create({
        data: {
          adminUserId: founder.userId,
          adminEmail: founder.email,
          action: "APPROVE_SUBMISSION",
          targetType: "JOB_SUBMISSION",
          targetId: id,
          metadata: JSON.stringify({ createdJobId: job.id, jobSlug: job.slug }),
        },
      });

      return NextResponse.json({ success: true, submission: updated, job });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to moderate submission" }, { status });
  }
}
