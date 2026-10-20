import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { EntitlementService } from "../src/lib/services/entitlementService.ts";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import { FollowUpEngine } from "../src/lib/services/followUpEngine.ts";
import { EvaluationService } from "../src/lib/services/evaluationService.ts";
import { db } from "../src/lib/db.ts";

test("User Feedback & Audit Teardown Regression Fixes", async (t) => {
  await t.test("1. Unstarted Scheduled Session: Reusable and does not burn credits or lock device", async () => {
    const userId = `usr_unstarted_${crypto.randomBytes(6).toString("hex")}`;
    const installationId = `inst_unstarted_${crypto.randomBytes(8).toString("hex")}`;

    try {
      await db.user.create({
        data: {
          id: userId,
          email: `${userId}@test.com`,
          name: "Unstarted Session Candidate",
          passwordHash: "hash123",
        },
      }).catch(() => {});

      // Create an unstarted SCHEDULED interview (e.g. user backed out at camera check)
      const scheduledInterview = await db.interview.create({
        data: {
          userId,
          title: "AI Technical Interview with Elena",
          role: "Full Stack Engineer",
          status: "SCHEDULED",
          blueprint: JSON.stringify({ role: "Full Stack Engineer" }),
        },
      });

      // Verify access status: Recognizes scheduled session and grants RESUME access
      const status = await EntitlementService.getInterviewAccessStatus(userId, installationId);
      assert.equal(status.canStartInterview, true);
      assert.equal(status.accessType, "RESUME");
      assert.equal(status.activeInterviewId, scheduledInterview.id);
      assert.equal(status.isDeviceLimit, false);
      assert.equal(status.deviceTrialAlreadyUsed, false);
      assert.match(status.headline, /Interview Session Ready/i);
      assert.match(status.ctaLabel, /Enter Interview Room/i);

      // Clean up
      await db.interview.delete({ where: { id: scheduledInterview.id } });
    } finally {
      await db.user.delete({ where: { id: userId } }).catch(() => {});
    }
  });

  await t.test("2. Conversational Understanding: Recognizes admissions of ignorance as knowledge_gap", async () => {
    const ignorantUtterances = [
      "I honestly don't know how chunking or embeddings work under the hood",
      "I haven't used vector search or embeddings in production before",
      "I'm not sure about how that's implemented",
      "I have no experience with distributed consensus algorithms",
      "Never worked with Kafka partitions before",
    ];

    for (const utterance of ignorantUtterances) {
      const result = await ConversationUnderstandingService.understandUtterance({
        candidateTranscript: utterance,
        currentQuestion: "How do chunking strategies and embedding models impact retrieval quality in your vector database?",
      });
      assert.equal(result.intent, "knowledge_gap", `Expected "${utterance}" to be detected as knowledge_gap`);
    }
  });

  await t.test("3. Interview Strategy Engine: Pivots or scaffolds when candidate admits knowledge gap", () => {
    const step = InterviewStrategyEngine.decideNextStep(
      {
        intent: "knowledge_gap",
        meaning: "Candidate does not know",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: true,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      },
      "How does chunking work in your vector pipeline?",
      1,
      600
    );
    assert.equal(step.action, "SCAFFOLD_OR_PIVOT");
    assert.match(step.directive, /transparency|hint|pivot/i);
    assert.match(step.directive, /NEVER repeat the same question/i);
  });

  await t.test("4. Follow-Up Engine: Anti-repetition and graceful domain pivot", () => {
    const question1 = "In your retrieval pipeline, how do you handle chunking and embedding generation?";
    const answer1 = "I don't know how chunking works or what embeddings are.";

    const eval1 = FollowUpEngine.evaluateAnswer(question1, answer1, []);
    assert.equal(eval1.depth, "shallow");
    assert.equal(eval1.correctness, "incomplete");

    // Turn 1: Offers high-level scaffold / first-principles hint
    const followUp1 = FollowUpEngine.generateFollowUp(
      question1,
      answer1,
      eval1,
      "ADAPTIVE",
      "PROFESSIONAL",
      [],
      []
    );
    assert.equal(followUp1.objective, "scaffold_high_level_concept");
    assert.equal(followUp1.difficulty, "EASY");
    assert.match(followUp1.followUpQuestion, /first principles|breaking up large texts/i);

    // Turn 2: If candidate admits ignorance again on chunking / RAG, system PIVOTS to data architecture
    const history = [
      { question: question1, answer: answer1 },
      { question: followUp1.followUpQuestion, answer: "I really have no experience with text splitting or search either." },
    ];
    const followUp2 = FollowUpEngine.generateFollowUp(
      followUp1.followUpQuestion,
      "I really have no experience with text splitting or search either.",
      eval1,
      "ADAPTIVE",
      "PROFESSIONAL",
      [],
      history
    );
    assert.equal(followUp2.objective, "pivot_to_database_and_indexing");
    assert.equal(followUp2.difficulty, "EASY");
    assert.match(followUp2.followUpQuestion, /pivot to your data architecture/i);
    // Crucially: Did NOT repeat the same chunking question
    assert.equal(followUp2.followUpQuestion.toLowerCase().includes("retrieval pipeline"), false);
  });

  await t.test("5. Evaluation Service: Calibrated score and transcript-grounded gaps for struggling candidates", async () => {
    const transcript = [
      {
        role: "interviewer",
        speaker: "Elena Rostova",
        text: "Tell me about how you built the vector search pipeline and your chunking strategy.",
        timestampSeconds: 5,
      },
      {
        role: "candidate",
        speaker: "Candidate",
        text: "I honestly don't know how chunking and embeddings work under the hood, I just used a template.",
        timestampSeconds: 15,
      },
      {
        role: "interviewer",
        speaker: "Elena Rostova",
        text: "Understood, and I appreciate your transparency. How did you structure your relational database tables and indexes?",
        timestampSeconds: 30,
      },
      {
        role: "candidate",
        speaker: "Candidate",
        text: "I haven't used indexing or schema optimization either.",
        timestampSeconds: 45,
      },
    ];

    const report = EvaluationService.generateReport(
      "Full Stack Engineer",
      transcript,
      []
    );

    // Score must be accurately calibrated to developing range (40–55), NOT inflated to 77 ("strong competence")
    const score = report.rubricScores?.overallScore;
    assert.ok(
      typeof score === "number" && score <= 55,
      `Expected calibrated overall score <= 55 for admitted gaps, got ${score}`
    );
    assert.match(report.overallSummary, /foundational|developing|gaps/i);

    // Gaps must be dynamically grounded in transcript, NOT generic fallback templates
    const gapsText = (report.gaps || []).map(g => `${g.area} ${g.description}`).join(" ");
    assert.match(gapsText, /chunking|embeddings|indexing|relational/i);
    assert.equal(gapsText.includes("Disaster Recovery & Failure Resilience"), false);
    assert.equal(gapsText.includes("Quantitative Benchmarking"), false);
  });

  await t.test("6. Coding Arena: Provides clean starter template without pre-solved answers", () => {
    const editorFile = fs.readFileSync(path.resolve("src/components/coding/CodeEditorPane.tsx"), "utf-8");
    assert.match(editorFile, /TODO: Implement your solution here/i);
    // Ensure Two Sum solution is NOT pre-solved
    assert.equal(editorFile.includes("seen = {}"), false);
    assert.equal(editorFile.includes("return [seen[complement], i]"), false);
    assert.equal(editorFile.includes("const seen = new Map()"), false);
  });

  await t.test("7. Whiteboard Canvas: Defaults to clean canvas with 0 pre-populated nodes", () => {
    const canvasFile = fs.readFileSync(path.resolve("src/components/whiteboard/SystemDesignCanvas.tsx"), "utf-8");
    assert.match(canvasFile, /const DEFAULT_NODES: WhiteboardNode\[\] = \[\];/);
    assert.match(canvasFile, /const DEFAULT_EDGES: WhiteboardEdge\[\] = \[\];/);
    assert.match(canvasFile, /nodes\.length === 0/);
  });
});
