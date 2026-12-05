/**
 * tests/ai_evaluation_rebuild.test.mjs
 *
 * Mandatory 13-Test Verification & Regression Suite for the Rebuilt AI-Powered
 * Interview Evaluation & Dynamic Scorecard Engine (Part 12).
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { EvaluationService } from "../src/lib/services/evaluationService.ts";
import { RubricBuilder } from "../src/lib/ai/rubricBuilder.ts";
import { AIEvaluationOrchestrator } from "../src/lib/ai/aiEvaluationOrchestrator.ts";
import { QuestionAnswerMappingService } from "../src/lib/services/questionAnswerMappingService.ts";

const ROOT = process.cwd();

test("TEST 1: Introduction-only interview immediately terminated -> INCOMPLETE & NO overall score (never 76/100)", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Please introduce yourself and explain your background.",
      timestampSeconds: 5,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Hello, I'm Dilip. I'm studying engineering in my 2nd year at Nallamala Reddy Engineering College.",
      timestampSeconds: 20,
    },
  ];

  const report = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_intro_only_1",
    role: "Software Engineer",
    interviewType: "TECHNICAL",
    history,
  });

  assert.equal(report.assessmentStatus, "INCOMPLETE_INSUFFICIENT_EVIDENCE");
  assert.equal(report.overallScore, null);
  assert.equal(report.rubricScores?.overallScore, null);
  assert.equal(report.rubricScores?.technicalCorrectness.status, "NOT_ASSESSED");
  assert.equal(report.rubricScores?.problemDecomposition.status, "NOT_ASSESSED");
  assert.notEqual(report.overallScore, 76);
  assert.match(report.overallSummary, /introductory response|did not collect sufficient/i);

  // Also test the longer 60+ word production incident reproduction
  const longIntro = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Welcome. To kick off our session for the AI Agent Developer role, tell me about your background.",
      timestampSeconds: 5,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Hello, my name is Dilip Chandra. I am pursuing my B.Tech in engineering at college and I am really passionate about learning new technologies and building software applications for users and happy to be here today for this interview session with you.",
      timestampSeconds: 30,
    },
  ];

  const longReport = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_intro_long",
    role: "AI Agent Developer",
    interviewType: "TECHNICAL",
    history: longIntro,
  });
  assert.equal(longReport.overallScore, null);
  assert.equal(longReport.assessmentStatus, "INCOMPLETE_INSUFFICIENT_EVIDENCE");
});

test("TEST 2: Candidate answers one theoretical technical question -> Only relevant criteria assessed or insufficient overall gate", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "How do PostgreSQL B-Tree indexes optimize range queries compared to hash indexes?",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "B-Tree indexes maintain keys in sorted order inside balanced pages so range scans traverse leaf pointers sequentially in O(log n + k), whereas hash indexes only support equality lookups.",
      timestampSeconds: 45,
    },
  ];

  const report = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_single_theory",
    role: "Backend Engineer",
    interviewType: "TECHNICAL",
    history,
    executeModelFn: async () => ({
      provider: "MockReasoning",
      model: "gpt-5.4",
      content: JSON.stringify({
        assessmentId: "test_single_theory",
        evaluationStatus: "PARTIAL",
        competencies: [
          {
            id: "api_and_database_design",
            name: "API Design & Database Knowledge",
            status: "ASSESSED",
            rating: 4,
            weight: 20,
            confidence: "MEDIUM",
            supportingQuestions: [
              "How do PostgreSQL B-Tree indexes optimize range queries compared to hash indexes?",
            ],
            evidence: [
              {
                questionId: "q_1",
                responseId: "resp_1_1",
                quote: "B-Tree indexes maintain keys in sorted order inside balanced pages",
              },
            ],
            reasoning: "Accurate B-Tree vs Hash distinction.",
            knowledgeGaps: [],
            recommendations: [],
          },
          {
            id: "programming_fundamentals",
            name: "Programming Fundamentals & Code Quality",
            status: "NOT_ASSESSED",
            rating: null,
            weight: 40,
            confidence: "LOW",
            supportingQuestions: [],
            evidence: [],
            reasoning: "Not probed.",
            knowledgeGaps: [],
            recommendations: [],
          },
          {
            id: "scalability_architecture",
            name: "Scalability & Architecture Trade-Offs",
            status: "NOT_ASSESSED",
            rating: null,
            weight: 40,
            confidence: "LOW",
            supportingQuestions: [],
            evidence: [],
            reasoning: "Not probed.",
            knowledgeGaps: [],
            recommendations: [],
          },
        ],
        strengths: ["PostgreSQL B-Tree range scan knowledge"],
        knowledgeGaps: [],
        recommendations: ["Complete remaining interview sections"],
        limitations: ["Only one theoretical question answered"],
        executiveSummary: "Single theoretical question assessed; overall score suppressed due to limited coverage.",
      }),
    }),
  });

  // Single question (< 50% rubric weight coverage) cannot produce a full composite score
  assert.equal(report.overallScore, null);
  assert.equal(
    report.competenciesDetailed?.find((c) => c.id === "api_and_database_design")?.status,
    "ASSESSED"
  );
  assert.equal(
    report.competenciesDetailed?.find((c) => c.id === "programming_fundamentals")?.status,
    "NOT_ASSESSED"
  );
});

test("TEST 3: Complete technical interview evaluated via primary AI model produces grounded competency scores", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How do you guarantee idempotent Stripe webhook processing under concurrent retries?",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "We extract the event ID as an idempotency key in Redis using SET NX EX 300 backed by a unique constraint inside our PostgreSQL payment ledger table.",
      timestampSeconds: 45,
    },
    {
      questionId: "q_2",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "What happens if Redis fails over mid-flight and a retry hits a replica?",
      timestampSeconds: 60,
    },
    {
      responseId: "resp_2_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Because PostgreSQL holds a unique index on stripe_event_id inside an ACID transaction, duplicate delivery raises error 23505 and returns 200 idempotently with zero double billing.",
      timestampSeconds: 100,
    },
  ];

  const mockAIExecutor = async () => ({
    provider: "MockGemini",
    model: "gemini-3.5-flash",
    content: JSON.stringify({
      assessmentId: "test_complete_tech",
      evaluationStatus: "COMPLETED",
      competencies: [
        {
          id: "programming_fundamentals",
          name: "Programming Fundamentals & Code Quality",
          status: "NOT_ASSESSED",
          rating: null,
          weight: 17,
          confidence: "LOW",
          supportingQuestions: [],
          evidence: [],
          reasoning: "No direct code exercise was administered in this voice-only interview.",
          knowledgeGaps: [],
          recommendations: [],
        },
        {
          id: "problem_solving_algorithms",
          name: "Problem Solving & Algorithmic Reasoning",
          status: "ASSESSED",
          rating: 4,
          weight: 17,
          confidence: "HIGH",
          supportingQuestions: ["How do you guarantee idempotent Stripe webhook processing under concurrent retries?"],
          evidence: [
            {
              questionId: "q_1",
              responseId: "resp_1_1",
              quote: "idempotency key in Redis using SET NX EX 300",
            },
          ],
          reasoning: "Solid lock leasing combined with DB uniqueness guarantee.",
          knowledgeGaps: [],
          recommendations: [],
        },
        {
          id: "api_and_database_design",
          name: "API Design & Database Knowledge",
          status: "ASSESSED",
          rating: 5,
          weight: 17,
          confidence: "HIGH",
          supportingQuestions: ["What happens if Redis fails over mid-flight and a retry hits a replica?"],
          evidence: [
            {
              questionId: "q_2",
              responseId: "resp_2_1",
              quote: "unique index on stripe_event_id inside an ACID transaction, duplicate delivery raises error 23505",
            },
          ],
          reasoning: "Precise Postgres error-code level transactional safety.",
          knowledgeGaps: [],
          recommendations: [],
        },
        {
          id: "debugging_and_testing",
          name: "Debugging, Error Handling & Testing",
          status: "NOT_ASSESSED",
          rating: null,
          weight: 17,
          confidence: "LOW",
          supportingQuestions: [],
          evidence: [],
          reasoning: "Testing mechanics not probed.",
          knowledgeGaps: [],
          recommendations: [],
        },
        {
          id: "scalability_architecture",
          name: "Scalability & Architecture Trade-Offs",
          status: "ASSESSED",
          rating: 4,
          weight: 16,
          confidence: "MEDIUM",
          supportingQuestions: ["What happens if Redis fails over mid-flight and a retry hits a replica?"],
          evidence: [
            {
              questionId: "q_2",
              responseId: "resp_2_1",
              quote: "returns 200 idempotently with zero double billing",
            },
          ],
          reasoning: "Explained Redis cache fallback to DB durability.",
          knowledgeGaps: [],
          recommendations: [],
        },
        {
          id: "technical_communication",
          name: "Communication of Technical Decisions",
          status: "ASSESSED",
          rating: 4,
          weight: 16,
          confidence: "HIGH",
          supportingQuestions: ["How do you guarantee idempotent Stripe webhook processing under concurrent retries?"],
          evidence: [
            {
              questionId: "q_1",
              responseId: "resp_1_1",
              quote: "backed by a unique constraint inside our PostgreSQL payment ledger table",
            },
          ],
          reasoning: "Clear, direct technical explanation.",
          knowledgeGaps: [],
          recommendations: [],
        },
      ],
      strengths: ["Strong database idempotency and Redis SET NX architecture"],
      knowledgeGaps: [],
      recommendations: ["Add automated chaos testing for Redis failover windows"],
      limitations: [],
      executiveSummary:
        "Candidate demonstrated strong backend transactional and idempotency engineering backed by verbatim PostgreSQL and Redis reasoning.",
    }),
  });

  const report = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_complete_tech",
    role: "Software Engineer",
    interviewType: "TECHNICAL",
    history,
    executeModelFn: mockAIExecutor,
  });

  assert.equal(report.evaluationSource, "AI_PRIMARY");
  assert.equal(report.fallbackActivated, false);
  // Assessed weights sum = 17+17+16+16 = 66% >= 50%, ratings = 4, 5, 4, 4 -> ~85/100
  assert.ok(typeof report.overallScore === "number" && report.overallScore >= 80);
  assert.equal(
    report.competenciesDetailed?.find((c) => c.id === "programming_fundamentals")?.status,
    "NOT_ASSESSED"
  );
});

test("TEST 4: Coding assessment with failing test cases evaluated against actual execution output", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "Implement rate limiting with token bucket refill and concurrency safety.",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "I wrote the initial class structure though mutex locking and token refill math still fail unit tests.",
      timestampSeconds: 60,
    },
  ];

  const codeArtifacts = [
    {
      code: "class Limiter:\n  def allow(self):\n    return True",
      language: "python",
      testResults: [
        { testName: "test_single", passed: true },
        { testName: "test_burst", passed: false },
        { testName: "test_race", passed: false },
        { testName: "test_refill", passed: false },
      ],
    },
  ];

  const report = await EvaluationService.generateReport("Backend Engineer", history, [], codeArtifacts, undefined, {
    interviewType: "CODING",
    isFallback: true,
  });

  assert.ok((report.rubricScores?.technicalCorrectness.score ?? 100) <= 40);
  assert.ok((report.overallScore ?? 100) <= 55);
});

test("TEST 5: Confident but technically incorrect answer identified by AI model (low rating)", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Does TCP guarantee message framing boundaries at the application layer?",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Yes, obviously TCP sends discrete JSON packets sequentially so every recv() call on the server always receives one complete JSON object without buffering or framing logic.",
      timestampSeconds: 45,
    },
    {
      questionId: "q_2",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "What is B-Tree page split latency?",
      timestampSeconds: 55,
    },
    {
      responseId: "resp_2_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Hash tables are always O(1) for SQL range scans between timestamps so PostgreSQL disables B-Trees completely in production databases.",
      timestampSeconds: 90,
    },
  ];

  const report = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_confident_wrong",
    role: "Software Engineer",
    history,
    executeModelFn: async () => ({
      provider: "MockReasoning",
      model: "gpt-5.4",
      content: JSON.stringify({
        assessmentId: "test_confident_wrong",
        evaluationStatus: "COMPLETED",
        competencies: [
          {
            id: "api_and_database_design",
            name: "API Design & Database Knowledge",
            status: "ASSESSED",
            rating: 1,
            weight: 50,
            confidence: "HIGH",
            supportingQuestions: ["Does TCP guarantee message framing boundaries at the application layer?"],
            evidence: [
              {
                questionId: "q_1",
                responseId: "resp_1_1",
                quote: "every recv() call on the server always receives one complete JSON object without buffering or framing",
              },
              {
                questionId: "q_2",
                responseId: "resp_2_1",
                quote: "Hash tables are always O(1) for SQL range scans",
              },
            ],
            reasoning: "Candidate spoke confidently but made two fundamental technical errors: TCP is a byte stream (not frame-delimited), and hash indexes do not support SQL range scans.",
            knowledgeGaps: ["TCP byte-stream semantics", "B-Tree vs Hash indexing capabilities"],
            recommendations: ["Implement length-prefixed framing over TCP sockets"],
          },
          {
            id: "technical_communication",
            name: "Communication of Technical Decisions",
            status: "ASSESSED",
            rating: 2,
            weight: 50,
            confidence: "MEDIUM",
            supportingQuestions: ["What is B-Tree page split latency?"],
            evidence: [
              {
                questionId: "q_2",
                responseId: "resp_2_1",
                quote: "PostgreSQL disables B-Trees completely in production databases",
              },
            ],
            reasoning: "Fluent delivery but factually inaccurate claims.",
            knowledgeGaps: [],
            recommendations: [],
          },
        ],
        strengths: [],
        knowledgeGaps: ["Confused TCP stream framing and database B-Tree range scan behavior"],
        recommendations: ["Study TCP stream framing and Postgres index internals"],
        limitations: [],
        executiveSummary: "Candidate expressed confident statements containing fundamental misconceptions about TCP framing and SQL B-Tree indexes.",
      }),
    }),
  });

  // Rating 1 (20%) & 2 (40%) weighted 50/50 => 30/100!
  assert.equal(report.overallScore, 30);
  assert.match(report.overallSummary, /misconceptions|inaccurate|incorrect|errors/i);
});

test("TEST 6: Short but technically correct answer scored fairly without brevity penalty", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "How does consistent hashing reduce key movement during node scaling?",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Hashing nodes and keys onto a ring with virtual vnodes limits key remapping to only K/N keys on average instead of full rehashing.",
      timestampSeconds: 30,
    },
    {
      questionId: "q_2",
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "How does Raft prevent split-brain writes?",
      timestampSeconds: 40,
    },
    {
      responseId: "resp_2_1",
      role: "candidate",
      speaker: "Candidate",
      text: "A leader must gather a strict majority quorum (N/2 + 1) acknowledgments before committing terms to the log.",
      timestampSeconds: 58,
    },
  ];

  const report = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_concise_correct",
    role: "Backend Engineer",
    history,
    executeModelFn: async () => ({
      provider: "MockReasoning",
      model: "claude-sonnet-5",
      content: JSON.stringify({
        assessmentId: "test_concise_correct",
        evaluationStatus: "COMPLETED",
        competencies: [
          {
            id: "scalability_architecture",
            name: "Scalability & Architecture Trade-Offs",
            status: "ASSESSED",
            rating: 5,
            weight: 50,
            confidence: "HIGH",
            supportingQuestions: ["How does consistent hashing reduce key movement during node scaling?"],
            evidence: [
              {
                questionId: "q_1",
                responseId: "resp_1_1",
                quote: "ring with virtual vnodes limits key remapping to only K/N keys",
              },
            ],
            reasoning: "Exact algorithmic and distributed correctness despite concise phrasing.",
            knowledgeGaps: [],
            recommendations: [],
          },
          {
            id: "problem_solving_algorithms",
            name: "Problem Solving & Algorithmic Reasoning",
            status: "ASSESSED",
            rating: 5,
            weight: 50,
            confidence: "HIGH",
            supportingQuestions: ["How does Raft prevent split-brain writes?"],
            evidence: [
              {
                questionId: "q_2",
                responseId: "resp_2_1",
                quote: "strict majority quorum (N/2 + 1) acknowledgments before committing",
              },
            ],
            reasoning: "Exact quorum math stated concisely.",
            knowledgeGaps: [],
            recommendations: [],
          },
        ],
        strengths: ["Precise K/N consistent hashing and Raft quorum explanations"],
        knowledgeGaps: [],
        recommendations: [],
        limitations: [],
        executiveSummary: "Concise yet highly accurate answers demonstrating strong distributed systems mastery.",
      }),
    }),
  });

  assert.equal(report.overallScore, 100);
});

test("TEST 7: Skipped questions stay accurately marked as SKIPPED/zero in denominator (no inflation)", () => {
  const res = RubricBuilder.computeFairScore({
    competencies: [
      {
        id: "api",
        name: "API Design",
        status: "ASSESSED",
        rating: 4,
        scoreOutOf100: 80,
        weight: 50,
        confidence: "HIGH",
        supportingQuestions: ["Q1"],
        evidence: [{ questionId: "q_1", responseId: "resp_1_1", quote: "REST endpoints" }],
        reasoning: "Good",
        knowledgeGaps: [],
        recommendations: [],
      },
      {
        id: "db",
        name: "Database Knowledge",
        status: "SKIPPED",
        rating: 0,
        scoreOutOf100: 0,
        weight: 50,
        confidence: "HIGH",
        supportingQuestions: ["Q2"],
        evidence: [],
        reasoning: "Candidate skipped database indexing question.",
        knowledgeGaps: ["Database indexing"],
        recommendations: [],
      },
    ],
    minCoveragePct: 50,
    minAssessedCount: 1,
  });

  // Fair score must include asked skipped weight in denominator: (4/5 * 50) / (50 + 50) = 40/100 (NOT 80!)
  assert.equal(res.overallScore, 40);
  assert.equal(res.skippedOrFailedCount, 1);
});

test("TEST 8: Fabricated AI quotations or invalid IDs are rejected by server validator", async () => {
  const bundle = {
    assessmentId: "test_fab",
    role: "Software Engineer",
    questions: [
      {
        questionId: "q_1",
        order: 1,
        questionText: "Explain Redis eviction policies.",
        answers: [
          {
            responseId: "resp_1_1",
            transcriptText: "We configure allkeys-lru eviction with maxmemory caps.",
            durationSeconds: 30,
          },
        ],
      },
    ],
  };

  const verification = AIEvaluationOrchestrator.verifyAIOutputAgainstBundle({
    bundle,
    criteria: RubricBuilder.buildRubric({ role: "Software Engineer" }).criteria,
    parsed: {
      assessmentId: "test_fab",
      evaluationStatus: "COMPLETED",
      scoreConfidence: "HIGH",
      competencies: [
        {
          id: "scalability_architecture",
          name: "Scalability & Architecture Trade-Offs",
          status: "ASSESSED",
          rating: 5,
          weight: 50,
          confidence: "HIGH",
          supportingQuestions: ["Explain Redis eviction policies."],
          evidence: [
            {
              questionId: "q_1",
              responseId: "resp_1_1",
              // Hallucinated quote NOT present in transcript!
              quote: "I engineered a custom C++ LSM engine handling 10M RPS at Netflix",
            },
          ],
          reasoning: "Fake quote",
          knowledgeGaps: [],
          recommendations: [],
        },
      ],
      strengths: [],
      knowledgeGaps: [],
      recommendations: [],
      limitations: [],
      executiveSummary: "Candidate built Netflix C++ database.",
    },
  });

  assert.equal(verification.valid, false);
  assert.ok(verification.issues.some((i) => /Fabricated or unverified quotation/i.test(i)));
});

test("TEST 9: Unavailable AI models trigger transparent labeled Rule-Based Fallback", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Explain caching trade-offs in your microservice.",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "We decompose caching using Redis cluster and PostgreSQL indexes, trading eventual consistency latency versus strict database write amplification under burst load.",
      timestampSeconds: 50,
    },
    {
      questionId: "q_2",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How do you isolate failures and timeouts?",
      timestampSeconds: 65,
    },
    {
      responseId: "resp_2_1",
      role: "candidate",
      speaker: "Candidate",
      text: "We enforce circuit breaker thresholds, idempotent retry keys, and connection timeout bounds to stop cascading failures.",
      timestampSeconds: 100,
    },
  ];

  const report = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_fallback_outage",
    role: "Backend Engineer",
    history,
    executeModelFn: async () => {
      throw new Error("All AI providers 503 unavailable");
    },
  });

  assert.equal(report.evaluationSource, "RULE_BASED_FALLBACK");
  assert.equal(report.fallbackActivated, true);
  assert.equal(report.fallbackLabel, "Rule-Based Evaluation — AI Evaluation Unavailable");
  assert.ok(typeof report.overallScore === "number");
});

test("TEST 10: Rule-based fallback with introduction-only interview returns INSUFFICIENT EVIDENCE & null score", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Marcus Vance",
      text: "Please introduce yourself and explain your background.",
      timestampSeconds: 5,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Hello, I'm Dilip. I'm studying engineering and excited to start.",
      timestampSeconds: 18,
    },
  ];

  const report = EvaluationService.generateReport("Software Engineer", history, [], undefined, undefined, {
    isFallback: true,
    fallbackReason: "Simulated AI outage",
  });

  assert.equal(report.evidenceSufficiency?.gateStatus, "INSUFFICIENT_EVIDENCE");
  assert.equal(report.overallScore, null);
  assert.equal(report.evaluationSource, "RULE_BASED_FALLBACK");
});

test("TEST 11: Behavioral-only interview assesses behavioral criteria cleanly without technical leakage", async () => {
  const { category, criteria } = RubricBuilder.buildRubric({
    role: "Software Engineer",
    interviewType: "BEHAVIORAL",
    hasCodingTask: false,
  });

  assert.equal(category, "BEHAVIORAL");
  assert.equal(criteria.reduce((s, c) => s + c.weight, 0), 100);
  assert.ok(criteria.some((c) => c.name.includes("Ownership")));
  assert.ok(!criteria.some((c) => /Coding Correctness/i.test(c.name)));
});

test("TEST 12: Identical completed interview evaluated twice stays reproducible & evidence-grounded", async () => {
  const history = [
    {
      questionId: "q_1",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Explain database indexing and connection pooling under load.",
      timestampSeconds: 10,
    },
    {
      responseId: "resp_1_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Composite B-Tree indexes aligned to equality-before-range columns minimize heap fetches while PgBouncer transaction pooling caps database worker memory overhead.",
      timestampSeconds: 55,
    },
    {
      questionId: "q_2",
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How do you prevent duplicate event processing in queues?",
      timestampSeconds: 65,
    },
    {
      responseId: "resp_2_1",
      role: "candidate",
      speaker: "Candidate",
      text: "Consumers persist processed event IDs idempotently inside the destination transaction boundary with circuit breaker protection against poison messages.",
      timestampSeconds: 110,
    },
  ];

  const deterministicMock = async () => ({
    provider: "MockDeterministic",
    model: "gpt-5.4",
    content: JSON.stringify({
      assessmentId: "test_repro",
      evaluationStatus: "COMPLETED",
      competencies: [
        {
          id: "api_and_database_design",
          name: "API Design & Database Knowledge",
          status: "ASSESSED",
          rating: 4,
          weight: 50,
          confidence: "HIGH",
          supportingQuestions: ["Explain database indexing and connection pooling under load."],
          evidence: [
            {
              questionId: "q_1",
              responseId: "resp_1_1",
              quote: "Composite B-Tree indexes aligned to equality-before-range columns",
            },
          ],
          reasoning: "Sound Postgres B-Tree & pooling depth.",
          knowledgeGaps: [],
          recommendations: [],
        },
        {
          id: "scalability_architecture",
          name: "Scalability & Architecture Trade-Offs",
          status: "ASSESSED",
          rating: 4,
          weight: 50,
          confidence: "HIGH",
          supportingQuestions: ["How do you prevent duplicate event processing in queues?"],
          evidence: [
            {
              questionId: "q_2",
              responseId: "resp_2_1",
              quote: "persist processed event IDs idempotently inside the destination transaction",
            },
          ],
          reasoning: "Solid idempotent consumer boundary.",
          knowledgeGaps: [],
          recommendations: [],
        },
      ],
      strengths: ["Database B-Tree and transactional idempotency"],
      knowledgeGaps: [],
      recommendations: [],
      limitations: [],
      executiveSummary: "Strong database and message processing engineering.",
    }),
  });

  const r1 = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_repro",
    role: "Backend Engineer",
    history,
    executeModelFn: deterministicMock,
  });
  const r2 = await EvaluationService.evaluateInterviewWithAI({
    assessmentId: "test_repro",
    role: "Backend Engineer",
    history,
    executeModelFn: deterministicMock,
  });

  assert.equal(r1.overallScore, r2.overallScore);
  assert.equal(r1.assessmentCoverage, r2.assessmentCoverage);
  assert.equal(r1.competenciesDetailed?.length, r2.competenciesDetailed?.length);
});

test("TEST 13: Unrelated candidates receive isolated evidence-based scores (no 76/100 or cross-contamination)", async () => {
  const strongCandidate = EvaluationService.generateReport("Backend Engineer", [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Design a distributed cache and fault-tolerant API.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "StrongCandidate",
      text: "We partition Redis shards using consistent hashing and Debezium CDC event queues on PostgreSQL, applying circuit breakers, failover replicas, idempotent keys, and caching invalidation trade-offs measuring P99 latency versus stale read probability.",
      timestampSeconds: 45,
    },
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "How do you verify algorithmic complexity and edge cases?",
      timestampSeconds: 55,
    },
    {
      role: "candidate",
      speaker: "StrongCandidate",
      text: "We enforce O(log n) binary search lookbacks, rate limit boundary tests, retry backoff exception paths, and zero null pointer dereferences.",
      timestampSeconds: 95,
    },
  ], []);

  const weakIntroCandidate = EvaluationService.generateReport("Backend Engineer", [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Please introduce yourself and explain your background.",
      timestampSeconds: 5,
    },
    {
      role: "candidate",
      speaker: "WeakIntroCandidate",
      text: "Hello, I'm a college student studying computer science.",
      timestampSeconds: 20,
    },
  ], []);

  assert.ok(typeof strongCandidate.overallScore === "number" && strongCandidate.overallScore >= 60);
  assert.equal(weakIntroCandidate.overallScore, null);
  assert.notEqual(strongCandidate.overallScore, weakIntroCandidate.overallScore);

  // Confirm Founder Analytics dashboard & complete route exist cleanly
  const completeSrc = fs.readFileSync(path.join(ROOT, "src/app/api/interviews/[id]/complete/route.ts"), "utf8");
  const adminSrc = fs.readFileSync(path.join(ROOT, "src/app/admin/page.tsx"), "utf8");
  assert.match(completeSrc, /evaluateInterviewWithAI/);
  assert.match(adminSrc, /Evaluation Quality/);
});
