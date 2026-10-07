import { db } from "../db.ts";
import { PhoneIntelligenceService, PhoneIntelligenceResult } from "./phoneIntelligenceService.ts";
import { EmailIntelligenceService, EmailIntelligenceResult } from "./emailIntelligenceService.ts";
import { IdentityClusterService, ClusterEvaluation } from "./identityClusterService.ts";

export type EntitlementDecisionState =
  | "ELIGIBLE"
  | "ELIGIBLE_WITH_VERIFICATION"
  | "HELD_FOR_REVIEW"
  | "NOT_ELIGIBLE"
  | "RESTRICTED";

export interface RiskEvaluationResult {
  userId: string;
  compositeRiskScore: number; // 0-100
  riskTier: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  trustState: string;
  entitlementDecision: EntitlementDecisionState;
  reasons: string[];
  signals: {
    phone?: PhoneIntelligenceResult;
    email?: EmailIntelligenceResult;
    cluster?: ClusterEvaluation;
    abuseEventCount: number;
  };
}

export class RiskEngine {
  /**
   * Evaluates comprehensive multi-signal identity risk and entitlement eligibility.
   */
  public static async evaluateIdentity(params: {
    userId: string;
    phoneNumber?: string;
    email?: string;
    installationId?: string;
    ipAddress?: string;
  }): Promise<RiskEvaluationResult> {
    const { userId, phoneNumber, email, installationId, ipAddress } = params;

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        phoneVerified: true,
        emailVerified: true,
        trustState: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new Error("User not found for risk evaluation");
    }

    const effectivePhone = phoneNumber || user.phone || "";
    const effectiveEmail = email || user.email;
    const reasons: string[] = [];
    let score = 0;

    // 1. Phone Intelligence Signal
    let phoneResult: PhoneIntelligenceResult | undefined;
    if (effectivePhone) {
      phoneResult = await PhoneIntelligenceService.lookup(effectivePhone);
      const phoneEval = PhoneIntelligenceService.evaluatePhoneRisk(phoneResult);

      if (phoneEval.tier === "CRITICAL") {
        score += 60;
        reasons.push(phoneEval.reason);
      } else if (phoneEval.tier === "HIGH") {
        score += 40;
        reasons.push(phoneEval.reason);
      } else if (phoneEval.tier === "MEDIUM") {
        score += 15;
      }
    } else {
      score += 25;
      reasons.push("Unverified phone identity.");
    }

    // 2. Email Intelligence Signal
    let emailResult: EmailIntelligenceResult | undefined;
    if (effectiveEmail) {
      emailResult = EmailIntelligenceService.analyze(effectiveEmail);
      if (emailResult.isDisposable) {
        score += 55;
        reasons.push("Disposable email address detected.");
      } else if (emailResult.isRoleBased) {
        score += 15;
      }
    }

    // 3. Cluster Graph & Device Signal
    let clusterEval: ClusterEvaluation | undefined;
    if (installationId || effectivePhone) {
      await IdentityClusterService.resolveCluster({
        userId,
        installationId,
        phoneNumber: effectivePhone,
      });

      clusterEval = await IdentityClusterService.evaluateClusterEntitlement(userId);

      if (clusterEval.isRestricted) {
        score += 50;
        reasons.push(clusterEval.reason || "Associated device cluster is restricted.");
      } else if (clusterEval.totalAccounts >= 3) {
        score += 25;
        reasons.push(`Device associated with multiple accounts (${clusterEval.totalAccounts}).`);
      }
    }

    // 4. Abuse Events Audit History
    const recentAbuseCount = await db.abuseEvent.count({
      where: {
        userId,
        timestamp: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
    });

    if (recentAbuseCount >= 3) {
      score += 35;
      reasons.push(`Multiple recent security events logged (${recentAbuseCount}).`);
    }

    // 5. Normalization & Tiering
    const compositeRiskScore = Math.min(100, Math.max(0, score));
    let riskTier: RiskEvaluationResult["riskTier"] = "LOW";
    let entitlementDecision: EntitlementDecisionState = "ELIGIBLE";

    if (compositeRiskScore >= 80) {
      riskTier = "CRITICAL";
      entitlementDecision = "RESTRICTED";
    } else if (compositeRiskScore >= 55) {
      riskTier = "HIGH";
      entitlementDecision = "HELD_FOR_REVIEW";
    } else if (compositeRiskScore >= 30) {
      riskTier = "MEDIUM";
      entitlementDecision = "ELIGIBLE_WITH_VERIFICATION";
    } else {
      riskTier = "LOW";
      entitlementDecision = "ELIGIBLE";
    }

    // Enforce cluster-level entitlement limits
    if (clusterEval && !clusterEval.canClaimFreeQuota) {
      entitlementDecision = "NOT_ELIGIBLE";
      reasons.push(clusterEval.reason || "Cluster free entitlement limit reached.");
    }

    // 6. Update IdentityRiskProfile in database
    const signalsJson = JSON.stringify({
      phone: phoneResult,
      email: emailResult,
      cluster: clusterEval,
      abuseEventCount: recentAbuseCount,
      reasons,
    });

    try {
      await db.identityRiskProfile.upsert({
        where: { userId },
        create: {
          userId,
          riskScore: compositeRiskScore,
          riskLevel: riskTier,
          trustState: user.trustState,
          signals: signalsJson,
          lastEvaluatedAt: new Date(),
        },
        update: {
          riskScore: compositeRiskScore,
          riskLevel: riskTier,
          signals: signalsJson,
          lastEvaluatedAt: new Date(),
        },
      });
    } catch {
      // Non-fatal
    }

    return {
      userId,
      compositeRiskScore,
      riskTier,
      trustState: user.trustState,
      entitlementDecision,
      reasons,
      signals: {
        phone: phoneResult,
        email: emailResult,
        cluster: clusterEval,
        abuseEventCount: recentAbuseCount,
      },
    };
  }
}
