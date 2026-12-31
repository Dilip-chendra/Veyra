/**
 * VEYRAI SHIFT — Knowledge Transfer & Adaptability Intelligence (Part C Section 13)
 * Pure zero-Node-dependency module shared across Edge, Node, and UI workflows.
 *
 * Seven-Stage Pipeline:
 * 1. Project Understanding Engine (`understandCandidateProjects`)
 * 2. Concept Extraction Engine (`extractUnderlyingConcepts`)
 * 3. Scenario Transformation Engine (`transformScenarioDomain`)
 * 4. Constraint Generation Engine (`generateScenarioConstraints`)
 * 5. Adaptive Follow-Up Engine (`generateAdaptiveShiftProbes`)
 * 6. Practical Verification Engine (`verifyPracticalShiftExecution`)
 * 7. Knowledge Transfer Evidence Engine (`buildKnowledgeTransferEvidence`)
 *
 * Rule: Preserves the evaluated competency while shifting surface domain and constraints;
 * never introduces arbitrary difficulty inflation that undermines fair assessment.
 */

export type ShiftTransferVerdict =
  | "NOT_ASSESSED"
  | "SURFACE_RECALL"
  | "PARTIAL_TRANSFER"
  | "ADAPTIVE_TRANSFER";

export interface ShiftInputBundle {
  resumeText?: string | null;
  projectName?: string | null;
  projectDescription?: string | null;
  projectStack?: string[] | null;
  githubArchitectureSummary?: string | null;
  candidateExplanations?: string[] | null;
  codeExcerpt?: string | null;
  whiteboardNodeLabels?: string[] | null;
  jobDescriptionText?: string | null;
  orgCompetencies?: string[] | null;
}

export interface UnderstoodProject {
  title: string;
  sourceDomain: string;
  summary: string;
  stack: string[];
}

export interface ExtractedCompetencyConcept {
  competencyId: string;
  competencyLabel: string;
  sourceEvidenceCue: string;
  fairDifficultyTier: "MEDIUM" | "HARD";
}

export interface ShiftedScenarioSpec {
  sourceProjectTitle: string;
  sourceDomain: string;
  transformedDomain: string;
  transformedTitle: string;
  scenarioPrompt: string;
  preservedCompetencyId: string;
  preservedCompetencyLabel: string;
  difficultyFairnessNote: string;
  constraints: string[];
  adaptiveProbes: string[];
}

export interface ShiftTransferEvidence {
  verdict: ShiftTransferVerdict;
  transferScore: number;
  preservedCompetency: string;
  matchedAdaptations: string[];
  explainedTradeoffShift: boolean;
  summary: string;
}

const DOMAIN_DETECTORS: Array<[string, RegExp]> = [
  ["ecommerce_platform", /\b(e-?commerce|cart|checkout|order|marketplace|shopify|stripe|product catalog)\b/i],
  ["social_feed_or_chat", /\b(social|feed|chat|messaging|realtime|timeline|follower|websocket|notification)\b/i],
  ["fintech_or_payments", /\b(payment|wallet|ledger|invoice|razorpay|billing|transaction|settlement)\b/i],
  ["booking_or_scheduling", /\b(booking|appointment|calendar|slot|reservation|hotel|clinic)\b/i],
  ["saas_dashboard", /\b(crm|analytics|dashboard|tenant|rbac|admin panel|portal)\b/i],
];

const UNFAMILIAR_TARGET_DOMAINS: Array<{
  id: string;
  label: string;
  avoidIfSourceIs: string;
  scenariosByCompetency: Record<string, { title: string; prompt: string; constraints: string[] }>;
}> = [
  {
    id: "hospital_appointment_platform",
    label: "Hospital Clinical Appointment & Triage Platform",
    avoidIfSourceIs: "booking_or_scheduling",
    scenariosByCompetency: {
      concurrency_and_state_locks: {
        title: "Clinical Slot & Procedure Room Double-Booking Prevention",
        prompt:
          "Transform your state-update flow into a hospital surgical/specialist slot platform where triage nurses and patient portals reserve limited operating-room and specialist windows concurrently.",
        constraints: [
          "Same patient-facing reservation concurrency invariant, now enforcing strict mutual exclusion for clinical equipment dependencies.",
          "Partial dependency reservation must roll back atomically if specialist or room lock expires mid-confirmation.",
          "Maintain audit trail of every slot state transition without exposing full patient charts to scheduling caches.",
        ],
      },
      caching_and_freshness: {
        title: "Live Clinic Wait-Time & Slot Availability Board",
        prompt:
          "Adapt your read-scaling and cache invalidation design to power emergency triage and OPD waiting boards where stale room availability causes direct clinical delay.",
        constraints: [
          "Read-heavy display across 40+ clinic kiosks must handle burst refresh when morning schedules open.",
          "Stale cache hits on canceled specialist slots cannot persist past a 2-second bounded staleness SLA.",
        ],
      },
    },
  },
  {
    id: "ticket_reservation_platform",
    label: "High-Contention Event Seat Reservation Platform",
    avoidIfSourceIs: "ecommerce_platform",
    scenariosByCompetency: {
      concurrency_and_state_locks: {
        title: "Flash-Sale Seat Hold, Expiry & Payment Settlement Reconciliation",
        prompt:
          "Re-apply your inventory/order concurrency mechanism to a concert ticketing platform where 50,000 fans compete for specific numbered seats with 5-minute temporary holds.",
        constraints: [
          "Prevent silent oversell when payment confirmation webhook arrives milliseconds after hold TTL expiry.",
          "Released holds must return to purchasable pool without scanning the full event table repeatedly.",
        ],
      },
      async_backpressure_idempotency: {
        title: "Buffered Checkout & Idempotent Ticket Issuance",
        prompt:
          "Adapt your async queue/retry pipeline to issue verifiable QR tickets under payment gateway timeouts and duplicate mobile client retries.",
        constraints: [
          "Duplicate webhook deliveries or impatient page reloads must return the exact same ticket token rather than billing twice.",
          "Downstream PDF/QR generator slowdown must apply backpressure without dropping confirmed seats.",
        ],
      },
    },
  },
  {
    id: "warehouse_inventory_offline",
    label: "Distributed Warehouse & Offline-Capable Inventory Network",
    avoidIfSourceIs: "saas_dashboard",
    scenariosByCompetency: {
      offline_sync_and_reconciliation: {
        title: "Intermittent-Connectivity Warehouse Scanner Synchronization",
        prompt:
          "Move your application onto handheld scanners inside steel-framed fulfillment warehouses where Wi-Fi drops for 10–30 minutes at a time while pickers continue claiming pallet stock.",
        constraints: [
          "Operations queued locally offline replay in bursts upon reconnect, potentially creating conflicting stock claims.",
          "Distinguish commutative adjustments (restock delta) from non-commutative boundary claims (last-unit pick).",
          "Keep sync payload compact over congested 3G backup uplinks.",
        ],
      },
      concurrency_and_state_locks: {
        title: "Multi-Zone Stock Reservation Under Intermittent Link Latency",
        prompt:
          "Preserve your stock consistency model when fulfillment hubs split across edge zones connected by lossy synchronization links.",
        constraints: [
          "Specify which SKUs require strict centralized lease vs partitionable zone quotas.",
          "Handle delayed cancellation deltas safely without negative inventory drift.",
        ],
      },
    },
  },
];

/** 1. Project Understanding Engine */
export function understandCandidateProjects(input: ShiftInputBundle): UnderstoodProject {
  const combinedText = [
    input.projectName || "",
    input.projectDescription || "",
    input.githubArchitectureSummary || "",
    input.resumeText || "",
    ...(input.candidateExplanations || []),
  ]
    .filter(Boolean)
    .join("\n");

  let detectedDomain = "general_web_application";
  for (const [dom, rx] of DOMAIN_DETECTORS) {
    if (rx.test(combinedText)) {
      detectedDomain = dom;
      break;
    }
  }

  return {
    title: input.projectName?.trim() || "Candidate Architecture / Project",
    sourceDomain: detectedDomain,
    summary: (input.projectDescription || input.githubArchitectureSummary || input.resumeText || "Existing application architecture").slice(0, 400),
    stack: Array.isArray(input.projectStack) ? input.projectStack.slice(0, 8) : [],
  };
}

/** 2. Concept Extraction Engine */
export function extractUnderlyingConcepts(
  input: ShiftInputBundle,
  understood: UnderstoodProject
): ExtractedCompetencyConcept[] {
  const corpus = [
    understood.summary,
    ...(input.candidateExplanations || []),
    input.codeExcerpt || "",
    ...(input.whiteboardNodeLabels || []),
    input.jobDescriptionText || "",
    ...(input.orgCompetencies || []),
  ]
    .join(" ")
    .toLowerCase();

  const concepts: ExtractedCompetencyConcept[] = [];

  if (/\b(lock|mutex|atomic|transaction|inventory|stock|race|concurrent|order|checkout)\b/i.test(corpus)) {
    concepts.push({
      competencyId: "concurrency_and_state_locks",
      competencyLabel: "Concurrent State & Atomic Reservation",
      sourceEvidenceCue: "atomic state mutation / contention control",
      fairDifficultyTier: "MEDIUM",
    });
  }
  if (/\b(redis|cache|ttl|cdn|invalidat|read replica|latency)\b/i.test(corpus)) {
    concepts.push({
      competencyId: "caching_and_freshness",
      competencyLabel: "Bounded-Staleness Caching & Invalidation",
      sourceEvidenceCue: "read-scaling cache vs freshness guarantee",
      fairDifficultyTier: "MEDIUM",
    });
  }
  if (/\b(webhook|retry|queue|kafka|sqs|idempoten|worker|async|event)\b/i.test(corpus)) {
    concepts.push({
      competencyId: "async_backpressure_idempotency",
      competencyLabel: "Idempotent Async Workflows & Backpressure",
      sourceEvidenceCue: "at-least-once event & retry safety",
      fairDifficultyTier: "MEDIUM",
    });
  }
  concepts.push({
    competencyId: "offline_sync_and_reconciliation",
    competencyLabel: "Partition Tolerance & Offline State Reconciliation",
    sourceEvidenceCue: "state reconciliation under unreliable connectivity",
    fairDifficultyTier: "MEDIUM",
  });

  return concepts;
}

/** 3 & 4 & 5. Scenario Transformation, Constraint Generation & Adaptive Follow-Up Engine */
export function generateShiftedScenario(
  input: ShiftInputBundle,
  options: { targetCompetencyId?: string; preferredTargetDomain?: string } = {}
): {
  understoodProject: UnderstoodProject;
  extractedConcepts: ExtractedCompetencyConcept[];
  scenario: ShiftedScenarioSpec;
} {
  const understoodProject = understandCandidateProjects(input);
  const extractedConcepts = extractUnderlyingConcepts(input, understoodProject);
  const chosenConcept =
    extractedConcepts.find((c) => c.competencyId === options.targetCompetencyId) ||
    extractedConcepts[0];

  const candidateDomains = UNFAMILIAR_TARGET_DOMAINS.filter(
    (d) =>
      d.avoidIfSourceIs !== understoodProject.sourceDomain &&
      (!options.preferredTargetDomain || d.id === options.preferredTargetDomain)
  );
  const pool = candidateDomains.length > 0 ? candidateDomains : UNFAMILIAR_TARGET_DOMAINS;

  const pickedDomain =
    pool.find((d) => Boolean(d.scenariosByCompetency[chosenConcept.competencyId])) ||
    UNFAMILIAR_TARGET_DOMAINS.find((d) => Boolean(d.scenariosByCompetency[chosenConcept.competencyId])) ||
    pool[0];

  const specificScenario =
    pickedDomain.scenariosByCompetency[chosenConcept.competencyId] ||
    Object.values(pickedDomain.scenariosByCompetency)[0];

  const adaptiveProbes = [
    `In your original ${understoodProject.title}, how did you handle ${chosenConcept.sourceEvidenceCue}? Explain which assumptions hold in ${pickedDomain.label} and which ones break under the new constraints.`,
    `If requirement #1 ("${specificScenario.constraints[0]}") is violated due to a partial failure or delayed reconnect, what exact state transition or compensating action protects data integrity?`,
    `What complexity or cost from your original architecture becomes unnecessary or harmful here?`,
  ];

  return {
    understoodProject,
    extractedConcepts,
    scenario: {
      sourceProjectTitle: understoodProject.title,
      sourceDomain: understoodProject.sourceDomain,
      transformedDomain: pickedDomain.id,
      transformedTitle: specificScenario.title,
      scenarioPrompt: specificScenario.prompt,
      preservedCompetencyId: chosenConcept.competencyId,
      preservedCompetencyLabel: chosenConcept.competencyLabel,
      difficultyFairnessNote:
        "Preserves the underlying core competency at balanced rigor while replacing familiar domain framing to distinguish deep conceptual transfer from memorized answers.",
      constraints: specificScenario.constraints,
      adaptiveProbes,
    },
  };
}

/** 6 & 7. Practical Verification & Knowledge Transfer Evidence Engine */
export function evaluateShiftResponse(params: {
  scenario: ShiftedScenarioSpec;
  candidateResponse: string;
}): ShiftTransferEvidence {
  const clean = String(params.candidateResponse || "").trim();
  const lower = clean.toLowerCase();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  if (wordCount < 15) {
    return {
      verdict: "NOT_ASSESSED",
      transferScore: 0,
      preservedCompetency: params.scenario.preservedCompetencyLabel,
      matchedAdaptations: [],
      explainedTradeoffShift: false,
      summary: "Response is too brief to verify cross-domain knowledge transfer.",
    };
  }

  const matchedAdaptations: string[] = [];
  for (const constraint of params.scenario.constraints) {
    const kws = constraint
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !["must", "when", "with", "that", "from", "without"].includes(w));
    const matches = kws.filter((kw) => lower.includes(kw));
    if (matches.length >= 2) {
      matchedAdaptations.push(constraint.slice(0, 90));
    }
  }

  const explainedTradeoffShift =
    /\b(unlike|instead of|change|adapt|because|whereas|break|failover|compensat|rollback|conflict|lease|ttl|idempoten|reconcil)\b/i.test(
      lower
    );
  const adaptedTerminology =
    params.scenario.transformedDomain.includes("hospital")
      ? /\b(slot|patient|triage|clinic|room|kiosk|equipment)\b/i.test(lower)
      : params.scenario.transformedDomain.includes("ticket")
      ? /\b(seat|fan|hold|event|qr|venue|ttl)\b/i.test(lower)
      : /\b(scanner|warehouse|pallet|offline|reconnect|sync|sku)\b/i.test(lower);

  let score = 25;
  if (matchedAdaptations.length >= 1) score += 25;
  if (matchedAdaptations.length >= 2) score += 15;
  if (explainedTradeoffShift) score += 20;
  if (adaptedTerminology) score += 15;
  score = Math.min(100, score);

  const verdict: ShiftTransferVerdict =
    matchedAdaptations.length >= 1 && explainedTradeoffShift && adaptedTerminology
      ? "ADAPTIVE_TRANSFER"
      : explainedTradeoffShift || matchedAdaptations.length >= 1
      ? "PARTIAL_TRANSFER"
      : "SURFACE_RECALL";

  return {
    verdict,
    transferScore: score,
    preservedCompetency: params.scenario.preservedCompetencyLabel,
    matchedAdaptations,
    explainedTradeoffShift,
    summary:
      verdict === "ADAPTIVE_TRANSFER"
        ? `Candidate adapted core ${params.scenario.preservedCompetencyLabel} reasoning to ${params.scenario.transformedTitle} across ${matchedAdaptations.length} scenario constraint(s).`
        : verdict === "PARTIAL_TRANSFER"
        ? `Candidate transferred partial principles of ${params.scenario.preservedCompetencyLabel}, but specific domain constraint handling needs deeper reconciliation.`
        : `Candidate repeated familiar concepts without clearly adapting to the shifted constraints of ${params.scenario.transformedTitle}.`,
  };
}
