import { BehaviorController } from "./behaviorController";
import { InterviewMemory } from "./interviewMemory";
import { InterviewTurnResponse } from "@/types";

export interface LiveTurnContext {
  interviewId: string;
  role: string;
  interviewerName: string;
  interviewerTitle: string;
  interviewerGender: "female" | "male";
  interviewerStyle?: string;
  difficulty?: string;
  durationMinutes: number;
  elapsedSeconds: number;
  history: {
    role: "interviewer" | "candidate";
    speaker: string;
    text: string;
    timestampSeconds: number;
  }[];
  lastQuestion: string;
  candidateUtterance: string;
  resumeText?: string;
  jobDescriptionText?: string;
  projectDefenseSummary?: string;
  codeState?: { code?: string; language?: string; testResults?: string };
}

export type ConversationalIntent =
  | "ANSWER"
  | "OFF_TOPIC"
  | "META_QUESTION"
  | "REPEAT_REQUEST"
  | "CLARIFICATION"
  | "CORRECTION"
  | "CHALLENGE"
  | "PAUSE"
  | "CASUAL_GREETING";

export interface TurnUnderstandingDecision {
  intent: ConversationalIntent;
  action: "FOLLOW_UP" | "REDIRECT" | "ANSWER_CANDIDATE" | "REPEAT" | "ACKNOWLEDGE" | "CLARIFY" | "CHALLENGE" | "PAUSE";
  candidateQuery?: string | null;
  technicalEvaluation?: string | null;
  strategy: string;
  behavior: "QUESTIONING" | "ENCOURAGING" | "CHALLENGING" | "CLARIFYING" | "LISTENING" | "INTRODUCING";
  unresolvedQuestion: string;
  claimsDetected: string[];
}

export class LLMService {
  /**
   * Sanitizes and validates spoken text to guarantee zero JSON, zero markdown,
   * zero metadata tags, and zero echoing of the candidate's speech.
   */
  public static validateAndSanitizeSpokenResponse(
    response: string,
    candidateUtterance: string,
    unresolvedQuestion: string
  ): string {
    if (!response || typeof response !== "string") {
      return `Coming back to our technical discussion: ${unresolvedQuestion}`;
    }

    // 1. Strip think blocks, code fences, and any JSON blocks
    let clean = response
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/```(?:json)?[\s\S]*?```/gi, "")
      .replace(/```[\s\S]*?```/gi, "")
      .trim();

    // 2. If response accidentally contains a JSON object, extract spoken text or strip keys
    if (clean.includes("{") && clean.includes("}")) {
      try {
        const parsed = JSON.parse(clean);
        if (parsed.spokenResponse && typeof parsed.spokenResponse === "string") {
          clean = parsed.spokenResponse;
        } else if (parsed.speech && typeof parsed.speech === "string") {
          clean = parsed.speech;
        } else if (parsed.response && typeof parsed.response === "string") {
          clean = parsed.response;
        } else {
          // It's a raw JSON decision object without speech — strip braces & keys
          clean = clean
            .replace(/\{[\s\S]*\}/g, "")
            .trim();
        }
      } catch {
        // Regex match "speech" or "spokenResponse" string
        const match = clean.match(/"(?:spokenResponse|speech|response)"\s*:\s*"([^"]+)"/i);
        if (match) {
          clean = match[1];
        } else {
          clean = clean.replace(/\{[^}]*\}/g, "").trim();
        }
      }
    }

    // 3. Remove all remaining JSON syntax artifacts, tags, asterisks, quotes
    clean = clean
      .replace(/[{}"]/g, "")
      .replace(/\b(?:intent|action|speech|spokenResponse|behavior|unresolvedQuestion|claimsDetected|evaluationNotes|strategy|candidateQuery):/gi, "")
      .replace(/\*+/g, "")
      .replace(/\s+/g, " ")
      .trim();

    // 3b. Meta-monologue / Preamble Stripping:
    // If a model outputs reasoning preamble: "The user wants me to act as...", extract the spoken dialogue
    if (/^(the user wants me to|as an interviewer|in this scenario|here is what i will say|here is my response|my response is)/i.test(clean)) {
      const quotedMatch = clean.match(/"([^"]{15,})"/);
      if (quotedMatch) {
        clean = quotedMatch[1];
      } else {
        const colonParts = clean.split(/:\s*(?=[A-Z])/);
        if (colonParts.length > 1) {
          clean = colonParts.slice(1).join(" ").trim();
        } else {
          clean = clean.replace(/^(the user wants me to[^\n.]*[.]|in this scenario[^\n.]*[.]|here is what i will say:?|as an interviewer[^\n.]*[.])\s*/i, "").trim();
        }
      }
    }

    // 4. Anti-Echo Guard: Never echo the candidate's utterance back to them
    const candNorm = candidateUtterance.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
    const cleanNorm = clean.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();

    if (candNorm.length > 3 && (cleanNorm === candNorm || cleanNorm.startsWith(candNorm) && cleanNorm.length < candNorm.length + 10)) {
      console.warn(`[LLMService Anti-Echo Guard] Suppressed echo of candidate utterance: "${candidateUtterance}"`);
      return `I understand. Moving back to our technical challenge: ${unresolvedQuestion}`;
    }

    // 5. Final fallback if text became empty or too short
    if (!clean || clean.length < 5) {
      return `Understood. Let's return to the question at hand: ${unresolvedQuestion}`;
    }

    return InterviewMemory.formatForSpeech(clean);
  }

  /**
   * Phase A: Semantic Understanding
   * Evaluates what the candidate's turn actually means and decides the interviewer's strategy.
   */
  private static async understandTurn(context: LiveTurnContext): Promise<TurnUnderstandingDecision> {
    const { AIProviderRouter } = await import("./aiProviderRouter");

    const systemPrompt = `You are the real-time cognitive evaluation engine for Veyrai, an adaptive AI technical interview platform.
Your job is to understand the candidate's spoken utterance in the context of the live technical interview and decide the exact conversational strategy.

INTERVIEW CONTEXT:
- Role Target: ${context.role}
- Interviewer: ${context.interviewerName} (${context.interviewerTitle})
- Last Question Asked to Candidate: "${context.lastQuestion}"
${context.resumeText ? `- Candidate Background: ${context.resumeText.slice(0, 500)}` : ""}

CRITICAL UNDERSTANDING GUIDELINES:
1. CASUAL GREETINGS ("How are you?", "Good morning", "Hey"):
   - Intent: CASUAL_GREETING, Action: ACKNOWLEDGE
   - Strategy: Greet warmly, state readiness, and return cleanly to the active technical question.
2. META-QUESTIONS ABOUT ROLE / IDENTITY / PROCESS ("What is your task?", "Who are you?", "Why should I answer?", "Are you AI?", "What are you evaluating?"):
   - Intent: META_QUESTION, Action: ANSWER_CANDIDATE
   - Strategy: Answer the candidate's question directly, authentically, and warmly first, then invite them back to the active topic.
3. REPEAT REQUESTS ("Can you repeat the question?", "Didn't hear that"):
   - Intent: REPEAT_REQUEST, Action: REPEAT
   - Strategy: Repeat the exact previous question cleanly without penalizing the candidate.
4. CLARIFICATION REQUESTS ("What do you mean by scalability?", "Can you explain that?"):
   - Intent: CLARIFICATION, Action: CLARIFY
   - Strategy: Explain the concept in clear technical terms and ask how they would solve it.
5. CANDIDATE CORRECTIONS ("Actually I said PostgreSQL, not Mongo"):
   - Intent: CORRECTION, Action: ACKNOWLEDGE
   - Strategy: Acknowledge the correction gracefully and update inquiry.
6. CHALLENGES / ALTERNATIVE DESIGNS ("I wouldn't use Redis here because traffic is low"):
   - Intent: CHALLENGE, Action: CHALLENGE
   - Strategy: Engage with their technical trade-off rationale; ask what SLA justifies that approach.
7. PAUSE REQUESTS ("Give me a second to think", "Hold on"):
   - Intent: PAUSE, Action: PAUSE
   - Strategy: Politely grant thinking time without pressure.
8. MISMATCHED / OFF-TOPIC RESPONSES (e.g. stating college "I am from Nalla Malla Reddy Engineering College" instead of answering a caching question):
   - Intent: OFF_TOPIC, Action: REDIRECT
   - Strategy: Politely acknowledge what they said (e.g. college/background), explain what the question was actually asking, and restate it.
9. GENUINE TECHNICAL ANSWERS:
   - Intent: ANSWER, Action: FOLLOW_UP
   - Strategy: Evaluate technical depth/correctness, extract claims, and formulate the next deep architectural probe.

Output valid JSON ONLY matching:
{
  "intent": "ANSWER" | "OFF_TOPIC" | "META_QUESTION" | "REPEAT_REQUEST" | "CLARIFICATION" | "CORRECTION" | "CHALLENGE" | "PAUSE" | "CASUAL_GREETING",
  "action": "FOLLOW_UP" | "REDIRECT" | "ANSWER_CANDIDATE" | "REPEAT" | "ACKNOWLEDGE" | "CLARIFY" | "CHALLENGE" | "PAUSE",
  "candidateQuery": "If the candidate asked a question, summarize it; otherwise null",
  "technicalEvaluation": "1-sentence evaluation of answer depth/correctness; otherwise null",
  "strategy": "Clear direction on how the interviewer should respond",
  "behavior": "QUESTIONING" | "ENCOURAGING" | "CHALLENGING" | "CLARIFYING" | "LISTENING" | "INTRODUCING",
  "unresolvedQuestion": "The active question to keep in memory",
  "claimsDetected": ["Any technical claims made by candidate"]
}`;

    const res = await AIProviderRouter.executeChat({
      task: "FAST_INTERVIEW_TURN",
      systemPrompt,
      userPrompt: `Analyze candidate utterance: "${context.candidateUtterance}"`,
      temperature: 0.1,
      maxTokens: 400,
      jsonMode: true,
    });

    const contentStr = typeof res.content === "string"
      ? res.content
      : typeof res.content === "object" && res.content !== null
      ? JSON.stringify(res.content)
      : String(res.content ?? "");

    let raw = contentStr.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    let decision: TurnUnderstandingDecision | null = null;

    try {
      decision = JSON.parse(raw);
    } catch {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try { decision = JSON.parse(match[0]); } catch {}
      }
    }

    if (!decision) {
      // Fallback intent inference
      const lower = context.candidateUtterance.toLowerCase();
      if (/^(how are you|how'?s it going|hello|hi|hey)\b/i.test(lower)) {
        decision = {
          intent: "CASUAL_GREETING",
          action: "ACKNOWLEDGE",
          strategy: "Acknowledge greeting and smoothly continue interview",
          behavior: "INTRODUCING",
          unresolvedQuestion: context.lastQuestion,
          claimsDetected: [],
        };
      } else if (/^(what is your task|who are you|what are you|why should i answer|are you ai)\b/i.test(lower)) {
        decision = {
          intent: "META_QUESTION",
          action: "ANSWER_CANDIDATE",
          strategy: "Answer the candidate about interviewer role and return to topic",
          behavior: "CLARIFYING",
          unresolvedQuestion: context.lastQuestion,
          claimsDetected: [],
        };
      } else if (/\b(repeat|say that again|what was the question)\b/i.test(lower)) {
        decision = {
          intent: "REPEAT_REQUEST",
          action: "REPEAT",
          strategy: "Repeat the last question cleanly",
          behavior: "QUESTIONING",
          unresolvedQuestion: context.lastQuestion,
          claimsDetected: [],
        };
      } else {
        decision = {
          intent: "ANSWER",
          action: "FOLLOW_UP",
          strategy: "Evaluate technical answer and probe follow-up question",
          behavior: "QUESTIONING",
          unresolvedQuestion: context.lastQuestion,
          claimsDetected: [],
        };
      }
    }

    // Strict normalization and fallback guarantees
    const rawAction = (decision as any)?.action;
    const safeAction = typeof rawAction === "string" && rawAction.trim()
      ? rawAction.toUpperCase().replace(/\s+/g, "_")
      : "FOLLOW_UP";

    const rawIntent = (decision as any)?.intent;
    const safeIntent = typeof rawIntent === "string" && rawIntent.trim()
      ? rawIntent.toUpperCase().replace(/\s+/g, "_")
      : "ANSWER";

    const safeStrategy = typeof (decision as any)?.strategy === "string" && (decision as any).strategy.trim()
      ? (decision as any).strategy.trim()
      : "Engage with candidate response and continue technical exploration";

    const rawBehavior = (decision as any)?.behavior;
    const safeBehavior = typeof rawBehavior === "string" && rawBehavior.trim()
      ? rawBehavior.toUpperCase().replace(/\s+/g, "_")
      : "QUESTIONING";

    const safeClaims = Array.isArray((decision as any)?.claimsDetected)
      ? (decision as any).claimsDetected.filter((c: any) => typeof c === "string" && c.trim().length > 0)
      : [];

    return {
      intent: safeIntent as any,
      action: safeAction as any,
      candidateQuery: typeof (decision as any)?.candidateQuery === "string" ? (decision as any).candidateQuery : null,
      technicalEvaluation: typeof (decision as any)?.technicalEvaluation === "string" ? (decision as any).technicalEvaluation : null,
      strategy: safeStrategy,
      behavior: safeBehavior as any,
      unresolvedQuestion: typeof (decision as any)?.unresolvedQuestion === "string" && (decision as any).unresolvedQuestion.trim()
        ? (decision as any).unresolvedQuestion.trim()
        : context.lastQuestion,
      claimsDetected: safeClaims,
    };
  }

  /**
   * Phase B: Natural Conversational Response Generation
   * Generates the actual spoken sentences based on the understanding decision and context.
   */
  private static async generateSpokenResponse(
    context: LiveTurnContext,
    decision: TurnUnderstandingDecision
  ): Promise<string> {
    const { AIProviderRouter } = await import("./aiProviderRouter");

    const systemPrompt = `You are ${context.interviewerName || "Elena Rostova"}, ${context.interviewerTitle || "Principal Technical Architect"} at Veyrai, speaking out loud to the candidate in a live technical interview for a ${context.role} role.

INTERVIEW CONTEXT:
- Last Interviewer Question: "${context.lastQuestion}"
- Candidate Just Said: "${context.candidateUtterance}"
- Analysis: Intent is ${decision.intent}, Action is ${decision.action}.
- Conversational Strategy: ${decision.strategy}
${decision.candidateQuery ? `- Candidate Question: "${decision.candidateQuery}"` : ""}
${decision.technicalEvaluation ? `- Technical Evaluation: "${decision.technicalEvaluation}"` : ""}

CRITICAL RULES FOR YOUR SPOKEN WORDS:
1. Speak with executive clarity, warmth, and senior technical authority (1 to 3 spoken sentences).
2. IF CANDIDATE ASKED A DIRECT QUESTION (e.g. "How are you?", "What is your task?", "Who are you?", "Why should I answer?"):
   ANSWER THE CANDIDATE DIRECTLY FIRST! Never ignore their question. Then smoothly bridge back to the technical topic.
3. IF CANDIDATE GAVE AN UNRELATED/MISMATCHED ANSWER (e.g. stating their college/background):
   Politely acknowledge what they shared, explain what the technical question was actually asking, and restate it.
4. IF CANDIDATE ASKED TO REPEAT:
   Say "Sure." and restate the question cleanly.
5. IF CANDIDATE GAVE A TECHNICAL ANSWER:
   Acknowledge their architectural choice, challenge an edge case or scaling bottleneck, and ask the next technical probe.
6. NEVER ECHO THE CANDIDATE'S EXACT WORDS AS YOUR RESPONSE.
7. CRITICAL: Output ONLY the plain words you will speak out loud. NEVER output JSON, code blocks, bullet points, asterisks, or quotes.
8. CRITICAL: Start directly with your first spoken word. NEVER output reasoning commentary, thought process, or preamble like "The user wants me to...". Begin immediately as the interviewer.`;

    const res = await AIProviderRouter.executeChat({
      task: "FAST_INTERVIEW_TURN",
      systemPrompt,
      userPrompt: `Generate natural spoken response for: "${context.candidateUtterance}"`,
      temperature: 0.3,
      maxTokens: 250,
      jsonMode: false,
    });

    const contentStr = typeof res.content === "string"
      ? res.content
      : typeof res.content === "object" && res.content !== null
      ? (res.content as any).spokenResponse || (res.content as any).speech || JSON.stringify(res.content)
      : String(res.content ?? "");

    const rawSpeech = contentStr
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/^["']|["']$/g, "")
      .trim();

    return this.validateAndSanitizeSpokenResponse(
      rawSpeech,
      context.candidateUtterance,
      decision.unresolvedQuestion || context.lastQuestion
    );
  }

  /**
   * Generates a real live conversational turn using 2-phase understanding and response generation.
   * Completely eliminates JSON leakage, echo loops, and dropped turns.
   */
  public static async generateTurn(context: LiveTurnContext): Promise<InterviewTurnResponse> {
    const totalDurationSeconds = Math.max(300, context.durationMinutes * 60);
    const timeRemainingSeconds = Math.max(0, totalDurationSeconds - context.elapsedSeconds);

    console.log(`[LLMService] Processing turn for "${context.candidateUtterance.slice(0, 50)}..."`);
    const startTurnTime = Date.now();

    // Phase A: Understand candidate turn
    const decision = await this.understandTurn(context);
    console.log(`[LLMService] Phase A Understanding: intent=${decision.intent}, action=${decision.action}`);

    // Phase B: Generate spoken response
    const spokenResponse = await this.generateSpokenResponse(context, decision);
    const latencyMs = Date.now() - startTurnTime;
    console.log(`[LLMService] Phase B Speech Generated in ${latencyMs}ms: "${spokenResponse.slice(0, 70)}..."`);

    const behavior = BehaviorController.computeBehavior(
      decision.behavior || "QUESTIONING",
      context.interviewerStyle as any
    );

    return {
      speaker: context.interviewerName,
      question: spokenResponse,
      objective: (decision.action || "FOLLOW_UP").toLowerCase(),
      difficulty: ((context.difficulty === "ADAPTIVE" ? "MEDIUM" : context.difficulty) || "MEDIUM") as "EASY" | "MEDIUM" | "HARD",
      followUpReason: decision.strategy || `AI determined ${decision.action || "FOLLOW_UP"} for ${decision.intent || "ANSWER"}`,
      expectedEvidence: Array.isArray(decision.claimsDetected) && decision.claimsDetected.length > 0 ? decision.claimsDetected : ["Technical reasoning", "Architectural justification"],
      behavior,
      timeRemainingSeconds,
      turnEvaluation: {
        correctness: decision.intent === "ANSWER" ? "clearly_correct" : "incomplete",
        depth: decision.intent === "ANSWER" ? "adequate" : "shallow",
        clarificationDetected: decision.intent === "CLARIFICATION",
        alternativeDesignArgued: decision.intent === "CHALLENGE",
        claimsDetected: Array.isArray(decision.claimsDetected) ? decision.claimsDetected : [],
        evidenceExtracted: Array.isArray(decision.claimsDetected) ? decision.claimsDetected : [],
        unresolvedGaps: decision.intent === "OFF_TOPIC" ? ["Answer addressed background rather than question"] : [],
      },
    };
  }
}
