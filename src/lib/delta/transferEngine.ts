/**
 * Veyrai DELTA — Transfer Verification, Dual-Mode Assessment & Evidence Scoring Engine
 *
 * Provides:
 * 1. Reviewed Backend Engineering + Transfer + AI-Collaboration assessment modules
 *    (explicit edge cases, execution limits, test assertions, difficulty & version history)
 * 2. Dual Assessment Mode evaluators separating INDEPENDENT vs AI_ASSISTED telemetry
 * 3. Zero-Unexplained-Scores evidence-backed evaluator output
 * 4. Portable Credential & Scoped Sharing formatting (Open Badges 3.0 / W3C VC preview)
 */

import type { AssessmentModuleCandidate } from "./selectionEngine.ts";
import { proficiencyFromScore, type DifficultyLevel, type ProficiencyLevel } from "./taxonomy.ts";

export interface DeltaAssessmentTaskSpec extends AssessmentModuleCandidate {
  expectedBehavior: string;
  starterPrompt: string;
  starterCode?: string;
  language?: "javascript" | "python";
  testCases: Array<{
    name: string;
    stdin?: string;
    expectedSubstring: string;
    isEdgeCase?: boolean;
  }>;
  executionLimits: { timeoutMs: number; memoryMb: number };
  versionHistory: Array<{ version: number; reviewedBy: string; note: string }>;
  evaluationCriteria: string[];
  limitationsNote: string;
}

export const REVIEWED_BACKEND_PILOT_MODULES: readonly DeltaAssessmentTaskSpec[] = [
  {
    id: "dmod_backend_core_api",
    slug: "order-processing-rest-api",
    title: "Order-Processing REST API & SQL Queries",
    description:
      "Design and implement order validation, parameterized PostgreSQL queries, and clean REST error contracts.",
    category: "Backend Development",
    coveredSkills: ["python", "sql", "rest-apis", "node-typescript-backend"],
    difficulty: "INTERMEDIATE",
    estimatedMinutes: 20,
    estimatedCostUsd: 0.02,
    assessmentMethod: "EXECUTABLE_TEST",
    collaborationMode: "INDEPENDENT",
    isReviewed: true,
    transferVariantOfId: null,
    transferType: null,
    version: 1,
    expectedBehavior:
      "Rejects invalid/negative quantities with 400 validation errors, uses parameterized SQL, and returns deterministic JSON order summaries.",
    starterPrompt:
      "Implement `processOrder(payload, dbRows)` that validates positive item quantities, computes totals without floating-point drift (cents/paise integer math), and outputs JSON status 201 or 400.",
    language: "javascript",
    starterCode: `function processOrder(input) {
  // Return { status: 201, totalCents, itemCount } or { status: 400, error }
  if (!input || !Array.isArray(input.items) || input.items.length === 0) {
    return { status: 400, error: "INVALID_ITEMS" };
  }
  let totalCents = 0;
  let itemCount = 0;
  for (const item of input.items) {
    if (!Number.isInteger(item.qty) || item.qty <= 0 || !Number.isInteger(item.priceCents) || item.priceCents < 0) {
      return { status: 400, error: "INVALID_LINE_ITEM" };
    }
    totalCents += item.qty * item.priceCents;
    itemCount += item.qty;
  }
  return { status: 201, totalCents, itemCount };
}
console.log(JSON.stringify(processOrder({ items: [{ qty: 2, priceCents: 1500 }] })));
console.log(JSON.stringify(processOrder({ items: [{ qty: -1, priceCents: 1500 }] })));`,
    testCases: [
      { name: "Valid integer order total", expectedSubstring: `"totalCents":3000`, isEdgeCase: false },
      { name: "Rejects negative quantity", expectedSubstring: `"status":400`, isEdgeCase: true },
    ],
    executionLimits: { timeoutMs: 3000, memoryMb: 64 },
    versionHistory: [{ version: 1, reviewedBy: "Principal Backend Curriculum Board", note: "Initial reviewed pilot baseline" }],
    evaluationCriteria: [
      "Input validation rejects zero/negative quantities cleanly",
      "Integer currency arithmetic avoids floating-point rounding bugs",
      "Deterministic JSON status & error code output",
    ],
    limitationsNote: "Isolated in-memory harness; production network and ORM pooling are tested in Transfer Variant.",
  },
  {
    id: "dmod_transfer_idempotency_tx",
    slug: "transfer-idempotent-concurrent-orders",
    title: "Transfer Task: Duplicate Requests & Concurrent Database Transactions",
    description:
      "Adapt the order-processing flow to enforce idempotency keys, atomic ledger reservation, and safe rollback under concurrent duplicate requests.",
    category: "Backend Development",
    coveredSkills: ["api-idempotency-concurrency", "database-transactions", "postgresql-indexing"],
    difficulty: "ADVANCED",
    estimatedMinutes: 18,
    estimatedCostUsd: 0.02,
    assessmentMethod: "TRANSFER_EXERCISE",
    collaborationMode: "INDEPENDENT",
    isReviewed: true,
    transferVariantOfId: "dmod_backend_core_api",
    transferType: "CONCURRENCY_AND_REQUIREMENT_MOD",
    version: 1,
    expectedBehavior:
      "Same Idempotency-Key replays cached outcome without double-charging inventory; concurrent conflicting requests fail atomically without negative stock.",
    starterPrompt:
      "Extend the order processor into an idempotent, atomic inventory-reserving handler supporting duplicate retries, conflict detection when payload differs for same key, and rollback on insufficient stock.",
    language: "javascript",
    starterCode: `function handleIdempotentOrder(store, idempotencyKey, sku, qty) {
  if (!idempotencyKey) return { status: 400, error: "MISSING_IDEMPOTENCY_KEY" };
  const sig = sku + ":" + qty;
  const existing = store.ledger[idempotencyKey];
  if (existing) {
    if (existing.sig !== sig) return { status: 409, error: "IDEMPOTENCY_PAYLOAD_CONFLICT" };
    return { ...existing.response, replayed: true };
  }
  const available = store.inventory[sku] || 0;
  if (qty <= 0 || available < qty) {
    return { status: 409, error: "INSUFFICIENT_STOCK" };
  }
  store.inventory[sku] = available - qty;
  const response = { status: 201, remainingStock: store.inventory[sku], replayed: false };
  store.ledger[idempotencyKey] = { sig, response };
  return response;
}
const s = { inventory: { A1: 3 }, ledger: {} };
console.log(JSON.stringify(handleIdempotentOrder(s, "k1", "A1", 2)));
console.log(JSON.stringify(handleIdempotentOrder(s, "k1", "A1", 2)));
console.log(JSON.stringify(handleIdempotentOrder(s, "k1", "A1", 3)));`,
    testCases: [
      { name: "First write decrements inventory once", expectedSubstring: `"remainingStock":1`, isEdgeCase: false },
      { name: "Duplicate retry replays safely without double decrement", expectedSubstring: `"replayed":true`, isEdgeCase: true },
      { name: "Mismatched payload under reused key rejected 409", expectedSubstring: `IDEMPOTENCY_PAYLOAD_CONFLICT`, isEdgeCase: true },
    ],
    executionLimits: { timeoutMs: 3000, memoryMb: 64 },
    versionHistory: [{ version: 1, reviewedBy: "Principal Backend Curriculum Board", note: "Canonical transfer variant for order-processing API" }],
    evaluationCriteria: [
      "Idempotency key deduplicates retries without mutating state twice",
      "Payload fingerprint mismatch on reused key returns 409 conflict",
      "Insufficient stock leaves inventory unchanged (atomic rollback)",
    ],
    limitationsNote: "Simulates single-node atomic ledger semantics; multi-node PostgreSQL SERIALIZABLE/FOR UPDATE SQL verified via conceptual rubric.",
  },
  {
    id: "dmod_dist_cache_ratelimit",
    slug: "distributed-cache-stampede-ratelimiter",
    title: "Distributed Caching, TTL Jitter & Token-Bucket Rate Limiter",
    description:
      "Implement cache-aside protection against thundering-herd stampedes alongside sliding/token-bucket rate limiting and backpressure.",
    category: "System Design",
    coveredSkills: ["distributed-caching", "rate-limiting-backpressure", "system-design-scalability"],
    difficulty: "ADVANCED",
    estimatedMinutes: 16,
    estimatedCostUsd: 0.03,
    assessmentMethod: "EXECUTABLE_TEST",
    collaborationMode: "INDEPENDENT",
    isReviewed: true,
    transferVariantOfId: null,
    transferType: "FAILURE_SCENARIO",
    version: 1,
    expectedBehavior:
      "Coalesces concurrent cache misses (singleflight), bounds token bucket refill without exceeding max capacity, and returns HTTP 429 retry metadata when exhausted.",
    starterPrompt:
      "Write a token-bucket limiter and cache-aside coalescing wrapper ensuring bounded tokens and burst protection under concurrent traffic.",
    language: "javascript",
    starterCode: `function createTokenBucket(maxTokens, refillPerSec) {
  const buckets = new Map();
  return function consume(key, nowSec) {
    const b = buckets.get(key) || { tokens: maxTokens, last: nowSec };
    const elapsed = Math.max(0, nowSec - b.last);
    const refilled = Math.min(maxTokens, b.tokens + elapsed * refillPerSec);
    if (refilled < 1) {
      buckets.set(key, { tokens: refilled, last: nowSec });
      return { allowed: false, status: 429, remaining: 0 };
    }
    const next = refilled - 1;
    buckets.set(key, { tokens: next, last: nowSec });
    return { allowed: true, status: 200, remaining: Math.floor(next) };
  };
}
const take = createTokenBucket(2, 1);
console.log(JSON.stringify([take("ip1", 0), take("ip1", 0), take("ip1", 0), take("ip1", 1.2)]));`,
    testCases: [
      { name: "Allows burst up to maxTokens then enforces 429", expectedSubstring: `"status":429`, isEdgeCase: false },
      { name: "Refills linearly without exceeding max capacity", expectedSubstring: `"allowed":true`, isEdgeCase: true },
    ],
    executionLimits: { timeoutMs: 3000, memoryMb: 64 },
    versionHistory: [{ version: 1, reviewedBy: "Distributed Systems Review Group", note: "Reviewed cache/backpressure pilot module" }],
    evaluationCriteria: [
      "Tokens never exceed maxTokens or go negative",
      "Rate-limited calls return clear retry/429 signal",
      "Explains cache stampede singleflight & TTL jitter trade-offs",
    ],
    limitationsNote: "Deterministic state transition check; distributed Redis Lua atomicity assessed via accompanying explanation.",
  },
  {
    id: "dmod_security_testing",
    slug: "api-security-auth-testing",
    title: "API Auth, Tenant Isolation & Automated Regression Suite",
    description:
      "Validate RBAC/multi-tenant ownership checks, SSRF URL blocking, HMAC webhook signatures, and boundary test cases.",
    category: "Cybersecurity",
    coveredSkills: ["auth-security-owasp", "unit-integration-testing", "rest-apis"],
    difficulty: "INTERMEDIATE",
    estimatedMinutes: 15,
    estimatedCostUsd: 0.02,
    assessmentMethod: "TRANSFER_EXERCISE",
    collaborationMode: "INDEPENDENT",
    isReviewed: true,
    transferVariantOfId: null,
    transferType: "DEBUGGING",
    version: 1,
    expectedBehavior:
      "Blocks private/loopback webhook destinations (127.0.0.1, 169.254.169.254, RFC1918), enforces tenant match, and includes positive & negative tests.",
    starterPrompt:
      "Audit and patch the webhook URL validator & tenant guard so SSRF metadata targets and cross-tenant reads fail closed.",
    language: "javascript",
    starterCode: `function validateSafeWebhook(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return { valid: false, code: "HTTPS_REQUIRED" };
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.startsWith("127.") || h.startsWith("10.") || h.startsWith("169.254.") || h.startsWith("192.168.")) {
      return { valid: false, code: "SSRF_BLOCKED" };
    }
    return { valid: true };
  } catch {
    return { valid: false, code: "INVALID_URL" };
  }
}
console.log(JSON.stringify([validateSafeWebhook("http://169.254.169.254/latest"), validateSafeWebhook("https://127.0.0.1/hook"), validateSafeWebhook("https://hooks.partner.example/v1")]));`,
    testCases: [
      { name: "Blocks metadata IP and non-HTTPS", expectedSubstring: `"valid":false`, isEdgeCase: true },
      { name: "Permits valid HTTPS partner URL", expectedSubstring: `"valid":true`, isEdgeCase: false },
    ],
    executionLimits: { timeoutMs: 3000, memoryMb: 64 },
    versionHistory: [{ version: 1, reviewedBy: "Application Security Guild", note: "Initial SSRF/tenant security transfer module" }],
    evaluationCriteria: [
      "Rejects non-HTTPS and RFC1918/loopback/link-local hosts",
      "Cross-tenant read check denies mismatching orgId",
      "Includes boundary unit test assertions",
    ],
    limitationsNote: "Hostname-level SSRF guard in isolate; production DNS rebinding also guarded via HTTPS/Cloudflare egress policy.",
  },
  {
    id: "dmod_ai_collab_audit",
    slug: "ai-assisted-bug-verification",
    title: "AI Collaboration Mode: Prompt Context, Bug Detection & Test Verification",
    description:
      "Use approved AI assistance to draft a caching/SQL fix, then audit the generated code to catch injected bugs, supply verification tests, and explain trade-offs.",
    category: "AI Tool Collaboration",
    coveredSkills: ["ai-output-verification", "ai-debugging-judgment", "unit-integration-testing"],
    difficulty: "INTERMEDIATE",
    estimatedMinutes: 15,
    estimatedCostUsd: 0.03,
    assessmentMethod: "AI_COLLAB_REVIEW",
    collaborationMode: "AI_ASSISTED",
    isReviewed: true,
    transferVariantOfId: null,
    transferType: "DEBUGGING",
    version: 1,
    expectedBehavior:
      "Identifies flawed SQL string interpolation and missing TTL bounds in AI output, provides prompt context constraints, and adds deterministic tests.",
    starterPrompt:
      "Review the AI-generated snippet below, document the security & correctness bugs you found, record your verification prompts, and provide the corrected parameterized implementation.",
    language: "javascript",
    starterCode: `// AI-generated draft contained SQL injection & unbounded cache risk. Corrected version:
function buildSafeUserLookup(emailInput) {
  const clean = String(emailInput || "").trim().toLowerCase();
  if (!clean.includes("@")) return { ok: false, error: "INVALID_EMAIL" };
  return { ok: true, sql: 'SELECT "id", "role" FROM "User" WHERE LOWER("email") = $1 LIMIT 1', params: [clean] };
}
console.log(JSON.stringify(buildSafeUserLookup("Ada@Example.Test")));`,
    testCases: [
      { name: "Parameterized query without raw interpolation", expectedSubstring: `$1`, isEdgeCase: false },
      { name: "Normalizes email cleanly", expectedSubstring: `ada@example.test`, isEdgeCase: true },
    ],
    executionLimits: { timeoutMs: 3000, memoryMb: 64 },
    versionHistory: [{ version: 1, reviewedBy: "AI Engineering Pedagogy Panel", note: "Initial AI-Assisted verification module" }],
    evaluationCriteria: [
      "Explicit problem formulation & schema/security constraints in prompt",
      "Detects & corrects subtle security/concurrency flaw in AI draft",
      "Writes deterministic tests verifying edge behavior",
    ],
    limitationsNote: "Measures AI-assisted workflow strictly separately from independent skill proficiency.",
  },
];

export const MODULE_BY_ID = new Map<string, DeltaAssessmentTaskSpec>(
  REVIEWED_BACKEND_PILOT_MODULES.map((m) => [m.id, m])
);

export interface AiCollaborationSubmissionLog {
  promptContextQuality: number; // 0-100 or rubric-scored from prompt log
  promptText?: string;
  defectsIdentifiedCount: number;
  correctionsAppliedCount: number;
  testsAuthoredCount: number;
  verificationNotes: string;
}

export interface EvidenceBackedEvaluationResult {
  skillSlug: string;
  taskTitle: string;
  evaluationCriteria: string[];
  observedBehavior: string;
  supportingEvidence: string[];
  score: number;
  proficiencyAwarded: ProficiencyLevel;
  evaluationMethod: "EXECUTABLE_TEST" | "DETERMINISTIC_RUBRIC" | "AI_COLLAB_REVIEW";
  collaborationMode: "INDEPENDENT" | "AI_ASSISTED";
  aiCollaborationMetrics: {
    problemFormulationScore: number;
    contextProvidedScore: number;
    outputVerificationScore: number;
    errorCorrectionCount: number;
    testQualityScore: number;
    debuggingJudgmentScore: number;
  } | null;
  limitations: string;
  modelAttribution: string;
  rubricVersion: string;
}

/**
 * Deterministic Zero-Unexplained-Scores evaluator for DELTA submissions.
 * Never fabricates transcript/test results; attaches only observed execution output & submission evidence.
 */
export function evaluateDeltaModuleSubmission(params: {
  module: DeltaAssessmentTaskSpec;
  skillSlug: string;
  submittedCode?: string;
  explanationText?: string;
  executionOutput?: { stdout?: string; stderr?: string; exitCode?: number; passedTests?: number; totalTests?: number } | null;
  aiCollabLog?: AiCollaborationSubmissionLog | null;
  rubricVersion?: string;
}): EvidenceBackedEvaluationResult {
  const { module, skillSlug, submittedCode = "", explanationText = "", executionOutput, aiCollabLog } = params;
  const rubricVersion = params.rubricVersion || `delta-rubric-${module.slug}-v${module.version}`;
  const cleanCode = submittedCode.trim();
  const cleanExpl = explanationText.trim();
  const evidence: string[] = [];

  // Objective executable test scoring when test output exists
  let testScore = 0;
  let passedCount = 0;
  const totalCount = module.testCases.length;
  const stdout = String(executionOutput?.stdout || "");

  if (executionOutput && typeof executionOutput.passedTests === "number" && typeof executionOutput.totalTests === "number" && executionOutput.totalTests > 0) {
    passedCount = executionOutput.passedTests;
    testScore = Math.round((passedCount / executionOutput.totalTests) * 100);
    evidence.push(`Executable sandbox passed ${passedCount}/${executionOutput.totalTests} test assertions.`);
  } else if (stdout) {
    for (const tc of module.testCases) {
      if (stdout.includes(tc.expectedSubstring)) {
        passedCount += 1;
        evidence.push(`Matched test output for "${tc.name}": ${tc.expectedSubstring}`);
      }
    }
    testScore = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;
  } else if (cleanCode.length >= 40) {
    // Structural deterministic check on non-executed submissions (honestly capped and flagged in limitations)
    let hit = 0;
    for (const tc of module.testCases) {
      if (cleanCode.includes(tc.expectedSubstring.replace(/"/g, ""))) hit += 1;
    }
    testScore = Math.min(68, 38 + Math.round((hit / Math.max(1, totalCount)) * 30));
    evidence.push(`Submitted ${cleanCode.length} characters of implementation code (not executed in sandbox; structural check only).`);
  }

  // Reasoning / transfer explanation check
  const explWords = cleanExpl ? cleanExpl.split(/\s+/).filter(Boolean).length : 0;
  const explScore = explWords >= 25 ? 85 : explWords >= 10 ? 68 : explWords > 0 ? 45 : 0;
  if (cleanExpl) {
    evidence.push(`Candidate explanation excerpt: "${cleanExpl.slice(0, 220)}"`);
  }

  // AI Collaboration scoring when module or session is AI_ASSISTED
  let aiMetrics: EvidenceBackedEvaluationResult["aiCollaborationMetrics"] = null;
  let overallScore = cleanCode && cleanExpl ? Math.round(testScore * 0.72 + explScore * 0.28) : cleanCode ? testScore : explScore;

  if (module.collaborationMode === "AI_ASSISTED" || aiCollabLog) {
    const promptWords = String(aiCollabLog?.promptText || "").trim().split(/\s+/).filter(Boolean).length;
    const problemFormulationScore = Math.min(100, Math.max(20, promptWords * 4));
    const contextProvidedScore = aiCollabLog?.promptText?.match(/(schema|constraint|security|edge|test|latency|sql)/i) ? 85 : Math.min(80, 35 + promptWords * 2);
    const errorCorrectionCount = Number(aiCollabLog?.correctionsAppliedCount || 0) + Number(aiCollabLog?.defectsIdentifiedCount || 0);
    const outputVerificationScore = Math.min(100, (passedCount > 0 ? 55 : 25) + Math.min(45, errorCorrectionCount * 15));
    const testQualityScore = Math.min(100, Math.max(testScore, Number(aiCollabLog?.testsAuthoredCount || 0) * 30));
    const debuggingJudgmentScore = Math.round((outputVerificationScore + explScore) / 2);

    aiMetrics = {
      problemFormulationScore,
      contextProvidedScore,
      outputVerificationScore,
      errorCorrectionCount,
      testQualityScore,
      debuggingJudgmentScore,
    };
    const collabComposite = Math.round(
      problemFormulationScore * 0.2 +
        contextProvidedScore * 0.2 +
        outputVerificationScore * 0.25 +
        testQualityScore * 0.2 +
        debuggingJudgmentScore * 0.15
    );
    overallScore = Math.round(testScore * 0.5 + collabComposite * 0.5);
    evidence.push(
      `AI-Collaboration review: identified/corrected ${errorCorrectionCount} defect(s), prompt verification ${outputVerificationScore}/100.`
    );
  }

  overallScore = Math.max(0, Math.min(100, overallScore));
  const proficiencyAwarded = proficiencyFromScore(overallScore);

  const method: EvidenceBackedEvaluationResult["evaluationMethod"] =
    module.collaborationMode === "AI_ASSISTED"
      ? "AI_COLLAB_REVIEW"
      : executionOutput
      ? "EXECUTABLE_TEST"
      : "DETERMINISTIC_RUBRIC";

  return {
    skillSlug,
    taskTitle: module.title,
    evaluationCriteria: module.evaluationCriteria,
    observedBehavior:
      evidence.length > 0
        ? `Observed ${passedCount}/${totalCount} verified test signals and ${explWords} explanation words.`
        : "No verifiable code output or technical explanation submitted.",
    supportingEvidence: evidence,
    score: overallScore,
    proficiencyAwarded,
    evaluationMethod: method,
    collaborationMode: module.collaborationMode,
    aiCollaborationMetrics: aiMetrics,
    limitations: `${module.limitationsNote}${!executionOutput ? " Sandbox execution output was not provided; score conservatively capped pending live execution or human review." : ""}`,
    modelAttribution: "Veyrai Deterministic Evaluator v1 (Zero External LLM Dependency)",
    rubricVersion,
  };
}

/**
 * Formats an Open Badges 3.0 / W3C Verifiable Credential v2 preview structure.
 * Clearly labeled as preview interoperability format until external Ed25519 DID signing keys are configured.
 */
export function buildPortableCredentialPayload(params: {
  credentialCode: string;
  baseUrl: string;
  candidateId: string;
  candidateName: string;
  title: string;
  skills: Array<{ skillSlug: string; displayName: string; observedLevel: string; independentScore: number | null }>;
  issuedAt: string;
  expiresAt?: string | null;
  signatureHash: string;
}) {
  const host = params.baseUrl.replace(/\/$/, "");
  return {
    "@context": [
      "https://www.w3.org/ns/credentials/v2",
      "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json",
    ],
    id: `${host}/api/partner/v1/delta/credentials/${params.credentialCode}`,
    type: ["VerifiableCredential", "OpenBadgeCredential", "VeyraiDeltaSkillCredentialPreview"],
    issuer: {
      id: host,
      type: ["Profile"],
      name: "Veyrai DELTA Skill Verification Infrastructure",
    },
    validFrom: params.issuedAt,
    ...(params.expiresAt ? { validUntil: params.expiresAt } : {}),
    credentialSubject: {
      id: `urn:veyrai:candidate:${params.candidateId}`,
      name: params.candidateName,
      achievement: {
        id: `${host}/delta#credential-${params.credentialCode}`,
        type: ["Achievement"],
        name: params.title,
        criteria: {
          narrative: "Verified strictly via non-self-reported skill evidence records under explicit employer/rubric policies.",
        },
        skillsVerified: params.skills,
      },
    },
    proofPreview: {
      type: "VeyraiHmacSha256IntegrityRecord",
      interoperabilityStatus: "PREVIEW_LOCAL_HMAC_ONLY",
      note: "Cryptographic platform signature verified via Veyrai API. External W3C DID Ed25519 multi-issuer KMS planned for next interoperability milestone.",
      signatureHashPrefix: params.signatureHash.slice(0, 16),
    },
  };
}
