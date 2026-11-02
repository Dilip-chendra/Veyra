import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || undefined;
    const category = searchParams.get("category") || undefined;
    const workMode = searchParams.get("workMode") || undefined;
    const employmentType = searchParams.get("employmentType") || undefined;
    const experienceLevel = searchParams.get("experienceLevel") || undefined;
    const location = searchParams.get("location") || undefined;
    const companySlug = searchParams.get("company") || undefined;
    const hasReferral = searchParams.get("hasReferral") === "true" || searchParams.get("referral") === "true" ? true : undefined;
    const sortBy = (searchParams.get("sortBy") as any) || "newest";
    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || 12;

    const data = await JobService.getPublishedJobs({
      search,
      category,
      workMode,
      employmentType,
      experienceLevel,
      location,
      companySlug,
      hasReferral,
      sortBy,
      page,
      limit,
    });

    return NextResponse.json(data);
  } catch (error: any) {
    console.error("[API Jobs GET Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to fetch jobs" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    // Strictly restrict all job creation & posting to the verified platform founder (dilip.madagari@gmail.com)
    await FounderAuthorizationService.assertFounder(req);

    const clientIp = RateLimitService.getClientIp(req);
    const isAllowed = await RateLimitService.checkRateLimit(`job_submit_${clientIp}`, 10, 3600);
    if (!isAllowed) {
      return NextResponse.json({ error: "Too many submissions. Please try again later." }, { status: 429 });
    }

    const body = await req.json();
    if (!body.jobTitle || !body.companyName || !body.applicationUrl || !body.jobDescription) {
      return NextResponse.json({ error: "Missing required job submission fields" }, { status: 400 });
    }

    const submission = await JobService.submitJob({
      submitterName: body.submitterName || "Anonymous",
      submitterEmail: body.submitterEmail || "recruiter@community.veyrai.world",
      submitterRole: body.submitterRole || "Community Member",
      companyName: body.companyName,
      jobTitle: body.jobTitle,
      jobCategory: body.jobCategory || "Software Engineering",
      location: body.location || "Bengaluru, India",
      workMode: body.workMode || "ONSITE",
      employmentType: body.employmentType || "FULL_TIME",
      experience: body.experience || "Fresher",
      salary: body.salary,
      applicationUrl: body.applicationUrl,
      jobDescription: body.jobDescription,
      skills: body.skills || [],
      hasReferral: Boolean(body.hasReferral),
      referralNote: body.referralNote || undefined,
    });

    return NextResponse.json({ success: true, submissionId: submission.id });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to submit job" }, { status });
  }
}
