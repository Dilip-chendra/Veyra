import type {
  AssessmentIntegrityMode,
  IntegrityAuditEvent,
  IntegrityClassification,
  IntegrityRiskTier,
  IntegritySummary,
  ReviewerAuditAction,
} from "../../types/index.ts";
import { AiIntegrityAuditor } from "../services/aiIntegrityAuditor.ts";
import {
  getIntegrityClassificationLabel,
  resolveIntegrityModeConfig,
} from "./assessmentIntegrityModes.ts";

export interface ActiveSessionValidationResult {
  allowed: boolean;
  statusCode: number;
  error?: string;
  code?: string;
  serverElapsedSeconds: number;
  remainingSeconds: number;
}

export interface SessionIntegrityState {
  activeQuestionId: string | null;
  lastQuestionIssuedAtMs: number;
  processedTurnIds: string[];
  recentAnswerFingerprints: Array<{ qId: string; hash: string; latencyMs: number; ts: number }>;
  verifiedCodeExecutionIds: string[];
  rapidTurnCount: number;
  bulkInsertionCount: number;
  automationCadenceCount: number;
  replayAttemptCount: number;
  dynamicVerificationsCompleted: number;
  completedRounds: string[];
}

export interface ServerTurnClientSignals {
  pasteDetected?: boolean;
  bulkInsertionDelta?: number;
  editingDurationMs?: number;
  focusShiftsDuringDraft?: number;
  inputMethod?: "voice" | "text" | "code" | "mixed";
  accessibilityToolActive?: boolean;
}

export interface ServerTextTurnSignalReport {
  serverElapsedSeconds: number;
  serverTurnLatencyMs: number;
  flagged: boolean;
  riskLevel: "LOW" | "MEDIUM" | "ELEVATED";
  reasons: string[];
  emittedSignals: Array<{
    eventType: string;
    severity: "LOW" | "MEDIUM" | "ELEVATED" | "HIGH";
    description: string;
    metadata: Record<string, unknown>;
  }>;
  suppressedBecauseModeOrAccessibility: boolean;
}

const ACTIVE_INTERVIEW_STATUSES = new Set([
  "ACTIVE_INTERVIEW",
  "IN_PROGRESS",
  "WAITING_FOR_INPUT",
  "PROCESSING_INPUT",
  "GENERATING_RESPONSE",
]);

const TERMINAL_INTERVIEW_STATUSES = new Set(["COMPLETED", "ABANDONED", "ABORTED"]);

export function readSessionIntegrityState(bp: Record<string, any>): SessionIntegrityState {
  const raw = (bp?.sessionIntegrityState || {}) as Partial<SessionIntegrityState>;
  return {
    activeQuestionId: typeof raw.activeQuestionId === "string" ? raw.activeQuestionId : null,
    lastQuestionIssuedAtMs:
      typeof raw.lastQuestionIssuedAtMs === "number" && raw.lastQuestionIssuedAtMs > 0
        ? raw.lastQuestionIssuedAtMs
        : Date.now(),
    processedTurnIds: Array.isArray(raw.processedTurnIds)
      ? raw.processedTurnIds.map(String).slice(-64)
      : [],
    recentAnswerFingerprints: Array.isArray(raw.recentAnswerFingerprints)
      ? raw.recentAnswerFingerprints.slice(-24)
      : [],
    verifiedCodeExecutionIds: Array.isArray(raw.verifiedCodeExecutionIds)
      ? raw.verifiedCodeExecutionIds.map(String).slice(-40)
      : [],
    rapidTurnCount: Number(raw.rapidTurnCount || 0),
    bulkInsertionCount: Number(raw.bulkInsertionCount || 0),
    automationCadenceCount: Number(raw.automationCadenceCount || 0),
    replayAttemptCount: Number(raw.replayAttemptCount || 0),
    dynamicVerificationsCompleted: Number(raw.dynamicVerificationsCompleted || 0),
    completedRounds: Array.isArray(raw.completedRounds)
      ? raw.completedRounds.map(String)
      : [],
  };
}

export function validateActiveInterviewState(
  interview: {
    status: string;
    startedAt?: Date | string | null;
    durationMinutes?: number | null;
  },
  blueprint: Record<string, any>,
  options: {
    nowMs?: number;
    graceSeconds?: number;
    allowExpired?: boolean;
  } = {}
): ActiveSessionValidationResult {
  const nowMs = options.nowMs ?? Date.now();
  const status = String(interview.status || "");

  if (TERMINAL_INTERVIEW_STATUSES.has(status)) {
    return {
      allowed: false,
      statusCode: 400,
      code: "INTERVIEW_ALREADY_CONCLUDED",
      error: `Interview has already concluded with status '${status}'.`,
      serverElapsedSeconds: 0,
      remainingSeconds: 0,
    };
  }

  if (!ACTIVE_INTERVIEW_STATUSES.has(status) || !interview.startedAt) {
    return {
      allowed: false,
      statusCode: 400,
      code: "PREFLIGHT_START_REQUIRED",
      error:
        "Assessment session is not active. Complete mandatory preflight consent and call /start first.",
      serverElapsedSeconds: 0,
      remainingSeconds: 0,
    };
  }

  const consents = blueprint?.consentStatus as
    | { identityCertified?: boolean; rulesAcknowledged?: boolean }
    | undefined;
  if (
    consents &&
    (consents.identityCertified === false || consents.rulesAcknowledged === false)
  ) {
    return {
      allowed: false,
      statusCode: 400,
      code: "CONSENT_MISSING",
      error: "Mandatory candidate identity certification and rules acknowledgment are required.",
      serverElapsedSeconds: 0,
      remainingSeconds: 0,
    };
  }

  const startedAtMs = new Date(interview.startedAt).getTime();
  const durationMinutes = Math.min(180, Math.max(10, Number(interview.durationMinutes || 30)));
  const pauseBudgetMs = Math.min(15 * 60_000, Math.max(0, Number(blueprint?.serverPauseAccumulatedMs || 0)));
  const rawElapsedMs = Math.max(0, nowMs - (Number.isFinite(startedAtMs) ? startedAtMs : nowMs) - pauseBudgetMs);
  const serverElapsedSeconds = Math.round(rawElapsedMs / 1000);
  const durationSeconds = durationMinutes * 60;
  const remainingSeconds = Math.max(0, durationSeconds - serverElapsedSeconds);
  const graceSeconds = options.graceSeconds ?? 300; // 5 min network/closing buffer

  if (!options.allowExpired && serverElapsedSeconds > durationSeconds + graceSeconds) {
    return {
      allowed: false,
      statusCode: 400,
      code: "SESSION_TIME_EXPIRED",
      error: "Assessment window has expired based on server session clock. Conclude via /complete.",
      serverElapsedSeconds,
      remainingSeconds: 0,
    };
  }

  return {
    allowed: true,
    statusCode: 200,
    serverElapsedSeconds,
    remainingSeconds,
  };
}

export function normalizeAnswerFingerprint(text: string): string {
  const normalized = String(text || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0xdeadbeef;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}:${normalized.length}`;
}

export function validateTurnSequenceAndReplay(params: {
  qRows: Array<{ id: string; questionText?: string | null; order?: number | null }>;
  turnRows: Array<{ sequence?: number | null; candidateTranscript?: string | null; activeQuestionId?: string | null }>;
  bp: Record<string, any>;
  candidateAnswer: string;
  suppliedQuestionId?: string | null;
  turnId?: string | null;
  idempotencyKey?: string | null;
  requireStrictQuestionId?: boolean;
}): {
  ok: boolean;
  statusCode: number;
  code?: string;
  error?: string;
  activeQuestionId: string | null;
  replayAttempt: boolean;
  duplicateTurnId: boolean;
  answerHash: string;
  effectiveTurnKey: string | null;
} {
  const lastQ = params.qRows[params.qRows.length - 1] || null;
  const activeQuestionId = lastQ?.id || null;
  const integrityState = readSessionIntegrityState(params.bp);
  const suppliedQId = typeof params.suppliedQuestionId === "string" ? params.suppliedQuestionId.trim() : "";

  if (suppliedQId && activeQuestionId && suppliedQId !== activeQuestionId) {
    return {
      ok: false,
      statusCode: 409,
      code: "STALE_OR_INVALID_QUESTION_ID",
      error: "Submitted questionId does not match the active server question. Refresh session state.",
      activeQuestionId,
      replayAttempt: true,
      duplicateTurnId: false,
      answerHash: "",
      effectiveTurnKey: null,
    };
  }

  if (params.requireStrictQuestionId && activeQuestionId && !suppliedQId) {
    return {
      ok: false,
      statusCode: 400,
      code: "QUESTION_ID_REQUIRED",
      error: "Active server questionId is required for Verified Assessment submissions.",
      activeQuestionId,
      replayAttempt: false,
      duplicateTurnId: false,
      answerHash: "",
      effectiveTurnKey: null,
    };
  }

  const rawTurnKey = String(params.idempotencyKey || params.turnId || "").trim().slice(0, 120);
  if (rawTurnKey && integrityState.processedTurnIds.includes(rawTurnKey)) {
    return {
      ok: false,
      statusCode: 409,
      code: "DUPLICATE_TURN_SUBMISSION",
      error: "This turn submission has already been processed by the server.",
      activeQuestionId,
      replayAttempt: false,
      duplicateTurnId: true,
      answerHash: "",
      effectiveTurnKey: rawTurnKey,
    };
  }

  const answerHash = normalizeAnswerFingerprint(params.candidateAnswer);
  const isLongAnswer = params.candidateAnswer.trim().length >= 35;
  const lastTurn = params.turnRows[params.turnRows.length - 1];

  // Detect exact duplicate replay of the immediately prior substantive candidate answer
  if (
    isLongAnswer &&
    lastTurn?.candidateTranscript &&
    normalizeAnswerFingerprint(lastTurn.candidateTranscript) === answerHash
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: "REPLAY_DETECTED",
      error: "Duplicate answer replay detected. Please respond directly to the current prompt.",
      activeQuestionId,
      replayAttempt: true,
      duplicateTurnId: false,
      answerHash,
      effectiveTurnKey: rawTurnKey || null,
    };
  }

  if (
    isLongAnswer &&
    activeQuestionId &&
    integrityState.recentAnswerFingerprints.some(
      (entry) => entry.qId === activeQuestionId && entry.hash === answerHash
    )
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: "REPLAY_DETECTED",
      error: "Answer already submitted for this question.",
      activeQuestionId,
      replayAttempt: true,
      duplicateTurnId: false,
      answerHash,
      effectiveTurnKey: rawTurnKey || null,
    };
  }

  return {
    ok: true,
    statusCode: 200,
    activeQuestionId,
    replayAttempt: false,
    duplicateTurnId: false,
    answerHash,
    effectiveTurnKey: rawTurnKey || null,
  };
}

export function analyzeServerTextTurnSignals(params: {
  candidateAnswer: string;
  bp: Record<string, any>;
  startedAtMs: number;
  questionIssuedAtMs?: number | null;
  nowMs?: number;
  integrityMode: AssessmentIntegrityMode;
  clientSignals?: ServerTurnClientSignals | null;
}): ServerTextTurnSignalReport {
  const nowMs = params.nowMs ?? Date.now();
  const state = readSessionIntegrityState(params.bp);
  const issuedAtMs =
    typeof params.questionIssuedAtMs === "number" && params.questionIssuedAtMs > 0
      ? params.questionIssuedAtMs
      : state.lastQuestionIssuedAtMs || params.startedAtMs;

  const serverElapsedSeconds = Math.max(0, Math.round((nowMs - params.startedAtMs) / 1000));
  const serverTurnLatencyMs = Math.max(0, nowMs - issuedAtMs);

  const cs = params.clientSignals || {};
  const isPracticeOrFork =
    params.integrityMode === "PRACTICE" || params.integrityMode === "HUMAN_AI_COLLABORATION";
  const accessibilityActive = Boolean(cs.accessibilityToolActive);

  // If mode permits AI assistance or approved accessibility tool is active, do NOT classify text cadence/paste as policy anomalies
  if (isPracticeOrFork || accessibilityActive) {
    return {
      serverElapsedSeconds,
      serverTurnLatencyMs,
      flagged: false,
      riskLevel: "LOW",
      reasons: [],
      emittedSignals: [],
      suppressedBecauseModeOrAccessibility: true,
    };
  }

  const trimmed = params.candidateAnswer.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const charCount = trimmed.length;
  const bulkDelta = Math.max(0, Number(cs.bulkInsertionDelta || 0));
  const clientEditMs = Math.max(0, Number(cs.editingDurationMs || 0));
  const effectiveElapsedForAuditor =
    clientEditMs > 0 ? Math.min(clientEditMs, Math.max(serverTurnLatencyMs, clientEditMs)) : serverTurnLatencyMs;

  const emittedSignals: ServerTextTurnSignalReport["emittedSignals"] = [];
  const reasons: string[] = [];

  // 1. Run shared AiIntegrityAuditor server-side using observed turn timings + paste metadata
  const clientAudited = AiIntegrityAuditor.auditResponse(
    trimmed,
    effectiveElapsedForAuditor,
    Boolean(cs.pasteDetected)
  );
  for (const item of clientAudited.evidence) {
    emittedSignals.push({
      eventType: item.type,
      severity: item.type === "MARKDOWN_PASTED" || item.type === "RAPID_TEXT_INSERTION" ? "ELEVATED" : "MEDIUM",
      description: item.description,
      metadata: {
        charCount,
        wordCount,
        serverTurnLatencyMs,
        clientEditingMs: clientEditMs,
        source: "server_turn_audit",
      },
    });
  }
  reasons.push(...clientAudited.reasons);

  // 2. Programmatic DOM injection / Skydive-style bulk text jump without firing paste listener
  if (bulkDelta >= 80 && !cs.pasteDetected) {
    const desc = `Single-event bulk text insertion of ${bulkDelta} chars detected in editor without standard typing cadence (note: accessibility tools excluded).`;
    reasons.push(desc);
    emittedSignals.push({
      eventType: "BULK_TEXT_INSERTION",
      severity: bulkDelta >= 220 ? "HIGH" : "ELEVATED",
      description: desc,
      metadata: { bulkDelta, charCount, wordCount, serverTurnLatencyMs },
    });
  }

  // 3. Server-clock latency check (impossible/atypical reading + authoring window for large polished answers)
  if (charCount >= 180 && serverTurnLatencyMs > 0 && serverTurnLatencyMs < 3500) {
    const desc = `Substantial ${wordCount}-word response (${charCount} chars) submitted within ${(serverTurnLatencyMs / 1000).toFixed(1)}s of question issuance.`;
    reasons.push(desc);
    emittedSignals.push({
      eventType: "RAPID_HIGH_VOLUME_RESPONSE",
      severity: "ELEVATED",
      description: desc,
      metadata: { charCount, wordCount, serverTurnLatencyMs },
    });
  }

  // 4. Formatted LLM-style structured response (bullet points/headers) submitted via chat input in under 10s
  const hasStructuredOutline =
    ((trimmed.includes("1.") && trimmed.includes("2.")) ||
      trimmed.includes("###") ||
      trimmed.includes("```") ||
      trimmed.includes("\n- ")) &&
    charCount >= 160;
  if (hasStructuredOutline && serverTurnLatencyMs > 0 && serverTurnLatencyMs < 10_000 && !cs.pasteDetected) {
    const desc = `Structured markdown/numbered technical outline (${wordCount} words) submitted within ${(serverTurnLatencyMs / 1000).toFixed(1)}s.`;
    reasons.push(desc);
    emittedSignals.push({
      eventType: "AUTOMATION_OUTLINE_PATTERN",
      severity: "ELEVATED",
      description: desc,
      metadata: { charCount, wordCount, serverTurnLatencyMs },
    });
  }

  // 5. Repeated rapid cadence across turns (supports flagging Skydive-like scripts)
  if (state.rapidTurnCount >= 1 && charCount >= 120 && serverTurnLatencyMs < 8000) {
    const desc = `Repeated fast multi-sentence text submissions (${state.rapidTurnCount + 1} consecutive turns <8s).`;
    reasons.push(desc);
    emittedSignals.push({
      eventType: "SUSPECTED_AUTOMATION_CADENCE",
      severity: "HIGH",
      description: desc,
      metadata: { consecutiveRapidTurns: state.rapidTurnCount + 1, serverTurnLatencyMs },
    });
  }

  const flagged = emittedSignals.length > 0;
  const riskLevel = emittedSignals.some((s) => s.severity === "HIGH" || s.severity === "ELEVATED")
    ? "ELEVATED"
    : flagged
    ? "MEDIUM"
    : "LOW";

  return {
    serverElapsedSeconds,
    serverTurnLatencyMs,
    flagged,
    riskLevel,
    reasons,
    emittedSignals,
    suppressedBecauseModeOrAccessibility: false,
  };
}

/**
 * Dynamic Answer Verification Directive (Part A Section 6):
 * Extracts specific technical claims from candidate answer and instructs the LLM/follow-up layer
 * to investigate WHY, ASSUMPTIONS, ALTERNATIVES, LIMITATIONS/FAILURE MODES, CHANGED CONSTRAINTS,
 * and PRACTICAL IMPLEMENTATION rather than accepting textbook first answers.
 */
export function buildDynamicVerificationDirective(params: {
  candidateAnswer: string;
  integrityMode?: AssessmentIntegrityMode;
  role?: string;
  turnNumber?: number;
  activeQuestionText?: string;
  resumeText?: string | null;
  claimedTopics?: string[];
}): {
  detectedConcepts: string[];
  probeDirective: string;
  probeFocus: string[];
} {
  const lower = params.candidateAnswer.toLowerCase();
  const conceptChecks: Array<[RegExp, string, string]> = [
    [/\b(redis|memcached|cache|caching|cdn)\b/i, "caching", "Ask why caching fits this write/read ratio, how stale/outdated cache invalidation or thundering herds are handled, and what breaks if cache misses spike or cache disappears."],
    [/\b(kafka|rabbitmq|sqs|queue|pub\/sub|event[- ]?driven|dlq)\b/i, "async messaging", "Ask what assumptions ordering/delivery guarantees rely on, how duplicate/out-of-order messages and DLQ backlogs are recovered, and why simpler sync HTTP wasn't enough."],
    [/\b(postgres|mysql|sql|index|btree|shard|partition|acid|transaction)\b/i, "database & indexing", "Ask how composite index column order or sharding keys fail under skewed hot keys, what write amplification trade-offs occur, and how to validate with EXPLAIN."],
    [/\b(microservice|grpc|graphql|rest|api gateway|load balancer|circuit breaker)\b/i, "service architecture", "Ask what assumptions justify distributed network hops over a modular monolith, how partial failures/retries cascade, and how SLA degradation behaves under load."],
    [/\b(jwt|oauth|rbac|session|auth|encryption|hmac|ssrf|xss)\b/i, "security & auth", "Ask what trust boundaries or revocation edge cases fail when tokens/sessions or third-party webhooks are compromised."],
    [/\b(llm|rag|embedding|vector|agent|prompt|fine[- ]?tune)\b/i, "AI/LLM systems", "Ask how hallucination, retrieval staleness, tail latency, and evaluation determinism are verified outside happy-path prompts."],
    [/\b(thread|async|lock|mutex|race|concurrency|worker|pool)\b/i, "concurrency", "Ask for specific race conditions, deadlock ordering, backpressure limits, or concrete code edits needed to keep state safe."],
  ];

  const matched = conceptChecks.filter(([rx]) => rx.test(lower));
  const detectedConcepts = matched.map(([, name]) => name);
  const conceptDirectives = matched.slice(0, 2).map(([, , dir]) => dir);

  const probeFocus = [
    "Why this choice fits the specific workload over alternatives",
    "Key assumptions the solution depends on",
    "Limitations, stale state, or failure behavior",
    "How the design adapts if constraints change (10x scale, partition, read/write inversion)",
    "Practical verification or implementation detail",
  ];

  const verificationReason =
    params.integrityMode === "VERIFIED_ASSESSMENT"
      ? "VERIFIED_ASSESSMENT dynamic verification: do NOT stop at surface correctness."
      : "Dynamic concept verification: probe depth beyond textbook summary.";

  const probeDirective = [
    verificationReason,
    conceptDirectives.length > 0
      ? conceptDirectives.join(" ")
      : `Probe candidate's concrete reasoning for ${params.role || "this engineering role"}: ask why they chose their approach over one named alternative, what assumption fails first, and how they would validate it practically.`,
    (params.turnNumber ?? 1) >= 2
      ? "Also vary one requirement or ask how the candidate would debug/modify it in practice."
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    detectedConcepts,
    probeDirective,
    probeFocus,
  };
}

/**
 * Shared Edge & Node Integrity Event Aggregator (Part A Sections 3, 11):
 * Reconstructs complete IntegritySummary and non-accusatory IntegrityClassification
 * from ALL InterviewEvent integrity records (never dropping Edge events).
 */
export function aggregateIntegrityFromEvents(params: {
  eventRows: Array<{ eventType?: string; payload?: string | null; timestamp?: Date | string | null }>;
  bp: Record<string, any>;
  integrityMode?: AssessmentIntegrityMode;
  insufficientEvidence?: boolean;
  interrupted?: boolean;
}): IntegritySummary & {
  integrityMode: AssessmentIntegrityMode;
  integrityClassification: IntegrityClassification;
  integrityClassificationLabel: string;
} {
  const bp = params.bp || {};
  const modeCfg = resolveIntegrityModeConfig({
    integrityMode: params.integrityMode ?? bp.integrityMode,
    policyTier: bp.policyTier,
    proctoringMode: bp.proctoringMode,
    blueprint: bp,
  });

  const existingSummary = (bp.integritySummary || {}) as Partial<IntegritySummary>;
  const summary: IntegritySummary & {
    integrityMode: AssessmentIntegrityMode;
    integrityClassification: IntegrityClassification;
    integrityClassificationLabel: string;
  } = {
    fullscreenExits: 0,
    tabSwitches: 0,
    blurEvents: 0,
    pastesRecorded: 0,
    cameraAnomalies: 0,
    phoneDetections: 0,
    blockedPastesCount: 0,
    suspiciousInsertionsCount: 0,
    readingGlancesCount: 0,
    multiFaceEvents: 0,
    audioAnomalies: 0,
    concurrentSessions: 0,
    bulkInsertions: 0,
    rapidTurnFlags: 0,
    replayAttempts: 0,
    automationPatternFlags: 0,
    adherenceScore: 100,
    events: [],
    overallFlag: "NORMAL",
    riskTier: "LOW",
    policyTier: modeCfg.mappedPolicyTier,
    assistancePolicy: modeCfg.assistancePolicy,
    pastePolicy: modeCfg.pastePolicy,
    integrityMode: modeCfg.mode,
    integrityClassification: "NO_MATERIAL_ANOMALIES",
    integrityClassificationLabel: getIntegrityClassificationLabel("NO_MATERIAL_ANOMALIES"),
    reviewerActions: Array.isArray(existingSummary.reviewerActions)
      ? existingSummary.reviewerActions
      : [],
    accessibilityAccommodations: Array.isArray(bp.accessibilityAccommodations)
      ? bp.accessibilityAccommodations
      : existingSummary.accessibilityAccommodations || [],
  };

  let screenShareInterrupted = 0;

  for (const row of params.eventRows) {
    const rawType = String(row.eventType || "");
    if (!rawType.startsWith("INTEGRITY_") && rawType !== "CONCURRENT_SESSION_DETECTED") continue;

    let payload: Record<string, any> = {};
    try {
      payload = typeof row.payload === "string" ? JSON.parse(row.payload) : (row.payload as any) || {};
    } catch {}

    const evtName = String(
      payload.eventType ||
        payload.reason ||
        rawType.replace(/^INTEGRITY_/, "")
    ).toUpperCase();
    const ts =
      typeof payload.timestamp === "number"
        ? payload.timestamp
        : row.timestamp
        ? new Date(row.timestamp).getTime()
        : Date.now();
    const severity = (payload.severity || "LOW") as IntegrityAuditEvent["severity"];

    summary.events.push({
      id: typeof payload.id === "string" && payload.id ? payload.id : `evt_${ts}_${summary.events.length}`,
      eventType: evtName as any,
      timestamp: ts,
      durationMs: Number(payload.durationMs || 0) || undefined,
      context: typeof payload.context === "string" ? payload.context : typeof payload.description === "string" ? payload.description : undefined,
      severity,
    });

    if (evtName === "FULLSCREEN_EXIT") summary.fullscreenExits += 1;
    else if (evtName === "TAB_HIDDEN") summary.tabSwitches += 1;
    else if (evtName === "WINDOW_BLUR") summary.blurEvents += 1;
    else if (evtName === "PASTE_DETECTED" || evtName === "EXTERNAL_CLIPBOARD_PASTE" || evtName === "MONACO_PASTE_LOGGED") {
      summary.pastesRecorded += 1;
    } else if (evtName === "MONACO_PASTE_BLOCKED") {
      summary.blockedPastesCount = (summary.blockedPastesCount || 0) + 1;
    } else if (evtName === "LARGE_CODE_INSERTION" || evtName === "RAPID_TEXT_INSERTION" || evtName === "MARKDOWN_PASTED") {
      summary.suspiciousInsertionsCount = (summary.suspiciousInsertionsCount || 0) + 1;
    } else if (evtName === "BULK_TEXT_INSERTION") {
      summary.bulkInsertions = (summary.bulkInsertions || 0) + 1;
      summary.suspiciousInsertionsCount = (summary.suspiciousInsertionsCount || 0) + 1;
    } else if (evtName === "RAPID_HIGH_VOLUME_RESPONSE") {
      summary.rapidTurnFlags = (summary.rapidTurnFlags || 0) + 1;
    } else if (evtName === "REPLAY_ATTEMPT") {
      summary.replayAttempts = (summary.replayAttempts || 0) + 1;
    } else if (evtName === "AUTOMATION_OUTLINE_PATTERN" || evtName === "SUSPECTED_AUTOMATION_CADENCE") {
      summary.automationPatternFlags = (summary.automationPatternFlags || 0) + 1;
    } else if (evtName === "PHONE_DETECTED") {
      summary.phoneDetections = (summary.phoneDetections || 0) + 1;
    } else if (evtName === "MULTI_FACE_DETECTED") {
      summary.multiFaceEvents = (summary.multiFaceEvents || 0) + 1;
    } else if (evtName === "DOWNWARD_READING_DETECTED") {
      summary.readingGlancesCount = (summary.readingGlancesCount || 0) + 1;
    } else if (evtName === "CAMERA_ANOMALY" || evtName === "FACE_ABSENT") {
      summary.cameraAnomalies += 1;
    } else if (evtName === "CONCURRENT_SESSION_DETECTED" || payload.concurrentDetected) {
      summary.concurrentSessions = (summary.concurrentSessions || 0) + 1;
    } else if (evtName === "AUDIO_ANOMALY" || evtName === "ECHO_OR_MISSING_AUDIO" || evtName === "MISSING_AUDIO_EVIDENCE") {
      summary.audioAnomalies = (summary.audioAnomalies || 0) + 1;
    } else if (evtName === "SCREEN_SHARE_INTERRUPTED") {
      screenShareInterrupted += 1;
    }
  }

  summary.events = summary.events.slice(-60);

  // Merge numeric floor from pre-existing summary if no granular events were stored earlier
  summary.fullscreenExits = Math.max(summary.fullscreenExits, Number(existingSummary.fullscreenExits || 0));
  summary.tabSwitches = Math.max(summary.tabSwitches, Number(existingSummary.tabSwitches || 0));
  summary.blurEvents = Math.max(summary.blurEvents, Number(existingSummary.blurEvents || 0));
  summary.pastesRecorded = Math.max(summary.pastesRecorded, Number(existingSummary.pastesRecorded || 0));

  let penalty =
    summary.fullscreenExits * 8 +
    summary.tabSwitches * 6 +
    summary.blurEvents * 4 +
    summary.pastesRecorded * 10 +
    (summary.blockedPastesCount || 0) * 6 +
    (summary.suspiciousInsertionsCount || 0) * 14 +
    (summary.rapidTurnFlags || 0) * 12 +
    (summary.automationPatternFlags || 0) * 16 +
    (summary.replayAttempts || 0) * 12 +
    (summary.phoneDetections || 0) * 20 +
    (summary.multiFaceEvents || 0) * 18 +
    (summary.concurrentSessions || 0) * 22 +
    (summary.audioAnomalies || 0) * 8 +
    summary.cameraAnomalies * 4;

  // In PRACTICE or HUMAN_AI_COLLABORATION, do NOT penalize AI/paste signals
  if (modeCfg.mode !== "VERIFIED_ASSESSMENT") {
    penalty = (summary.replayAttempts || 0) * 10;
  }

  summary.adherenceScore = Math.max(0, Math.min(100, 100 - penalty));

  const latestReviewerAction = summary.reviewerActions?.[summary.reviewerActions.length - 1];
  if (latestReviewerAction?.action === "CONFIRM_BREACH") {
    summary.overallFlag = "MANUAL_REVIEW_RECOMMENDED";
    summary.riskTier = "CRITICAL";
    summary.integrityClassification = "CONFIRMED_POLICY_VIOLATION";
  } else if (
    latestReviewerAction?.action === "DISMISS_FALSE_POSITIVE" ||
    latestReviewerAction?.action === "MARK_REVIEWED"
  ) {
    summary.overallFlag = "NORMAL";
    summary.riskTier = "LOW";
    summary.integrityClassification = "NO_MATERIAL_ANOMALIES";
  } else if (params.insufficientEvidence) {
    summary.overallFlag = "NOTED_ANOMALIES";
    summary.riskTier = "MEDIUM";
    summary.integrityClassification = "INSUFFICIENT_EVIDENCE";
  } else if (params.interrupted || screenShareInterrupted >= 2) {
    summary.overallFlag = "MANUAL_REVIEW_RECOMMENDED";
    summary.riskTier = "HIGH";
    summary.integrityClassification = "ASSESSMENT_INTERRUPTED";
  } else if (modeCfg.mode !== "VERIFIED_ASSESSMENT") {
    summary.overallFlag = "NORMAL";
    summary.riskTier = "LOW";
    summary.integrityClassification =
      modeCfg.mode === "HUMAN_AI_COLLABORATION"
        ? "NO_MATERIAL_ANOMALIES"
        : bp.consentStatus?.cameraConsent || bp.monitoringInitialized
        ? "NO_MATERIAL_ANOMALIES"
        : "LIMITED_VERIFICATION";
  } else if (
    penalty >= 28 ||
    (summary.automationPatternFlags || 0) > 0 ||
    (summary.rapidTurnFlags || 0) > 0 ||
    (summary.bulkInsertions || 0) > 0 ||
    (summary.concurrentSessions || 0) > 0 ||
    (summary.phoneDetections || 0) > 0 ||
    (summary.multiFaceEvents || 0) > 0
  ) {
    summary.overallFlag = "MANUAL_REVIEW_RECOMMENDED";
    summary.riskTier = penalty >= 50 ? "CRITICAL" : "HIGH";
    summary.integrityClassification = "REVIEW_REQUIRED";
  } else if (penalty >= 10) {
    summary.overallFlag = "NOTED_ANOMALIES";
    summary.riskTier = "MEDIUM";
    summary.integrityClassification = "REVIEW_REQUIRED";
  } else if (!bp.consentStatus?.cameraConsent && modeCfg.requireCamera) {
    summary.overallFlag = "NORMAL";
    summary.riskTier = "LOW";
    summary.integrityClassification = "LIMITED_VERIFICATION";
  } else {
    summary.overallFlag = "NORMAL";
    summary.riskTier = "LOW";
    summary.integrityClassification = "NO_MATERIAL_ANOMALIES";
  }

  summary.integrityClassificationLabel = getIntegrityClassificationLabel(
    summary.integrityClassification
  );

  return summary;
}
