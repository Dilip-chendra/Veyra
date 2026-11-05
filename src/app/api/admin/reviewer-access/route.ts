import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { ReviewerAccessService } from "@/lib/services/reviewerAccessService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);
    const record = await ReviewerAccessService.getReviewerAccessRecord();
    return NextResponse.json({
      success: true,
      reviewerGrant: record,
    });
  } catch (err: any) {
    const status = err.statusCode || 500;
    return NextResponse.json({ error: err.message || "Failed to fetch reviewer grant record" }, { status });
  }
}
