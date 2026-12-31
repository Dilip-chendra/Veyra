import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import { EvaluationService } from "@/lib/services/evaluationService";
import { TrainingEngine } from "@/lib/services/trainingEngine";
import { CandidateIntelligenceService } from "@/lib/services/candidateIntelligenceService";
import { InterviewStateMachine } from "@/lib/services/interviewStateMachine";
import { isFounderActor } from "@/lib/services/tenantAccessService";
import { aggregateIntegrityFromEvents } from "@/lib/integrity/textTurnValidator";

export const runtime = "nodejs";

/**
 * Stage 2 Decoupled Evaluation Endpoint (Node/Next.js parity with Cloudflare Edge):
 * Idempotently generates or returns InterviewReport + TrainingPlan for a concluded interview.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;
  const force = req.nextUrl.searchParams.get("force") === "true";

  try {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      include: {
        questions: { include: { answers: true }, orderBy: { order: "asc" } },
        turns: { orderBy: { sequence: "asc" } },
        claims: true,
        project: true,
        report: true,
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    if (!AuthorizationService.canAccessInterview(session, interview)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (interview.report) {
      let preComm: Record<string, any> = {};
      let preProb: Record<string, any> = {};
      try { preComm = JSON.parse(interview.report.communicationObservations || "{}"); } catch {}
      try { preProb = JSON.parse(interview.report.problemSolvingObservations || "{}"); } catch {}
      const isPending =
        preComm?.assessmentStatus === "ASSESSMENT_PENDING_REVIEW" ||
        Boolean(preComm?.fallbackActivated) ||
        preProb?.rubricScores?.overallScore === null;
      const isReviewerOrAdmin =
        session.role === "ADMIN" || session.role === "EMPLOYER" || isFounderActor(session);

      if (!force || (!isPending && !isReviewerOrAdmin)) {
        const existingPlan = await db.trainingPlan.findFirst({
          where: { interviewId: interview.id },
          select: { id: true },
        });
        return NextResponse.json({
          success: true,
          evaluationStatus: "READY",
          reportId: interview.report.id,
          trainingPlanId: existingPlan?.id || null,
          cached: true,
          lockedFinalized: !isPending,
        });
      }
    }

    const history: {
      questionId?: string;
      responseId?: string;
      role: "interviewer" | "candidate";
      speaker: string;
      text: string;
      timestampSeconds: number;
    }[] = [];

    for (const q of interview.questions) {
      history.push({
        questionId: q.id,
        role: "interviewer",
        speaker: "Interviewer",
        text: q.questionText,
        timestampSeconds: 0,
      });
      for (const a of q.answers) {
        history.push({
          responseId: a.id,
          role: "candidate",
          speaker: "Candidate",
          text: a.transcriptText,
          timestampSeconds: a.durationSeconds,
        });
      }
    }

    if (history.filter((h) => h.role === "candidate").length === 0 && interview.turns.length > 0) {
      for (const t of interview.turns) {
        if (t.candidateTranscript) {
          history.push({
            responseId: t.id,
            role: "candidate",
            speaker: "Candidate",
            text: t.candidateTranscript,
            timestampSeconds: Math.max(0, t.sequence * 30),
          });
        }
      }
    }

    const codeEvents = await db.interviewEvent.findMany({
      where: { interviewId: interview.id, eventType: "CODE_EXECUTED" },
      orderBy: { timestamp: "desc" },
    });

    const codeArtifacts = codeEvents
      .map((ev) => {
        try {
          const payload = JSON.parse(ev.payload || "{}");
          return {
            code: payload.code || "",
            language: payload.language || "python",
            testResults: payload.testResults || [],
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean) as { code: string; language: string; testResults?: any[] }[];

    let parsedBlueprint: any = null;
    try {
      if (interview.blueprint) parsedBlueprint = JSON.parse(interview.blueprint);
    } catch {}

    const reportData = await EvaluationService.evaluateInterviewWithAI({
      assessmentId: interview.id,
      role: interview.role,
      interviewType: interview.interviewType,
      durationMinutes: interview.durationMinutes,
      history,
      claims: interview.claims.map((c) => ({
        claimText: c.claimText,
        status: c.status,
        evidenceNotes: c.evidenceNotes,
      })),
      codeArtifacts,
      whiteboardState: parsedBlueprint?.whiteboardState || null,
      projectContext: {
        project: interview.project,
      },
    });

    const integrityFlags = await db.interviewEvent.findMany({
      where: {
        interviewId: interview.id,
        OR: [
          { eventType: { startsWith: "INTEGRITY_" } },
          { eventType: "CONCURRENT_SESSION_DETECTED" },
        ],
      },
      orderBy: { timestamp: "asc" },
    });

    const resolvedIntegrityAudit = aggregateIntegrityFromEvents({
      eventRows: integrityFlags as any[],
      bp: parsedBlueprint || {},
      insufficientEvidence: reportData.assessmentStatus === "INCOMPLETE_INSUFFICIENT_EVIDENCE",
    });
    reportData.integrityAudit = resolvedIntegrityAudit;

    if (integrityFlags.length > 0) {
      reportData.communication = {
        ...reportData.communication,
        integrityFlags: Math.max(integrityFlags.length, resolvedIntegrityAudit.events.length),
        integrityObservation: `${Math.max(integrityFlags.length, resolvedIntegrityAudit.events.length)} integrity signal(s) logged (${resolvedIntegrityAudit.integrityClassificationLabel}). Integrity signals alone do not establish policy violations.`,
      } as any;
    }

    const commPayload = JSON.stringify({
      ...reportData.communication,
      integrityAudit: reportData.integrityAudit,
      evidenceSufficiency: reportData.evidenceSufficiency,
      assessmentStatus: reportData.assessmentStatus,
      rubricVersion: reportData.rubricVersion,
      evaluationSource: reportData.evaluationSource,
      evaluationProvider: reportData.evaluationProvider,
      evaluationModel: reportData.evaluationModel,
      evaluationTimestamp: reportData.evaluationTimestamp,
      fallbackActivated: reportData.fallbackActivated,
      fallbackLabel: reportData.fallbackLabel,
    });

    const probPayload = JSON.stringify({
      ...reportData.problemSolving,
      rubricScores: reportData.rubricScores,
      evidenceSufficiency: reportData.evidenceSufficiency,
      assessmentStatus: reportData.assessmentStatus,
      competenciesDetailed: reportData.competenciesDetailed,
      strengths: reportData.strengths,
      scoreConfidence: reportData.scoreConfidence,
      assessmentCoverage: reportData.assessmentCoverage,
      rubricCategory: reportData.rubricCategory,
      questionsAskedCount: reportData.questionsAskedCount,
      questionsAnsweredCount: reportData.questionsAnsweredCount,
      technicalTasksCompleted: reportData.technicalTasksCompleted,
      validationIssues: reportData.validationIssues,
    });

    const report = await db.interviewReport.upsert({
      where: { interviewId: interview.id },
      update: {
        overallSummary: reportData.overallSummary,
        technicalEvidence: JSON.stringify(reportData.technicalEvidence),
        gaps: JSON.stringify(reportData.gaps),
        communicationObservations: commPayload,
        problemSolvingObservations: probPayload,
        projectDepthObservations: JSON.stringify({
          ...reportData.projectDepth,
          projectEvaluation: reportData.projectEvaluation,
        }),
        behavioralObservations: JSON.stringify(reportData.behavioral),
        questionBreakdown: JSON.stringify(reportData.questionBreakdown),
        recommendations: JSON.stringify(reportData.recommendations),
        methodology: reportData.methodology,
        limitations: reportData.limitations,
      },
      create: {
        interviewId: interview.id,
        overallSummary: reportData.overallSummary,
        technicalEvidence: JSON.stringify(reportData.technicalEvidence),
        gaps: JSON.stringify(reportData.gaps),
        communicationObservations: commPayload,
        problemSolvingObservations: probPayload,
        projectDepthObservations: JSON.stringify({
          ...reportData.projectDepth,
          projectEvaluation: reportData.projectEvaluation,
        }),
        behavioralObservations: JSON.stringify(reportData.behavioral),
        questionBreakdown: JSON.stringify(reportData.questionBreakdown),
        recommendations: JSON.stringify(reportData.recommendations),
        methodology: reportData.methodology,
        limitations: reportData.limitations,
      },
    });

    let plan = await db.trainingPlan.findFirst({
      where: { interviewId: interview.id },
    });

    if (!plan) {
      const trainingData = TrainingEngine.generateTrainingPlan(interview.role, reportData.gaps);
      plan = await db.trainingPlan.create({
        data: {
          userId: interview.userId,
          interviewId: interview.id,
          title: trainingData.title,
          summary: trainingData.summary,
          targetGaps: JSON.stringify(trainingData.targetGaps),
          status: "ACTIVE",
        },
      });
      for (const ex of trainingData.exercises) {
        await db.trainingExercise.create({
          data: {
            trainingPlanId: plan.id,
            title: ex.title,
            exerciseType: ex.exerciseType,
            content: ex.content,
          },
        });
      }
    }

    if (interview.status !== "COMPLETED") {
      await InterviewStateMachine.transition(interview.id, "COMPLETED", {
        completedBy: session.userId,
        trigger: "EVALUATION_FINALIZE",
      }).catch(() => {});
    }

    await CandidateIntelligenceService.recordInterviewOutcome(interview.id).catch(() => {});

    return NextResponse.json({
      success: true,
      evaluationStatus: "READY",
      reportId: report.id,
      trainingPlanId: plan.id,
      report: reportData,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate evaluation scorecard" }, { status: 500 });
  }
}
