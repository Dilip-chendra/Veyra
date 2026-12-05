/**
 * QuestionAnswerMappingService — Authoritative Question-Response & Lifecycle Mapping
 *
 * Enforces strict attribution and intent separation:
 * - Differentiates substantive technical answers from interaction intents (mode switches, skips, repeats).
 * - Guarantees non-technical requests (e.g. "Can we switch to live coding?") are NEVER credited as technical evidence.
 * - Tracks authoritative lifecycle states for every interview question and response.
 */

export type QuestionLifecycleState =
  | "QUESTION_GENERATED"
  | "QUESTION_DELIVERED"
  | "QUESTION_PRESENTED"
  | "CANDIDATE_RESPONSE_STARTED"
  | "CANDIDATE_RESPONSE_RECEIVED"
  | "CANDIDATE_RESPONSE_FINALIZED"
  | "RESPONSE_EVALUATED"
  | "CANDIDATE_SKIPPED"
  | "RESPONSE_TIMEOUT"
  | "RECORDING_FAILED"
  | "TRANSCRIPTION_FAILED"
  | "SESSION_INTERRUPTED"
  | "QUESTION_CANCELLED"
  | "QUESTION_REPLACED"
  | "MODE_SWITCHED";

export type ResponseModality =
  | "VERBAL_SPEECH"
  | "TEXT_INPUT"
  | "MONACO_CODE"
  | "SYSTEM_DESIGN_CANVAS";

export type TechnicalEvidenceClassification =
  | "SUBSTANTIVE_TECHNICAL"
  | "SPARSE_TECHNICAL"
  | "INTRODUCTION_ONLY"
  | "NON_TECHNICAL_INTERACTION"
  | "KNOWLEDGE_GAP_ADMISSION"
  | "NO_RESPONSE";

export interface QuestionResponseMapping {
  assessmentId: string;
  interviewId: string;
  questionId: string;
  questionText: string;
  candidateResponse?: string;
  responseId?: string;
  modality: ResponseModality;
  lifecycleState: QuestionLifecycleState;
  isTechnicalEvidence: boolean;
  classification: TechnicalEvidenceClassification;
  interactionIntent?: string;
  wordCount: number;
  timestampSeconds: number;
}

export class QuestionAnswerMappingService {
  /**
   * Checks whether the prompt is an introductory / welcome icebreaker rather than a technical assessment probe.
   */
  public static isIntroductionPrompt(questionText?: string): boolean {
    if (!questionText) return false;
    const lower = questionText.toLowerCase();
    return /\b(introduce yourself|tell me about yourself|kick off our session|your background|walk me through your background|brief overview of your background|welcome\.)\b/i.test(
      lower
    );
  }

  /**
   * Detects pure self-introduction / personal background / college intro utterances with zero technical depth.
   */
  public static isPureIntroductionResponse(text: string, questionText?: string): boolean {
    const trimmed = (text || "").trim();
    if (!trimmed) return false;
    const lower = trimmed.toLowerCase();

    const hasDeepTechnicalMechanism =
      /\b(o\(n|o\(1|o\(log|time complexity|space complexity|database|postgres|sql|nosql|redis|cache|invalidat|kafka|queue|sharding|partition|circuit breaker|rate limit|idempoten|load balanc|microservice|algorithm|mutex|semaphore|deadlock|mutex|kubernetes|docker|latency|throughput|p99|backpressure|consistent hash|replication|failover|backpropagation|gradient|transformer|attention|rag|vector|embedding|chunking|fine-tun|quantization|unit test|exception|retry|exponential backoff)\b/i.test(
        lower
      );

    if (hasDeepTechnicalMechanism) return false;

    const introMarkers =
      /\b(my name is|i am|i'm|hello|hi[,!.\s]|studying|pursuing|b\.?tech|m\.?tech|bachelor|master|college|university|student|graduate|fresher|currently working|years of experience|happy to be here|nice to meet)\b/i.test(
        lower
      );

    if (this.isIntroductionPrompt(questionText) && trimmed.split(/\s+/).length < 90) {
      return true;
    }

    return introMarkers && trimmed.split(/\s+/).length < 65;
  }

  /**
   * Evaluates candidate utterance to determine if it is a genuine technical response
   * or a non-technical interaction intent (e.g. mode switch, skip, pause, pure introduction).
   */
  public static classifyUtterance(
    text: string,
    questionText?: string
  ): {
    isTechnicalEvidence: boolean;
    classification: TechnicalEvidenceClassification;
    interactionIntent?: string;
    targetMode?: "coding" | "whiteboard" | "screen" | "avatar";
  } {
    const trimmed = (text || "").trim();
    if (!trimmed) {
      return {
        isTechnicalEvidence: false,
        classification: "NO_RESPONSE",
        interactionIntent: "silence",
      };
    }

    const lower = trimmed.toLowerCase();

    // 0. Audio / Transcription Defect Handling
    if (/^\s*(\[inaudible\]|\[audio cuts out\]|\[static\]|\.\.\.|\[unintelligible\]|\[silence\])\s*$/i.test(trimmed)) {
      return {
        isTechnicalEvidence: false,
        classification: "NO_RESPONSE",
        interactionIntent: "TRANSCRIPTION_FAILED",
      };
    }

    // 1. Assessment Mode Change Requests (e.g. "Can we switch to live coding?", "Let's do coding round")
    if (
      /\b(can (we|i)|let'?s|could we|i want to|please|switch to|jump to|go to|move to)\s+(do\s+)?(the\s+)?(live\s+)?(coding|code|system design|whiteboard|screen|editor)\b/i.test(lower) ||
      /\b(switch|change|start)\s+(the\s+)?(mode|round)\s+to\s+(coding|code|whiteboard|system design)\b/i.test(lower) ||
      /\bcan we (code|write code|do live coding|do a coding problem|do system design)\b/i.test(lower) ||
      /\b(switch|change|toggle)\s+(the\s+)?(mode|round|interview mode)\b/i.test(lower)
    ) {
      let targetMode: "coding" | "whiteboard" | "screen" | "avatar" = "coding";
      if (lower.includes("whiteboard") || lower.includes("system design")) {
        targetMode = "whiteboard";
      } else if (lower.includes("screen")) {
        targetMode = "screen";
      }
      return {
        isTechnicalEvidence: false,
        classification: "NON_TECHNICAL_INTERACTION",
        interactionIntent: "ASSESSMENT_MODE_CHANGE",
        targetMode,
      };
    }

    // 2. Skip Requests (e.g. "Can we skip this?", "Let's skip", "Pass on this")
    if (/\b(can (we|i)\s+)?(skip|pass|bypass|next question|move on)\b/i.test(lower)) {
      return {
        isTechnicalEvidence: false,
        classification: "NON_TECHNICAL_INTERACTION",
        interactionIntent: "SKIP_REQUEST",
      };
    }

    // 3. Repeat / Clarification Requests
    if (/\b(repeat|say (that|again)|what was the question|didn'?t hear|rephrase|could you repeat)\b/i.test(lower)) {
      return {
        isTechnicalEvidence: false,
        classification: "NON_TECHNICAL_INTERACTION",
        interactionIntent: "REPEAT_REQUEST",
      };
    }

    // 4. Meta / Interview Inquiries
    if (/\b(who are you|what is (this|your role|your task)|are you (an )?ai|how much time|instructions)\b/i.test(lower)) {
      return {
        isTechnicalEvidence: false,
        classification: "NON_TECHNICAL_INTERACTION",
        interactionIntent: "META_INQUIRY",
      };
    }

    // 5. Thinking / Pausing
    if (/\b(give me a (second|moment|minute)|let me think|hmm|hold on|one sec)\b/i.test(lower) && trimmed.split(/\s+/).length < 10) {
      return {
        isTechnicalEvidence: false,
        classification: "NON_TECHNICAL_INTERACTION",
        interactionIntent: "THINKING_PAUSE",
      };
    }

    // 6. Knowledge Gap Admissions (e.g. "I don't know", "Never worked with that")
    if (/\b((i\s+)?(honestly\s+|really\s+)?don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t understand|don'?t really know|no experience)\b/i.test(lower)) {
      return {
        isTechnicalEvidence: true, // Evaluated under Knowledge Gap, but NOT positive evidence
        classification: "KNOWLEDGE_GAP_ADMISSION",
        interactionIntent: "KNOWLEDGE_GAP",
      };
    }

    // 6b. Pure Self-Introduction / Background Greeting (never credit as technical competency evidence)
    if (this.isPureIntroductionResponse(trimmed, questionText)) {
      return {
        isTechnicalEvidence: false,
        classification: "INTRODUCTION_ONLY",
        interactionIntent: "SELF_INTRODUCTION",
      };
    }

    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length < 5) {
      return {
        isTechnicalEvidence: false,
        classification: "NON_TECHNICAL_INTERACTION",
        interactionIntent: "TERSE_GREETING_OR_AFFIRMATION",
      };
    }

    if (words.length < 15) {
      return {
        isTechnicalEvidence: true,
        classification: "SPARSE_TECHNICAL",
        interactionIntent: "TECHNICAL_ANSWER",
      };
    }

    return {
      isTechnicalEvidence: true,
      classification: "SUBSTANTIVE_TECHNICAL",
      interactionIntent: "TECHNICAL_ANSWER",
    };
  }

  /**
   * Maps a set of questions and answers into verified question-response associations.
   */
  public static mapInterviewQuestionsAndAnswers(
    assessmentId: string,
    questions: { id: string; questionText: string; order: number; answers: { id: string; transcriptText: string; durationSeconds: number }[] }[],
    codeEvents?: { code: string; language: string; testResults?: any[] }[]
  ): QuestionResponseMapping[] {
    const mappings: QuestionResponseMapping[] = [];

    for (const q of questions) {
      const joinedAnswers = q.answers && q.answers.length > 0
        ? q.answers.map((a) => a.transcriptText).filter(Boolean).join(" ").trim()
        : "";
      const ans = q.answers && q.answers.length > 0 ? q.answers[q.answers.length - 1] : null;
      const responseText = joinedAnswers;
      const classification = this.classifyUtterance(responseText, q.questionText);
      const words = responseText.split(/\s+/).filter(Boolean).length;

      let lifecycleState: QuestionLifecycleState = "QUESTION_PRESENTED";
      if (!ans || !responseText.trim()) {
        lifecycleState = "RESPONSE_TIMEOUT";
      } else if (classification.interactionIntent === "ASSESSMENT_MODE_CHANGE") {
        lifecycleState = "MODE_SWITCHED";
      } else if (classification.interactionIntent === "SKIP_REQUEST") {
        lifecycleState = "CANDIDATE_SKIPPED";
      } else {
        lifecycleState = "CANDIDATE_RESPONSE_FINALIZED";
      }

      mappings.push({
        assessmentId,
        interviewId: assessmentId,
        questionId: q.id,
        questionText: q.questionText,
        candidateResponse: responseText || undefined,
        responseId: ans?.id,
        modality: "VERBAL_SPEECH",
        lifecycleState,
        isTechnicalEvidence:
          classification.isTechnicalEvidence &&
          classification.classification !== "KNOWLEDGE_GAP_ADMISSION" &&
          classification.classification !== "INTRODUCTION_ONLY",
        classification: classification.classification,
        interactionIntent: classification.interactionIntent,
        wordCount: words,
        timestampSeconds: ans?.durationSeconds || 0,
      });
    }

    // Incorporate coding submissions as Monaco code question mappings
    if (codeEvents && codeEvents.length > 0) {
      codeEvents.forEach((ev, idx) => {
        if (ev.code && ev.code.trim()) {
          mappings.push({
            assessmentId,
            interviewId: assessmentId,
            questionId: `code_task_${idx + 1}`,
            questionText: `Technical Coding Challenge ${idx + 1} (${ev.language})`,
            candidateResponse: ev.code,
            modality: "MONACO_CODE",
            lifecycleState: "CANDIDATE_RESPONSE_FINALIZED",
            isTechnicalEvidence: true,
            classification: "SUBSTANTIVE_TECHNICAL",
            interactionIntent: "CODE_SUBMISSION",
            wordCount: ev.code.split(/\s+/).length,
            timestampSeconds: 0,
          });
        }
      });
    }

    return mappings;
  }

  /**
   * Helper to initialize question lifecycle tracking.
   */
  public static createInitialLifecycle(questionId: string, questionText: string): {
    questionId: string;
    questionText: string;
    state: QuestionLifecycleState;
  } {
    return {
      questionId,
      questionText,
      state: "QUESTION_GENERATED",
    };
  }

  /**
   * Helper to transition question lifecycle state.
   */
  public static transitionLifecycle(
    current: { questionId: string; questionText: string; state: QuestionLifecycleState; finalizedCandidateResponse?: string },
    nextState: QuestionLifecycleState,
    meta?: { finalizedCandidateResponse?: string }
  ) {
    return {
      ...current,
      state: nextState,
      ...(meta?.finalizedCandidateResponse ? { finalizedCandidateResponse: meta.finalizedCandidateResponse } : {}),
    };
  }

  /**
   * Maps transcript turns into structured question and response blocks, checking for duplicates.
   */
  public static mapTranscript(history: { role: string; speaker: string; text: string; timestampSeconds: number }[]): {
    questionId: string;
    questionText: string;
    candidateResponses: { text: string; timestampSeconds: number; isDuplicate: boolean }[];
  }[] {
    const results: {
      questionId: string;
      questionText: string;
      candidateResponses: { text: string; timestampSeconds: number; isDuplicate: boolean }[];
    }[] = [];

    let currentQ: {
      questionId: string;
      questionText: string;
      candidateResponses: { text: string; timestampSeconds: number; isDuplicate: boolean }[];
    } | null = null;
    let qCounter = 0;

    for (const h of history) {
      if (h.role === "interviewer") {
        qCounter++;
        currentQ = {
          questionId: `q-${qCounter}`,
          questionText: h.text,
          candidateResponses: [],
        };
        results.push(currentQ);
      } else if (h.role === "candidate" && currentQ) {
        const isDup = currentQ.candidateResponses.some(
          (r) => r.text.trim().toLowerCase() === h.text.trim().toLowerCase()
        );
        currentQ.candidateResponses.push({
          text: h.text,
          timestampSeconds: h.timestampSeconds,
          isDuplicate: isDup,
        });
      }
    }

    return results;
  }
}
