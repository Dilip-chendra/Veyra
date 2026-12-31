import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildAuthoritativeGroundingPromptSection,
  buildGroundedCorrectionRecoveryPrompt,
  buildSessionGroundingLedger,
  detectCandidateCorrection,
  formatRoleWithExperience,
  normalizeInterviewerRoleText,
  validateQuestionBeforeOutput,
} from "../src/lib/ai/contextGroundingEngine.ts";
import { ROLE_CATALOG } from "../src/lib/knowledge-bank/roleCatalog.ts";
import { generatePersonalizedGreeting } from "../src/lib/services/questionDistributionService.ts";

test("Phase 3: formatRoleWithExperience eliminates duplicated level-level across all 22 roles and levels", () => {
  const levels = [
    null,
    undefined,
    "",
    "Fresher / Junior",
    "Junior",
    "Mid-Level",
    "Mid-level",
    "mid-level, level",
    "Senior",
    "Senior-level level",
    "Staff / Principal",
    "Executive",
    "Adaptive difficulty level level",
  ];

  for (const role of ROLE_CATALOG) {
    for (const exp of levels) {
      const formatted = formatRoleWithExperience({ role: role.label, experienceLevel: exp ?? null });
      assert.ok(formatted.cleanRole.length > 0, `Clean role must be non-empty for ${role.slug}`);
      assert.doesNotMatch(
        formatted.displayRoleWithExperience,
        /\blevel[\s,-]+level\b|mid-level,\s*level|senior-level\s+level/i,
        `Duplicated level phrasing detected for ${role.label} / ${String(exp)}: "${formatted.displayRoleWithExperience}"`
      );
      if (!exp || /adaptive/i.test(String(exp))) {
        assert.equal(formatted.cleanExperienceLabel, null, `Must not invent seniority when level is "${String(exp)}"`);
      }
    }
  }
});

test("Phase 3: generatePersonalizedGreeting produces natural phrasing without Mid-level, level", () => {
  const result = generatePersonalizedGreeting({
    candidateName: "Dilip",
    role: "Software Engineer",
    experienceLevel: "Mid-Level",
    interviewerName: "Elena Rostova",
    projectName: "AI-Business-Builder",
  });
  assert.doesNotMatch(result.greeting, /\blevel[\s,-]+level\b|mid-level,\s*level/i);
  assert.match(result.greeting, /AI-Business-Builder|Software Engineer/i);
});

test("Phase 1 P0: detectCandidateCorrection + Pre-Question Validation Gate permanently blocks hallucinated drone claims", () => {
  const ledger = buildSessionGroundingLedger({
    sessionId: "int_founder_repro",
    targetRole: "Software Engineer",
    experienceLevel: null,
    projectName: "AI-Business-Builder",
    projectArchitecture: "Multi-agent workflow orchestration & browser automation coordinator in Python/TypeScript",
    technicalDomains: ["python", "typescript", "multi-agent workflow"],
    resumeExcerpt: "Built Veyrai and AI-Business-Builder multi-agent software engineering tools.",
    shiftScenario: {
      transformedDomain: "autonomous_drone_fleet",
      transformedTitle: "Drone Fleet Monitoring & Anomaly Pipeline",
      scenarioPrompt: "Apply circuit breakers to drone telemetry streams.",
    },
  });

  // 1. Pre-question gate blocks unframed SHIFT attribution when allowHypotheticalShift is false
  const badQuestion =
    "Could you walk me through how you would map the existing agents, coordinator, and API boundaries to handle drone image streams, anomaly detection, and alert routing?";
  const blockedPreCorrection = validateQuestionBeforeOutput({
    questionText: badQuestion,
    ledger,
    allowHypotheticalShift: false,
  });
  assert.equal(blockedPreCorrection.valid, false, "Unsolicited drone question must fail pre-question validation gate");

  // 2. Candidate explicitly corrects interviewer
  const correction = detectCandidateCorrection({
    candidateText: "I didn't mention any drone monitoring system or any kind of the thing in my resume or repo.",
    previousInterviewerQuestion: badQuestion,
    activeHypotheticalDomain: ledger.activeHypotheticalDomain,
    verifiedCorpusText: "Software Engineer AI-Business-Builder Python TypeScript multi-agent workflow",
  });
  assert.equal(correction.isCorrection, true, "Founder denial must be detected as explicit candidate correction");
  assert.ok(correction.rejectedTerms.includes("drone"), "Rejected terms must include 'drone'");

  // 3. Updated ledger marks SHIFT rejected and drops activeHypotheticalDomain
  const updatedLedger = {
    ...ledger,
    rejectedTopics: Array.from(new Set([...ledger.rejectedTopics, ...correction.rejectedTerms])),
    shiftStatus: "REJECTED_BY_CANDIDATE",
    activeHypotheticalDomain: null,
    activeHypotheticalTitle: null,
    activeHypotheticalPrompt: null,
  };

  // Recovery prompt apologizes concisely and pivots cleanly back to AI-Business-Builder
  const recovery = buildGroundedCorrectionRecoveryPrompt({ ledger: updatedLedger, correction });
  assert.match(recovery, /AI-Business-Builder/i);
  assert.doesNotMatch(recovery, /drone/i);

  // Any later attempt to re-ask about drones is blocked EVEN IF allowHypotheticalShift were true
  const postCorrectionGate = validateQuestionBeforeOutput({
    questionText: "Hypothetically, back to drone image streams, how would your router handle telemetry?",
    ledger: updatedLedger,
    allowHypotheticalShift: true,
  });
  assert.equal(postCorrectionGate.valid, false, "Rejected topic must remain permanently blocked after correction");

  // Authoritative prompt explicitly instructs model never to repeat rejected topics
  const promptSection = buildAuthoritativeGroundingPromptSection(updatedLedger);
  assert.match(promptSection, /FORBIDDEN \/ REJECTED ASSUMPTIONS.*drone/i);
});

test("Phase 2 SHIFT: Explicit hypothetical transfer framing passes gate while false ownership fails gate", () => {
  const ledger = buildSessionGroundingLedger({
    sessionId: "int_shift_framing",
    targetRole: "Software Engineer",
    projectName: "AI-Business-Builder",
    projectArchitecture: "Multi-agent workflow orchestrator",
    shiftScenario: {
      transformedDomain: "hospital_appointment_routing",
      transformedTitle: "Hospital Appointment Triage Queue",
      scenarioPrompt: "Apply concurrency limits to high-volume patient scheduling.",
    },
  });

  const properHypothetical = validateQuestionBeforeOutput({
    questionText:
      "Hypothetically, suppose you applied the same workflow retry patterns from your AI-Business-Builder to an unfamiliar hospital appointment triage queue—how would you prevent duplicate bookings?",
    ledger,
    allowHypotheticalShift: true,
  });
  assert.equal(properHypothetical.valid, true, `Properly labeled hypothetical failed: ${properHypothetical.reasons.join("; ")}`);

  const falseOwnership = validateQuestionBeforeOutput({
    questionText: "In your hospital appointment project, how did you prevent duplicate bookings?",
    ledger,
    allowHypotheticalShift: true,
  });
  assert.equal(falseOwnership.valid, false, "False project ownership must always be blocked");
});

test("Phase 3-5 Static Integrity Contracts: LiveRoom auto-evaluates on finish & Orchestrator prioritizes live AI", () => {
  const liveRoomSrc = fs.readFileSync(path.resolve("src/components/interview/LiveRoom.tsx"), "utf8");
  const reportPageSrc = fs.readFileSync(path.resolve("src/app/interviews/[id]/report/page.tsx"), "utf8");
  const orchSrc = fs.readFileSync(path.resolve("src/lib/services/adaptiveQuestionOrchestrator.ts"), "utf8");
  const edgeInterviewsSrc = fs.readFileSync(path.resolve("src/cloudflare/edgeInterviews.ts"), "utf8");

  assert.match(liveRoomSrc, /\/evaluate/, "LiveRoom handleEndInterview must initiate Stage 2 /evaluate automatically");
  assert.match(reportPageSrc, /Generating your Veyrai Scorecard/, "Report page must show 4-step automatic scorecard generation state");
  assert.match(reportPageSrc, /Your interview is saved\. You can safely return to the dashboard while evaluation completes\./);
  assert.match(reportPageSrc, /runAutomaticEvaluation/, "Report page must automatically trigger /evaluate without requiring manual Retry");
  assert.doesNotMatch(
    orchSrc,
    /!input\.deps\?\.llmTransport\s*\|\|\s*hasPreloadedCoding/,
    "Orchestrator must NOT bypass live AI coding generation just because preloaded fallback IDs exist"
  );
  assert.doesNotMatch(
    orchSrc,
    /!input\.deps\?\.llmTransport\s*\|\|\s*hasPreloadedSd/,
    "Orchestrator must NOT bypass live AI system design generation just because preloaded fallback IDs exist"
  );
  assert.match(edgeInterviewsSrc, /GROUNDING_CORRECTION_APPLIED/, "Edge interview handler must record correction telemetry & fairness exclusions");
  assert.equal(normalizeInterviewerRoleText("As a Mid-level, level Software Engineer candidate..."), "As a Mid-level Software Engineer candidate...");
});
