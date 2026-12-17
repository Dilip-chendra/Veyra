/**
 * tests/platform_ai_founding_analytics.test.mjs
 *
 * Comprehensive Verification & 20-Case Golden Evaluation Suite covering:
 * 1. Cartesia-First AI Feature Matrix & Explicit Non-Support Truthfulness
 * 2. 20-Case Golden Evaluation Dataset (Understanding, Strategy, Structured JSON,
 *    Spoken Output Hygiene, Speech Pronunciation, Prompt Grounding)
 * 3. VEYRAI FOUNDING ACCESS — 8 MONTHS FREE (Exact 8-month math, zero card, no auto-renew)
 * 4. Multi-Signal Database Integrity Classifier, Phone Safety & Founder Analytics RBAC
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

import { ModelRegistry } from "../src/lib/ai/modelRegistry.ts";
import { PromptRegistry } from "../src/lib/ai/promptRegistry.ts";
import { AIQualityEvaluator } from "../src/lib/ai/aiQualityEvaluator.ts";
import { CartesiaSpeechService } from "../src/lib/providers/cartesiaSpeechService.ts";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import {
  addCalendarMonths,
  DEFAULT_FOUNDING_ACCESS_CONFIG,
} from "../src/lib/services/foundingAccessService.ts";
import {
  DatabaseIntegrityService,
  normalizePhoneE164,
} from "../src/lib/services/databaseIntegrityService.ts";

const ROOT = process.cwd();

test("1. AI Capability Matrix & Cartesia Truthfulness", () => {
  const matrix = ModelRegistry.getFeatureRoutingMatrix();
  assert.ok(matrix.length >= 10, `Expected at least 10 mapped AI features, got ${matrix.length}`);

  const tts = matrix.find((f) => f.featureId === "voice_tts");
  const stt = matrix.find((f) => f.featureId === "voice_stt");
  const managed = matrix.find((f) => f.featureId === "live_voice_interviews");
  const textTurn = matrix.find((f) => f.featureId === "text_interview_turns");
  const gym = matrix.find((f) => f.featureId === "career_gym_and_drills");

  assert.equal(tts?.cartesiaSupported, true);
  assert.equal(tts?.primaryModelOrEngine, "sonic-3.6");
  assert.equal(stt?.cartesiaSupported, true);
  assert.equal(stt?.primaryModelOrEngine, "ink-2");
  assert.equal(managed?.cartesiaSupported, true);

  // Explicit honesty: Cartesia does NOT provide generic text-only LLM completions
  assert.equal(textTurn?.cartesiaSupported, false);
  assert.equal(textTurn?.secondaryClass, "CARTESIA_TEXT_COMPLETION_UNSUPPORTED");
  assert.equal(gym?.cartesiaSupported, false);
  assert.equal(gym?.secondaryClass, "CARTESIA_TEXT_COMPLETION_UNSUPPORTED");
});

test("2. 20-Case Golden Evaluation Dataset — AI Understanding, Structured Output, Speech & Grounding", async (t) => {
  const gymEvalSchema = z.object({
    score: z.number().min(0).max(100),
    rubricBreakdown: z.object({
      technicalDepth: z.string().min(3),
      architecturalRigor: z.string().min(3),
      communicationPrecision: z.string().min(3),
    }),
    strengths: z.array(z.string()).min(1),
    weaknesses: z.array(z.string()).min(1),
    revisedAnswer: z.string().min(10),
  });

  const defenseSchema = z.object({
    questions: z
      .array(
        z.object({
          question: z.string().min(10),
          targetedFileOrConcept: z.string().min(2),
          expectedEvidence: z.array(z.string()).min(1),
        })
      )
      .min(1),
  });

  // Cases 1–5: Live Conversational Understanding & Strategy
  await t.test("Golden Cases 1-5: Conversation Understanding & Strategy transitions", async () => {
    // Case 1: Clarification phrasing that previously caused false positive answers
    const c1 = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: "I don't understand what you mean.",
      currentQuestion: "How do you prevent race conditions during concurrent inventory deductions?",
    });
    assert.equal(c1.intent, "clarification");
    const s1 = InterviewStrategyEngine.decideNextStep(c1, "How do you prevent race conditions?", 1, 600);
    assert.equal(s1.action, "CLARIFY");
    assert.equal(s1.shouldAdvanceStage, false);

    // Case 2: Explicit architectural clarification query
    const c2 = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: "Wait, could you clarify what you mean by idempotency key here?",
      currentQuestion: "Explain how your idempotency layer handles duplicate webhook retries.",
    });
    assert.equal(c2.intent, "clarification");

    // Case 3: Repeat request
    const c3 = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: "Sorry, could you repeat the last question please?",
      currentQuestion: "Walk me through your PostgreSQL indexing strategy.",
    });
    assert.equal(c3.intent, "repeat_request");

    // Case 4: Skip request
    const c4 = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: "Let's skip this question and move on to the next one.",
      currentQuestion: "Describe Paxos quorum intersections.",
    });
    assert.equal(c4.intent, "skip_request");

    // Case 5: Substantive technical answer
    const c5 = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript:
        "We enforce an idempotency key in Redis using SET NX EX 300 paired with a unique constraint in PostgreSQL so concurrent Stripe webhook retries never double-charge the customer.",
      currentQuestion: "Explain how your idempotency layer handles duplicate webhook retries.",
    });
    assert.equal(c5.intent, "answer");
    assert.notEqual(c5.answerCompleteness, "none");
  });

  // Cases 6–10: Structured Output Validation & Anti-Fabrication
  await t.test("Golden Cases 6-10: AIQualityEvaluator structured schema & rejection gates", () => {
    // Case 6: Valid fenced + <think> JSON passes cleanly
    const c6 = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GYM_DRILL_EVALUATION",
      schema: gymEvalSchema,
      rawOutput: `<think>Evaluating depth</think>\n\`\`\`json\n{"score":84,"rubricBreakdown":{"technicalDepth":"Strong Redis/SQL locking","architecturalRigor":"Clear failure boundaries","communicationPrecision":"Concise"},"strengths":["Identified race condition"],"weaknesses":["Missed lock TTL tuning"],"revisedAnswer":"Specify lock lease expiry alongside idempotency keys."}\n\`\`\``,
    });
    assert.equal(c6.valid, true);
    assert.equal(c6.qualityScore, 100);

    // Case 7: Malformed JSON fails safely without crashing
    const c7 = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GYM_DRILL_EVALUATION",
      schema: gymEvalSchema,
      rawOutput: `{score: 75, broken json`,
    });
    assert.equal(c7.valid, false);
    assert.ok(c7.issues.length > 0);

    // Case 8: Incomplete schema (missing revisedAnswer) fails
    const c8 = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GYM_DRILL_EVALUATION",
      schema: gymEvalSchema,
      rawOutput: JSON.stringify({
        score: 70,
        rubricBreakdown: {
          technicalDepth: "Good",
          architecturalRigor: "Good",
          communicationPrecision: "Good",
        },
        strengths: ["Clear"],
        weaknesses: ["Short"],
      }),
    });
    assert.equal(c8.valid, false);

    // Case 9: Out-of-range fabricated score (>100) rejected
    const c9 = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GYM_DRILL_EVALUATION",
      schema: gymEvalSchema,
      rawOutput: JSON.stringify({
        score: 145,
        rubricBreakdown: {
          technicalDepth: "Good",
          architecturalRigor: "Good",
          communicationPrecision: "Good",
        },
        strengths: ["Clear"],
        weaknesses: ["Short"],
        revisedAnswer: "Provide exact failure metrics from your load test.",
      }),
    });
    assert.equal(c9.valid, false);

    // Case 10: Boilerplate AI disclaimer rejected
    const c10 = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GYM_DRILL_EVALUATION",
      schema: gymEvalSchema,
      rawOutput: JSON.stringify({
        score: 50,
        rubricBreakdown: {
          technicalDepth: "As an AI language model I cannot tell",
          architecturalRigor: "Good",
          communicationPrecision: "Good",
        },
        strengths: ["Tried"],
        weaknesses: ["Incomplete"],
        revisedAnswer: "Rewrite with production latency measurements.",
      }),
    });
    assert.equal(c10.valid, false);
  });

  // Cases 11–15: Spoken Dialogue Hygiene & Speech Normalization
  await t.test("Golden Cases 11-15: Spoken quality guard & Sonic-3.6 pronunciation normalization", () => {
    // Case 11: Clean executive dialogue
    const c11 = AIQualityEvaluator.validateSpokenOutput({
      spokenText: "That locking strategy makes sense. How did you handle Redis primary failover during peak traffic?",
      candidateUtterance: "We used Redis SET NX for idempotency.",
    });
    assert.equal(c11.valid, true);
    assert.equal(c11.qualityScore, 100);

    // Case 12: Raw JSON leaked into TTS blocked
    const c12 = AIQualityEvaluator.validateSpokenOutput({
      spokenText: `{"intent": "answer", "spokenResponse": "Good job"}`,
    });
    assert.equal(c12.valid, false);

    // Case 13: Reasoning preamble blocked
    const c13 = AIQualityEvaluator.validateSpokenOutput({
      spokenText: "As an AI interviewer, I should now probe their caching layer.",
    });
    assert.equal(c13.valid, false);

    // Case 14: Verbatim candidate echo blocked
    const c14 = AIQualityEvaluator.validateSpokenOutput({
      spokenText: "I built the distributed cache layer using Go.",
      candidateUtterance: "I built the distributed cache layer using Go.",
    });
    assert.equal(c14.valid, false);

    // Case 15: Acronym speech normalization
    const c15 = CartesiaSpeechService.normalizeForSpeech(
      "Compare `gRPC`, GraphQL, PostgreSQL ACID, and p99 CI/CD latency."
    );
    assert.equal(
      c15,
      "Compare G R P C, Graph Q L, Postgres Q L A C I D, and P 99 C I C D latency."
    );
  });

  // Cases 16–20: Prompt Grounding, No Hardcoded Score 75, Voice Parity
  await t.test("Golden Cases 16-20: PromptRegistry, Grounding & Zero-Fabrication code guards", () => {
    // Case 16: Every prompt carries version + strict grounding
    const prompts = PromptRegistry.listPrompts();
    assert.equal(prompts.length, 8);
    for (const p of prompts) {
      const text = PromptRegistry.getPrompt(p.key).buildSystemPrompt({ title: "Drill", prompt: "Prompt" });
      assert.match(text, /NEVER invent/i, `Missing anti-fabrication rule in ${p.key}`);
    }

    // Case 17: Grounded GitHub Defense output accepted & forbidden hallucination caught
    const c17Pass = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GITHUB_DEFENSE_QUESTIONS",
      schema: defenseSchema,
      forbiddenSubstrings: ["invented_ghost_service.ts"],
      rawOutput: JSON.stringify({
        questions: [
          {
            question: "Why did you enforce HMAC timing-safe signatures inside src/app/api/auth/login/route.ts?",
            targetedFileOrConcept: "src/app/api/auth/login/route.ts",
            expectedEvidence: ["timingSafeEqual", "session cookie flags"],
          },
        ],
      }),
    });
    assert.equal(c17Pass.valid, true);

    // Case 18: Forbidden ungrounded file citation rejected
    const c18Fail = AIQualityEvaluator.validateStructuredOutput({
      workflow: "GITHUB_DEFENSE_QUESTIONS",
      schema: defenseSchema,
      forbiddenSubstrings: ["invented_ghost_service.ts"],
      rawOutput: JSON.stringify({
        questions: [
          {
            question: "Walk through your billing daemon inside invented_ghost_service.ts.",
            targetedFileOrConcept: "invented_ghost_service.ts",
            expectedEvidence: ["billing"],
          },
        ],
      }),
    });
    assert.equal(c18Fail.valid, false);

    // Case 19: Gym submit & hint routes use AIOrchestrator with zero fake score 75
    const gymSubmitSrc = fs.readFileSync(path.join(ROOT, "src/app/api/gym/submit/route.ts"), "utf8");
    assert.match(gymSubmitSrc, /AIOrchestrator\.executeStructured/);
    assert.ok(!/score:\s*75\b/.test(gymSubmitSrc), "Fake score 75 must remain removed");

    // Case 20: Persona voice parity for Elena & Marcus
    const elena = CartesiaSpeechService.getVoiceForPersona("female");
    const marcus = CartesiaSpeechService.getVoiceForPersona("male");
    assert.equal(elena.voiceId, "0ee8beaa-db49-4024-940d-c7ea09b590b3");
    assert.equal(elena.expectedCartesiaVoiceName, "Morgan");
    assert.equal(marcus.voiceId, "c0f43c66-9f21-4034-b485-8f1d3340d759");
    assert.equal(marcus.expectedCartesiaVoiceName, "Clarkson");
  });
});

test("3. VEYRAI FOUNDING ACCESS — 8 MONTHS FREE Logic & Honesty Guardrails", () => {
  assert.equal(DEFAULT_FOUNDING_ACCESS_CONFIG.freeMonthsDuration, 8);
  assert.equal(DEFAULT_FOUNDING_ACCESS_CONFIG.candidateFairUseMonthlyCap, 12);
  assert.equal(DEFAULT_FOUNDING_ACCESS_CONFIG.employerPilotCap, 25);

  // Exact calendar month addition + month-end clamping
  const jan31 = new Date("2026-01-31T00:00:00.000Z");
  const sepEnd = addCalendarMonths(jan31, 8);
  assert.equal(sepEnd.toISOString().slice(0, 10), "2026-09-30");

  const jun30 = new Date("2026-06-30T10:15:00.000Z");
  const febNonLeap = addCalendarMonths(jun30, 8);
  assert.equal(febNonLeap.toISOString().slice(0, 10), "2027-02-28");

  const may15 = new Date("2026-05-15T12:00:00.000Z");
  assert.equal(addCalendarMonths(may15, 8).toISOString().slice(0, 10), "2027-01-15");

  // Hard invariants in FoundingAccessService source
  const serviceSrc = fs.readFileSync(path.join(ROOT, "src/lib/services/foundingAccessService.ts"), "utf8");
  assert.match(serviceSrc, /autoRenew:\s*false/);
  assert.match(serviceSrc, /paymentCardRequired:\s*false/);

  // Banner must present honest 8-month terms without fake countdowns
  const bannerSrc = fs.readFileSync(path.join(ROOT, "src/components/promotions/FoundingAccessBanner.tsx"), "utf8");
  assert.match(bannerSrc, /VEYRAI FOUNDING ACCESS/);
  assert.match(bannerSrc, /8 MONTHS FREE/);
  assert.ok(!/only\s+\d+\s+seats\s+left\s+today/i.test(bannerSrc));
});

test("4. Multi-Signal Database Integrity Classifier, Phone Safety & Founder Analytics RBAC", () => {
  // E.164 normalization
  assert.equal(normalizePhoneE164("9876543210").normalized, "+919876543210");
  assert.equal(normalizePhoneE164("+1 (415) 555-0101").validFormat, true);
  assert.equal(normalizePhoneE164("9999999999").isDummyPattern, true);
  assert.equal(normalizePhoneE164("123").validFormat, false);

  const now = new Date();

  // Safety Guard: Valid verified real user with invalid/reused phone MUST remain GENUINE
  const genuineWithBadPhone = DatabaseIntegrityService.classifyUserSignals({
    id: "u1",
    email: "aarti.sharma@gmail.com",
    name: "Aarti Sharma",
    role: "CANDIDATE",
    phone: "123",
    emailVerified: now,
    phoneVerified: null,
    createdAt: now,
    interviewsCount: 1,
    zeroTurnCompletedInterviews: 0,
    paidOrdersCount: 0,
    resumesCount: 1,
    applicationsCount: 0,
    duplicatePhoneCount: 6,
    duplicateNameDomainCount: 1,
  });
  assert.equal(genuineWithBadPhone.classification, "GENUINE");
  assert.equal(genuineWithBadPhone.phoneFormatValid, false);

  // Confirmed test domain without paid orders
  const confirmedTest = DatabaseIntegrityService.classifyUserSignals({
    id: "u2",
    email: "candidate_seed_01@veyra-test.com",
    name: "Seed Candidate",
    role: "CANDIDATE",
    phone: null,
    emailVerified: null,
    phoneVerified: null,
    createdAt: now,
    interviewsCount: 0,
    zeroTurnCompletedInterviews: 0,
    paidOrdersCount: 0,
    resumesCount: 0,
    applicationsCount: 0,
    duplicatePhoneCount: 0,
    duplicateNameDomainCount: 1,
  });
  assert.equal(confirmedTest.classification, "CONFIRMED_TEST");

  // Financial safety override: PAID order escalates test-looking account to NEEDS_MANUAL_REVIEW
  const paidEscalation = DatabaseIntegrityService.classifyUserSignals({
    id: "u3",
    email: "test_buyer@veyra-test.com",
    name: "Paid Tester",
    role: "CANDIDATE",
    phone: "+919876543210",
    emailVerified: now,
    phoneVerified: null,
    createdAt: now,
    interviewsCount: 2,
    zeroTurnCompletedInterviews: 0,
    paidOrdersCount: 1,
    resumesCount: 0,
    applicationsCount: 0,
    duplicatePhoneCount: 1,
    duplicateNameDomainCount: 1,
  });
  assert.equal(paidEscalation.classification, "NEEDS_MANUAL_REVIEW");

  // Internal founder / cofounder classification
  const internalFounder = DatabaseIntegrityService.classifyUserSignals({
    id: "u4",
    email: "dilip.madagari@gmail.com",
    name: "Dilip Madagari",
    role: "ADMIN",
    phone: null,
    emailVerified: now,
    phoneVerified: null,
    createdAt: now,
    interviewsCount: 10,
    zeroTurnCompletedInterviews: 0,
    paidOrdersCount: 0,
    resumesCount: 0,
    applicationsCount: 0,
    duplicatePhoneCount: 0,
    duplicateNameDomainCount: 1,
  });
  assert.equal(internalFounder.classification, "INTERNAL");

  // Presentation mode is Founder-gated in the Admin dashboard and remains disabled for campaigns.
  const adminPageSrc = fs.readFileSync(path.join(ROOT, "src/app/admin/page.tsx"), "utf8");
  const campaignsPageSrc = fs.readFileSync(path.join(ROOT, "src/app/admin/campaigns/page.tsx"), "utf8");
  assert.match(adminPageSrc, /founder-mode-toggle/);
  assert.match(adminPageSrc, /Live Analytics/);
  assert.match(adminPageSrc, /Presentation Mode/);
  assert.doesNotMatch(adminPageSrc, /const PRESENTATION_MODE_ENABLED = false;/);
  assert.match(campaignsPageSrc, /const PRESENTATION_MODE_ENABLED = false;/);
  assert.match(adminPageSrc, /\/api\/admin\/intelligence/);
  assert.match(adminPageSrc, /\/api\/admin\/database-integrity/);

  // RBAC guards in admin intelligence & integrity APIs
  const intelRouteSrc = fs.readFileSync(path.join(ROOT, "src/app/api/admin/intelligence/route.ts"), "utf8");
  const integrityRouteSrc = fs.readFileSync(path.join(ROOT, "src/app/api/admin/database-integrity/route.ts"), "utf8");
  const founderAuthSrc = fs.readFileSync(path.join(ROOT, "src/lib/auth/founderAuthorization.ts"), "utf8");
  assert.match(intelRouteSrc, /FounderAuthorizationService\.assertFounder\(req\)/);
  assert.match(integrityRouteSrc, /FounderAuthorizationService\.assertFounder\(req\)/);
  assert.match(founderAuthSrc, /statusCode = 403|403/);
});
