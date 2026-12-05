import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";
import { NO_STORE_CACHE_HEADERS } from "@/lib/services/jobCacheService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await getSessionFromRequest(req);
    const userId = session?.userId || null;

    const data = await JobService.getJobBySlug(slug, userId);
    if (!data?.job) {
      return NextResponse.json(
        { error: "Job listing not found" },
        { status: 404, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    return NextResponse.json(data, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    console.error("[API Job Detail Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch job" },
      { status: 500, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
