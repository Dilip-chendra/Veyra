import type { AssessmentPolicyTier } from "../../types/index.ts";

export interface PolicyRules {
  tier: AssessmentPolicyTier;
  title: string;
  description: string;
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
      tier: "STANDARD",
      title: "Standard Practice Mode",
      description: "Unrestricted evaluation environment. Session events are recorded for candidate feedback without strict proctoring constraints.",
      enforceFullscreen: false,
      trackTabVisibility: false,
      trackWindowBlur: false,
      monitorCameraAttention: false,
      detectMultipleFaces: false,
      auditClipboardPastes: false,
      enableCodeSimilarity: false,
      concealHiddenTests: false,
      mandatoryHumanReview: false,
    },
    CONTROLLED: {
      tier: "CONTROLLED",
      title: "Controlled Environment Mode",
      description: "Locks assessment into fullscreen mode. Monitors window blur, tab visibility shifts, and external clipboard paste events.",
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
      description: "Enterprise proctored assessment. Requires informed candidate consent for on-device camera presence and eye-gaze tracking.",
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
      description: "Maximum-security assessment. Strict multi-face detection, code plagiarism analysis, concealed hidden tests, and mandatory human review.",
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
    try {
      if (interview.blueprint) {
        const bp = JSON.parse(interview.blueprint);
        if (bp.policyTier && this.POLICIES[bp.policyTier as AssessmentPolicyTier]) {
          tier = bp.policyTier as AssessmentPolicyTier;
        } else if (bp.secureAssessmentMode === false) {
          tier = "STANDARD";
        }
      }
    } catch {}

    return this.getRules(tier);
  }
}
