import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const jobTargets = await db.jobTarget.findMany({
      where: { userId: session.userId },
      include: {
        gapAnalyses: {
          include: { jobDescription: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const gapAnalyses = await db.gapAnalysis.findMany({
      where: { userId: session.userId },
      include: { jobDescription: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      jobTargets,
      gapAnalyses,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load job gaps" }, { status: 500 });
  }
}
