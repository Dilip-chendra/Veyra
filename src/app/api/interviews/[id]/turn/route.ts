import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService, AuthorizationError } from "@/lib/auth/authorization";
import { ProjectDefenseService } from "@/lib/services/projectDefenseService";
import { ConversationUnderstandingService } from "@/lib/services/conversationUnderstandingService";
import { InterviewStrategyEngine } from "@/lib/services/interviewStrategyEngine";
import { ConversationalResponseGenerator } from "@/lib/services/conversationalResponseGenerator";
import { BehaviorController } from "@/lib/services/behaviorController";
import { InterviewStateMachine } from "@/lib/services/interviewStateMachine";
import { QuestionAnswerMappingService } from "@/lib/services/questionAnswerMappingService";
import { UniversalAssessmentGuard } from "@/lib/services/universalAssessmentGuard";
import { InterviewTurnResponse } from "@/types";
import { InfraMonitor } from "@/lib/observability/infraMonitor";
import {
  detectNaturalLanguageRoundSwitch,
  getRoundDisplayName,
  hydrateRoundStateFromBlueprint,
  sanitizeInterviewerSpokenText,
} from "@/lib/services/interviewRoundService";
import { analyzeSystemDesignTopology } from "@/lib/services/systemDesignTopologyService";
import { orchestrateRoundTransitionWithAI } from "@/lib/services/adaptiveQuestionOrchestrator";
import { resolveIntegrityModeConfig } from "@/lib/integrity/assessmentIntegrityModes";
import {
  analyzeServerTextTurnSignals,
  buildDynamicVerificationDirective,
  readSessionIntegrityState,
  validateActiveInterviewState,
  validateTurnSequenceAndReplay,
} from "@/lib/integrity/textTurnValidator";
import {
  analyzeVoiceEvidenceSignals,
  appendWhiteboardHistory,
  auditWhiteboardVsExplanation,
  buildCodeModificationProbe,
} from "@/lib/integrity/sharedIntegrityEngine";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  try {
    await RateLimitService.assertRateLimit(
      `iv_turn:${session.userId}`,
      30,
      60,
      "You are speaking too quickly. Please pause a moment before your next response."
    );
  } catch (rateErr: any) {
    return NextResponse.json({ error: rateErr.message }, { status: 429 });
  }

  try {
    const body = await req.json();
    const rawAnswer = (body.candidateAnswer || body.transcript || "").trim();
    if (!rawAnswer || rawAnswer.length === 0) {
      return NextResponse.json(
        { error: "Candidate answer cannot be empty or silence. Candidate response cannot be empty or silence." },
        { status: 400 }
      );
    }
    const { PromptProtectionService } = await import("@/lib/services/promptProtectionService");
    const { sanitized: candidateAnswer } = PromptProtectionService.sanitizeUntrustedInput(rawAnswer);
    const elapsedSeconds = typeof body.elapsedSeconds === "number" ? Math.max(0, body.elapsedSeconds) : 0;
    const codeState = body.codeState;
    const whiteboardState = body.whiteboardState;
    const clientInterviewerGender = body.interviewerGender;
    const clientInterviewerName = body.interviewerName;
    const pasteIntegrity = body.pasteIntegrity;

    // Load interview with full relational context
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      include: {
        stages: { orderBy: { order: "asc" } },
        questions: { include: { answers: true }, orderBy: { order: "asc" } },
        claims: true,
        resume: true,
        project: { include: { repositories: true } },
        jobDescription: true,
        events: {
          where: { eventType: "MEMORY_UPDATED" },
          orderBy: { timestamp: "desc" },
          take: 1,
        },
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // Tenant / Organization Access Control
    try {
      AuthorizationService.assertInterviewAccess(session, interview);
    } catch (authErr: any) {
      if (authErr instanceof AuthorizationError) {
        return NextResponse.json({ error: authErr.message }, { status: authErr.statusCode });
      }
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Auto-recover stale state if session was interrupted or left in transient state
    const currentStatus = await InterviewStateMachine.recoverStaleState(interview.id);
    interview.status = currentStatus;

    // Centralized Universal Mandatory Examination Security Protocol Guard
    const activeCheck = UniversalAssessmentGuard.assertSessionActive(interview);
    if (!activeCheck.allowed) {
      return NextResponse.json({ error: activeCheck.error }, { status: 400 });
    }

    // Acoustic Echo Protection Gate: Discard input that duplicates interviewer question
    const activeQuestionObj = interview.questions[interview.questions.length - 1];
    const latestQuestionForEchoCheck = activeQuestionObj?.questionText || "";
    const { AudioIsolationService } = await import("@/lib/services/audioIsolationService");
    if (latestQuestionForEchoCheck && AudioIsolationService.isAcousticEcho(rawAnswer, [latestQuestionForEchoCheck])) {
      return NextResponse.json(
        {
          error: "Acoustic feedback detected: candidate response duplicates interviewer question. (Acoustic echo detected: candidate answer duplicates interviewer question)",
          isAcousticBleed: true,
        },
        { status: 400 }
      );
    }

    // Server-authoritative transition to PROCESSING_INPUT
    let transitionResult = await InterviewStateMachine.transition(
      interview.id,
      "PROCESSING_INPUT",
      { elapsedSeconds }
    );
    if (!transitionResult.success) {
      // Self-heal: recover state to WAITING_FOR_INPUT and retry to avoid freezing the interview
      await db.interview.update({
        where: { id: interview.id },
        data: { status: "WAITING_FOR_INPUT" },
      }).catch(() => {});
      transitionResult = await InterviewStateMachine.transition(
        interview.id,
        "PROCESSING_INPUT",
        { elapsedSeconds, recovered: true }
      );
    }

    // Parse Blueprint and active persona
    const { InterviewerPersonaRegistry } = await import("@/lib/services/interviewerPersonaRegistry");
    let interviewerGender: "female" | "male" = "female";
    let interviewerName = "Elena Rostova";
    let initialQuestionText = "Welcome to our session. To start, give me a concise overview of your background and the most architecturally challenging project you've owned recently.";
    let parsedBpObj: Record<string, any> = {};
    try {
      parsedBpObj = JSON.parse(interview.blueprint || "{}");
      const activePersonaHint = clientInterviewerName || clientInterviewerGender || parsedBpObj.interviewerName || parsedBpObj.interviewerGender || interview.title;
      const persona = InterviewerPersonaRegistry.getPersona(activePersonaHint);
      interviewerGender = persona.gender;
      interviewerName = persona.displayName;
      if (parsedBpObj.initialQuestion) initialQuestionText = parsedBpObj.initialQuestion;
    } catch {}

    const nodeRoundState = hydrateRoundStateFromBlueprint(
      interview.interviewType,
      interview.role,
      interview.difficulty,
      parsedBpObj
    );
    const detectedSwitch = detectNaturalLanguageRoundSwitch(
      candidateAnswer,
      nodeRoundState.activeMode,
      nodeRoundState.previousRound
    );
    if (detectedSwitch) {
      const switchTransition = await orchestrateRoundTransitionWithAI({
        interviewType: interview.interviewType,
        role: interview.role,
        difficulty: interview.difficulty,
        blueprint: parsedBpObj,
        targetRoundRaw: detectedSwitch.targetRound,
        source: "voice_turn",
        focusArea: detectedSwitch.focusArea,
        difficultyOverride: detectedSwitch.difficultyOverride,
        candidateRequestReason: detectedSwitch.reason,
        forceNewProblem: detectedSwitch.forceNewProblem,
        currentCodeState: codeState
          ? {
              problemId: body.codeState?.problemId,
              language: codeState.language,
              code: codeState.code,
              lastRunSummary: codeState.testResults,
            }
          : undefined,
        currentWhiteboardState: body.whiteboardState || undefined,
        context: {
          interviewId: interview.id,
          userId: interview.userId,
          orgId: interview.orgId || null,
          role: interview.role,
          interviewType: interview.interviewType,
          difficulty: interview.difficulty,
          interviewerName,
          previousQuestions: interview.questions.map((q) => q.questionText),
        },
        deps: { env: process.env as Record<string, string | undefined> },
      });
      if (switchTransition.ok) {
        await db.interview.update({
          where: { id: interview.id },
          data: { status: "WAITING_FOR_INPUT", blueprint: JSON.stringify(switchTransition.updatedBlueprint) },
        }).catch(() => {});
      }
      const safeSwitchPrompt = sanitizeInterviewerSpokenText(switchTransition.authoritativeSpokenPrompt);
      return NextResponse.json(
        {
          ok: switchTransition.ok,
          error: switchTransition.error,
          code: switchTransition.code,
          speaker: interviewerName,
          question: safeSwitchPrompt,
          objective: switchTransition.ok ? `Switch to ${getRoundDisplayName(switchTransition.activeMode)}` : "Round policy enforcement",
          difficulty: interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty || "MEDIUM",
          followUpReason: switchTransition.ok ? "Requested round transition" : "Round generation or policy restriction",
          expectedEvidence: [],
          behavior: {
            state: switchTransition.ok ? "QUESTIONING" : "CLARIFYING",
            emotion: switchTransition.ok ? "attentive" : "thoughtful",
            gaze: "CANDIDATE",
            gesture: "open_hand",
          },
          isStageTransition: Boolean(switchTransition.ok),
          isComplete: false,
          shouldSwitchMode: switchTransition.ok ? switchTransition.activeMode : null,
          activeMode: switchTransition.activeMode,
          roundState: switchTransition.roundState,
          codingProblem: switchTransition.codingProblem,
          systemDesignProblem: switchTransition.systemDesignProblem,
          generationMeta: switchTransition.generationMeta,
          blockedByPolicy: Boolean(switchTransition.blockedByPolicy),
        },
        { status: switchTransition.ok ? 200 : switchTransition.status || 503 }
      );
    }

    // Ensure Question 1 exists in DB so history and repeat requests always have context
    if (interview.questions.length === 0) {
      const firstStage = interview.stages[0];
      const seededQ = await db.interviewQuestion.create({
        data: {
          interviewId: interview.id,
          stageId: firstStage?.id || null,
          objective: "initial_introduction_and_background",
          questionText: initialQuestionText,
          difficulty: "EASY",
          followUpReason: "Initial welcome question",
          expectedEvidence: JSON.stringify(["Technical background", "Candidate introduction"]),
          order: 1,
        },
      });
      interview.questions.push({ ...seededQ, answers: [] } as any);
    }

    // Retrieve previous conversation turns from ConversationTurn table
    const existingTurns = await db.conversationTurn.findMany({
      where: { interviewId: interview.id },
      orderBy: { sequence: "asc" },
    });

    // Authoritative server clock, Integrity Mode & Turn Sequence / Replay Protection
    const modeCfg = resolveIntegrityModeConfig({
      integrityMode: parsedBpObj?.integrityMode,
      policyTier: parsedBpObj?.policyTier,
      proctoringMode: parsedBpObj?.assessmentMode || parsedBpObj?.proctoringMode,
      blueprint: parsedBpObj,
    });
    const serverStateCheck = validateActiveInterviewState(interview as any, parsedBpObj);
    if (!serverStateCheck.allowed) {
      return NextResponse.json(
        { error: serverStateCheck.error || "Session is not active", code: serverStateCheck.code },
        { status: serverStateCheck.statusCode }
      );
    }

    const seqCheck = validateTurnSequenceAndReplay({
      qRows: interview.questions.map((q) => ({ id: q.id, questionText: q.questionText, order: q.order })),
      turnRows: existingTurns.map((t) => ({
        sequence: t.sequence,
        candidateTranscript: t.candidateTranscript,
        activeQuestionId: t.activeQuestionId,
      })),
      bp: parsedBpObj,
      candidateAnswer,
      suppliedQuestionId: typeof body.questionId === "string" ? body.questionId : null,
      turnId: typeof body.turnId === "string" ? body.turnId : null,
      idempotencyKey: req.headers.get("x-idempotency-key") || (typeof body.idempotencyKey === "string" ? body.idempotencyKey : null),
      requireStrictQuestionId: false,
    });
    if (!seqCheck.ok) {
      if (seqCheck.replayAttempt) {
        const curIntState = readSessionIntegrityState(parsedBpObj);
        parsedBpObj.sessionIntegrityState = {
          ...curIntState,
          replayAttemptCount: curIntState.replayAttemptCount + 1,
        };
        await db.interview.update({
          where: { id: interview.id },
          data: { blueprint: JSON.stringify(parsedBpObj) },
        }).catch(() => {});
        await db.interviewEvent.create({
          data: {
            interviewId: interview.id,
            eventType: "INTEGRITY_REPLAY_ATTEMPT",
            payload: JSON.stringify({
              eventType: "REPLAY_ATTEMPT",
              reason: seqCheck.code,
              severity: "HIGH",
              context: seqCheck.error,
              timestamp: Date.now(),
            }),
          },
        }).catch(() => {});
      }
      return NextResponse.json(
        {
          error: seqCheck.error,
          code: seqCheck.code,
          activeQuestionId: seqCheck.activeQuestionId,
        },
        { status: seqCheck.statusCode }
      );
    }

    const startedAtMs = interview.startedAt ? new Date(interview.startedAt).getTime() : Date.now();
    const serverSignals = analyzeServerTextTurnSignals({
      candidateAnswer,
      bp: parsedBpObj,
      startedAtMs,
      nowMs: Date.now(),
      integrityMode: modeCfg.mode,
      clientSignals: {
        pasteDetected: Boolean(pasteIntegrity?.detected || body.integritySignals?.pasteDetected),
        bulkInsertionDelta: Number(body.integritySignals?.bulkInsertionDelta || 0),
        editingDurationMs: Number(body.integritySignals?.editingDurationMs || pasteIntegrity?.editingDurationMs || 0),
        focusShiftsDuringDraft: Number(body.integritySignals?.focusShiftsDuringDraft || 0),
        inputMethod: body.integritySignals?.inputMethod || body.inputMethod,
        accessibilityToolActive: Boolean(body.integritySignals?.accessibilityToolActive),
      },
    });

    const dynamicVerif = buildDynamicVerificationDirective({
      candidateAnswer,
      integrityMode: modeCfg.mode,
      role: interview.role,
      turnNumber: existingTurns.length + 1,
      activeQuestionText: (interview.questions[interview.questions.length - 1]?.questionText) || initialQuestionText,
      resumeText: interview.resume?.rawText || parsedBpObj?.resumeSummary || null,
      claimedTopics: interview.claims.map((c) => c.claimText),
    });

    // On Turn 1: Finalize credit consumption and record device trial usage
    // (Prevents free trial from being burned if candidate exited at the camera/preflight check)
    // Founder account demonstrations are strictly exempt from credit consumption
    const founderEmail = (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
    const sessionEmailNorm = (session.email || "").trim().toLowerCase();
    const isLeadershipSession =
      sessionEmailNorm === founderEmail ||
      Boolean(await db.user.findFirst({ where: { id: session.userId, email: founderEmail } }).catch(() => null));

    if (existingTurns.length === 0 && !isLeadershipSession) {
      try {
        const { EntitlementService } = await import("@/lib/services/entitlementService");
        const { TrialEligibilityService } = await import("@/lib/services/trialEligibilityService");
        const { DeviceService } = await import("@/lib/services/deviceService");
        const deviceContext = DeviceService.extractDeviceContext(req);

        let targetCredit = await db.interviewEntitlement.findFirst({
          where: {
            userId: session.userId,
            interviewSessionId: interview.id,
            status: "RESERVED",
          },
        });

        if (!targetCredit) {
          targetCredit = await db.interviewEntitlement.findFirst({
            where: {
              userId: session.userId,
              status: "AVAILABLE",
            },
            orderBy: { createdAt: "asc" },
          });
        }

        if (targetCredit) {
          await EntitlementService.consumeCredit(targetCredit.id, interview.id);
          if (targetCredit.source === "FREE" || targetCredit.source === "PROMO" || targetCredit.source === "REFERRAL") {
            await TrialEligibilityService.recordTrialConsumption({
              userId: session.userId,
              installationId: deviceContext.installationId,
              interviewSessionId: interview.id,
              req,
            }).catch(() => {});
          }
        }
      } catch (turn1EntErr: any) {
        console.warn("[Turn Route] Turn 1 entitlement finalization warning:", turn1EntErr.message);
      }
    }

    // Build chronological conversation history
    const history: { role: string; speaker: string; text: string }[] = [];
    if (existingTurns.length > 0) {
      for (const t of existingTurns) {
        history.push({
          role: "candidate",
          speaker: "Candidate",
          text: t.candidateTranscript,
        });
        history.push({
          role: "interviewer",
          speaker: interviewerName,
          text: t.assistantResponse,
        });
      }
    } else {
      for (const q of interview.questions) {
        history.push({
          role: "interviewer",
          speaker: interviewerName,
          text: q.questionText,
        });
        for (const a of q.answers) {
          history.push({
            role: "candidate",
            speaker: "Candidate",
            text: a.transcriptText,
          });
        }
      }
    }

    // Load candidate profile, fallback project, fallback resume, and claims
    const candidateProfile = await db.candidateProfile.findUnique({
      where: { userId: interview.userId },
    });

    let effectiveProject = interview.project;
    if (!effectiveProject) {
      effectiveProject = await db.project.findFirst({
        where: { userId: interview.userId },
        include: { repositories: true },
        orderBy: { createdAt: "desc" },
      });
    }

    let effectiveResume = interview.resume;
    if (!effectiveResume) {
      effectiveResume = await db.resume.findFirst({
        where: { userId: interview.userId },
        orderBy: { createdAt: "desc" },
      });
    }

    const candidateClaims = await db.candidateClaim.findMany({
      where: {
        OR: [
          { interviewId: interview.id },
          { userId: interview.userId },
        ],
      },
      take: 10,
    });

    let technicalDomains: string[] = [];
    try {
      technicalDomains = JSON.parse(candidateProfile?.technicalDomains || "[]");
    } catch {}

    let blueprintMemory: any = null;
    let blueprintGaps: any = null;
    try {
      const parsedBp = JSON.parse(interview.blueprint || "{}");
      blueprintMemory = parsedBp.candidateMemory;
      blueprintGaps = parsedBp.gapAnalysis;
    } catch {}

    const richCandidateProfile = {
      targetRole: interview.role || candidateProfile?.targetRole || "Senior Full Stack Engineer",
      experienceLevel: candidateProfile?.experienceLevel || "Senior",
      technicalDomains,
      targetCompanies: candidateProfile?.targetCompanies || "",
      interviewGoals: candidateProfile?.interviewGoals || "",
      githubHandle: candidateProfile?.githubHandle || "",
      projectName: effectiveProject?.name || "",
      projectTechStack: effectiveProject?.techStack || "[]",
      projectArchitecture: effectiveProject?.architectureSummary || "",
      claims: candidateClaims.map(c => c.claimText),
      recurringWeaknesses: (blueprintMemory?.recurringWeaknesses as string[]) || [],
      establishedStrengths: (blueprintMemory?.establishedStrengths as string[]) || [],
      gapObjectives: (blueprintGaps?.probeObjectives as string[]) || [],
    };

    // Parse Project Defense items if project / repository is attached
    let projectDefenseItems: any[] = [];
    if (effectiveProject) {
      let techStack: string[] = [];
      try {
        techStack = JSON.parse(effectiveProject.techStack || "[]");
      } catch {}

      const repo = effectiveProject.repositories?.[0];
      const repoAnalysis = repo
        ? {
            owner: repo.owner,
            repoName: repo.repoName,
            description: effectiveProject.description,
            stars: 0,
            languages: JSON.parse(repo.languages || "{}"),
            primaryLanguage: Object.keys(JSON.parse(repo.languages || "{}"))[0] || "TypeScript",
            tree: [],
            readme: repo.readmeContent || "",
            architectureSummary: effectiveProject.architectureSummary || repo.structureSummary,
            dependencySummary: JSON.parse(repo.dependencySummary || "{}"),
            detectedFrameworks: techStack,
            testSuitesFound: [],
            defenseQuestions: [],
          }
        : null;

      let extractedDetails: any = null;
      try {
        if ((effectiveProject as any).extractedDetails) {
          extractedDetails = JSON.parse((effectiveProject as any).extractedDetails);
        } else if ((effectiveProject as any).claims) {
          const parsedClaims = JSON.parse((effectiveProject as any).claims);
          if (parsedClaims && typeof parsedClaims === "object" && !Array.isArray(parsedClaims)) {
            extractedDetails = parsedClaims;
          }
        }
      } catch {}

      projectDefenseItems = ProjectDefenseService.generateDefensePlan(
        effectiveProject.name,
        repoAnalysis,
        techStack,
        null,
        extractedDetails
      );
    }

    // Active technical question in play
    const lastQuestionObj = interview.questions[interview.questions.length - 1];
    const activeQuestionText = lastQuestionObj?.questionText || initialQuestionText;

    // Pick next unasked progressive defense level question
    const askedQuestionTexts = interview.questions.map((q) => q.questionText.toLowerCase());
    const nextDefenseItem = projectDefenseItems.find((p) => {
      const topicLower = p.topic.toLowerCase();
      const conceptLower = p.targetedFileOrConcept.toLowerCase();
      return !askedQuestionTexts.some((q) => q.includes(topicLower) || q.includes(conceptLower));
    });

    const totalDurationSeconds = Math.max(300, (interview.durationMinutes || 45) * 60);
    const timeRemainingSeconds = Math.max(0, totalDurationSeconds - elapsedSeconds);

    const turnStartTime = Date.now();

    // ── STEP 1: CONVERSATION UNDERSTANDING ─────────────────────────────────
    const understanding = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: candidateAnswer,
      conversationHistory: history,
      candidateProfile: richCandidateProfile,
      currentQuestion: activeQuestionText,
      interviewType: interview.role,
    });

    // ── STEP 2: INTERVIEW STRATEGY DECISION ────────────────────────────────
    let integritySummaryObj: any = null;
    try {
      if (interview.blueprint) {
        const bp = JSON.parse(interview.blueprint);
        integritySummaryObj = bp.integritySummary || null;
      }
    } catch {}

    const integrityAnomalyNoted = Boolean(
      (integritySummaryObj && (
        (integritySummaryObj.phoneDetections && integritySummaryObj.phoneDetections > 0) ||
        (integritySummaryObj.readingGlancesCount && integritySummaryObj.readingGlancesCount > 0) ||
        (integritySummaryObj.blockedPastesCount && integritySummaryObj.blockedPastesCount > 0) ||
        (integritySummaryObj.pastesRecorded && integritySummaryObj.pastesRecorded > 0)
      )) ||
      (pasteIntegrity && pasteIntegrity.detected)
    );

    const strategyDecision = InterviewStrategyEngine.decideNextStep(
      understanding,
      activeQuestionText,
      existingTurns.length,
      timeRemainingSeconds,
      {
        integrityAnomalyNoted,
        readingGlanceObserved: Boolean(integritySummaryObj?.readingGlancesCount && integritySummaryObj.readingGlancesCount > 0),
        pasteObserved: Boolean(pasteIntegrity?.detected || (integritySummaryObj?.pastesRecorded && integritySummaryObj.pastesRecorded > 0)),
      }
    );

    // Build compact sanitized live workspace digest for coding & system design awareness
    const wbGraph = whiteboardState?.nodes?.length
      ? whiteboardState
      : parsedBpObj?.roundState?.whiteboardState || parsedBpObj?.whiteboardState;
    const wbTopology = wbGraph?.nodes?.length
      ? analyzeSystemDesignTopology(
          wbGraph.nodes.map((n: any) => ({
            id: String(n?.id || ""),
            type: String(n?.type || "component"),
            label: String(n?.data?.label || n?.label || n?.type || "node"),
            config: n?.config,
          })),
          Array.isArray(wbGraph.edges)
            ? wbGraph.edges.map((e: any) => ({
                id: String(e?.id || ""),
                from: String(e?.from || e?.source || ""),
                to: String(e?.to || e?.target || ""),
                label: e?.label ? String(e.label) : undefined,
              }))
            : [],
          wbGraph.lastSimulation === "10x_load" || wbGraph.lastSimulation === "outage_failover"
            ? wbGraph.lastSimulation
            : "baseline"
        )
      : null;

    const codingDigest = codeState?.code
      ? PromptProtectionService.sanitizeUntrustedInput(
          `Problem=${nodeRoundState.codingProblem?.title || "Coding Task"} | Lang=${codeState.language || "python"} | CodeExcerpt=${String(codeState.code).slice(0, 750)} | LastRun=${String(codeState.testResults || codeState.lastRunSummary || "")}${codeState.compilerError ? ` | Error=${String(codeState.compilerError).slice(0, 200)}` : ""}`
        ).sanitized
      : undefined;

    const wbAuditNode = auditWhiteboardVsExplanation(candidateAnswer, wbTopology, existingTurns.length + 1);
    const codeProbeNode = codeState?.code
      ? buildCodeModificationProbe({
          code: String(codeState.code),
          language: String(codeState.language || "python"),
          problemTitle: nodeRoundState.codingProblem?.title,
          compilerError: codeState.compilerError ? String(codeState.compilerError) : null,
        })
      : null;
    const voiceSignalsNode = analyzeVoiceEvidenceSignals({
      integrityMode: modeCfg.mode,
      inputMethod: body.integritySignals?.inputMethod || body.inputMethod,
      micVerified: typeof body.integritySignals?.micVerified === "boolean" ? body.integritySignals.micVerified : undefined,
      turnCount: existingTurns.length + 1,
    });
    const combinedDirectiveNode = [
      dynamicVerif.probeDirective,
      wbAuditNode.freshScenarioPrompt || "",
      codeProbeNode?.prompt || "",
    ]
      .filter(Boolean)
      .join(" ");

    // ── STEP 3: CONVERSATIONAL RESPONSE GENERATION ─────────────────────────
    const genResult = await ConversationalResponseGenerator.generateResponse({
      candidateTranscript: candidateAnswer,
      understandingResult: understanding,
      strategyDecision: combinedDirectiveNode
        ? {
            ...strategyDecision,
            directive: `${strategyDecision.directive || ""}\nDynamic Verification Focus (${dynamicVerif.detectedConcepts.join(", ") || "concept check"}): ${combinedDirectiveNode}`.trim(),
          }
        : strategyDecision,
      currentQuestion: activeQuestionText,
      role: interview.role,
      interviewerName,
      interviewerTitle: interviewerGender === "male" ? "Senior Engineering Director" : "VP of Engineering & Principal Technical Architect",
      interviewerGender,
      resumeText: effectiveResume?.rawText || undefined,
      projectInfo: nextDefenseItem
        ? `[${nextDefenseItem.levelName}] Progressive Question: "${nextDefenseItem.question}". Target Evidence: ${nextDefenseItem.expectedEvidence.join(", ")}`
        : effectiveProject
        ? `${effectiveProject.name}: ${effectiveProject.description} (Stack: ${effectiveProject.techStack})`
        : undefined,
      candidateProfile: richCandidateProfile,
      history,
      liveWorkspaceContext: {
        codingSummary: codingDigest,
        whiteboardSummary: wbTopology
          ? `${wbTopology.nodeCount} nodes (${wbTopology.aiDigest.nodeLabels.join(", ")}), ${wbTopology.edgeCount} flows (${wbTopology.aiDigest.connectionsSummary})${wbTopology.aiDigest.simulationAlerts.length ? `; alerts: ${wbTopology.aiDigest.simulationAlerts.slice(0, 3).join(" | ")}` : ""}`
          : undefined,
        supervisedMode: String(parsedBpObj?.assessmentMode || "CONTROLLED").toUpperCase() !== "PRACTICE",
      },
    });

    const turnLatencyMs = Date.now() - turnStartTime;

    // ── STEP 4: INTERVIEWER BEHAVIOR METADATA ──────────────────────────────
    const behavior = BehaviorController.computeBehavior(
      strategyDecision.behaviorMode || "QUESTIONING",
      (interview.interviewerStyle as any) || "PROFESSIONAL"
    );

    // ── STEP 5: QUESTION ADVANCEMENT DECISION ──────────────────────────────
    // Greetings, meta-questions, repeats, clarifications, and pauses MUST NOT create new InterviewQuestions
    // or advance stages. Only genuine technical answers or stage transitions do so.
    const nonAdvancingIntents = new Set([
      "greeting",
      "meta_question",
      "repeat_request",
      "pause",
      "thinking",
      "clarification",
      "question_back",
    ]);

    const nonAdvancingActions = new Set([
      "ACKNOWLEDGE_AND_CONTINUE",
      "ANSWER_META_QUESTION",
      "REPEAT_QUESTION",
      "PAUSE",
      "CLARIFY",
      "CORRECT_CONTEXT",
    ]);

    const shouldAdvanceQuestion =
      !nonAdvancingIntents.has(understanding.intent) &&
      !nonAdvancingActions.has(strategyDecision.action) &&
      (understanding.intent === "answer" ||
        understanding.intent === "knowledge_gap" ||
        understanding.shouldAdvanceInterview ||
        strategyDecision.action === "MOVE_TO_NEXT_TOPIC" ||
        strategyDecision.action === "SCAFFOLD_OR_PIVOT" ||
        strategyDecision.action === "PROBE_DEPTH" ||
        strategyDecision.action === "ASK_FOLLOW_UP");

    let stageTransitionOccurred = false;

    // ── STEP 6: PERSISTENCE & STAGE ADVANCEMENT ────────────────────────────
    if (shouldAdvanceQuestion) {
      // 1. Record candidate answer for the current technical question
      if (lastQuestionObj) {
        const utteranceCheck = QuestionAnswerMappingService.classifyUtterance(candidateAnswer);
        const isNonTechnical = !utteranceCheck.isTechnicalEvidence;

        await db.interviewAnswer.create({
          data: {
            interviewId: interview.id,
            questionId: lastQuestionObj.id,
            transcriptText: candidateAnswer,
            durationSeconds: elapsedSeconds,
            analysis: JSON.stringify({
              isTechnicalEvidence: !isNonTechnical,
              intent: utteranceCheck.interactionIntent || understanding.intent,
              classification: utteranceCheck.classification,
              correctness: isNonTechnical ? "not_applicable" : (understanding.answerCompleteness === "complete" ? "clearly_correct" : "partially_correct"),
              depth: isNonTechnical ? "none" : understanding.answerCompleteness,
              entities: isNonTechnical ? [] : understanding.entities,
              meaning: understanding.meaning,
              confidence: understanding.confidence,
            }),
          },
        });
      }

      // 2. Persist new follow-up or next technical question
      const currentStage = interview.stages[interview.currentStageIndex] || interview.stages[0];
      const newQuestion = await db.interviewQuestion.create({
        data: {
          interviewId: interview.id,
          stageId: currentStage?.id || null,
          objective: strategyDecision.action.toLowerCase(),
          questionText: genResult.spokenResponse,
          difficulty: ((interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty) || "MEDIUM") as any,
          followUpReason: strategyDecision.directive,
          expectedEvidence: JSON.stringify(understanding.entities || []),
          order: interview.questions.length + 1,
        },
      });

      // 3. Handle stage advancement transactionally if warranted
      if (strategyDecision.shouldAdvanceStage && interview.currentStageIndex < interview.stages.length - 1) {
        const prevIndex = interview.currentStageIndex;
        const nextIndex = prevIndex + 1;
        const prevStage = interview.stages[prevIndex];
        const nextStage = interview.stages[nextIndex];

        await db.$transaction([
          db.interview.update({
            where: { id: interview.id },
            data: { currentStageIndex: nextIndex },
          }),
          ...(prevStage
            ? [
                db.interviewStage.update({
                  where: { id: prevStage.id },
                  data: { status: "COMPLETED" },
                }),
              ]
            : []),
          ...(nextStage
            ? [
                db.interviewStage.update({
                  where: { id: nextStage.id },
                  data: { status: "IN_PROGRESS" },
                }),
              ]
            : []),
          db.interviewEvent.create({
            data: {
              interviewId: interview.id,
              eventType: "STAGE_TRANSITION",
              payload: JSON.stringify({
                fromStageIndex: prevIndex,
                toStageIndex: nextIndex,
                fromStageName: prevStage?.name,
                toStageName: nextStage?.name,
                timestamp: elapsedSeconds,
              }),
            },
          }),
        ]);
        stageTransitionOccurred = true;
      }

      // 4. Record any newly detected candidate claims
      if (Array.isArray(understanding.entities) && understanding.entities.length > 0) {
        for (const ent of understanding.entities) {
          if (
            typeof ent === "string" &&
            ent.trim() &&
            !interview.claims.some((c) => c.claimText.toLowerCase() === ent.toLowerCase())
          ) {
            await db.candidateClaim.create({
              data: {
                userId: session.userId,
                interviewId: interview.id,
                claimText: ent.trim(),
                domain: "INTERVIEW_DEMONSTRATION",
                source: "INTERVIEW_ANSWER",
                status: "UNTESTED",
                evidenceNotes: `Mentioned in answer at ${elapsedSeconds}s: "${candidateAnswer.slice(0, 100)}"`,
              },
            });

            await db.interviewEvent.create({
              data: {
                interviewId: interview.id,
                eventType: "CLAIM_DETECTED",
                payload: JSON.stringify({ claimText: ent.trim(), timestamp: elapsedSeconds }),
              },
            });
          }
        }
      }

      await db.interviewEvent.create({
        data: {
          interviewId: interview.id,
          eventType: "QUESTION_GENERATED",
          payload: JSON.stringify({
            questionId: newQuestion.id,
            objective: strategyDecision.action.toLowerCase(),
            speaker: interviewerName,
          }),
        },
      });
    }

    const latestQuestionId =
      shouldAdvanceQuestion && interview.questions.length > 0
        ? (await db.interviewQuestion.findFirst({
            where: { interviewId: interview.id },
            orderBy: { order: "desc" },
            select: { id: true },
          }))?.id || lastQuestionObj?.id || null
        : lastQuestionObj?.id || null;

    for (const sig of [...serverSignals.emittedSignals, ...voiceSignalsNode.emittedSignals]) {
      await db.interviewEvent.create({
        data: {
          interviewId: interview.id,
          eventType: `INTEGRITY_${sig.eventType}`,
          payload: JSON.stringify({
            eventType: sig.eventType,
            reason: sig.eventType,
            severity: sig.severity,
            context: sig.description,
            timestamp: Date.now(),
            sequence: existingTurns.length + 1,
            ...sig.metadata,
          }),
        },
      }).catch(() => {});
    }

    const updatedIntState = readSessionIntegrityState(parsedBpObj);
    parsedBpObj.sessionIntegrityState = {
      ...updatedIntState,
      activeQuestionId: latestQuestionId,
      lastQuestionIssuedAtMs: Date.now(),
      processedTurnIds: seqCheck.effectiveTurnKey
        ? [...updatedIntState.processedTurnIds, seqCheck.effectiveTurnKey].slice(-64)
        : updatedIntState.processedTurnIds,
      recentAnswerFingerprints: lastQuestionObj?.id
        ? [
            ...updatedIntState.recentAnswerFingerprints,
            {
              qId: lastQuestionObj.id,
              hash: seqCheck.answerHash,
              latencyMs: serverSignals.serverTurnLatencyMs,
              ts: Date.now(),
            },
          ].slice(-24)
        : updatedIntState.recentAnswerFingerprints,
      rapidTurnCount: serverSignals.emittedSignals.some((s) => s.eventType === "RAPID_HIGH_VOLUME_RESPONSE")
        ? updatedIntState.rapidTurnCount + 1
        : 0,
      bulkInsertionCount:
        updatedIntState.bulkInsertionCount +
        (serverSignals.emittedSignals.some((s) => s.eventType === "BULK_TEXT_INSERTION") ? 1 : 0),
      automationCadenceCount:
        updatedIntState.automationCadenceCount +
        (serverSignals.emittedSignals.some((s) => s.eventType === "SUSPECTED_AUTOMATION_CADENCE") ? 1 : 0),
      dynamicVerificationsCompleted:
        updatedIntState.dynamicVerificationsCompleted + (dynamicVerif.detectedConcepts.length > 0 ? 1 : 0),
    };
    if (whiteboardState?.nodes) {
      parsedBpObj.whiteboardState = whiteboardState;
      parsedBpObj.whiteboardHistory = appendWhiteboardHistory(parsedBpObj.whiteboardHistory, whiteboardState);
    }
    await db.interview.update({
      where: { id: interview.id },
      data: { blueprint: JSON.stringify(parsedBpObj) },
    }).catch(() => {});

    // ── STEP 7: PERSIST EVERY UTTERANCE IN CONVERSATION TURN ───────────────
    const nextSequence = existingTurns.length + 1;
    await db.conversationTurn.create({
      data: {
        interviewId: interview.id,
        sequence: nextSequence,
        candidateTranscript: candidateAnswer,
        intent: understanding.intent,
        meaning: understanding.meaning,
        answerCompleteness: understanding.answerCompleteness,
        confidence: understanding.confidence,
        candidateQuery: understanding.candidateQuery || null,
        strategy: strategyDecision.action,
        assistantResponse: genResult.spokenResponse,
        activeQuestionId: lastQuestionObj?.id || null,
        shouldAdvanceQuestion,
        shouldAdvanceStage: Boolean(strategyDecision.shouldAdvanceStage),
        latencies: JSON.stringify({ turnElapsedSeconds: elapsedSeconds, turnLatencyMs }),
        providerUsed: "groq",
      },
    });

    // ── STEP 8: LOG AUDIT EVENTS & UPDATE STATUS ───────────────────────────
    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "CANDIDATE_FINISHED_SPEAKING",
        payload: JSON.stringify({
          answerLength: candidateAnswer.split(/\s+/).length,
          timestamp: elapsedSeconds,
          intent: understanding.intent,
        }),
      },
    });

    if (pasteIntegrity?.detected) {
      await db.interviewEvent.create({
        data: {
          interviewId: interview.id,
          eventType: "INTEGRITY_FLAG",
          payload: JSON.stringify({
            reason: "EXTERNAL_CLIPBOARD_PASTE",
            charCount: pasteIntegrity.charCount || candidateAnswer.length,
            wordCount: pasteIntegrity.wordCount || candidateAnswer.split(/\s+/).length,
            sequence: nextSequence,
            timestamp: elapsedSeconds,
          }),
        },
      });
    }

    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "ANSWER_ANALYZED",
        payload: JSON.stringify({
          understanding,
          strategy: strategyDecision,
          timestamp: elapsedSeconds,
        }),
      },
    });

    if (strategyDecision.action === "END_INTERVIEW") {
      await InterviewStateMachine.transition(interview.id, "COMPLETED", {
        reason: "END_INTERVIEW_DECISION",
        turnElapsedSeconds: elapsedSeconds,
      });
    } else {
      await InterviewStateMachine.transition(interview.id, "WAITING_FOR_INPUT", {
        turnElapsedSeconds: elapsedSeconds,
      });
    }

    // ── STEP 9: RETURN FORMATTED CLIENT TURN RESPONSE ──────────────────────
    const turnResponse: InterviewTurnResponse = {
      speaker: interviewerName,
      question: genResult.spokenResponse,
      activeQuestionId: latestQuestionId,
      integrityMode: modeCfg.mode,
      serverElapsedSeconds: serverSignals.serverElapsedSeconds,
      objective: strategyDecision.action.toLowerCase(),
      difficulty: (((interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty) || "MEDIUM") as any),
      followUpReason: strategyDecision.directive,
      expectedEvidence: understanding.entities || [],
      behavior,
      isStageTransition: stageTransitionOccurred,
      isComplete: strategyDecision.action === "END_INTERVIEW",
      timeRemainingSeconds,
      turnEvaluation: {
        correctness: understanding.answerCompleteness === "complete" ? "clearly_correct" : "incomplete",
        depth: understanding.answerCompleteness === "complete" ? "adequate" : "shallow",
        clarificationDetected: understanding.intent === "clarification",
        alternativeDesignArgued: understanding.intent === "disagreement" || understanding.intent === "correction",
        claimsDetected: understanding.entities || [],
        evidenceExtracted: understanding.entities || [],
        unresolvedGaps:
          understanding.intent === "knowledge_gap"
            ? ["Candidate identified knowledge boundary on current topic"]
            : understanding.intent === "off_topic"
            ? ["Candidate addressed background rather than question"]
            : [],
      },
    };

    InfraMonitor.recordRouteHit({
      route: "/api/interviews/[id]/turn",
      status: 200,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json(turnResponse);
  } catch (err: any) {
    InfraMonitor.recordRouteHit({
      route: "/api/interviews/[id]/turn",
      status: 500,
      durationMs: Date.now() - startedAt,
    });
    console.error("[Turn Route] Fatal error in turn handler:", err);
    await InterviewStateMachine.transition(interviewId, "WAITING_FOR_INPUT", {
      reason: "TURN_ERROR_FALLBACK",
      error: err.message,
    }).catch(() => {});
    return NextResponse.json(
      { error: err.message || "Failed to process interview turn" },
      { status: 500 }
    );
  }
}
