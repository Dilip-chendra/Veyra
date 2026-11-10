import type {
  AssessmentPolicyTier,
  AssessmentAssistancePolicy,
  PastePolicyMode,
} from "../../types/index.ts";

export interface PolicyRules {
  tier: AssessmentPolicyTier;
  title: string;
  description: string;
  assistancePolicy: AssessmentAssistancePolicy;
  pastePolicy: PastePolicyMode;
  detectPhones: boolean;
  dynamicWatermark: boolean;
  adaptiveFollowups: boolean;
  liveMutation: boolean;
  enforceFullscreen: boolean;
  trackTabVisibility: boolean;
  trackWindowBlur: boolean;
  monitorCameraAttention: boolean;
  detectMultipleFaces: boolean;
  auditClipboardPastes: boolean;
  enableCodeSimilarity: boolean;
  concealHiddenTests: boolean;
  mandatoryHumanReview: boolean;
}

export class AssessmentPolicyService {
  public static readonly POLICIES: Record<AssessmentPolicyTier, PolicyRules> = {
    STANDARD: {
      tier: "CONTROLLED",
      title: "Universal Examination Mode",
      description: "Standardized examination integrity protocol. Enforces fullscreen, tracks tab visibility, monitors blur, and audits clipboard actions.",
      assistancePolicy: "RESTRICTED_ASSISTANCE",
      pastePolicy: "SUPERVISED",
      detectPhones: false,
      dynamicWatermark: true,
      adaptiveFollowups: true,
      liveMutation: false,
      enforceFullscreen: true,
      trackTabVisibility: true,
      trackWindowBlur: true,
      monitorCameraAttention: false,
      detectMultipleFaces: false,
      auditClipboardPastes: true,
      enableCodeSimilarity: false,
      concealHiddenTests: false,
      mandatoryHumanReview: false,
    },
    CONTROLLED: {
      tier: "CONTROLLED",
      title: "Controlled Environment Mode",
      description: "Locks assessment into fullscreen mode. Monitors window blur, tab visibility shifts, and clipboard paste events with dynamic session watermarking.",
      assistancePolicy: "RESTRICTED_ASSISTANCE",
      pastePolicy: "SUPERVISED",
      detectPhones: false,
      dynamicWatermark: true,
      adaptiveFollowups: true,
      liveMutation: false,
      enforceFullscreen: true,
      trackTabVisibility: true,
      trackWindowBlur: true,
      monitorCameraAttention: false,
      detectMultipleFaces: false,
      auditClipboardPastes: true,
      enableCodeSimilarity: false,
      concealHiddenTests: false,
      mandatoryHumanReview: false,
    },
    PROCTORED: {
      tier: "PROCTORED",
      title: "Supervised Proctoring Mode",
      description: "Enterprise proctored assessment. Requires informed consent for on-device camera presence, device detection, eye-gaze tracking, and dynamic watermarks.",
      assistancePolicy: "RESTRICTED_ASSISTANCE",
      pastePolicy: "SUPERVISED",
      detectPhones: true,
      dynamicWatermark: true,
      adaptiveFollowups: true,
      liveMutation: true,
      enforceFullscreen: true,
      trackTabVisibility: true,
      trackWindowBlur: true,
      monitorCameraAttention: true,
      detectMultipleFaces: true,
      auditClipboardPastes: true,
      enableCodeSimilarity: true,
      concealHiddenTests: true,
      mandatoryHumanReview: false,
    },
    HIGH_ASSURANCE: {
      tier: "HIGH_ASSURANCE",
      title: "High-Assurance Examination Mode",
      description: "Maximum-security assessment. Enforces strict zero-paste policy, on-device mobile device detection, downward reading glance tracking, watermarking, and mandatory human review.",
      assistancePolicy: "CONTROLLED_EXAMINATION",
      pastePolicy: "STRICT",
      detectPhones: true,
      dynamicWatermark: true,
      adaptiveFollowups: true,
      liveMutation: true,
      enforceFullscreen: true,
      trackTabVisibility: true,
      trackWindowBlur: true,
      monitorCameraAttention: true,
      detectMultipleFaces: true,
      auditClipboardPastes: true,
      enableCodeSimilarity: true,
      concealHiddenTests: true,
      mandatoryHumanReview: true,
    },
  };

  /**
   * Retrieves policy rules for a given policy tier, defaulting to PROCTORED.
   */
  public static getRules(tier?: string | null): PolicyRules {
    const normalized = (tier || "PROCTORED").toUpperCase() as AssessmentPolicyTier;
    return this.POLICIES[normalized] || this.POLICIES.PROCTORED;
  }

  /**
   * Resolves effective policy from interview record and blueprint.
   */
  public static resolveEffectivePolicy(interview: { blueprint?: string | null }): PolicyRules {
    let tier: AssessmentPolicyTier = "PROCTORED";
    let customPastePolicy: PastePolicyMode | undefined;
    let customAssistancePolicy: AssessmentAssistancePolicy | undefined;

    try {
      if (interview.blueprint) {
        const bp = JSON.parse(interview.blueprint);
        if (bp.policyTier && bp.policyTier !== "STANDARD" && this.POLICIES[bp.policyTier as AssessmentPolicyTier]) {
          tier = bp.policyTier as AssessmentPolicyTier;
        } else {
          // Universal mandatory protocol: Default to PROCTORED or CONTROLLED
          tier = "PROCTORED";
        }
        if (bp.pastePolicy) customPastePolicy = bp.pastePolicy;
        if (bp.assistancePolicy) customAssistancePolicy = bp.assistancePolicy;
      }
    } catch {}

    const base = { ...this.getRules(tier) };
    if (customPastePolicy) base.pastePolicy = customPastePolicy;
    if (customAssistancePolicy) base.assistancePolicy = customAssistancePolicy;

    return base;
  }
}
