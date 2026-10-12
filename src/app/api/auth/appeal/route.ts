import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { RateLimitService } from "@/lib/services/rateLimitService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 });
  }

  const clientIp = RateLimitService.getClientIp(req);

  // Rate Limiting: Max 3 appeals per 7 days per user
  try {
    await RateLimitService.assertRateLimit(
      `appeal:${session.userId}`,
      3,
      7 * 24 * 3600,
      "You have already submitted an appeal recently. Our security team will review it shortly."
    );
  } catch (rateErr: any) {
    return NextResponse.json({ error: rateErr.message }, { status: 429 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (!reason || reason.length < 15) {
      return NextResponse.json(
        { error: "Please provide a clear explanation for your appeal (at least 15 characters)." },
        { status: 400 }
      );
    }

    const appeal = await db.securityAppeal.create({
      data: {
        userId: session.userId,
        reason,
        status: "PENDING",
      },
    });

    return NextResponse.json({
      success: true,
      appealId: appeal.id,
      message: "Your appeal has been submitted to the Veyrai Trust & Safety team for review.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to submit appeal." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const appeals = await db.securityAppeal.findMany({
    where: { userId: session.userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      reason: true,
      status: true,
      createdAt: true,
      resolvedAt: true,
    },
  });

  return NextResponse.json({ appeals });
}
