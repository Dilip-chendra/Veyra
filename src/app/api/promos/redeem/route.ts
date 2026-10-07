import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { PromoService } from "@/lib/services/promoService";
import { RateLimitService } from "@/lib/services/rateLimitService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 });
  }

  const clientIp = RateLimitService.getClientIp(req);
  const userAgent = req.headers.get("user-agent") || "";

  try {
    const body = await req.json().catch(() => ({}));
    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (!code) {
      return NextResponse.json({ error: "Promo code is required." }, { status: 400 });
    }

    const res = await PromoService.redeemPromo({
      userId: session.userId,
      code,
      ipAddress: clientIp,
      userAgent,
    });

    return NextResponse.json(res);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to redeem promo code." },
      { status: err.statusCode || 400 }
    );
  }
}
