import { getSessionFromRequest } from "@/lib/auth";
import { EntitlementService } from "@/lib/services/entitlementService";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const razorpayOrderId = body.razorpay_order_id || body.orderId || body.order_id;
    const razorpayPaymentId = body.razorpay_payment_id || body.paymentId || body.payment_id;
    const razorpaySignature = body.razorpay_signature || body.signature;
    const planId = (body.planId || body.plan || "starter").toLowerCase();
    const interval = (body.interval === "yearly" ? "yearly" : "monthly") as "monthly" | "yearly";

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return Response.json(
        { error: "Missing required verification fields (order_id, payment_id, signature)" },
        { status: 400 }
      );
    }

    const subscription = await EntitlementService.verifyAndActivateSubscription({
      userId: session.userId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      planId: planId as "starter" | "pro" | "premium",
      interval,
    });

    const entitlements = await EntitlementService.getEntitlements(session.userId);

    return Response.json({
      success: true,
      message: `Subscription successfully activated! You now have ${subscription.interviewsIncluded} interviews for this billing period.`,
      subscription,
      entitlements,
    });
  } catch (error: any) {
    console.error("[Billing Subscription Verify Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to verify subscription payment" },
      { status: error?.status || 400 }
    );
  }
}
