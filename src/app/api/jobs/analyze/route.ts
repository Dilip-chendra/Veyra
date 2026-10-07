import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { JobDescriptionService } from "@/lib/services/jobDescriptionService";
import { AIProviderRouter } from "@/lib/services/aiProviderRouter";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    await RateLimitService.assertRateLimit(
      `job_an:${session.userId}`,
      10,
      600,
      "Too many job analysis requests. Please wait a few minutes."
    );

    const { rawText, jobUrl, title, company, durationMinutes = 30, style = "PROFESSIONAL", difficulty = "ADAPTIVE" } = await req.json();

    const targetUrl = (jobUrl && jobUrl.trim()) || (rawText && (rawText.trim().startsWith("http://") || rawText.trim().startsWith("https://")) ? rawText.trim() : null);

    let effectiveRawText = rawText;
    let scrapedWithFirecrawl = false;

    if (targetUrl) {
      try {
        console.log(`[JobAnalyze] Scraping job description via Firecrawl: ${targetUrl}`);
        effectiveRawText = await AIProviderRouter.scrapeUrlWithFirecrawl(targetUrl);
        scrapedWithFirecrawl = true;
      } catch (scrapeErr: any) {
        console.warn(`[JobAnalyze] Firecrawl scrape failed, using fallback: ${scrapeErr.message}`);
        if (!effectiveRawText || effectiveRawText === targetUrl) {
          return NextResponse.json({ error: `Failed to scrape job URL: ${scrapeErr.message}` }, { status: 422 });
        }
      }
    }

    if (!effectiveRawText || !effectiveRawText.trim()) {
      return NextResponse.json({ error: "Job description text or valid URL is required" }, { status: 400 });
    }

    const parsed = JobDescriptionService.parseJobDescription(effectiveRawText, title, company);
    const blueprint = JobDescriptionService.generateBlueprint(parsed, durationMinutes, style as any, difficulty as any);

    const jd = await db.jobDescription.create({
      data: {
        userId: session.userId,
        orgId: session.orgId || null,
        title: parsed.title,
        company: parsed.company,
        rawText: effectiveRawText,
        role: parsed.role,
        seniority: parsed.seniority,
        requiredSkills: JSON.stringify(parsed.requiredSkills),
        preferredSkills: JSON.stringify(parsed.preferredSkills),
        responsibilities: JSON.stringify(parsed.responsibilities),
        technicalCompetencies: JSON.stringify(parsed.technicalCompetencies),
        behavioralCompetencies: JSON.stringify(parsed.behavioralCompetencies),
      },
    });

    let gapAnalysis = null;
    try {
      const { GapAnalysisService } = await import("@/lib/services/gapAnalysisService");
      gapAnalysis = await GapAnalysisService.analyzeCandidateForJob(session.userId, jd.id);
    } catch (gapErr: any) {
      console.warn("[JobAnalyze] Non-blocking gap analysis error:", gapErr.message);
    }

    return NextResponse.json({
      success: true,
      jobDescriptionId: jd.id,
      scraped: scrapedWithFirecrawl,
      parsed,
      blueprint,
      gapAnalysis,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to process job description" }, { status: 500 });
  }
}
