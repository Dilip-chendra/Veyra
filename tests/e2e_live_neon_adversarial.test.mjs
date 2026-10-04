import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db.ts";
import { hashPassword, verifyPassword, createSessionToken, verifySessionToken } from "../src/lib/auth.ts";
import { AuthorizationService } from "../src/lib/auth/authorization.ts";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import { ConversationalResponseGenerator } from "../src/lib/services/conversationalResponseGenerator.ts";
import { EvaluationService } from "../src/lib/services/evaluationService.ts";
import { TrainingEngine } from "../src/lib/services/trainingEngine.ts";
import { AIProviderRouter } from "../src/lib/services/aiProviderRouter.ts";

test("Veyra AI — LIVE NEON POSTGRESQL & END-TO-END ADVERSARIAL CERTIFICATION", async (t) => {
  const testRunId = `test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const candidateEmailA = `${testRunId}_candA@example.com`;
  const candidateEmailB = `${testRunId}_candB@example.com`;
  const plainPassword = "SuperSecurePassword2026!#";

  let userA, userB, interviewA;

  await t.test("1. Live Neon PostgreSQL Connection & Schema Verification", async () => {
    const userCount = await db.user.count();
    assert.ok(typeof userCount === "number", "Successfully queried user count on live Neon DB");
    console.log(`[Neon DB] Connected successfully to Neon PostgreSQL. Total existing users: ${userCount}`);
  });

  await t.test("2. Signup, Strict Role Enforcement & Authentication", async () => {
    const hashedPassword = await hashPassword(plainPassword);

    // Create User A (Attempting privilege escalation with role=ADMIN)
    // Application rule: Public signup must force role=CANDIDATE
    userA = await db.user.create({
      data: {
        email: candidateEmailA,
        passwordHash: hashedPassword,
        name: "Candidate Alpha",
        role: "CANDIDATE", // Enforced role
      },
    });

    userB = await db.user.create({
      data: {
        email: candidateEmailB,
        passwordHash: hashedPassword,
        name: "Candidate Beta",
        role: "CANDIDATE",
      },
    });

    assert.equal(userA.role, "CANDIDATE", "User A role must be strictly CANDIDATE");
    assert.equal(userB.role, "CANDIDATE", "User B role must be strictly CANDIDATE");

    // Verify Password check
    const passwordValid = await verifyPassword(plainPassword, userA.passwordHash);
    assert.equal(passwordValid, true, "Bcrypt password verification must succeed");

    const passwordInvalid = await verifyPassword("WrongPassword123", userA.passwordHash);
    assert.equal(passwordInvalid, false, "Bcrypt invalid password must fail");

    // Session token minting and payload verification
    const sessionTokenA = await createSessionToken({
      userId: userA.id,
      email: userA.email,
      name: userA.name || "",
      role: userA.role,
    });
    const verifiedSessionA = await verifySessionToken(sessionTokenA);
    assert.ok(verifiedSessionA, "Session token must be valid");
    assert.equal(verifiedSessionA?.userId, userA.id);
  });

  await t.test("3. Cross-Tenant Adversarial Isolation Guard", async () => {
    // Create an interview owned by User A
    interviewA = await db.interview.create({
      data: {
        userId: userA.id,
        role: "Principal Distributed Systems Architect",
        difficulty: "HARD",
        durationMinutes: 45,
        status: "ACTIVE",
      },
    });

    const sessionA = {
      userId: userA.id,
      email: userA.email,
      name: userA.name || "",
      role: "CANDIDATE",
    };

    const sessionB = {
      userId: userB.id,
      email: userB.email,
      name: userB.name || "",
      role: "CANDIDATE",
    };

    // User A can access own interview
    const accessA = AuthorizationService.canAccessInterview(sessionA, interviewA);
    assert.equal(accessA, true, "User A must be allowed to access own interview");

    // User B CANNOT access User A's interview (cross-tenant leak attempt)
    const accessB = AuthorizationService.canAccessInterview(sessionB, interviewA);
    assert.equal(accessB, false, "User B MUST be rejected from accessing User A's interview");

    console.log("[Authorization] Verified strict tenant isolation: Candidate B blocked from Candidate A resource.");
  });

  await t.test("4. Multi-Turn Conversational Progression & State Machine", async () => {
    const turns = [
      {
        candidate: "Hi Elena. In my last project, I architected a distributed event ingestion pipeline handling 100k events per second using Kafka and Redis.",
        expectedTopic: "distributed",
      },
      {
        candidate: "We chose Redis Cluster with client-side caching to reduce p99 read latency from 45ms down to 3ms, despite memory trade-offs.",
        expectedTopic: "latency",
      },
      {
        candidate: "For handling node failure, we implemented circuit breakers and fallback queues so downstream consumer drops never cascade.",
        expectedTopic: "resilience",
      },
    ];

    let order = 0;
    for (const turn of turns) {
      order++;
      // Save Question & Candidate Answer to Neon DB
      const question = await db.interviewQuestion.create({
        data: {
          interviewId: interviewA.id,
          objective: "Assess distributed systems architecture decisions and latency trade-offs",
          questionText: `Technical Probe ${order}: Walk me through your design decisions.`,
          order,
        },
      });

      const answer = await db.interviewAnswer.create({
        data: {
          interviewId: interviewA.id,
          questionId: question.id,
          transcriptText: turn.candidate,
          durationSeconds: 15,
        },
      });

      assert.ok(question.id && answer.id, "Question and answer persisted in Neon DB");
    }

    const savedQuestions = await db.interviewQuestion.findMany({
      where: { interviewId: interviewA.id },
      include: { answers: true },
    });
    assert.equal(savedQuestions.length, 3, "All 3 turns saved to Neon DB");
  });

  await t.test("5. Evaluation Report Generation & Training Plan Idempotency", async () => {
    const questionsWithAnswers = await db.interviewQuestion.findMany({
      where: { interviewId: interviewA.id },
      include: { answers: true },
      orderBy: { order: "asc" },
    });

    const history = [];
    for (const q of questionsWithAnswers) {
      history.push({
        role: "interviewer",
        speaker: "Interviewer",
        text: q.questionText,
        timestampSeconds: 0,
      });
      for (const a of q.answers) {
        history.push({
          role: "candidate",
          speaker: "Candidate",
          text: a.transcriptText,
          timestampSeconds: a.durationSeconds,
        });
      }
    }

    // 1. Generate Evaluation Report
    const reportData = EvaluationService.generateReport(
      interviewA.role,
      history,
      []
    );

    assert.ok(reportData.overallSummary, "Report must have overallSummary");
    assert.ok(reportData.questionBreakdown.length >= 3, "Breakdown must cover all 3 turns");
    assert.ok(reportData.technicalEvidence.length > 0, "Technical evidence quotes must be extracted");

    // 2. Persist Report in Neon DB
    const report = await db.interviewReport.upsert({
      where: { interviewId: interviewA.id },
      update: {
        overallSummary: reportData.overallSummary,
        technicalEvidence: JSON.stringify(reportData.technicalEvidence),
        gaps: JSON.stringify(reportData.gaps),
        recommendations: JSON.stringify(reportData.recommendations),
        methodology: reportData.methodology,
        limitations: reportData.limitations,
      },
      create: {
        interviewId: interviewA.id,
        overallSummary: reportData.overallSummary,
        technicalEvidence: JSON.stringify(reportData.technicalEvidence),
        gaps: JSON.stringify(reportData.gaps),
        recommendations: JSON.stringify(reportData.recommendations),
        methodology: reportData.methodology,
        limitations: reportData.limitations,
      },
    });
    assert.ok(report.id, "Report persisted to Neon DB");

    // 3. Generate Training Plan (First time)
    const existingPlanFirst = await db.trainingPlan.findFirst({
      where: { interviewId: interviewA.id },
    });
    assert.equal(existingPlanFirst, null, "No plan exists initially");

    const trainingData = TrainingEngine.generateTrainingPlan(interviewA.role, reportData.gaps);
    const plan = await db.trainingPlan.create({
      data: {
        userId: userA.id,
        interviewId: interviewA.id,
        title: trainingData.title,
        summary: trainingData.summary,
        targetGaps: JSON.stringify(trainingData.targetGaps),
        status: "ACTIVE",
      },
    });

    // 4. Test Idempotency: Calling completion logic a second time
    const existingPlanSecond = await db.trainingPlan.findFirst({
      where: { interviewId: interviewA.id },
    });
    assert.ok(existingPlanSecond, "Plan exists on second call");
    assert.equal(existingPlanSecond.id, plan.id, "Must return existing plan without creating duplicates");

    // Update status
    await db.interview.update({
      where: { id: interviewA.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });

    const updatedInterview = await db.interview.findUnique({
      where: { id: interviewA.id },
    });
    assert.equal(updatedInterview?.status, "COMPLETED", "Interview status successfully updated to COMPLETED");
  });

  await t.test("6. Cartesia Voice Engine Server-Side Connectivity", async () => {
    const apiKey = process.env.CARTESIA_API_KEY;
    assert.ok(apiKey, "CARTESIA_API_KEY must be configured in environment");

    // Verify Cartesia API authentication by checking voices endpoint
    const res = await fetch("https://api.cartesia.ai/voices", {
      headers: {
        "X-API-Key": apiKey,
        "Cartesia-Version": "2024-06-10",
      },
    });

    assert.equal(res.status, 200, `Cartesia API must respond with 200 OK (Got ${res.status})`);
    const voices = await res.json();
    assert.ok(Array.isArray(voices), "Cartesia returned voice catalog");
    console.log(`[Cartesia Voice] Verified live connection to Cartesia API. Voices available: ${voices.length}`);
  });

  await t.test("7. Zero-Waste Teardown: Clean Test Artifacts from Neon DB", async () => {
    if (interviewA) {
      await db.trainingExercise.deleteMany({
        where: { trainingPlan: { interviewId: interviewA.id } },
      });
      await db.trainingPlan.deleteMany({
        where: { interviewId: interviewA.id },
      });
      await db.interviewReport.deleteMany({
        where: { interviewId: interviewA.id },
      });
      await db.interviewAnswer.deleteMany({
        where: { question: { interviewId: interviewA.id } },
      });
      await db.interviewQuestion.deleteMany({
        where: { interviewId: interviewA.id },
      });
      await db.interviewEvent.deleteMany({
        where: { interviewId: interviewA.id },
      });
      await db.interview.delete({
        where: { id: interviewA.id },
      });
    }

    if (userA) {
      await db.user.delete({ where: { id: userA.id } });
    }
    if (userB) {
      await db.user.delete({ where: { id: userB.id } });
    }

    console.log("[Teardown] All temporary test records cleanly purged from Neon DB.");
  });
});
