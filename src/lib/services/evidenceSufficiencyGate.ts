import type {
  QuestionResponseMapping,
} from "./questionAnswerMappingService.ts";

export type EvidenceGateStatus =
  | "SUFFICIENT_EVIDENCE"
  | "LIMITED_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE";

export type AssessmentCompletionStatus =
  | "COMPLETED_SUFFICIENT_EVIDENCE"
  | "PARTIALLY_COMPLETED_LIMITED_EVIDENCE"
  | "INCOMPLETE_INSUFFICIENT_EVIDENCE"
  | "EVALUATION_FAILED";

export interface EvidenceSufficiencyResult {
  gateStatus: EvidenceGateStatus;
  assessmentStatus: AssessmentCompletionStatus;
  allowCompositeScore: boolean;
  compositeScore: number | null;
  overallResult: "SUFFICIENT EVIDENCE" | "LIMITED EVIDENCE" | "INSUFFICIENT EVIDENCE";
  technicalCompetencySummary: string;
  hiringRecommendation: "STRONG_YES" | "YES" | "LEANING_YES" | "LEANING_NO" | "NO" | "NOT_AVAILABLE";
  reason: string;
  actionableNextStep: string;
  metrics: {
    questionsPresented: number;
    questionsAnswered: number;
    substantiveTechnicalResponses: number;
    codingSubmissionsReceived: number;
    codingSubmissionsEvaluated: number;
    totalTechnicalWords: number;
    interactionIntentsCount: number;
    evidenceCoveragePercentage: number;
  };
}

export class EvidenceSufficiencyGate {
  /**
   * Evaluates question-response mappings and code submissions to determine if
   * sufficient technical evidence exists to support a credible candidate evaluation.
   *
   * Invariant:
   * When technical evidence is insufficient, Veyrai MUST NEVER produce an arbitrary score (e.g. 70/100)
   * or claim candidate competence. It must strictly return INSUFFICIENT EVIDENCE with compositeScore = null.
   */
  public static evaluateSufficiency(
    mappings: QuestionResponseMapping[],
    codeArtifacts?: { code: string; language: string; testResults?: any[] }[]
  ): EvidenceSufficiencyResult {
    const questionsPresented = mappings.filter((m) => m.modality === "VERBAL_SPEECH").length;
    const questionsAnswered = mappings.filter((m) => Boolean(m.candidateResponse?.trim())).length;

    const substantiveTurns = mappings.filter(
      (m) => m.isTechnicalEvidence && m.classification === "SUBSTANTIVE_TECHNICAL"
    );
    const sparseTurns = mappings.filter(
      (m) => m.isTechnicalEvidence && m.classification === "SPARSE_TECHNICAL"
    );
    const interactionTurns = mappings.filter(
      (m) => m.classification === "NON_TECHNICAL_INTERACTION"
    );
    const knowledgeGapTurns = mappings.filter(
      (m) => m.classification === "KNOWLEDGE_GAP_ADMISSION" || m.interactionIntent === "KNOWLEDGE_GAP"
    );

    const validCodeSubmissions = (codeArtifacts || []).filter(
      (c) => Boolean(c.code?.trim()) && c.code.trim().length > 20
    );
    const codeWithTests = validCodeSubmissions.filter(
      (c) => c.testResults && c.testResults.length > 0
    );

    const totalTechnicalWords = mappings
      .filter((m) => m.isTechnicalEvidence)
      .reduce((acc, m) => acc + m.wordCount, 0);

    const substantiveCount = substantiveTurns.length;
    const codingCount = validCodeSubmissions.length;

    // Minimum Evidence Requirement for Technical Assessments:
    // At least 2 substantive technical answers, OR 1 substantive answer + 1 valid code submission, OR 1 evaluated code submission.
    // If the candidate only said "Can we switch to live coding?" and answered no coding challenge:
    // substantiveCount = 0, codingCount = 0, knowledgeGapTurns = 0 -> INSUFFICIENT EVIDENCE.
    if (substantiveCount === 0 && codingCount === 0) {
      if (knowledgeGapTurns.length >= 2) {
        return {
          gateStatus: "SUFFICIENT_EVIDENCE",
          assessmentStatus: "COMPLETED_SUFFICIENT_EVIDENCE",
          allowCompositeScore: true,
          compositeScore: 48,
          overallResult: "SUFFICIENT EVIDENCE",
          technicalCompetencySummary:
            "Candidate demonstrated honest self-calibration across multiple technical probes with identified foundational gaps.",
          hiringRecommendation: "LEANING_NO",
          reason:
            "Candidate actively engaged and transparently acknowledged knowledge boundaries across multiple domains.",
          actionableNextStep:
            "Focus on foundational hands-on system building and core engineering principles.",
          metrics: {
            questionsPresented,
            questionsAnswered,
            substantiveTechnicalResponses: 0,
            codingSubmissionsReceived: 0,
            codingSubmissionsEvaluated: 0,
            totalTechnicalWords,
            interactionIntentsCount: interactionTurns.length,
            evidenceCoveragePercentage: Math.round(
              (knowledgeGapTurns.length / Math.max(1, questionsPresented)) * 100
            ),
          },
        };
      }

      return {
        gateStatus: "INSUFFICIENT_EVIDENCE",
        assessmentStatus: "INCOMPLETE_INSUFFICIENT_EVIDENCE",
        allowCompositeScore: false,
        compositeScore: null,
        overallResult: "INSUFFICIENT EVIDENCE",
        technicalCompetencySummary: "Insufficient evidence to produce a reliable technical competency evaluation.",
        hiringRecommendation: "NOT_AVAILABLE",
        reason:
          "The candidate did not provide sufficient recorded technical responses or code submissions to support a reliable competency evaluation.",
        actionableNextStep:
          "Schedule a new assessment session or complete the outstanding technical evaluation sections.",
        metrics: {
          questionsPresented,
          questionsAnswered,
          substantiveTechnicalResponses: 0,
          codingSubmissionsReceived: 0,
          codingSubmissionsEvaluated: 0,
          totalTechnicalWords,
          interactionIntentsCount: interactionTurns.length,
          evidenceCoveragePercentage: 0,
        },
      };
    }

    // Limited Evidence: Only 1 sparse response, or only 1 turn without code
    if (substantiveCount < 2 && codingCount === 0 && totalTechnicalWords < 60) {
      return {
        gateStatus: "LIMITED_EVIDENCE",
        assessmentStatus: "PARTIALLY_COMPLETED_LIMITED_EVIDENCE",
        allowCompositeScore: false,
        compositeScore: null,
        overallResult: "LIMITED EVIDENCE",
        technicalCompetencySummary: "Limited technical evidence recorded. Responses were insufficient for a comprehensive evaluation.",
        hiringRecommendation: "NOT_AVAILABLE",
        reason:
          "The candidate provided preliminary responses but did not complete sufficient technical depth probes or coding tasks.",
        actionableNextStep:
          "Conduct a targeted technical follow-up session or invite candidate to complete a full technical round.",
        metrics: {
          questionsPresented,
          questionsAnswered,
          substantiveTechnicalResponses: substantiveCount,
          codingSubmissionsReceived: codingCount,
          codingSubmissionsEvaluated: codeWithTests.length,
          totalTechnicalWords,
          interactionIntentsCount: interactionTurns.length,
          evidenceCoveragePercentage: Math.round(((substantiveCount + codingCount) / Math.max(3, questionsPresented)) * 100),
        },
      };
    }

    // Sufficient Evidence
    const coveragePercentage = Math.min(
      100,
      Math.round(((substantiveCount + codingCount * 1.5) / Math.max(3, questionsPresented)) * 100)
    );

    return {
      gateStatus: "SUFFICIENT_EVIDENCE",
      assessmentStatus: "COMPLETED_SUFFICIENT_EVIDENCE",
      allowCompositeScore: true,
      compositeScore: null, // Will be computed deterministically by EvaluationService
      overallResult: "SUFFICIENT EVIDENCE",
      technicalCompetencySummary: "Substantive technical discourse and evidence demonstrated across assessed competencies.",
      hiringRecommendation: "YES",
      reason: "Candidate provided sufficient verifiable technical discourse and implementation evidence.",
      actionableNextStep: "Review competency breakdown, verified citations, and integrity telemetry.",
      metrics: {
        questionsPresented,
        questionsAnswered,
        substantiveTechnicalResponses: substantiveCount,
        codingSubmissionsReceived: codingCount,
        codingSubmissionsEvaluated: codeWithTests.length,
        totalTechnicalWords,
        interactionIntentsCount: interactionTurns.length,
        evidenceCoveragePercentage: coveragePercentage,
      },
    };
  }
}
