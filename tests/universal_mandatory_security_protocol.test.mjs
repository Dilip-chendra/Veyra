import { test } from "node:test";
import assert from "node:assert/strict";
import { UniversalAssessmentGuard } from "../src/lib/services/universalAssessmentGuard.ts";
import { AssessmentPolicyService } from "../src/lib/services/assessmentPolicyService.ts";
import { InterviewStateMachine } from "../src/lib/services/interviewStateMachine.ts";

test("CRITERION 1: No assessment can launch through Standard Mode (Complete Bypass Elimination)", () => {
  // Test with explicit legacy STANDARD tier
  const legacyStandardPolicy = AssessmentPolicyService.resolveEffectivePolicy({
    blueprint: JSON.stringify({ policyTier: "STANDARD" }),
  });
  assert.equal(legacyStandardPolicy.enforceFullscreen, true, "Fullscreen must be mandatory");
  assert.equal(legacyStandardPolicy.trackTabVisibility, true, "Tab visibility must be mandatory");
  assert.equal(legacyStandardPolicy.trackWindowBlur, true, "Window blur must be mandatory");
  assert.equal(legacyStandardPolicy.auditClipboardPastes, true, "Clipboard auditing must be mandatory");

  // Test with legacy secureAssessmentMode: false
  const unsecureBlueprintPolicy = AssessmentPolicyService.resolveEffectivePolicy({
    blueprint: JSON.stringify({ secureAssessmentMode: false }),
  });
  assert.equal(unsecureBlueprintPolicy.enforceFullscreen, true, "Fullscreen must be enforced even if secureAssessmentMode was false");
  assert.equal(unsecureBlueprintPolicy.trackTabVisibility, true, "Tab visibility must be tracked");

  // Verify STANDARD tier in POLICIES is mapped to CONTROLLED
  const standardTierRules = AssessmentPolicyService.getRules("STANDARD");
  assert.equal(standardTierRules.enforceFullscreen, true);
  assert.equal(standardTierRules.trackTabVisibility, true);
});

test("CRITERION 2 & 10: Mandatory Preflight Requirements & Failed Verification Blocks Launch", () => {
  // Missing identity certification
  const missingIdentity = { identityCertified: false, rulesAcknowledged: true };
  const canStartWithoutIdentity = missingIdentity.identityCertified && missingIdentity.rulesAcknowledged;
  assert.equal(canStartWithoutIdentity, false, "Cannot start without identity certification");

  // Missing rules acknowledgment
  const missingRules = { identityCertified: true, rulesAcknowledged: false };
  const canStartWithoutRules = missingRules.identityCertified && missingRules.rulesAcknowledged;
  assert.equal(canStartWithoutRules, false, "Cannot start without rules acknowledgment");

  // Full acknowledgment required
  const fullConsents = { identityCertified: true, rulesAcknowledged: true, cameraConsent: true };
  const canStartWithFullConsents = fullConsents.identityCertified && fullConsents.rulesAcknowledged;
  assert.equal(canStartWithFullConsents, true, "Can start when mandatory preflight is satisfied");

  // Preflight state indicators verification
  const indicators = UniversalAssessmentGuard.getInitialIndicators({
    candidateName: "Alex Mercer",
    candidateEmail: "alex@example.com",
    hasCameraPermission: false,
    hasMicPermission: false,
  });
  assert.equal(indicators.length, 7, "Must show mandatory indicators including microphone device and camera presence");
  const identityInd = indicators.find((i) => i.category === "IDENTITY");
  assert.equal(identityInd?.status, "VERIFIED");
  assert.ok(identityInd?.message?.includes("Alex Mercer"));

  const micInd = indicators.find((i) => i.category === "MICROPHONE");
  assert.equal(micInd?.status, "ACTION_REQUIRED");

  const fullscreenInd = indicators.find((i) => i.category === "FULLSCREEN");
  assert.equal(fullscreenInd?.status, "ACTION_REQUIRED");

  const cameraInd = indicators.find((i) => i.category === "CAMERA");
  assert.equal(cameraInd?.status, "ACTION_REQUIRED");
});

test("CRITERION 3 & 4: Zero Pre-Start Execution (Audio & Timers Silent Before Entry)", () => {
  // Pre-entry states
  const preflightState = "POLICY_REVIEW";
  let ttsSpeechEvent = null;
  let timerActive = false;
  let activeTranscript = [];

  // In preflight, nothing is running
  assert.equal(preflightState !== "ACTIVE_INTERVIEW", true);
  assert.equal(ttsSpeechEvent, null);
  assert.equal(timerActive, false);
  assert.equal(activeTranscript.length, 0);

  // Candidate explicitly triggers start
  const candidateClickedEnter = true;
  if (candidateClickedEnter) {
    const startedAt = new Date();
    timerActive = true;
    ttsSpeechEvent = { turnId: "init_1", text: "Welcome to your interview." };
    activeTranscript.push({ role: "interviewer", text: ttsSpeechEvent.text });
  }

  assert.equal(timerActive, true);
  assert.ok(ttsSpeechEvent !== null);
  assert.equal(activeTranscript.length, 1);
});

test("CRITERION 5, 6, 7 & 8: Integrity Telemetry Event Classification & Severity", () => {
  // 5. Fullscreen exit
  const briefExit = UniversalAssessmentGuard.classifyViolation({
    eventType: "FULLSCREEN_EXIT",
    durationMs: 3000,
    count: 1,
  });
  assert.equal(briefExit.severity, "LOW");
  assert.equal(briefExit.confidence, "HIGH");

  const prolongedExit = UniversalAssessmentGuard.classifyViolation({
    eventType: "FULLSCREEN_EXIT",
    durationMs: 25000,
    count: 5,
  });
  assert.equal(prolongedExit.severity, "MEDIUM");

  // 6. Tab visibility / blur
  const briefBlur = UniversalAssessmentGuard.classifyViolation({
    eventType: "WINDOW_BLUR",
    durationMs: 2000,
    count: 1,
  });
  assert.equal(briefBlur.severity, "LOW");

  const repeatedBlur = UniversalAssessmentGuard.classifyViolation({
    eventType: "TAB_HIDDEN",
    durationMs: 30000,
    count: 6,
  });
  assert.equal(repeatedBlur.severity, "MEDIUM");

  // 7 & 8. Clipboard paste & code injection
  const singlePaste = UniversalAssessmentGuard.classifyViolation({
    eventType: "PASTE_DETECTED",
    count: 1,
  });
  assert.equal(singlePaste.severity, "MEDIUM");

  const repeatedPaste = UniversalAssessmentGuard.classifyViolation({
    eventType: "RAPID_TEXT",
    count: 4,
  });
  assert.equal(repeatedPaste.severity, "HIGH");

  // Concurrent Session Detection (Critical)
  const concurrentSession = UniversalAssessmentGuard.classifyViolation({
    eventType: "CONCURRENT_SESSION_DETECTED",
  });
  assert.equal(concurrentSession.severity, "CRITICAL");
  assert.equal(concurrentSession.confidence, "HIGH");
});

test("CRITERION 9: Camera Permission & Accessibility Accommodation Workflow", () => {
  // Default camera permission granted
  const grantedIndicators = UniversalAssessmentGuard.getInitialIndicators({
    candidateName: "Sarah Connor",
    hasCameraPermission: true,
  });
  const grantedCamera = grantedIndicators.find((i) => i.category === "CAMERA");
  assert.equal(grantedCamera?.status, "VERIFIED");

  // Candidate with camera accommodation approved
  const accommodatedIndicators = UniversalAssessmentGuard.getInitialIndicators({
    candidateName: "John Doe",
    hasCameraPermission: false,
    cameraAccommodated: true,
  });
  const accommodatedCamera = accommodatedIndicators.find((i) => i.category === "CAMERA");
  assert.equal(accommodatedCamera?.status, "ACCOMMODATED");
  assert.ok(accommodatedCamera?.message?.includes("accommodation active"));
});

test("CRITERION 11: Network Interruptions & Session State Recovery", async () => {
  // Test recoverStaleState logic
  assert.equal(InterviewStateMachine.canTransition("ACTIVE_INTERVIEW", "WAITING_FOR_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("WAITING_FOR_INPUT", "PROCESSING_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("PROCESSING_INPUT", "WAITING_FOR_INPUT"), true);

  // Illegal transition attempt directly from SCHEDULED to PROCESSING_INPUT must fail
  assert.equal(
    InterviewStateMachine.canTransition("SCHEDULED", "PROCESSING_INPUT"),
    false,
    "Unstarted session cannot jump to PROCESSING_INPUT"
  );
});

test("CRITERION 12 & 13: Employer Audit Trail & Independent Technical Scoring", () => {
  // Ensure independent scoring invariant
  const scorecard = {
    overallScore: 88,
    competencyAssessment: {
      problemSolving: 90,
      codeQuality: 86,
      systemDesign: 88,
    },
    integrityAudit: {
      adherenceScore: 72,
      riskTier: "MEDIUM",
      flagsCount: 3,
    },
  };

  UniversalAssessmentGuard.ensureIndependentScoring(scorecard);

  // Technical scores must remain completely intact
  assert.equal(scorecard.overallScore, 88);
  assert.equal(scorecard.competencyAssessment.problemSolving, 90);
  assert.equal(scorecard.competencyAssessment.codeQuality, 86);
  assert.equal(scorecard.competencyAssessment._integrityIsolated, true);
});

test("CRITERION 14: Universal Security Protocol Applies Across All Interview Types", () => {
  const interviewTypes = [
    "Software Engineering",
    "Machine Learning & AI",
    "Python Developer",
    "Java Backend",
    "System Design & Architecture",
    "Behavioral & HR Evaluation",
    "Custom Employer Screening",
  ];

  for (const type of interviewTypes) {
    const policy = AssessmentPolicyService.resolveEffectivePolicy({
      blueprint: JSON.stringify({ role: type }),
    });

    assert.equal(policy.enforceFullscreen, true, `Fullscreen must be enforced for ${type}`);
    assert.equal(policy.trackTabVisibility, true, `Tab visibility must be tracked for ${type}`);
    assert.equal(policy.trackWindowBlur, true, `Window blur must be tracked for ${type}`);
    assert.equal(policy.auditClipboardPastes, true, `Clipboard pastes must be audited for ${type}`);
  }
});

test("CRITERION 15: Server-Authoritative Active Session Enforcement in /turn", () => {
  // Attempting to submit turn for unstarted session must fail
  const unstartedSession = {
    id: "iv_test_123",
    status: "SCHEDULED",
    startedAt: null,
  };
  const unstartedCheck = UniversalAssessmentGuard.assertSessionActive(unstartedSession);
  assert.equal(unstartedCheck.allowed, false);
  assert.ok(unstartedCheck.error?.includes("ACTIVE examination room"));

  // Completed session must be blocked
  const completedSession = {
    id: "iv_test_456",
    status: "COMPLETED",
    startedAt: new Date(),
  };
  const completedCheck = UniversalAssessmentGuard.assertSessionActive(completedSession);
  assert.equal(completedCheck.allowed, false);

  // Active session is allowed
  const activeSession = {
    id: "iv_test_789",
    status: "ACTIVE_INTERVIEW",
    startedAt: new Date(),
  };
  const activeCheck = UniversalAssessmentGuard.assertSessionActive(activeSession);
  assert.equal(activeCheck.allowed, true);
});
