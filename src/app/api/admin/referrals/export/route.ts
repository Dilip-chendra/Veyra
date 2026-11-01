import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

function toCsvRow(items: (string | number | null | undefined)[]): string {
  return items
    .map((item) => {
      if (item === null || item === undefined) return '""';
      const str = String(item).replace(/"/g, '""');
      return `"${str}"`;
    })
    .join(",");
}

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const url = new URL(req.url);
    const type = url.searchParams.get("type") || "partners";

    let csvContent = "";
    let filename = `veyra_${type}_${new Date().toISOString().slice(0, 10)}.csv`;

    if (type === "partners") {
      const partners = await db.partner.findMany({ orderBy: { createdAt: "desc" } });
      const header = ["ID", "Name", "Email", "Referral Code", "Promo Code", "Type", "Rate", "Duration", "Status", "Created At"];
      const rows = partners.map((p) => [
        p.id,
        p.name,
        p.email,
        p.referralCode,
        p.promoCode || "",
        p.commissionType,
        p.commissionRate.toString(),
        p.commissionDuration,
        p.status,
        p.createdAt.toISOString(),
      ]);
      csvContent = [toCsvRow(header), ...rows.map(toCsvRow)].join("\n");
    } else if (type === "commissions" || type === "conversions") {
      const conversions = await db.partnerConversion.findMany({
        orderBy: { convertedAt: "desc" },
        include: {
          partner: { select: { name: true, referralCode: true } },
          user: { select: { email: true } },
        },
      });
      const header = ["Conversion ID", "Partner", "Referral Code", "User Email", "Payment ID", "Gross Amount", "Currency", "Commission Amount", "Status", "Date"];
      const rows = conversions.map((c) => [
        c.id,
        c.partner?.name || "",
        c.partner?.referralCode || "",
        c.user?.email || "",
        c.paymentId,
        c.grossAmount.toString(),
        c.currency,
        c.commissionAmount.toString(),
        c.status,
        c.convertedAt.toISOString(),
      ]);
      csvContent = [toCsvRow(header), ...rows.map(toCsvRow)].join("\n");
    } else if (type === "payouts") {
      const payouts = await db.partnerPayout.findMany({
        orderBy: { createdAt: "desc" },
        include: { partner: { select: { name: true, referralCode: true } } },
      });
      const header = ["Payout ID", "Partner", "Referral Code", "Amount", "Currency", "Status", "Reference", "Paid At"];
      const rows = payouts.map((p) => [
        p.id,
        p.partner?.name || "",
        p.partner?.referralCode || "",
        p.amount.toString(),
        p.currency,
        p.payoutStatus,
        p.payoutReference || "",
        p.paidAt ? p.paidAt.toISOString() : "",
      ]);
      csvContent = [toCsvRow(header), ...rows.map(toCsvRow)].join("\n");
    } else {
      return NextResponse.json({ success: false, error: "Invalid export type." }, { status: 400 });
    }

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    return NextResponse.json({ success: false, error: err.message }, { status: statusCode });
  }
}
