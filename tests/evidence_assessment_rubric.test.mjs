import { test } from "node:test";
import assert from "node:assert/strict";
import { EvaluationService } from "../src/lib/services/evaluationService.ts";

test("EvaluationService: Rubric v2.1 with High-Competency Candidate Responses", () => {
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
  ];

  const claims = [
    { claimText: "Scaled notification service to 10M daily events", status: "VERIFIED", evidenceNotes: "Candidate explained queuing and partitioning" },
  ];

  const report = EvaluationService.generateReport("Senior Backend Engineer", history, claims);

  assert.ok(report.rubricScores, "Rubric scores must be generated");
  const rubric = report.rubricScores;

  // Check 7 dimensions
  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.technicalCorrectness.status));
  assert.ok(rubric.technicalCorrectness.score >= 60, "Technical correctness score should be >= 60");
  assert.ok(rubric.technicalCorrectness.evidenceQuotes.length > 0, "Technical correctness must cite evidence quotes");

  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.problemDecomposition.status));
  assert.ok(rubric.problemDecomposition.evidenceQuotes.length > 0, "Problem decomposition must cite evidence quotes");

  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.edgeCaseHandling.status));
  assert.ok(rubric.edgeCaseHandling.evidenceQuotes.length > 0, "Edge case handling must cite evidence quotes");

  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.algorithmicEfficiency.status));
  assert.ok(rubric.algorithmicEfficiency.evidenceQuotes.length > 0, "Algorithmic efficiency must cite evidence quotes");

  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.architecturalTradeoffs.status));
  assert.ok(rubric.architecturalTradeoffs.evidenceQuotes.length > 0, "Architectural trade-offs must cite evidence quotes");

  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.reliabilityAndSecurity.status));
  assert.ok(rubric.reliabilityAndSecurity.evidenceQuotes.length > 0, "Reliability & security must cite evidence quotes");

  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(rubric.communicationClarity.status));
  assert.ok(rubric.communicationClarity.score >= 70, "Communication clarity score should be >= 70");

  assert.ok(rubric.overallScore >= 65, "Composite rubric score should be >= 65");
  assert.ok(report.questionBreakdown.length > 0, "Question breakdown should exist");
});

test("EvaluationService: Sparse Answers Produce INSUFFICIENT_EVIDENCE Fallback", () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "Can you explain how you would design a scalable URL shortener?",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "Yes, I use a database.",
      timestampSeconds: 15,
    },
  ];

  const report = EvaluationService.generateReport("Systems Engineer", history, []);

  assert.ok(report.rubricScores, "Rubric scores must be generated");
  const rubric = report.rubricScores;

  // With fewer than 20 words and no architectural keywords:
  assert.equal(rubric.communicationClarity.status, "INSUFFICIENT_EVIDENCE");
  assert.equal(rubric.communicationClarity.score, null);

  assert.equal(rubric.architecturalTradeoffs.status, "INSUFFICIENT_EVIDENCE");
  assert.equal(rubric.architecturalTradeoffs.score, null);

  assert.equal(rubric.edgeCaseHandling.status, "INSUFFICIENT_EVIDENCE");
  assert.equal(rubric.edgeCaseHandling.score, null);
});

test("EvaluationService: Ingests Code Execution Artifacts and Test Results", () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Implement an LRU Cache with O(1) get and put operations.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "I built the LRU cache combining a doubly linked list with a hash map for O(1) lookups and updates.",
      timestampSeconds: 45,
    },
  ];

  const codeArtifacts = [
    {
      code: "class LRUCache:\n    def __init__(self, cap):\n        self.cap = cap\n",
      language: "python",
      testResults: [
        { testName: "test_basic_put_get", passed: true },
        { testName: "test_eviction_on_capacity", passed: true },
        { testName: "test_update_existing_key", passed: true },
        { testName: "test_boundary_conditions", passed: true },
      ],
    },
  ];

  const report = EvaluationService.generateReport("Software Engineer", history, [], codeArtifacts);

  assert.ok(report.rubricScores);
  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(report.rubricScores.technicalCorrectness.status));
  assert.ok(report.rubricScores.technicalCorrectness.score >= 80, "Technical correctness with 4/4 passing tests should score high");
  assert.match(report.rubricScores.technicalCorrectness.rationale, /4 test cases/);

  // Technical evidence should reflect verified sandbox test execution
  const codeEvidence = report.technicalEvidence.find((e) => e.competency.includes("Verified Code Implementation"));
  assert.ok(codeEvidence, "Must include sandbox code implementation evidence");
  assert.match(codeEvidence.evidenceQuote, /passing 4\/4 test cases/);
});

test("EvaluationService: Code Grading Failures Accurately Reflected in Scores", () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "Write a function to detect cycle in a linked list.",
      timestampSeconds: 10,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "I attempted to write a loop but had trouble with pointer movement.",
      timestampSeconds: 30,
    },
  ];

  const codeArtifacts = [
    {
      code: "def hasCycle(head):\n    return False\n",
      language: "python",
      testResults: [
        { testName: "test_cycle_present", passed: false },
        { testName: "test_large_cycle", passed: false },
        { testName: "test_empty_list", passed: true },
      ],
    },
  ];

  const report = EvaluationService.generateReport("Software Engineer", history, [], codeArtifacts);
  assert.ok(report.rubricScores);
  assert.ok(["DEMONSTRATED", "ASSESSED"].includes(report.rubricScores.technicalCorrectness.status));
  // 1 of 3 passed = 33% pass rate -> score around 67
  assert.ok(report.rubricScores.technicalCorrectness.score <= 70, "Failing test cases must lower score");
  assert.match(report.rubricScores.technicalCorrectness.rationale, /33% passing/);
});

test("EvaluationService: Resilient to Completely Empty History", () => {
  const report = EvaluationService.generateReport("Junior Engineer", [], []);
  assert.ok(report.overallSummary, "Report must be generated even if history is empty");
  assert.ok(report.rubricScores, "Rubric scores must exist");
  assert.ok(["INSUFFICIENT_EVIDENCE", "NOT_ASSESSED"].includes(report.rubricScores.communicationClarity.status));
  assert.equal(report.rubricScores.communicationClarity.score, null);
  assert.ok(["INSUFFICIENT_EVIDENCE", "NOT_ASSESSED"].includes(report.rubricScores.technicalCorrectness.status));
});

