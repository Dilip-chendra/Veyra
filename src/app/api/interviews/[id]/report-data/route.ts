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
        user: { select: { name: true, email: true } },
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // Strict Tenant Isolation: Candidate owns interview, or active authorized org member, or ADMIN
    if (!(await AuthorizationService.canAccessInterviewStrict(session, interview as any))) {
      return NextResponse.json({ error: "Forbidden: You cannot access another candidate's report" }, { status: 403 });
    }

    let projectEvaluation = null;
    let integrityAudit = null;
    let rubricScores = null;
    let evidenceSufficiency = null;
    let assessmentStatus = null;
    let evalMeta: Record<string, any> = {};

    if (interview.report) {
      try {
        const depth = JSON.parse(interview.report.projectDepthObservations || "{}");
        if (depth.projectEvaluation) projectEvaluation = depth.projectEvaluation;
      } catch {}

      try {
        const prob = JSON.parse(interview.report.problemSolvingObservations || "{}");
        if (prob.rubricScores) rubricScores = prob.rubricScores;
        if (prob.evidenceSufficiency) evidenceSufficiency = prob.evidenceSufficiency;
        if (prob.competenciesDetailed) evalMeta.competenciesDetailed = prob.competenciesDetailed;
        if (prob.strengths) evalMeta.strengths = prob.strengths;
        if (prob.scoreConfidence) evalMeta.scoreConfidence = prob.scoreConfidence;
        if (prob.assessmentCoverage !== undefined) evalMeta.assessmentCoverage = prob.assessmentCoverage;
        if (prob.rubricCategory) evalMeta.rubricCategory = prob.rubricCategory;
        if (prob.questionsAskedCount !== undefined) evalMeta.questionsAskedCount = prob.questionsAskedCount;
        if (prob.questionsAnsweredCount !== undefined) evalMeta.questionsAnsweredCount = prob.questionsAnsweredCount;
        if (prob.technicalTasksCompleted !== undefined) evalMeta.technicalTasksCompleted = prob.technicalTasksCompleted;
        if (prob.validationIssues) evalMeta.validationIssues = prob.validationIssues;
      } catch {}

      try {
        const comm = JSON.parse(interview.report.communicationObservations || "{}");
        if (comm.integrityAudit) integrityAudit = comm.integrityAudit;
        if (comm.evidenceSufficiency && !evidenceSufficiency) evidenceSufficiency = comm.evidenceSufficiency;
        if (comm.assessmentStatus) assessmentStatus = comm.assessmentStatus;
        if (comm.rubricVersion) evalMeta.rubricVersion = comm.rubricVersion;
        if (comm.evaluationSource) evalMeta.evaluationSource = comm.evaluationSource;
        if (comm.evaluationProvider) evalMeta.evaluationProvider = comm.evaluationProvider;
        if (comm.evaluationModel) evalMeta.evaluationModel = comm.evaluationModel;
        if (comm.evaluationTimestamp) evalMeta.evaluationTimestamp = comm.evaluationTimestamp;
        if (comm.fallbackActivated !== undefined) evalMeta.fallbackActivated = comm.fallbackActivated;
        if (comm.fallbackLabel) evalMeta.fallbackLabel = comm.fallbackLabel;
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

    const orgRow = interview.orgId
      ? await db.organization
          .findUnique({
            where: { id: interview.orgId },
            select: {
              name: true,
              slug: true,
              displayName: true,
              logoUrl: true,
              primaryColor: true,
              secondaryColor: true,
            },
          })
          .catch(() => null)
      : null;

    const organizationBrand = orgRow
      ? {
          displayName: orgRow.displayName || orgRow.name,
          slug: orgRow.slug,
          logoUrl: orgRow.logoUrl ?? null,
          primaryColor: orgRow.primaryColor || "#D4AF37",
          secondaryColor: orgRow.secondaryColor || "#4F46E5",
        }
      : null;

    const rawCandEmail = String((interview as any).user?.email || "");
    const eParts = rawCandEmail.split("@");
    const maskedEmail = eParts.length === 2 && eParts[0] && eParts[1] ? `${eParts[0].charAt(0)}••••@${eParts[1]}` : null;

    return NextResponse.json({
      interview,
      candidateSummary: {
        name: (interview as any).user?.name || "Candidate",
        maskedEmail,
      },
      report: interview.report
        ? {
            ...interview.report,
            ...evalMeta,
            projectEvaluation,
            integrityAudit,
            rubricScores,
            evidenceSufficiency,
            assessmentStatus,
          }
        : null,
      trainingPlan: interview.trainingPlans[0] || null,
      viewerRole: session.role,
      organizationBrand,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch report data" }, { status: 500 });
  }
}
