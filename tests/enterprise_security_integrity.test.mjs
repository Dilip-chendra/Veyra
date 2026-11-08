import test from "node:test";
import assert from "node:assert/strict";
import { AssessmentSessionService } from "../src/lib/services/assessmentSessionService.ts";
import { AssessmentPolicyService } from "../src/lib/services/assessmentPolicyService.ts";
import { CodeSimilarityService } from "../src/lib/services/codeSimilarityService.ts";
import { AssessmentIntegrityEngine } from "../src/lib/services/assessmentIntegrityEngine.ts";

test("AssessmentSessionService - Cryptographic Token Signing & Verification", () => {
  const tokenPayload = {
    assessmentId: "interview_123",
    userId: "user_456",
    orgId: "org_789",
    policyTier: "PROCTORED",
    durationMinutes: 45,
  };

  const { token, sessionId, expiresAt } = AssessmentSessionService.signAssessmentToken(tokenPayload);
  assert.ok(typeof token === "string" && token.length > 20, "Signed token must be generated");
  assert.ok(typeof sessionId === "string" && sessionId.startsWith("asess_"));
  assert.ok(expiresAt > Date.now());

  const verified = AssessmentSessionService.verifyAssessmentToken(token);
  assert.ok(verified !== null, "Valid token must pass verification");
  assert.equal(verified.assessmentId, "interview_123");
  assert.equal(verified.userId, "user_456");
  assert.equal(verified.policyTier, "PROCTORED");

  // Verify tampering rejection
  const tamperedToken = token.slice(0, -6) + "xxxxxx";
  const tamperedResult = AssessmentSessionService.verifyAssessmentToken(tamperedToken);
  assert.equal(tamperedResult, null, "Tampered token must be rejected");
});

test("AssessmentSessionService - Concurrency & Heartbeat Tracking", () => {
  const assessmentId = "assessment_concurrent_test";
  const userId = "candidate_1";

  // First client connects
  const res1 = AssessmentSessionService.registerHeartbeat({
    assessmentId,
    userId,
    sessionId: "client_device_a",
  });
  assert.equal(res1.hasConcurrentSession, false, "First device session has no concurrency");

  // Second client connects with different sessionId for the same assessment within 45s
  const res2 = AssessmentSessionService.registerHeartbeat({
    assessmentId,
    userId,
    sessionId: "client_device_b",
  });
  assert.equal(res2.hasConcurrentSession, true, "Second simultaneous client session must be detected");
  assert.equal(res2.originalSessionId, "client_device_a");

  // Terminate device a
  AssessmentSessionService.terminateSession(assessmentId, "client_device_a");

  // Next heartbeat from device b
  const res3 = AssessmentSessionService.registerHeartbeat({
    assessmentId,
    userId,
    sessionId: "client_device_b",
  });
  assert.equal(res3.hasConcurrentSession, false, "Concurrency clears when active session terminates");
});

test("AssessmentPolicyService - Policy Tiers & Enforcement Rules", () => {
  const standardRules = AssessmentPolicyService.getRules("STANDARD");
  assert.equal(standardRules.enforceFullscreen, false);
  assert.equal(standardRules.auditClipboardPastes, false);

  const proctoredRules = AssessmentPolicyService.getRules("PROCTORED");
  assert.equal(proctoredRules.enforceFullscreen, true);
  assert.equal(proctoredRules.monitorCameraAttention, true);
  assert.equal(proctoredRules.detectMultipleFaces, true);
  assert.equal(proctoredRules.auditClipboardPastes, true);

  const highAssuranceRules = AssessmentPolicyService.getRules("HIGH_ASSURANCE");
  assert.equal(highAssuranceRules.mandatoryHumanReview, true);
  assert.equal(highAssuranceRules.concealHiddenTests, true);
  assert.equal(highAssuranceRules.enableCodeSimilarity, true);

  // Resolve effective policy on mock interview
  const interviewMock = {
    blueprint: JSON.stringify({ secureAssessmentMode: true, policyTier: "HIGH_ASSURANCE" }),
  };
  const effective = AssessmentPolicyService.resolveEffectivePolicy(interviewMock);
  assert.equal(effective.tier, "HIGH_ASSURANCE");
  assert.equal(effective.mandatoryHumanReview, true);
});

test("CodeSimilarityService - Structural Normalization & Canonical Solution Matching", () => {
  const canonicalSolution = `
    function twoSum(nums, target) {
      // Find two numbers that sum up to target using hash map
      const map = new Map();
      for (let i = 0; i < nums.length; i++) {
        const diff = target - nums[i];
        if (map.has(diff)) {
          return [map.get(diff), i];
        }
        map.set(nums[i], i);
      }
      return [];
    }
  `;

  // Candidate solution with identical algorithmic structure
  const candidateSolution = `
    /* Hash table solution */
    function twoSum(nums, target) {
      const map = new Map();
      for (let i = 0; i < nums.length; i++) {
        const diff = target - nums[i];
        if (map.has(diff)) {
          return [map.get(diff), i];
        }
        map.set(nums[i], i);
      }
      return [];
    }
  `;

  const comparison = CodeSimilarityService.calculateSimilarity(candidateSolution, canonicalSolution);
  assert.ok(comparison.similarityScore >= 85, `Structural similarity should exceed 85%, got: ${comparison.similarityScore}%`);
  assert.equal(comparison.isHighlySimilar, true, "High structural similarity should trigger audit flag");

  // Unrelated code should not match
  const unrelatedCode = `
    class Node {
      constructor(val) {
        this.val = val;
        this.next = null;
      }
    }
  `;
  const diffComparison = CodeSimilarityService.calculateSimilarity(candidateSolution, unrelatedCode);
  assert.ok(diffComparison.similarityScore < 40, `Unrelated code similarity should be low, got: ${diffComparison.similarityScore}%`);
});

test("AssessmentIntegrityEngine - Objective Multi-Signal Risk Classification", () => {
  // Test Case 1: Clean candidate session
  const cleanSummary = {
    fullscreenExits: 0,
    tabSwitches: 0,
    blurEvents: 1,
    pastesRecorded: 0,
    cameraAnomalies: 0,
    multiFaceEvents: 0,
    concurrentSessions: 0,
    adherenceScore: 100,
    events: [],
    overallFlag: "NORMAL",
  };
  const cleanEval = AssessmentIntegrityEngine.evaluateSession({
    assessmentId: "clean_1",
    summary: cleanSummary,
  });
  assert.equal(cleanEval.riskTier, "LOW");
  assert.equal(cleanEval.recommendation, "PROCEED");
  assert.ok(cleanEval.adherenceScore >= 95);

  // Test Case 2: Session with anomalies (tab switches + external paste)
  const moderateSummary = {
    fullscreenExits: 1,
    tabSwitches: 3,
    blurEvents: 2,
    pastesRecorded: 1,
    cameraAnomalies: 1,
    multiFaceEvents: 0,
    concurrentSessions: 0,
    adherenceScore: 75,
    events: [],
    overallFlag: "NOTED_ANOMALIES",
  };
  const modEval = AssessmentIntegrityEngine.evaluateSession({
    assessmentId: "mod_1",
    summary: moderateSummary,
  });
  assert.ok(modEval.riskTier === "MEDIUM" || modEval.riskTier === "HIGH");
  assert.ok(modEval.indicators.length >= 3);

  // Test Case 3: Critical session with concurrent session conflict and multi-face
  const criticalSummary = {
    fullscreenExits: 4,
    tabSwitches: 5,
    blurEvents: 4,
    pastesRecorded: 3,
    cameraAnomalies: 4,
    multiFaceEvents: 2,
    concurrentSessions: 1,
    codeSimilarityScore: 92,
    adherenceScore: 20,
    events: [],
    overallFlag: "MANUAL_REVIEW_RECOMMENDED",
  };
  const critEval = AssessmentIntegrityEngine.evaluateSession({
    assessmentId: "crit_1",
    summary: criticalSummary,
  });
  assert.equal(critEval.riskTier, "CRITICAL");
  assert.equal(critEval.recommendation, "INVESTIGATION_REQUIRED");
  assert.ok(critEval.summaryStatement.includes("human review required"));
});
