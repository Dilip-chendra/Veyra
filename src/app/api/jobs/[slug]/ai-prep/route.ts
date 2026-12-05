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
    const plan = await JobService.getJobPreparationPlan(slug);

    if (!plan) {
      return NextResponse.json(
        { error: "Job preparation plan not available" },
        { status: 404, headers: NO_STORE_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ...plan,
        isAuthenticated: Boolean(session?.userId),
        user: session ? { name: session.name, email: session.email } : null,
      },
      { headers: NO_STORE_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error("[API Job AI-Prep Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to generate preparation plan" },
      { status: 500, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
