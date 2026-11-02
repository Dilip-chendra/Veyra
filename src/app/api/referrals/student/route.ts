import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !session.userId) {
      return NextResponse.json({ error: "Unauthorized: Sign in required" }, { status: 401 });
    }

    const [attributions, milestones, earnedEntitlements] = await Promise.all([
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
    ]);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
    const referralCode = session.userId;
    const referralLink = `${baseUrl}/signup?ref=${referralCode}`;

    const successfulReferrals = attributions.filter((a) => a.rewardGranted || a.status === "QUALIFIED").length;
    const pendingReferrals = attributions.filter((a) => a.status === "PENDING").length;

    // Mask referee names/emails for privacy
    const sanitizedReferrals = attributions.map((a) => {
      const name = a.referred?.name || "Student Friend";
      const maskedName = name.split(" ")[0] + " ••••";
      return {
        id: a.id,
        status: a.status,
        rewardGranted: a.rewardGranted,
        createdAt: a.createdAt,
        qualifiedAt: a.qualifiedAt,
        referredName: maskedName,
      };
    });

    const shareMessage = `Hey! I've been practicing for tech interviews on Veyrai (sub-200ms voice AI technical interviewer). Join through my link and we both get a FREE full-length AI mock interview with code execution: ${referralLink}`;

    return NextResponse.json({
      referralCode,
      referralLink,
      shareMessage,
      whatsappUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`,
      twitterUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}`,
      linkedinUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`,
      stats: {
        totalInvited: attributions.length,
        successfulReferrals,
        pendingReferrals,
        earnedInterviewCredits: earnedEntitlements,
      },
      milestones: milestones.map((m) => ({
        milestoneCount: m.milestoneCount,
        rewardCredits: m.rewardCredits,
        rewardTitle: m.rewardTitle,
        description: m.description,
        achieved: successfulReferrals >= m.milestoneCount,
        progress: Math.min(100, Math.round((successfulReferrals / m.milestoneCount) * 100)),
      })),
      history: sanitizedReferrals,
    });
  } catch (error: any) {
    console.error("[API Student Referral Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to load referral stats" }, { status: 500 });
  }
}
