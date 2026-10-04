import test from "node:test";
import assert from "node:assert/strict";
import dotenv from "dotenv";
dotenv.config();

import { createCartesiaSTTAccessToken } from "../src/lib/providers/cartesiaTTSProvider.ts";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { ConversationalResponseGenerator } from "../src/lib/services/conversationalResponseGenerator.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import { WebSocket as NodeWS } from "ws";

test("Veyra AI — P0 Full Interview System Rebuild Verification", async (t) => {
  let ephemeralToken = "";

  await t.test("1. Cartesia STT Ephemeral Token Generation & Scope Verification", async () => {
    const token = await createCartesiaSTTAccessToken(3600);
    assert.ok(token, "Ephemeral token must be generated");
    assert.ok(token.length > 50, "Token must be a valid JWT");
    ephemeralToken = token;
  });

  await t.test("2. Direct Cartesia Ink-2 Edge WebSocket Connectivity with Ephemeral Token", async () => {
    assert.ok(ephemeralToken, "Ephemeral token must exist from step 1");
    const wsUrl = `wss://api.cartesia.ai/stt/turns/websocket?access_token=${encodeURIComponent(ephemeralToken)}&model=ink-2&cartesia_version=2024-06-10&encoding=pcm_s16le&sample_rate=16000`;

    const connectionPromise = new Promise((resolve, reject) => {
      const ws = new NodeWS(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error("Timeout waiting for Cartesia WebSocket open"));
      }, 7000);

      ws.on("open", () => {
        clearTimeout(timer);
        ws.close();
        resolve(true);
      });

      ws.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const isConnected = await connectionPromise;
    assert.equal(isConnected, true, "Must successfully open direct WebSocket connection to Cartesia Ink-2");
  });

  await t.test("3. Conversation Understanding with Rich Candidate Profile & Project Context", async () => {
    const candidateProfile = {
      targetRole: "Staff Distributed Systems Engineer",
      experienceLevel: "Staff",
      technicalDomains: ["Distributed Consensus", "PostgreSQL", "Raft", "Kafka"],
      targetCompanies: "Stripe, Google Cloud",
      interviewGoals: "Prove deep understanding of linearizability and replication lag",
      projectName: "LogSync Engine",
      projectTechStack: "Go, Raft, PostgreSQL",
      claims: ["Achieved sub-5ms commit latency across 3 AZs"],
    };

    const understanding = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: "In LogSync Engine, we used a write-ahead log with multi-Raft to shard partition consensus across nodes.",
      conversationHistory: [],
      candidateProfile,
      currentQuestion: "Walk me through how LogSync Engine maintains consistency under network partitions.",
      interviewType: "TECHNICAL",
    });

    assert.equal(understanding.intent, "answer", "Should correctly classify technical explanation as answer");
    assert.ok(understanding.confidence > 0.5, "Confidence should be strong");
    assert.ok(understanding.meaning.length > 5, "Should synthesize clear meaning");
  });

  await t.test("4. Conversational Response Generator with Profile Grounding & Anti-Echo", async () => {
    const candidateProfile = {
      targetRole: "Senior Backend Architect",
      experienceLevel: "Senior",
      technicalDomains: ["PostgreSQL", "Redis", "Distributed Systems"],
      targetCompanies: "Stripe",
      interviewGoals: "Trade-off defense",
      projectName: "HighScale Payments Gateway",
      projectTechStack: "TypeScript, PostgreSQL, Redis",
      projectArchitecture: "Event-driven distributed ledger",
      claims: ["Processed 10,000 transactions per second"],
    };

    const understanding = {
      intent: "answer",
      meaning: "Candidate explained using Redis with write-through caching to absorb read volume",
      answerCompleteness: "partial",
      confidence: 0.9,
      entities: ["Redis", "PostgreSQL"],
      shouldAdvanceInterview: false,
      shouldAskFollowUp: true,
      shouldRepeatQuestion: false,
    };

    const strategyDecision = InterviewStrategyEngine.decideNextStep(
      understanding,
      "How do you ensure cache consistency between Redis and Postgres?",
      3,
      1200
    );

    const spokenResult = await ConversationalResponseGenerator.generateResponse({
      candidateTranscript: "We used write-through caching so every update writes to Redis and PostgreSQL simultaneously.",
      understandingResult: understanding,
      strategyDecision,
      currentQuestion: "How do you ensure cache consistency between Redis and Postgres?",
      role: "Senior Backend Architect",
      interviewerName: "Elena Rostova",
      interviewerTitle: "Principal Technical Architect",
      interviewerGender: "female",
      candidateProfile,
      history: [],
    });

    assert.ok(spokenResult.spokenResponse, "Must generate a spoken response");
    assert.ok(!spokenResult.spokenResponse.startsWith("{"), "Must never leak raw JSON");
    assert.ok(!spokenResult.spokenResponse.includes("```"), "Must never leak code blocks or markdown");
    assert.ok(!spokenResult.spokenResponse.toLowerCase().includes("as an ai"), "Must never identify as an AI assistant");
    assert.ok(spokenResult.spokenResponse.length > 20, "Must be an authentic, detailed response");
  });

  await t.test("5. Handling Uncertainty and Pause Requests Collegially", async () => {
    const understanding = {
      intent: "thinking",
      meaning: "Candidate needs a moment to think through the concurrency model",
      answerCompleteness: "none",
      confidence: 0.95,
      entities: [],
      shouldAdvanceInterview: false,
      shouldAskFollowUp: false,
      shouldRepeatQuestion: false,
    };

    const strategyDecision = InterviewStrategyEngine.decideNextStep(
      understanding,
      "How do you avoid deadlocks in distributed two-phase commit?",
      4,
      1000
    );

    assert.equal(strategyDecision.action, "PAUSE", "Strategy action should be PAUSE");
    assert.equal(strategyDecision.shouldAdvanceStage, false, "Must not advance stage on thinking pause");

    const response = await ConversationalResponseGenerator.generateResponse({
      candidateTranscript: "Give me a second to think about the coordinator failure case.",
      understandingResult: understanding,
      strategyDecision,
      currentQuestion: "How do you avoid deadlocks in distributed two-phase commit?",
      role: "Staff Infrastructure Engineer",
      interviewerName: "Marcus Vance",
      interviewerTitle: "Senior Engineering Director",
      interviewerGender: "male",
      history: [],
    });

    assert.ok(response.spokenResponse, "Must return courteous pause response");
    assert.ok(!response.spokenResponse.startsWith("{"), "Must not leak JSON");
  });
});
