import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { EntitlementService } from "../../../../lib/services/entitlementService.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const razorpayOrderId = body.razorpay_order_id || body.orderId || body.order_id;
    const razorpayPaymentId = body.razorpay_payment_id || body.paymentId || body.payment_id;
    const razorpaySignature = body.razorpay_signature || body.signature;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return Response.json(
        { error: "Missing required verification fields (order_id, payment_id, signature)" },
        { status: 400 }
      );
    }

    const result = await EntitlementService.verifyAndGrantCredit({
      userId: session.userId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    const entitlements = await EntitlementService.getEntitlements(session.userId);

    const creditsGranted = result.creditsGranted || 1;
    return Response.json({
      success: true,
      message: `Payment verified successfully. ${creditsGranted} interview credit${creditsGranted > 1 ? "s have" : " has"} been added to your account.`,
      granted: result.granted,
      creditsGranted,
      entitlements,
      order: {
        id: result.order.id,
        amount: result.order.amount,
        currency: result.order.currency,
        status: result.order.status,
        productId: result.order.productId,
        credits: result.order.credits,
      },
    });
  } catch (error: any) {
    console.error("[Payments Verify API Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to verify payment" },
      { status: error?.status || 400 }
    );
  }
}
