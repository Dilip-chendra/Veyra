import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { ReferralRewardService } from "@/lib/services/referralRewardService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "ALL";
    const search = searchParams.get("search")?.trim() || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "25", 10)));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (status !== "ALL") {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { referralCode: { contains: search, mode: "insensitive" } },
        { referred: { email: { contains: search, mode: "insensitive" } } },
        { referred: { name: { contains: search, mode: "insensitive" } } },
        { referrer: { email: { contains: search, mode: "insensitive" } } },
        { referrer: { name: { contains: search, mode: "insensitive" } } },
        { id: { contains: search, mode: "insensitive" } },
      ];
    }

    const [transactions, total, totalCount, issuedCount, flaggedCount, reversedCount] = await Promise.all([
      db.referralRewardTransaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          referred: {
            select: { id: true, name: true, email: true, createdAt: true },
          },
          referrer: {
            select: { id: true, name: true, email: true },
          },
        },
      }),
      db.referralRewardTransaction.count({ where }),
      db.referralRewardTransaction.count(),
      db.referralRewardTransaction.count({ where: { status: "ISSUED" } }),
      db.referralRewardTransaction.count({ where: { status: "FLAGGED" } }),
      db.referralRewardTransaction.count({ where: { status: "REVERSED" } }),
    ]);

    return NextResponse.json({
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      counts: {
        total: totalCount,
        issued: issuedCount,
        flagged: flaggedCount,
        reversed: reversedCount,
      },
    });
  } catch (error: any) {
    const statusCode = error.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to fetch referral reward transactions" },
      { status: statusCode }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const body = await req.json();

    const { transactionId, action, reason } = body;
    if (!transactionId || typeof transactionId !== "string") {
      return NextResponse.json({ error: "Missing or invalid transactionId" }, { status: 400 });
    }

    if (action === "REVERSE") {
      const updated = await ReferralRewardService.reverseReward({
        transactionId,
        adminEmail: founder.email,
        reason: reason || "Reversed via Admin Dashboard",
      });
      return NextResponse.json({ success: true, action: "REVERSE", transaction: updated });
    }

    if (action === "APPROVE") {
      const updated = await ReferralRewardService.approveFlaggedReward(
        transactionId,
        founder.email
      );
      return NextResponse.json({ success: true, action: "APPROVE", transaction: updated });
    }

    return NextResponse.json({ error: `Unknown action '${action}'` }, { status: 400 });
  } catch (error: any) {
    const statusCode = error.statusCode || 500;
    return NextResponse.json(
      { error: error.message || "Failed to process reward transaction action" },
      { status: statusCode }
    );
  }
}
