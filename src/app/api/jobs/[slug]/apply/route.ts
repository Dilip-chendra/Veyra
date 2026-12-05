import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  NO_STORE_CACHE_HEADERS,
  isJobAcceptingApplications,
  isJobPublicDetailVisible,
} from "@/lib/services/jobCacheService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !session.userId) {
      return NextResponse.json({ error: "Unauthorized: Sign in required to track applications" }, { status: 401 });
    }

    const { slug } = await params;
    const job = await db.job.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      select: { id: true, status: true, deletedAt: true, applicationDeadline: true },
    });

    if (!job || !isJobPublicDetailVisible(job)) {
      return NextResponse.json({ error: "Job not found" }, { status: 404, headers: NO_STORE_CACHE_HEADERS });
    }

    if (!isJobAcceptingApplications(job)) {
      return NextResponse.json(
        { error: `Applications are not currently accepted (status: ${job.status}).` },
        { status: 409, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = await JobService.trackApplication(session.userId, job.id, {
      status: body.status || "APPLIED",
      notes: body.notes,
      method: body.method || "EXTERNAL_TRACKED",
    });

    return NextResponse.json({ success: true, application: result }, { headers: NO_STORE_CACHE_HEADERS });
  } catch (error: any) {
    console.error("[API Apply Job Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update application" },
      { status: 500, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
