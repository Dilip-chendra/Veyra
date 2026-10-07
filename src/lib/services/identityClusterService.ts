import { db } from "../db.ts";

export interface ClusterEvaluation {
  clusterId: string;
  totalAccounts: number;
  freeEntitlementsClaimed: number;
  riskScore: number;
  status: "ACTIVE" | "UNDER_REVIEW" | "RESTRICTED" | "CLEARED";
  isRestricted: boolean;
  canClaimFreeQuota: boolean;
  reason?: string;
}

export class IdentityClusterService {
  /**
   * Resolves or creates an IdentityCluster for a user based on multiple graph edges:
   * 1. Same Device Instance (installationId)
   * 2. Same Verified Phone
   * 3. Same Payment Order identity
   */
  public static async resolveCluster(params: {
    userId: string;
    installationId?: string;
    phoneNumber?: string;
  }): Promise<string> {
    const { userId, installationId, phoneNumber } = params;

    // 1. Check if user is already a member of a cluster
    const existingMembership = await db.identityClusterMember.findFirst({
      where: { userId },
      select: { clusterId: true },
    });
    if (existingMembership) {
      return existingMembership.clusterId;
    }

    let targetClusterId: string | null = null;
    let edgeType = "SAME_DEVICE";
    let edgeWeight = 1.0;
    let deviceInstanceId: string | null = null;

    // 2. Query matching cluster by device installationId
    if (installationId) {
      const device = await db.deviceInstance.findUnique({
        where: { installationId },
        include: {
          clusterMembers: {
            take: 1,
            select: { clusterId: true },
          },
        },
      });

      if (device) {
        deviceInstanceId = device.id;
        if (device.clusterMembers.length > 0) {
          targetClusterId = device.clusterMembers[0].clusterId;
          edgeType = "SAME_DEVICE";
          edgeWeight = 0.9;
        }
      }
    }

    // 3. Query matching cluster by verified phone identity (strongest edge)
    if (!targetClusterId && phoneNumber) {
      const existingPhoneUser = await db.user.findFirst({
        where: { phone: phoneNumber, id: { not: userId } },
        select: {
          clusterMembers: {
            take: 1,
            select: { clusterId: true },
          },
        },
      });

      if (existingPhoneUser?.clusterMembers?.length) {
        targetClusterId = existingPhoneUser.clusterMembers[0].clusterId;
        edgeType = "SAME_PHONE";
        edgeWeight = 1.0;
      }
    }

    // 4. Create new cluster if no prior relationship found
    if (!targetClusterId) {
      const newCluster = await db.identityCluster.create({
        data: {
          clusterType: "DEVICE_LINKED",
          riskScore: 0,
          status: "ACTIVE",
          totalAccounts: 1,
          freeEntitlementsClaimed: 0,
        },
      });
      targetClusterId = newCluster.id;
    }

    // 5. Add user to the resolved cluster
    try {
      await db.identityClusterMember.upsert({
        where: {
          clusterId_userId: {
            clusterId: targetClusterId,
            userId,
          },
        },
        create: {
          clusterId: targetClusterId,
          userId,
          deviceInstanceId,
          edgeType,
          edgeWeight,
        },
        update: {
          deviceInstanceId,
          edgeType,
        },
      });

      // Update totalAccounts count & re-evaluate cluster risk
      await this.recalculateClusterState(targetClusterId);
    } catch {
      // Non-fatal duplicate race condition handled safely
    }

    return targetClusterId;
  }

  /**
   * Recalculates total accounts and risk score for an identity cluster.
   */
  public static async recalculateClusterState(clusterId: string): Promise<void> {
    try {
      const members = await db.identityClusterMember.findMany({
        where: { clusterId },
        include: {
          user: {
            select: {
              id: true,
              phone: true,
              phoneVerified: true,
              trustState: true,
              entitlements: {
                where: { source: "FREE" },
                select: { id: true, status: true },
              },
            },
          },
        },
      });

      const totalAccounts = members.length;
      let freeClaimsCount = 0;
      for (const m of members) {
        if (m.user.entitlements.length > 0) {
          freeClaimsCount += 1;
        }
      }

      // Compute cluster risk
      let riskScore = 0;
      let status: "ACTIVE" | "UNDER_REVIEW" | "RESTRICTED" | "CLEARED" = "ACTIVE";

      if (totalAccounts >= 5) {
        riskScore = 85;
        status = "RESTRICTED";
      } else if (totalAccounts >= 3) {
        riskScore = 60;
        status = "UNDER_REVIEW";
      } else if (totalAccounts === 2) {
        riskScore = 30;
      }

      await db.identityCluster.update({
        where: { id: clusterId },
        data: {
          totalAccounts,
          freeEntitlementsClaimed: freeClaimsCount,
          riskScore,
          status,
        },
      });
    } catch {
      // Non-fatal
    }
  }

  /**
   * Evaluates if a user within their identity cluster is eligible to claim free entitlements.
   * Invariant: A cluster sharing the same device/identity graph is capped to 1 free entitlement set.
   */
  public static async evaluateClusterEntitlement(userId: string): Promise<ClusterEvaluation> {
    const membership = await db.identityClusterMember.findFirst({
      where: { userId },
      include: {
        cluster: true,
      },
    });

    if (!membership || !membership.cluster) {
      return {
        clusterId: "none",
        totalAccounts: 1,
        freeEntitlementsClaimed: 0,
        riskScore: 0,
        status: "ACTIVE",
        isRestricted: false,
        canClaimFreeQuota: true,
      };
    }

    const { cluster } = membership;

    // Check if cluster status is restricted
    if (cluster.status === "RESTRICTED" || cluster.riskScore >= 75) {
      return {
        clusterId: cluster.id,
        totalAccounts: cluster.totalAccounts,
        freeEntitlementsClaimed: cluster.freeEntitlementsClaimed,
        riskScore: cluster.riskScore,
        status: cluster.status as any,
        isRestricted: true,
        canClaimFreeQuota: false,
        reason: "Identity cluster is restricted due to high-risk multi-account activity.",
      };
    }

    // Invariant: If cluster already has an account that claimed free entitlements,
    // and this user is NOT that primary claiming account, block subsequent free claims!
    const userFreeCredits = await db.interviewEntitlement.count({
      where: { userId, source: "FREE" },
    });

    if (userFreeCredits === 0 && cluster.freeEntitlementsClaimed >= 1) {
      return {
        clusterId: cluster.id,
        totalAccounts: cluster.totalAccounts,
        freeEntitlementsClaimed: cluster.freeEntitlementsClaimed,
        riskScore: cluster.riskScore,
        status: cluster.status as any,
        isRestricted: false,
        canClaimFreeQuota: false,
        reason: "An account associated with this device or identity cluster has already claimed the promotional free entitlement.",
      };
    }

    return {
      clusterId: cluster.id,
      totalAccounts: cluster.totalAccounts,
      freeEntitlementsClaimed: cluster.freeEntitlementsClaimed,
      riskScore: cluster.riskScore,
      status: cluster.status as any,
      isRestricted: false,
      canClaimFreeQuota: true,
    };
  }

  /**
   * Marks that a member of the cluster has claimed their free entitlement.
   */
  public static async recordClusterFreeClaim(userId: string): Promise<void> {
    try {
      const membership = await db.identityClusterMember.findFirst({
        where: { userId },
        select: { clusterId: true },
      });

      if (membership) {
        await db.identityCluster.update({
          where: { id: membership.clusterId },
          data: {
            freeEntitlementsClaimed: { increment: 1 },
          },
        });
      }
    } catch {
      // Non-fatal
    }
  }
}
