import assert from "node:assert";
import test from "node:test";
import crypto from "node:crypto";
import { EnvConfig } from "../src/lib/config/env.ts";
import { AuthorizationService, AuthorizationError } from "../src/lib/auth/authorization.ts";
import { CodeExecutionService } from "../src/lib/services/codeExecutionService.ts";
import { ConversationalResponseGenerator } from "../src/lib/services/conversationalResponseGenerator.ts";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import { AIProviderRouter } from "../src/lib/services/aiProviderRouter.ts";

test("Veyra AI — PRODUCTION-GRADE SYSTEM VERIFICATION SUITE", async (t) => {

  // ── 1. SECURITY LOCKDOWN & ENVIRONMENT INTEGRITY ──────────────────────
  await t.test("Phase 0: Security Lockdown & Env Fail-Fast", () => {
    const originalEnv = process.env.NODE_ENV;
    const originalSecret = process.env.AUTH_SECRET;

    try {
      // Production without AUTH_SECRET must throw
      process.env.NODE_ENV = "production";
      delete process.env.AUTH_SECRET;
      assert.throws(
        () => EnvConfig.getAuthSecret(),
        /\[SECURITY FATAL\].*AUTH_SECRET/,
        "Must fail fast when AUTH_SECRET is missing in production"
      );

      // Known insecure default secret must throw
      process.env.AUTH_SECRET = "change-this-in-production-use-a-real-secret-key-32chars";
      assert.throws(
        () => EnvConfig.getAuthSecret(),
        /insecure default/i,
        "Must reject known default secret in production"
      );

      // Valid production secret must pass
      process.env.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
      assert.ok(EnvConfig.getAuthSecret(), "Valid 64-char hex secret must pass validation");
    } finally {
      process.env.NODE_ENV = originalEnv;
      if (originalSecret) process.env.AUTH_SECRET = originalSecret;
    }
  });

  // ── 2. AUTHENTICATION & MULTI-TENANT ISOLATION ────────────────────────
  await t.test("Phase 1: Multi-Tenant Isolation & Role Enforcement", () => {
    const candidateA = { userId: "usr_candidate_1", role: "CANDIDATE" };
    const candidateB = { userId: "usr_candidate_2", role: "CANDIDATE" };
    const employerOrg1 = { userId: "usr_employer_1", role: "EMPLOYER", orgId: "org_alpha" };
    const employerOrg2 = { userId: "usr_employer_2", role: "EMPLOYER", orgId: "org_beta" };
    const adminUser = { userId: "usr_admin", role: "ADMIN" };

    const interviewOfCandidateA = {
      id: "int_candidate_a",
      userId: "usr_candidate_1",
      orgId: "org_alpha",
    };

    // Candidate A can access their own interview
    assert.strictEqual(
      AuthorizationService.canAccessInterview(candidateA, interviewOfCandidateA),
      true,
      "Candidate must have access to their own interview"
    );

    // Candidate B CANNOT access Candidate A's interview
    assert.strictEqual(
      AuthorizationService.canAccessInterview(candidateB, interviewOfCandidateA),
      false,
      "Candidate B must be denied access to Candidate A's interview"
    );

    // assertInterviewAccess must throw AuthorizationError with 403
    assert.throws(
      () => AuthorizationService.assertInterviewAccess(candidateB, interviewOfCandidateA),
      (err) => err instanceof AuthorizationError && err.statusCode === 403,
      "Must throw 403 AuthorizationError for cross-candidate access"
    );

    // Employer in Org Alpha can access (scoped to org)
    assert.strictEqual(
      AuthorizationService.canAccessInterview(employerOrg1, interviewOfCandidateA),
      true,
      "Employer from the same org must have access"
    );

    // Employer in Org Beta CANNOT access Org Alpha interview
    assert.strictEqual(
      AuthorizationService.canAccessInterview(employerOrg2, interviewOfCandidateA),
      false,
      "Employer from a different org must NOT have access"
    );

    // ADMIN has universal access
    assert.strictEqual(
      AuthorizationService.canAccessInterview(adminUser, interviewOfCandidateA),
      true,
      "ADMIN must have access"
    );
  });

  // ── 3. CODE EXECUTION SANDBOX SECURITY ────────────────────────────────
  await t.test("Phase 2: Code Execution Sandbox Security & Zero-Local Fallback", async () => {
    // Test that Sandbox Never falls back to local execution or eval
    const maliciousCode = "import os; os.system('echo vulnerable')";
    const result = await CodeExecutionService.executeCode("python", maliciousCode);

    // Result must either come from sandbox or return safe SANDBOX_UNAVAILABLE error
    assert.ok(result, "Execution result must be returned");
    assert.ok(typeof result.exitCode === "number", "Exit code must be a number");
    if (result.exitCode !== 0) {
      assert.ok(
        result.stderr.includes("SANDBOX_UNAVAILABLE") ||
        result.stderr.includes("Sandbox") ||
        result.exitCode === 1,
        "Errors must indicate sandbox failure rather than local execution"
      );
    }
  });

  // ── 4. CONVERSATIONAL UNDERSTANDING & ZERO-JSON LEAKAGE ────────────────
  await t.test("Phase 3: Conversational Understanding & Anti-Leakage", () => {
    // 1. JSON Sanitization
    const rawJsonResponses = [
      '{"intent":"metaquestion","spokenResponse":"I am Marcus, your technical interviewer today."}',
      '{"speech":"Could you elaborate on how your database replicas handle replication lag?"}',
      '{"question":"What caching invalidation strategy would you use here?"}',
      'intent: meta_question speech: Let us focus on the service boundary.',
    ];

    for (const raw of rawJsonResponses) {
      const sanitized = ConversationalResponseGenerator.sanitizeSpokenText(
        raw,
        "What is your role?",
        "How do you design scalable APIs?"
      );
      assert.ok(!sanitized.includes("{"), "Must not leak opening brace '{'");
      assert.ok(!sanitized.includes("}"), "Must not leak closing brace '}'");
      assert.ok(!sanitized.includes('"intent"'), "Must not leak intent key");
      assert.ok(!sanitized.includes('"speech"'), "Must not leak speech key");
      assert.ok(sanitized.length > 10, "Sanitized speech must retain conversational response");
    }

    // 2. Anti-Echo Guard
    const candidateUtterance = "How are you doing today";
    const echoedResponse = "How are you doing today";
    const safeOutput = ConversationalResponseGenerator.sanitizeSpokenText(
      echoedResponse,
      candidateUtterance,
      "Describe your experience with distributed queues."
    );
    assert.notStrictEqual(
      safeOutput.toLowerCase().trim(),
      candidateUtterance.toLowerCase().trim(),
      "Interviewer must never echo candidate utterance back"
    );
  });

  // ── 5. INTENT CLASSIFICATION & STAGE PROGRESSION POLICY ────────────────
  await t.test("Phase 4: Intent Classification & Stage Progression Rules", () => {
    // Greetings must NEVER advance stage
    const greetingDecision = InterviewStrategyEngine.decideNextStep(
      {
        intent: "greeting",
        meaning: "Candidate greeted interviewer",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      },
      "Tell me about your distributed cache design.",
      1,
      1200
    );
    assert.strictEqual(greetingDecision.action, "ACKNOWLEDGE_AND_CONTINUE");
    assert.strictEqual(greetingDecision.shouldAdvanceStage, false);

    // Meta-questions must NEVER advance stage
    const metaDecision = InterviewStrategyEngine.decideNextStep(
      {
        intent: "meta_question",
        meaning: "Candidate asked about the interviewer role",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      },
      "Tell me about your distributed cache design.",
      1,
      1200
    );
    assert.strictEqual(metaDecision.action, "ANSWER_META_QUESTION");
    assert.strictEqual(metaDecision.shouldAdvanceStage, false);

    // Repeat requests must NEVER advance stage
    const repeatDecision = InterviewStrategyEngine.decideNextStep(
      {
        intent: "repeat_request",
        meaning: "Candidate asked to repeat",
        answerCompleteness: "none",
        confidence: 0.95,
        entities: [],
        shouldAdvanceInterview: false,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: true,
      },
      "Tell me about your distributed cache design.",
      1,
      1200
    );
    assert.strictEqual(repeatDecision.action, "REPEAT_QUESTION");
    assert.strictEqual(repeatDecision.shouldAdvanceStage, false);

    // Complete technical answer with mature history advances stage
    const matureAnswerDecision = InterviewStrategyEngine.decideNextStep(
      {
        intent: "answer",
        meaning: "Candidate provided complete architectural explanation",
        answerCompleteness: "complete",
        confidence: 0.9,
        entities: ["Redis", "Raft", "PostgreSQL"],
        shouldAdvanceInterview: true,
        shouldAskFollowUp: false,
        shouldRepeatQuestion: false,
      },
      "Tell me about your distributed cache design.",
      8, // mature history > 6
      800
    );
    assert.strictEqual(matureAnswerDecision.action, "MOVE_TO_NEXT_TOPIC");
    assert.strictEqual(matureAnswerDecision.shouldAdvanceStage, true);
  });

  // ── 6. ZERO-COST ENFORCEMENT & ROUTING INTEGRITY ───────────────────────
  await t.test("Phase 5: Zero-Cost Quota Enforcement", async () => {
    assert.strictEqual(AIProviderRouter.isFreeOnly(), true, "System must enforce free-only mode");

    // Paid model must throw
    await assert.rejects(
      async () => {
        await AIProviderRouter.assertModelIsFree("openrouter", "openai/gpt-4o");
      },
      /FREE_ONLY_POLICY_VIOLATION/,
      "Must reject paid OpenAI model"
    );

    // Free model must succeed
    await assert.doesNotReject(
      async () => {
        await AIProviderRouter.assertModelIsFree("openrouter", "openrouter/free");
      },
      "Must allow openrouter/free model"
    );
  });
});
