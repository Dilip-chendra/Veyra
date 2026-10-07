import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { ReferralService } from "@/lib/services/referralService";
import { RateLimitService } from "@/lib/services/rateLimitService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const attributions = await db.referralAttribution.findMany({
    where: { referrerUserId: session.userId },
    select: {
      id: true,
      status: true,
      rewardGranted: true,
      createdAt: true,
      qualifiedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
  const referralLink = `${baseUrl}/signup?ref=${session.userId}`;

  return NextResponse.json({
    referralCode: session.userId,
    referralLink,
    totalInvited: attributions.length,
    qualifiedCount: attributions.filter((a) => a.status === "QUALIFIED").length,
    rewardsGranted: attributions.filter((a) => a.rewardGranted).length,
    referrals: attributions,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clientIp = RateLimitService.getClientIp(req);

  try {
    const body = await req.json().catch(() => ({}));
    const referrerCode = typeof body.referrerCode === "string" ? body.referrerCode.trim() : "";

    if (!referrerCode) {
      return NextResponse.json({ error: "Referral code is required" }, { status: 400 });
    }

    const result = await ReferralService.attributeReferral({
      referrerUserId: referrerCode,
      referredUserId: session.userId,
      ipAddress: clientIp,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: "Referral applied successfully!" });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to process referral" }, { status: 500 });
  }
}
