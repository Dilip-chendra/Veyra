import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { PartnerReferralService } from "@/lib/services/partnerReferralService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const { id } = await params;

    const payouts = await db.partnerPayout.findMany({
      where: { partnerId: id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      payouts: payouts.map((p) => ({
        ...p,
        amount: p.amount.toNumber(),
      })),
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const { id } = await params;

    const partner = await db.partner.findUnique({ where: { id } });
    if (!partner) {
      return NextResponse.json({ success: false, error: "Partner not found." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const amount = Number(body.amount);
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: "Valid positive payout amount required." }, { status: 400 });
    }

    const periodStart = body.periodStart ? new Date(body.periodStart) : new Date(Date.now() - 30 * 86400000);
    const periodEnd = body.periodEnd ? new Date(body.periodEnd) : new Date();

    const payout = await PartnerReferralService.recordPayout({
      partnerId: id,
      amount,
      currency: body.currency || "INR",
      payoutReference: body.payoutReference,
      periodStart,
      periodEnd,
      notes: body.notes,
    });

    await FounderAuthorizationService.logAuditAction({
      adminUserId: founder.userId,
      adminEmail: founder.email,
      action: "RECORD_PAYOUT",
      targetType: "PAYOUT",
      targetId: payout.id,
      metadata: {
        partnerId: id,
        amount,
        reference: body.payoutReference,
      },
    });

    return NextResponse.json({
      success: true,
      payout: {
        ...payout,
        amount: payout.amount.toNumber(),
      },
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}
