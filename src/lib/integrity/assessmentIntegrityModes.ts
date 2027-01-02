import type {
  AssessmentAssistancePolicy,
  AssessmentIntegrityMode,
  AssessmentPolicyTier,
  IntegrityClassification,
  PastePolicyMode,
} from "../../types/index.ts";

export interface IntegrityModeDefinition {
  mode: AssessmentIntegrityMode;
  label: string;
  aiPolicyLabel: string;
  purpose: string;
  mappedPolicyTier: AssessmentPolicyTier;
  assistancePolicy: AssessmentAssistancePolicy;
  pastePolicy: PastePolicyMode;
  allowExternalAiAssistance: boolean;
  allowAccessibilityTools: boolean;
  flagRapidBulkInsertion: boolean;
  requireServerQuestionBinding: boolean;
  requireFullscreenIfSupported: boolean;
  supportCameraControl: boolean;
  supportScreenShareControl: boolean;
  requireVoice: boolean;
  autoConnectVoice: boolean;
  allowCodeAndWorkflowPaste: boolean;
  concealHiddenTests: boolean;
  studentDisclosure: string;
  limitationsDisclosure: string;
}

export const INTEGRITY_MODE_DEFINITIONS: Readonly<Record<AssessmentIntegrityMode, IntegrityModeDefinition>> = {
  PRACTICE: {
    mode: "PRACTICE",
    label: "Practice Mode",
    aiPolicyLabel: "AI assistance allowed",
    purpose: "Self-paced learning, skill diagnostics, and interview preparation",
    mappedPolicyTier: "CONTROLLED",
    assistancePolicy: "OPEN_RESOURCE",
    pastePolicy: "STANDARD",
    allowExternalAiAssistance: true,
    allowAccessibilityTools: true,
    flagRapidBulkInsertion: false,
    requireServerQuestionBinding: true,
    requireFullscreenIfSupported: false,
    supportCameraControl: false,
    supportScreenShareControl: false,
    requireVoice: true,
    autoConnectVoice: true,
    allowCodeAndWorkflowPaste: true,
    concealHiddenTests: false,
    studentDisclosure:
      "Practice Mode: AI tools, notes, and accessibility software are allowed. Server state validation remains active for session reliability.",
    limitationsDisclosure:
      "Practice sessions track technical fluency for your personal growth without punitive integrity flagging.",
  },
  VERIFIED_ASSESSMENT: {
    mode: "VERIFIED_ASSESSMENT",
    label: "Verified Assessment Mode",
    aiPolicyLabel: "Unauthorized external assistance prohibited",
    purpose: "Institutional examinations, hiring screens, and independent skill verification",
    mappedPolicyTier: "HIGH_ASSURANCE",
    assistancePolicy: "CONTROLLED_EXAMINATION",
    pastePolicy: "SUPERVISED",
    allowExternalAiAssistance: false,
    allowAccessibilityTools: true,
    flagRapidBulkInsertion: true,
    requireServerQuestionBinding: true,
    requireFullscreenIfSupported: true,
    supportCameraControl: true,
    supportScreenShareControl: true,
    requireVoice: true,
    autoConnectVoice: true,
    allowCodeAndWorkflowPaste: false,
    concealHiddenTests: true,
    studentDisclosure:
      "Verified Assessment Mode: Independent work only. External AI copilots, browser automation, and unauthorized outside help are prohibited. Approved screen readers and accessibility tools remain permitted. Fullscreen, tab changes, editor bulk insertions, and optional consented camera/screen checks are logged as supporting signals—never unrelated clipboard contents or OS processes.",
    limitationsDisclosure:
      "Browser-based checks observe session state, timing, editor deltas, and consented camera/screen status. Second-device usage or external native overlays cannot be guaranteed observable from a standard browser.",
  },
  HUMAN_AI_COLLABORATION: {
    mode: "HUMAN_AI_COLLABORATION",
    label: "Human-AI Collaboration Mode (AI Workforce Studio)",
    aiPolicyLabel: "Approved AI assistance explicitly allowed (Veyrai FORK 2.0 + BOUNDARY)",
    purpose: "Evaluating AI prompting, agent workflow orchestration, BOUNDARY governance, and net human contribution",
    mappedPolicyTier: "CONTROLLED",
    assistancePolicy: "OPEN_RESOURCE",
    pastePolicy: "STANDARD",
    allowExternalAiAssistance: true,
    allowAccessibilityTools: true,
    flagRapidBulkInsertion: false,
    requireServerQuestionBinding: true,
    requireFullscreenIfSupported: false,
    supportCameraControl: false,
    supportScreenShareControl: false,
    requireVoice: false,
    autoConnectVoice: false,
    allowCodeAndWorkflowPaste: true,
    concealHiddenTests: true,
    studentDisclosure:
      "Human-AI Collaboration Mode (AI Workforce Studio): Text-first interactive workspace with approved AI models, prompt editing, workflow construction, and BOUNDARY governance. Voice/microphone is NOT required or auto-connected, and approved AI assistance is evaluated via FORK 2.0 rather than flagged as misconduct.",
    limitationsDisclosure:
      "Assessment evaluates prompt quality, workflow architecture, BOUNDARY enforcement balance, deterministic outcomes, and paired FORK 2.0 baseline comparisons.",
  },
};

export function normalizeIntegrityMode(
  rawMode?: string | null,
  policyTier?: string | null,
  proctoringMode?: string | null,
  interviewType?: string | null
): AssessmentIntegrityMode {
  const modeNorm = String(rawMode || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (modeNorm === "PRACTICE" || modeNorm === "PRACTICE_MODE") return "PRACTICE";
  if (
    modeNorm === "HUMAN_AI_COLLABORATION" ||
    modeNorm === "FORK" ||
    modeNorm === "COLLABORATIVE" ||
    modeNorm === "AI_ASSISTED"
  ) {
    return "HUMAN_AI_COLLABORATION";
  }
  if (
    modeNorm === "VERIFIED_ASSESSMENT" ||
    modeNorm === "VERIFIED" ||
    modeNorm === "HIGH_ASSURANCE" ||
    modeNorm === "EXAM" ||
    modeNorm === "PROCTORED"
  ) {
    return "VERIFIED_ASSESSMENT";
  }

  const tierNorm = String(policyTier || "").trim().toUpperCase();
  if (tierNorm === "HIGH_ASSURANCE" || tierNorm === "PROCTORED") return "VERIFIED_ASSESSMENT";

  const procNorm = String(proctoringMode || "").trim().toUpperCase();
  if (procNorm === "STRICT") return "VERIFIED_ASSESSMENT";
  if (procNorm === "LIGHT") return "PRACTICE";

  const ivType = String(interviewType || "").trim().toUpperCase();
  if (ivType === "FORK") return "HUMAN_AI_COLLABORATION";

  return "VERIFIED_ASSESSMENT";
}

export function resolveIntegrityModeConfig(input: {
  integrityMode?: string | null;
  policyTier?: string | null;
  proctoringMode?: string | null;
  interviewType?: string | null;
  requireCamera?: boolean | null;
  requireScreenShare?: boolean | null;
  allowTextMode?: boolean | null;
  blueprint?: Record<string, any> | null;
}): IntegrityModeDefinition & {
  requireCamera: boolean;
  requireScreenShare: boolean;
  allowTextMode: boolean;
  requireVoice: boolean;
  autoConnectVoice: boolean;
} {
  const bp = input.blueprint || {};
  const mode = normalizeIntegrityMode(
    input.integrityMode ?? bp.integrityMode ?? bp.assessmentIntegrityMode,
    input.policyTier ?? bp.policyTier,
    input.proctoringMode ?? bp.proctoringMode,
    input.interviewType
  );
  const base = INTEGRITY_MODE_DEFINITIONS[mode];

  const allowTextMode =
    typeof input.allowTextMode === "boolean"
      ? input.allowTextMode
      : typeof bp.allowTextMode === "boolean"
      ? bp.allowTextMode
      : true;

  const requireCamera =
    mode === "VERIFIED_ASSESSMENT" &&
    (typeof input.requireCamera === "boolean"
      ? input.requireCamera
      : typeof bp.requireCamera === "boolean"
      ? bp.requireCamera
      : bp.policyTier === "HIGH_ASSURANCE" || bp.proctoringMode === "STRICT");

  const requireScreenShare =
    mode === "VERIFIED_ASSESSMENT" &&
    (typeof input.requireScreenShare === "boolean"
      ? input.requireScreenShare
      : typeof bp.requireScreenShare === "boolean"
      ? bp.requireScreenShare
      : false);

  return {
    ...base,
    requireCamera,
    requireScreenShare,
    allowTextMode,
  };
}

export const INTEGRITY_CLASSIFICATION_LABELS: Readonly<Record<IntegrityClassification, string>> = {
  NO_MATERIAL_ANOMALIES: "No material anomalies observed",
  LIMITED_VERIFICATION: "Limited verification",
  REVIEW_REQUIRED: "Review required",
  ASSESSMENT_INTERRUPTED: "Assessment interrupted",
  INSUFFICIENT_EVIDENCE: "Insufficient evidence",
  CONFIRMED_POLICY_VIOLATION: "Confirmed policy violation following appropriate verification",
};

export function getIntegrityClassificationLabel(
  status?: IntegrityClassification | string | null
): string {
  if (!status) return INTEGRITY_CLASSIFICATION_LABELS.LIMITED_VERIFICATION;
  return (
    INTEGRITY_CLASSIFICATION_LABELS[status as IntegrityClassification] ||
    INTEGRITY_CLASSIFICATION_LABELS.REVIEW_REQUIRED
  );
}
