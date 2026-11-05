import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { ReferralPassService } from "@/lib/services/referralPassService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "ALL";
    const search = searchParams.get("search") || undefined;
    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || 20;

    const data = await ReferralPassService.getAdminRequests({ status, search, page, limit });
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Founder authorization failed." }, { status });
  }
}
