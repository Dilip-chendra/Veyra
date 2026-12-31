/**
 * VEYRAI RECALL — Longitudinal Learning Pattern & Misconception Intelligence
 * Zero-Node-dependency core engine usable in Cloudflare Edge Workers and Node runtimes.
 *
 * Critical Rules (Part B Section 12 & Phase 2 Spec):
 * - Distinguish: ONE_TIME_SLIP, REPEATED_MISUNDERSTANDING, INSUFFICIENT_EVIDENCE,
 *   PARTIALLY_UNDERSTOOD, RECENTLY_IMPROVED, and REQUIRES_REASSESSMENT.
 * - Do NOT claim unvalidated forgetting-decay equations predict an individual's memory;
 *   recency weights are strictly descriptive heuristics over observed evidence timestamps.
 * - Never assign permanent intelligence labels or auto-reject candidates in hiring.
 * - Personal learning histories are private by default unless explicitly authorized.
 */

export type RecallMasteryStatus =
  | "UNVERIFIED"
  | "STRUGGLING"
  | "CONTESTED"
  | "DEVELOPING"
  | "RETAINED";

export type RecallPatternClassification =
  | "INSUFFICIENT_EVIDENCE"
  | "ONE_TIME_SLIP"
  | "REPEATED_MISUNDERSTANDING"
  | "PARTIALLY_UNDERSTOOD"
  | "RECENTLY_IMPROVED"
  | "REQUIRES_REASSESSMENT";

export interface RecallEvidenceEntry {
  sourceType: "INTERVIEW" | "CODING_RUN" | "TARGETED_DRILL" | "RETEST" | "DIAGNOSTIC";
  sourceId: string;
  observedAt: string;
  outcome: "PASS" | "PARTIAL" | "FAIL";
  subConcept: string;
  note: string;
}

export interface DiagnosedMisunderstanding {
  conceptKey: string;
  subConcept: string;
  misunderstandingType:
    | "concept_definition"
    | "execution_mechanism"
    | "tradeoff_analysis"
    | "practical_application"
    | "composite_edge_case";
  outcome: "PASS" | "PARTIAL" | "FAIL";
  evidenceNote: string;
}

export interface RecallRecordState {
  conceptKey: string;
  subConcept: string;
  misunderstandingType: string;
  masteryStatus: RecallMasteryStatus;
  retentionScore: number;
  failureCount: number;
  successCount: number;
  contradictionCount: number;
  decayFactor: number;
  lastEvidenceAt: string;
  lastRetestedAt: string | null;
  nextReviewDueAt: string | null;
  evidenceTimeline: RecallEvidenceEntry[];
  patternClassification: RecallPatternClassification;
  isPrivate: boolean;
  shareWithOrgIds: string[];
  diagnosticCaveat?: string;
}

export interface TargetedRecallDrill {
  conceptKey: string;
  subConcept: string;
  exerciseTitle: string;
  problemContext: string;
  practicalTask: string;
  verificationCriteria: string[];
  avoidsExactRepetition: boolean;
}

const SUBCONCEPT_RULES: Array<{
  conceptKey: string;
  pattern: RegExp;
  subConceptSelectors: Array<{
    subConcept: string;
    misunderstandingType: DiagnosedMisunderstanding["misunderstandingType"];
    cue: RegExp;
  }>;
}> = [
  {
    conceptKey: "recursion_and_call_stack",
    pattern: /\b(recurs|base case|call stack|stack overflow|stack frame|backtrack|dfs|tree traversal)\b/i,
    subConceptSelectors: [
      { subConcept: "recursive_termination_base_case", misunderstandingType: "composite_edge_case", cue: /\b(base case|terminat|infinite loop|stopping condition)\b/i },
      { subConcept: "passing_values_and_state", misunderstandingType: "execution_mechanism", cue: /\b(return value|accumulator|pass|state|parameter|mutable)\b/i },
      { subConcept: "call_stack_execution_order", misunderstandingType: "execution_mechanism", cue: /\b(stack|frame|unwind|tail|depth|overflow)\b/i },
      { subConcept: "unfamiliar_recursive_decomposition", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "database_indexing",
    pattern: /\b(index|btree|composite|query plan|explain|seq scan|postgres|sql)\b/i,
    subConceptSelectors: [
      { subConcept: "composite_indexes", misunderstandingType: "composite_edge_case", cue: /\b(composite|multi-?column|leftmost|prefix)\b/i },
      { subConcept: "query_execution", misunderstandingType: "execution_mechanism", cue: /\b(explain|analyze|scan|planner|cardinality)\b/i },
      { subConcept: "read_write_tradeoffs", misunderstandingType: "tradeoff_analysis", cue: /\b(write amplification|insert overhead|lock|bloat|trade-?off)\b/i },
      { subConcept: "index_selection", misunderstandingType: "concept_definition", cue: /\b(b-?tree|hash|gin|covering|partial)\b/i },
      { subConcept: "practical_indexing_application", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "caching_and_invalidation",
    pattern: /\b(redis|cache|caching|invalidation|ttl|stampede|memcached|eviction)\b/i,
    subConceptSelectors: [
      { subConcept: "cache_invalidation", misunderstandingType: "execution_mechanism", cue: /\b(invalidat|stale|write-?through|cdc)\b/i },
      { subConcept: "thundering_herd_and_ttl", misunderstandingType: "composite_edge_case", cue: /\b(stampede|herd|jitter|singleflight|mutex)\b/i },
      { subConcept: "eviction_tradeoffs", misunderstandingType: "tradeoff_analysis", cue: /\b(lru|lfu|memory|evict|hit ratio)\b/i },
      { subConcept: "practical_cache_partitioning", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "concurrency_and_locking",
    pattern: /\b(concurrency|race condition|deadlock|mutex|lock|async|backpressure|thread|asyncio)\b/i,
    subConceptSelectors: [
      { subConcept: "deadlock_and_lock_ordering", misunderstandingType: "composite_edge_case", cue: /\b(deadlock|ordering|contention)\b/i },
      { subConcept: "race_condition_prevention", misunderstandingType: "execution_mechanism", cue: /\b(race|atomic|cas|optimistic|pessimistic)\b/i },
      { subConcept: "backpressure_and_throttling", misunderstandingType: "tradeoff_analysis", cue: /\b(backpressure|queue depth|bounded|pool)\b/i },
      { subConcept: "practical_concurrency_application", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "distributed_reliability",
    pattern: /\b(idempoten|retry|circuit breaker|failover|replica|shard|partition|consensus|kafka|outbox)\b/i,
    subConceptSelectors: [
      { subConcept: "idempotency_and_retries", misunderstandingType: "execution_mechanism", cue: /\b(idempoten|dedup|duplicate|retry|backoff)\b/i },
      { subConcept: "failover_and_spof", misunderstandingType: "tradeoff_analysis", cue: /\b(failover|spof|quorum|split-?brain|replica)\b/i },
      { subConcept: "partition_skew_sharding", misunderstandingType: "composite_edge_case", cue: /\b(shard|partition|hot key|skew)\b/i },
      { subConcept: "practical_resilience_application", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "ai_agents_and_orchestration",
    pattern: /\b(agent|llm|rag|embedding|hallucinat|tool call|prompt injection|eval|orchestrat|context window)\b/i,
    subConceptSelectors: [
      { subConcept: "agent_failure_recovery", misunderstandingType: "execution_mechanism", cue: /\b(retry|loop|fallback|timeout|stuck|step)\b/i },
      { subConcept: "retrieval_grounding_and_eval", misunderstandingType: "tradeoff_analysis", cue: /\b(rag|ground|eval|hallucinat|precision|recall)\b/i },
      { subConcept: "untrusted_context_isolation", misunderstandingType: "composite_edge_case", cue: /\b(injection|sanitize|untrusted|delimiter|sandbox)\b/i },
      { subConcept: "practical_agent_coordination", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "security_and_isolation",
    pattern: /\b(auth|oauth|jwt|rbac|idor|tenant|ssrf|xss|csrf|hmac|encryption)\b/i,
    subConceptSelectors: [
      { subConcept: "tenant_isolation_and_rbac", misunderstandingType: "execution_mechanism", cue: /\b(idor|tenant|rbac|orgid|ownership)\b/i },
      { subConcept: "token_revocation_lifecycle", misunderstandingType: "composite_edge_case", cue: /\b(revok|expir|session|jwt|rotation)\b/i },
      { subConcept: "ssrf_and_input_boundaries", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
];

/**
 * Extracts granular sub-concept diagnoses from interview reports, coding failures, gaps, and transcripts.
 */
export function extractConceptSignalsFromEvidence(params: {
  sourceId: string;
  observedAtIso?: string;
  gaps?: Array<{ area?: string; reason?: string; impact?: string }>;
  competenciesDetailed?: Array<{ name?: string; id?: string; rating?: number | null; knowledgeGaps?: string[]; reasoning?: string }>;
  transcriptTexts?: string[];
  codingFailures?: Array<{ title?: string; error?: string }>;
}): DiagnosedMisunderstanding[] {
  const diagnoses: DiagnosedMisunderstanding[] = [];
  const seenKey = new Set<string>();

  const inspectText = (raw: string, outcome: DiagnosedMisunderstanding["outcome"], sourceNote: string) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    for (const group of SUBCONCEPT_RULES) {
      if (!group.pattern.test(clean)) continue;
      const selector = group.subConceptSelectors.find((s) => s.cue.test(clean)) || group.subConceptSelectors[group.subConceptSelectors.length - 1];
      const key = `${group.conceptKey}::${selector.subConcept}`;
      if (seenKey.has(key)) continue;
      seenKey.add(key);
      diagnoses.push({
        conceptKey: group.conceptKey,
        subConcept: selector.subConcept,
        misunderstandingType: selector.misunderstandingType,
        outcome,
        evidenceNote: `${sourceNote}: ${clean.slice(0, 180)}`,
      });
    }
  };

  for (const cf of params.codingFailures || []) {
    inspectText(`${cf.title || ""} ${cf.error || ""}`, "FAIL", "Coding run signal");
  }

  for (const gap of params.gaps || []) {
    inspectText(`${gap.area || ""} ${gap.reason || ""} ${gap.impact || ""}`, "FAIL", "Assessment gap");
  }

  for (const comp of params.competenciesDetailed || []) {
    const rating = typeof comp.rating === "number" ? comp.rating : null;
    if (Array.isArray(comp.knowledgeGaps) && comp.knowledgeGaps.length > 0) {
      inspectText(`${comp.name || ""} ${comp.knowledgeGaps.join(" ")} ${comp.reasoning || ""}`, "FAIL", "Competency gap");
    } else if (rating !== null && rating >= 78) {
      inspectText(`${comp.name || ""} ${comp.reasoning || ""}`, "PASS", "Competency demonstrated");
    } else if (rating !== null && rating >= 55) {
      inspectText(`${comp.name || ""} ${comp.reasoning || ""}`, "PARTIAL", "Competency partial");
    }
  }

  for (const text of params.transcriptTexts || []) {
    const negativeCues = /\b(not sure|forgot|don't know|struggle|unclear|didn't handle|infinite|miss(?:ed)? base case)\b/i.test(text);
    const positiveCues =
      text.length >= 90 &&
      /\b(because|trade-?off|invalidat|idempotent|base case|unwind|stack frame|leftmost|composite|quorum|jitter|backpressure)\b/i.test(text);
    if (negativeCues) {
      inspectText(text, "FAIL", "Transcript self-reported uncertainty");
    } else if (positiveCues) {
      inspectText(text, "PASS", "Transcript articulated mechanism & trade-off");
    }
  }

  return diagnoses;
}

/**
 * Classifies learning pattern and updates mastery from historical + latest evidence without
 * claiming scientifically validated predictive forgetting curves over individual memory.
 */
export function applyLongitudinalRecallUpdate(params: {
  existing?: Partial<RecallRecordState> | null;
  observation: DiagnosedMisunderstanding;
  sourceType: RecallEvidenceEntry["sourceType"];
  sourceId: string;
  observedAtIso?: string;
}): RecallRecordState {
  const nowIso = params.observedAtIso || new Date().toISOString();
  const nowMs = Date.parse(nowIso) || Date.now();
  const prev = params.existing;

  const timeline: RecallEvidenceEntry[] = Array.isArray(prev?.evidenceTimeline)
    ? [...prev!.evidenceTimeline]
    : [];
  timeline.push({
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    observedAt: nowIso,
    outcome: params.observation.outcome,
    subConcept: params.observation.subConcept,
    note: params.observation.evidenceNote,
  });

  const boundedTimeline = timeline.slice(-25);

  const prevMs = prev?.lastEvidenceAt ? Date.parse(prev.lastEvidenceAt) : nowMs;
  const elapsedDays = Math.max(0, (nowMs - prevMs) / (1000 * 60 * 60 * 24));
  // Descriptive observational recency weight (bounded heuristic, NOT a cognitive forgetting prediction)
  const recencyWeight = Number(Math.max(0.35, Math.min(1, 1 - Math.min(60, elapsedDays) / 90)).toFixed(3));

  const prevScore = typeof prev?.retentionScore === "number" ? prev.retentionScore : 0.5;
  const observationVal = params.observation.outcome === "PASS" ? 1 : params.observation.outcome === "PARTIAL" ? 0.58 : 0.12;
  const isFirstObservation = boundedTimeline.length === 1;
  const updatedScore = Number(
    (isFirstObservation ? observationVal * 0.8 + 0.1 : prevScore * (0.28 * recencyWeight) + observationVal * (1 - 0.28 * recencyWeight)).toFixed(3)
  );

  let failureCount = Number(prev?.failureCount || 0);
  let successCount = Number(prev?.successCount || 0);
  let contradictionCount = Number(prev?.contradictionCount || 0);

  if (params.observation.outcome === "FAIL") failureCount += 1;
  if (params.observation.outcome === "PASS") successCount += 1;

  const hadPriorPass = prev?.masteryStatus === "RETAINED" || successCount >= 1;
  if (params.observation.outcome === "FAIL" && hadPriorPass) {
    contradictionCount += 1;
  }

  let masteryStatus: RecallMasteryStatus = "UNVERIFIED";
  let patternClassification: RecallPatternClassification = "INSUFFICIENT_EVIDENCE";

  if (boundedTimeline.length < 2 && params.observation.outcome !== "FAIL") {
    patternClassification = "INSUFFICIENT_EVIDENCE";
    masteryStatus = params.observation.outcome === "PASS" ? "DEVELOPING" : "UNVERIFIED";
  } else if (elapsedDays >= 30 && successCount >= 1 && params.observation.outcome !== "PASS") {
    patternClassification = "REQUIRES_REASSESSMENT";
    masteryStatus = "CONTESTED";
  } else if (params.observation.outcome === "FAIL" && hadPriorPass && contradictionCount > 0) {
    masteryStatus = "CONTESTED";
    patternClassification = "REQUIRES_REASSESSMENT";
  } else if (params.observation.outcome === "FAIL") {
    if (failureCount <= 1) {
      masteryStatus = "DEVELOPING";
      patternClassification = "ONE_TIME_SLIP";
    } else {
      masteryStatus = "STRUGGLING";
      patternClassification = "REPEATED_MISUNDERSTANDING";
    }
  } else if (params.observation.outcome === "PARTIAL" || (successCount > 0 && failureCount > 0 && updatedScore < 0.72)) {
    masteryStatus = "DEVELOPING";
    patternClassification = failureCount > 0 && updatedScore > prevScore ? "RECENTLY_IMPROVED" : "PARTIALLY_UNDERSTOOD";
  } else if (params.observation.outcome === "PASS" && failureCount > 0) {
    masteryStatus = successCount >= 2 && updatedScore >= 0.8 ? "RETAINED" : "DEVELOPING";
    patternClassification = "RECENTLY_IMPROVED";
  } else if (successCount >= 2 && updatedScore >= 0.78) {
    masteryStatus = "RETAINED";
    patternClassification = "RECENTLY_IMPROVED";
  } else {
    masteryStatus = "DEVELOPING";
    patternClassification = "PARTIALLY_UNDERSTOOD";
  }

  const nextDays = masteryStatus === "RETAINED" ? 21 : masteryStatus === "DEVELOPING" ? 7 : 2;
  const nextReviewDueAt = new Date(nowMs + nextDays * 24 * 60 * 60 * 1000).toISOString();

  return {
    conceptKey: params.observation.conceptKey,
    subConcept: params.observation.subConcept,
    misunderstandingType: params.observation.misunderstandingType,
    masteryStatus,
    retentionScore: Math.max(0, Math.min(1, updatedScore)),
    failureCount,
    successCount,
    contradictionCount,
    decayFactor: recencyWeight,
    lastEvidenceAt: nowIso,
    lastRetestedAt:
      params.sourceType === "TARGETED_DRILL" || params.sourceType === "RETEST"
        ? nowIso
        : prev?.lastRetestedAt || null,
    nextReviewDueAt,
    evidenceTimeline: boundedTimeline,
    patternClassification,
    isPrivate: prev?.isPrivate ?? true,
    shareWithOrgIds: Array.isArray(prev?.shareWithOrgIds) ? prev!.shareWithOrgIds : [],
    diagnosticCaveat: "Observational mastery trajectory; recency heuristics are descriptive, not scientifically validated cognitive predictions.",
  };
}

/**
 * Generates targeted remediation probes targeting exact sub-concept gaps (recursion, indexing, caching, agents, etc.).
 */
export function generateTargetedRecallDrill(params: {
  conceptKey: string;
  subConcept: string;
  misunderstandingType?: string;
  failureCount?: number;
}): TargetedRecallDrill {
  const catalog: Record<string, Record<string, Omit<TargetedRecallDrill, "conceptKey" | "subConcept" | "avoidsExactRepetition">>> = {
    recursion_and_call_stack: {
      recursive_termination_base_case: {
        exerciseTitle: "Recursive Base-Case Guard & Degenerate Input Proof",
        problemContext:
          "Given an unbalanced permission tree or cyclic graph traversal `resolveDepth(node)`, empty/null leaves and circular edges caused unbounded recursion.",
        practicalTask:
          "Write the exact stopping conditions and cycle guard required so every path terminates cleanly without mutating shared traversal state.",
        verificationCriteria: ["handles null/leaf", "halts cycles or max depth", "explicit base return value"],
      },
      passing_values_and_state: {
        exerciseTitle: "Passing Accumulators & Return Propagation Across Stack Frames",
        problemContext:
          "A recursive path collector returns an empty list on unwind because intermediate recursive calls discard child return values.",
        practicalTask:
          "Explain whether returning new frame values or isolating per-branch slices fixes state leakage across sibling branches.",
        verificationCriteria: ["explains unwind propagation", "avoids shared mutable list leak", "traces call tree cleanly"],
      },
      call_stack_execution_order: {
        exerciseTitle: "Pre-Order vs Post-Order Unwind & Iterative Stack Conversion",
        problemContext:
          "Deeply nested JSON AST (depth 15,000) crashes Python with RecursionError despite valid base cases.",
        practicalTask:
          "Trace what occupies each stack frame and convert the post-order recursion into an explicit heap stack cleanly.",
        verificationCriteria: ["identifies stack frame memory", "explains depth limit", "preserves post-order via explicit stack"],
      },
    },
    database_indexing: {
      composite_indexes: {
        exerciseTitle: "Composite Index Ordering & Selectivity on Multi-Tenant Stream",
        problemContext:
          "A telemetry table has `(tenant_id, status, created_at)` queried with `WHERE tenant_id = ? AND status = 'FAILED' ORDER BY created_at DESC LIMIT 50`.",
        practicalTask:
          "Specify the composite B-tree column order, explain why range predicates belong after equality predicates, and state the insert overhead trade-off.",
        verificationCriteria: ["mentions leftmost prefix", "orders equality before range", "notes write overhead tradeoff"],
      },
      query_execution: {
        exerciseTitle: "Diagnosing Sequential Scans Despite Existing Index",
        problemContext:
          "PostgreSQL chooses `Seq Scan` instead of an index on `created_at` during a backfill batch.",
        practicalTask:
          "Use `EXPLAIN ANALYZE`, row selectivity estimates, and random vs sequential page cost to explain planner behavior.",
        verificationCriteria: ["references EXPLAIN ANALYZE", "explains selectivity/planner cost", "avoids blanket index guesses"],
      },
      read_write_tradeoffs: {
        exerciseTitle: "Write Amplification Balancing Under High-Ingestion Telemetry",
        problemContext:
          "A log ingestion table has 9 redundant indexes causing slow INSERTs and heavy WAL lock contention.",
        practicalTask:
          "Decide which indexes to consolidate, compare partial indexes vs covering `INCLUDE` indexes, and quantify write amplification reduction.",
        verificationCriteria: ["explains write/index maintenance cost", "uses partial or covering index", "balances read vs insert throughput"],
      },
    },
    caching_and_invalidation: {
      cache_invalidation: {
        exerciseTitle: "Preventing Stale Reads Across Multi-Worker Write Paths",
        problemContext:
          "Worker A updates pricing in Postgres while Worker B simultaneously populates a stale Redis read-through key.",
        practicalTask:
          "Compare write-through/invalidation versions, cache key fencing or CDC invalidation, and recovery if invalidation fails.",
        verificationCriteria: ["addresses race window", "explains versioned keys or invalidation", "handles TTL fallback"],
      },
      thundering_herd_and_ttl: {
        exerciseTitle: "Mitigating Cache Stampede on Hot Key Expiry",
        problemContext:
          "At exact minute 00:00, a popular leaderboard key expires and 8,000 concurrent requests hit the primary database simultaneously.",
        practicalTask:
          "Design singleflight request coalescing with randomized TTL jitter and stale-while-revalidate degradation.",
        verificationCriteria: ["uses singleflight/lock", "adds TTL jitter", "protects downstream DB pool"],
      },
    },
    ai_agents_and_orchestration: {
      agent_failure_recovery: {
        exerciseTitle: "Idempotent Agent Checkpoint Recovery After Tool Failure",
        problemContext:
          "A multi-step AI workflow completed steps 1 and 2 (CRM write) before timing out on step 3.",
        practicalTask:
          "Design state checkpointing and tool idempotency keys so resuming never duplicates external side effects.",
        verificationCriteria: ["separates state transitions", "uses idempotency key", "avoids re-running side effects blindly"],
      },
    },
  };

  const group = catalog[params.conceptKey];
  const exact = group?.[params.subConcept] || (group ? Object.values(group)[0] : null);

  if (exact) {
    return {
      conceptKey: params.conceptKey,
      subConcept: params.subConcept,
      ...exact,
      avoidsExactRepetition: (params.failureCount || 0) >= 1,
    };
  }

  return {
    conceptKey: params.conceptKey,
    subConcept: params.subConcept,
    exerciseTitle: `Targeted Remediation: ${params.conceptKey.replace(/_/g, " ")} (${params.subConcept.replace(/_/g, " ")})`,
    problemContext:
      "Apply your understanding to an unfamiliar production scenario involving concurrency, invariant checks, and bounded retries.",
    practicalTask:
      "Explain root mechanism, failure edge case, and one practical trade-off in a concrete service architecture.",
    verificationCriteria: ["states mechanism", "identifies edge failure", "articulates tradeoff"],
    avoidsExactRepetition: true,
  };
}

/**
 * Evaluates a candidate's targeted remediation drill response accurately.
 */
export function evaluateRecallDrillAttempt(params: {
  conceptKey: string;
  subConcept: string;
  candidateResponse: string;
  previousRecord?: Partial<RecallRecordState> | null;
  sourceId?: string;
}): {
  passed: boolean;
  outcome: "PASS" | "PARTIAL" | "FAIL";
  note: string;
  updatedRecord: RecallRecordState;
} {
  const clean = String(params.candidateResponse || "").trim();
  const conceptTokens: Record<string, RegExp> = {
    recursion_and_call_stack: /\b(base case|terminat|stack|unwind|return|depth|cycle|accumulator|iterative)\b/i,
    database_indexing: /\b(leftmost|prefix|selectivity|cardinality|equality|range|write|insert|explain|partial|covering|trade-?off)\b/i,
    caching_and_invalidation: /\b(jitter|singleflight|mutex|stale|ttl|version|write-?through|cdc|invalidat|evict)\b/i,
    concurrency_and_locking: /\b(lock order|deadlock|atomic|cas|optimistic|backpressure|bounded|queue)\b/i,
    distributed_reliability: /\b(idempoten|dedup|backoff|quorum|replica|failover|shard|hot key|outbox)\b/i,
    ai_agents_and_orchestration: /\b(checkpoint|idempoten|retry|sanitiz|untrusted|eval|fallback|timeout)\b/i,
    security_and_isolation: /\b(tenant|orgid|ownership|rbac|idor|revok|hmac|ssrf|allowlist)\b/i,
  };

  const re = conceptTokens[params.conceptKey] || /\b(trade-?off|edge|fail|retry|index|lock|state)\b/i;
  const globalMatches = clean.match(new RegExp(re.source, "gi")) || [];
  const uniqueHits = new Set(globalMatches.map((m) => m.toLowerCase())).size;

  const hasConcreteReasoning = clean.length >= 65 && /\b(because|so that|while|trade-?off|otherwise|prevents|instead)\b/i.test(clean);

  let outcome: "PASS" | "PARTIAL" | "FAIL" = "FAIL";
  let note = "Response lacked concrete mechanism & edge-case trade-off reasoning for this sub-concept.";
  if (uniqueHits >= 3 && hasConcreteReasoning) {
    outcome = "PASS";
    note = "Demonstrated targeted sub-concept remediation with concrete mechanism and edge-case reasoning.";
  } else if (uniqueHits >= 2 && clean.length >= 40) {
    outcome = "PARTIAL";
    note = "Partial progress observed; needs sharper failure-mode or trade-off articulation before marking retained.";
  }

  const updatedRecord = applyLongitudinalRecallUpdate({
    existing: params.previousRecord,
    observation: {
      conceptKey: params.conceptKey,
      subConcept: params.subConcept,
      misunderstandingType: (params.previousRecord?.misunderstandingType || "practical_application") as DiagnosedMisunderstanding["misunderstandingType"],
      outcome,
      evidenceNote: note,
    },
    sourceType: params.previousRecord ? "RETEST" : "TARGETED_DRILL",
    sourceId: params.sourceId || `drill_${Date.now()}`,
  });

  return {
    passed: outcome === "PASS",
    outcome,
    note,
    updatedRecord,
  };
}

/**
 * Formats candidate's authorized RECALL profile into a live adaptive interview directive so interviewers
 * probe recurring misconceptions or initialize a diagnostic probe for first-time candidates.
 */
export function buildLiveRecallInterviewContext(params: {
  records: Array<Pick<RecallRecordState, "conceptKey" | "subConcept" | "masteryStatus" | "patternClassification" | "failureCount" | "isPrivate">>;
  role: string;
  isVerifiedHiringSession: boolean;
  viewerOrgId?: string | null;
}): {
  mode: "AUTHORIZED_RECALL" | "DIAGNOSTIC_INIT" | "PRIVACY_ISOLATED";
  directive: string;
  targetedDrill?: TargetedRecallDrill;
} {
  const authorizedRecords = params.records.filter((r) => {
    if (!params.isVerifiedHiringSession) return true;
    return !r.isPrivate;
  });

  if (params.records.length > 0 && authorizedRecords.length === 0) {
    return {
      mode: "PRIVACY_ISOLATED",
      directive: `Candidate's personal RECALL history is private and omitted in this hiring screen; evaluate independently using role competencies for ${params.role}.`,
    };
  }

  const weakOrContested = authorizedRecords.filter(
    (r) =>
      r.masteryStatus === "STRUGGLING" ||
      r.masteryStatus === "CONTESTED" ||
      r.patternClassification === "REPEATED_MISUNDERSTANDING" ||
      r.patternClassification === "REQUIRES_REASSESSMENT"
  );

  if (weakOrContested.length === 0 && authorizedRecords.length === 0) {
    return {
      mode: "DIAGNOSTIC_INIT",
      directive: `RECALL DIAGNOSTIC INIT: Candidate has no prior RECALL history for ${params.role}. Do not invent historical weaknesses; ask diagnostic execution/edge-case questions to establish authentic sub-concept baseline.`,
    };
  }

  const target = weakOrContested[0] || authorizedRecords[0];
  const drill = generateTargetedRecallDrill({
    conceptKey: target.conceptKey,
    subConcept: target.subConcept,
    failureCount: target.failureCount,
  });

  return {
    mode: "AUTHORIZED_RECALL",
    targetedDrill: drill,
    directive: `LIVE RECALL REMEDIATION FOCUS (${target.patternClassification}): Candidate showed prior difficulty in ${target.conceptKey.replace(/_/g, " ")} -> ${target.subConcept.replace(/_/g, " ")} (${target.failureCount} prior failure signal(s)). Seamlessly weave this remediation exercise into the interview without repeating past questions: "${drill.problemContext} ${drill.practicalTask}"`,
  };
}
