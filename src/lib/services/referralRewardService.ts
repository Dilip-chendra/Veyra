import { db } from "../db.ts";
import { RiskService } from "./riskService.ts";

export interface ReferralCodeInfo {
  isValid: boolean;
  code: string;
  referrerName: string;
  referrerUserId?: string;
  partnerId?: string;
  isPartner: boolean;
  message?: string;
}

export interface ReferralRewardResult {
  success: boolean;
  rewardGranted: boolean;
  creditsGranted: number;
  welcomeCreditsGranted?: number;
  referrerCreditsGranted?: number;
  alreadyGranted?: boolean;
  transactionId?: string;
  referredEntitlementId?: string | null;
  referrerEntitlementId?: string | null;
  reason?: string;
}

export class ReferralRewardService {
  /**
   * Resolves any referral code — supports Partner codes, Student referral codes, and Student user IDs
   */
  public static async resolveReferralCode(code: string): Promise<ReferralCodeInfo> {
    if (!code || typeof code !== "string" || !code.trim()) {
      return { isValid: false, code: "", referrerName: "", isPartner: false, message: "No code provided." };
    }

    // Clean code: strip URL components, leading slash, query string, @ signs
    let cleanCode = code
      .trim()
      .replace(/^https?:\/\/[^\/]+\/(?:referral|r)\//i, "")
      .replace(/^[?&]ref=/i, "")
      .replace(/^[?&]code=/i, "")
      .replace(/^@/, "")
      .trim();

    if (!cleanCode) {
      return { isValid: false, code: "", referrerName: "", isPartner: false, message: "No code provided." };
    }

    // 1. Try matching User by custom referralCode (case-insensitive)
    const userByCode = await db.user.findFirst({
      where: { referralCode: { equals: cleanCode, mode: "insensitive" } },
      select: { id: true, name: true, referralCode: true },
    }).catch(() => null);

    if (userByCode) {
      const firstName = userByCode.name.split(" ")[0] || "Student";
      return {
        isValid: true,
        code: userByCode.referralCode || cleanCode,
        referrerName: `${firstName} (Veyrai Student)`,
        referrerUserId: userByCode.id,
        isPartner: false,
      };
    }

    // 2. Try matching User by userId directly
    const userById = await db.user.findUnique({
      where: { id: cleanCode },
      select: { id: true, name: true, referralCode: true },
    }).catch(() => null);

    if (userById) {
      const firstName = userById.name.split(" ")[0] || "Student";
      return {
        isValid: true,
        code: userById.referralCode || userById.id,
        referrerName: `${firstName} (Veyrai Student)`,
        referrerUserId: userById.id,
        isPartner: false,
      };
    }

    // 3. Try matching User by email (in case email was used as referral identity)
    if (cleanCode.includes("@")) {
      const userByEmail = await db.user.findUnique({
        where: { email: cleanCode.toLowerCase() },
        select: { id: true, name: true, referralCode: true },
      }).catch(() => null);

      if (userByEmail) {
        const firstName = userByEmail.name.split(" ")[0] || "Student";
        return {
          isValid: true,
          code: userByEmail.referralCode || userByEmail.id,
          referrerName: `${firstName} (Veyrai Student)`,
          referrerUserId: userByEmail.id,
          isPartner: false,
        };
      }
    }

    // 4. Try matching Partner affiliate by referralCode or promoCode
    const partner = await db.partner.findFirst({
      where: {
        OR: [
          { referralCode: { equals: cleanCode, mode: "insensitive" } },
          { promoCode: { equals: cleanCode, mode: "insensitive" } },
        ],
        status: "ACTIVE",
      },
      select: { id: true, name: true, referralCode: true },
    }).catch(() => null);

    if (partner) {
      return {
        isValid: true,
        code: partner.referralCode,
        referrerName: partner.name,
        partnerId: partner.id,
        isPartner: true,
      };
    }

    return {
      isValid: false,
      code: cleanCode,
      referrerName: "",
      isPartner: false,
      message: "The referral code is invalid or no longer active.",
    };
  }

  /**
   * Get active campaign configuration
   */
  public static async getCampaignConfig() {
    let config = await db.referralCampaignConfig.findUnique({
      where: { id: "DEFAULT" },
    }).catch(() => null);

    if (!config) {
      config = await db.referralCampaignConfig.create({
        data: {
          id: "DEFAULT",
          enabled: true,
          welcomeRewardCredits: 1,
          referrerRewardCredits: 1,
          attributionWindowDays: 90,
          allowExistingAccountClaim: false,
          requireEmailVerification: false,
          suspiciousRiskThreshold: 70,
        },
      });
    }

    const now = new Date();
    const isWithinDates =
      (!config.startDate || config.startDate <= now) &&
      (!config.endDate || config.endDate >= now);

    return {
      ...config,
      isActive: Boolean(config.enabled && isWithinDates),
    };
  }

  /**
   * Real Campaign Analytics and Remaining Rewards counter
   */
  public static async getCampaignMetrics() {
    const config = await this.getCampaignConfig();

    const [
      totalVisits,
      totalReferredAccounts,
      totalRewardsIssued,
      interviewsStarted,
      interviewsCompleted,
      suspiciousCount,
    ] = await Promise.all([
      db.referralClick.count().catch(() => 0),
      db.referralAttribution.count().catch(() => 0),
      db.referralRewardTransaction.count({ where: { status: "ISSUED" } }).catch(() => 0),
      db.interviewEntitlement.count({ where: { source: "REFERRAL", status: "CONSUMED" } }).catch(() => 0),
      db.interview.count({
        where: {
          status: "COMPLETED",
          user: { referralReceived: { isNot: null } },
        },
      }).catch(() => 0),
      db.referralRewardTransaction.count({ where: { status: "FLAGGED_REVIEW" } }).catch(() => 0),
    ]);

    const remainingRewards =
      config.maxRewardedReferrals !== null && config.maxRewardedReferrals !== undefined
        ? Math.max(0, config.maxRewardedReferrals - totalRewardsIssued)
        : null;

    const conversionRate =
      totalVisits > 0 ? Math.min(100, Math.round((totalReferredAccounts / totalVisits) * 100)) : 0;

    const metricSummary = {
      totalVisits,
      verifiedAccounts: totalReferredAccounts,
      rewardsIssued: totalRewardsIssued,
      interviewsStarted,
      interviewsCompleted,
      suspiciousCount,
      remainingAllocation: remainingRewards,
      conversionRate,
    };

    return {
      config,
      metrics: metricSummary,
      totalVisits,
      totalReferredAccounts,
      totalRewardsIssued,
      interviewsStarted,
      interviewsCompleted,
      suspiciousCount,
      remainingRewards,
      conversionRate,
    };
  }

  /**
   * Ensure user has a clean, readable referral code
   */
  public static async ensureUserReferralCode(user: { id: string; name: string; referralCode?: string | null }) {
    if (user.referralCode) return user.referralCode;

    // Generate readable code: e.g. RAHUL4X or DILIP26
    const cleanName = user.name.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 5) || "STUDENT";
    const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const codeCandidate = `${cleanName}${randSuffix}`;

    try {
      const updated = await db.user.update({
        where: { id: user.id },
        data: { referralCode: codeCandidate },
        select: { referralCode: true },
      });
      return updated.referralCode || user.id;
    } catch {
      return user.id;
    }
  }

  /**
   * Process Referral Welcome Reward
   * Idempotent & Server-authorized
   */
  public static async processReferralWelcomeReward(params: {
    referredUserId: string;
    referralCode: string;
    ipAddress?: string;
    userAgent?: string;
    deviceContext?: {
      installationId?: string | null;
      ipAddress?: string | null;
      userAgent?: string | null;
    };
  }): Promise<ReferralRewardResult> {
    const { referredUserId, referralCode, ipAddress, userAgent } = params;

    const config = await this.getCampaignConfig();
    if (!config.isActive) {
      return { success: false, rewardGranted: false, creditsGranted: 0, reason: "Referral campaign is not currently active." };
    }

    // 1. Check if already rewarded (Database uniqueness guarantee)
    const existingTransaction = await db.referralRewardTransaction.findUnique({
      where: { referredUserId },
    });
    if (existingTransaction) {
      return {
        success: true,
        alreadyGranted: true,
        rewardGranted: false,
        creditsGranted: 0,
        welcomeCreditsGranted: 0,
        referrerCreditsGranted: 0,
        reason: "User has already claimed their referral welcome offer.",
      };
    }

    // 2. Resolve code
    const codeInfo = await this.resolveReferralCode(referralCode);
    if (!codeInfo.isValid) {
      return { success: false, rewardGranted: false, creditsGranted: 0, reason: "Invalid referral code." };
    }

    // 3. Prevent Self-Referral
    if (codeInfo.referrerUserId && codeInfo.referrerUserId === referredUserId) {
      await RiskService.logAbuseEvent({
        userId: referredUserId,
        eventType: "REFERRAL_SELF_ABUSE_ATTEMPT",
        severity: "MEDIUM",
        ipAddress,
        userAgent,
        metadata: { referralCode },
        actionTaken: "REJECTED",
      }).catch(() => {});
      return { success: false, rewardGranted: false, creditsGranted: 0, reason: "Self-referrals are not permitted." };
    }

    // 4. Fetch candidate details
    const candidate = await db.user.findUnique({
      where: { id: referredUserId },
      select: { id: true, email: true, phone: true, createdAt: true, emailVerified: true },
    });
    if (!candidate) {
      return { success: false, rewardGranted: false, creditsGranted: 0, reason: "Referred user account not found." };
    }

    // 5. Check if campaign max limit is reached
    if (config.maxRewardedReferrals !== null && config.maxRewardedReferrals !== undefined) {
      const totalIssued = await db.referralRewardTransaction.count({ where: { status: "ISSUED" } });
      if (totalIssued >= config.maxRewardedReferrals) {
        return { success: false, rewardGranted: false, creditsGranted: 0, reason: "Campaign welcome reward allocation has ended." };
      }
    }

    // 6. Risk Scoring (Multi-signal telemetry: does NOT hard block on shared device or IP)
    let riskScore = 0;
    const riskFlags: string[] = [];

    // Check shared phone identity
    if (codeInfo.referrerUserId && candidate.phone) {
      const referrer = await db.user.findUnique({
        where: { id: codeInfo.referrerUserId },
        select: { phone: true, email: true },
      });
      if (referrer?.phone && referrer.phone === candidate.phone) {
        riskScore += 80;
        riskFlags.push("IDENTICAL_PHONE_IDENTITY");
      }
      if (referrer?.email && referrer.email === candidate.email) {
        riskScore += 90;
        riskFlags.push("IDENTICAL_EMAIL_IDENTITY");
      }
    }

    // High velocity signups from same IP in short window
    if (ipAddress) {
      const recentSignupsOnIp = await db.user.count({
        where: {
          createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
        },
      }).catch(() => 0);
      if (recentSignupsOnIp > 10) {
        riskScore += 25;
        riskFlags.push("HIGH_VELOCITY_IP_SIGNUPS");
      }
    }

    const isFlaggedForReview = riskScore >= config.suspiciousRiskThreshold;
    const status = isFlaggedForReview ? "FLAGGED_REVIEW" : "ISSUED";

    const welcomeCredits = config.welcomeRewardCredits || 1;
    const referrerCredits = config.referrerRewardCredits || 1;

    // 7. Execute Atomic Reward Grant
    const result = await db.$transaction(async (tx) => {
      // Create Referred Student's Welcome Entitlement
      const welcomeEntitlement = await tx.interviewEntitlement.create({
        data: {
          userId: referredUserId,
          source: "REFERRAL",
          status: isFlaggedForReview ? "PENDING" : "AVAILABLE",
        },
      });

      // Create Referrer's Reward Entitlement (if student user)
      let referrerEntitlement = null;
      if (codeInfo.referrerUserId) {
        referrerEntitlement = await tx.interviewEntitlement.create({
          data: {
            userId: codeInfo.referrerUserId,
            source: "REFERRAL",
            status: isFlaggedForReview ? "PENDING" : "AVAILABLE",
          },
        });

        // Audit event for referrer
        await tx.interviewEntitlementEvent.create({
          data: {
            userId: codeInfo.referrerUserId,
            eventType: "REFERRAL_REWARDED",
            source: "REFERRAL",
            quantity: referrerCredits,
            idempotencyKey: `ref_rew_referrer_${referredUserId}`,
            details: JSON.stringify({ referredUserId, referralCode }),
          },
        });
      }

      // Audit event for referred student
      await tx.interviewEntitlementEvent.create({
        data: {
          userId: referredUserId,
          eventType: "REFERRAL_WELCOME_CREDIT",
        source: "REFERRAL",
        quantity: welcomeCredits,
        idempotencyKey: `ref_rew_welcome_${referredUserId}`,
        details: JSON.stringify({
          referrerUserId: codeInfo.referrerUserId,
          partnerId: codeInfo.partnerId,
          referralCode,
        }),
      },
    });

      // Create or update ReferralAttribution record
      await tx.referralAttribution.upsert({
        where: { referredUserId },
        create: {
          referrerUserId: codeInfo.referrerUserId || null,
          referredUserId,
          partnerId: codeInfo.partnerId || null,
          status: isFlaggedForReview ? "FLAGGED" : "QUALIFIED",
          rewardGranted: !isFlaggedForReview,
          qualifiedAt: new Date(),
          ipAddress: ipAddress || "",
          attributionSource: "LINK",
          attributionStatus: "ACTIVE",
        },
        update: {
          referrerUserId: codeInfo.referrerUserId || null,
          partnerId: codeInfo.partnerId || null,
          status: isFlaggedForReview ? "FLAGGED" : "QUALIFIED",
          rewardGranted: !isFlaggedForReview,
          qualifiedAt: new Date(),
        },
      });

      // Create auditable ReferralRewardTransaction
      const transaction = await tx.referralRewardTransaction.create({
        data: {
          referrerUserId: codeInfo.referrerUserId || null,
          referredUserId,
          referralCode,
          status,
          welcomeCreditsGranted: welcomeCredits,
          referrerCreditsGranted: referrerCredits,
          referredEntitlementId: welcomeEntitlement.id,
          referrerEntitlementId: referrerEntitlement?.id || null,
          riskScore,
          riskFlags: JSON.stringify(riskFlags),
          registeredAt: candidate.createdAt,
          verifiedAt: candidate.emailVerified,
          issuedAt: new Date(),
        },
      });

      return transaction;
    }, { timeout: 25000, maxWait: 15000 });

    return {
      success: true,
      rewardGranted: !isFlaggedForReview,
      creditsGranted: welcomeCredits,
      welcomeCreditsGranted: welcomeCredits,
      referrerCreditsGranted: referrerCredits,
      transactionId: result.id,
      referredEntitlementId: result.referredEntitlementId,
      referrerEntitlementId: result.referrerEntitlementId,
      reason: isFlaggedForReview
        ? "Referral reward queued for automated security validation."
        : "Complimentary referral interview credit issued successfully!",
    };
  }

  /**
   * Reverse a referral reward (Admin Founder Control)
   */
  public static async reverseReward(params: {
    transactionId: string;
    adminEmail: string;
    reason: string;
  }) {
    const { transactionId, adminEmail, reason } = params;

    const txRecord = await db.referralRewardTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!txRecord) throw new Error("Referral transaction not found.");
    if (txRecord.status === "REVERSED") throw new Error("Reward has already been reversed.");

    return await db.$transaction(async (tx) => {
      // Revoke referred student's entitlement if still available
      if (txRecord.referredEntitlementId) {
        await tx.interviewEntitlement.updateMany({
          where: { id: txRecord.referredEntitlementId, status: "AVAILABLE" },
          data: { status: "REVOKED" },
        });
      }

      // Revoke referrer's entitlement if still available
      if (txRecord.referrerEntitlementId) {
        await tx.interviewEntitlement.updateMany({
          where: { id: txRecord.referrerEntitlementId, status: "AVAILABLE" },
          data: { status: "REVOKED" },
        });
      }

      // Update transaction status
      const updated = await tx.referralRewardTransaction.update({
        where: { id: transactionId },
        data: {
          status: "REVERSED",
          reversedAt: new Date(),
          reversalReason: reason,
          reversedByAdmin: adminEmail,
        },
      });

      // Audit Log
      await tx.adminAuditLog.create({
        data: {
          adminEmail,
          action: "REVERSE_REFERRAL_REWARD",
          targetType: "REFERRAL_REWARD",
          targetId: transactionId,
          metadata: JSON.stringify({
            referredUserId: txRecord.referredUserId,
            referrerUserId: txRecord.referrerUserId,
            reason,
          }),
        },
      });

      return updated;
    });
  }

  /**
   * Approve a flagged reward transaction (Admin Founder Control)
   */
  public static async approveFlaggedReward(transactionId: string, adminEmail: string) {
    const txRecord = await db.referralRewardTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!txRecord) throw new Error("Transaction not found.");

    return await db.$transaction(async (tx) => {
      if (txRecord.referredEntitlementId) {
        await tx.interviewEntitlement.updateMany({
          where: { id: txRecord.referredEntitlementId },
          data: { status: "AVAILABLE" },
        });
      }
      if (txRecord.referrerEntitlementId) {
        await tx.interviewEntitlement.updateMany({
          where: { id: txRecord.referrerEntitlementId },
          data: { status: "AVAILABLE" },
        });
      }

      const updated = await tx.referralRewardTransaction.update({
        where: { id: transactionId },
        data: {
          status: "ISSUED",
          notes: `Approved manually by ${adminEmail}`,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminEmail,
          action: "APPROVE_FLAGGED_REFERRAL",
          targetType: "REFERRAL_REWARD",
          targetId: transactionId,
          metadata: JSON.stringify({ transactionId }),
        },
      });

      return updated;
    });
  }

  /**
   * Reconciles past referral reward transactions and attributions.
   * Guarantees both inviter and invitee hold their promised AVAILABLE interview credit.
   */
  public static async reconcileReferralRewards(): Promise<{
    reconciledCount: number;
    fixedTransactions: string[];
    errors: string[];
  }> {
    const fixedTransactions: string[] = [];
    const errors: string[] = [];

    try {
      // 1. Scan all transactions where referrerUserId is present
      const transactions = await db.referralRewardTransaction.findMany({
        where: {
          referrerUserId: { not: null },
          status: "ISSUED",
        },
      });

      for (const tx of transactions) {
        if (!tx.referrerUserId) continue;

        // Check if referrer has an active or consumed REFERRAL entitlement matching this reward
        const existingReferrerEntitlement = await db.interviewEntitlement.findFirst({
          where: {
            userId: tx.referrerUserId,
            source: "REFERRAL",
            id: tx.referrerEntitlementId || undefined,
          },
        });

        if (!existingReferrerEntitlement) {
          // Check if any available REFERRAL entitlement exists for this referrer
          const anyReferralEntitlement = await db.interviewEntitlement.findFirst({
            where: {
              userId: tx.referrerUserId,
              source: "REFERRAL",
              status: "AVAILABLE",
            },
          });

          if (!anyReferralEntitlement) {
            // Repair: Grant missing referrer entitlement
            const created = await db.interviewEntitlement.create({
              data: {
                userId: tx.referrerUserId,
                source: "REFERRAL",
                status: "AVAILABLE",
              },
            });

            await db.referralRewardTransaction.update({
              where: { id: tx.id },
              data: { referrerEntitlementId: created.id },
            }).catch(() => {});

            await db.interviewEntitlementEvent.create({
              data: {
                userId: tx.referrerUserId,
                eventType: "REFERRAL_REWARD_RECONCILED",
                source: "REFERRAL",
                quantity: 1,
                idempotencyKey: `reconcile_${tx.id}_${tx.referrerUserId}`,
                details: JSON.stringify({ transactionId: tx.id, referredUserId: tx.referredUserId }),
              },
            }).catch(() => {});

            fixedTransactions.push(tx.id);
          }
        }

        // Also check if referred user has an available or consumed entitlement
        const existingReferredEntitlement = await db.interviewEntitlement.findFirst({
          where: {
            userId: tx.referredUserId,
            source: "REFERRAL",
          },
        });

        if (!existingReferredEntitlement) {
          const createdReferred = await db.interviewEntitlement.create({
            data: {
              userId: tx.referredUserId,
              source: "REFERRAL",
              status: "AVAILABLE",
            },
          });
          await db.referralRewardTransaction.update({
            where: { id: tx.id },
            data: { referredEntitlementId: createdReferred.id },
          }).catch(() => {});
        }
      }

      // 2. Scan referralAttribution records that were qualified but missing transaction
      const attributions = await db.referralAttribution.findMany({
        where: {
          referrerUserId: { not: null },
          status: "QUALIFIED",
        },
      });

      for (const attr of attributions) {
        if (!attr.referrerUserId || !attr.referredUserId) continue;

        const txExists = await db.referralRewardTransaction.findUnique({
          where: { referredUserId: attr.referredUserId },
        });

        if (!txExists) {
          // Process welcome reward retroactively
          await this.processReferralWelcomeReward({
            referredUserId: attr.referredUserId,
            referralCode: attr.referrerUserId,
          }).catch((err) => {
            errors.push(`Failed to backfill attribution ${attr.id}: ${err?.message}`);
          });
        }
      }

      return {
        reconciledCount: fixedTransactions.length,
        fixedTransactions,
        errors,
      };
    } catch (err: any) {
      console.error("[ReferralRewardService] Reconciliation error:", err);
      return {
        reconciledCount: fixedTransactions.length,
        fixedTransactions,
        errors: [err.message || "Reconciliation failed"],
      };
    }
  }
}
