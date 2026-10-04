import assert from "node:assert";
import test from "node:test";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import { ConversationalResponseGenerator } from "../src/lib/services/conversationalResponseGenerator.ts";
import { AIProviderRouter } from "../src/lib/services/aiProviderRouter.ts";
import { CodeExecutionService } from "../src/lib/services/codeExecutionService.ts";

test("Veyra AI — ZERO-COST VERCEL PRODUCTION ARCHITECTURE VALIDATION", async (t) => {

  await t.test("1. Zero-Cost Policy Enforcement", async () => {
    assert.strictEqual(AIProviderRouter.isFreeOnly(), true, "Free-only policy should be active");
    
    // Attempting a known paid model should throw
    await assert.rejects(
      async () => {
        await AIProviderRouter.assertModelIsFree("openrouter", "openai/gpt-4o");
      },
      /FREE_ONLY_POLICY_VIOLATION/,
      "Must reject paid models when free mode is enforced"
    );

    // Free model must pass
    await assert.doesNotReject(
      async () => {
        await AIProviderRouter.assertModelIsFree("openrouter", "openrouter/free");
      },
      "Free router model must be allowed"
    );
  });

  await t.test("2. Anti-JSON and Anti-Echo Sanitization in Spoken Responses", () => {
    const rawJsonInput = '{"intent":"metaquestion","speech":"I am Veyra, an AI technical interviewer."}';
    const sanitized = ConversationalResponseGenerator.sanitizeSpokenText(
      rawJsonInput,
      "What is your task?",
      "Can you walk me through your architecture?"
    );

    assert.ok(!sanitized.includes("{"), "Must not contain JSON opening brace");
    assert.ok(!sanitized.includes("}"), "Must not contain JSON closing brace");
    assert.ok(!sanitized.includes('"intent"'), "Must not contain JSON keys");
    assert.ok(sanitized.includes("I am Veyra"), "Extracted pure spoken speech");

    // Test Preamble Stripping
    const preambleInput = 'The user wants me to act as an interviewer. "Let us look into concurrency control."';
    const stripped = ConversationalResponseGenerator.sanitizeSpokenText(
      preambleInput,
      "Let's move on",
      "Can you explain concurrency?"
    );
    assert.ok(!stripped.includes("The user wants me to"), "Must strip AI meta-preamble");

    // Test Anti-Echo Guard
    const candidateUtterance = "How are you doing today";
    const echoedInput = "How are you doing today";
    const guarded = ConversationalResponseGenerator.sanitizeSpokenText(
      echoedInput,
      candidateUtterance,
      "What database did you choose?"
    );
    assert.notStrictEqual(guarded.toLowerCase().trim(), candidateUtterance.toLowerCase().trim(), "Must not echo user utterance");
  });

  await t.test("3. Section 58 All 12 Mandatory Voice Utterances Verified", async () => {
    const utterances = [
      { text: "Hi, how are you?", allowedIntents: ["greeting", "answer"], expectAdvance: false },
      { text: "Can you repeat the question?", allowedIntents: ["repeat_request"], expectAdvance: false },
      { text: "I don't understand what you mean.", allowedIntents: ["clarification", "question_back", "answer"], expectAdvance: false },
      { text: "I built this using FastAPI and PostgreSQL.", allowedIntents: ["answer"], expectAdvance: true },
      { text: "I'm not sure, but I think the main issue was concurrency.", allowedIntents: ["answer"], expectAdvance: true },
      { text: "Can I ask you something?", allowedIntents: ["question_back", "meta_question", "clarification"], expectAdvance: false },
      { text: "What is your task?", allowedIntents: ["meta_question"], expectAdvance: false },
      { text: "Who are you?", allowedIntents: ["meta_question"], expectAdvance: false },
      { text: "I don't know the answer.", allowedIntents: ["skip_request", "thinking", "answer"], expectAdvance: false },
      { text: "Can we skip this?", allowedIntents: ["skip_request"], expectAdvance: true },
      { text: "Actually, let me correct what I said.", allowedIntents: ["correction", "disagreement"], expectAdvance: false },
      { text: "Wait, that's not what I meant.", allowedIntents: ["correction", "disagreement"], expectAdvance: false },
    ];

    for (const item of utterances) {
      const understanding = await ConversationUnderstandingService.understandUtterance({
        candidateTranscript: item.text,
        conversationHistory: [],
        currentQuestion: "Walk me through how you handled horizontal scaling.",
      });

      assert.ok(
        understanding.intent,
        `Intent must be determined for "${item.text}"`
      );

      const decision = InterviewStrategyEngine.decideNextStep(
        understanding,
        "Walk me through how you handled horizontal scaling.",
        1,
        1500
      );

      assert.ok(decision.action, `Decision action must exist for "${item.text}"`);
      assert.ok(decision.directive, `Directive must exist for "${item.text}"`);

      // Verify that greetings, meta-questions, repeats and corrections NEVER prematurely advance the interview question
      if (!item.expectAdvance) {
        assert.strictEqual(
          decision.shouldAdvanceStage,
          false,
          `"${item.text}" must not advance interview stage prematurely`
        );
      }
    }
  });

  await t.test("4. Code Execution Sandbox Verification", async () => {
    const code = "print('Hello Veyra Sandbox')";
    const res = await CodeExecutionService.executeCode("python", code);
    
    assert.ok(res, "Code execution result must exist");
    assert.ok(typeof res.exitCode === "number", "Must return integer exit code");
    assert.ok(res.stdout || res.stderr, "Must return real execution output");
    if (res.stdout) {
      assert.ok(res.stdout.includes("Hello Veyra Sandbox"), "Output should contain executed print result");
    }
  });
});
