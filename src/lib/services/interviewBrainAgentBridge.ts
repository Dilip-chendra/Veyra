/**
 * InterviewBrainAgentBridge — Authoritative Bridge between Cartesia Managed Agents Client Tools
 * and Veyrai's InterviewBrain State, Question Ownership, Claims, and Evidence Persistence.
 *
 * Architectural Guarantee:
 * - Cartesia Managed Agents NEVER own interview progression, candidate response attribution,
 *   or evaluation scores.
 * - Every tool call from the agent passes through authenticated Veyrai session authorization
 *   and executes deterministically against PostgreSQL & InterviewBrain services.
 */

import { db } from "../db.ts";
import { AudioIsolationService } from "./audioIsolationService.ts";
import { QuestionAnswerMappingService } from "./questionAnswerMappingService.ts";
import { InterviewStateMachine } from "./interviewStateMachine.ts";
import { UniversalAssessmentGuard } from "./universalAssessmentGuard.ts";
import { InterviewerPersonaRegistry } from "./interviewerPersonaRegistry.ts";
import {
  detectNaturalLanguageRoundSwitch,
  getRoundDisplayName,
  hydrateRoundStateFromBlueprint,
  sanitizeInterviewerSpokenText,
  sanitizeRoundStateForClient,
  type CodingProblemSpec,
  type InterviewRoundState,
  type SystemDesignProblemSpec,
} from "./interviewRoundService.ts";
import {
  generateAdaptiveFollowUpTurn,
  orchestrateRoundTransitionWithAI,
} from "./adaptiveQuestionOrchestrator.ts";
import { analyzeSystemDesignTopology } from "./systemDesignTopologyService.ts";
import {
  formatLineNumberedCode,
  resolveAuthoritativeWorkspaceState,
} from "../ai/workspaceContextBridge.ts";
import {
  buildGroundedCorrectionRecoveryPrompt,
  buildSessionGroundingLedger,
  detectCandidateCorrection,
  formatRoleWithExperience,
  normalizeInterviewerRoleText,
  validateQuestionBeforeOutput,
  type SessionGroundingLedger,
} from "../ai/contextGroundingEngine.ts";

export interface AgentToolDispatchInput {
  interviewId: string;
  userId: string;
  toolName: string;
  args: Record<string, unknown>;
  elapsedSeconds?: number;
  callId?: string;
  liveContext?: {
    activeMode?: string;
    codeState?: Record<string, unknown> | null;
    whiteboardState?: Record<string, unknown> | null;
  } | null;
}

export interface AgentToolDispatchResult {
  ok: boolean;
  toolName: string;
  authoritativeSpokenPrompt?: string;
  activeQuestionId?: string | null;
  activeQuestionText?: string;
  stageName?: string;
  stageIndex?: number;
  shouldAdvanceQuestion?: boolean;
  shouldSwitchMode?: "avatar" | "coding" | "whiteboard" | "ai_collaboration" | "screen" | null;
  activeMode?: "avatar" | "coding" | "whiteboard" | "ai_collaboration" | "screen";
  roundState?: InterviewRoundState;
  codingProblem?: CodingProblemSpec | null;
  systemDesignProblem?: SystemDesignProblemSpec | null;
  isComplete?: boolean;
  blockedByPolicy?: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

export class InterviewBrainAgentBridge {
  /**
   * Executes an InterviewBrain tool call originating from a Cartesia Managed Agent session.
   */
  public static async executeToolCall(
    input: AgentToolDispatchInput
  ): Promise<AgentToolDispatchResult> {
    const interview = await db.interview.findUnique({
      where: { id: input.interviewId },
      include: {
        stages: { orderBy: { order: "asc" } },
        questions: { include: { answers: true }, orderBy: { order: "asc" } },
        claims: true,
        resume: true,
        project: { include: { repositories: true } },
        jobDescription: true,
      },
    });

    if (!interview) {
      return { ok: false, toolName: input.toolName, error: "Interview session not found." };
    }

    // Security check: Never trust any spoken/tool-supplied interview_id to switch sessions
    const suppliedExternalId =
      typeof input.args?.interview_id === "string"
        ? input.args.interview_id.trim()
        : typeof input.args?.interviewId === "string"
          ? input.args.interviewId.trim()
          : "";
    if (suppliedExternalId && suppliedExternalId !== interview.id) {
      return {
        ok: false,
        toolName: input.toolName,
        error: "Session mismatch rejected. The active interview is bound automatically.",
      };
    }

    const activeCheck = UniversalAssessmentGuard.assertSessionActive(interview);
    if (!activeCheck.allowed && input.toolName !== "get_active_interview_context") {
      return { ok: false, toolName: input.toolName, error: activeCheck.error };
    }

    const currentStage = interview.stages[interview.currentStageIndex] || interview.stages[0];
    const currentQuestion = interview.questions[interview.questions.length - 1] || null;

    let parsedBp: Record<string, unknown> = {};
    try {
      parsedBp = JSON.parse(interview.blueprint || "{}") as Record<string, unknown>;
    } catch {}

    const personaHint =
      (parsedBp.interviewerName as string) ||
      (parsedBp.interviewerGender as string) ||
      interview.title;
    const persona = InterviewerPersonaRegistry.getPersona(personaHint);
    const hydratedRoundState = hydrateRoundStateFromBlueprint(
      interview.interviewType,
      interview.role,
      interview.difficulty,
      parsedBp
    );

    const isWorkspaceReadTool = [
      "get_active_interview_context",
      "get_current_editor_code",
      "get_code_changes",
      "get_latest_execution_result",
      "get_allowed_test_results",
      "get_current_coding_problem",
      "get_system_design_graph",
      "get_architecture_changes",
      "get_interview_round",
    ].includes(input.toolName);

    if (isWorkspaceReadTool) {
      const safeRoundState = sanitizeRoundStateForClient(hydratedRoundState);
      const totalSecs = Math.max(300, (interview.durationMinutes || 30) * 60);
      const elapsed = Math.max(0, input.elapsedSeconds || 0);
      const latestExecEv = await db.interviewEvent
        .findFirst({
          where: { interviewId: interview.id, eventType: "CODE_EXECUTED" },
          orderBy: { timestamp: "desc" },
        })
        .catch(() => null);
      const latestCodeExecPayload = (() => {
        try {
          return latestExecEv?.payload ? JSON.parse(String(latestExecEv.payload)) : null;
        } catch {
          return null;
        }
      })();
      const ws = resolveAuthoritativeWorkspaceState({
        blueprint: parsedBp as Record<string, any>,
        roundState: safeRoundState,
        liveContext: input.liveContext || null,
        latestCodeExecPayload,
      });

      if (input.toolName === "get_interview_round") {
        return {
          ok: true,
          toolName: input.toolName,
          activeMode: ws.activeMode,
          data: {
            workspaceVersion: ws.workspaceVersion,
            activeRound: ws.activeMode,
            activeRoundLabel: getRoundDisplayName(ws.activeMode),
            allowedRounds: safeRoundState.allowedRounds,
            role: interview.role,
            difficulty: interview.difficulty,
            interviewType: interview.interviewType,
            codingProblemTitle: ws.codingProblem?.title || null,
            systemDesignProblemTitle: ws.systemDesignProblem?.title || null,
            timeRemainingSeconds: Math.max(0, totalSecs - elapsed),
          },
        };
      }
      if (input.toolName === "get_current_coding_problem") {
        return {
          ok: true,
          toolName: input.toolName,
          data: { workspaceVersion: ws.workspaceVersion, problem: ws.codingProblem },
        };
      }
      if (input.toolName === "get_current_editor_code") {
        const paginated = ws.codeSnapshot?.code
          ? formatLineNumberedCode(ws.codeSnapshot.code, {
              startLine: Number(input.args?.start_line || 1),
              maxLines: Number(input.args?.max_lines || 80),
              maxChars: 3400,
            })
          : { numberedCode: "", startLine: 1, endLine: 0, totalLines: 0, truncated: false, hasMore: false };
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            workspaceVersion: ws.workspaceVersion,
            problemTitle: ws.codeSnapshot?.problemTitle || ws.codingProblem?.title || null,
            language: ws.codeSnapshot?.language || "python",
            codeVersion: ws.codeSnapshot?.codeVersion || null,
            editedSinceLastRun: Boolean(ws.codeSnapshot?.editedSinceLastRun),
            isExecutionStale: ws.isExecutionStale,
            stalenessNotice: ws.stalenessNotice,
            lineRange: {
              startLine: paginated.startLine,
              endLine: paginated.endLine,
              totalLines: paginated.totalLines,
              hasMore: paginated.hasMore,
            },
            lineNumberedCode: paginated.numberedCode || "(Editor is currently empty.)",
          },
        };
      }
      if (input.toolName === "get_code_changes") {
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            workspaceVersion: ws.workspaceVersion,
            previousCodeVersion: ws.codeSnapshot?.previousCodeVersion || null,
            currentCodeVersion: ws.codeSnapshot?.codeVersion || null,
            ...ws.codeDiff,
          },
        };
      }
      if (input.toolName === "get_latest_execution_result") {
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            workspaceVersion: ws.workspaceVersion,
            hasExecution: Boolean(ws.executionRecord),
            isExecutionStale: ws.isExecutionStale,
            stalenessNotice: ws.stalenessNotice,
            execution: ws.executionRecord || null,
          },
        };
      }
      if (input.toolName === "get_allowed_test_results") {
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            workspaceVersion: ws.workspaceVersion,
            isExecutionStale: ws.isExecutionStale,
            visibleTestResults: ws.executionRecord?.visibleTestResults || [],
            hiddenTestsSummary: ws.executionRecord?.hiddenTestsSummary || {
              total: ws.codingProblem?.hiddenTestCount || 0,
              passed: 0,
              failed: 0,
              allPassed: false,
            },
          },
        };
      }
      if (input.toolName === "get_system_design_graph") {
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            workspaceVersion: ws.workspaceVersion,
            problemTitle: ws.systemDesignProblem?.title || null,
            architecture: ws.systemDesignView,
          },
        };
      }
      if (input.toolName === "get_architecture_changes") {
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            workspaceVersion: ws.workspaceVersion,
            ...(ws.systemDesignView?.architectureDiff || { hasChanges: false, summary: "No architectural changes yet." }),
          },
        };
      }

      const numberedPreview = ws.codeSnapshot?.code
        ? formatLineNumberedCode(ws.codeSnapshot.code, { startLine: 1, maxLines: 55, maxChars: 1800 })
        : null;
      return {
        ok: true,
        toolName: input.toolName,
        activeQuestionId: currentQuestion?.id || null,
        activeQuestionText: currentQuestion?.questionText || "",
        stageName: currentStage?.name || getRoundDisplayName(safeRoundState.activeMode),
        stageIndex: interview.currentStageIndex,
        activeMode: ws.activeMode,
        roundState: safeRoundState,
        codingProblem: safeRoundState.codingProblem,
        systemDesignProblem: safeRoundState.systemDesignProblem,
        data: {
          workspaceVersion: ws.workspaceVersion,
          role: interview.role,
          interviewType: interview.interviewType,
          interviewerName: persona.displayName,
          difficulty: interview.difficulty,
          activeMode: ws.activeMode,
          allowedRounds: safeRoundState.allowedRounds,
          supervisedMode: String(parsedBp.assessmentMode || "CONTROLLED").toUpperCase() !== "PRACTICE",
          currentStageName: currentStage?.name || getRoundDisplayName(safeRoundState.activeMode),
          currentStageIndex: interview.currentStageIndex,
          totalStages: interview.stages.length,
          timeRemainingSeconds: Math.max(0, totalSecs - elapsed),
          claimsCount: interview.claims.length,
          codingWorkspace: ws.codeSnapshot
            ? {
                problemTitle: ws.codeSnapshot.problemTitle,
                language: ws.codeSnapshot.language,
                codeVersion: ws.codeSnapshot.codeVersion,
                editedSinceLastRun: ws.codeSnapshot.editedSinceLastRun,
                isExecutionStale: ws.isExecutionStale,
                lineNumberedCode: numberedPreview?.numberedCode || "",
                latestExecution: ws.executionRecord || null,
              }
            : null,
          systemDesignCanvas: ws.systemDesignView
            ? {
                problemTitle: ws.systemDesignProblem?.title || null,
                nodeCount: ws.systemDesignView.nodeCount,
                edgeCount: ws.systemDesignView.edgeCount,
                nodeLabels: ws.systemDesignView.nodes.map((n) => n.name),
                componentsSummary: ws.systemDesignView.componentsSummary,
                connectionsSummary: ws.systemDesignView.connectionsSummary,
                architectureDiffSummary: ws.systemDesignView.architectureDiff.summary,
                simulationAlerts: ws.systemDesignView.bottleneckAlerts,
              }
            : null,
        },
      };
    }

    switch (input.toolName) {

      case "get_current_question": {
        return {
          ok: true,
          toolName: input.toolName,
          activeQuestionId: currentQuestion?.id || null,
          activeQuestionText:
            currentQuestion?.questionText ||
            (parsedBp.initialQuestion as string) ||
            `Walk me through your most complex project for ${interview.role}.`,
          stageName: currentStage?.name || "Technical Discussion",
          data: {
            questionId: currentQuestion?.id || null,
            objective: currentQuestion?.objective || "Assess architectural depth",
            difficulty: currentQuestion?.difficulty || interview.difficulty,
            questionText: currentQuestion?.questionText || (parsedBp.initialQuestion as string) || "",
          },
        };
      }

      case "get_candidate_project_context": {
        const repo = interview.project?.repositories?.[0];
        const candCtx = (parsedBp.candidateContext && typeof parsedBp.candidateContext === "object"
          ? parsedBp.candidateContext
          : {}) as Record<string, any>;
        const ledger = buildSessionGroundingLedger({
          sessionId: interview.id,
          targetRole: String(interview.role || "Software Engineer"),
          experienceLevel: candCtx.experienceLevel ?? null,
          projectName: interview.project?.name || candCtx.projectName,
          projectArchitecture: interview.project?.architectureSummary || candCtx.projectArchitecture,
          technicalDomains: Array.isArray(candCtx.technicalDomains) ? candCtx.technicalDomains : [],
          resumeExcerpt: interview.resume?.rawText?.slice(0, 600) || candCtx.resumeExcerpt,
          existingLedger: (parsedBp.groundingLedger ?? null) as Partial<SessionGroundingLedger> | null | undefined,
          shiftScenario: candCtx.shiftScenario,
        });
        const filteredClaims = interview.claims
          .filter((c) => !ledger.rejectedTopics.some((r) => r.length >= 4 && c.claimText.toLowerCase().includes(r)))
          .slice(0, 6)
          .map((c) => ({
            claim: c.claimText,
            status: c.status,
            source: c.source,
          }));
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            hasProject: Boolean(interview.project || candCtx.projectName),
            projectName: interview.project?.name || candCtx.projectName || null,
            techStack: interview.project?.techStack || "[]",
            architectureSummary: interview.project?.architectureSummary || repo?.structureSummary || null,
            claims: filteredClaims,
            groundingLedger: ledger,
            resumeExcerpt: interview.resume?.rawText?.slice(0, 600) || null,
          },
        };
      }

      case "switch_interview_round":
      case "request_mode_change":
      case "request_coding_task":
      case "request_system_design_task": {
        const rawTarget =
          input.toolName === "request_coding_task"
            ? "coding"
            : input.toolName === "request_system_design_task"
              ? "whiteboard"
              : String(input.args?.target_round || input.args?.target_mode || "coding");
        const focusArea = typeof input.args?.focus_area === "string" ? input.args.focus_area : undefined;
        const forceNewProblem = Boolean(input.args?.new_problem);
        const diffPrefRaw = String(input.args?.difficulty_preference || "").toUpperCase();
        const difficultyOverride =
          diffPrefRaw === "EASY" || diffPrefRaw === "EASIER"
            ? ("EASY" as const)
            : diffPrefRaw === "MEDIUM"
            ? ("MEDIUM" as const)
            : diffPrefRaw === "HARD" || diffPrefRaw === "HARDER"
            ? ("HARD" as const)
            : undefined;
        const changeReason = typeof input.args?.change_reason === "string" ? input.args.change_reason : undefined;

        const transition = await orchestrateRoundTransitionWithAI({
          interviewType: interview.interviewType,
          role: interview.role,
          difficulty: interview.difficulty,
          blueprint: parsedBp,
          targetRoundRaw: rawTarget,
          source: "voice_agent",
          focusArea,
          difficultyOverride,
          candidateRequestReason: changeReason,
          forceNewProblem,
          context: {
            interviewId: interview.id,
            userId: interview.userId,
            orgId: interview.orgId || null,
            role: interview.role,
            interviewType: interview.interviewType,
            difficulty: interview.difficulty,
            interviewerName: persona.displayName,
            resumeExcerpt: interview.resume?.rawText?.slice(0, 600),
            githubOrProjectSummary: interview.project?.architectureSummary || undefined,
            previousQuestions: interview.questions.map((q) => q.questionText),
          },
          deps: { env: process.env as Record<string, string | undefined> },
        });

        if (!transition.ok) {
          return {
            ok: false,
            blockedByPolicy: transition.blockedByPolicy,
            toolName: input.toolName,
            activeMode: transition.activeMode,
            roundState: transition.roundState,
            authoritativeSpokenPrompt: transition.authoritativeSpokenPrompt,
            error: transition.error || "Unable to transition interview round.",
          };
        }

        await db.interview.update({
          where: { id: interview.id },
          data: { blueprint: JSON.stringify(transition.updatedBlueprint) },
        }).catch(() => {});

        await db.interviewEvent.create({
          data: {
            interviewId: interview.id,
            eventType:
              transition.activeMode === "coding"
                ? "CODE_STARTED"
                : transition.activeMode === "whiteboard"
                  ? "SYSTEM_DESIGN_STARTED"
                  : "MODE_SWITCH_REQUESTED",
            payload: JSON.stringify({
              source: "cartesia_managed_agent",
              toolName: input.toolName,
              targetMode: transition.activeMode,
              previousRound: transition.previousRound,
              focusArea: focusArea || null,
              problemId:
                transition.activeMode === "coding"
                  ? transition.codingProblem?.id || null
                  : transition.activeMode === "whiteboard"
                    ? transition.systemDesignProblem?.id || null
                    : null,
              callId: input.callId || null,
              timestamp: input.elapsedSeconds || 0,
            }),
          },
        }).catch(() => {});

        return {
          ok: true,
          toolName: input.toolName,
          authoritativeSpokenPrompt: transition.authoritativeSpokenPrompt,
          shouldSwitchMode: transition.activeMode,
          activeMode: transition.activeMode,
          roundState: transition.roundState,
          codingProblem: transition.codingProblem,
          systemDesignProblem: transition.systemDesignProblem,
          data: {
            targetMode: transition.activeMode,
            previousRound: transition.previousRound,
            focusArea: focusArea || interview.role,
          },
        };
      }

      case "request_clarification": {
        const query = String(input.args?.candidate_query || "").trim();
        const activeText = currentQuestion?.questionText || "the active technical requirement";
        return {
          ok: true,
          toolName: input.toolName,
          activeQuestionId: currentQuestion?.id || null,
          activeQuestionText: activeText,
          shouldAdvanceQuestion: false,
          authoritativeSpokenPrompt: `Good question to clarify before diving in. Assume high-availability production scale with strict data consistency and sub-100ms read SLAs. With that clarified regarding "${query || activeText}", how would you design it?`,
        };
      }

      case "request_follow_up":
      case "submit_candidate_response": {
        const candidateTranscript = String(
          input.args?.candidate_transcript || input.args?.candidate_excerpt || ""
        ).trim();

        if (!candidateTranscript) {
          return {
            ok: false,
            toolName: input.toolName,
            error: "candidate_transcript is required and cannot be empty.",
          };
        }

        const activeQuestionText =
          currentQuestion?.questionText ||
          (parsedBp.initialQuestion as string) ||
          `Walk me through your most complex project for ${interview.role}.`;

        // Acoustic Echo Isolation Check: Reject if candidate transcript matches recent interviewer questions
        const echoRefs = [
          activeQuestionText,
          ...interview.questions.map((q) => q.questionText),
        ].filter(Boolean);
        if (
          AudioIsolationService.isAcousticEcho(candidateTranscript, echoRefs, {
            isAiSpeakingOrCooldown: true,
          })
        ) {
          return {
            ok: false,
            toolName: input.toolName,
            error: "Acoustic echo detected: input duplicated active interviewer question.",
          };
        }

        const detectedSwitch = detectNaturalLanguageRoundSwitch(
          candidateTranscript,
          hydratedRoundState.activeMode,
          hydratedRoundState.previousRound
        );
        if (detectedSwitch) {
          const transition = await orchestrateRoundTransitionWithAI({
            interviewType: interview.interviewType,
            role: interview.role,
            difficulty: interview.difficulty,
            blueprint: parsedBp,
            targetRoundRaw: detectedSwitch.targetRound,
            source: "voice_agent",
            focusArea: detectedSwitch.focusArea,
            difficultyOverride: detectedSwitch.difficultyOverride,
            candidateRequestReason: detectedSwitch.reason,
            forceNewProblem: detectedSwitch.forceNewProblem,
            context: {
              interviewId: interview.id,
              userId: interview.userId,
              orgId: interview.orgId || null,
              role: interview.role,
              interviewType: interview.interviewType,
              difficulty: interview.difficulty,
              interviewerName: persona.displayName,
              resumeExcerpt: interview.resume?.rawText?.slice(0, 600),
              previousQuestions: interview.questions.map((q) => q.questionText),
            },
            deps: { env: process.env as Record<string, string | undefined> },
          });
          if (transition.ok) {
            await db.interview.update({
              where: { id: interview.id },
              data: { blueprint: JSON.stringify(transition.updatedBlueprint) },
            }).catch(() => {});
          }
          return {
            ok: transition.ok,
            blockedByPolicy: transition.blockedByPolicy,
            toolName: input.toolName,
            authoritativeSpokenPrompt: sanitizeInterviewerSpokenText(transition.authoritativeSpokenPrompt),
            activeQuestionId: currentQuestion?.id || null,
            activeQuestionText: transition.authoritativeSpokenPrompt,
            stageName: getRoundDisplayName(transition.activeMode),
            shouldAdvanceQuestion: false,
            shouldSwitchMode: transition.ok ? transition.activeMode : null,
            activeMode: transition.activeMode,
            roundState: transition.roundState,
            codingProblem: transition.codingProblem,
            systemDesignProblem: transition.systemDesignProblem,
            error: transition.error,
          };
        }

        const existingTurns = await db.conversationTurn.findMany({
          where: { interviewId: interview.id },
          orderBy: { sequence: "asc" },
        });

        const elapsed = Math.max(0, input.elapsedSeconds || 0);
        const totalSecs = Math.max(300, (interview.durationMinutes || 30) * 60);
        const timeRemainingSeconds = Math.max(0, totalSecs - elapsed);

        const utteranceCheck = QuestionAnswerMappingService.classifyUtterance(
          candidateTranscript,
          activeQuestionText
        );
        const wordsCount = candidateTranscript.split(/\s+/).filter(Boolean).length;
        const lowerUtterance = candidateTranscript.toLowerCase();

        const isGreetingOrMeta =
          utteranceCheck.classification === "INTRODUCTION_ONLY" ||
          utteranceCheck.classification === "NON_TECHNICAL_INTERACTION" ||
          /^(hello|hi|hey|repeat|can you repeat|what did you ask)/i.test(lowerUtterance);
        const isShortAnswer = wordsCount > 0 && wordsCount < 14 && !isGreetingOrMeta;
        const isTimeNearlyUp = timeRemainingSeconds <= 90 || existingTurns.length >= 16;

        const intent = isGreetingOrMeta
          ? "meta_or_greeting"
          : isShortAnswer
          ? "brief_answer"
          : "technical_explanation";
        const answerCompleteness =
          utteranceCheck.isTechnicalEvidence && wordsCount >= 28 ? "complete" : "partial";
        const strategyAction = isTimeNearlyUp
          ? "END_INTERVIEW"
          : isGreetingOrMeta
          ? "ACKNOWLEDGE_AND_CONTINUE"
          : isShortAnswer
          ? "PROBE_DEPTH"
          : "MOVE_TO_NEXT_TOPIC";

        const shouldAdvanceQuestion = !isGreetingOrMeta && (utteranceCheck.isTechnicalEvidence || wordsCount >= 14);
        const activePid = hydratedRoundState.codingProblem?.id;
        const storedDraft = activePid ? hydratedRoundState.savedCodeByProblem?.[activePid] : undefined;
        const liveCode = (input.liveContext?.codeState || null) as Record<string, any> | null;
        const effCode =
          liveCode && typeof liveCode.code === "string"
            ? liveCode
            : storedDraft
              ? {
                  code: storedDraft.code,
                  language: storedDraft.language,
                  lastRunSummary: storedDraft.lastRunSummary,
                  compilerError: (storedDraft as any).compilerError,
                }
              : null;
        const effWb = (input.liveContext?.whiteboardState ||
          hydratedRoundState.whiteboardState ||
          (parsedBp.whiteboardState as any) ||
          null) as { nodes?: any[]; edges?: any[]; lastSimulation?: string } | null;
        const effWbTopo =
          effWb && Array.isArray(effWb.nodes) && effWb.nodes.length > 0
            ? analyzeSystemDesignTopology(
                effWb.nodes.map((n: any) => ({
                  id: String(n?.id || ""),
                  type: String(n?.type || "component"),
                  label: String(n?.data?.label || n?.label || n?.type || "node"),
                  config: n?.config,
                })),
                Array.isArray(effWb.edges)
                  ? effWb.edges.map((e: any) => ({
                      id: String(e?.id || ""),
                      from: String(e?.from || e?.source || ""),
                      to: String(e?.to || e?.target || ""),
                      label: e?.label ? String(e.label) : undefined,
                    }))
                  : [],
                effWb.lastSimulation === "10x_load" || effWb.lastSimulation === "outage_failover"
                  ? effWb.lastSimulation
                  : "baseline"
              )
            : null;

        const candCtxBridge = (parsedBp.candidateContext && typeof parsedBp.candidateContext === "object"
          ? parsedBp.candidateContext
          : {}) as Record<string, any>;
        const formattedBridgeRole = formatRoleWithExperience({
          role: String(interview.role || "Software Engineer"),
          experienceLevel: candCtxBridge.experienceLevel ?? null,
        });
        let bridgeLedger: SessionGroundingLedger = buildSessionGroundingLedger({
          sessionId: interview.id,
          targetRole: formattedBridgeRole.cleanRole,
          experienceLevel: formattedBridgeRole.cleanExperienceLabel,
          projectName: interview.project?.name || candCtxBridge.projectName,
          projectArchitecture: interview.project?.architectureSummary || candCtxBridge.projectArchitecture,
          technicalDomains: Array.isArray(candCtxBridge.technicalDomains) ? candCtxBridge.technicalDomains : [],
          resumeExcerpt: interview.resume?.rawText?.slice(0, 600) || candCtxBridge.resumeExcerpt,
          existingLedger: (parsedBp.groundingLedger ?? null) as Partial<SessionGroundingLedger> | null | undefined,
          shiftScenario: candCtxBridge.shiftScenario,
        });

        const bridgeVerifiedCorpus = [
          formattedBridgeRole.cleanRole,
          String(interview.project?.name || candCtxBridge.projectName || ""),
          String(interview.project?.architectureSummary || candCtxBridge.projectArchitecture || ""),
          String(interview.resume?.rawText?.slice(0, 600) || candCtxBridge.resumeExcerpt || ""),
        ]
          .filter(Boolean)
          .join(" ");

        const bridgeCorrection = detectCandidateCorrection({
          candidateText: candidateTranscript,
          previousInterviewerQuestion: activeQuestionText,
          activeHypotheticalDomain: bridgeLedger.activeHypotheticalDomain,
          verifiedCorpusText: bridgeVerifiedCorpus,
        });

        let stageNextPrompt: string;
        if (bridgeCorrection.isCorrection) {
          bridgeLedger = {
            ...bridgeLedger,
            rejectedTopics: Array.from(
              new Set([...(bridgeLedger.rejectedTopics || []), ...bridgeCorrection.rejectedTerms])
            ).slice(0, 24),
            candidateCorrections: [
              ...(bridgeLedger.candidateCorrections || []),
              {
                turnSeq: existingTurns.length + 1,
                candidateText: candidateTranscript.slice(0, 240),
                rejectedTopics: bridgeCorrection.rejectedTerms,
                acknowledgedAtIso: new Date().toISOString(),
              },
            ].slice(-8),
            shiftStatus: "REJECTED_BY_CANDIDATE",
            activeHypotheticalDomain: null,
            activeHypotheticalTitle: null,
            activeHypotheticalPrompt: null,
          };
          parsedBp.groundingLedger = bridgeLedger;
          if (parsedBp.candidateContext && typeof parsedBp.candidateContext === "object") {
            delete (parsedBp.candidateContext as Record<string, any>).shiftScenario;
          }
          await db.interview
            .update({
              where: { id: interview.id },
              data: { blueprint: JSON.stringify(parsedBp) },
            })
            .catch(() => {});
          stageNextPrompt = normalizeInterviewerRoleText(
            buildGroundedCorrectionRecoveryPrompt({ ledger: bridgeLedger, correction: bridgeCorrection })
          );
        } else {
          const allowShiftBridge =
            bridgeLedger.shiftStatus !== "REJECTED_BY_CANDIDATE" &&
            existingTurns.length >= 3 &&
            String(parsedBp.integrityMode || "PRACTICE").toUpperCase() === "PRACTICE" &&
            !effWb?.nodes?.length &&
            !effCode?.code;

          const aiFollowUp = await generateAdaptiveFollowUpTurn({
            ctx: {
              interviewId: interview.id,
              userId: interview.userId,
              orgId: interview.orgId || null,
              role: formattedBridgeRole.cleanRole,
              experienceLevel: formattedBridgeRole.cleanExperienceLabel || undefined,
              interviewType: interview.interviewType,
              difficulty: interview.difficulty,
              interviewerName: persona.displayName,
              supervisedMode: String(parsedBp.assessmentMode || "CONTROLLED").toUpperCase() !== "PRACTICE",
              resumeExcerpt: interview.resume?.rawText?.slice(0, 600),
              githubOrProjectSummary: interview.project?.architectureSummary || undefined,
              remainingTimeSeconds: timeRemainingSeconds,
              currentRound: hydratedRoundState.activeMode,
              previousQuestions: interview.questions.map((q) => q.questionText),
              recentDialogue: existingTurns.slice(-5).flatMap((t) => [
                ...(t.candidateTranscript ? [{ role: "candidate" as const, text: t.candidateTranscript }] : []),
                ...(t.assistantResponse ? [{ role: "interviewer" as const, text: t.assistantResponse }] : []),
              ]),
              groundingLedger: bridgeLedger,
              allowHypotheticalShift: allowShiftBridge,
              codingSubmissions: effCode?.code
                ? [
                    {
                      title: hydratedRoundState.codingProblem?.title,
                      language: String(effCode.language || "python"),
                      code: String(effCode.code),
                      testSummary: String(effCode.lastRunSummary || ""),
                      compilerError: effCode.compilerError ? String(effCode.compilerError) : undefined,
                    },
                  ]
                : undefined,
              whiteboardSummary: effWbTopo ? effWbTopo.aiDigest : null,
              questionHistory: hydratedRoundState.questionHistory,
            },
            currentQuestion: activeQuestionText,
            candidateAnswer: candidateTranscript,
            codeContext: effCode?.code
              ? {
                  code: String(effCode.code),
                  language: String(effCode.language || "python"),
                  testResults: String(effCode.lastRunSummary || effCode.compilerError || ""),
                }
              : undefined,
            deps: { env: process.env as Record<string, string | undefined> },
          });
          if (!aiFollowUp.ok || !aiFollowUp.spokenResponse) {
            return {
              ok: false,
              toolName: input.toolName,
              error: aiFollowUp.error || "Live AI follow-up generation failed.",
            };
          }
          stageNextPrompt = normalizeInterviewerRoleText(aiFollowUp.spokenResponse);
          const gate = validateQuestionBeforeOutput({
            questionText: stageNextPrompt,
            ledger: bridgeLedger,
            allowHypotheticalShift: allowShiftBridge,
            previousQuestions: interview.questions.map((q) => q.questionText),
          });
          if (!gate.valid) {
            stageNextPrompt = normalizeInterviewerRoleText(
              bridgeLedger.verifiedProjectNames[0]
                ? `Focusing directly on your ${bridgeLedger.verifiedProjectNames[0]} architecture, what failure mode or bottleneck required your most careful trade-off?`
                : `Focusing strictly on your ${bridgeLedger.experienceLevel ? `${bridgeLedger.experienceLevel} ` : ""}${bridgeLedger.targetRole} work, how would you design reliability and fault isolation?`
            );
          }
        }

        let nextQuestionId = currentQuestion?.id || null;

        if (shouldAdvanceQuestion && currentQuestion) {
          await db.interviewAnswer.create({
            data: {
              interviewId: interview.id,
              questionId: currentQuestion.id,
              transcriptText: candidateTranscript,
              durationSeconds: elapsed,
              analysis: JSON.stringify({
                isTechnicalEvidence: utteranceCheck.isTechnicalEvidence,
                intent,
                classification: utteranceCheck.classification,
                source: "cartesia_managed_agent",
              }),
            },
          });

          const createdQ = await db.interviewQuestion.create({
            data: {
              interviewId: interview.id,
              stageId: currentStage?.id || null,
              objective: strategyAction.toLowerCase(),
              questionText: stageNextPrompt,
              difficulty: (interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty) || "MEDIUM",
              followUpReason: `Deterministic InterviewBrain directive (${strategyAction})`,
              expectedEvidence: JSON.stringify([]),
              order: interview.questions.length + 1,
            },
          });
          nextQuestionId = createdQ.id;
        }

        // Persist turn strictly attributed to Candidate -> Interviewer
        const nextSequence = existingTurns.length + 1;
        await db.conversationTurn.create({
          data: {
            interviewId: interview.id,
            sequence: nextSequence,
            candidateTranscript,
            intent,
            meaning: utteranceCheck.classification,
            answerCompleteness,
            confidence: 0.9,
            candidateQuery: null,
            strategy: strategyAction,
            assistantResponse: stageNextPrompt,
            activeQuestionId: currentQuestion?.id || null,
            shouldAdvanceQuestion,
            shouldAdvanceStage: strategyAction === "MOVE_TO_NEXT_TOPIC" && existingTurns.length % 4 === 3,
            latencies: JSON.stringify({ elapsedSeconds: elapsed }),
            providerUsed: "cartesia-managed-agent",
          },
        });

        await db.interviewEvent.create({
          data: {
            interviewId: interview.id,
            eventType: "CANDIDATE_FINISHED_SPEAKING",
            payload: JSON.stringify({
              source: "cartesia_managed_agent",
              callId: input.callId || null,
              questionId: currentQuestion?.id || null,
              intent,
              timestamp: elapsed,
            }),
          },
        }).catch(() => {});

        if (strategyAction === "END_INTERVIEW") {
          await InterviewStateMachine.transition(interview.id, "COMPLETED", {
            reason: "END_INTERVIEW_DECISION",
            callId: input.callId,
          }).catch(() => {});
        } else {
          await InterviewStateMachine.transition(interview.id, "WAITING_FOR_INPUT", {
            source: "cartesia_managed_agent",
          }).catch(() => {});
        }

        return {
          ok: true,
          toolName: input.toolName,
          authoritativeSpokenPrompt: stageNextPrompt,
          activeQuestionId: nextQuestionId,
          activeQuestionText: stageNextPrompt,
          stageName: currentStage?.name || "Technical Discussion",
          shouldAdvanceQuestion,
          shouldSwitchMode: null,
          isComplete: strategyAction === "END_INTERVIEW",
          data: {
            intent,
            strategy: strategyAction,
            questionId: nextQuestionId,
            sequence: nextSequence,
          },
        };
      }

      case "complete_interview_turn": {
        await db.interviewEvent.create({
          data: {
            interviewId: interview.id,
            eventType: "QUESTION_SPOKEN",
            payload: JSON.stringify({
              source: "cartesia_managed_agent",
              callId: input.callId || null,
              summary: String(input.args?.turn_summary || ""),
              timestamp: input.elapsedSeconds || 0,
            }),
          },
        }).catch(() => {});

        return {
          ok: true,
          toolName: input.toolName,
          data: { acknowledged: true },
        };
      }

      default:
        return {
          ok: false,
          toolName: input.toolName,
          error: `Unsupported InterviewBrain tool '${input.toolName}'.`,
        };
    }
  }
}
