import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { IndexNowService } from "@/lib/services/indexNowService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    // Only authorized leadership can trigger bulk IndexNow pings
    await FounderAuthorizationService.assertJobsAdmin(req);

    const body = await req.json().catch(() => ({}));
    const urls: string[] = Array.isArray(body.urls) && body.urls.length > 0
      ? body.urls
      : [
          "https://veyrai.world",
          "https://veyrai.world/ai-mock-interview",
          "https://veyrai.world/resume-intelligence",
          "https://veyrai.world/jobs",
          "https://veyrai.world/students",
          "https://veyrai.world/business",
          "https://veyrai.world/white-label",
          "https://veyrai.world/developers",
          "https://veyrai.world/pricing",
          "https://veyrai.world/tools",
          "https://veyrai.world/faq",
          "https://veyrai.world/about",
          "https://veyrai.world/contact",
          "https://veyrai.world/ai-interview",
        ];

    const result = await IndexNowService.submitUrls(urls);
    return NextResponse.json(result, { status: result.success ? 200 : result.status || 500 });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to submit URLs to IndexNow" },
      { status }
    );
  }
}
