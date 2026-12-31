import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  analyzeVoiceEvidenceSignals,
  appendBoundedCodeSnapshot,
  appendWhiteboardHistory,
  auditWhiteboardVsExplanation,
  buildCodeModificationProbe,
  buildIntegrityEvidenceReportView,
  generateEquivalentCodingInputs,
} from "../src/lib/integrity/sharedIntegrityEngine.ts";
import { analyzeSystemDesignTopology } from "../src/lib/services/systemDesignTopologyService.ts";
import { buildAssessmentReportViewModel } from "../src/lib/reports/assessmentReportViewModel.ts";

const ROOT = process.cwd();

test("Phase 2 Voice Integrity: flags missing mic capture or excessive echoes without biometric claims", () => {
  const missingMic = analyzeVoiceEvidenceSignals({
    integrityMode: "VERIFIED_ASSESSMENT",
    inputMethod: "voice",
    micVerified: false,
    turnCount: 2,
  });
  assert.equal(missingMic.hasAnomaly, true);
  assert.equal(missingMic.recommendedAction, "OFFER_HUMAN_REVIEW");
  assert.ok(missingMic.emittedSignals.some((s) => s.eventType === "MISSING_AUDIO_EVIDENCE"));

  const echoSpike = analyzeVoiceEvidenceSignals({
    integrityMode: "VERIFIED_ASSESSMENT",
    echoRejectionsRecent: 4,
    turnCount: 3,
  });
  assert.equal(echoSpike.hasAnomaly, true);
  assert.equal(echoSpike.recommendedAction, "VERIFY_MIC");

  const practice = analyzeVoiceEvidenceSignals({
    integrityMode: "PRACTICE",
    micVerified: false,
    echoRejectionsRecent: 5,
    turnCount: 3,
  });
  assert.equal(practice.hasAnomaly, false);
});

test("Phase 2 Coding Integrity: modification probes, equivalent inputs, and bounded snapshots", () => {
  const equiv = generateEquivalentCodingInputs([{ name: "Base", input: "[2, 7, 11]", expected: "[0, 1]" }], 42);
  assert.ok(equiv.length >= 2);
  assert.ok(equiv.some((p) => p.input === "[]"));

  const hiddenFailProbe = buildCodeModificationProbe({
    code: "def twoSum(nums, target):\n  return [0, 1]",
    language: "python",
    problemTitle: "Two Sum",
    hiddenSummary: { total: 3, passed: 1, failed: 2, allPassed: false },
  });
  assert.equal(hiddenFailProbe.probeType, "EDGE_CASE");
  assert.match(hiddenFailProbe.prompt, /failed 2 hidden/i);

  const modProbe = buildCodeModificationProbe({
    code: "def twoSum(nums, target):\n  seen = {}\n  return []",
    language: "python",
    problemTitle: "Two Sum",
    passedAllPublic: true,
  });
  assert.equal(modProbe.probeType, "MODIFICATION");
  assert.ok(modProbe.targetSymbols.includes("twoSum"));

  let timeline = [];
  for (let i = 0; i < 35; i++) {
    timeline = appendBoundedCodeSnapshot(timeline, {
      id: `s_${i}`,
      timestamp: Date.now() + i,
      codeLength: 50 + i,
      lineCount: 3 + i,
      deltaCharacters: 1,
      source: "typing",
      timeSinceStartSeconds: i + 1,
    });
  }
  assert.equal(timeline.length, 30, "Code snapshot history must stay bounded");
});

test("Phase 2 System Design Integrity: detects verbal vs whiteboard contradictions and tracks diagram history", () => {
  const topology = analyzeSystemDesignTopology(
    [
      { id: "n1", type: "service", label: "Order API", config: { replicas: 1 } },
      { id: "n2", type: "database", label: "Orders Postgres", config: { replicas: 1 } },
    ],
    [{ id: "e1", from: "n1", to: "n2" }],
    "baseline"
  );

  const audit = auditWhiteboardVsExplanation(
    "We deploy a Redis cache in front of our multi-AZ database replicas with Kafka.",
    topology,
    2
  );
  assert.equal(audit.aligned, false);
  assert.ok(audit.contradictions.length >= 2);
  assert.ok(audit.freshScenarioPrompt);

  const wbHist = appendWhiteboardHistory([], {
    nodes: [{ id: "n1", type: "service", label: "Order API", x: 10, y: 10 }],
    edges: [],
  });
  assert.equal(wbHist.length, 1);
  assert.equal(wbHist[0].nodeCount, 1);
});

test("Phase 2 Integrity Evidence Report: separates score from integrity status and declares external device limitations", () => {
  const view = buildIntegrityEvidenceReportView({
    integrityAudit: {
      integrityMode: "VERIFIED_ASSESSMENT",
      integrityClassification: "REVIEW_REQUIRED",
      integrityClassificationLabel: "Review required",
      bulkInsertions: 1,
      screenShareState: "INTERRUPTED",
    },
    hasCodingArtifacts: true,
    hasVerifiedQuestions: true,
    dynamicVerificationsCompleted: 2,
  });
  assert.equal(view.classificationLabel, "Review required");
  assert.ok(view.rows.some((r) => r.label === "External device assistance" && r.status === "Not observable"));
  assert.ok(view.rows.some((r) => r.label === "Screen-share status" && r.status === "Interrupted"));
  assert.ok(view.rows.some((r) => r.label === "Technical follow-up verification" && r.status === "Completed"));

  const vm = buildAssessmentReportViewModel({
    interview: { id: "iv_1", role: "Backend Engineer", interviewType: "TECHNICAL", createdAt: new Date().toISOString() },
    report: {
      overallScore: 86,
      overallSummary: "Strong architecture reasoning.",
      competenciesDetailed: [],
      communication: {},
      problemSolving: { rubricScores: { overallScore: 86 } },
    },
  });
  assert.equal(vm.overallScore, 86);
  assert.ok(Array.isArray(vm.integrityAndLimitations.evidenceChecks));
  assert.ok(
    vm.integrityAndLimitations.evidenceChecks.some(
      (r) => r.label === "External device assistance" && r.status === "Not observable"
    )
  );

  // Node parity check: /api/code/execute enforces verifyHiddenTests
  const nodeExecSrc = fs.readFileSync(path.join(ROOT, "src/app/api/code/execute/route.ts"), "utf8");
  assert.match(nodeExecSrc, /verifyHiddenTests/);
  assert.match(nodeExecSrc, /hiddenTestsSummary/);
});
