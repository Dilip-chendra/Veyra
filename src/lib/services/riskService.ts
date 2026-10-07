import { db } from "../db.ts";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface RiskAssessmentResult {
  riskScore: number;
  riskLevel: RiskLevel;
  trustState: string;
  signals: Record<string, any>;
}

export class RiskService {
  /**
   * Log an abuse or security event to the persistent AbuseEvent table
   */
  public static async logAbuseEvent(params: {
    userId?: string;
    identityId?: string;
    eventType: string;
    severity?: RiskLevel;
    ipAddress?: string;
    userAgent?: string;
    metadata?: Record<string, any>;
    actionTaken?: string;
  }): Promise<void> {
    try {
      await db.abuseEvent.create({
        data: {
          userId: params.userId || null,
          identityId: params.identityId || null,
          eventType: params.eventType,
          severity: params.severity || "LOW",
          ipAddress: params.ipAddress || "",
          userAgent: params.userAgent || "",
          metadata: JSON.stringify(params.metadata || {}),
          actionTaken: params.actionTaken || "LOGGED",
        },
      });
    } catch (err: any) {
      console.warn("[RiskService] Failed to record abuse event:", err.message);
    }
  }

  /**
   * Assess and update the IdentityRiskProfile for a given user
   */
  public static async assessUserRisk(userId: string): Promise<RiskAssessmentResult> {
    const user = await db.user.findUnique({
      where: { id: userId },
      include: {
        riskProfile: true,
        verifiedPhones: true,
        abuseEvents: {
          take: 50,
          orderBy: { timestamp: "desc" },
        },
      },
    });

    if (!user) {
      return {
        riskScore: 100,
        riskLevel: "CRITICAL",
        trustState: "SUSPENDED",
        signals: { reason: "User not found" },
      };
    }

    let score = 0;
    const signals: Record<string, any> = {};

    // 1. Phone Verification & Reuse Check
    if (user.phone) {
      const duplicatePhoneClaims = await db.verifiedPhone.count({
        where: {
          phoneNumber: user.phone,
          primaryUserId: { not: user.id },
        },
      });

      if (duplicatePhoneClaims > 0) {
        score += 65;
        signals.phoneReuseDetected = true;
        signals.duplicatePhoneCount = duplicatePhoneClaims;
      }
    } else {
      score += 10;
      signals.unverifiedPhone = true;
    }

    // 2. Email verification
    if (!user.emailVerified) {
      score += 10;
      signals.unverifiedEmail = true;
    }

    // 3. Abuse events history
    const recentHighAbuse = user.abuseEvents.filter(
      (e) => e.severity === "HIGH" || e.severity === "CRITICAL"
    );
    if (recentHighAbuse.length > 0) {
      score += Math.min(40, recentHighAbuse.length * 20);
      signals.highSeverityEvents = recentHighAbuse.length;
    }

    const finalScore = Math.min(100, score);
    let riskLevel: RiskLevel = "LOW";
    if (finalScore >= 75) riskLevel = "CRITICAL";
    else if (finalScore >= 50) riskLevel = "HIGH";
    else if (finalScore >= 25) riskLevel = "MEDIUM";

    // Determine trust state
    let trustState = user.trustState;
    if (riskLevel === "CRITICAL" || signals.phoneReuseDetected) {
      trustState = "RESTRICTED";
    } else if (user.phoneVerified && user.emailVerified) {
      trustState = "FULLY_VERIFIED";
    } else if (user.phoneVerified) {
      trustState = "PHONE_VERIFIED";
    } else if (user.emailVerified) {
      trustState = "EMAIL_VERIFIED";
    }

    // Persist or update IdentityRiskProfile
    await db.identityRiskProfile.upsert({
      where: { userId: user.id },
      update: {
        riskScore: finalScore,
        riskLevel,
        trustState,
        signals: JSON.stringify(signals),
        lastEvaluatedAt: new Date(),
      },
      create: {
        userId: user.id,
        riskScore: finalScore,
        riskLevel,
        trustState,
        signals: JSON.stringify(signals),
        lastEvaluatedAt: new Date(),
      },
    });

    if (trustState !== user.trustState) {
      await db.user.update({
        where: { id: user.id },
        data: { trustState },
      });
    }

    return {
      riskScore: finalScore,
      riskLevel,
      trustState,
      signals,
    };
  }

  /**
   * Returns true if a user's risk level or trust state blocks them from free entitlement consumption
   */
  public static async isRestrictedFromFreeEntitlements(userId: string): Promise<boolean> {
    const assessment = await this.assessUserRisk(userId);
    return (
      assessment.riskLevel === "HIGH" ||
      assessment.riskLevel === "CRITICAL" ||
      assessment.trustState === "RESTRICTED" ||
      assessment.trustState === "SUSPENDED" ||
      Boolean(assessment.signals.phoneReuseDetected)
    );
  }
}
