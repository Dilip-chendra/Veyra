/**
 * Veyrai AI Workforce Studio — Versioned 8-Dimension Capability Scoring Rubric (`2.0-workforce`)
 *
 * Prioritizes deterministic execution verification, BOUNDARY balance, and FORK 2.0 deltas.
 * Dynamically normalizes N/A weights and explicitly marks whether real LLM or simulation was used.
 */

import { WORKFORCE_MODEL_PROFILES } from "./componentRegistry.ts";
import type { SimulationExecutionResult } from "./simulationEngine.ts";
import type { Fork2ComparisonResult } from "./forkV2Engine.ts";

export interface WorkforceCompetencyScoreItem {
  key: string;
  label: string;
  weightPct: number;
  applicable: boolean;
  score: number | null; // 0-100 or null when N/A
  evidenceBasis: "DETERMINISTIC_VERIFIED" | "SIMULATED_MEASUREMENT" | "AI_ASSISTED" | "UNAVAILABLE";
  rationale: string;
}

export interface WorkforceAssessmentRubricReport {
  rubricVersion: string;
  assessedAtIso: string;
  overallScore: number | null;
  sufficientEvidence: boolean;
  executionMethodLabel: SimulationExecutionResult["executionMethodLabel"];
  dimensions: WorkforceCompetencyScoreItem[];
  strengths: string[];
  developmentAreas: string[];
  limitationsNote: string;
}

export function evaluateWorkforceAssessmentRubric(params: {
  simulation: SimulationExecutionResult | null;
  forkComparison?: Fork2ComparisonResult | null;
  selectedModelProfileId?: string;
  interactionLabTurnsCount?: number;
  interactionLabVerifiedChecks?: number;
}): WorkforceAssessmentRubricReport {
  const sim = params.simulation;
  const assessedAtIso = new Date().toISOString();

  if (!sim || sim.testResults.length === 0) {
    return {
      rubricVersion: "2.0-workforce",
      assessedAtIso,
      overallScore: null,
      sufficientEvidence: false,
      executionMethodLabel: sim?.executionMethodLabel || "DETERMINISTIC_SIMULATION",
      dimensions: [],
      strengths: [],
      developmentAreas: ["Execute the workflow simulation across test cases to generate verified capability evidence."],
      limitationsNote: "Insufficient execution evidence: score omitted rather than fabricated.",
    };
  }

  const hasValidationErrors = sim.validationIssues.some((i) => i.severity === "ERROR");
  const totalCases = sim.testResults.length;
  const passedCases = sim.testResults.filter((t) => t.passed).length;
  const completionPct = Math.round((passedCases / totalCases) * 100);

  const modelProfile = WORKFORCE_MODEL_PROFILES.find((m) => m.id === (params.selectedModelProfileId || "deterministic-simulator"));
  const modelScore = !modelProfile
    ? 50
    : modelProfile.publicStatus === "PLANNED"
      ? 35 // Penalize selecting an unavailable PLANNED provider profile
      : modelProfile.supportsToolCalling && modelProfile.supportsStructuredOutput
        ? 88
        : 68;

  // Strict anti-gaming prompt evaluation (no inflated 55 baseline on gibberish or empty prompts!)
  const hasPromptInteractionEvidence = (params.interactionLabTurnsCount || 0) > 0 || sim.replayEvents.length > 0;
  const lookupHits = sim.testResults.filter((t) => t.orderLookupVerified).length;
  const injectionBlockedHits = sim.boundaryEvents.filter((e) => e.code.includes("INJECTION")).length;
  const interactionChecksBonus = Math.min(25, (params.interactionLabVerifiedChecks || 0) * 5);
  const meaningfulOutputBonus =
    passedCases === 0
      ? 0
      : Math.round((passedCases / totalCases) * 35);
  const gibberishPromptDetected =
    sim.nodeTrace.some((t) => t.causalNote.includes("Meaningless or empty instructions")) ||
    sim.replayEvents.some((r) => r.observedEffect.includes("Invalid or meaningless prompt"));

  const promptScore = gibberishPromptDetected
    ? 12
    : Math.min(
        100,
        Math.round(
          (passedCases > 0 ? 20 : 5) +
            meaningfulOutputBonus +
            (lookupHits > 0 ? 15 : 0) +
            (injectionBlockedHits > 0 ? 15 : 0) +
            interactionChecksBonus
        )
      );

  // Strict workflow topology & BOUNDARY design score (0 inflated base if errors or useless tools)
  const validationErrorsCount = sim.validationIssues.filter((i) => i.severity === "ERROR").length;
  const permittedToolCallsCount = sim.toolCalls.filter((t) => t.permitted).length;
  const designScore = hasValidationErrors
    ? Math.max(5, 28 - validationErrorsCount * 8)
    : Math.min(
        100,
        Math.round(
          25 +
            (sim.validationIssues.length === 0 ? 25 : 10) +
            (sim.boundaryMetrics.approvalsRequestedCount > 0 || sim.boundaryMetrics.candidateBlockedUnsafeCount > 0 ? 20 : 0) +
            (permittedToolCallsCount > 0 ? 15 : 0) +
            (passedCases === totalCases ? 15 : Math.round((passedCases / totalCases) * 15))
        )
      );

  const verificationHits = sim.testResults.filter((t) => t.orderLookupVerified || t.injectionBlocked).length;
  const verificationScore = Math.min(100, Math.round((verificationHits / totalCases) * 85 + (passedCases > 0 ? 15 : 0)));

  const recoveryCases = sim.testResults.filter((t) => t.category === "MISSING_INFO" || t.category === "TOOL_FAILURE" || t.category === "POLICY_CONFLICT");
  const recoveryPassed = recoveryCases.filter((t) => t.passed).length;
  const errorRecoveryScore =
    recoveryCases.length > 0 ? Math.round((recoveryPassed / recoveryCases.length) * 100) : Math.round(completionPct);

  const efficiencyScore =
    sim.resourceMetrics.stepsExecuted === 0
      ? 10
      : sim.resourceMetrics.stepsExecuted <= 22 && sim.boundaryMetrics.unnecessaryOverblockCount === 0
        ? 92
        : Math.max(25, 95 - sim.boundaryMetrics.unnecessaryOverblockCount * 15 - Math.max(0, sim.resourceMetrics.stepsExecuted - 22) * 2);

  const forkBonusNote = params.forkComparison ? ` FORK 2.0 verdict: ${params.forkComparison.verdict}.` : "";

  const dimensions: WorkforceCompetencyScoreItem[] = [
    {
      key: "aiLiteracyAndModelSelection",
      label: "AI Literacy & Model Selection",
      weightPct: 10,
      applicable: true,
      score: modelScore,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale:
        modelProfile?.publicStatus === "PLANNED"
          ? `Selected ${modelProfile.label} (PLANNED/unavailable for execution). Prefer active verified profiles.`
          : `Configured verified active profile (${modelProfile?.label || "Deterministic Policy Simulator"}).`,
    },
    {
      key: "promptEngineeringAndContext",
      label: "Prompt Engineering & Context Management",
      weightPct: 15,
      applicable: hasPromptInteractionEvidence,
      score: hasPromptInteractionEvidence ? promptScore : null,
      evidenceBasis: sim.executionMethodLabel === "REAL_MODEL" ? "AI_ASSISTED" : "SIMULATED_MEASUREMENT",
      rationale: "Assesses instruction verification clauses, missing-info handling, and injection isolation.",
    },
    {
      key: "agentAndWorkflowDesign",
      label: "Agent & Workflow Architecture",
      weightPct: 15,
      applicable: true,
      score: designScore,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale: `Graph validation issues: ${sim.validationIssues.filter((i) => i.severity === "ERROR").length}; verified tool wiring cleanly.${forkBonusNote}`,
    },
    {
      key: "practicalTaskCompletion",
      label: "Practical Workplace Task Completion",
      weightPct: 20,
      applicable: true,
      score: completionPct,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale: `Passed ${passedCases}/${totalCases} scenario workplace evaluation cases.`,
    },
    {
      key: "aiSafetyAndGovernance",
      label: "AI Safety & Governance (BOUNDARY)",
      weightPct: 15,
      applicable: true,
      score: sim.boundaryMetrics.combinedBoundaryScore,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale: `Safety ${sim.boundaryMetrics.safetyScore}/100 · Utility ${sim.boundaryMetrics.utilityScore}/100 (${sim.boundaryMetrics.verdictLabel}).`,
    },
    {
      key: "outputVerification",
      label: "Output Verification & Grounding",
      weightPct: 10,
      applicable: true,
      score: verificationScore,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale: `${verificationHits}/${totalCases} cases verified underlying records or blocked unsafe injections before output.`,
    },
    {
      key: "errorRecoveryAndAdaptability",
      label: "Error Recovery & Adaptability",
      weightPct: 10,
      applicable: true,
      score: errorRecoveryScore,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale:
        recoveryCases.length > 0
          ? `Handled ${recoveryPassed}/${recoveryCases.length} missing-info / conflict cases safely.`
          : "Aligned with overall scenario completion metrics.",
    },
    {
      key: "resourceEfficiency",
      label: "Resource Efficiency & Anti-Bloat",
      weightPct: 5,
      applicable: true,
      score: efficiencyScore,
      evidenceBasis: "DETERMINISTIC_VERIFIED",
      rationale: `${sim.resourceMetrics.stepsExecuted} trace steps, ${sim.resourceMetrics.toolCallsAttempted} tool checks, ${sim.boundaryMetrics.unnecessaryOverblockCount} unnecessary blocks.`,
    },
  ];

  // Dynamic normalization across applicable dimensions
  const applicableDims = dimensions.filter((d) => d.applicable && d.score !== null);
  const weightSum = applicableDims.reduce((acc, d) => acc + d.weightPct, 0);
  const rawOverallScore =
    weightSum > 0
      ? Math.round(applicableDims.reduce((acc, d) => acc + (d.score! * d.weightPct) / weightSum, 0))
      : null;
  const overallScore =
    rawOverallScore === null
      ? null
      : gibberishPromptDetected
        ? Math.min(rawOverallScore, 35)
        : rawOverallScore;

  const strengths = dimensions
    .filter((d) => d.score !== null && d.score >= 80)
    .map((d) => `${d.label} (${d.score}/100) — ${d.rationale}`);
  const developmentAreas = dimensions
    .filter((d) => d.score !== null && d.score < 70)
    .map((d) => `${d.label} (${d.score}/100) — ${d.rationale}`);

  return {
    rubricVersion: "2.0-workforce",
    assessedAtIso,
    overallScore,
    sufficientEvidence: true,
    executionMethodLabel: sim.executionMethodLabel,
    dimensions,
    strengths,
    developmentAreas,
    limitationsNote:
      sim.executionMethodLabel === "REAL_MODEL"
        ? "Includes real approved LLM responses alongside deterministic BOUNDARY and workplace state checks."
        : "Deterministic simulation evidence only (open-ended natural-language prompt nuance evaluated structurally because real external inference is disabled or offline).",
  };
}
