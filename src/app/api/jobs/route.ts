import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { NO_STORE_CACHE_HEADERS } from "@/lib/services/jobCacheService";
import { InfraMonitor } from "@/lib/observability/infraMonitor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const { searchParams } = new URL(req.url);
    const paramsObj: Record<string, string> = {};
    searchParams.forEach((val, key) => {
      paramsObj[key] = val;
    });

    const data = await JobService.getPublishedJobs(paramsObj);
    InfraMonitor.recordRouteHit({ route: "/api/jobs", status: 200, durationMs: Date.now() - startedAt });
    return NextResponse.json(data, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    InfraMonitor.recordRouteHit({ route: "/api/jobs", status: 500, durationMs: Date.now() - startedAt });
    console.error("[API Jobs GET Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch jobs" },
      { status: 500, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    // Restrict all job creation & posting to platform leadership (Founder & Co-Founder)
    await FounderAuthorizationService.assertJobsAdmin(req);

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
