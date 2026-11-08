import test from "node:test";
import assert from "node:assert/strict";
import { EvaluationService } from "../src/lib/services/evaluationService.ts";

test("EvaluationService: Evaluates project defense across levels 1-5 and separates integrity audit", () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Could you walk me through the high-level architecture of your Credit Card Fraud Detection system and what specific problem it addressed?",
      timestampSeconds: 10,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "The core problem was detecting highly imbalanced fraudulent credit transactions in real-time under a 50ms latency SLA for payment gateways.",
      timestampSeconds: 25,
    },
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "What technologies did you use, and how did you prevent bottlenecks under concurrent transaction bursts?",
      timestampSeconds: 45,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "We used Python and PostgreSQL with Redis as our fast cache. When handling bursts, the database connection pool was a bottleneck, so we partitioned Kafka queues to decouple the fraud scoring pipeline.",
      timestampSeconds: 70,
    },
    {
      role: "interviewer",
      speaker: "Elena Rostova",
      text: "Tell me about a nastiest bug or incident you personally debugged on this system.",
      timestampSeconds: 95,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "We had a critical race condition bug where cache invalidation failed during simultaneous payment retries, causing false positives. I diagnosed the root cause and fixed it using distributed Redis redlocks.",
      timestampSeconds: 125,
    },
  ];

  const projectContext = {
    project: {
      name: "Credit Card Fraud Detection",
      techStack: JSON.stringify(["Python", "PostgreSQL", "Redis", "Kafka", "Docker", "XGBoost"]),
      extractedDetails: JSON.stringify({
        technologies: ["Python", "PostgreSQL", "Redis", "Kafka", "Docker", "XGBoost"],
        candidateContribution: "Architected the streaming pipeline and fixed distributed locking issues.",
      }),
    },
    projectIntelligence: {
      projectTitle: "Credit Card Fraud Detection",
      category: "MACHINE_LEARNING_SYSTEMS",
      innovation: {
        noveltyLevel: "PRACTICAL_IMPROVEMENT",
      },
      technologies: ["Python", "PostgreSQL", "Redis", "Kafka", "Docker", "XGBoost"],
    },
    integritySummary: {
      fullscreenExits: 1,
      tabSwitches: 1,
      blurEvents: 2,
      pastesRecorded: 0,
      cameraAnomalies: 0,
      adherenceScore: 91,
      overallFlag: "NORMAL",
      events: [
        {
          timestamp: Date.now() - 60000,
          eventType: "FULLSCREEN_EXIT",
          durationMs: 3000,
          details: { reason: "Candidate exited fullscreen" },
        },
      ],
    },
  };

  const report = EvaluationService.generateReport("Senior ML Systems Engineer", history, [], undefined, projectContext);

  assert.ok(report.projectEvaluation, "Project evaluation should be generated");
  assert.equal(report.projectEvaluation.projectName, "Credit Card Fraud Detection");
  assert.ok(report.projectEvaluation.levelDemonstrated >= 3, "Candidate demonstrated level 3+ engineering depth");
  
  // Implementation stack verification: Python, PostgreSQL, Redis, Kafka were mentioned verbally
  assert.ok(report.projectEvaluation.implementation.verifiedStack.includes("Python"), "Python should be verified");
  assert.ok(report.projectEvaluation.implementation.verifiedStack.includes("PostgreSQL"), "PostgreSQL should be verified");
  assert.ok(report.projectEvaluation.implementation.verifiedStack.includes("Redis"), "Redis should be verified");
  assert.ok(report.projectEvaluation.implementation.verifiedStack.includes("Kafka"), "Kafka should be verified");
  
  // Unverified: XGBoost & Docker were never mentioned in the answers
  assert.ok(report.projectEvaluation.implementation.unverifiedClaims.includes("Docker"), "Docker should be unverified");
  assert.ok(report.projectEvaluation.implementation.unverifiedClaims.includes("XGBoost"), "XGBoost should be unverified");

  // Ownership & bug defense
  assert.ok(report.projectEvaluation.ownershipAndDefense.nastiestBugRecounted.includes("race condition") || report.projectEvaluation.ownershipAndDefense.nastiestBugRecounted.includes("bug"), "Incident recounting should be captured");

  // Integrity summary verification
  assert.ok(report.integrityAudit, "Integrity audit should be attached");
  assert.equal(report.integrityAudit.fullscreenExits, 1);
  assert.equal(report.integrityAudit.tabSwitches, 1);
  assert.equal(report.integrityAudit.adherenceScore, 91);
});

test("EvaluationService: Technical score invariant under integrity flags", () => {
  const history = [
    {
      role: "interviewer",
      speaker: "Elena",
      text: "How do you optimize database query latency?",
      timestampSeconds: 10,
    },
    {
      role: "candidate",
      speaker: "Candidate",
      text: "I optimize query latency by creating B-tree indices on filtered columns, using composite indices for multi-column predicates, caching read-heavy results in Redis with TTL invalidation, and analyzing EXPLAIN ANALYZE plans to eliminate sequential table scans.",
      timestampSeconds: 30,
    },
  ];

  // Report 1: 100% clean session
  const cleanReport = EvaluationService.generateReport("Backend Engineer", history, [], undefined, {
    integritySummary: { fullscreenExits: 0, tabSwitches: 0, blurEvents: 0, pastesRecorded: 0, adherenceScore: 100 },
  });

  // Report 2: Session with focus deviations
  const flaggedReport = EvaluationService.generateReport("Backend Engineer", history, [], undefined, {
    integritySummary: { fullscreenExits: 5, tabSwitches: 6, blurEvents: 8, pastesRecorded: 3, adherenceScore: 40 },
  });

  // Technical rubric score must be identical! (Scorecard independence invariant)
  assert.equal(
    cleanReport.rubricScores?.overallScore,
    flaggedReport.rubricScores?.overallScore,
    "Technical score must remain strictly independent of integrity telemetry"
  );
});
