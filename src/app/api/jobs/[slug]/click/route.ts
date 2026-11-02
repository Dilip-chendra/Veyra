import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    await JobService.recordApplyClick(slug);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to record click" }, { status: 500 });
  }
}
