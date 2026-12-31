/**
 * VEYRAI KNOWLEDGE INFRASTRUCTURE V2 (Phase 4 — Audited Specialized Datasets & Provenance)
 *
 * Commercial-safe authoritative reference sources & specialized fallback datasets across:
 *   1. Veyrai Core (high-value engineering, AI, frontend & product competencies)
 *   2. Veyrai RECALL (concept taxonomy, misconceptions, rubrics & remediation drills)
 *   3. Veyrai SHIFT (competency-preserving cross-domain transformations & constraints)
 *   4. Veyrai FORK (executable AI-assisted tasks & independent validation assertions)
 *   5. Veyrai Integrity (licensed CV & browser automation validation scenarios)
 *
 * Strictly uses permissive / CC-BY / Public Domain official reference specifications and
 * original Veyrai-authored problems. Explicitly excludes NC/SA-incompatible paid banks,
 * proprietary employer tests, and OpenStax NC materials.
 */

export type KnowledgeEngineId = "CORE" | "RECALL" | "SHIFT" | "FORK" | "INTEGRITY";

export interface SourceLicenseRecord {
  sourceId: string;
  domain: string;
  title: string;
  publisher: string;
  referenceUrl: string;
  licenseName: string;
  commercialUsePermitted: boolean;
  attributionRequired: boolean;
  usageScope: string;
}

export interface KnowledgeV2Item {
  id: string;
  engine: KnowledgeEngineId;
  role: string;
  competency: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  title: string;
  definition: string;
  referenceExplanation: string;
  evaluationRubric: string[];
  commonMisconceptions: string[];
  practicalValidationCriteria: string[];
  sourceAttribution: string;
  license: string;
  contentVersion: "2.0.0";
  reviewStatus: "APPROVED";
}

export const SOURCE_LICENSE_INVENTORY: readonly SourceLicenseRecord[] = [
  {
    sourceId: "src_python_docs",
    domain: "Python",
    title: "Python Official Language & Standard Library Documentation",
    publisher: "Python Software Foundation",
    referenceUrl: "https://docs.python.org/3/",
    licenseName: "PSF License Version 2 / Zero-Clause BSD (code examples)",
    commercialUsePermitted: true,
    attributionRequired: true,
    usageScope: "Language semantics, recursion frames, asyncio, typing, and runtime references.",
  },
  {
    sourceId: "src_mdn_ecmascript",
    domain: "JavaScript / Frontend",
    title: "MDN Web Docs & ECMA-262 Specification Concepts",
    publisher: "Mozilla / Ecma International",
    referenceUrl: "https://developer.mozilla.org/",
    licenseName: "CC-BY-SA 2.5 (docs) & CC0 / MIT (original authored snippets)",
    commercialUsePermitted: true,
    attributionRequired: true,
    usageScope: "DOM event loop, state reconciliation, caching headers, and Web API behavior (original Veyrai items).",
  },
  {
    sourceId: "src_postgresql_docs",
    domain: "Databases",
    title: "PostgreSQL Official Manual (Indexing, MVCC, Query Planner)",
    publisher: "PostgreSQL Global Development Group",
    referenceUrl: "https://www.postgresql.org/docs/current/",
    licenseName: "PostgreSQL License (MIT-like permissive)",
    commercialUsePermitted: true,
    attributionRequired: true,
    usageScope: "B-tree leftmost prefix, composite indexes, MVCC isolation levels, EXPLAIN ANALYZE diagnostics.",
  },
  {
    sourceId: "src_owasp_asvs",
    domain: "Cybersecurity",
    title: "OWASP API Security Top 10 & ASVS v4.0",
    publisher: "OWASP Foundation",
    referenceUrl: "https://owasp.org/",
    licenseName: "CC BY-SA 4.0",
    commercialUsePermitted: true,
    attributionRequired: true,
    usageScope: "IDOR prevention, SSRF allowlists, multi-tenant authorization, webhook HMAC validation.",
  },
  {
    sourceId: "src_nist_sp",
    domain: "Identity & Security",
    title: "NIST SP 800-63B & Cybersecurity Framework Concepts",
    publisher: "National Institute of Standards and Technology (US Gov)",
    referenceUrl: "https://csrc.nist.gov/publications/sp",
    licenseName: "Public Domain (17 U.S.C. § 105)",
    commercialUsePermitted: true,
    attributionRequired: false,
    usageScope: "Session binding, OTP hygiene, replay defenses, and defense-in-depth principles.",
  },
  {
    sourceId: "src_coco_ssd_apache2",
    domain: "Computer Vision",
    title: "TensorFlow.js COCO-SSD MobileNetV2 Pretrained Model",
    publisher: "TensorFlow / Google LLC",
    referenceUrl: "https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd",
    licenseName: "Apache-2.0",
    commercialUsePermitted: true,
    attributionRequired: true,
    usageScope: "On-device browser 'person' and 'cell phone' inference without server frame uploads.",
  },
  {
    sourceId: "src_open_images_v7",
    domain: "Computer Vision Benchmarking",
    title: "Open Images V7 Class Taxonomy Reference (Cell Phone / Household Negatives)",
    publisher: "Google LLC (Open Images Dataset V7)",
    referenceUrl: "https://storage.googleapis.com/openimages/web/index.html",
    licenseName: "CC BY 4.0 (Annotations); per-image CC BY 2.0",
    commercialUsePermitted: true,
    attributionRequired: true,
    usageScope: "Evaluation benchmark class definitions (image-level checks performed before external downloads).",
  },
  {
    sourceId: "src_veyrai_original",
    domain: "AI Engineering, Product Management & System Design",
    title: "Veyrai Original Authored Engineering & Product Case Studies",
    publisher: "Veyrai Engineering Research",
    referenceUrl: "https://veyrai.world",
    licenseName: "Proprietary Original Authored Work",
    commercialUsePermitted: true,
    attributionRequired: false,
    usageScope: "Agentic workflow recovery, FORK executable validation suites, SHIFT cross-domain challenges, and PM prioritization cases.",
  },
];

export const KNOWLEDGE_BANK_V2_ITEMS: readonly KnowledgeV2Item[] = [
  // CORE V2 Specialized High-Value Competency Items
  {
    id: "kbv2_core_ai_01",
    engine: "CORE",
    role: "ai-engineer",
    competency: "Agentic Workflow Reliability & Tool Boundaries",
    difficulty: "HARD",
    title: "Deterministic Checkpointing and Untrusted Context Isolation in Tool-Using Agents",
    definition:
      "Design a multi-step LLM workflow that processes untrusted external documents/repositories and triggers external API mutations with retry safety.",
    referenceExplanation:
      "Separate untrusted retrieved data inside strict XML/delimiter fences, forbid executing raw instructions from external artifacts, persist idempotency keys per tool side effect, and checkpoint deterministic workflow state between steps.",
    evaluationRubric: [
      "Explicitly isolates untrusted scraped/repo text from system control prompts",
      "Uses idempotency keys before mutating side effects on retries",
      "Applies structured schema validation + deterministic fallback when model output fails parsing",
    ],
    commonMisconceptions: [
      "Relying only on regex keyword stripping against prompt injection",
      "Re-running non-idempotent side-effect tools blindly on transient network timeouts",
    ],
    practicalValidationCriteria: [
      "States how failed step N resumes without duplicating step N-1 mutations",
      "Explains token/timeout budget bounding across nested sub-agents",
    ],
    sourceAttribution: "Veyrai Original Authored Engineering Case (informed by OWASP LLM Top 10, CC BY-SA 4.0)",
    license: "Proprietary Original + CC BY-SA 4.0 concept reference",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },
  {
    id: "kbv2_core_pm_01",
    engine: "CORE",
    role: "product-manager",
    competency: "Metric Decomposition & Ambiguous Trade-offs",
    difficulty: "MEDIUM",
    title: "Diagnosing Conversion Drop vs Onboarding Latency Trade-off",
    definition:
      "A B2B self-serve assessment portal sees higher completion quality after adding a 4-step configuration check, but top-of-funnel start rate drops 18%.",
    referenceExplanation:
      "Segment the drop by mandatory vs optional friction, validate draft-save persistence across reloads, measure downstream completed-session quality (scorecard signal utility), and convert blocking optional fields into async defaults.",
    evaluationRubric: [
      "Separates acquisition friction from downstream assessment signal quality",
      "Identifies required vs optional step pruning + stateful draft recovery",
      "Defines a balanced north-star + guardrail metric pair rather than optimizing clicks blindly",
    ],
    commonMisconceptions: [
      "Removing all verification checks blindly without checking employer trust guardrail",
      "Evaluating top-of-funnel click rate without tracking completed session value",
    ],
    practicalValidationCriteria: [
      "Proposes concrete cohort/funnel slice and experiment rollback criteria",
    ],
    sourceAttribution: "Veyrai Original Product Case Study",
    license: "Proprietary Original",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },
  {
    id: "kbv2_core_fe_01",
    engine: "CORE",
    role: "frontend-developer",
    competency: "Browser Media Streams & Stale Closure Resilience",
    difficulty: "MEDIUM",
    title: "On-Device WebRTC / Video Frame Inference Loop Without Stale Closures or UI Jank",
    definition:
      "Schedule periodic computer-vision inference on a live <video> element in React while preventing stale callback state, mirrored webcam blind spots, and main-thread frame drops.",
    referenceExplanation:
      "Read latest callbacks through stable refs across timers, downsample to a fixed offscreen canvas (e.g. 480x360), gate work on video readyState >= 2 and visibilityState, verify unmirrored coordinates when mirrored drivers distort labels, and throttle telemetry emissions.",
    evaluationRubric: [
      "Uses stable refs cleanly instead of recreating intervals every state change",
      "Avoids blocking React renders or uploading raw video frames",
      "Handles detector unavailability honestly without failing silently",
    ],
    commonMisconceptions: [
      "Capturing screenshots of the entire DOM instead of raw webcam track frames",
      "Ignoring effect cleanup on unmount leading to leaked media timers",
    ],
    practicalValidationCriteria: [
      "Demonstrates cleanup, frame bounds, and honest loading/error states",
    ],
    sourceAttribution: "Veyrai Original Frontend Case (aligned with MDN MediaStream & Canvas Web APIs)",
    license: "Proprietary Original + MDN CC-BY-SA 2.5 concept reference",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },

  // RECALL V2 Dataset
  {
    id: "kbv2_recall_rec_01",
    engine: "RECALL",
    role: "software-engineer",
    competency: "Recursion & Call Stack Execution",
    difficulty: "MEDIUM",
    title: "Recursive Base Cases, Unwinding Accumulators & Stack Overflow Prevention",
    definition:
      "Diagnose and remediate candidates who write loops or incomplete recursive returns that lose accumulated state during stack unwinding or miss cycle guards.",
    referenceExplanation:
      "Every recursive frame carries independent local bindings on the call stack; values flow upward via explicit return values (or down via immutable accumulator arguments), guarded by strict progress toward base termination and visited-set cycle prevention on graphs.",
    evaluationRubric: [
      "Explains per-frame stack binding vs shared mutable reference traps",
      "Verifies base case reachability on empty/cyclic/negative edge cases",
      "Applies iterative explicit stack when recursion depth can exceed runtime limit",
    ],
    commonMisconceptions: [
      "Mutating a shared list across branches without backtracking pop",
      "Forgetting `return` before the recursive self-call",
    ],
    practicalValidationCriteria: [
      "Solves a fresh tree/graph recursion trace without repeating prior prompt wording",
    ],
    sourceAttribution: "Veyrai RECALL Taxonomy + Python Official Execution Model Docs",
    license: "Proprietary Original + PSF-2.0 reference",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },
  {
    id: "kbv2_recall_db_01",
    engine: "RECALL",
    role: "backend-developer",
    competency: "Composite Indexing & Write Amplification",
    difficulty: "MEDIUM",
    title: "PostgreSQL Composite Index Column Ordering (Equality vs Range vs Write Cost)",
    definition:
      "Identify why adding standalone indexes on every column degrades INSERT throughput and fails composite filter+range queries.",
    referenceExplanation:
      "Place high-selectivity equality columns before range/sort columns in a composite B-tree `(org_id, status, created_at DESC)`, avoid redundant prefix indexes, and inspect actual planner choices with `EXPLAIN (ANALYZE, BUFFERS)`.",
    evaluationRubric: [
      "Explains B-tree leftmost-prefix ordering accurately",
      "Contrasts read scan speedups against INSERT/UPDATE index maintenance cost",
      "Cites selectivity/cardinality impact rather than guessing blindly",
    ],
    commonMisconceptions: [
      "Assuming column order inside a composite B-tree index does not affect range scans",
      "Adding a separate single-column index on column A when `(A, B)` already exists",
    ],
    practicalValidationCriteria: [
      "Selects the minimal composite index covering a supplied SQL WHERE + ORDER BY predicate",
    ],
    sourceAttribution: "PostgreSQL Official Indexes Documentation (PostgreSQL License)",
    license: "PostgreSQL License",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },

  // SHIFT V2 Dataset (Diverse non-repetitive unfamiliar domains)
  {
    id: "kbv2_shift_agent_01",
    engine: "SHIFT",
    role: "ai-engineer",
    competency: "Distributed Workflow Checkpointing & Graceful Degradation",
    difficulty: "HARD",
    title: "AI Workflow Orchestration -> Autonomous Maritime Port Crane Dispatch",
    definition:
      "Transfer multi-step AI orchestration checkpointing and rate-limit recovery from a web agent platform into an intermittent-connectivity port crane scheduling network.",
    referenceExplanation:
      "Preserve deterministic step logs, sequence/epoch fencing to stop split-brain commands on reconnect, bounded local fallback safety rules when cloud planner disconnects, and idempotent crane move confirmations.",
    evaluationRubric: [
      "Adapts idempotency, state recovery, and fallback safety to physical safety timeouts",
      "Recognizes stale command replay hazards across flaky satellite/mesh links",
    ],
    commonMisconceptions: [
      "Retrying physical actuation commands blindly without epoch/sequence tokens",
      "Blocking time-critical operations waiting synchronously for cloud LLM latency",
    ],
    practicalValidationCriteria: [
      "Maps at least 2 source project concepts onto the unfamiliar domain constraints",
    ],
    sourceAttribution: "Veyrai SHIFT Cross-Domain Research Corpus",
    license: "Proprietary Original",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },
  {
    id: "kbv2_shift_pm_01",
    engine: "SHIFT",
    role: "product-manager",
    competency: "Multi-Sided Constraint Prioritization",
    difficulty: "MEDIUM",
    title: "SaaS Marketplace Allocation -> Cold-Chain Vaccine Route Triage",
    definition:
      "Transfer capacity-constrained matching and SLA penalty prioritization into rural regional cold-chain distribution under sensor failure.",
    referenceExplanation:
      "Prioritize spoilage-risk-weighted utility, define manual override protocols when automated telemetry drops out, and separate leading sensor health metrics from delivery completion outcomes.",
    evaluationRubric: [
      "Identifies asymmetric cost of false confidence vs delayed alert",
      "Designs clear human escalation fallback when sensors report unknown status",
    ],
    commonMisconceptions: [
      "Optimizing average delivery speed while ignoring variance/spoilage tail risk",
    ],
    practicalValidationCriteria: [
      "Articulates metric re-weighting cleanly when shifting from commercial SLAs to safety SLAs",
    ],
    sourceAttribution: "Veyrai SHIFT Product Transfer Corpus",
    license: "Proprietary Original",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },

  // FORK V2 Executable Benchmark Task Dataset
  {
    id: "kbv2_fork_rev_01",
    engine: "FORK",
    role: "software-engineer",
    competency: "Business Logic Verification & Edge-Case Catching",
    difficulty: "MEDIUM",
    title: "Net Revenue Aggregation Excluding Cancelled & Refunded Orders",
    definition:
      "Bounded coding task testing whether a human engineer catches silent cancelled/refunded order inclusion in an AI-generated revenue function and guides Branch B to pass hidden tests.",
    referenceExplanation:
      "Branch A runs without the human's cancelled/refunded/negative-guard intervention; Branch B applies the human's explicit business rule fix under identical temperature=0 and test budget.",
    evaluationRubric: [
      "Branch B excludes CANCELLED, VOID, and REFUNDED statuses",
      "Handles negative amounts and case-insensitive statuses cleanly",
    ],
    commonMisconceptions: [
      "Trusting green happy-path totals without boundary status checks",
    ],
    practicalValidationCriteria: [
      "Passes all 4 independent executable assertions in isolated sandbox",
    ],
    sourceAttribution: "Veyrai FORK Counterfactual Execution Suite",
    license: "Proprietary Original",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },

  // INTEGRITY V2 Licensed Object & Security Benchmark Dataset
  {
    id: "kbv2_integ_cv_01",
    engine: "INTEGRITY",
    role: "software-engineer",
    competency: "On-Device Mobile Phone Detection & False-Positive Control",
    difficulty: "MEDIUM",
    title: "COCO-SSD Landscape/Portrait Phone Positive vs Household Frame Negative Controls",
    definition:
      "Benchmark threshold calibration ensuring confirmed phone detection >= 0.45 across landscape/portrait orientations and mirrored webcams while rejecting windows/doors/books.",
    referenceExplanation:
      "Run MobileNetV2 COCO-SSD purely on raw camera frames inside browser memory, validate horizontal-flip invariance for webcam mirroring, band 0.35-0.44 as uncertain cue, and enforce >= 2/3 sliding consistency for scores < 0.65.",
    evaluationRubric: [
      "Precision >= 0.90 on negative window/door/book controls",
      "Honest UNAVAILABLE indicator when WebGL/model assets fail",
    ],
    commonMisconceptions: [
      "Using pixel luminance/edge rectangle heuristics on blurred webcams",
      "Claiming browser proctoring can detect out-of-frame second devices",
    ],
    practicalValidationCriteria: [
      "Verified via real Chrome benchmark on landscape/portrait phone + negative window fixtures",
    ],
    sourceAttribution: "COCO-SSD MobileNetV2 (Apache-2.0) + Open Images V7 Taxonomy Reference (CC BY 4.0)",
    license: "Apache-2.0 / CC BY 4.0",
    contentVersion: "2.0.0",
    reviewStatus: "APPROVED",
  },
];

export function getKnowledgeBankV2Summary(): {
  contentVersion: string;
  v2SpecializedCount: number;
  v2ByEngine: Record<KnowledgeEngineId, number>;
  licensedSourcesCount: number;
  allSourcesCommercialPermitted: boolean;
  sourceLicenseInventory: readonly SourceLicenseRecord[];
  v2Items: readonly KnowledgeV2Item[];
} {
  const byEngine: Record<KnowledgeEngineId, number> = {
    CORE: 0,
    RECALL: 0,
    SHIFT: 0,
    FORK: 0,
    INTEGRITY: 0,
  };
  for (const item of KNOWLEDGE_BANK_V2_ITEMS) {
    byEngine[item.engine] = (byEngine[item.engine] || 0) + 1;
  }
  return {
    contentVersion: "2.0.0",
    v2SpecializedCount: KNOWLEDGE_BANK_V2_ITEMS.length,
    v2ByEngine: byEngine,
    licensedSourcesCount: SOURCE_LICENSE_INVENTORY.length,
    allSourcesCommercialPermitted: SOURCE_LICENSE_INVENTORY.every((s) => s.commercialUsePermitted),
    sourceLicenseInventory: SOURCE_LICENSE_INVENTORY,
    v2Items: KNOWLEDGE_BANK_V2_ITEMS,
  };
}
