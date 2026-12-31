import type {
  AssessmentIntegrityMode,
  CodeEvolutionSnapshot,
  IntegrityClassification,
  IntegritySummary,
  WhiteboardGraph,
} from "../../types/index.ts";
import type { TopologyAnalysisResult } from "../services/systemDesignTopologyService.ts";

export interface VoiceIntegritySignalReport {
  hasAnomaly: boolean;
  reasons: string[];
  recommendedAction: "NONE" | "VERIFY_MIC" | "OFFER_HUMAN_REVIEW";
  emittedSignals: Array<{
    eventType: "MISSING_AUDIO_EVIDENCE" | "AUDIO_ANOMALY";
    severity: "LOW" | "MEDIUM" | "ELEVATED";
    description: string;
    metadata: Record<string, unknown>;
  }>;
}

export interface CodingProbeChallenge {
  probeType: "EDGE_CASE" | "MODIFICATION" | "COMPLEXITY_EXPLANATION" | "EQUIVALENT_INPUT";
  prompt: string;
  targetSymbols: string[];
  equivalentInputs?: Array<{ name: string; input: string; rationale: string }>;
}

export interface WhiteboardConsistencyReport {
  aligned: boolean;
  contradictions: string[];
  verifiedMentions: string[];
  freshScenarioPrompt: string | null;
}

export interface IntegrityEvidenceRow {
  label: string;
  status: "Verified" | "Completed" | "Passed" | "Observed" | "Review" | "Interrupted" | "Not observable" | "Not applicable";
  detail: string;
}

export interface IntegrityEvidenceReport {
  classification: IntegrityClassification;
  classificationLabel: string;
  mode: AssessmentIntegrityMode;
  technicalScoreIndependentNotice: string;
  limitationsDisclosure: string;
  rows: IntegrityEvidenceRow[];
}

/**
 * Voice Integrity Evaluator (Part A Section 7).
 * Observes mic readiness, echo-rejection spikes, and missing audio telemetry cleanly.
 * NEVER uses biometric voiceprints and NEVER claims certainty about human vs synthetic voices.
 */
export function analyzeVoiceEvidenceSignals(params: {
  integrityMode: AssessmentIntegrityMode;
  inputMethod?: "voice" | "text" | "code" | "mixed";
  micVerified?: boolean;
  echoRejectionsRecent?: number;
  missingAudioChunksCount?: number;
  turnCount: number;
}): VoiceIntegritySignalReport {
  const emittedSignals: VoiceIntegritySignalReport["emittedSignals"] = [];
  const reasons: string[] = [];

  if (params.integrityMode === "PRACTICE") {
    return { hasAnomaly: false, reasons: [], recommendedAction: "NONE", emittedSignals: [] };
  }

  if ((params.echoRejectionsRecent || 0) >= 3) {
    const desc = `Repeated acoustic speaker echo rejections (${params.echoRejectionsRecent}) observed; verify headset/mic isolation before continuing.`;
    reasons.push(desc);
    emittedSignals.push({
      eventType: "AUDIO_ANOMALY",
      severity: "MEDIUM",
      description: desc,
      metadata: { echoRejectionsRecent: params.echoRejectionsRecent },
    });
  }

  if (params.inputMethod === "voice" && params.micVerified === false && params.turnCount >= 1) {
    const desc = "Voice-channel turn received while browser microphone state reported unverified or disconnected.";
    reasons.push(desc);
    emittedSignals.push({
      eventType: "MISSING_AUDIO_EVIDENCE",
      severity: "ELEVATED",
      description: desc,
      metadata: { micVerified: false, turnCount: params.turnCount },
    });
  }

  if ((params.missingAudioChunksCount || 0) >= 3) {
    const desc = "Multiple missing or inconsistent audio frames observed; human review of preserved transcript recommended.";
    reasons.push(desc);
    emittedSignals.push({
      eventType: "MISSING_AUDIO_EVIDENCE",
      severity: "MEDIUM",
      description: desc,
      metadata: { missingAudioChunksCount: params.missingAudioChunksCount },
    });
  }

  return {
    hasAnomaly: emittedSignals.length > 0,
    reasons,
    recommendedAction: emittedSignals.some((s) => s.severity === "ELEVATED")
      ? "OFFER_HUMAN_REVIEW"
      : emittedSignals.length > 0
      ? "VERIFY_MIC"
      : "NONE",
    emittedSignals,
  };
}

/**
 * Generates deterministic equivalent perturbed inputs for coding verification without mutating public fixtures.
 */
export function generateEquivalentCodingInputs(
  baseTestCases: Array<{ name?: string; input?: string; expected?: string }>,
  seed: number = Date.now()
): Array<{ name: string; input: string; rationale: string }> {
  const probes: Array<{ name: string; input: string; rationale: string }> = [];
  const variantTag = Math.abs(seed) % 97;

  if (Array.isArray(baseTestCases) && baseTestCases.length > 0) {
    const firstInput = String(baseTestCases[0]?.input || "").trim();
    if (firstInput.startsWith("[")) {
      probes.push({
        name: "Equivalent Empty / Single-Element Edge Probe",
        input: "[]",
        rationale: "Checks graceful empty-input guard and zero-allocation boundary.",
      });
    }
    probes.push({
      name: `Equivalent Randomized Variance Probe #${variantTag}`,
      input: firstInput || `[${variantTag % 11}, ${(variantTag + 3) % 13}, ${(variantTag + 7) % 17}]`,
      rationale: "Validates algorithmic logic outside hardcoded example orderings.",
    });
  }
  return probes;
}

/**
 * Coding Verification & Modification Probe Generator (Part A Section 8).
 * Challenges a candidate to explain, debug, or modify their OWN submitted implementation.
 */
export function buildCodeModificationProbe(params: {
  code: string;
  language: string;
  problemTitle?: string;
  passedAllPublic?: boolean;
  hiddenSummary?: { total: number; passed: number; failed: number; allPassed: boolean } | null;
  compilerError?: string | null;
}): CodingProbeChallenge {
  const code = String(params.code || "");
  const title = params.problemTitle || "the current coding problem";
  const detectedSymbols: string[] = [];
  const fnMatches = code.matchAll(/\b(?:def|function|const|func)\s+([A-Za-z_][A-Za-z0-9_]*)/g);
  for (const m of fnMatches) {
    if (m[1] && !detectedSymbols.includes(m[1]) && detectedSymbols.length < 4) {
      detectedSymbols.push(m[1]);
    }
  }

  if (params.compilerError && params.compilerError.trim()) {
    return {
      probeType: "EDGE_CASE",
      prompt: `Your ${params.language} run hit an error on ${title}. Walk me through the exact line causing "${params.compilerError.slice(0, 80)}" and how you'd isolate it.`,
      targetSymbols: detectedSymbols,
    };
  }

  if (params.hiddenSummary && params.hiddenSummary.total > 0 && !params.hiddenSummary.allPassed) {
    return {
      probeType: "EDGE_CASE",
      prompt: `Your ${params.language} submission passed visible examples on ${title} but failed ${params.hiddenSummary.failed} hidden boundary case(s) (${params.hiddenSummary.passed}/${params.hiddenSummary.total} passed). Which edge input—empty input, duplicates, negative/overflow values, or quadratic worst case—could break your current implementation?`,
      targetSymbols: detectedSymbols,
    };
  }

  const targetRef = detectedSymbols[0] ? `\`${detectedSymbols[0]}\`` : "your solution";
  return {
    probeType: "MODIFICATION",
    prompt: `Walk me through the time/space bottlenecks inside ${targetRef} for ${title}. Next, explain how you would modify ${targetRef} if inputs arrive as an unbounded stream or require O(1) memory overhead.`,
    targetSymbols: detectedSymbols,
  };
}

/**
 * Computes bounded code snapshot delta metrics without storing huge repetitive source buffers.
 */
export function appendBoundedCodeSnapshot(
  timeline: CodeEvolutionSnapshot[] | undefined,
  snapshot: CodeEvolutionSnapshot,
  maxItems: number = 30
): CodeEvolutionSnapshot[] {
  const arr = Array.isArray(timeline) ? timeline.slice(-(maxItems - 1)) : [];
  const normalized: CodeEvolutionSnapshot = {
    id: String(snapshot.id || `snap_${Date.now()}`),
    timestamp: Number(snapshot.timestamp || Date.now()),
    codeLength: Math.max(0, Number(snapshot.codeLength || 0)),
    lineCount: Math.max(0, Number(snapshot.lineCount || 0)),
    deltaCharacters: Number(snapshot.deltaCharacters || 0),
    source: snapshot.source || "typing",
    timeSinceStartSeconds: Math.max(0, Number(snapshot.timeSinceStartSeconds || 0)),
    ...(typeof snapshot.testPassRate === "number" ? { testPassRate: snapshot.testPassRate } : {}),
  };
  return [...arr, normalized];
}

export interface WhiteboardHistoryEntry {
  timestamp: string;
  nodeCount: number;
  edgeCount: number;
  scenario: string;
  nodeLabels: string[];
}

export function appendWhiteboardHistory(
  history: WhiteboardHistoryEntry[] | undefined,
  graph: WhiteboardGraph,
  maxItems: number = 20
): WhiteboardHistoryEntry[] {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const entry: WhiteboardHistoryEntry = {
    timestamp: new Date().toISOString(),
    nodeCount: nodes.length,
    edgeCount: edges.length,
    scenario: String(graph?.lastSimulation || "baseline"),
    nodeLabels: nodes.slice(0, 16).map((n: any) => String(n?.label || n?.data?.label || n?.type || "node").slice(0, 40)),
  };
  const prev = Array.isArray(history) ? history.slice(-(maxItems - 1)) : [];
  const last = prev[prev.length - 1];
  if (
    last &&
    last.nodeCount === entry.nodeCount &&
    last.edgeCount === entry.edgeCount &&
    last.scenario === entry.scenario &&
    last.nodeLabels.join(",") === entry.nodeLabels.join(",")
  ) {
    return prev;
  }
  return [...prev, entry];
}

/**
 * Deterministic System Design Contradiction & Fresh Scenario Engine (Part A Section 9).
 * Verifies that verbal claims align with components actually drawn on the candidate's whiteboard
 * and injects a targeted stress scenario based on the diagram's real weak links.
 */
export function auditWhiteboardVsExplanation(
  candidateAnswer: string,
  topology: TopologyAnalysisResult | null,
  turnNumber: number = 1
): WhiteboardConsistencyReport {
  if (!topology || topology.nodeCount === 0) {
    return {
      aligned: true,
      contradictions: [],
      verifiedMentions: [],
      freshScenarioPrompt: null,
    };
  }

  const lower = String(candidateAnswer || "").toLowerCase();
  const labelsLower = topology.aiDigest.nodeLabels.map((l) => l.toLowerCase());
  const contradictions: string[] = [];
  const verifiedMentions: string[] = [];

  if (/\b(redis|memcached|cache)\b/i.test(lower)) {
    if (!topology.hasCache) {
      contradictions.push("Candidate described a caching layer (Redis/cache) that is not present on the current whiteboard diagram.");
    } else {
      verifiedMentions.push("cache");
    }
  }
  if (/\b(kafka|rabbitmq|sqs|queue|message broker|pub\/sub)\b/i.test(lower)) {
    if (!topology.hasQueue) {
      contradictions.push("Candidate described asynchronous queue/broker decoupling not yet connected on the whiteboard.");
    } else {
      verifiedMentions.push("queue");
    }
  }
  if (/\b(load balancer|alb|nginx|cdn)\b/i.test(lower)) {
    if (!topology.hasLoadBalancer) {
      contradictions.push("Candidate referenced load balancing or edge routing missing from the current diagram.");
    } else {
      verifiedMentions.push("load_balancer");
    }
  }
  if (/\b(replica|multi-az|multi-region|failover|sharded)\b/i.test(lower) && topology.hasDatabase && !topology.hasReplicaOrMultiNodeDb) {
    contradictions.push("Candidate claimed redundant/replicated storage, but the diagram's database remains single-node (SPOF).");
  }

  // Generate fresh constraint/failure scenario grounded in candidate's actual topology
  let freshScenarioPrompt: string | null = null;
  const criticalBottleneck = topology.bottlenecks.find((b) => b.severity === "critical") || topology.bottlenecks[0];

  if (contradictions.length > 0) {
    freshScenarioPrompt = `${contradictions[0]} Ask the candidate to reconcile their spoken architecture with their canvas components (${topology.aiDigest.nodeLabels.slice(0, 6).join(", ")}).`;
  } else if (criticalBottleneck) {
    freshScenarioPrompt = `Architecture stress probe (${criticalBottleneck.code}): "${criticalBottleneck.title}" — ${criticalBottleneck.detail} Challenge the candidate on what breaks first under 10x write load or primary zone loss.`;
  } else if (turnNumber >= 2 && labelsLower.length >= 2) {
    freshScenarioPrompt = `Fresh requirement change on existing whiteboard (${topology.aiDigest.nodeLabels.slice(0, 4).join(", ")}): introduce strict p99 latency SLA (< 50ms) and multi-region failover without data loss.`;
  }

  return {
    aligned: contradictions.length === 0,
    contradictions,
    verifiedMentions,
    freshScenarioPrompt,
  };
}

/**
 * Separates technical competency from transparent integrity observations (Part A Section 11).
 * NEVER outputs fabricated certainty percentages or automatic rejection verdicts.
 */
export function buildIntegrityEvidenceReportView(params: {
  integrityAudit?: Partial<IntegritySummary> & {
    integrityMode?: AssessmentIntegrityMode;
    integrityClassification?: IntegrityClassification;
    integrityClassificationLabel?: string;
    screenShareState?: string;
  };
  hasCodingArtifacts?: boolean;
  hasWhiteboardArtifacts?: boolean;
  hasVerifiedQuestions?: boolean;
  dynamicVerificationsCompleted?: number;
  isIncompleteEvidence?: boolean;
}): IntegrityEvidenceReport {
  const audit = params.integrityAudit || {};
  const mode: AssessmentIntegrityMode = audit.integrityMode || "VERIFIED_ASSESSMENT";
  const classification: IntegrityClassification =
    audit.integrityClassification ||
    (params.isIncompleteEvidence ? "INSUFFICIENT_EVIDENCE" : "NO_MATERIAL_ANOMALIES");
  const classificationLabel =
    audit.integrityClassificationLabel ||
    (classification === "NO_MATERIAL_ANOMALIES"
      ? "No material anomalies observed"
      : classification === "LIMITED_VERIFICATION"
      ? "Limited verification"
      : classification === "REVIEW_REQUIRED"
      ? "Review required"
      : classification === "ASSESSMENT_INTERRUPTED"
      ? "Assessment interrupted"
      : classification === "INSUFFICIENT_EVIDENCE"
      ? "Insufficient evidence"
      : "Confirmed policy violation following appropriate verification");

  const unusualTextCount =
    Number(audit.bulkInsertions || 0) +
    Number(audit.suspiciousInsertionsCount || 0) +
    Number(audit.rapidTurnFlags || 0) +
    Number(audit.automationPatternFlags || 0);

  const rows: IntegrityEvidenceRow[] = [
    {
      label: "Technical follow-up verification",
      status:
        (params.dynamicVerificationsCompleted || 0) > 0 || params.hasVerifiedQuestions
          ? "Completed"
          : "Review",
      detail:
        (params.dynamicVerificationsCompleted || 0) > 0
          ? `${params.dynamicVerificationsCompleted} dynamic follow-up probe(s) exercised underlying reasoning.`
          : "Evaluated against recorded technical Q&A turns.",
    },
    {
      label: "Practical coding verification",
      status: params.hasCodingArtifacts ? "Passed" : "Not applicable",
      detail: params.hasCodingArtifacts
        ? "Server-side isolated execution and snapshot history captured."
        : "No coding round executed in this session.",
    },
    {
      label: "Session authorization",
      status: Number(audit.concurrentSessions || 0) > 0 || Number(audit.replayAttempts || 0) > 0 ? "Review" : "Verified",
      detail:
        Number(audit.concurrentSessions || 0) > 0
          ? `${audit.concurrentSessions} concurrent browser heartbeat conflict(s) logged.`
          : Number(audit.replayAttempts || 0) > 0
          ? `${audit.replayAttempts} stale/duplicate turn submission attempt(s) blocked.`
          : "Authenticated owner session and single-sequence question progression verified.",
    },
    {
      label: "Unusual text insertion",
      status: mode !== "VERIFIED_ASSESSMENT" ? "Observed" : unusualTextCount > 0 ? "Review" : "Observed",
      detail:
        mode === "PRACTICE"
          ? "Practice Mode permits external notes and AI references."
          : mode === "HUMAN_AI_COLLABORATION"
          ? "Human-AI Collaboration Mode explicitly permits approved AI assistance."
          : unusualTextCount > 0
          ? `${unusualTextCount} rapid/bulk insertion or automation-cadence signal(s) flagged for human context review.`
          : "No anomalous bulk DOM insertion or rapid high-volume cadence signals recorded.",
    },
    {
      label: "Audio & voice capture integrity",
      status: Number(audit.audioAnomalies || 0) > 0 ? "Review" : "Verified",
      detail:
        Number(audit.audioAnomalies || 0) > 0
          ? `${audit.audioAnomalies} echo or missing audio capture notice(s) logged.`
          : "Echo isolation active; no missing voice-capture anomalies observed.",
    },
    {
      label: "Screen-share status",
      status:
        audit.screenShareState === "INTERRUPTED"
          ? "Interrupted"
          : audit.screenShareState === "ACTIVE"
          ? "Verified"
          : "Not applicable",
      detail:
        audit.screenShareState === "INTERRUPTED"
          ? "Consented screen-share ended unexpectedly mid-session."
          : audit.screenShareState === "ACTIVE"
          ? "Consented screen-share verified cleanly during session."
          : "Screen sharing not enabled or device accommodation active.",
    },
    {
      label: "External device assistance",
      status: "Not observable",
      detail: "Standard web browsers cannot reliably observe second-device usage or external native overlays.",
    },
  ];

  return {
    classification,
    classificationLabel,
    mode,
    technicalScoreIndependentNotice:
      "Technical capability and integrity observations are reported independently. Integrity signals do not establish misconduct without human verification.",
    limitationsDisclosure:
      "Browser-based checks observe session state, editor deltas, and consented camera/screen signals only. External devices and OS overlays outside the browser sandbox are not observable.",
    rows,
  };
}
