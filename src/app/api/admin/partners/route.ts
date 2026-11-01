import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import { normalizeEmail } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const partners = await db.partner.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            clicks: true,
            attributions: true,
            conversions: true,
            events: true,
            payouts: true,
          },
        },
      },
    });

    // Compute financial summaries per partner
    const enriched = await Promise.all(
      partners.map(async (p) => {
        const revenue = await db.partnerConversion.aggregate({
          _sum: { grossAmount: true, commissionAmount: true },
          where: { partnerId: p.id, status: { in: ["APPROVED", "PAID", "PENDING"] } },
        });

        const payouts = await db.partnerPayout.aggregate({
          _sum: { amount: true },
          where: { partnerId: p.id, payoutStatus: "COMPLETED" },
        });

        const totalGross = revenue._sum.grossAmount?.toNumber() || 0;
        const totalEarnedCommission = revenue._sum.commissionAmount?.toNumber() || 0;
        const totalPaidPayouts = payouts._sum.amount?.toNumber() || 0;
        const pendingPayoutBalance = Math.max(0, totalEarnedCommission - totalPaidPayouts);

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
        const referralLink = `${appUrl}/?ref=${p.referralCode}`;

        return {
          ...p,
          commissionRate: p.commissionRate.toNumber(),
          referralLink,
          metrics: {
            clicks: p._count.clicks,
            signups: p._count.attributions,
            conversions: p._count.conversions,
            totalGross,
            totalEarnedCommission,
            totalPaidPayouts,
            pendingPayoutBalance,
          },
        };
      })
    );

    return NextResponse.json({ success: true, partners: enriched });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);

    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    let referralCode = typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase() : "";
    let promoCode = typeof body.promoCode === "string" && body.promoCode.trim() ? body.promoCode.trim().toUpperCase() : null;

    if (!name || !email || !referralCode) {
      return NextResponse.json(
        { success: false, error: "Partner name, email, and unique referral code are required." },
        { status: 400 }
      );
    }

    // Sanitize referral code: letters, numbers, hyphens, underscores only
    referralCode = referralCode.replace(/[^A-Z0-9_-]/g, "");
    if (referralCode.length < 3 || referralCode.length > 32) {
      return NextResponse.json(
        { success: false, error: "Referral code must be 3-32 alphanumeric characters." },
        { status: 400 }
      );
    }

    // Check code uniqueness
    const existingCode = await db.partner.findFirst({
      where: {
        OR: [
          { referralCode },
          ...(promoCode ? [{ promoCode }] : []),
        ],
      },
    });

    if (existingCode) {
      return NextResponse.json(
        { success: false, error: "Referral code or promo code already exists in the system." },
        { status: 409 }
      );
    }

    const commissionType = body.commissionType === "FIXED" ? "FIXED" : "PERCENTAGE";
    const commissionRate = new Prisma.Decimal(
      typeof body.commissionRate === "number" || typeof body.commissionRate === "string"
        ? String(body.commissionRate)
        : "20.0"
    );

    const validDurations = ["LIFETIME", "FIRST_PURCHASE", "FIXED_DURATION"];
    const commissionDuration = validDurations.includes(body.commissionDuration)
      ? body.commissionDuration
      : "LIFETIME";

    const attributionWindowDays =
      typeof body.attributionWindowDays === "number" && body.attributionWindowDays > 0
        ? Math.floor(body.attributionWindowDays)
        : 90;

    const agreementStartDate = body.agreementStartDate ? new Date(body.agreementStartDate) : new Date();
    const agreementEndDate = body.agreementEndDate ? new Date(body.agreementEndDate) : null;

    const metadataObj: Record<string, any> = {};
    if (body.notes) metadataObj.notes = body.notes;
    if (body.phone) metadataObj.phone = body.phone;
    if (body.payoutDetails) metadataObj.payoutDetails = body.payoutDetails;
    if (body.fixedDurationDays) metadataObj.fixedDurationDays = body.fixedDurationDays;

    const partner = await db.partner.create({
      data: {
        name,
        email,
        referralCode,
        promoCode,
        commissionType,
        commissionRate,
        commissionDuration,
        attributionModel: "LAST_TOUCH",
        attributionWindowDays,
        agreementStartDate,
        agreementEndDate,
        status: "ACTIVE",
        metadata: JSON.stringify(metadataObj),
      },
    });

    await FounderAuthorizationService.logAuditAction({
      adminUserId: founder.userId,
      adminEmail: founder.email,
      action: "CREATE_PARTNER",
      targetType: "PARTNER",
      targetId: partner.id,
      metadata: {
        name: partner.name,
        referralCode: partner.referralCode,
        commissionRate: partner.commissionRate.toString(),
        commissionDuration: partner.commissionDuration,
      },
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
    const referralLink = `${appUrl}/?ref=${partner.referralCode}`;

    return NextResponse.json({
      success: true,
      partner: {
        ...partner,
        commissionRate: partner.commissionRate.toNumber(),
        referralLink,
      },
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}
