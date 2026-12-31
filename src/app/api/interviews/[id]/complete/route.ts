import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import { EvaluationService } from "@/lib/services/evaluationService";
import { TrainingEngine } from "@/lib/services/trainingEngine";
import { AIProviderRouter } from "@/lib/services/aiProviderRouter";
import { CandidateIntelligenceService } from "@/lib/services/candidateIntelligenceService";
import { AudioIsolationService } from "@/lib/services/audioIsolationService";
import { InterviewStateMachine } from "@/lib/services/interviewStateMachine";
import { recordLiveAnalyticsEventPrisma } from "@/lib/analytics/liveAnalyticsLedger";
import { validateActiveInterviewState, aggregateIntegrityFromEvents } from "@/lib/integrity/textTurnValidator";
import {
  checkOrgQuotaAndRecordInterview,
  isSchemaNotMigratedError,
} from "@/lib/services/organizationProvisioningService";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;
  const body: any = await req.json().catch(() => ({}));

  try {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      include: {
        questions: { include: { answers: true }, orderBy: { order: "asc" } },
        claims: true,
        project: true,
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // Strict Tenant Isolation: Candidate owns interview, or employer belongs to same organization, or ADMIN
    if (!AuthorizationService.canAccessInterview(session, interview)) {
      return NextResponse.json({ error: "Forbidden: You cannot complete another candidate's interview session" }, { status: 403 });
    }

    let bpPre: Record<string, any> = {};
    try {
      if (interview.blueprint) bpPre = JSON.parse(interview.blueprint);
    } catch {}

    if (interview.status === "COMPLETED") {
      const existingRep = await db.interviewReport.findUnique({
        where: { interviewId: interview.id },
        select: { id: true },
      });
      const existingPlan = await db.trainingPlan.findFirst({
        where: { interviewId: interview.id },
        select: { id: true },
      });
      return NextResponse.json({
        success: true,
        interviewId: interview.id,
        status: "COMPLETED",
        idempotentReplay: true,
        reportId: existingRep?.id || null,
        trainingPlanId: existingPlan?.id || null,
      });
    }

    const activeStateCheck = validateActiveInterviewState(interview as any, bpPre, { allowExpired: true });
    if (!activeStateCheck.allowed) {
      return NextResponse.json(
        { error: activeStateCheck.error || "Interview session must be started before completing.", code: activeStateCheck.code },
        { status: activeStateCheck.statusCode }
      );
    }

    // Build history
    const history: {
      questionId?: string;
      responseId?: string;
      role: "interviewer" | "candidate";
      speaker: string;
      text: string;
      timestampSeconds: number;
    }[] = [];

    const allQuestionTexts = interview.questions.map((q) => q.questionText);
    for (const q of interview.questions) {
      history.push({
        questionId: q.id,
        role: "interviewer",
        speaker: "Interviewer",
        text: q.questionText,
        timestampSeconds: 0,
      });
      const filteredAnswers = AudioIsolationService.auditAnswersForSelfEcho(
        allQuestionTexts,
        q.answers
      ).cleanItems;
      for (const a of filteredAnswers) {
        history.push({
          responseId: a.id,
          role: "candidate",
          speaker: "Candidate",
          text: a.transcriptText,
          timestampSeconds: a.durationSeconds,
        });
      }
    }

    // Query any code execution events during the session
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

    let parsedProjectIntelligence: any = null;
    try {
      if ((interview as any).projectIntelligence) {
        parsedProjectIntelligence = JSON.parse((interview as any).projectIntelligence);
      } else if (parsedBlueprint?.projectIntelligence) {
        parsedProjectIntelligence = parsedBlueprint.projectIntelligence;
      }
    } catch {}

    let parsedIntegritySummary: any = null;
    try {
      if ((interview as any).integritySummary) {
        parsedIntegritySummary = JSON.parse((interview as any).integritySummary);
      } else if (parsedBlueprint?.integritySummary) {
        parsedIntegritySummary = parsedBlueprint.integritySummary;
      }
    } catch {}

    const effectiveWhiteboardState =
      (body?.whiteboardState && Array.isArray(body.whiteboardState.nodes) ? body.whiteboardState : null) ||
      parsedBlueprint?.whiteboardState ||
      parsedBlueprint?.roundState?.whiteboardState ||
      null;

    if (body?.latestCodeState?.code && codeArtifacts.length === 0) {
      codeArtifacts.push({
        code: String(body.latestCodeState.code),
        language: String(body.latestCodeState.language || "python"),
        testResults: body.latestCodeState.lastRunSummary
          ? [{ testName: "Latest Editor Verification", passed: Number(body.latestCodeState.exitCode ?? 1) === 0, expected: "", actual: String(body.latestCodeState.lastRunSummary) }]
          : [],
      });
    }

    // Generate AI-first evidence-backed report with strict citation verification & transparent fallback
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
      whiteboardState: effectiveWhiteboardState,
      projectContext: {
        project: interview.project,
        projectIntelligence: parsedProjectIntelligence,
        integritySummary: parsedIntegritySummary,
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
      bp: bpPre,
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

    // Save InterviewReport
    const report = await db.interviewReport.upsert({
      where: { interviewId: interview.id },
      update: {
        overallSummary: reportData.overallSummary,
        technicalEvidence: JSON.stringify(reportData.technicalEvidence),
        gaps: JSON.stringify(reportData.gaps),
        communicationObservations: JSON.stringify({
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
        }),
        problemSolvingObservations: JSON.stringify({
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
        }),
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
        communicationObservations: JSON.stringify({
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
        }),
        problemSolvingObservations: JSON.stringify({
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
        }),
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

    // Generate and save Training Plan (Idempotent: do not duplicate if already generated)
    let plan = await db.trainingPlan.findFirst({
      where: { interviewId: interview.id },
    });

    if (!plan) {
      const trainingData = TrainingEngine.generateTrainingPlan(interview.role, reportData.gaps);
      plan = await db.trainingPlan.create({
        data: {
          userId: session.userId,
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

    // Update interview status to COMPLETED via server-authoritative state machine
    const wasAlreadyCompleted = interview.status === "COMPLETED";
    await InterviewStateMachine.transition(interview.id, "COMPLETED", {
      completedBy: session.userId,
      trigger: "EXPLICIT_COMPLETION",
    });

    if (!wasAlreadyCompleted && interview.orgId) {
      try {
        await checkOrgQuotaAndRecordInterview({
          orgId: interview.orgId,
          stage: "COMPLETED",
        });
      } catch (orgUsageErr: any) {
        if (!isSchemaNotMigratedError(orgUsageErr)) {
          console.warn("[Interview Complete] Non-fatal org usage tracking warning:", orgUsageErr?.message);
        }
      }
    }

    // Record outcome in Candidate Intelligence graph (weaknesses, strengths, readiness scores, micro-drills)
    try {
      await CandidateIntelligenceService.recordInterviewOutcome(interview.id);
    } catch (intelErr: any) {
      console.warn("[Interview Complete] Failed to record candidate intelligence outcome:", intelErr.message);
    }

    // Qualify referral reward if candidate has activated (phone verified + completed first interview)
    try {
      const { ReferralService } = await import("@/lib/services/referralService");
      await ReferralService.checkAndQualifyReferral(session.userId);
    } catch {}

    // Track Partner Affiliate product activity
    try {
      const { PartnerReferralService } = await import("@/lib/services/partnerReferralService");
      const completedCount = await db.interview.count({
        where: { userId: session.userId, status: "COMPLETED" },
      });
      if (completedCount <= 1) {
        await PartnerReferralService.trackProductActivity({
          userId: session.userId,
          eventType: "FIRST_INTERVIEW_COMPLETED",
          eventReference: interview.id,
          metadata: { role: interview.role },
        });
      }
      await PartnerReferralService.trackProductActivity({
        userId: session.userId,
        eventType: "INTERVIEW_COMPLETED",
        eventReference: interview.id,
        metadata: { role: interview.role },
      });
    } catch {}

    // Send transactional completion email via Resend
    let emailSent = false;
    let emailId: string | null = null;
    const user = await db.user.findUnique({ where: { id: session.userId } });
    const targetEmail = user?.email || session.email;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:3000";

    if (process.env.RESEND_API_KEY && targetEmail) {
      try {
        console.log(`[Interview Complete] Sending scorecard email to ${targetEmail} via Resend...`);
        
        emailId = await AIProviderRouter.sendTransactionalEmail({
          to: targetEmail,
          subject: `Veyrai Interview Scorecard: ${interview.role}`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #0f172a; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
              <div style="border-bottom: 2px solid #6366f1; padding-bottom: 16px; margin-bottom: 20px;">
                <h1 style="color: #4f46e5; margin: 0; font-size: 24px;">Veyrai Interview Completed</h1>
                <p style="color: #64748b; margin: 4px 0 0 0; font-size: 14px;">Real-Time Architectural Assessment Report</p>
              </div>

              <p style="font-size: 16px; line-height: 1.5;">Hi ${user?.name || "Candidate"},</p>
              <p style="font-size: 15px; line-height: 1.5;">Your technical evaluation for the <strong>${interview.role}</strong> position has concluded and your comprehensive scorecard is ready.</p>

              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
                <h3 style="margin-top: 0; color: #1e293b; font-size: 16px;">Executive Evaluation Summary</h3>
                <p style="color: #334155; font-size: 14px; line-height: 1.6; margin-bottom: 12px;">${reportData.overallSummary}</p>
                <div style="display: flex; gap: 16px; font-size: 13px; color: #64748b;">
                  <div><strong>Identified Gaps:</strong> ${reportData.gaps.length}</div>
                  <div><strong>Action Items:</strong> ${reportData.recommendations.length}</div>
                </div>
              </div>

              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/interviews/${interview.id}/report" style="background-color: #4f46e5; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; display: inline-block;">View Full Scorecard & Training Plan</a>
              </div>

              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
              <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">
                Generated by Veyrai Autonomous Interviewer Platform • Powered by AI Router
              </p>
            </div>
          `,
        });
        emailSent = true;
      } catch (emailErr: any) {
        console.warn("[Interview Complete] Resend notification failed:", emailErr.message);
      }
    }

    // Log events
    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "INTERVIEW_COMPLETED",
        payload: JSON.stringify({ completedAt: new Date().toISOString(), emailSent, emailId }),
      },
    });

    // Privacy Governance: Redact any Cartesia Managed Agent external call recordings/transcripts on completion
    try {
      const { EnvConfig } = await import("@/lib/config/env");
      if (EnvConfig.isCartesiaRecordingRedactOnComplete()) {
        const agentSessionEvents = await db.interviewEvent.findMany({
          where: {
            interviewId: interview.id,
            eventType: { in: ["CARTESIA_CALL_STARTED", "CARTESIA_CALL_COMPLETED", "CANDIDATE_FINISHED_SPEAKING"] },
          },
          select: { payload: true },
        });
        const callIds = new Set<string>();
        for (const ev of agentSessionEvents) {
          try {
            const p = JSON.parse(ev.payload || "{}");
            if (p.callId && typeof p.callId === "string") callIds.add(p.callId);
          } catch {}
        }
        if (callIds.size > 0) {
          const { CartesiaManagedAgentProvider } = await import("@/lib/providers/cartesiaManagedAgentProvider");
          for (const cid of callIds) {
            const redaction = await CartesiaManagedAgentProvider.redactAndDeleteAgentCall(cid);
            await db.interviewEvent.create({
              data: {
                interviewId: interview.id,
                eventType: "CARTESIA_CALL_REDACTED",
                payload: JSON.stringify(redaction),
              },
            }).catch(() => {});
          }
        }
      }
    } catch {}

    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "REPORT_GENERATED",
        payload: JSON.stringify({ reportId: report.id, planId: plan.id }),
      },
    });

    if (!String(session.email || "").toLowerCase().endsWith("@example.test")) {
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "INTERVIEW_COMPLETION",
        entityId: interview.id,
        userId: session.userId,
      }).catch(() => {});
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "FIRST_QUALIFYING_INTERVIEW",
        entityId: session.userId,
        userId: session.userId,
      }).catch(() => {});
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "USER_ACTIVITY",
        entityId: session.userId,
        userId: session.userId,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      reportId: report.id,
      report: reportData,
      trainingPlanId: plan.id,
      emailSent,
      emailId,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to complete interview" }, { status: 500 });
  }
}
