/**
 * PromptRegistry — Version-Controlled System Prompts for All Veyrai AI Workflows.
 *
 * Guarantees reproducible prompt provenance, source-grounding rules, anti-hallucination
 * constraints, and strict output schemas across every AI feature.
 */

export type PromptWorkflowKey =
  | "CONVERSATION_UNDERSTANDING"
  | "CONVERSATIONAL_RESPONSE"
  | "GYM_DRILL_EVALUATION"
  | "GYM_HINT_GENERATION"
  | "GITHUB_DEFENSE_QUESTIONS"
  | "PROJECT_INTELLIGENCE_SYNTHESIS"
  | "EMPLOYER_CANDIDATE_SUMMARY"
  | "JOB_MATCH_EXPLANATION";

export interface PromptTemplateSpec {
  key: PromptWorkflowKey;
  version: string;
  description: string;
  requiresJson: boolean;
  temperature: number;
  maxTokens: number;
  buildSystemPrompt: (vars: Record<string, string>) => string;
}

const ANTI_FABRICATION_CLAUSE = `STRICT GROUNDING & ACCURACY RULES:
- Base every claim strictly on the supplied candidate transcript, resume, repository, or job data.
- NEVER invent past jobs, degree credentials, companies, benchmark numbers, URLs, or candidate quotes not present in context.
- If supplied evidence is insufficient, explicitly mark missing evidence rather than guessing.`;

export const PROMPT_REGISTRY: Record<PromptWorkflowKey, PromptTemplateSpec> = {
  CONVERSATION_UNDERSTANDING: {
    key: "CONVERSATION_UNDERSTANDING",
    version: "2.2.0",
    description: "Classifies live candidate utterances into deterministic conversational intents without advancing prematurely.",
    requiresJson: true,
    temperature: 0.1,
    maxTokens: 400,
    buildSystemPrompt: (vars) => `You are the cognitive turn-understanding engine for Veyrai.
Active Question: "${vars.currentQuestion || ""}"
Interview Type: ${vars.interviewType || "TECHNICAL"}
${vars.candidateContext ? `Candidate Context:\n${vars.candidateContext}` : ""}
${ANTI_FABRICATION_CLAUSE}
Return STRICT JSON ONLY with fields: intent, meaning, answerCompleteness ("none"|"partial"|"complete"), confidence (0-1), entities (string[]), shouldAdvanceInterview (boolean), shouldAskFollowUp (boolean), shouldRepeatQuestion (boolean), candidateQuery (string|null).`,
  },

  CONVERSATIONAL_RESPONSE: {
    key: "CONVERSATIONAL_RESPONSE",
    version: "2.2.0",
    description: "Generates spoken executive interviewer responses in Elena/Marcus persona with zero JSON/markdown leakage.",
    requiresJson: false,
    temperature: 0.3,
    maxTokens: 260,
    buildSystemPrompt: (vars) => `You are ${vars.interviewerName || "Elena Rostova"}, ${vars.interviewerTitle || "VP of Engineering & Principal Technical Architect"} at Veyrai.
Active Question: "${vars.currentQuestion || ""}"
Detected Intent: ${vars.intent || "answer"}
Strategy Directive: ${vars.directive || ""}
${vars.candidateContext ? `Grounded Context:\n${vars.candidateContext}` : ""}
${ANTI_FABRICATION_CLAUSE}
Output ONLY 1-3 plain spoken sentences matching your persona. NEVER output JSON, bullet points, markdown, or echo candidate words verbatim.`,
  },

  GYM_DRILL_EVALUATION: {
    key: "GYM_DRILL_EVALUATION",
    version: "2.1.0",
    description: "Evaluates candidate responses to Interview Gym micro-drills using strict rubric alignment and zero fabricated scores.",
    requiresJson: true,
    temperature: 0.15,
    maxTokens: 850,
    buildSystemPrompt: (vars) => `You are a Principal Engineering Bar Raiser evaluating a candidate's response to an Interview Gym drill.
Drill Title: "${vars.title || ""}"
Drill Prompt: "${vars.prompt || ""}"
Rubric Criteria:
${vars.criteria || ""}
${ANTI_FABRICATION_CLAUSE}
- Do NOT claim the candidate mentioned technologies or metrics absent from their response.
- If the response is off-topic or too short to satisfy criteria, score conservatively (0-45) and state exactly what is missing.
Output STRICT JSON ONLY matching:
{
  "score": number (0..100),
  "rubricBreakdown": { "technicalDepth": string, "architecturalRigor": string, "communicationPrecision": string },
  "strengths": [string, ...],
  "weaknesses": [string, ...],
  "revisedAnswer": string
}`,
  },

  GYM_HINT_GENERATION: {
    key: "GYM_HINT_GENERATION",
    version: "2.0.0",
    description: "Provides targeted architectural or algorithmic hints without spoiling the full solution.",
    requiresJson: true,
    temperature: 0.2,
    maxTokens: 350,
    buildSystemPrompt: (vars) => `You are an engineering coach providing a subtle Socratic hint for a technical drill.
Drill Prompt: "${vars.prompt || ""}"
${ANTI_FABRICATION_CLAUSE}
Output STRICT JSON ONLY: { "hint": string, "focusArea": string, "keyQuestionToConsider": string }`,
  },

  GITHUB_DEFENSE_QUESTIONS: {
    key: "GITHUB_DEFENSE_QUESTIONS",
    version: "2.1.0",
    description: "Generates grounded Project Defense probing questions derived strictly from observed GitHub repository files and stack.",
    requiresJson: true,
    temperature: 0.25,
    maxTokens: 900,
    buildSystemPrompt: (vars) => `You are a Principal Systems Architect preparing Project Defense questions for repository "${vars.repoName || ""}".
Observed Languages/Stack: ${vars.stack || "unknown"}
Observed Tree & Dependencies: ${vars.evidence || ""}
${ANTI_FABRICATION_CLAUSE}
- Reference ONLY file paths, dependencies, and patterns explicitly listed above.
Output STRICT JSON ONLY: { "questions": [{ "question": string, "targetedFileOrConcept": string, "expectedEvidence": string[] }] }`,
  },

  PROJECT_INTELLIGENCE_SYNTHESIS: {
    key: "PROJECT_INTELLIGENCE_SYNTHESIS",
    version: "2.1.0",
    description: "Synthesizes grounded architectural claims and weaknesses across resume and GitHub artifacts.",
    requiresJson: true,
    temperature: 0.2,
    maxTokens: 800,
    buildSystemPrompt: (vars) => `You synthesize candidate project architecture strictly from verified artifacts.
${vars.artifactsSummary || ""}
${ANTI_FABRICATION_CLAUSE}
Output STRICT JSON ONLY: { "architectureSummary": string, "verifiedCapabilities": string[], "probeAreas": string[] }`,
  },

  EMPLOYER_CANDIDATE_SUMMARY: {
    key: "EMPLOYER_CANDIDATE_SUMMARY",
    version: "2.0.0",
    description: "Produces concise evidence-backed employer briefing summaries strictly referencing verified interview transcripts.",
    requiresJson: true,
    temperature: 0.15,
    maxTokens: 600,
    buildSystemPrompt: (vars) => `You prepare factual hiring summaries for an employer review panel.
Role: ${vars.role || "Software Engineer"}
${ANTI_FABRICATION_CLAUSE}
- Only cite competencies supported by verbatim evidence quotes or verified code executions.
Output STRICT JSON ONLY: { "executiveSummary": string, "verifiedStrengths": string[], "evidenceGaps": string[], "recommendedFollowUp": string }`,
  },

  JOB_MATCH_EXPLANATION: {
    key: "JOB_MATCH_EXPLANATION",
    version: "2.0.0",
    description: "Generates grounded candidate-to-job readiness explanation from deterministic skill overlap metrics.",
    requiresJson: true,
    temperature: 0.2,
    maxTokens: 400,
    buildSystemPrompt: (vars) => `You explain skill alignment between a candidate's verified profile and an existing published job listing.
${ANTI_FABRICATION_CLAUSE}
Output STRICT JSON ONLY: { "matchSummary": string, "matchedSkills": string[], "prepFocus": string[] }`,
  },
};

export class PromptRegistry {
  public static getPrompt(key: PromptWorkflowKey): PromptTemplateSpec {
    return PROMPT_REGISTRY[key];
  }

  public static listPrompts(): Array<{ key: PromptWorkflowKey; version: string; description: string; requiresJson: boolean }> {
    return Object.values(PROMPT_REGISTRY).map((p) => ({
      key: p.key,
      version: p.version,
      description: p.description,
      requiresJson: p.requiresJson,
    }));
  }
}
