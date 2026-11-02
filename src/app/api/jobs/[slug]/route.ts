import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await getSessionFromRequest(req);
    const userId = session?.userId || null;

    const data = await JobService.getJobBySlug(slug, userId);
    if (!data) {
      return NextResponse.json({ error: "Job listing not found" }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error("[API Job Detail Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to fetch job" }, { status: 500 });
  }
}
