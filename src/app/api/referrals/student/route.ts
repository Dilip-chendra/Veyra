import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { ReferralRewardService } from "@/lib/services/referralRewardService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !session.userId) {
      return NextResponse.json({ error: "Unauthorized: Sign in required" }, { status: 401 });
    }

    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, referralCode: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const referralCode = await ReferralRewardService.ensureUserReferralCode(user);

    const [
      attributions,
      milestones,
      earnedEntitlements,
      consumedEntitlements,
      rewardTransactions,
      linkVisits,
      myReceivedReward,
    ] = await Promise.all([
      db.referralAttribution.findMany({
        where: { referrerUserId: session.userId },
        select: {
          id: true,
          status: true,
          rewardGranted: true,
          createdAt: true,
          qualifiedAt: true,
          referred: {
            select: {
              name: true,
              email: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.referralMilestoneConfig.findMany({
        where: { isActive: true },
        orderBy: { milestoneCount: "asc" },
      }),
      db.interviewEntitlement.count({
        where: {
          userId: session.userId,
          source: "REFERRAL",
        },
      }),
      db.interviewEntitlement.count({
        where: {
          userId: session.userId,
          source: "REFERRAL",
          status: "CONSUMED",
        },
      }),
      db.referralRewardTransaction.findMany({
        where: { referrerUserId: session.userId },
        orderBy: { createdAt: "desc" },
        include: {
          referred: { select: { name: true, createdAt: true } },
        },
      }),
      db.referralClick.count({
        where: { referralCode },
      }).catch(() => 0),
      db.referralRewardTransaction.findUnique({
        where: { referredUserId: session.userId },
        include: { referrer: { select: { name: true } } },
      }).catch(() => null),
    ]);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
    const referralLink = `${baseUrl}/referral/${referralCode}`;

    const successfulReferrals = rewardTransactions.filter((r) => r.status === "ISSUED").length ||
      attributions.filter((a) => a.rewardGranted || a.status === "QUALIFIED").length;
    const pendingReferrals = rewardTransactions.filter((r) => r.status === "FLAGGED_REVIEW" || r.status === "PENDING").length ||
      attributions.filter((a) => a.status === "PENDING").length;

    // Mask referee names for student privacy
    const sanitizedHistory = rewardTransactions.length > 0
      ? rewardTransactions.map((tx) => {
          const rawName = tx.referred?.name || "Student Friend";
          const maskedName = rawName.split(" ")[0] + " ••••";
          return {
            id: tx.id,
            status: tx.status,
            creditsGranted: tx.referrerCreditsGranted,
            createdAt: tx.createdAt,
            referredName: maskedName,
          };
        })
      : attributions.map((a) => {
          const name = a.referred?.name || "Student Friend";
          const maskedName = name.split(" ")[0] + " ••••";
          return {
            id: a.id,
            status: a.status === "QUALIFIED" || a.rewardGranted ? "ISSUED" : a.status,
            creditsGranted: 1,
            createdAt: a.createdAt,
            referredName: maskedName,
          };
        });

    const shareMessage = `I've joined Veyrai to prepare for technical interviews with AI. Join through my invitation and get a FREE AI mock interview too! ${referralLink}`;

    return NextResponse.json({
      referralCode,
      referralLink,
      shareMessage,
      whatsappUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`,
      twitterUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}`,
      linkedinUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`,
      stats: {
        totalVisits: linkVisits,
        totalInvited: Math.max(attributions.length, rewardTransactions.length),
        successfulReferrals,
        pendingReferrals,
        earnedInterviewCredits: earnedEntitlements,
        usedInterviewCredits: consumedEntitlements,
      },
      milestones: milestones.map((m) => ({
        milestoneCount: m.milestoneCount,
        rewardCredits: m.rewardCredits,
        rewardTitle: m.rewardTitle,
        description: m.description,
        achieved: successfulReferrals >= m.milestoneCount,
        progress: Math.min(100, Math.round((successfulReferrals / m.milestoneCount) * 100)),
      })),
      history: sanitizedHistory,
      receivedReward: myReceivedReward
        ? {
            hasReceived: true,
            referrerName: myReceivedReward.referrer?.name
              ? myReceivedReward.referrer.name.split(" ")[0]
              : "Your Friend",
            creditsGranted: myReceivedReward.welcomeCreditsGranted,
            status: myReceivedReward.status,
          }
        : null,
    });
  } catch (error: any) {
    console.error("[API Student Referral Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to load referral stats" }, { status: 500 });
  }
}
