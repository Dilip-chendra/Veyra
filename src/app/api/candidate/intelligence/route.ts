import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { CandidateIntelligenceService } from "@/lib/services/candidateIntelligenceService";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const intelligence = await CandidateIntelligenceService.getCandidateIntelligenceSummary(session.userId);

    const jobTargets = await db.jobTarget.findMany({
      where: { userId: session.userId, isActive: true },
      include: { gapAnalyses: true },
    });

    const recentDrills = await db.drillAttempt.findMany({
      where: { userId: session.userId },
      include: { drill: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    });

    return NextResponse.json({
      success: true,
      intelligence,
      jobTargets,
      recentDrills,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load candidate intelligence" }, { status: 500 });
  }
}
