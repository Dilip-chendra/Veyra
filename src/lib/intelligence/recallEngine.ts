/**
 * VEYRAI RECALL — Longitudinal Learning Pattern & Retention Intelligence
 * Zero-Node-dependency core engine usable in Cloudflare Edge Workers and Node runtimes.
 *
 * Critical Rules (Part B Section 12):
 * - Never assume knowledge is permanently retained (temporal decay applied on read/update).
 * - Never assign permanent intelligence labels (time-scoped mastery states only).
 * - Never use RECALL as an automatic hiring rejection mechanism.
 * - Personal learning histories are private by default unless explicitly shared by the candidate.
 */

export type RecallMasteryStatus =
  | "UNVERIFIED"
  | "STRUGGLING"
  | "CONTESTED"
  | "DEVELOPING"
  | "RETAINED";

export interface RecallEvidenceEntry {
  sourceType: "INTERVIEW" | "CODING_RUN" | "TARGETED_DRILL" | "RETEST";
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
  patternClassification: "ISOLATED_SLIP" | "REPEATED_MISUNDERSTANDING" | "RECOVERING" | "CURRENTLY_RETAINED" | "CONTESTED_EVIDENCE";
  isPrivate: boolean;
  shareWithOrgIds: string[];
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
    pattern: /\b(concurrency|race condition|deadlock|mutex|lock|async|backpressure|thread)\b/i,
    subConceptSelectors: [
      { subConcept: "deadlock_and_lock_ordering", misunderstandingType: "composite_edge_case", cue: /\b(deadlock|ordering|contention)\b/i },
      { subConcept: "race_condition_prevention", misunderstandingType: "execution_mechanism", cue: /\b(race|atomic|cas|optimistic|pessimistic)\b/i },
      { subConcept: "backpressure_and_throttling", misunderstandingType: "tradeoff_analysis", cue: /\b(backpressure|queue depth|bounded|pool)\b/i },
      { subConcept: "practical_concurrency_application", misunderstandingType: "practical_application", cue: /.*/ },
    ],
  },
  {
    conceptKey: "distributed_reliability",
    pattern: /\b(idempoten|retry|circuit breaker|failover|replica|shard|partition|consensus|kafka)\b/i,
    subConceptSelectors: [
      { subConcept: "idempotency_and_retries", misunderstandingType: "execution_mechanism", cue: /\b(idempoten|dedup|duplicate|retry|backoff)\b/i },
      { subConcept: "failover_and_spof", misunderstandingType: "tradeoff_analysis", cue: /\b(failover|spof|quorum|split-?brain|replica)\b/i },
      { subConcept: "partition_skew_sharding", misunderstandingType: "composite_edge_case", cue: /\b(shard|partition|hot key|skew)\b/i },
      { subConcept: "practical_resilience_application", misunderstandingType: "practical_application", cue: /.*/ },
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
 * Extracts granular sub-concept diagnoses from interview reports, gaps, and transcripts.
 */
export function extractConceptSignalsFromEvidence(params: {
  sourceId: string;
  observedAtIso?: string;
  gaps?: Array<{ area?: string; reason?: string; impact?: string }>;
  competenciesDetailed?: Array<{ name?: string; id?: string; rating?: number | null; knowledgeGaps?: string[]; reasoning?: string }>;
  transcriptTexts?: string[];
}): DiagnosedMisunderstanding[] {
  const results: DiagnosedMisunderstanding[] = [];
  const seen = new Set<string>();

  const inspectText = (text: string, outcome: "PASS" | "PARTIAL" | "FAIL") => {
    const clean = String(text || "").trim();
    if (!clean) return;
    for (const rule of SUBCONCEPT_RULES) {
      if (!rule.pattern.test(clean)) continue;
      const picked =
        rule.subConceptSelectors.find((s) => s.cue.test(clean)) ||
        rule.subConceptSelectors[rule.subConceptSelectors.length - 1];
      const key = `${rule.conceptKey}:${picked.subConcept}:${outcome}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        conceptKey: rule.conceptKey,
        subConcept: picked.subConcept,
        misunderstandingType: picked.misunderstandingType,
        outcome,
        evidenceNote: clean.slice(0, 220),
      });
    }
  };

  for (const gap of params.gaps || []) {
    inspectText(`${gap.area || ""} ${gap.reason || ""}`, "FAIL");
  }

  for (const comp of params.competenciesDetailed || []) {
    const rating = typeof comp.rating === "number" ? comp.rating : null;
    if (rating !== null && rating <= 2) {
      inspectText(`${comp.name || ""} ${(comp.knowledgeGaps || []).join(" ")} ${comp.reasoning || ""}`, "FAIL");
    } else if (rating !== null && rating === 3) {
      inspectText(`${comp.name || ""} ${comp.reasoning || ""}`, "PARTIAL");
    } else if (rating !== null && rating >= 4) {
      inspectText(`${comp.name || ""} ${comp.reasoning || ""}`, "PASS");
    }
  }

  for (const txt of params.transcriptTexts || []) {
    // Only record passing practical mentions from transcript when not already failed on that sub-concept
    for (const rule of SUBCONCEPT_RULES) {
      if (!rule.pattern.test(txt)) continue;
      const picked =
        rule.subConceptSelectors.find((s) => s.cue.test(txt)) ||
        rule.subConceptSelectors[rule.subConceptSelectors.length - 1];
      const failKey = `${rule.conceptKey}:${picked.subConcept}:FAIL`;
      const passKey = `${rule.conceptKey}:${picked.subConcept}:PASS`;
      if (!seen.has(failKey) && !seen.has(passKey) && txt.split(/\s+/).length >= 18) {
        seen.add(passKey);
        results.push({
          conceptKey: rule.conceptKey,
          subConcept: picked.subConcept,
          misunderstandingType: picked.misunderstandingType,
          outcome: "PARTIAL",
          evidenceNote: txt.slice(0, 180),
        });
      }
    }
  }

  return results;
}

/**
 * Computes longitudinal retention decay & updates mastery conclusion cleanly
 * when new observations confirm, improve upon, or contradict historical evidence.
 */
export function applyLongitudinalRecallUpdate(params: {
  existing?: Partial<RecallRecordState> | null;
  observation: DiagnosedMisunderstanding;
  sourceType: RecallEvidenceEntry["sourceType"];
  sourceId: string;
  nowMs?: number;
}): RecallRecordState {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const prev = params.existing || null;

  const prevTimeMs = prev?.lastEvidenceAt ? new Date(prev.lastEvidenceAt).getTime() : nowMs;
  const daysElapsed = Math.max(0, (nowMs - (Number.isFinite(prevTimeMs) ? prevTimeMs : nowMs)) / 86_400_000);
  // Half-life ~31 days (exponential decay factor e^-days/45); recent evidence dominates stale snapshots
  const decayFactor = Number(Math.exp(-daysElapsed / 45).toFixed(4));
  const priorRaw = typeof prev?.retentionScore === "number" ? prev.retentionScore : 0.5;
  const decayedPrior = Math.max(0.1, Math.min(0.95, 0.5 + (priorRaw - 0.5) * decayFactor));

  const obsScore =
    params.observation.outcome === "PASS" ? 0.92 : params.observation.outcome === "PARTIAL" ? 0.62 : 0.18;

  // Weight recent observation heavily (72%) against time-decayed history (28%)
  const newRetentionScore = Number(Math.max(0.05, Math.min(0.98, decayedPrior * 0.28 + obsScore * 0.72)).toFixed(3));

  const prevFailures = Number(prev?.failureCount || 0);
  const prevSuccesses = Number(prev?.successCount || 0);
  let contradictionCount = Number(prev?.contradictionCount || 0);

  const failureCount = prevFailures + (params.observation.outcome === "FAIL" ? 1 : 0);
  const successCount = prevSuccesses + (params.observation.outcome === "PASS" ? 1 : 0);

  const hadPriorPassOrRetained = prev?.masteryStatus === "RETAINED" || prevSuccesses > 0;
  const hadPriorFailure = prevFailures > 0;
  const contradicted =
    (hadPriorPassOrRetained && params.observation.outcome === "FAIL") ||
    (hadPriorFailure && prevFailures >= 2 && params.observation.outcome === "PASS");
  if (contradicted) {
    contradictionCount += 1;
  }

  let masteryStatus: RecallMasteryStatus = "UNVERIFIED";
  let patternClassification: RecallRecordState["patternClassification"] = "ISOLATED_SLIP";

  if (hadPriorPassOrRetained && params.observation.outcome === "FAIL") {
    masteryStatus = "CONTESTED";
    patternClassification = "CONTESTED_EVIDENCE";
  } else if (failureCount >= 2 && newRetentionScore < 0.65) {
    masteryStatus = "STRUGGLING";
    patternClassification = "REPEATED_MISUNDERSTANDING";
  } else if (params.observation.outcome === "FAIL") {
    masteryStatus = "STRUGGLING";
    patternClassification = "ISOLATED_SLIP";
  } else if (successCount >= 2 && newRetentionScore >= 0.78 && failureCount === 0) {
    masteryStatus = "RETAINED";
    patternClassification = "CURRENTLY_RETAINED";
  } else if (successCount >= 1 && newRetentionScore >= 0.72 && (params.sourceType === "RETEST" || params.sourceType === "TARGETED_DRILL")) {
    masteryStatus = hadPriorFailure ? "DEVELOPING" : "RETAINED";
    patternClassification = hadPriorFailure ? "RECOVERING" : "CURRENTLY_RETAINED";
  } else {
    masteryStatus = "DEVELOPING";
    patternClassification = hadPriorFailure ? "RECOVERING" : "ISOLATED_SLIP";
  }

  // Spaced-repetition next check window based on current retention
  const reviewDays =
    masteryStatus === "STRUGGLING"
      ? 2
      : masteryStatus === "CONTESTED"
      ? 3
      : masteryStatus === "DEVELOPING"
      ? 7
      : 21;
  const nextReviewDueAt = new Date(nowMs + reviewDays * 86_400_000).toISOString();

  const timelineEntry: RecallEvidenceEntry = {
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    observedAt: nowIso,
    outcome: params.observation.outcome,
    subConcept: params.observation.subConcept,
    note: params.observation.evidenceNote.slice(0, 220),
  };
  const prevTimeline = Array.isArray(prev?.evidenceTimeline) ? prev.evidenceTimeline.slice(-19) : [];

  return {
    conceptKey: params.observation.conceptKey,
    subConcept: params.observation.subConcept,
    misunderstandingType: params.observation.misunderstandingType,
    masteryStatus,
    retentionScore: newRetentionScore,
    failureCount,
    successCount,
    contradictionCount,
    decayFactor,
    lastEvidenceAt: nowIso,
    lastRetestedAt:
      params.sourceType === "RETEST" || params.sourceType === "TARGETED_DRILL"
        ? nowIso
        : prev?.lastRetestedAt || null,
    nextReviewDueAt,
    evidenceTimeline: [...prevTimeline, timelineEntry],
    patternClassification,
    isPrivate: prev?.isPrivate !== false,
    shareWithOrgIds: Array.isArray(prev?.shareWithOrgIds) ? prev.shareWithOrgIds : [],
  };
}

/**
 * Generates targeted remedial practical exercises & cross-context retests
 * mapped directly to the diagnosed sub-concept misunderstanding.
 */
export function generateTargetedRecallDrill(
  record: Pick<RecallRecordState, "conceptKey" | "subConcept" | "misunderstandingType" | "failureCount">,
  variantSeed: number = Date.now()
): TargetedRecallDrill {
  const altDomains = ["multi-tenant billing ledger", "hospital triage queue", "ride-dispatch geospatial stream", "inventory reservation ledger"];
  const domain = altDomains[Math.abs(variantSeed) % altDomains.length];

  const templates: Record<string, { title: string; task: string; criteria: string[] }> = {
    composite_indexes: {
      title: `Composite Index Ordering & Selectivity on ${domain}`,
      task: `Given table \`events(tenant_id, status, created_at, payload)\` with queries filtering equality on \`tenant_id\` and \`status\`, plus range/sort on \`created_at DESC\`, design the exact composite B-tree index column order and explain why flipping the leading column causes an index scan regression.`,
      criteria: ["Equality predicates placed before range/sort column", "Explains leftmost-prefix selectivity", "Mentions covering INCLUDE/write-overhead trade-off"],
    },
    query_execution: {
      title: `Execution Plan Regression Triage (${domain})`,
      task: `A previously fast indexed lookup switched to a Sequential Scan after data volume grew 20x. Diagnose using EXPLAIN ANALYZE metrics (actual vs estimated rows, buffer hits, parameter sniffing) without blindly adding duplicate indexes.`,
      criteria: ["Distinguishes planner row-estimate skew", "Analyzes heap fetches/selectivity cutoff", "Avoids redundant write-amplifying indexes"],
    },
    read_write_tradeoffs: {
      title: `Write Amplification vs Read Latency Balance (${domain})`,
      task: `An append-heavy ingestion pipeline slows down during batch writes after 7 secondary indexes were added. Identify which indexes to consolidate or convert to partial indexes and quantify the WAL/B-tree page split trade-off.`,
      criteria: ["Identifies page-split/WAL overhead per index", "Proposes partial or composite consolidation", "Preserves critical point-lookup SLAs"],
    },
    index_selection: {
      title: `Index Structure Selection (${domain})`,
      task: `Compare B-tree vs GIN vs Hash/BRIN indexes across range queries, JSONB attribute search, and time-series append logs on the same service.`,
      criteria: ["Matches access operator to index structure", "Explains storage/update characteristics"],
    },
    cache_invalidation: {
      title: `Stale Read Prevention Without Locking (${domain})`,
      task: `Two concurrent writers update a record while a cold reader repopulates Redis cache out of order. Construct a versioned/write-through or CDC invalidation flow that prevents permanent stale cache state.`,
      criteria: ["Addresses read-write reorder race condition", "Uses monotonic version or transactional outbox"],
    },
    thundering_herd_and_ttl: {
      title: `Thundering Herd & Hot-Key Collapse Defense (${domain})`,
      task: `A popular cache key expires under 8,000 RPS spike, saturating the primary Postgres connection pool. Implement TTL jitter + singleflight coalescing and fallback stale-while-revalidate behavior.`,
      criteria: ["Uses per-process/distributed request coalescing", "Adds randomized TTL jitter", "Defines fallback under dependency failure"],
    },
    idempotency_and_retries: {
      title: `Exactly-Once Effect Over At-Least-Once Delivery (${domain})`,
      task: `Workers occasionally process the same webhook or payment retry concurrently. Design atomic idempotency keys + unique constraint fencing so side effects apply at most once even across worker crashes.`,
      criteria: ["Atomic insert-or-conflict before external side effect", "Handles concurrent in-flight lock + crash expiry"],
    },
  };

  const tpl = templates[record.subConcept] || {
    title: `Practical Application Retest: ${record.conceptKey.replace(/_/g, " ")} (${record.subConcept.replace(/_/g, " ")})`,
    task: `Apply ${record.subConcept.replace(/_/g, " ")} to a fresh ${domain} scenario: identify the primary failure mode, explain one rejected alternative, and write/describe the minimal boundary fix.`,
    criteria: ["Explains underlying mechanism", "Evaluates concrete failure condition", "Adapts accurately to unfamiliar domain constraints"],
  };

  return {
    conceptKey: record.conceptKey,
    subConcept: record.subConcept,
    exerciseTitle: tpl.title,
    problemContext: domain,
    practicalTask: tpl.task,
    verificationCriteria: tpl.criteria,
    avoidsExactRepetition: true,
  };
}

/**
 * Evaluates a candidate's response to a RECALL targeted drill/retest deterministically
 * (with optional external AI override in callers when enabled) and updates longitudinal record.
 */
export function evaluateRecallDrillAttempt(params: {
  drill: TargetedRecallDrill;
  candidateResponse: string;
}): { passed: boolean; matchedCriteria: string[]; note: string } {
  const clean = String(params.candidateResponse || "").trim();
  const lower = clean.toLowerCase();
  if (clean.split(/\s+/).length < 12) {
    return {
      passed: false,
      matchedCriteria: [],
      note: "Response too brief (< 12 words) to verify practical mechanism understanding.",
    };
  }

  const matchedCriteria: string[] = [];
  for (const crit of params.drill.verificationCriteria) {
    const keywords = crit
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !["with", "that", "this", "from", "into", "over"].includes(w));
    const hits = keywords.filter((kw) => lower.includes(kw));
    if (hits.length >= Math.min(2, Math.max(1, keywords.length))) {
      matchedCriteria.push(crit);
    }
  }

  const hasConcreteTradeoff = /\b(because|trade-?off|instead|if|when|fail|latency|lock|race|stale|index|btree|composite|singleflight|idempoten|unique)\b/i.test(lower);
  const passed = matchedCriteria.length >= 1 && hasConcreteTradeoff && clean.split(/\s+/).length >= 18;

  return {
    passed,
    matchedCriteria,
    note: passed
      ? `Verified practical retest across ${matchedCriteria.length}/${params.drill.verificationCriteria.length} criteria.`
      : `Needs deeper concrete mechanism (${matchedCriteria.length}/${params.drill.verificationCriteria.length} criteria matched).`,
  };
}
