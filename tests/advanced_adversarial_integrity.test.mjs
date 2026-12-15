import test from "node:test";
import assert from "node:assert/strict";
import { AssessmentPolicyService } from "../src/lib/services/assessmentPolicyService.ts";
import { CodeEvolutionService } from "../src/lib/services/codeEvolutionService.ts";
import { AssessmentIntegrityEngine } from "../src/lib/services/assessmentIntegrityEngine.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";

test("Scenario A & Policy: Multi-Tier Assessment Policies and Controls", () => {
  const standardPolicy = AssessmentPolicyService.getRules("STANDARD");
  assert.equal(standardPolicy.pastePolicy, "SUPERVISED");
  assert.equal(standardPolicy.assistancePolicy, "RESTRICTED_ASSISTANCE");
  assert.equal(standardPolicy.detectPhones, false);
  assert.equal(standardPolicy.dynamicWatermark, true);

  const controlledPolicy = AssessmentPolicyService.getRules("CONTROLLED");
  assert.equal(controlledPolicy.pastePolicy, "SUPERVISED");
  assert.equal(controlledPolicy.assistancePolicy, "RESTRICTED_ASSISTANCE");
  assert.equal(controlledPolicy.detectPhones, false);
  assert.equal(controlledPolicy.dynamicWatermark, true);
  assert.equal(controlledPolicy.enforceFullscreen, true);

  const proctoredPolicy = AssessmentPolicyService.getRules("PROCTORED");
  assert.equal(proctoredPolicy.pastePolicy, "SUPERVISED");
  assert.equal(proctoredPolicy.assistancePolicy, "RESTRICTED_ASSISTANCE");
  assert.equal(proctoredPolicy.detectPhones, true);
  assert.equal(proctoredPolicy.dynamicWatermark, true);
  assert.equal(proctoredPolicy.monitorCameraAttention, true);

  const highAssurancePolicy = AssessmentPolicyService.getRules("HIGH_ASSURANCE");
  assert.equal(highAssurancePolicy.pastePolicy, "STRICT");
  assert.equal(highAssurancePolicy.assistancePolicy, "CONTROLLED_EXAMINATION");
  assert.equal(highAssurancePolicy.detectPhones, true);
  assert.equal(highAssurancePolicy.dynamicWatermark, true);
  assert.equal(highAssurancePolicy.mandatoryHumanReview, true);

  // Policy resolution from interview blueprint
  const resolved = AssessmentPolicyService.resolveEffectivePolicy({
    blueprint: JSON.stringify({ policyTier: "HIGH_ASSURANCE" }),
  });
  assert.equal(resolved.pastePolicy, "STRICT");
  assert.equal(resolved.assistancePolicy, "CONTROLLED_EXAMINATION");
});

test("Scenario B: Code Evolution Delta Analysis & Burst Detection", () => {
  // Test 1: Organic typing (single character or short word)
  const organicDelta = CodeEvolutionService.evaluateCodeDelta(
    "def two_sum(nums, target):",
    "def two_sum(nums, target): ",
    150,
    "typing"
  );
  assert.equal(organicDelta.isSuspiciousBurst, false, "Organic typing must not be flagged");

  // Test 2: Rapid massive paste/burst (>80 characters in <300ms)
  const fullSolution = `def two_sum(nums, target):
    lookup = {}
    for i, num in enumerate(nums):
        complement = target - num
        if complement in lookup:
            return [lookup[complement], i]
        lookup[num] = i
    return []`;

  const burstDelta = CodeEvolutionService.evaluateCodeDelta(
    fullSolution,
    "",
    120, // 120ms
    "typing"
  );
  assert.equal(burstDelta.isSuspiciousBurst, true, "Instant complete solution insertion must be flagged as burst");
  assert.ok(burstDelta.reason?.includes("Rapid code insertion"));

  // Test 3: Large unexplained code block insertion (>150 characters)
  const extremeDelta = CodeEvolutionService.evaluateCodeDelta(
    "A".repeat(200),
    "",
    500,
    "typing"
  );
  assert.equal(extremeDelta.isSuspiciousBurst, true, "Massive character jump must be flagged");
});

test("Scenario C: Code Evolution Timeline Profiling (Organic vs Step-Jump)", () => {
  const startTime = Date.now();

  // Profile 1: Organic Developer Progression
  const organicSnapshots = [
    {
      id: "s1",
      timestamp: startTime,
      codeLength: 20,
      lineCount: 1,
      deltaCharacters: 20,
      source: "init",
      timeSinceStartSeconds: 0,
    },
    {
      id: "s2",
      timestamp: startTime + 3000,
      codeLength: 35,
      lineCount: 2,
      deltaCharacters: 15,
      source: "typing",
      timeSinceStartSeconds: 3,
    },
    {
      id: "s3",
      timestamp: startTime + 7000,
      codeLength: 60,
      lineCount: 4,
      deltaCharacters: 25,
      source: "typing",
      timeSinceStartSeconds: 7,
    },
    {
      id: "s4",
      timestamp: startTime + 12000,
      codeLength: 95,
      lineCount: 6,
      deltaCharacters: 35,
      source: "typing",
      timeSinceStartSeconds: 12,
    },
  ];

  const organicMetrics = CodeEvolutionService.analyzeTimeline(organicSnapshots);
  assert.equal(organicMetrics.growthProfile, "INCREMENTAL_ORGANIC");
  assert.equal(organicMetrics.suspiciousLargeInsertionsCount, 0);

  // Profile 2: Discontinuous Step Jump (Pasting full solution immediately)
  const stepJumpSnapshots = [
    {
      id: "sj1",
      timestamp: startTime,
      codeLength: 20,
      lineCount: 1,
      deltaCharacters: 20,
      source: "init",
      timeSinceStartSeconds: 0,
    },
    {
      id: "sj2",
      timestamp: startTime + 200, // 200ms after init
      codeLength: 350, // 330 chars added instantly
      lineCount: 18,
      deltaCharacters: 330,
      source: "typing",
      timeSinceStartSeconds: 0,
    },
  ];

  const stepJumpMetrics = CodeEvolutionService.analyzeTimeline(stepJumpSnapshots);
  assert.equal(stepJumpMetrics.growthProfile, "STEP_JUMP_SUSPICIOUS");
  assert.ok(stepJumpMetrics.largestSingleInsertion >= 330);
});

test("Scenario D: Centralized Assessment Integrity Engine — Multi-Signal Evaluation", () => {
  // Test D1: Clean session (baseline candidate)
  const cleanSummary = {
    fullscreenExits: 0,
    tabSwitches: 0,
    blurEvents: 0,
    pastesRecorded: 0,
    cameraAnomalies: 0,
    multiFaceEvents: 0,
    audioAnomalies: 0,
    concurrentSessions: 0,
    adherenceScore: 100,
    overallFlag: "NORMAL",
    events: [],
  };

  const cleanEval = AssessmentIntegrityEngine.evaluateSession({
    assessmentId: "clean_session_1",
    summary: cleanSummary,
    policyTier: "PROCTORED",
  });

  assert.equal(cleanEval.riskTier, "LOW");
  assert.equal(cleanEval.adherenceScore, 100);
  assert.equal(cleanEval.recommendation, "PROCEED");
  assert.equal(cleanEval.indicators.length, 0);

  // Test D2: Phone detected in assessment area
  const phoneSummary = {
    ...cleanSummary,
    phoneDetections: 2,
    events: [],
  };

  const phoneEval = AssessmentIntegrityEngine.evaluateSession({
    assessmentId: "phone_session_1",
    summary: phoneSummary,
    policyTier: "HIGH_ASSURANCE",
  });

  assert.ok(phoneEval.compositeRiskScore >= 50, "Phone detection must generate significant risk indicator");
  assert.ok(phoneEval.indicators.some((ind) => ind.signalName === "PHONE_DETECTED"));
  assert.equal(phoneEval.recommendation, "MANUAL_AUDIT_RECOMMENDED");

  // Test D3: Downward reading glance pattern & blocked pastes under strict policy
  const proctorSummary = {
    ...cleanSummary,
    readingGlancesCount: 3,
    blockedPastesCount: 2,
    events: [],
  };

  const proctorEval = AssessmentIntegrityEngine.evaluateSession({
    assessmentId: "proctor_session_1",
    summary: proctorSummary,
    policyTier: "HIGH_ASSURANCE",
  });

  assert.ok(proctorEval.indicators.some((ind) => ind.signalName === "DOWNWARD_READING_DETECTED"));
  assert.ok(proctorEval.indicators.some((ind) => ind.signalName === "PASTE_BLOCKED"));
});

test("Scenario E: Adaptive Technical Verification & Live Challenge Mutation", () => {
  const currentQuestion = "Walk me through how your distributed indexing pipeline handles backpressure.";

  // Case 1: Standard answer without anomalous indicators -> continues normally
  const normalDecision = InterviewStrategyEngine.decideNextStep(
    {
      intent: "answer",
      answerCompleteness: "complete",
      meaning: "Candidate gave complete explanation of queues and worker pools",
      keyClaims: ["Kafka partition consumers", "Circuit breaker on batch writes"],
    },
    currentQuestion,
    2,
    1800,
    {
      integrityAnomalyNoted: false,
      readingGlanceObserved: false,
      pasteObserved: false,
    }
  );

  assert.notEqual(normalDecision.action, "ADAPTIVE_VERIFICATION");

  // Case 2: Candidate reading from phone/notes (downward glance observed)
  // Interviewer must challenge their internal mental model with direct probing question
  const probeDecision = InterviewStrategyEngine.decideNextStep(
    {
      intent: "answer",
      answerCompleteness: "complete",
      meaning: "Candidate recited fluent definition of token bucket rate limiter",
      keyClaims: ["Token bucket algorithm", "Redis atomic decrement"],
    },
    currentQuestion,
    2, // even turn
    1600,
    {
      integrityAnomalyNoted: true,
      readingGlanceObserved: true,
      pasteObserved: false,
    }
  );

  assert.equal(probeDecision.action, "ADAPTIVE_VERIFICATION");
  assert.ok(probeDecision.directive.includes("Independently verify candidate's internal mental model"));
  assert.equal(probeDecision.behaviorMode, "CHALLENGING");

  // Case 3: Live Challenge Mutation on odd turns when integrity anomaly is noted
  const mutationDecision = InterviewStrategyEngine.decideNextStep(
    {
      intent: "answer",
      answerCompleteness: "complete",
      meaning: "Candidate provided complete solution",
      keyClaims: [],
    },
    currentQuestion,
    3, // odd turn
    1500,
    {
      integrityAnomalyNoted: true,
      readingGlanceObserved: false,
      pasteObserved: true,
    }
  );

  assert.equal(mutationDecision.action, "LIVE_MUTATION");
  assert.ok(mutationDecision.directive.includes("Mutate the active technical problem constraints"));
  assert.equal(mutationDecision.behaviorMode, "CHALLENGING");
});

test("Scenario F: Strict Anti-Paste Enforcement vs Supervised Auditing", () => {
  const strictRules = AssessmentPolicyService.getRules("HIGH_ASSURANCE");
  assert.equal(strictRules.pastePolicy, "STRICT");

  const supervisedRules = AssessmentPolicyService.getRules("PROCTORED");
  assert.equal(supervisedRules.pastePolicy, "SUPERVISED");

  const standardRules = AssessmentPolicyService.getRules("STANDARD");
  assert.equal(standardRules.pastePolicy, "SUPERVISED");
});

test("Scenario G: Dynamic Candidate-Specific Watermark Generation", () => {
  const candidateId = "candidate_12345";
  const email = "dilip@example.com";

  // Deterministic candidate hash function matching DynamicAssessmentWatermark
  const getCandidateHash = (id, mail) => {
    const raw = `${id}:${mail || "anonymous"}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash << 5) - hash + raw.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(8, "0").toUpperCase();
  };

  const hash1 = getCandidateHash(candidateId, email);
  const hash2 = getCandidateHash(candidateId, email);
  assert.equal(hash1, hash2, "Candidate hash must be stable and deterministic");
  assert.equal(hash1.length, 8, "Hash must be 8 hex characters");

  // Different candidate produces different hash
  const hash3 = getCandidateHash("candidate_99999", "other@example.com");
  assert.notEqual(hash1, hash3, "Different candidates must produce unique forensic watermarks");
});
