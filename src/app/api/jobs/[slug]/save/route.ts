import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { NO_STORE_CACHE_HEADERS, isJobPublicDetailVisible } from "@/lib/services/jobCacheService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !session.userId) {
      return NextResponse.json({ error: "Unauthorized: Sign in required to save jobs" }, { status: 401 });
    }

    const { slug } = await params;
    const job = await db.job.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      select: { id: true, status: true, deletedAt: true },
    });

    if (!job || !isJobPublicDetailVisible(job)) {
      return NextResponse.json({ error: "Job not found" }, { status: 404, headers: NO_STORE_CACHE_HEADERS });
    }

    const result = await JobService.toggleSaveJob(session.userId, job.id);
    return NextResponse.json(result, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    console.error("[API Save Job Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to save job" },
      { status: 500, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
