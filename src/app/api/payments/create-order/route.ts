import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  EntitlementService,
  PRICE_PER_INTERVIEW_PAISE,
  PAYMENT_CURRENCY,
} from "../../../../lib/services/entitlementService.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const productId = body.productId || body.planId || body.notes?.productId || "single";
    const result = await EntitlementService.createOrderForInterview(
      session.userId,
      productId,
      body.notes || {}
    );

    return Response.json({
      success: true,
      order_id: result.orderId,
      orderId: result.orderId,
      amount: result.amount,
      currency: result.currency,
      key_id: result.keyId,
      keyId: result.keyId,
      paymentOrderId: result.paymentOrderId,
      productId: result.productId,
      credits: result.credits,
    });
  } catch (error: any) {
    console.error("[Payments Create Order API Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to create payment order" },
      { status: error?.status || 500 }
    );
  }
}
