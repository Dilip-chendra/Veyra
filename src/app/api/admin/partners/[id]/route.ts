import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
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

    const summary = await PartnerReferralService.getPartnerPerformanceSummary(id);
    if (!summary) {
      return NextResponse.json({ success: false, error: "Partner not found." }, { status: 404 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
    const referralLink = `${appUrl}/?ref=${summary.partner.referralCode}`;

    return NextResponse.json({
      success: true,
      partner: {
        ...summary.partner,
        commissionRate: summary.partner.commissionRate.toNumber(),
        referralLink,
      },
      metrics: summary.metrics,
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}

export async function PATCH(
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
    const updateData: any = {};

    if (typeof body.name === "string" && body.name.trim()) {
      updateData.name = body.name.trim();
    }

    if (body.status === "ACTIVE" || body.status === "INACTIVE") {
      updateData.status = body.status;
    }

    if (body.commissionRate !== undefined) {
      updateData.commissionRate = new Prisma.Decimal(String(body.commissionRate));
    }

    if (body.commissionType === "PERCENTAGE" || body.commissionType === "FIXED") {
      updateData.commissionType = body.commissionType;
    }

    if (["LIFETIME", "FIRST_PURCHASE", "FIXED_DURATION"].includes(body.commissionDuration)) {
      updateData.commissionDuration = body.commissionDuration;
    }

    if (body.attributionWindowDays && Number(body.attributionWindowDays) > 0) {
      updateData.attributionWindowDays = Math.floor(Number(body.attributionWindowDays));
    }

    if (body.agreementEndDate !== undefined) {
      updateData.agreementEndDate = body.agreementEndDate ? new Date(body.agreementEndDate) : null;
    }

    if (body.notes || body.payoutDetails || body.fixedDurationDays !== undefined) {
      let meta: Record<string, any> = {};
      try {
        meta = JSON.parse(partner.metadata || "{}");
      } catch {}
      if (body.notes !== undefined) meta.notes = body.notes;
      if (body.payoutDetails !== undefined) meta.payoutDetails = body.payoutDetails;
      if (body.fixedDurationDays !== undefined) meta.fixedDurationDays = body.fixedDurationDays;
      updateData.metadata = JSON.stringify(meta);
    }

    const updated = await db.partner.update({
      where: { id },
      data: updateData,
    });

    await FounderAuthorizationService.logAuditAction({
      adminUserId: founder.userId,
      adminEmail: founder.email,
      action: "UPDATE_PARTNER",
      targetType: "PARTNER",
      targetId: id,
      metadata: updateData,
    });

    return NextResponse.json({
      success: true,
      partner: {
        ...updated,
        commissionRate: updated.commissionRate.toNumber(),
      },
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}
