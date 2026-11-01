import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const url = new URL(req.url);
    const partnerId = url.searchParams.get("partnerId") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 100);
    const page = Math.max(Number(url.searchParams.get("page")) || 1, 1);
    const skip = (page - 1) * limit;

    const where: any = {};
    if (partnerId) where.partnerId = partnerId;
    if (status) where.status = status;

    const [total, conversions] = await Promise.all([
      db.partnerConversion.count({ where }),
      db.partnerConversion.findMany({
        where,
        orderBy: { convertedAt: "desc" },
        skip,
        take: limit,
        include: {
          partner: {
            select: { id: true, name: true, referralCode: true, email: true },
          },
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      total,
      page,
      limit,
      conversions: conversions.map((c) => ({
        ...c,
        grossAmount: c.grossAmount.toNumber(),
        eligibleRevenue: c.eligibleRevenue.toNumber(),
        commissionRate: c.commissionRate.toNumber(),
        commissionAmount: c.commissionAmount.toNumber(),
      })),
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);

    const body = await req.json().catch(() => ({}));
    const { conversionId, status, reversalReason } = body;

    if (!conversionId || !["PENDING", "APPROVED", "PAID", "REVERSED"].includes(status)) {
      return NextResponse.json(
        { success: false, error: "Valid conversionId and status required." },
        { status: 400 }
      );
    }

    const conversion = await db.partnerConversion.findUnique({
      where: { id: conversionId },
    });

    if (!conversion) {
      return NextResponse.json({ success: false, error: "Conversion not found." }, { status: 404 });
    }

    const updated = await db.partnerConversion.update({
      where: { id: conversionId },
      data: {
        status,
        ...(reversalReason ? { reversalReason } : {}),
      },
    });

    await FounderAuthorizationService.logAuditAction({
      adminUserId: founder.userId,
      adminEmail: founder.email,
      action: "UPDATE_COMMISSION_STATUS",
      targetType: "COMMISSION",
      targetId: conversionId,
      metadata: { previousStatus: conversion.status, newStatus: status, reversalReason },
    });

    return NextResponse.json({
      success: true,
      conversion: {
        ...updated,
        grossAmount: updated.grossAmount.toNumber(),
        eligibleRevenue: updated.eligibleRevenue.toNumber(),
        commissionRate: updated.commissionRate.toNumber(),
        commissionAmount: updated.commissionAmount.toNumber(),
      },
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}
