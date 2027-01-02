/**
 * Single Source of Truth — Veyrai Assessment Report View Model
 *
 * Consumed uniformly by:
 * 1. In-app authenticated Scorecard (/interviews/[id]/report)
 * 2. Branded A4 White/Ivory PDF Report Exporter
 * 3. Social PNG Skill Card Exporter (1080x1350 Portrait & 1200x627 Landscape)
 * 4. Candidate-Controlled Shareable Verification Page (/verify/report/[token])
 * 5. Institution & Authorized White-Label Reports
 *
 * Strictly preserves original scores, enforces the Evidence Sufficiency Gate,
 * and never invents scores, percentiles, rankings, or verified status for missing evidence.
 */

import { hasOrgFeature, parseEnabledFeatures } from "../services/tenantAccessService.ts";
import type { AssessmentIntegrityMode, IntegrityClassification } from "../../types/index.ts";
import {
  buildIntegrityEvidenceReportView,
  type IntegrityEvidenceRow,
} from "../integrity/sharedIntegrityEngine.ts";

export type ReportQualityState =
  | "COMPLETED"
  | "LIMITED_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "ASSESSMENT_PROCESSING"
  | "EVALUATION_UNAVAILABLE"
  | "HUMAN_REVIEW_REQUIRED";

export type DeltaPassportRelationState =
  | "EVIDENCE_ACCEPTED"
  | "ASSESSMENT_OBSERVED"
  | "ADDITIONAL_EVIDENCE_REQUIRED"
  | "HUMAN_REVIEW_REQUIRED"
  | "SELF_REPORTED_SKILL"
  | "NOT_LINKED_INCOMPLETE";

export interface ReportCompetencyItem {
  id: string;
  name: string;
  status: string;
  isAssessed: boolean;
  score: number | null;
  ratingOutOf5: number | null;
  confidence: string | null;
  weight: number | null;
  rationale: string;
  supportingCitations: string[];
  supportingQuestions: string[];
}

export interface ReportAreaItem {
  area: string;
  reason: string;
  impact: string;
}

export interface ReportEvidenceItem {
  competency: string;
  quote: string;
  context: string;
}

export interface ReportQuestionItem {
  index: number;
  stage: string;
  question: string;
  answerSummary: string;
  verbatimQuote: string;
  competency: string;
  recommendedPractice: string;
  pacingSeconds: number | null;
}

export interface ReportBrandingInfo {
  mode: "VEYRAI" | "INSTITUTION_POWERED_BY_VEYRAI" | "WHITE_LABEL";
  issuerName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  poweredByText: string | null;
  website: string;
}

export interface DeltaSkillLinkageItem {
  skillSlug: string;
  displayName: string;
  relationState: DeltaPassportRelationState;
  observedLevel: string;
  independentScore: number | null;
}

export interface AssessmentReportViewModel {
  publicReportRef: string;
  internalSessionId: string | null;
  candidateDisplayName: string;
  roleTitle: string;
  assessmentTypeLabel: string;
  assessedAtIso: string;
  assessedAtFormatted: string;
  durationMinutes: number;
  qualityState: ReportQualityState;
  statusBadgeLabel: string;
  authenticityLabel: string;
  hasVerifiedScore: boolean;
  overallScore: number | null;
  overallScoreDisplay: string;
  performanceBandLabel: string | null;
  evidenceCoveragePct: number | null;
  confidenceLabel: string | null;
  evidenceGateResult: string | null;
  missingEvidenceGuidance: string[];
  executiveSummary: string;
  competencies: ReportCompetencyItem[];
  strengths: string[];
  areasForDevelopment: ReportAreaItem[];
  supportingEvidence: ReportEvidenceItem[];
  questionBreakdown: ReportQuestionItem[];
  roadmapRecommendations: string[];
  trainingSummary: string | null;
  trainingExercises: Array<{ title: string; exerciseType: string; snippet: string; content: string }>;
  projectEvaluation: any | null;
  integrityAndLimitations: {
    integrityMode?: AssessmentIntegrityMode;
    integrityClassification?: IntegrityClassification;
    integrityClassificationLabel?: string;
    evidenceChecks?: IntegrityEvidenceRow[];
    overallFlag: string | null;
    riskTier: string | null;
    adherenceScore: number | null;
    tabSwitches: number;
    fullscreenExits: number;
    blockedPastesCount: number;
    pastesRecorded: number;
    cameraAnomalies: number;
    multiFaceEvents: number;
    phoneDetections: number;
    concurrentSessions: number;
    codeSimilarityScore: number;
    readingGlancesCount: number;
    events: any[];
    reviewerActions: any[];
    limitations: string;
    humanReviewNotice: string;
    humanReviewRequired: boolean;
  };
  methodology: string;
  deltaIntegration: {
    relationState: DeltaPassportRelationState;
    relationLabel: string;
    explanation: string;
    linkedSkills: DeltaSkillLinkageItem[];
  };
  branding: ReportBrandingInfo;
  questionsAskedCount: number;
  questionsAnsweredCount: number;
  technicalTasksCompleted: number;
  technicalMetadata: {
    evaluationProvider: string;
    evaluationModel: string;
    rubricVersion: string;
    rubricCategory: string;
    evaluationTimestamp: string | null;
    fallbackActivated: boolean;
    fallbackLabel: string | null;
    wasRegenerated: boolean;
    regenerationHistory: any[];
    internalSessionId: string;
  };
  workforceStudioSummary?: {
    runId: string;
    scenarioId: string;
    scenarioTitle: string;
    rubricVersion: string;
    overallScore: number | null;
    executionMethodLabel: string;
    boundaryMetrics?: Record<string, any> | null;
    forkVerdict?: string | null;
    forkSummary?: string | null;
    dimensions?: any[];
    completedAtIso?: string;
  } | null;
}

export function cleanReportText(val: unknown): string {
  return String(val ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/<\/?candidate_context>/gi, "")
    .replace(/"referenceSolutionPython"\s*:\s*"[^"]*"/g, "[REDACTED_REFERENCE_SOLUTION]")
    .replace(/"hiddenTestCases"\s*:\s*\[[\s\S]*?\]/g, "[REDACTED_HIDDEN_TESTS]")
    .replace(/\bdef\s+[a-z_][a-z0-9_]*\([^)]*\):[\s\S]{0,600}?(?=\n\n|$)/gi, (block) =>
      block.includes("referenceSolution") ? "[REDACTED_INTERNAL_CODE]" : block
    )
    .trim();
}

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val !== "string") return val as T;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

/**
 * Generates a deterministic public-friendly opaque report reference (e.g. VYR-RPT-8F2A-41C9)
 * so exports & shared links never leak internal DB CUIDs/Session IDs.
 */
export function buildPublicReportReference(sessionOrReportId: string): string {
  const src = cleanReportText(sessionOrReportId) || "VEYRAI";
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < src.length; i++) {
    const ch = src.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  const partA = h1.toString(36).toUpperCase().padStart(4, "0").slice(0, 4);
  const partB = h2.toString(36).toUpperCase().padStart(4, "0").slice(0, 4);
  return `VYR-RPT-${partA}-${partB}`;
}

export function formatScoreInterpretationLabel(score: number | null): string | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  if (score >= 85) return "Strong Demonstration";
  if (score >= 70) return "Proficient Demonstration";
  if (score >= 50) return "Developing Demonstration";
  return "Foundational Demonstration";
}

export function buildAssessmentReportBranding(orgBrand?: {
  displayName?: string | null;
  slug?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  enabledFeaturesJson?: string | null;
  partnerTier?: string | null;
  commercialModel?: string | null;
} | null): ReportBrandingInfo {
  if (!orgBrand || !orgBrand.displayName) {
    return {
      mode: "VEYRAI",
      issuerName: "Veyrai",
      logoUrl: "/logo.png",
      primaryColor: "#635BEE",
      secondaryColor: "#B4A8FF",
      poweredByText: null,
      website: "veyrai.world",
    };
  }

  const features = orgBrand.enabledFeaturesJson
    ? parseEnabledFeatures(orgBrand.enabledFeaturesJson)
    : ["CUSTOM_BRANDING"];
  const hasCustomBrand = hasOrgFeature(features as any, "CUSTOM_BRANDING");
  if (!hasCustomBrand) {
    return {
      mode: "VEYRAI",
      issuerName: "Veyrai",
      logoUrl: "/logo.png",
      primaryColor: "#635BEE",
      secondaryColor: "#B4A8FF",
      poweredByText: null,
      website: "veyrai.world",
    };
  }

  const isWhiteLabelTier =
    orgBrand.commercialModel === "MODEL_E_DEDICATED_WHITE_LABEL" ||
    orgBrand.partnerTier === "RESELLER_OEM" ||
    orgBrand.partnerTier === "CUSTOM_ENTERPRISE";

  return {
    mode: isWhiteLabelTier ? "WHITE_LABEL" : "INSTITUTION_POWERED_BY_VEYRAI",
    issuerName: cleanReportText(orgBrand.displayName),
    logoUrl: orgBrand.logoUrl || null,
    primaryColor: orgBrand.primaryColor || "#635BEE",
    secondaryColor: orgBrand.secondaryColor || "#B4A8FF",
    poweredByText: "Powered by Veyrai",
    website: "veyrai.world",
  };
}

export function buildAssessmentReportViewModel(params: {
  interview: any;
  report: any;
  trainingPlan?: any;
  candidateSummary?: { name?: string | null; maskedEmail?: string | null } | null;
  organizationBrand?: any | null;
  deltaLinkedSkills?: DeltaSkillLinkageItem[] | null;
  publicMode?: boolean;
}): AssessmentReportViewModel {
  const { interview, report, trainingPlan, candidateSummary, organizationBrand, deltaLinkedSkills, publicMode } = params;
  const sessionId = cleanReportText(interview?.id || "");
  const publicReportRef = buildPublicReportReference(report?.id || sessionId || "REPORT");

  const comm = parseJsonSafe<Record<string, any>>(report?.communicationObservations, {});
  const prob = parseJsonSafe<Record<string, any>>(report?.problemSolvingObservations, {});
  const pdo = parseJsonSafe<Record<string, any>>(report?.projectDepthObservations, {});
  const interviewBp = parseJsonSafe<Record<string, any>>(interview?.blueprint, {});

  const rubricScores = report?.rubricScores || prob.rubricScores || null;
  const evidenceSufficiency = report?.evidenceSufficiency || comm.evidenceSufficiency || prob.evidenceSufficiency || null;
  const assessmentStatus = report?.assessmentStatus || comm.assessmentStatus || null;
  const fallbackActivated = Boolean(report?.fallbackActivated ?? comm.fallbackActivated);

  const rawScore = report?.overallScore ?? rubricScores?.overallScore ?? rubricScores?.overallComposite ?? null;
  const numericScore = typeof rawScore === "number" && Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : null;

  const evalTimestamp = report?.evaluationTimestamp || comm.evaluationTimestamp || report?.createdAt || interview?.completedAt || interview?.createdAt || null;
  const assessedDateObj = evalTimestamp ? new Date(evalTimestamp) : new Date();
  const assessedAtIso = Number.isNaN(assessedDateObj.getTime()) ? new Date().toISOString() : assessedDateObj.toISOString();
  const assessedAtFormatted = assessedDateObj.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  // Integrity audit & human review detection
  let integrityAudit = report?.integrityAudit || comm.integrityAudit || null;
  if (!integrityAudit && interview?.integritySummary) {
    integrityAudit = parseJsonSafe(interview.integritySummary, null);
  }
  const hasSevereIntegrityFlag =
    Boolean(integrityAudit?.overallFlag === "FLAGGED") ||
    Boolean(integrityAudit?.riskTier === "HIGH" || integrityAudit?.riskTier === "CRITICAL");
  const isDeltaDisputed = Boolean(
    deltaLinkedSkills?.some((s) => s.relationState === "HUMAN_REVIEW_REQUIRED")
  );

  // Quality State Resolution (strict Evidence Sufficiency Gate truthfulness)
  const isPendingReview =
    assessmentStatus === "ASSESSMENT_PENDING_REVIEW" ||
    (fallbackActivated && numericScore === null);
  const isProcessing = !report && interview?.status === "COMPLETED";
  const isInsufficient =
    !isPendingReview &&
    !isProcessing &&
    (evidenceSufficiency?.gateStatus === "INSUFFICIENT_EVIDENCE" ||
      assessmentStatus === "INSUFFICIENT_EVIDENCE" ||
      assessmentStatus === "INCOMPLETE_INSUFFICIENT_EVIDENCE" ||
      numericScore === null);
  const isLimited =
    !isPendingReview &&
    !isProcessing &&
    !isInsufficient &&
    (evidenceSufficiency?.gateStatus === "LIMITED_EVIDENCE" ||
      assessmentStatus === "PARTIALLY_COMPLETED_LIMITED_EVIDENCE");

  let qualityState: ReportQualityState = "COMPLETED";
  if (isProcessing) qualityState = "ASSESSMENT_PROCESSING";
  else if (isPendingReview) qualityState = "EVALUATION_UNAVAILABLE";
  else if (isInsufficient) qualityState = "INSUFFICIENT_EVIDENCE";
  else if (hasSevereIntegrityFlag || isDeltaDisputed) qualityState = "HUMAN_REVIEW_REQUIRED";
  else if (isLimited) qualityState = "LIMITED_EVIDENCE";

  const hasVerifiedScore =
    numericScore !== null &&
    qualityState !== "INSUFFICIENT_EVIDENCE" &&
    qualityState !== "EVALUATION_UNAVAILABLE" &&
    qualityState !== "ASSESSMENT_PROCESSING";

  const overallScore = hasVerifiedScore ? numericScore : null;

  const statusBadgeMap: Record<ReportQualityState, string> = {
    COMPLETED: "Evidence Verified",
    LIMITED_EVIDENCE: "Partial Evidence — Calibrated",
    INSUFFICIENT_EVIDENCE: "Assessment Incomplete · More Evidence Needed",
    ASSESSMENT_PROCESSING: "Assessment Processing",
    EVALUATION_UNAVAILABLE: "Evaluation Unavailable · Pending Review",
    HUMAN_REVIEW_REQUIRED: "Human Review Required",
  };

  const authenticityLabelMap: Record<ReportQualityState, string> = {
    COMPLETED: "Report Authenticity Verified",
    LIMITED_EVIDENCE: "Report Verified · Limited Scope",
    INSUFFICIENT_EVIDENCE: "Score Not Available · Incomplete Evidence",
    ASSESSMENT_PROCESSING: "Verification In Progress",
    EVALUATION_UNAVAILABLE: "Evaluation Pending Confirmation",
    HUMAN_REVIEW_REQUIRED: "Awaiting Human Reviewer Determination",
  };

  const evalCoverageRaw =
    report?.assessmentCoverage ??
    prob.assessmentCoverage ??
    evidenceSufficiency?.metrics?.evidenceCoveragePercentage ??
    null;
  const evidenceCoveragePct =
    typeof evalCoverageRaw === "number" && Number.isFinite(evalCoverageRaw)
      ? Math.max(0, Math.min(100, Math.round(evalCoverageRaw)))
      : null;

  const rawConfidence =
    report?.scoreConfidence ||
    prob.scoreConfidence ||
    (typeof report?.confidenceScore === "number"
      ? report.confidenceScore >= 0.8
        ? "HIGH"
        : report.confidenceScore >= 0.55
        ? "MEDIUM"
        : "LOW"
      : null);
  const confidenceLabel = hasVerifiedScore && rawConfidence ? String(rawConfidence).toUpperCase() : null;

  // Unify Competencies cleanly (avoiding duplicated competency blocks)
  const competencies: ReportCompetencyItem[] = [];
  const rawDetailed = Array.isArray(report?.competenciesDetailed || prob.competenciesDetailed)
    ? (report?.competenciesDetailed || prob.competenciesDetailed)
    : [];

  if (rawDetailed.length > 0) {
    for (const c of rawDetailed) {
      const status = String(c.status || "NOT_ASSESSED");
      const score =
        typeof c.scoreOutOf100 === "number" && Number.isFinite(c.scoreOutOf100) && status !== "NOT_ASSESSED" && status !== "SKIPPED"
          ? Math.max(0, Math.min(100, Math.round(c.scoreOutOf100)))
          : null;
      const ratingOutOf5 = typeof c.rating === "number" && score !== null ? c.rating : null;
      const citations = Array.isArray(c.evidence)
        ? c.evidence.map((e: any) => cleanReportText(e?.quote || "")).filter(Boolean)
        : [];
      competencies.push({
        id: cleanReportText(c.id || c.name || "comp"),
        name: cleanReportText(c.name || "Technical Competency"),
        status,
        isAssessed: score !== null && status === "ASSESSED",
        score,
        ratingOutOf5,
        confidence: score !== null ? cleanReportText(c.confidence || confidenceLabel || "MEDIUM") : null,
        weight: typeof c.weight === "number" ? c.weight : null,
        rationale: cleanReportText(c.reasoning || ""),
        supportingCitations: citations,
        supportingQuestions: Array.isArray(c.supportingQuestions)
          ? c.supportingQuestions.map((q: any) => cleanReportText(q)).filter(Boolean)
          : [],
      });
    }
  } else if (rubricScores) {
    const dimDefs: Array<{ key: string; fallbackKey?: string; label: string }> = [
      { key: "technicalCorrectness", fallbackKey: "technicalDepth", label: "Technical Correctness & Foundations" },
      { key: "problemDecomposition", fallbackKey: "problemSolving", label: "Problem Decomposition & Structure" },
      { key: "edgeCaseHandling", label: "Edge-Case & Resilience Handling" },
      { key: "algorithmicEfficiency", fallbackKey: "codeQuality", label: "Algorithmic & Coding Efficiency" },
      { key: "architecturalTradeoffs", fallbackKey: "systemDesign", label: "Architectural & Operational Trade-Offs" },
      { key: "reliabilityAndSecurity", label: "Reliability & Security Foundations" },
      { key: "communicationClarity", fallbackKey: "communication", label: "Communication Clarity & Pacing" },
    ];
    for (const def of dimDefs) {
      const v2 = rubricScores[def.key];
      const v1 = def.fallbackKey ? rubricScores[def.fallbackKey] : undefined;
      const score =
        v2 && typeof v2 === "object" && typeof v2.score === "number"
          ? Math.max(0, Math.min(100, Math.round(v2.score)))
          : typeof v1 === "number"
          ? Math.max(0, Math.min(100, Math.round(v1)))
          : null;
      const status =
        v2 && typeof v2 === "object" && v2.status
          ? String(v2.status)
          : score !== null
          ? "DEMONSTRATED"
          : "NOT_ASSESSED";
      const citations = Array.isArray(v2?.evidenceQuotes)
        ? v2.evidenceQuotes.map((q: any) => cleanReportText(q?.quote || "")).filter(Boolean)
        : [];
      competencies.push({
        id: def.key,
        name: def.label,
        status,
        isAssessed: score !== null,
        score,
        ratingOutOf5: score !== null ? Number((score / 20).toFixed(1)) : null,
        confidence: score !== null ? confidenceLabel : null,
        weight: null,
        rationale: cleanReportText(v2?.rationale || ""),
        supportingCitations: citations,
        supportingQuestions: [],
      });
    }
  }

  const rawStrengths = report?.strengths || prob.strengths || [];
  const strengths: string[] = Array.isArray(rawStrengths)
    ? rawStrengths.map((s: any) => cleanReportText(s)).filter(Boolean)
    : [];

  const rawGaps = parseJsonSafe<any[]>(report?.gaps, []);
  const areasForDevelopment: ReportAreaItem[] = (Array.isArray(rawGaps) ? rawGaps : [])
    .map((g: any) => {
      if (typeof g === "string") {
        const clean = cleanReportText(g);
        return clean ? { area: "Development Area", reason: clean, impact: "" } : null;
      }
      if (!g || typeof g !== "object") return null;
      const area = cleanReportText(g.area || g.topic || "");
      const reason = cleanReportText(g.reason || g.description || g.detail || "");
      const impact = cleanReportText(g.impact || "");
      if (!area && !reason && !impact) return null;
      return { area: area || "Focused Skill Area", reason, impact };
    })
    .filter((x): x is ReportAreaItem => x !== null);

  const rawEvidence = parseJsonSafe<any[]>(report?.technicalEvidence, []);
  const supportingEvidence: ReportEvidenceItem[] = (Array.isArray(rawEvidence) ? rawEvidence : [])
    .map((item: any) => ({
      competency: cleanReportText(item?.competency || item?.topic || "Verified Competency"),
      quote: cleanReportText(item?.evidenceQuote || item?.quote || item?.summary || ""),
      context: cleanReportText(item?.context || ""),
    }))
    .filter((e) => e.quote.length > 0);

  const rawQuestions = parseJsonSafe<any[]>(report?.questionBreakdown, []);
  const questionBreakdown: ReportQuestionItem[] = (Array.isArray(rawQuestions) ? rawQuestions : []).map((q: any, idx: number) => ({
    index: idx + 1,
    stage: cleanReportText(q?.stage || "Assessment"),
    question: cleanReportText(q?.question || q?.questionText || ""),
    answerSummary: cleanReportText(q?.answerSummary || q?.candidateSummary || "No answer recorded."),
    verbatimQuote: cleanReportText(q?.verbatimQuote || ""),
    competency: cleanReportText(q?.demonstratedCompetency || ""),
    recommendedPractice: cleanReportText(q?.recommendedPractice || ""),
    pacingSeconds: typeof q?.turnPacingSeconds === "number" ? q.turnPacingSeconds : null,
  }));

  const rawRecs = parseJsonSafe<any[]>(report?.recommendations, []);
  const roadmapRecommendations: string[] = (Array.isArray(rawRecs) ? rawRecs : [])
    .map((r: any) =>
      typeof r === "string"
        ? cleanReportText(r)
        : [cleanReportText(r?.title || ""), cleanReportText(r?.description || "")].filter(Boolean).join(": ")
    )
    .filter(Boolean);

  const trainingExercises = Array.isArray(trainingPlan?.exercises)
    ? trainingPlan.exercises.map((ex: any) => ({
        title: cleanReportText(ex.title || "Practice Drill"),
        exerciseType: cleanReportText(ex.exerciseType || "DRILL"),
        snippet: cleanReportText(
          String(ex.content || ex.instructions || ex.prompt || "")
            .replace(/^###\s+[^\n]+\n+/gm, "")
            .replace(/###\s+/g, "")
            .replace(/\*\*/g, "")
            .replace(/`+/g, "")
            .replace(/\n+/g, " ")
        ).slice(0, 180),
        content: String(ex.content || ""),
      }))
    : [];

  const questionsAskedCount = Number(report?.questionsAskedCount ?? prob.questionsAskedCount ?? evidenceSufficiency?.metrics?.questionsPresented ?? questionBreakdown.length);
  const questionsAnsweredCount = Number(report?.questionsAnsweredCount ?? prob.questionsAnsweredCount ?? evidenceSufficiency?.metrics?.questionsAnswered ?? 0);
  const technicalTasksCompleted = Number(report?.technicalTasksCompleted ?? prob.technicalTasksCompleted ?? evidenceSufficiency?.metrics?.codingSubmissionsReceived ?? 0);

  const missingEvidenceGuidance: string[] = [];
  if (!hasVerifiedScore) {
    if (questionsAnsweredCount < 2) {
      missingEvidenceGuidance.push("Provide complete spoken or written responses to core technical prompts.");
    }
    if (technicalTasksCompleted === 0 && ["CODING", "MIXED", "SYSTEM_DESIGN"].includes(String(interview?.interviewType || "MIXED"))) {
      missingEvidenceGuidance.push("Submit at least one executable coding solution or architecture defense.");
    }
    if (missingEvidenceGuidance.length === 0) {
      missingEvidenceGuidance.push("Complete a follow-up session with verified technical answers so Veyrai can calibrate an evidence-backed score.");
    }
  }

  // DELTA Passport Linkage State (strictly never marks incomplete sessions as verified)
  let deltaRelationState: DeltaPassportRelationState = hasVerifiedScore ? "ASSESSMENT_OBSERVED" : "NOT_LINKED_INCOMPLETE";
  if (!hasVerifiedScore) {
    deltaRelationState = "NOT_LINKED_INCOMPLETE";
  } else if (isDeltaDisputed || hasSevereIntegrityFlag) {
    deltaRelationState = "HUMAN_REVIEW_REQUIRED";
  } else if (deltaLinkedSkills && deltaLinkedSkills.length > 0) {
    if (deltaLinkedSkills.some((s) => s.relationState === "EVIDENCE_ACCEPTED")) {
      deltaRelationState = "EVIDENCE_ACCEPTED";
    } else if (deltaLinkedSkills.some((s) => s.relationState === "ADDITIONAL_EVIDENCE_REQUIRED")) {
      deltaRelationState = "ADDITIONAL_EVIDENCE_REQUIRED";
    } else if (deltaLinkedSkills.every((s) => s.relationState === "SELF_REPORTED_SKILL")) {
      deltaRelationState = "SELF_REPORTED_SKILL";
    }
  }

  const deltaLabels: Record<DeltaPassportRelationState, { label: string; explanation: string }> = {
    EVIDENCE_ACCEPTED: {
      label: "Evidence Accepted in DELTA",
      explanation: "Verified competency evidence from this session is active in your DELTA Skill Passport and eligible for policy-approved employer reuse.",
    },
    ASSESSMENT_OBSERVED: {
      label: "Assessment Observed (DELTA Eligible)",
      explanation: "This completed evaluation is recorded separately from self-reported résumé claims and can reduce repeated baseline testing on DELTA.",
    },
    ADDITIONAL_EVIDENCE_REQUIRED: {
      label: "Additional Evidence Required",
      explanation: "Recorded observations cover baseline concepts; specialized transfer or deep-dive checks may still be requested by employers.",
    },
    HUMAN_REVIEW_REQUIRED: {
      label: "Human Review Required",
      explanation: "Skill evidence requires employer or human reviewer confirmation before automatic reuse.",
    },
    SELF_REPORTED_SKILL: {
      label: "Self-Reported Skill Only",
      explanation: "Unverified résumé claims remain strictly separated from demonstrated skills and never mint verified passport credentials.",
    },
    NOT_LINKED_INCOMPLETE: {
      label: "Not Linked — Incomplete Assessment",
      explanation: "Incomplete assessments do not create verified DELTA Skill Passport evidence. Résumé claims remain unverified.",
    },
  };

  const rawType = String(interview?.interviewType || "TECHNICAL");
  const typeLabels: Record<string, string> = {
    CODING: "Live Coding Assessment",
    SYSTEM_DESIGN: "System Design Assessment",
    VOICE_INTERVIEW: "Adaptive Voice Interview",
    MIXED: "Technical & Coding Assessment",
    BEHAVIORAL: "Leadership & Behavioral Interview",
    PROJECT_DEFENSE: "Project Architecture Defense",
  };

  const branding = buildAssessmentReportBranding(organizationBrand);
  const projectEvaluation = report?.projectEvaluation || pdo.projectEvaluation || null;

  return {
    publicReportRef,
    internalSessionId: publicMode ? null : sessionId || null,
    candidateDisplayName: cleanReportText(candidateSummary?.name || "Candidate") || "Candidate",
    roleTitle: cleanReportText(interview?.role || "Technical Role"),
    assessmentTypeLabel: typeLabels[rawType] || rawType.replace(/_/g, " "),
    assessedAtIso,
    assessedAtFormatted,
    durationMinutes: Number(interview?.durationMinutes || 30),
    qualityState,
    statusBadgeLabel: statusBadgeMap[qualityState],
    authenticityLabel: authenticityLabelMap[qualityState],
    hasVerifiedScore,
    overallScore,
    overallScoreDisplay: hasVerifiedScore && overallScore !== null ? `${overallScore}/100` : "Score Not Available",
    performanceBandLabel: hasVerifiedScore ? formatScoreInterpretationLabel(overallScore) : null,
    evidenceCoveragePct,
    confidenceLabel,
    evidenceGateResult: evidenceSufficiency?.overallResult ? cleanReportText(evidenceSufficiency.overallResult) : null,
    missingEvidenceGuidance,
    executiveSummary:
      cleanReportText(report?.overallSummary || "") ||
      (qualityState === "INSUFFICIENT_EVIDENCE"
        ? "Insufficient technical evidence was captured during this session to establish a calibrated competency score."
        : "Assessment summary is being finalized from recorded session responses."),
    competencies,
    strengths,
    areasForDevelopment,
    supportingEvidence: publicMode ? supportingEvidence.slice(0, 4) : supportingEvidence,
    questionBreakdown: publicMode ? [] : questionBreakdown,
    roadmapRecommendations,
    trainingSummary: trainingPlan?.summary ? cleanReportText(trainingPlan.summary) : null,
    trainingExercises: publicMode ? [] : trainingExercises,
    projectEvaluation: publicMode ? null : projectEvaluation,
    integrityAndLimitations: (() => {
      const evidenceView = buildIntegrityEvidenceReportView({
        integrityAudit: integrityAudit as any,
        hasCodingArtifacts: technicalTasksCompleted > 0,
        hasVerifiedQuestions: questionsAnsweredCount > 0,
        isIncompleteEvidence: qualityState === "INSUFFICIENT_EVIDENCE",
      });
      return {
        integrityMode: evidenceView.mode,
        integrityClassification: evidenceView.classification,
        integrityClassificationLabel: evidenceView.classificationLabel,
        evidenceChecks: publicMode ? [] : evidenceView.rows,
        overallFlag: integrityAudit?.overallFlag || null,
        riskTier: integrityAudit?.riskTier || null,
        adherenceScore: typeof integrityAudit?.adherenceScore === "number" ? integrityAudit.adherenceScore : null,
        tabSwitches: Number(integrityAudit?.tabSwitches || 0),
        fullscreenExits: Number(integrityAudit?.fullscreenExits || 0),
        blockedPastesCount: Number(integrityAudit?.blockedPastesCount || 0),
        pastesRecorded: Number(integrityAudit?.pastesRecorded || 0),
        cameraAnomalies: Number(integrityAudit?.cameraAnomalies || 0),
        multiFaceEvents: Number(integrityAudit?.multiFaceEvents || 0),
        phoneDetections: Number(integrityAudit?.phoneDetections || 0),
        concurrentSessions: Number(integrityAudit?.concurrentSessions || 0),
        codeSimilarityScore: Number(integrityAudit?.codeSimilarityScore || 0),
        readingGlancesCount: Number(integrityAudit?.readingGlancesCount || 0),
        events: publicMode ? [] : Array.isArray(integrityAudit?.events) ? integrityAudit.events : [],
        reviewerActions: publicMode ? [] : Array.isArray(integrityAudit?.reviewerActions) ? integrityAudit.reviewerActions : [],
        limitations: cleanReportText(
          report?.limitations || evidenceView.limitationsDisclosure
        ),
        humanReviewNotice:
          evidenceView.technicalScoreIndependentNotice +
          " For all hiring and institutional decisions, human reviewer confirmation is required.",
        humanReviewRequired: hasSevereIntegrityFlag || isDeltaDisputed,
      };
    })(),
    methodology: cleanReportText(
      report?.methodology ||
        "Evaluated strictly from recorded verbal responses, technical explanations, and sandboxed code execution against structured 0–5 competency rubrics."
    ),
    deltaIntegration: {
      relationState: deltaRelationState,
      relationLabel: deltaLabels[deltaRelationState].label,
      explanation: deltaLabels[deltaRelationState].explanation,
      linkedSkills: Array.isArray(deltaLinkedSkills) ? deltaLinkedSkills : [],
    },
    branding,
    questionsAskedCount,
    questionsAnsweredCount,
    technicalTasksCompleted,
    technicalMetadata: {
      evaluationProvider: cleanReportText(report?.evaluationProvider || comm.evaluationProvider || "Veyrai Evidence Evaluator"),
      evaluationModel: cleanReportText(report?.evaluationModel || comm.evaluationModel || comm.rubricVersion || "v4.0"),
      rubricVersion: cleanReportText(report?.rubricVersion || comm.rubricVersion || "v4.0-evidence-grounded"),
      rubricCategory: cleanReportText(report?.rubricCategory || prob.rubricCategory || rawType),
      evaluationTimestamp: evalTimestamp ? String(evalTimestamp) : null,
      fallbackActivated,
      fallbackLabel: report?.fallbackLabel || comm.fallbackLabel || null,
      wasRegenerated: Boolean(report?.wasRegenerated),
      regenerationHistory: Array.isArray(report?.regenerationHistory) ? report.regenerationHistory : [],
      internalSessionId: sessionId,
    },
    workforceStudioSummary:
      interviewBp?.workforceStudioSummary && typeof interviewBp.workforceStudioSummary === "object"
        ? interviewBp.workforceStudioSummary
        : null,
  };
}
