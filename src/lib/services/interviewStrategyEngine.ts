import type { UnderstandingResult } from "./conversationUnderstandingService.ts";

export type StrategyAction =
  | "ACKNOWLEDGE_AND_CONTINUE"
  | "ASK_FOLLOW_UP"
  | "CLARIFY"
  | "REPEAT_QUESTION"
  | "CORRECT_CONTEXT"
  | "ANSWER_META_QUESTION"
  | "REDIRECT"
  | "CHALLENGE_REASONING"
  | "PROBE_DEPTH"
  | "ADAPTIVE_VERIFICATION"
  | "LIVE_MUTATION"
  | "MOVE_TO_NEXT_TOPIC"
  | "SCAFFOLD_OR_PIVOT"
  | "PAUSE"
  | "END_INTERVIEW";

export interface StrategyContextFlags {
  integrityAnomalyNoted?: boolean;
  readingGlanceObserved?: boolean;
  pasteObserved?: boolean;
  highlyFluentAIClaims?: boolean;
}

export interface StrategyDecision {
  action: StrategyAction;
  directive: string;
  targetFocus: string;
  shouldAdvanceStage: boolean;
  behaviorMode: "QUESTIONING" | "ENCOURAGING" | "CHALLENGING" | "CLARIFYING" | "LISTENING" | "INTRODUCING";
}

export class InterviewStrategyEngine {
  /**
   * Decides what the interviewer should do next based on candidate understanding and interview trajectory.
   * Answers: "What should the interviewer do next?" NOT "What fixed question comes next?"
   */
  public static decideNextStep(
    understanding: UnderstandingResult,
    currentQuestion: string,
    historyLength: number,
    timeRemainingSeconds: number,
    contextFlags?: StrategyContextFlags
  ): StrategyDecision {
    if (timeRemainingSeconds <= 30) {
      return {
        action: "END_INTERVIEW",
        directive: "Conclude the interview warmly, thank candidate, and explain next steps.",
        targetFocus: "conclusion",
        shouldAdvanceStage: true,
        behaviorMode: "INTRODUCING",
      };
    }

    // When external assistance, downward reading glances, or paste events are noted,
    // invoke defensive adaptive verification or constraint mutations rather than naive disqualification.
    if (
      (contextFlags?.integrityAnomalyNoted ||
        contextFlags?.readingGlanceObserved ||
        contextFlags?.pasteObserved) &&
      (understanding.intent === "answer" || understanding.answerCompleteness === "complete")
    ) {
      if (historyLength % 2 === 0) {
        return {
          action: "ADAPTIVE_VERIFICATION",
          directive:
            "Independently verify candidate's internal mental model: Probe the exact algorithmic implementation, memory boundaries, and execution failure modes of their stated solution. Ask why they selected this specific approach over competing patterns.",
          targetFocus: "independent_technical_verification",
          shouldAdvanceStage: false,
          behaviorMode: "CHALLENGING",
        };
      } else {
        return {
          action: "LIVE_MUTATION",
          directive:
            "Mutate the active technical problem constraints dynamically (e.g. 'Now assume memory is capped at 16MB', 'Suppose input keys are adversary-controlled', or 'How would this handle 10,000 concurrent updates?'). Test authentic reasoning in real time.",
          targetFocus: "live_constraint_mutation",
          shouldAdvanceStage: false,
          behaviorMode: "CHALLENGING",
        };
      }
    }

    switch (understanding.intent) {
      case "greeting":
        return {
          action: "ACKNOWLEDGE_AND_CONTINUE",
          directive: "Acknowledge greeting cordially and return cleanly to the active technical question.",
          targetFocus: currentQuestion,
          shouldAdvanceStage: false,
          behaviorMode: "INTRODUCING",
        };

      case "meta_question":
        return {
          action: "ANSWER_META_QUESTION",
          directive: "Directly and authentically answer the candidate's question about the role/process, then invite them back to the active problem.",
          targetFocus: understanding.candidateQuery || "interviewer_role",
          shouldAdvanceStage: false,
          behaviorMode: "CLARIFYING",
        };

      case "repeat_request":
        return {
          action: "REPEAT_QUESTION",
          directive: "State 'Sure.' and repeat or clearly rephrase the previous question without judgment.",
          targetFocus: currentQuestion,
          shouldAdvanceStage: false,
          behaviorMode: "QUESTIONING",
        };

      case "clarification":
      case "question_back":
        return {
          action: "CLARIFY",
          directive: "Provide crisp architectural context for the ambiguity they raised, then ask how they would proceed with that assumption.",
          targetFocus: "clarification",
          shouldAdvanceStage: false,
          behaviorMode: "CLARIFYING",
        };

      case "correction":
      case "disagreement":
        return {
          action: "CORRECT_CONTEXT",
          directive: "Acknowledge the candidate's correction respectfully and adjust the discussion based on their corrected premise.",
          targetFocus: "corrected_premise",
          shouldAdvanceStage: false,
          behaviorMode: "QUESTIONING",
        };

      case "off_topic":
        return {
          action: "REDIRECT",
          directive: "Politely acknowledge what they shared (e.g. background or education), explain what the technical problem was asking, and restate it.",
          targetFocus: currentQuestion,
          shouldAdvanceStage: false,
          behaviorMode: "CLARIFYING",
        };

      case "knowledge_gap":
        return {
          action: "SCAFFOLD_OR_PIVOT",
          directive: "Validate candidate's honesty warmly ('Appreciate your transparency.'). Adapt difficulty dynamically: provide a gentle high-level conceptual hint or simplify the question for an entry/mid-level perspective. If candidate already struggled or cannot proceed, pivot cleanly to an alternate technical domain (such as basic data modeling, APIs, or project architecture). NEVER repeat the same question.",
          targetFocus: "adaptive_scaffold_or_pivot",
          shouldAdvanceStage: false,
          behaviorMode: "ENCOURAGING",
        };

      case "thinking":
      case "pause":
        return {
          action: "PAUSE",
          directive: "Encourage candidate to take a moment to formulate their thoughts.",
          targetFocus: "thinking_time",
          shouldAdvanceStage: false,
          behaviorMode: "LISTENING",
        };

      case "mode_change_request":
        return {
          action: "MOVE_TO_NEXT_TOPIC",
          directive: "Acknowledge the candidate's request to switch modes immediately ('Absolutely, let's jump straight to the code.'). Transition to the requested environment and present an appropriate live challenge. Do NOT award technical credit for the introductory question.",
          targetFocus: understanding.targetMode || "coding",
          shouldAdvanceStage: true,
          behaviorMode: "QUESTIONING",
        };

      case "skip_request":
        return {
          action: "MOVE_TO_NEXT_TOPIC",
          directive: "Acknowledge the skip cleanly and transition to the next technical area.",
          targetFocus: "next_domain",
          shouldAdvanceStage: true,
          behaviorMode: "QUESTIONING",
        };

      case "end_request":
        return {
          action: "END_INTERVIEW",
          directive: "Politely accept the candidate's request to conclude the session.",
          targetFocus: "conclusion",
          shouldAdvanceStage: true,
          behaviorMode: "INTRODUCING",
        };

      case "answer":
      default:
        if (understanding.answerCompleteness === "complete") {
          return {
            action: historyLength > 6 ? "MOVE_TO_NEXT_TOPIC" : "CHALLENGE_REASONING",
            directive: "Acknowledge the thorough answer, challenge a scaling bottleneck or failure mode, or move to next stage.",
            targetFocus: "tradeoffs_and_resilience",
            shouldAdvanceStage: historyLength > 6,
            behaviorMode: "CHALLENGING",
          };
        } else if (understanding.answerCompleteness === "partial") {
          return {
            action: "PROBE_DEPTH",
            directive: "Drill deeper into the specific component or mechanism they outlined.",
            targetFocus: "deep_probe",
            shouldAdvanceStage: false,
            behaviorMode: "QUESTIONING",
          };
        } else {
          return {
            action: "ASK_FOLLOW_UP",
            directive: "Ask a targeted follow-up question to help candidate unpack their solution.",
            targetFocus: currentQuestion,
            shouldAdvanceStage: false,
            behaviorMode: "QUESTIONING",
          };
        }
    }
  }
}
