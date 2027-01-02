/**
 * Veyrai Authoritative Interview Round & Mode Transition Service
 *
 * Pure, zero-Node-dependency service shared by Cloudflare Edge workers,
 * Next.js API routes, and client components (`LiveRoom`, `CodeEditorPane`,
 * `SystemDesignCanvas`).
 *
 * Guarantees:
 * - Candidates NEVER supply an interview ID or internal token.
 * - Zero hardcoded/static coding or system design problem banks in adaptive execution.
 * - Both voice commands (Cartesia Managed Agent tools & standalone turns) and manual UI
 *   controls route through the exact same policy-checked transition state machine.
 * - Hidden test cases & reference solutions NEVER leave the server (`sanitizeCodingProblemForClient`).
 * - Preserves code submissions, whiteboard diagrams, transcript continuity, and timer.
 * - Respects employer-configured allowedRounds, mandatoryRounds, and lockedMode policies.
 */

import { computeStableHash } from "../ai/workspaceContextBridge.ts";

export type InterviewRoundMode = "avatar" | "coding" | "whiteboard" | "ai_collaboration" | "screen";
export type SwitchableRoundMode = "avatar" | "coding" | "whiteboard" | "ai_collaboration";

export interface CodingExampleSpec {
  input: string;
  output: string;
  explanation?: string;
}

export interface CodingTestCaseSpec {
  name: string;
  input: string;
  expected: string;
  isHidden?: boolean;
}

export interface CodingProblemSpec {
  id: string;
  title: string;
  difficulty: string;
  focusArea: string;
  concepts?: string[];
  statement: string;
  inputFormat?: string;
  outputFormat?: string;
  constraints: string[];
  examples: CodingExampleSpec[];
  starterCode: Record<"python" | "javascript" | "typescript" | "go", string>;
  testCases: CodingTestCaseSpec[];
  /** Server-side ONLY — stripped before sending payloads to client or Cartesia tools */
  hiddenTestCases?: CodingTestCaseSpec[];
  hiddenTestCount?: number;
  /** Server-side ONLY — stripped before sending payloads to client or Cartesia tools */
  referenceSolutionPython?: string;
  expectedTimeComplexity?: string;
  expectedSpaceComplexity?: string;
  evaluationCriteria?: string[];
  entryFunctionName?: string;
  source?: "ai_generated" | "employer_template" | "knowledge_bank";
  generatedByProvider?: string;
  generatedByModel?: string;
  generationTraceId?: string;
  generatedAt?: string;
  contentFingerprint?: string;
}

export interface SystemDesignProblemSpec {
  id: string;
  title: string;
  difficulty: string;
  focusArea: string;
  prompt: string;
  requirements: string[];
  nonFunctionalRequirements?: string[];
  scaleTargets: string[];
  storageRequirements?: string;
  latencyExpectations?: string;
  availabilityRequirements?: string;
  securityConsiderations?: string[];
  reliabilityRequirements?: string[];
  constraints?: string[];
  evaluationFocus: string[];
  potentialFollowUps?: string[];
  source?: "ai_generated" | "employer_template" | "knowledge_bank";
  generatedByProvider?: string;
  generatedByModel?: string;
  generationTraceId?: string;
  generatedAt?: string;
  contentFingerprint?: string;
}

export interface SavedCodeDraft {
  language: string;
  code: string;
  updatedAt: string;
  lastRunSummary?: string;
  compilerError?: string;
  passedCount?: number;
  totalCount?: number;
  exitCode?: number;
}

export interface QuestionHistoryEntry {
  id: string;
  kind: "coding" | "system_design" | "technical";
  title: string;
  fingerprint: string;
  topics: string[];
  difficulty: string;
  provider?: string;
  model?: string;
  traceId?: string;
  createdAt: string;
}

export interface RoundTransitionHistoryEntry {
  from: InterviewRoundMode;
  to: InterviewRoundMode;
  source: "voice_agent" | "voice_turn" | "manual_ui" | "system";
  timestamp: string;
  problemId?: string;
}

export interface InterviewRoundPolicy {
  allowedRounds: SwitchableRoundMode[];
  mandatoryRounds: SwitchableRoundMode[];
  strictMandatoryOrder: boolean;
  lockedMode: boolean;
}

export interface InterviewRoundState {
  activeMode: InterviewRoundMode;
  previousRound: InterviewRoundMode | null;
  transitionStatus?: "IDLE" | "TRANSITIONING";
  transitionSeq?: number;
  allowedRounds: SwitchableRoundMode[];
  mandatoryRounds: SwitchableRoundMode[];
  completedRounds: SwitchableRoundMode[];
  strictMandatoryOrder: boolean;
  lockedMode: boolean;
  codingProblem: CodingProblemSpec | null;
  systemDesignProblem: SystemDesignProblemSpec | null;
  /** Server-side ONLY preloaded ID queues for sub-10ms round switching */
  preloadedCodingIds?: string[];
  preloadedDesignIds?: string[];
  savedCodeByProblem: Record<string, SavedCodeDraft>;
  whiteboardState?: { nodes?: any[]; edges?: any[] } | null;
  questionHistory?: QuestionHistoryEntry[];
  history: RoundTransitionHistoryEntry[];
  lastTransitionId?: string | null;
  updatedAt: string;
}

export interface DetectedRoundSwitchIntent {
  targetRound: SwitchableRoundMode | "previous";
  focusArea?: string;
  difficultyOverride?: "EASY" | "MEDIUM" | "HARD";
  forceNewProblem: boolean;
  reason?: string;
  confidence: "HIGH" | "MEDIUM";
}

const ROUND_LABELS: Record<InterviewRoundMode, string> = {
  avatar: "Technical Interview",
  coding: "Coding Round",
  whiteboard: "System Design Round",
  ai_collaboration: "AI Collaboration",
  screen: "Screen Share",
};

export function getRoundDisplayName(mode: InterviewRoundMode): string {
  return ROUND_LABELS[mode] || "Technical Interview";
}

/**
 * Strips server-only fields (`hiddenTestCases`, `referenceSolutionPython`) from a coding problem
 * before sending it to browser clients or Cartesia WebSocket tool responses.
 */
export function sanitizeCodingProblemForClient(
  problem: CodingProblemSpec | null | undefined
): CodingProblemSpec | null {
  if (!problem) return null;
  const hiddenCount = Array.isArray(problem.hiddenTestCases)
    ? problem.hiddenTestCases.length
    : typeof problem.hiddenTestCount === "number"
      ? problem.hiddenTestCount
      : 0;
  const { hiddenTestCases: _h, referenceSolutionPython: _r, ...publicSpec } = problem;
  return {
    ...publicSpec,
    testCases: Array.isArray(publicSpec.testCases)
      ? publicSpec.testCases.filter((tc) => !tc.isHidden)
      : [],
    hiddenTestCount: hiddenCount,
  };
}

export function sanitizeRoundStateForClient(
  state: InterviewRoundState
): InterviewRoundState {
  const {
    preloadedCodingIds: _pc,
    preloadedDesignIds: _pd,
    ...rest
  } = state;
  return {
    ...rest,
    codingProblem: sanitizeCodingProblemForClient(state.codingProblem),
  };
}

/**
 * Strips or rewrites any forbidden AI phrasing requesting internal identifiers or credentials.
 */
export function sanitizeInterviewerSpokenText(text: string): string {
  const raw = String(text || "").trim();
  if (!raw) return raw;

  const forbiddenIdPrompt =
    /(?:what(?:'s| is)|provide|share|give me|enter|send|spell|repeat|need(?:ed)?|validate|missing)[^.?!]{0,80}\b(?:interview[\s_-]?id|session[\s_-]?id|user[\s_-]?id|database[\s_-]?id|api[\s_-]?key|auth(?:entication)?[\s_-]?token)\b/i;

  if (forbiddenIdPrompt.test(raw) || /Missing interviewId/i.test(raw)) {
    return "Your interview session is already connected. Let's continue with our assessment right here.";
  }

  return raw;
}

/**
 * Normalizes any spoken alias, tool parameter, or UI tab ID to a canonical round mode.
 */
export function normalizeRoundTarget(
  rawTarget: string | null | undefined,
  currentMode: InterviewRoundMode = "avatar",
  previousRound: InterviewRoundMode | null = null
): InterviewRoundMode | null {
  const clean = String(rawTarget || "")
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/^(?:please\s+)?(?:switch to|move to|go to|open|start)\s+(?:the\s+)?/i, "")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return null;

  if (
    clean === "previous" ||
    clean === "previous round" ||
    clean === "last round" ||
    clean === "back" ||
    clean === "resume previous"
  ) {
    if (previousRound && previousRound !== currentMode) {
      return previousRound === "screen" ? "avatar" : previousRound;
    }
    return "avatar";
  }

  if (
    clean === "coding" ||
    clean === "live coding" ||
    clean === "code" ||
    clean === "coding round" ||
    clean === "coding ground" ||
    clean === "code ground" ||
    clean === "coding around" ||
    clean === "programming" ||
    clean === "dsa" ||
    clean === "algorithm" ||
    clean === "algorithms"
  ) {
    return "coding";
  }

  if (
    clean === "whiteboard" ||
    clean === "white board" ||
    clean === "system design" ||
    clean === "system designed" ||
    clean === "system design round" ||
    clean === "design" ||
    clean === "architecture" ||
    clean === "diagram" ||
    clean === "system architecture"
  ) {
    return "whiteboard";
  }

  if (
    clean === "avatar" ||
    clean === "technical" ||
    clean === "technical interview" ||
    clean === "technical round" ||
    clean === "technical discussion" ||
    clean === "technical questions" ||
    clean === "face to face" ||
    clean === "discussion" ||
    clean === "conversation" ||
    clean === "behavioral"
  ) {
    return "avatar";
  }

  if (
    clean === "ai collaboration" ||
    clean === "ai_collaboration" ||
    clean === "ai workforce studio" ||
    clean === "workforce studio" ||
    clean === "workforce" ||
    clean === "collaboration" ||
    clean === "human ai collaboration" ||
    clean === "fork"
  ) {
    return "ai_collaboration";
  }

  if (clean === "screen" || clean === "screen share") {
    return "screen";
  }

  return null;
}

function extractRequestedTopicAndDifficulty(lower: string): {
  difficultyOverride?: "EASY" | "MEDIUM" | "HARD";
  focusArea?: string;
} {
  let difficultyOverride: "EASY" | "MEDIUM" | "HARD" | undefined;
  if (/\b(harder|more difficult|challenging|tougher|complex|advanced|hard)\b/.test(lower)) {
    difficultyOverride = "HARD";
  } else if (/\b(easier|simpler|less difficult|warm[\s-]?up|easy|basic)\b/.test(lower)) {
    difficultyOverride = "EASY";
  }

  let focusArea: string | undefined;
  const topicMatch = lower.match(
    /(?:related to|focused on|about|on|for|involving|in)\s+(?:a\s+|an\s+|the\s+)?([a-z0-9+#/\s-]{3,48})(?:[.!?]|$)/i
  );
  if (topicMatch?.[1]) {
    const cleaned = topicMatch[1]
      .replace(/\b(?:instead|please|now|challenge|problem|question|task|round)\b/g, "")
      .trim();
    if (cleaned.length >= 2) focusArea = cleaned;
  } else if (/\bmachine learning|\bml\b/.test(lower)) {
    focusArea = "machine learning";
  } else if (/\bai infrastructure|\binference|\brag\b|\bllm\b/.test(lower)) {
    focusArea = "AI infrastructure";
  } else if (/\bdistributed systems?\b/.test(lower)) {
    focusArea = "distributed systems";
  } else if (/\balgorithmic\b|\balgorithms?\b/.test(lower)) {
    focusArea = "algorithms";
  }

  return { difficultyOverride, focusArea };
}

/**
 * Detects genuine natural-language round switching & problem-regeneration intents
 * without false-triggering on ordinary technical answers.
 */
export function detectNaturalLanguageRoundSwitch(
  utterance: string,
  currentMode: InterviewRoundMode = "avatar",
  previousRound: InterviewRoundMode | null = null
): DetectedRoundSwitchIntent | null {
  const clean = String(utterance || "").trim();
  if (!clean || clean.length > 260) return null;

  const lower = clean.toLowerCase().replace(/[’']/g, "'");

  if (
    /\b(?:continue|go back|switch back|return|resume)\b[\w\s]{0,20}\b(?:previous|last|earlier)\s*(?:round|stage|mode|part|section)?\b/.test(
      lower
    )
  ) {
    const resolvedPrev =
      previousRound && previousRound !== currentMode && previousRound !== "screen"
        ? previousRound
        : "avatar";
    return {
      targetRound: resolvedPrev,
      forceNewProblem: false,
      confidence: "HIGH",
    };
  }

  const transitionCue =
    /\b(?:switch|move|go|transition|proceed|jump|head|start|open|begin|enter|change|return|take me|bring up|launch|let's do|lets do|can we do|can we switch|could we switch|want to|would like to|ready for|give me|generate|swap)\b/;

  const codingTarget =
    /\b(?:coding\s*(?:round|ground|around|problem|question|task|challenge|test|mode|editor|workspace|interview)|code\s*ground|live\s*coding|code\s*editor|write\s*(?:some\s*)?code|programming\s*(?:round|problem|task)|algorithmic\s*(?:challenge|problem)|(?:to|start|begin)\s+(?:the\s+)?coding)\b/;

  const designTarget =
    /\b(?:system\s*design(?:ed)?\s*(?:round|problem|question|task|mode|workspace|interview|challenge)?|white\s*board|architecture\s*(?:round|diagram|board|canvas|challenge|problem|question)|design\s*(?:round|problem|workspace|challenge)|distributed\s*systems\s*(?:challenge|problem)|ai\s*infrastructure\s*(?:problem|challenge))\b/;

  const technicalTarget =
    /\b(?:technical\s*(?:questions?|round|discussion|interview|mode)|face\s*to\s*face|conversational?\s*(?:round|interview|questions?)|q\s*&\s*a|verbal\s*(?:round|interview))\b/;

  const problemChangeCue =
    /\b(?:change|another|different|new|next|skip|replace|swap|regenerate)\b[\w\s]{0,28}\b(?:problem|question|challenge|task|one)\b|\bi\s+(?:already\s+)?(?:know|did|solved|seen)\s+(?:this|that)(?:\s+one|\s+problem|\s+question)?\b|\bgive\s+me\s+(?:a\s+)?(?:harder|easier|different|another|new)\b/i.test(
      lower
    );

  const { difficultyOverride, focusArea } = extractRequestedTopicAndDifficulty(lower);
  const forceNewProblem =
    problemChangeCue ||
    /\b(?:new|another|different|next|harder|easier)\s+(?:coding|code|system\s*design|architecture|algorithmic)?\s*(?:problem|question|challenge|task)\b/.test(
      lower
    );

  // Explicit system design target (including "change the system design problem", "give me another architecture challenge")
  if (
    /^(?:please\s+)?(?:the\s+)?(?:system\s+design(?:ed)?|white\s*board)(?:\s+round|\s+mode|\s+problem)?(?:\s+please)?[.!?]?$/.test(
      lower
    ) ||
    (designTarget.test(lower) && (transitionCue.test(lower) || problemChangeCue))
  ) {
    return {
      targetRound: "whiteboard",
      forceNewProblem: forceNewProblem || (currentMode === "whiteboard" && problemChangeCue),
      difficultyOverride,
      focusArea,
      reason: problemChangeCue ? "candidate_requested_change" : undefined,
      confidence: "HIGH",
    };
  }

  // Explicit coding target
  if (
    /^(?:please\s+)?(?:the\s+)?(?:live\s+)?coding(?:\s+(?:round|ground|around|mode|problem))?(?:\s+please)?[.!?]?$/.test(
      lower
    ) ||
    (codingTarget.test(lower) && (transitionCue.test(lower) || problemChangeCue))
  ) {
    return {
      targetRound: "coding",
      forceNewProblem: forceNewProblem || (currentMode === "coding" && problemChangeCue),
      difficultyOverride,
      focusArea,
      reason: problemChangeCue ? "candidate_requested_change" : undefined,
      confidence: "HIGH",
    };
  }

  // Generic in-round problem change ("Change the problem", "Skip this question", "Give me a harder problem", "I already know this problem")
  if (problemChangeCue && (currentMode === "coding" || currentMode === "whiteboard")) {
    return {
      targetRound: currentMode,
      forceNewProblem: true,
      difficultyOverride,
      focusArea,
      reason: /\bskip\b/.test(lower)
        ? "skip_question"
        : /\balready\s+know\b/.test(lower)
          ? "already_known"
          : "candidate_requested_change",
      confidence: "HIGH",
    };
  }

  // Technical discussion round
  if (
    /^(?:please\s+)?(?:back\s+to\s+)?(?:the\s+)?technical(?:\s+questions?|\s+round|\s+interview|\s+discussion)?(?:\s+please)?[.!?]?$/.test(
      lower
    ) ||
    (transitionCue.test(lower) && technicalTarget.test(lower))
  ) {
    return {
      targetRound: "avatar",
      forceNewProblem: false,
      difficultyOverride,
      focusArea,
      confidence: "HIGH",
    };
  }

  if (/^i\s+(?:want|would like)\s+to\s+(?:write|do)\s+(?:some\s+)?code\b/.test(lower)) {
    return {
      targetRound: "coding",
      forceNewProblem,
      difficultyOverride,
      focusArea,
      confidence: "HIGH",
    };
  }

  return null;
}

function normalizeCandidateChallengeFromBlueprint(
  raw: any,
  idx: number,
  role: string
): CodingProblemSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || `Coding Challenge ${idx + 1}`).trim();
  const statement = String(raw.prompt || raw.statement || raw.description || "").trim();
  if (!title || !statement) return null;
  const fnHint = title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "solve";
  const starterPy =
    raw.starterCode?.python ||
    `def ${fnHint}(*args):\n    # ${title}\n    # TODO: Implement solution\n    pass\n`;
  const starterJs =
    raw.starterCode?.javascript ||
    `function ${fnHint.replace(/_([a-z])/g, (_, c) => c.toUpperCase())}(...args) {\n  // TODO: Implement solution\n}\n`;
  const starterTs =
    raw.starterCode?.typescript ||
    `function ${fnHint.replace(/_([a-z])/g, (_, c) => c.toUpperCase())}(...args: unknown[]): unknown {\n  // TODO: Implement solution\n  return null;\n}\n`;
  const starterGo =
    raw.starterCode?.go ||
    `package main\nimport "fmt"\nfunc main() { fmt.Println("${title.replace(/"/g, "")}") }\n`;

  return {
    id: String(raw.id || `bp_code_${idx + 1}`),
    title,
    difficulty: String(raw.difficulty || "MEDIUM"),
    focusArea: String(raw.focusArea || raw.topic || role || "Software Engineering"),
    statement,
    constraints: Array.isArray(raw.constraints)
      ? raw.constraints.map((c: any) => String(c))
      : ["Write clean, production-grade code and handle edge cases."],
    examples: Array.isArray(raw.examples) ? raw.examples : [],
    starterCode: {
      python: starterPy,
      javascript: starterJs,
      typescript: starterTs,
      go: starterGo,
    },
    testCases: Array.isArray(raw.testCases)
      ? raw.testCases.map((t: any, tIdx: number) => ({
          name: String(t.name || `Test ${tIdx + 1}`),
          input: String(t.input || ""),
          expected: String(t.expected || ""),
        }))
      : [],
    hiddenTestCases: Array.isArray(raw.hiddenTestCases)
      ? raw.hiddenTestCases.map((t: any, tIdx: number) => ({
          name: String(t.name || `Hidden ${tIdx + 1}`),
          input: String(t.input || ""),
          expected: String(t.expected || ""),
          isHidden: true,
        }))
      : undefined,
    hiddenTestCount: Array.isArray(raw.hiddenTestCases) ? raw.hiddenTestCases.length : 0,
    source: "employer_template",
  };
}

/**
 * Returns ONLY explicitly pre-configured employer assessment coding templates when present.
 * Standard adaptive interviews generate fresh coding problems dynamically via AI.
 */
export function buildCodingProblemForRole(
  role: string,
  _focusArea?: string,
  _difficulty?: string,
  blueprint?: Record<string, any> | null,
  excludeIds: string[] = []
): CodingProblemSpec | null {
  const customList = Array.isArray(blueprint?.codingChallenges)
    ? blueprint!.codingChallenges
        .map((c: any, idx: number) => normalizeCandidateChallengeFromBlueprint(c, idx, role))
        .filter((x): x is CodingProblemSpec => Boolean(x))
    : [];

  if (customList.length > 0) {
    const fresh = customList.find((p) => !excludeIds.includes(p.id));
    return fresh || null;
  }

  return null;
}

/**
 * Returns ONLY explicitly pre-configured employer assessment system design prompts when present.
 * Standard adaptive interviews generate fresh system design challenges dynamically via AI.
 */
export function buildSystemDesignProblemForRole(
  role: string,
  focusArea?: string,
  _difficulty?: string,
  blueprint?: Record<string, any> | null
): SystemDesignProblemSpec | null {
  const bpPrompt = blueprint?.systemDesignPrompt;
  if (bpPrompt && typeof bpPrompt === "object" && (bpPrompt.title || bpPrompt.prompt)) {
    return {
      id: String(bpPrompt.id || "bp_system_design"),
      title: String(bpPrompt.title || "Architecture & System Design"),
      difficulty: String(bpPrompt.difficulty || "SENIOR"),
      focusArea: String(bpPrompt.focusArea || focusArea || role || "System Architecture"),
      prompt: String(bpPrompt.prompt || bpPrompt.description || ""),
      requirements: Array.isArray(bpPrompt.requirements)
        ? bpPrompt.requirements.map((r: any) => String(r))
        : ["Define core components, storage, caching, and failure recovery."],
      scaleTargets: Array.isArray(bpPrompt.scaleTargets)
        ? bpPrompt.scaleTargets.map((s: any) => String(s))
        : ["High availability", "Low p99 latency"],
      evaluationFocus: Array.isArray(bpPrompt.evaluationFocus)
        ? bpPrompt.evaluationFocus.map((f: any) => String(f))
        : ["Scalability", "Data consistency", "Failure modes"],
      source: "employer_template",
    };
  }

  return null;
}

export function resolveRoundPolicyFromBlueprint(
  interviewType: string,
  blueprint?: Record<string, any> | null
): InterviewRoundPolicy {
  const rawPolicy = (blueprint?.roundPolicy && typeof blueprint.roundPolicy === "object"
    ? blueprint.roundPolicy
    : {}) as Record<string, any>;

  const normalizeList = (arr: unknown): SwitchableRoundMode[] => {
    if (!Array.isArray(arr)) return [];
    const out: SwitchableRoundMode[] = [];
    for (const item of arr) {
      const m = normalizeRoundTarget(String(item || ""));
      if (m === "avatar" || m === "coding" || m === "whiteboard" || m === "ai_collaboration") {
        if (!out.includes(m)) out.push(m);
      }
    }
    return out;
  };

  const explicitAllowed = normalizeList(rawPolicy.allowedRounds);
  const mandatoryRounds = normalizeList(rawPolicy.mandatoryRounds);
  const lockedMode = Boolean(rawPolicy.lockedMode ?? blueprint?.lockedMode ?? blueprint?.strictSingleRound);

  const typeUpper = String(interviewType || "TECHNICAL").toUpperCase();
  const initialRound: SwitchableRoundMode =
    typeUpper === "CODING"
      ? "coding"
      : typeUpper === "SYSTEM_DESIGN"
        ? "whiteboard"
        : String(blueprint?.integrityMode || "").toUpperCase() === "HUMAN_AI_COLLABORATION" &&
            (blueprint?.enableWorkforceStudioRound || typeUpper === "FORK")
          ? "ai_collaboration"
          : "avatar";

  const includeCollabRound =
    String(blueprint?.integrityMode || "").toUpperCase() === "HUMAN_AI_COLLABORATION" ||
    Boolean(blueprint?.enableWorkforceStudioRound);

  let allowedRounds: SwitchableRoundMode[] =
    explicitAllowed.length > 0
      ? explicitAllowed
      : lockedMode
        ? [initialRound]
        : includeCollabRound
          ? ["avatar", "coding", "whiteboard", "ai_collaboration"]
          : ["avatar", "coding", "whiteboard"];

  if (explicitAllowed.length === 0) {
    for (const m of mandatoryRounds) {
      if (!allowedRounds.includes(m)) allowedRounds.push(m);
    }
  }

  return {
    allowedRounds,
    mandatoryRounds,
    strictMandatoryOrder: Boolean(rawPolicy.strictMandatoryOrder),
    lockedMode,
  };
}

export function hydrateRoundStateFromBlueprint(
  interviewType: string,
  role: string,
  difficulty: string,
  blueprint?: Record<string, any> | null
): InterviewRoundState {
  const bp = blueprint && typeof blueprint === "object" ? blueprint : {};
  const policy = resolveRoundPolicyFromBlueprint(interviewType, bp);
  const existing = (bp.roundState && typeof bp.roundState === "object" ? bp.roundState : {}) as Partial<InterviewRoundState>;

  const typeUpper = String(interviewType || "TECHNICAL").toUpperCase();
  const defaultInitial: SwitchableRoundMode =
    typeUpper === "CODING"
      ? "coding"
      : typeUpper === "SYSTEM_DESIGN"
        ? "whiteboard"
        : "avatar";

  const activeRaw = existing.activeMode
    ? normalizeRoundTarget(existing.activeMode, "avatar", existing.previousRound || null)
    : null;
  const activeMode: InterviewRoundMode =
    activeRaw && (activeRaw === "screen" || policy.allowedRounds.includes(activeRaw as SwitchableRoundMode))
      ? activeRaw
      : policy.allowedRounds.includes(defaultInitial)
        ? defaultInitial
        : policy.allowedRounds[0] || "avatar";

  const codingProblem =
    existing.codingProblem ||
    (activeMode === "coding" ? buildCodingProblemForRole(role, undefined, difficulty, bp) : null);

  const systemDesignProblem =
    existing.systemDesignProblem ||
    (activeMode === "whiteboard" ? buildSystemDesignProblemForRole(role, undefined, difficulty, bp) : null);

  return {
    activeMode,
    previousRound: existing.previousRound || null,
    allowedRounds: policy.allowedRounds,
    mandatoryRounds: policy.mandatoryRounds,
    completedRounds: Array.isArray(existing.completedRounds)
      ? existing.completedRounds
      : [],
    strictMandatoryOrder: policy.strictMandatoryOrder,
    lockedMode: policy.lockedMode,
    codingProblem,
    systemDesignProblem,
    savedCodeByProblem:
      existing.savedCodeByProblem && typeof existing.savedCodeByProblem === "object"
        ? existing.savedCodeByProblem
        : {},
    whiteboardState: existing.whiteboardState || bp.whiteboardState || null,
    questionHistory: Array.isArray(existing.questionHistory)
      ? existing.questionHistory
      : Array.isArray(bp.questionHistory)
        ? bp.questionHistory
        : [],
    history: Array.isArray(existing.history) ? existing.history : [],
    lastTransitionId: existing.lastTransitionId || null,
    updatedAt: existing.updatedAt || new Date().toISOString(),
  };
}

export interface RoundTransitionInput {
  interviewType: string;
  role: string;
  difficulty: string;
  blueprint: Record<string, any>;
  targetRoundRaw: string;
  source: "voice_agent" | "voice_turn" | "manual_ui" | "system";
  focusArea?: string;
  forceNewProblem?: boolean;
  transitionId?: string;
  generatedCodingProblem?: CodingProblemSpec | null;
  generatedSystemDesignProblem?: SystemDesignProblemSpec | null;
  currentCodeState?: {
    problemId?: string;
    language?: string;
    code?: string;
    lastRunSummary?: string;
  } | null;
  currentWhiteboardState?: { nodes?: any[]; edges?: any[] } | null;
}

export interface RoundTransitionOutcome {
  ok: boolean;
  blockedByPolicy?: boolean;
  code?: string;
  error?: string;
  idempotent?: boolean;
  activeMode: InterviewRoundMode;
  previousRound: InterviewRoundMode | null;
  roundState: InterviewRoundState;
  updatedBlueprint: Record<string, any>;
  codingProblem: CodingProblemSpec | null;
  systemDesignProblem: SystemDesignProblemSpec | null;
  authoritativeSpokenPrompt: string;
}

export function applyRoundTransitionToBlueprint(
  input: RoundTransitionInput
): RoundTransitionOutcome {
  const bp: Record<string, any> = { ...(input.blueprint || {}) };
  const state = hydrateRoundStateFromBlueprint(
    input.interviewType,
    input.role,
    input.difficulty,
    bp
  );

  const nowIso = new Date().toISOString();

  // Always preserve submitted/edited code & whiteboard drafts before checking transition
  if (input.currentCodeState?.code !== undefined && input.currentCodeState.code !== null) {
    const pid =
      input.currentCodeState.problemId ||
      state.codingProblem?.id ||
      "default_coding_problem";
    state.savedCodeByProblem = {
      ...state.savedCodeByProblem,
      [pid]: {
        language: String(input.currentCodeState.language || "python"),
        code: String(input.currentCodeState.code),
        updatedAt: nowIso,
        ...(input.currentCodeState.lastRunSummary
          ? { lastRunSummary: String(input.currentCodeState.lastRunSummary).slice(0, 400) }
          : {}),
      },
    };
  }

  if (input.currentWhiteboardState && Array.isArray(input.currentWhiteboardState.nodes)) {
    state.whiteboardState = input.currentWhiteboardState;
    bp.whiteboardState = input.currentWhiteboardState;
  }

  if (input.transitionId && state.lastTransitionId === input.transitionId) {
    bp.roundState = state;
    return {
      ok: true,
      idempotent: true,
      activeMode: state.activeMode,
      previousRound: state.previousRound,
      roundState: state,
      updatedBlueprint: bp,
      codingProblem: state.codingProblem,
      systemDesignProblem: state.systemDesignProblem,
      authoritativeSpokenPrompt: `Continuing in the ${getRoundDisplayName(state.activeMode)}.`,
    };
  }

  const normalizedTarget = normalizeRoundTarget(
    input.targetRoundRaw,
    state.activeMode,
    state.previousRound
  );

  if (!normalizedTarget) {
    return {
      ok: false,
      code: "INVALID_TARGET_ROUND",
      error: "Unsupported interview round requested. Choose Technical, Coding, or System Design.",
      activeMode: state.activeMode,
      previousRound: state.previousRound,
      roundState: state,
      updatedBlueprint: bp,
      codingProblem: state.codingProblem,
      systemDesignProblem: state.systemDesignProblem,
      authoritativeSpokenPrompt:
        "I couldn't recognize that round name. We can stay here or switch to Technical Interview, Coding Round, or System Design.",
    };
  }

  if (normalizedTarget !== "screen") {
    if (!state.allowedRounds.includes(normalizedTarget)) {
      const allowedNames = state.allowedRounds.map((r) => getRoundDisplayName(r)).join(", ");
      const msg = state.lockedMode
        ? `This employer-configured assessment is restricted to ${allowedNames}.`
        : `${getRoundDisplayName(normalizedTarget)} is not enabled by the organization policy for this assessment.`;
      return {
        ok: false,
        blockedByPolicy: true,
        code: "ROUND_RESTRICTED",
        error: msg,
        activeMode: state.activeMode,
        previousRound: state.previousRound,
        roundState: state,
        updatedBlueprint: bp,
        codingProblem: state.codingProblem,
        systemDesignProblem: state.systemDesignProblem,
        authoritativeSpokenPrompt: `${msg} Let's continue in our current round.`,
      };
    }

    if (state.strictMandatoryOrder && normalizedTarget !== state.activeMode) {
      const currentIdx = state.mandatoryRounds.indexOf(state.activeMode as SwitchableRoundMode);
      const targetIdx = state.mandatoryRounds.indexOf(normalizedTarget);
      if (
        currentIdx >= 0 &&
        (targetIdx === -1 || targetIdx > currentIdx) &&
        !state.completedRounds.includes(state.activeMode as SwitchableRoundMode)
      ) {
        const msg = `Please complete the mandatory ${getRoundDisplayName(state.activeMode)} requirements before moving forward.`;
        return {
          ok: false,
          blockedByPolicy: true,
          code: "MANDATORY_ROUND_INCOMPLETE",
          error: msg,
          activeMode: state.activeMode,
          previousRound: state.previousRound,
          roundState: state,
          updatedBlueprint: bp,
          codingProblem: state.codingProblem,
          systemDesignProblem: state.systemDesignProblem,
          authoritativeSpokenPrompt: msg,
        };
      }
    }
  }

  if (normalizedTarget === state.activeMode && !input.forceNewProblem) {
    if (normalizedTarget === "coding" && !state.codingProblem) {
      const candidate =
        input.generatedCodingProblem ||
        buildCodingProblemForRole(input.role, input.focusArea, input.difficulty, bp);
      if (!candidate) {
        return {
          ok: false,
          code: "AI_CODING_GENERATION_REQUIRED",
          error: "Unable to generate a validated live coding problem right now. Please retry.",
          activeMode: state.activeMode,
          previousRound: state.previousRound,
          roundState: state,
          updatedBlueprint: bp,
          codingProblem: state.codingProblem,
          systemDesignProblem: state.systemDesignProblem,
          authoritativeSpokenPrompt: "Live coding problem generation encountered a temporary error. Please try again.",
        };
      }
      state.codingProblem = candidate;
    } else if (normalizedTarget === "whiteboard" && !state.systemDesignProblem) {
      const candidate =
        input.generatedSystemDesignProblem ||
        buildSystemDesignProblemForRole(input.role, input.focusArea, input.difficulty, bp);
      if (!candidate) {
        return {
          ok: false,
          code: "AI_SYSTEM_DESIGN_GENERATION_REQUIRED",
          error: "Unable to generate a live system design challenge right now. Please retry.",
          activeMode: state.activeMode,
          previousRound: state.previousRound,
          roundState: state,
          updatedBlueprint: bp,
          codingProblem: state.codingProblem,
          systemDesignProblem: state.systemDesignProblem,
          authoritativeSpokenPrompt: "Live system design generation encountered a temporary error. Please try again.",
        };
      }
      state.systemDesignProblem = candidate;
    }

    state.updatedAt = nowIso;
    if (input.transitionId) state.lastTransitionId = input.transitionId;
    bp.roundState = state;

    const spokenPrompt =
      normalizedTarget === "coding" && state.codingProblem
        ? `We're already in the Live Coding workspace with "${state.codingProblem.title}". You can write and run your solution right there.`
        : normalizedTarget === "whiteboard" && state.systemDesignProblem
          ? `We're already in the System Design workspace for "${state.systemDesignProblem.title}". Map out your components and explain your scaling trade-offs.`
          : "We're already in the Technical Discussion round. Feel free to continue your explanation.";

    return {
      ok: true,
      idempotent: true,
      activeMode: state.activeMode,
      previousRound: state.previousRound,
      roundState: state,
      updatedBlueprint: bp,
      codingProblem: state.codingProblem,
      systemDesignProblem: state.systemDesignProblem,
      authoritativeSpokenPrompt: spokenPrompt,
    };
  }

  // Perform transition
  const prevMode = state.activeMode;
  let nextProblemId: string | undefined;
  let authoritativeSpokenPrompt = "";

  if (normalizedTarget === "coding") {
    const needsProblem = !state.codingProblem || Boolean(input.forceNewProblem);
    if (needsProblem) {
      const exclude = state.codingProblem ? [state.codingProblem.id] : [];
      const resolvedCoding =
        input.generatedCodingProblem ||
        buildCodingProblemForRole(input.role, input.focusArea, input.difficulty, bp, exclude);
      if (!resolvedCoding) {
        bp.roundState = state;
        return {
          ok: false,
          code: "AI_CODING_GENERATION_REQUIRED",
          error:
            "AI coding problem generation failed before presenting the challenge. Your existing progress has been preserved—please retry.",
          activeMode: state.activeMode,
          previousRound: state.previousRound,
          roundState: sanitizeRoundStateForClient(state),
          updatedBlueprint: bp,
          codingProblem: sanitizeCodingProblemForClient(state.codingProblem),
          systemDesignProblem: state.systemDesignProblem,
          authoritativeSpokenPrompt:
            "I couldn't generate a validated new coding problem right now. Your existing workspace is preserved—let's retry when ready.",
        };
      }
      state.codingProblem = resolvedCoding;
      if (resolvedCoding.contentFingerprint) {
        state.questionHistory = [
          ...(state.questionHistory || []).slice(-49),
          {
            id: resolvedCoding.id,
            kind: "coding",
            title: resolvedCoding.title,
            fingerprint: resolvedCoding.contentFingerprint,
            topics: resolvedCoding.concepts || [resolvedCoding.focusArea],
            difficulty: resolvedCoding.difficulty,
            provider: resolvedCoding.generatedByProvider,
            model: resolvedCoding.generatedByModel,
            traceId: resolvedCoding.generationTraceId,
            createdAt: nowIso,
          },
        ];
      }
    }
    nextProblemId = state.codingProblem?.id;
    authoritativeSpokenPrompt =
      input.forceNewProblem && prevMode === "coding"
        ? `Sure, I've loaded a fresh coding challenge "${state.codingProblem?.title}" (${state.codingProblem?.difficulty}) in your editor while keeping your previous draft saved.`
        : `Sure, let's move to the coding round. I've opened "${state.codingProblem?.title}" (${state.codingProblem?.difficulty}) in your editor—walk me through your approach as you implement it.`;
  } else if (normalizedTarget === "whiteboard") {
    const needsDesign = !state.systemDesignProblem || Boolean(input.forceNewProblem);
    if (needsDesign) {
      const resolvedDesign =
        input.generatedSystemDesignProblem ||
        buildSystemDesignProblemForRole(input.role, input.focusArea, input.difficulty, bp);
      if (!resolvedDesign) {
        bp.roundState = state;
        return {
          ok: false,
          code: "AI_SYSTEM_DESIGN_GENERATION_REQUIRED",
          error:
            "AI system design challenge generation failed. Your existing architecture notes and diagram are preserved—please retry.",
          activeMode: state.activeMode,
          previousRound: state.previousRound,
          roundState: sanitizeRoundStateForClient(state),
          updatedBlueprint: bp,
          codingProblem: sanitizeCodingProblemForClient(state.codingProblem),
          systemDesignProblem: state.systemDesignProblem,
          authoritativeSpokenPrompt:
            "I couldn't generate a new system design scenario right now. Your diagram and notes are preserved—please try again.",
        };
      }
      state.systemDesignProblem = resolvedDesign;
      if (resolvedDesign.contentFingerprint) {
        state.questionHistory = [
          ...(state.questionHistory || []).slice(-49),
          {
            id: resolvedDesign.id,
            kind: "system_design",
            title: resolvedDesign.title,
            fingerprint: resolvedDesign.contentFingerprint,
            topics: [resolvedDesign.focusArea, ...(resolvedDesign.evaluationFocus || []).slice(0, 3)],
            difficulty: resolvedDesign.difficulty,
            provider: resolvedDesign.generatedByProvider,
            model: resolvedDesign.generatedByModel,
            traceId: resolvedDesign.generationTraceId,
            createdAt: nowIso,
          },
        ];
      }
    }
    nextProblemId = state.systemDesignProblem?.id;
    authoritativeSpokenPrompt =
      input.forceNewProblem && prevMode === "whiteboard"
        ? `Sure, I've loaded a fresh system design challenge: "${state.systemDesignProblem?.title}" while keeping your existing diagram intact.`
        : `Absolutely, let's move to system design. I've opened the whiteboard for "${state.systemDesignProblem?.title}"—start by outlining the core components and bottlenecks.`;
  } else if (normalizedTarget === "ai_collaboration") {
    authoritativeSpokenPrompt =
      "Switched to AI Collaboration (AI Workforce Studio). Voice and audio synthesis are intentionally muted in this round; complete tasks via the text AI Interaction Lab, visual workflow canvas, and BOUNDARY controls.";
  } else {
    authoritativeSpokenPrompt =
      "Sure, let's go back to the technical interview while keeping your code and architecture notes saved.";
  }

  if (prevMode !== normalizedTarget) {
    state.previousRound = prevMode;
  }
  state.activeMode = normalizedTarget;
  state.transitionStatus = "IDLE";
  state.transitionSeq = (Number(state.transitionSeq || 0) || 0) + 1;
  state.updatedAt = nowIso;
  if (input.transitionId) state.lastTransitionId = input.transitionId;

  state.history = [
    ...state.history.slice(-29),
    {
      from: prevMode,
      to: normalizedTarget,
      source: input.source,
      timestamp: nowIso,
      ...(nextProblemId ? { problemId: nextProblemId } : {}),
    },
  ];
  bp.roundState = state;
  if (state.questionHistory) {
    bp.questionHistory = state.questionHistory;
  }

  // Synchronize bp.workspaceSnapshot so problem switches / Change Problem invalidate stale code references
  const prevWs = (bp.workspaceSnapshot && typeof bp.workspaceSnapshot === "object"
    ? bp.workspaceSnapshot
    : {}) as Record<string, any>;
  const activeCodingId = state.codingProblem?.id || null;
  const prevSnapProblemId = prevWs.code?.problemId || null;
  const problemSwitched = Boolean(
    activeCodingId && (input.forceNewProblem || (prevSnapProblemId && prevSnapProblemId !== activeCodingId))
  );
  let nextWsCode = prevWs.code || null;
  if (activeCodingId && (problemSwitched || !nextWsCode)) {
    const savedForNew = state.savedCodeByProblem?.[activeCodingId];
    const starterMap = (state.codingProblem?.starterCode || {}) as Record<string, string>;
    const defaultLang =
      savedForNew?.language ||
      (starterMap.python ? "python" : Object.keys(starterMap)[0] || "python");
    const nextCodeText =
      savedForNew?.code !== undefined
        ? String(savedForNew.code)
        : String(starterMap[defaultLang] || "");
    const nextHash = computeStableHash(`${defaultLang}:${nextCodeText}`);
    nextWsCode = {
      problemId: activeCodingId,
      problemTitle: state.codingProblem?.title || null,
      language: defaultLang,
      code: nextCodeText,
      codeVersion: `code_${activeCodingId}_${nextHash.slice(0, 8)}`,
      codeHash: nextHash,
      updatedAt: savedForNew?.updatedAt || nowIso,
      previousCode: undefined,
      previousCodeVersion: undefined,
    };
  }
  bp.workspaceSnapshot = {
    ...prevWs,
    workspaceVersion: Number(prevWs.workspaceVersion || 0) + 1,
    activeRound: state.activeMode,
    updatedAt: nowIso,
    code: nextWsCode,
  };

  return {
    ok: true,
    idempotent: false,
    activeMode: state.activeMode,
    previousRound: state.previousRound,
    roundState: sanitizeRoundStateForClient(state),
    updatedBlueprint: bp,
    codingProblem: sanitizeCodingProblemForClient(state.codingProblem),
    systemDesignProblem: state.systemDesignProblem,
    authoritativeSpokenPrompt,
  };
}
