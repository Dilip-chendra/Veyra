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
import { ConversationUnderstandingService } from "./conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "./interviewStrategyEngine.ts";
import { ConversationalResponseGenerator } from "./conversationalResponseGenerator.ts";
import { QuestionAnswerMappingService } from "./questionAnswerMappingService.ts";
import { InterviewStateMachine } from "./interviewStateMachine.ts";
import { UniversalAssessmentGuard } from "./universalAssessmentGuard.ts";
import { InterviewerPersonaRegistry } from "./interviewerPersonaRegistry.ts";

export interface AgentToolDispatchInput {
  interviewId: string;
  userId: string;
  toolName: string;
  args: Record<string, unknown>;
  elapsedSeconds?: number;
  callId?: string;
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
  shouldSwitchMode?: "avatar" | "coding" | "whiteboard" | "screen" | null;
  isComplete?: boolean;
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

    switch (input.toolName) {
      case "get_active_interview_context": {
        const totalSecs = Math.max(300, (interview.durationMinutes || 30) * 60);
        const elapsed = Math.max(0, input.elapsedSeconds || 0);
        return {
          ok: true,
          toolName: input.toolName,
          activeQuestionId: currentQuestion?.id || null,
          activeQuestionText: currentQuestion?.questionText || "",
          stageName: currentStage?.name || "Technical Discussion",
          stageIndex: interview.currentStageIndex,
          data: {
            interviewId: interview.id,
            role: interview.role,
            interviewType: interview.interviewType,
            interviewerName: persona.displayName,
            difficulty: interview.difficulty,
            currentStageName: currentStage?.name || "Technical Discussion",
            currentStageIndex: interview.currentStageIndex,
            totalStages: interview.stages.length,
            timeRemainingSeconds: Math.max(0, totalSecs - elapsed),
            claimsCount: interview.claims.length,
          },
        };
      }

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
        return {
          ok: true,
          toolName: input.toolName,
          data: {
            hasProject: Boolean(interview.project),
            projectName: interview.project?.name || null,
            techStack: interview.project?.techStack || "[]",
            architectureSummary: interview.project?.architectureSummary || repo?.structureSummary || null,
            claims: interview.claims.slice(0, 6).map((c) => ({
              claim: c.claimText,
              status: c.status,
              source: c.source,
            })),
            resumeExcerpt: interview.resume?.rawText?.slice(0, 600) || null,
          },
        };
      }

      case "request_mode_change": {
        const requested = String(input.args?.target_mode || "coding").toLowerCase();
        const validMode =
          requested === "coding" || requested === "whiteboard" || requested === "screen" || requested === "avatar"
            ? requested
            : "coding";

        await db.interviewEvent.create({
          data: {
            interviewId: interview.id,
            eventType: "MODE_SWITCH_REQUESTED",
            payload: JSON.stringify({
              source: "cartesia_managed_agent",
              targetMode: validMode,
              callId: input.callId || null,
              timestamp: input.elapsedSeconds || 0,
            }),
          },
        }).catch(() => {});

        const spoken =
          validMode === "coding"
            ? "Let's switch into the live coding workspace now so you can write and test this implementation directly."
            : validMode === "whiteboard"
            ? "Let's open the architecture whiteboard so you can map out the components and data flow."
            : "Let's continue our discussion right here.";

        return {
          ok: true,
          toolName: input.toolName,
          authoritativeSpokenPrompt: spoken,
          shouldSwitchMode: validMode,
          data: { targetMode: validMode },
        };
      }

      case "request_coding_task": {
        const focus = String(input.args?.focus_area || interview.role);
        await db.interviewEvent.create({
          data: {
            interviewId: interview.id,
            eventType: "CODE_STARTED",
            payload: JSON.stringify({
              source: "cartesia_managed_agent",
              focusArea: focus,
              timestamp: input.elapsedSeconds || 0,
            }),
          },
        }).catch(() => {});

        return {
          ok: true,
          toolName: input.toolName,
          shouldSwitchMode: "coding",
          authoritativeSpokenPrompt: `I have opened the live coding editor for ${focus}. Implement a clean, production-ready solution and explain your complexity trade-offs as you code.`,
          data: { targetMode: "coding", focusArea: focus },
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

        // Acoustic Echo Isolation Check: Reject if candidate transcript matches interviewer question
        if (AudioIsolationService.isAcousticEcho(candidateTranscript, [activeQuestionText])) {
          return {
            ok: false,
            toolName: input.toolName,
            error: "Acoustic echo detected: input duplicated active interviewer question.",
          };
        }

        const existingTurns = await db.conversationTurn.findMany({
          where: { interviewId: interview.id },
          orderBy: { sequence: "asc" },
        });

        const history = existingTurns.flatMap((t) => [
          { role: "candidate", speaker: "Candidate", text: t.candidateTranscript },
          { role: "interviewer", speaker: persona.displayName, text: t.assistantResponse },
        ]);

        const elapsed = Math.max(0, input.elapsedSeconds || 0);
        const totalSecs = Math.max(300, (interview.durationMinutes || 30) * 60);
        const timeRemainingSeconds = Math.max(0, totalSecs - elapsed);

        const understanding = await ConversationUnderstandingService.understandUtterance({
          candidateTranscript,
          conversationHistory: history,
          candidateProfile: {
            targetRole: interview.role,
            claims: interview.claims.map((c) => c.claimText),
          },
          currentQuestion: activeQuestionText,
          interviewType: interview.role,
        });

        const strategy = InterviewStrategyEngine.decideNextStep(
          understanding,
          activeQuestionText,
          existingTurns.length,
          timeRemainingSeconds
        );

        const genResult = await ConversationalResponseGenerator.generateResponse({
          candidateTranscript,
          understandingResult: understanding,
          strategyDecision: strategy,
          currentQuestion: activeQuestionText,
          role: interview.role,
          interviewerName: persona.displayName,
          interviewerTitle: persona.professionalTitle,
          interviewerGender: persona.gender,
          resumeText: interview.resume?.rawText || undefined,
          history,
        });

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
          !nonAdvancingActions.has(strategy.action) &&
          (understanding.intent === "answer" ||
            understanding.intent === "knowledge_gap" ||
            understanding.shouldAdvanceInterview ||
            strategy.action === "MOVE_TO_NEXT_TOPIC" ||
            strategy.action === "SCAFFOLD_OR_PIVOT" ||
            strategy.action === "PROBE_DEPTH" ||
            strategy.action === "ASK_FOLLOW_UP");

        let nextQuestionId = currentQuestion?.id || null;

        if (shouldAdvanceQuestion && currentQuestion) {
          const utteranceCheck = QuestionAnswerMappingService.classifyUtterance(candidateTranscript);
          const isNonTechnical = !utteranceCheck.isTechnicalEvidence;

          await db.interviewAnswer.create({
            data: {
              interviewId: interview.id,
              questionId: currentQuestion.id,
              transcriptText: candidateTranscript,
              durationSeconds: elapsed,
              analysis: JSON.stringify({
                isTechnicalEvidence: !isNonTechnical,
                intent: understanding.intent,
                classification: utteranceCheck.classification,
                source: "cartesia_managed_agent",
              }),
            },
          });

          const createdQ = await db.interviewQuestion.create({
            data: {
              interviewId: interview.id,
              stageId: currentStage?.id || null,
              objective: strategy.action.toLowerCase(),
              questionText: genResult.spokenResponse,
              difficulty: (interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty) || "MEDIUM",
              followUpReason: strategy.directive,
              expectedEvidence: JSON.stringify(understanding.entities || []),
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
            intent: understanding.intent,
            meaning: understanding.meaning,
            answerCompleteness: understanding.answerCompleteness,
            confidence: understanding.confidence,
            candidateQuery: understanding.candidateQuery || null,
            strategy: strategy.action,
            assistantResponse: genResult.spokenResponse,
            activeQuestionId: currentQuestion?.id || null,
            shouldAdvanceQuestion,
            shouldAdvanceStage: Boolean(strategy.shouldAdvanceStage),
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
              intent: understanding.intent,
              timestamp: elapsed,
            }),
          },
        }).catch(() => {});

        if (strategy.action === "END_INTERVIEW") {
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
          authoritativeSpokenPrompt: genResult.spokenResponse,
          activeQuestionId: nextQuestionId,
          activeQuestionText: genResult.spokenResponse,
          stageName: currentStage?.name || "Technical Discussion",
          shouldAdvanceQuestion,
          shouldSwitchMode: understanding.targetMode || null,
          isComplete: strategy.action === "END_INTERVIEW",
          data: {
            intent: understanding.intent,
            strategy: strategy.action,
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
