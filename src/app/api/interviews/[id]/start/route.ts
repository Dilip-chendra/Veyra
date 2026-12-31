import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import { InterviewStateMachine } from "@/lib/services/interviewStateMachine";
import { InterviewerPersonaRegistry } from "@/lib/services/interviewerPersonaRegistry";
import { generatePersonalizedGreeting } from "@/lib/services/questionDistributionService";
import { resolveIntegrityModeConfig } from "@/lib/integrity/assessmentIntegrityModes";
import { readSessionIntegrityState } from "@/lib/integrity/textTurnValidator";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;

  try {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      include: {
        stages: { orderBy: { order: "asc" } },
        questions: { orderBy: { order: "asc" } },
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    if (!AuthorizationService.canAccessInterview(session, interview)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 1. Session Eligibility: Completed, Abandoned, or Aborted sessions cannot be started
    if (
      interview.status === "COMPLETED" ||
      interview.status === "ABANDONED" ||
      interview.status === "ABORTED"
    ) {
      return NextResponse.json(
        { error: `Assessment cannot be started: session is in terminal state '${interview.status}'.` },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const {
      startOperationId,
      mode = "CONTROLLED",
      consents = {},
    } = body;

    const parsedBp = JSON.parse(interview.blueprint || "{}");

    // Persona Resolution
    const activePersonaHint =
      parsedBp.interviewerName || parsedBp.interviewerGender || interview.title;
    const persona = InterviewerPersonaRegistry.getPersona(activePersonaHint);
    const interviewerGender = persona.gender;
    const interviewerName = persona.displayName;

    const defaultInitialQuestion =
      parsedBp.initialQuestion ||
      generatePersonalizedGreeting({
        candidateName: session.name || undefined,
        role: interview.role,
        interviewType: interview.interviewType,
        interviewerName,
        skills: Array.isArray(parsedBp.candidateContext?.technicalDomains)
          ? parsedBp.candidateContext.technicalDomains
          : undefined,
        projectName: parsedBp.candidateContext?.projectName || undefined,
        sessionSalt: interview.id,
      }).greeting;

    // 2. Idempotency Check:
    // If the interview is already in ACTIVE_INTERVIEW or IN_PROGRESS, or if this startOperationId matches
    const isAlreadyActive =
      interview.status === "ACTIVE_INTERVIEW" ||
      interview.status === "IN_PROGRESS" ||
      (parsedBp.startOperationId && parsedBp.startOperationId === startOperationId);

    if (isAlreadyActive && interview.startedAt) {
      const existingQuestion = interview.questions[0];
      return NextResponse.json({
        success: true,
        alreadyStarted: true,
        status: "ACTIVE_INTERVIEW",
        startedAt: interview.startedAt.toISOString(),
        questionId: existingQuestion ? existingQuestion.id : "init_q1",
        questionText: existingQuestion ? existingQuestion.questionText : defaultInitialQuestion,
        interviewerGender,
        interviewerName,
        mode: parsedBp.assessmentMode || mode,
      });
    }

    // 3. Universal Mandatory Examination Protocol: Consent Validation
    // Mandatory for ALL assessment types, job roles, and candidate tiers without exception
    if (!consents.identityCertified || !consents.rulesAcknowledged) {
      return NextResponse.json(
        {
          error:
            "Mandatory examination verification required: Candidate identity certification and integrity rules acknowledgment must both be confirmed prior to entering the secure assessment.",
        },
        { status: 400 }
      );
    }

    // Coerce any legacy or requested standard mode to CONTROLLED & resolve unified Integrity Mode
    const effectiveMode = (mode === "STANDARD" ? "CONTROLLED" : mode) || "CONTROLLED";
    const resolvedModeCfg = resolveIntegrityModeConfig({
      integrityMode: body.integrityMode ?? parsedBp.integrityMode,
      policyTier: parsedBp.policyTier,
      proctoringMode: effectiveMode,
      blueprint: parsedBp,
    });
    const prevIntState = readSessionIntegrityState(parsedBp);

    // 4. Server-Authoritative State Transitions
    // Log transition sequence: STARTING_ASSESSMENT -> INITIALIZING_MONITORING -> INITIALIZING_INTERVIEW -> ACTIVE_INTERVIEW
    const now = new Date();
    const opId = startOperationId || `start_op_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`;

    const updatedBlueprint = {
      ...parsedBp,
      startOperationId: opId,
      integrityMode: resolvedModeCfg.mode,
      assessmentMode: effectiveMode,
      policyTier: parsedBp.policyTier === "STANDARD" ? "CONTROLLED" : (parsedBp.policyTier || resolvedModeCfg.mappedPolicyTier),
      allowTextMode: resolvedModeCfg.allowTextMode,
      requireCamera: resolvedModeCfg.requireCamera,
      requireScreenShare: resolvedModeCfg.requireScreenShare,
      secureAssessmentMode: resolvedModeCfg.mode !== "PRACTICE",
      consentStatus: {
        identityCertified: Boolean(consents.identityCertified),
        rulesAcknowledged: Boolean(consents.rulesAcknowledged),
        cameraConsent: Boolean(consents.cameraConsent),
        micConsent: Boolean(consents.micConsent),
        screenShareConsent: Boolean(consents.screenShareConsent),
      },
      consentTimestamp: now.toISOString(),
      actualStartTimestamp: now.toISOString(),
      monitoringInitialized: true,
      sessionIntegrityState: {
        ...prevIntState,
        activeQuestionId: interview.questions[0]?.id || prevIntState.activeQuestionId || null,
        lastQuestionIssuedAtMs: now.getTime(),
      },
    };

    // Ensure Stage 1 exists
    let firstStage = interview.stages[0];
    if (!firstStage) {
      firstStage = await db.interviewStage.create({
        data: {
          interviewId: interview.id,
          name: "Introduction & Technical Background",
          order: 1,
          targetMinutes: 5,
          status: "ACTIVE",
          summary: "Initial technical project dive and architectural trade-off discussion.",
        },
      });
    }

    // Ensure Question 1 exists exactly once
    let firstQuestion = interview.questions[0];
    if (!firstQuestion) {
      firstQuestion = await db.interviewQuestion.create({
        data: {
          interviewId: interview.id,
          stageId: firstStage.id,
          objective: "Assess background ownership, architectural clarity, and engineering decision trade-offs.",
          questionText: defaultInitialQuestion,
          difficulty: "MEDIUM",
          order: 1,
          expectedEvidence: JSON.stringify([
            "System architecture description",
            "Technical trade-offs and rationale",
            "Individual contribution scope",
          ]),
        },
      });
    }
    updatedBlueprint.sessionIntegrityState.activeQuestionId = firstQuestion.id;

    // Execute atomic update to ACTIVE_INTERVIEW
    await db.interview.update({
      where: { id: interview.id },
      data: {
        status: "ACTIVE_INTERVIEW",
        startedAt: interview.startedAt || now,
        blueprint: JSON.stringify(updatedBlueprint),
      },
    });

    // Record audit event
    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "ASSESSMENT_STARTED",
        payload: JSON.stringify({
          operationId: opId,
          mode: effectiveMode,
          consents: updatedBlueprint.consentStatus,
          timestamp: now.toISOString(),
          firstQuestionId: firstQuestion.id,
        }),
      },
    }).catch((e) => console.warn("[StartRoute] Audit log warning:", e.message));

    return NextResponse.json({
      success: true,
      status: "ACTIVE_INTERVIEW",
      startedAt: (interview.startedAt || now).toISOString(),
      questionId: firstQuestion.id,
      questionText: firstQuestion.questionText,
      interviewerGender,
      interviewerName,
      mode: effectiveMode,
      integrityMode: resolvedModeCfg.mode,
      modeDisclosure: resolvedModeCfg.studentDisclosure,
      limitationsDisclosure: resolvedModeCfg.limitationsDisclosure,
      policyConfig: resolvedModeCfg,
    });
  } catch (error: any) {
    console.error("[StartRoute] Critical start transaction failure:", error);
    return NextResponse.json(
      { error: "Failed to initialize examination session: " + (error?.message || "Internal server error") },
      { status: 500 }
    );
  }
}
