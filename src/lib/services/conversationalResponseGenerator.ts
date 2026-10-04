import { AIProviderRouter } from "./aiProviderRouter.ts";
import type { UnderstandingResult } from "./conversationUnderstandingService.ts";
import type { StrategyDecision } from "./interviewStrategyEngine.ts";
import { InterviewMemory } from "./interviewMemory.ts";

export interface SpokenResponse {
  spokenResponse: string;
  nextState: string;
  nextQuestion?: string;
  reasoningSummary?: string;
}

export interface GeneratorContext {
  candidateTranscript: string;
  understandingResult: UnderstandingResult;
  strategyDecision: StrategyDecision;
  currentQuestion: string;
  role: string;
  interviewerName: string;
  interviewerTitle: string;
  interviewerGender: "male" | "female";
  resumeText?: string;
  projectInfo?: string;
  history?: { role: string; speaker: string; text: string }[];
}

export class ConversationalResponseGenerator {
  /**
   * Sanitizes and validates spoken text to guarantee zero JSON, zero markdown,
   * zero metadata tags, zero preambles, and zero echoing of the candidate's speech.
   */
  public static sanitizeSpokenText(
    text: string,
    candidateUtterance: string,
    unresolvedQuestion: string
  ): string {
    if (!text || typeof text !== "string") {
      return `Coming back to our technical discussion: ${unresolvedQuestion}`;
    }

    // 1. Strip think blocks, code fences, and any JSON blocks
    let clean = text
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
        } else if (parsed.question && typeof parsed.question === "string") {
          clean = parsed.question;
        } else if (parsed.response && typeof parsed.response === "string") {
          clean = parsed.response;
        } else {
          clean = clean.replace(/\{[\s\S]*\}/g, "").trim();
        }
      } catch {
        const match = clean.match(/"(?:spokenResponse|speech|question|response)"\s*:\s*"([^"]+)"/i);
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

    // 4. Meta-monologue / Preamble Stripping:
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

    // 5. Anti-Echo Guard: Never echo candidate's exact words back
    const candNorm = candidateUtterance.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
    const cleanNorm = clean.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
    if (candNorm.length > 3 && (cleanNorm === candNorm || (cleanNorm.startsWith(candNorm) && cleanNorm.length < candNorm.length + 10))) {
      console.warn(`[ConversationalResponseGenerator] Suppressed echo of candidate utterance: "${candidateUtterance}"`);
      return `I hear you. Moving forward with our technical problem: ${unresolvedQuestion}`;
    }

    // 6. Final fallback if text became empty or too short
    if (!clean || clean.length < 5) {
      return `Understood. Let's return to the question at hand: ${unresolvedQuestion}`;
    }

    return InterviewMemory.formatForSpeech(clean);
  }

  /**
   * Generates natural conversational response for TTS.
   */
  public static async generateResponse(ctx: GeneratorContext): Promise<SpokenResponse> {
    const { understandingResult, strategyDecision } = ctx;

    const systemPrompt = `You are ${ctx.interviewerName || "Elena Rostova"}, ${ctx.interviewerTitle || "Principal Technical Architect"} at Veyra, speaking out loud in a live technical interview for a ${ctx.role} role.

INTERVIEW CONTEXT:
- Active Technical Question: "${ctx.currentQuestion}"
- Candidate Utterance: "${ctx.candidateTranscript}"
- Analysis: Intent is ${understandingResult.intent}, meaning: "${understandingResult.meaning}"
- Decided Action: ${strategyDecision.action}
- Strategy Directive: ${strategyDecision.directive}
${understandingResult.candidateQuery ? `- Candidate Question: "${understandingResult.candidateQuery}"` : ""}
${ctx.resumeText ? `- Candidate Background: ${ctx.resumeText.slice(0, 300)}` : ""}

CRITICAL RULES FOR SPOKEN WORDS:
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
      userPrompt: `Generate natural spoken response for: "${ctx.candidateTranscript}"`,
      temperature: 0.3,
      maxTokens: 250,
      jsonMode: false,
    });

    const contentStr = typeof res.content === "string"
      ? res.content
      : typeof res.content === "object" && res.content !== null
      ? (res.content as any).spokenResponse || (res.content as any).speech || JSON.stringify(res.content)
      : String(res.content ?? "");

    const spoken = this.sanitizeSpokenText(contentStr, ctx.candidateTranscript, ctx.currentQuestion);

    return {
      spokenResponse: spoken,
      nextState: strategyDecision.shouldAdvanceStage ? "ADVANCE_STAGE" : "WAITING_FOR_CANDIDATE",
      nextQuestion: spoken,
      reasoningSummary: `${strategyDecision.action}: ${strategyDecision.directive}`,
    };
  }
}
