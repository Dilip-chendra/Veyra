import { test } from "node:test";
import assert from "node:assert/strict";
import { EvaluationService } from "../src/lib/services/evaluationService.ts";
import { QuestionAnswerMappingService } from "../src/lib/services/questionAnswerMappingService.ts";
import { EvidenceSufficiencyGate } from "../src/lib/services/evidenceSufficiencyGate.ts";

// ── SCENARIO 1: ACTUAL PRODUCTION INCIDENT REPRODUCTION (Dilip Madagari) ─────
test("Scenario 1: Production Failure (Dilip Madagari - Mode switch & skipped coding challenge)", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "AI Interviewer",
      text: "Welcome. To kick off our session for the Software Engineer role, give me a concise overview of your background and the most architecturally challenging project you've owned recently.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Can we switch to live coding?",
      timestampSeconds: 15,
    },
    {
      role: "interviewer",
      speaker: "AI Interviewer",
      text: "Absolutely, let's jump straight into live coding. I'd like you to implement a resilient HTTP client for Python microservices that includes exponential backoff retry, circuit breaking, and concurrency limits.",
      timestampSeconds: 22,
    },
    // Candidate provided NO response to coding challenge (skipped/timed out)
  ];

  // Zero code artifacts submitted
  const report = await EvaluationService.generateReport("Software Engineer", history, []);

  // Invariant 1: Overall Result MUST be INSUFFICIENT EVIDENCE
  assert.equal(report.evidenceSufficiency?.gateStatus, "INSUFFICIENT_EVIDENCE");
  assert.equal(report.evidenceSufficiency?.overallResult, "INSUFFICIENT EVIDENCE");

  // Invariant 2: Composite Score MUST be null (NOT 70, NOT 50, NOT 0)
  assert.equal(report.overallScore, null);
  assert.equal(report.rubricScores?.overallScore, null);

  // Invariant 3: Assessment Status MUST be INCOMPLETE_INSUFFICIENT_EVIDENCE
  assert.equal(report.assessmentStatus, "INCOMPLETE_INSUFFICIENT_EVIDENCE");

  // Invariant 4: No unearned coding or technical competency scores
  assert.equal(report.rubricScores?.technicalCorrectness.score, null);
  assert.equal(report.rubricScores?.technicalCorrectness.status, "NOT_ASSESSED");
  assert.equal(report.rubricScores?.problemDecomposition.score, null);
  assert.equal(report.rubricScores?.edgeCaseHandling.score, null);

  // Invariant 5: Mode-switch request MUST NOT be awarded as technical evidence quote
  assert.ok(
    !report.technicalEvidence.some((e) =>
      e.evidenceQuote.toLowerCase().includes("switch to live coding")
    ),
    "Mode switch request must never be quoted as technical evidence"
  );

  // Invariant 6: Zero fabricated gap fallbacks like 'Edge-Case Stress Testing' with fake praise
  assert.ok(
    !report.gaps.some(
      (g) =>
        g.area === "Edge-Case Stress Testing" &&
        g.reason.includes("Solid fundamentals demonstrated across core workflows")
    ),
    "Fabricated gap fallback must not be present"
  );

  // Invariant 7: Summary must explicitly state zero unverified scores awarded
  assert.match(report.overallSummary, /zero unverified scores|not contain sufficient/i);
});

// ── SCENARIO 2: COMPLETELY EMPTY INTERVIEW ────────────────────────────────────
test("Scenario 2: Completely Empty Interview produces null score & INSUFFICIENT EVIDENCE", async () => {
  const report = await EvaluationService.generateReport("Software Engineer", [], []);

  assert.equal(report.evidenceSufficiency?.gateStatus, "INSUFFICIENT_EVIDENCE");
  assert.equal(report.overallScore, null);
  assert.equal(report.assessmentStatus, "INCOMPLETE_INSUFFICIENT_EVIDENCE");
  assert.equal(report.rubricScores?.overallScore, null);
  assert.equal(report.technicalEvidence.length, 0);
  assert.match(report.overallSummary, /zero unverified scores/i);
});

// ── SCENARIO 3: ONLY INTRODUCTION (NO TECHNICAL DISCOURSE) ────────────────────
test("Scenario 3: Only Introduction response produces insufficient technical evidence", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Welcome! Tell me about yourself and your journey as an engineer.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Hi, I am a frontend developer with two years of experience working on React and web applications. Happy to be here today.",
      timestampSeconds: 20,
    },
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Great! How do you handle distributed state management and cache invalidation across micro-frontends?",
      timestampSeconds: 28,
    },
    // No response to technical probe
  ];

  const report = await EvaluationService.generateReport("Frontend Engineer", history, []);

  // Candidate gave a greeting/intro but zero technical answers to technical probes
  assert.equal(report.overallScore, null);
  assert.ok(["INSUFFICIENT_EVIDENCE", "LIMITED_EVIDENCE"].includes(report.evidenceSufficiency?.gateStatus));
  assert.equal(report.rubricScores?.technicalCorrectness.score, null);
  assert.equal(report.rubricScores?.architecturalTradeoffs.score, null);
});

// ── SCENARIO 4: MODE SWITCHING REQUEST CLASSIFICATION ────────────────────────
test("Scenario 4: Mode switching requests classified as interaction intents, 0 technical points", () => {
  const utterances = [
    "Can we switch to live coding?",
    "Let's jump to the coding question please",
    "Can we do system design instead?",
    "Can we move to the next question?",
    "Let's switch mode",
  ];

  for (const text of utterances) {
    const classification = QuestionAnswerMappingService.classifyUtterance(text);
    assert.equal(
      classification.isTechnicalEvidence,
      false,
      `'${text}' must NOT be considered technical evidence`
    );
    const intent = classification.interactionIntent || classification.intent;
    assert.ok(
      intent === "ASSESSMENT_MODE_CHANGE" ||
        intent === "SKIP_REQUEST",
      `'${text}' should be classified as mode change or skip (got ${intent})`
    );
  }
});

// ── SCENARIO 5: GENUINE CODING SUBMISSION WITH PASSING TESTS ──────────────────
test("Scenario 5: Genuine coding submission with passing tests evaluates correctly", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "AI Interviewer",
      text: "Implement an LRU Cache with get and put in O(1) time complexity.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "I used a doubly linked list coupled with a hash map to achieve O(1) lookup and O(1) eviction for LRU cache nodes.",
      timestampSeconds: 40,
    },
  ];

  const codeArtifacts = [
    {
      code: `
class Node:
    def __init__(self, key, val):
        self.key, self.val = key, val
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.cache = {}
        self.left, self.right = Node(0, 0), Node(0, 0)
        self.left.next = self.right
        self.right.prev = self.left
      `,
      language: "python",
      testResults: [
        { testName: "test_basic_get_put", passed: true },
        { testName: "test_eviction_order", passed: true },
        { testName: "test_capacity_limit", passed: true },
        { testName: "test_update_existing_key", passed: true },
      ],
    },
  ];

  const report = await EvaluationService.generateReport("Software Engineer", history, [], codeArtifacts);

  assert.ok(report.rubricScores?.technicalCorrectness.score !== null);
  assert.ok((report.rubricScores?.technicalCorrectness.score ?? 0) >= 80);
  assert.equal(report.rubricScores?.technicalCorrectness.status, "DEMONSTRATED");
  assert.match(report.rubricScores?.technicalCorrectness.rationale ?? "", /4 test cases/);
});

// ── SCENARIO 6: INCOMPLETE CODE SUBMISSION WITH FAILING TESTS ─────────────────
test("Scenario 6: Incomplete code submission with failing tests lowers score appropriately", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "AI Interviewer",
      text: "Implement a thread-safe rate limiter using token bucket algorithm.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Here is my draft implementation, but concurrency locking is incomplete.",
      timestampSeconds: 30,
    },
  ];

  const codeArtifacts = [
    {
      code: "class RateLimiter:\n    def allow(self):\n        return True\n",
      language: "python",
      testResults: [
        { testName: "test_single_request", passed: true },
        { testName: "test_burst_limit", passed: false },
        { testName: "test_concurrency_race", passed: false },
        { testName: "test_token_refill", passed: false },
      ],
    },
  ];

  const report = await EvaluationService.generateReport("Backend Engineer", history, [], codeArtifacts);

  assert.ok(report.rubricScores?.technicalCorrectness.score !== null);
  // 1/4 passed = 25% -> score must be significantly lower than 80
  assert.ok((report.rubricScores?.technicalCorrectness.score ?? 100) <= 65);
  assert.match(report.rubricScores?.technicalCorrectness.rationale ?? "", /25% passing/);
});

// ── SCENARIO 7: TECHNICAL VERBAL ANSWER WITHOUT CODE EXECUTION ────────────────
test("Scenario 7: Detailed technical verbal answer evaluates reasoning without inventing code scores", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How would you design a distributed cache invalidation architecture for a global ecommerce platform?",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "We decompose the architecture into CDC pipelines using Debezium on Postgres, publishing database update events to Kafka topics partitioned by product_id. Downstream cache invalidators consume from Kafka and execute idempotent Redis cluster flushes. For edge cases like network partitions between regions, we rely on TTL expiry as a secondary safety boundary and implement circuit breakers. The trade-off is between eventual consistency latency versus cache hit ratio. In high volume flash sales, we trade strict consistency for sub-millisecond read latency by serving stale data during writes.",
      timestampSeconds: 65,
    },
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How do you handle security, authentication, and encrypted transit between microservices?",
      timestampSeconds: 75,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "We enforce mutual TLS via an Istio service mesh with SPIFFE/SPIRE x509 workload identity certificates rotated every hour. API gateways terminate external JWT tokens and forward scoped internal authorization claims.",
      timestampSeconds: 110,
    },
  ];

  const report = await EvaluationService.generateReport("Staff Systems Architect", history, []);

  // Verbal reasoning should be recognized
  assert.ok(report.rubricScores?.architecturalTradeoffs.score !== null);
  assert.ok((report.rubricScores?.architecturalTradeoffs.score ?? 0) >= 65);
  assert.equal(report.rubricScores?.architecturalTradeoffs.status, "DEMONSTRATED");

  // Citations must be verbatim from candidate text
  assert.ok(
    report.rubricScores?.architecturalTradeoffs.evidenceQuotes.some((q) =>
      q.quote.includes("eventual consistency") || q.quote.includes("Kafka")
    )
  );

  // Security dimension evaluated
  assert.ok(report.rubricScores?.reliabilityAndSecurity.score !== null);
  assert.equal(report.rubricScores?.reliabilityAndSecurity.status, "DEMONSTRATED");
});

// ── SCENARIO 8: TRANSCRIPTION FAILURE / CAPTURE DEFECT ───────────────────────
test("Scenario 8: Audio transcription defect handled as capture failure without unfair penalty", () => {
  const defectTranscripts = [
    "[inaudible]",
    "[audio cuts out]",
    "...",
    "[static]",
  ];

  for (const text of defectTranscripts) {
    const classification = QuestionAnswerMappingService.classifyUtterance(text);
    assert.equal(classification.isTechnicalEvidence, false);
    assert.equal(classification.classification, "NO_RESPONSE");
  }
});

// ── SCENARIO 9: QUESTION MAPPING AND LIFECYCLE TRACKING ──────────────────────
test("Scenario 9: QuestionResponseMapping correctly tracks lifecycle states", () => {
  const lifecycle = QuestionAnswerMappingService.createInitialLifecycle("q-1", "Explain hash collisions.");
  assert.equal(lifecycle.state, "QUESTION_GENERATED");

  const delivered = QuestionAnswerMappingService.transitionLifecycle(lifecycle, "QUESTION_DELIVERED");
  assert.equal(delivered.state, "QUESTION_DELIVERED");

  const finalized = QuestionAnswerMappingService.transitionLifecycle(delivered, "CANDIDATE_RESPONSE_FINALIZED", {
    finalizedCandidateResponse: "Hash collisions can be resolved via separate chaining or open addressing.",
  });
  assert.equal(finalized.state, "CANDIDATE_RESPONSE_FINALIZED");
  assert.ok(finalized.finalizedCandidateResponse);
});

// ── SCENARIO 10: DUPLICATE CANDIDATE RESPONSES ───────────────────────────────
test("Scenario 10: Rapid duplicate responses are not double-counted", () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Interviewer",
      text: "What is the time complexity of quicksort?",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Average O(N log N) and worst case O(N^2).",
      timestampSeconds: 15,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Average O(N log N) and worst case O(N^2).", // Duplicate network packet retry
      timestampSeconds: 16,
    },
  ];

  const mappings = QuestionAnswerMappingService.mapTranscript(history);
  // Both candidate turns belong to the same question prompt
  assert.equal(mappings.length, 1);
  assert.equal(mappings[0].candidateResponses.length, 2);
  assert.equal(mappings[0].candidateResponses[1].isDuplicate, true);
});

// ── SCENARIO 11: EVIDENCE SUFFICIENCY GATE DETERMINISM ───────────────────────
test("Scenario 11: Evidence sufficiency gate applies deterministically", () => {
  const emptyMappings = [];
  const emptyResult = EvidenceSufficiencyGate.evaluateSufficiency(emptyMappings);
  assert.equal(emptyResult.gateStatus, "INSUFFICIENT_EVIDENCE");
  assert.equal(emptyResult.allowCompositeScore, false);
  assert.equal(emptyResult.compositeScore, null);

  // Mappings with only mode changes
  const modeChangeMappings = [
    {
      questionId: "q-1",
      questionText: "Tell me about your background",
      questionLifecycle: { state: "RESPONSE_EVALUATED" },
      candidateResponses: [
        {
          text: "Can we switch to live coding?",
          timestampSeconds: 10,
          intent: "ASSESSMENT_MODE_CHANGE",
          isTechnicalEvidence: false,
        },
      ],
      isEvaluated: false,
    },
  ];

  const modeResult = EvidenceSufficiencyGate.evaluateSufficiency(modeChangeMappings);
  assert.equal(modeResult.gateStatus, "INSUFFICIENT_EVIDENCE");
  assert.equal(modeResult.allowCompositeScore, false);
  assert.equal(modeResult.compositeScore, null);
});

// ── SCENARIO 12: TELEMETRY ONLY (PERFECT ADHERENCE BUT NO TECHNICAL EVIDENCE) ─
test("Scenario 12: High proctoring adherence cannot inflate technical score when evidence is missing", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Interviewer",
      text: "Implement an inverted index in C++.",
      timestampSeconds: 5,
    },
  ];

  const perfectTelemetry = {
    adherenceScore: 100,
    tabSwitches: 0,
    fullscreenExits: 0,
    pastesRecorded: 0,
    cameraAnomalies: 0,
    riskTier: "LOW",
    overallFlag: "NORMAL",
  };

  const report = await EvaluationService.generateReport("C++ Engineer", history, [], undefined, { integritySummary: perfectTelemetry });

  // Telemetry must be preserved
  assert.equal(report.integrityAudit?.adherenceScore, 100);
  assert.equal(report.integrityAudit?.riskTier, "LOW");

  // BUT technical composite score MUST STILL BE NULL!
  assert.equal(report.overallScore, null);
  assert.equal(report.evidenceSufficiency?.gateStatus, "INSUFFICIENT_EVIDENCE");
});

// ── SCENARIO 13: CAMERA UNAVAILABLE / DISABLED ────────────────────────────────
test("Scenario 13: Camera unavailable is marked NOT_COLLECTED, not cheating", async () => {
  const cameraDisabledTelemetry = {
    adherenceScore: 95,
    tabSwitches: 0,
    fullscreenExits: 0,
    pastesRecorded: 0,
    cameraAnomalies: 0,
    visionProctoringState: "NOT_COLLECTED",
    riskTier: "LOW",
    overallFlag: "NORMAL",
  };

  const report = await EvaluationService.generateReport("Software Engineer", [], [], undefined, { integritySummary: cameraDisabledTelemetry });

  assert.equal(report.integrityAudit?.visionProctoringState, "NOT_COLLECTED");
  assert.notEqual(report.integrityAudit?.overallFlag, "POLICY_BREACH");
});

// ── SCENARIO 14: COMPLETE VALID TECHNICAL INTERVIEW ──────────────────────────
test("Scenario 14: Complete valid technical interview produces evidence-grounded composite score", async () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How do you design a high-throughput notification service that handles millions of messages?",
      timestampSeconds: 10,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "First, I break down the problem into three components: the ingestion API, an asynchronous message queue, and delivery workers. For storage, I use a partitioned database with indexes on user_id to bound query latency. Second, we face a major trade-off between strict message ordering versus throughput. We choose eventual consistency with idempotent worker processing using deduplication keys in Redis cache. For edge cases like null payloads or downstream timeouts, we implement exponential backoff retry and route persistent failures to a dead-letter queue. The algorithmic efficiency of message fanout is O(N) where N is subscriber count, bounded by bulk memory batching. For reliability, we configure a circuit breaker to prevent cascading failures if an SMS gateway experiences an outage.",
      timestampSeconds: 55,
    },
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Excellent. Let's see your implementation of a deduplication worker in Python.",
      timestampSeconds: 70,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Here is the implementation with Redis SETNX key expiration to guarantee atomic exactly-once processing.",
      timestampSeconds: 110,
    },
  ];

  const codeArtifacts = [
    {
      code: "def process_message(msg_id, payload):\n    if redis.set(f'lock:{msg_id}', 1, nx=True, ex=300):\n        return deliver(payload)\n    return False\n",
      language: "python",
      testResults: [
        { testName: "test_deduplication", passed: true },
        { testName: "test_atomic_lock", passed: true },
      ],
    },
  ];

  const report = await EvaluationService.generateReport("Staff Backend Engineer", history, [], codeArtifacts);

  // Must have sufficient evidence
  assert.equal(report.evidenceSufficiency?.gateStatus, "SUFFICIENT_EVIDENCE");
  assert.ok(report.overallScore !== null && (report.overallScore ?? 0) >= 70);
  assert.ok(report.rubricScores?.overallScore !== null);

  // Rubric dimensions have citations
  assert.ok((report.rubricScores?.technicalCorrectness.evidenceQuotes.length ?? 0) > 0);
  assert.ok((report.rubricScores?.problemDecomposition.evidenceQuotes.length ?? 0) > 0);
  assert.ok((report.rubricScores?.architecturalTradeoffs.evidenceQuotes.length ?? 0) > 0);
});
