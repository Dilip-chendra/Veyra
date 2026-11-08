import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  try {
    await RateLimitService.assertRateLimit(
      `report_fetch:${session.userId}`,
      20,
      300,
      "Report access rate limit reached. Please wait a moment."
    );
  } catch (rateErr: any) {
    return NextResponse.json({ error: rateErr.message }, { status: 429 });
  }

  try {
    const interview = await db.interview.findUnique({
      where: { id },
      include: {
        report: true,
        project: true,
        trainingPlans: { include: { exercises: true } },
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // Strict Tenant Isolation: Candidate owns interview, or employer belongs to same organization, or ADMIN
    if (!AuthorizationService.canAccessInterview(session, interview)) {
      return NextResponse.json({ error: "Forbidden: You cannot access another candidate's report" }, { status: 403 });
    }

    let projectEvaluation = null;
    let integrityAudit = null;
    let rubricScores = null;
    let evidenceSufficiency = null;
    let assessmentStatus = null;

    if (interview.report) {
      try {
        const depth = JSON.parse(interview.report.projectDepthObservations || "{}");
        if (depth.projectEvaluation) projectEvaluation = depth.projectEvaluation;
      } catch {}

      try {
        const prob = JSON.parse(interview.report.problemSolvingObservations || "{}");
        if (prob.rubricScores) rubricScores = prob.rubricScores;
        if (prob.evidenceSufficiency) evidenceSufficiency = prob.evidenceSufficiency;
      } catch {}

      try {
        const comm = JSON.parse(interview.report.communicationObservations || "{}");
        if (comm.integrityAudit) integrityAudit = comm.integrityAudit;
        if (comm.evidenceSufficiency && !evidenceSufficiency) evidenceSufficiency = comm.evidenceSufficiency;
        if (comm.assessmentStatus) assessmentStatus = comm.assessmentStatus;
      } catch {}
    }

    if (!integrityAudit) {
      try {
        if ((interview as any).integritySummary) {
          integrityAudit = JSON.parse((interview as any).integritySummary);
        } else if (interview.blueprint) {
          const bp = JSON.parse(interview.blueprint);
          if (bp.integritySummary) integrityAudit = bp.integritySummary;
        }
      } catch {}
    }

    return NextResponse.json({
      interview,
      report: interview.report
        ? {
            ...interview.report,
            projectEvaluation,
            integrityAudit,
            rubricScores,
            evidenceSufficiency,
            assessmentStatus,
          }
        : null,
      trainingPlan: interview.trainingPlans[0] || null,
      viewerRole: session.role,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch report data" }, { status: 500 });
  }
}
