import { AIProviderRouter } from "./aiProviderRouter.ts";

export type ConversationalIntent =
  | "answer"
  | "clarification"
  | "repeat_request"
  | "meta_question"
  | "greeting"
  | "correction"
  | "disagreement"
  | "thinking"
  | "pause"
  | "knowledge_gap"
  | "off_topic"
  | "question_back"
  | "skip_request"
  | "mode_change_request"
  | "end_request"
  | "unknown";

export interface UnderstandingResult {
  intent: ConversationalIntent;
  meaning: string;
  answerCompleteness: "none" | "partial" | "complete";
  confidence: number;
  entities: string[];
  shouldAdvanceInterview: boolean;
  shouldAskFollowUp: boolean;
  shouldRepeatQuestion: boolean;
  candidateQuery?: string | null;
  targetMode?: "coding" | "whiteboard" | "screen" | "avatar";
}

export interface UnderstandingInput {
  candidateTranscript: string;
  conversationHistory: { role: string; speaker: string; text: string }[];
  candidateProfile?: any;
  currentInterviewState?: string;
  currentQuestion: string;
  interviewType?: string;
}

export class ConversationUnderstandingService {
  /**
   * Evaluates the candidate's spoken utterance in context of current question and interview history.
   * Internal decision data only - NEVER spoken to candidate.
   */
  public static async understandUtterance(input: UnderstandingInput): Promise<UnderstandingResult> {
    const transcript = input.candidateTranscript.trim();
    if (!transcript) {
      return {
        intent: "thinking",
        meaning: "Candidate remained silent or paused",
        answerCompleteness: "none",
        confidence: 0.9,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      };
    }

    const systemPrompt = `You are the real-time cognitive evaluation engine for Veyrai Human Interviewer.
Your role is to classify the candidate's spoken utterance into precise semantic intent and meaning.

CURRENT INTERVIEW CONTEXT:
- Active Question Asked to Candidate: "${input.currentQuestion}"
- Interview Type: ${input.interviewType || "TECHNICAL"}
${input.candidateProfile?.targetRole ? `- Candidate Target Role: ${input.candidateProfile.targetRole} (${input.candidateProfile.experienceLevel || "Senior"})` : ""}
${input.candidateProfile?.technicalDomains?.length ? `- Candidate Stated Domains: ${input.candidateProfile.technicalDomains.join(", ")}` : ""}
${input.candidateProfile?.projectName ? `- Relevant Candidate Project: ${input.candidateProfile.projectName} (Stack: ${input.candidateProfile.projectTechStack || ""})` : ""}
${input.candidateProfile?.targetCompanies ? `- Target Company Standards: ${input.candidateProfile.targetCompanies}` : ""}
${input.candidateProfile?.interviewGoals ? `- Candidate Goals for Session: ${input.candidateProfile.interviewGoals}` : ""}

INTENT DEFINITIONS:
- "greeting": Casual pleasantries ("Hello", "Hi", "Good morning", "How are you?").
- "meta_question": Inquiries about the interviewer, process, identity, or AI ("Who are you?", "What is your task?", "Why should I answer?", "Are you an AI?").
- "repeat_request": Asking to repeat or rephrase the question ("Can you repeat that?", "Didn't hear you", "Say again").
- "clarification": Asking for clarification on terms ("What do you mean by high availability?", "Are you referring to throughput?").
- "question_back": Asking the interviewer a technical or context question before answering.
- "correction" / "disagreement": Correcting something previously stated or challenging an assumption.
- "off_topic": Unrelated response (e.g. answering with college name/background when asked an architectural question).
- "knowledge_gap": Stating lack of knowledge, unfamiliarity, or no prior experience with a technology or concept ("I don't know how chunking works", "I haven't worked with embeddings", "Not familiar with Redis", "I don't know the answer").
- "thinking": Candidate asking for a brief moment to ponder or calculate ("Let me think for a second", "Give me a moment", "Hmm, let me work through this").
- "skip_request": Explicit request to bypass or skip the current topic/question ("Can we skip this?", "Let's skip", "Pass on this").
- "mode_change_request": Request to change interaction mode (e.g. "Can we switch to live coding?", "Let's do coding round", "Can we do whiteboard?").
- "end_request": Explicitly wishing to conclude or end the interview.
- "answer": An actual attempt to address the question (can be partial, complete, or superficial).

OUTPUT STRICT JSON ONLY:
{
  "intent": "answer" | "clarification" | "repeat_request" | "meta_question" | "greeting" | "correction" | "disagreement" | "knowledge_gap" | "thinking" | "off_topic" | "question_back" | "skip_request" | "mode_change_request" | "end_request" | "unknown",
  "meaning": "1-sentence summary of what the candidate expressed",
  "answerCompleteness": "none" | "partial" | "complete",
  "confidence": 0.0 to 1.0,
  "entities": ["any technical technologies, frameworks, or concepts mentioned"],
  "shouldAdvanceInterview": true | false,
  "shouldAskFollowUp": true | false,
  "shouldRepeatQuestion": true | false,
  "candidateQuery": "The exact question asked by candidate if any, otherwise null"
}`;

    // Fast deterministic check for non-technical interaction intents
    const lower = transcript.toLowerCase();
    const words = lower.split(/\s+/).filter(Boolean);

    // 1. Mode Change Request
    if (
      /\b(can (we|i)|let'?s|could we|i want to|please|switch to|jump to|go to|move to)\s+(the\s+)?(live\s+)?(coding|code|system design|whiteboard|screen|editor)\b/i.test(lower) ||
      /\b(switch|change|start)\s+(the\s+)?(mode|round)\s+to\s+(coding|code|whiteboard|system design)\b/i.test(lower) ||
      /\bcan we (code|write code|do live coding|do a coding problem)\b/i.test(lower)
    ) {
      let targetMode: "coding" | "whiteboard" | "screen" | "avatar" = "coding";
      if (lower.includes("whiteboard") || lower.includes("system design")) targetMode = "whiteboard";
      else if (lower.includes("screen")) targetMode = "screen";

      return {
        intent: "mode_change_request",
        meaning: "Candidate requested to switch interview mode",
        answerCompleteness: "none",
        confidence: 0.98,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
        targetMode,
      };
    }

    // 2. Greetings
    if (/^(hello|hi|hey|good morning|good afternoon|good evening|howdy|greetings)\b/i.test(lower) && words.length <= 4) {
      return {
        intent: "greeting",
        meaning: "Candidate greeted the interviewer",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      };
    }

    // 3. Repeat Request
    if (/\b(can you (please )?repeat|could you (please )?repeat|repeat that|repeat the question|say that again|what was the question|didn'?t catch that|rephrase|pardon|pardon me)\b/i.test(lower)) {
      return {
        intent: "repeat_request",
        meaning: "Candidate asked to repeat the question",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: true,
      };
    }

    // 4. Meta Questions
    if (/^(what is your task|who are you|what are you|why should i answer|are you (an? )?ai)\b/i.test(lower)) {
      return {
        intent: "meta_question",
        meaning: "Candidate asked about the interviewer's role or identity",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
        candidateQuery: transcript,
      };
    }

    // 4b. Clarification Request ("I don't understand what you mean", "What do you mean by...", "Can you clarify...")
    if (
      /\b(i don'?t understand (what you mean|the question|that|this)|what do you mean|could you clarify|can you clarify|clarify what you|not sure what you'?re asking|explain what you mean)\b/i.test(
        lower
      )
    ) {
      return {
        intent: "clarification",
        meaning: "Candidate requested clarification on the interviewer's question",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
        candidateQuery: transcript,
      };
    }

    // 5. Knowledge Gap
    if (/\b(i don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t really know|no experience)\b/i.test(lower)) {
      return {
        intent: "knowledge_gap",
        meaning: "Candidate transparently acknowledged not knowing or not having experience with the queried topic",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: true,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      };
    }

    // 6. Thinking Pause
    if (/\b(give me a (second|moment|minute|sec)|let me think|give me a sec|let me pause|let me work through this)\b/i.test(lower)) {
      return {
        intent: "thinking",
        meaning: "Candidate expressed needing a brief moment to formulate thoughts",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      };
    }

    // 7. Skip Request
    if (/\b(can we skip|let'?s skip|skip this|next question|pass on this|move on)\b/i.test(lower)) {
      return {
        intent: "skip_request",
        meaning: "Candidate explicitly requested to skip the question",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: true,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      };
    }

    try {
      const res = await AIProviderRouter.executeChat({
        task: "FAST_INTERVIEW_TURN",
        systemPrompt,
        userPrompt: `Analyze candidate utterance: "${transcript}"`,
        temperature: 0.1,
        maxTokens: 400,
        jsonMode: true,
      });

      const content = typeof res.content === "string" ? res.content : JSON.stringify(res.content);
      const clean = content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      const parsed = JSON.parse(clean);

      return {
        intent: parsed.intent || "answer",
        meaning: parsed.meaning || "Candidate gave response to question",
        answerCompleteness: parsed.answerCompleteness || (parsed.intent === "answer" ? "partial" : "none"),
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.85,
        entities: Array.isArray(parsed.entities) ? parsed.entities : [],
        shouldAdvanceInterview: Boolean(parsed.shouldAdvanceInterview),
        shouldAskFollowUp: Boolean(parsed.shouldAskFollowUp),
        shouldRepeatQuestion: Boolean(parsed.shouldRepeatQuestion || parsed.intent === "repeat_request"),
        candidateQuery: parsed.candidateQuery || null,
      };
    } catch (err) {
      // Deterministic semantic fallback
      const lower = transcript.toLowerCase();
      if (/^(hello|hi|hey|good morning|how are you|how'?s it going)\b/i.test(lower)) {
        return {
          intent: "greeting",
          meaning: "Candidate greeted the interviewer",
          answerCompleteness: "none",
          confidence: 0.95,
          entities: [],
          shouldAdvanceInterview: false,
          shouldAskFollowUp: false,
          shouldRepeatQuestion: false,
        };
      }
      if (/^(what is your task|who are you|what are you|why should i answer|are you ai)\b/i.test(lower)) {
        return {
          intent: "meta_question",
          meaning: "Candidate asked about the interviewer's role or identity",
          answerCompleteness: "none",
          confidence: 0.95,
          entities: [],
          shouldAdvanceInterview: false,
          shouldAskFollowUp: false,
          shouldRepeatQuestion: false,
          candidateQuery: transcript,
        };
      }
      if (/\b(repeat|say that again|what was the question|rephrase)\b/i.test(lower)) {
        return {
          intent: "repeat_request",
          meaning: "Candidate asked to repeat the question",
          answerCompleteness: "none",
          confidence: 0.95,
          entities: [],
          shouldAdvanceInterview: false,
          shouldAskFollowUp: false,
          shouldRepeatQuestion: true,
        };
      }

      if (/\b(i don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t understand|don'?t really know|no experience)\b/i.test(lower)) {
        return {
          intent: "knowledge_gap",
          meaning: "Candidate transparently acknowledged not knowing or not having experience with the queried topic",
          answerCompleteness: "none",
          confidence: 0.95,
          entities: [],
          shouldAdvanceInterview: true,
          shouldAskFollowUp: false,
          shouldRepeatQuestion: false,
        };
      }

      if (/\b(give me a second|let me think|give me a moment|let me pause|give me a minute)\b/i.test(lower)) {
        return {
          intent: "thinking",
          meaning: "Candidate expressed needing a brief moment to formulate thoughts",
          answerCompleteness: "none",
          confidence: 0.95,
          entities: [],
          shouldAdvanceInterview: false,
          shouldAskFollowUp: false,
          shouldRepeatQuestion: false,
        };
      }
      if (/\b(skip|can we skip|next question|pass on this)\b/i.test(lower)) {
        return {
          intent: "skip_request",
          meaning: "Candidate explicitly requested to skip the question",
          answerCompleteness: "none",
          confidence: 0.95,
          entities: [],
          shouldAdvanceInterview: true,
          shouldAskFollowUp: false,
          shouldRepeatQuestion: false,
        };
      }

      return {
        intent: "answer",
        meaning: "Candidate provided technical statement",
        answerCompleteness: "partial",
        confidence: 0.7,
        entities: [],
        shouldAdvanceInterview: true,
        shouldAskFollowUp: true,
        shouldRepeatQuestion: false,
      };
    }
  }
}
