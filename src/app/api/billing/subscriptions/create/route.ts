import { getSessionFromRequest } from "@/lib/auth";
import { EntitlementService } from "@/lib/services/entitlementService";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized: Please sign in to choose a subscription." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const planId = (body.planId || body.plan || "starter").toLowerCase();
    const interval = (body.interval === "yearly" ? "yearly" : "monthly") as "monthly" | "yearly";

    if (!["starter", "pro", "premium"].includes(planId)) {
      return Response.json({ error: "Invalid subscription tier. Choose starter, pro, or premium." }, { status: 400 });
    }

    const result = await EntitlementService.createSubscriptionOrder({
      userId: session.userId,
      planId: planId as "starter" | "pro" | "premium",
      interval,
      notes: body.notes || {},
    });

    return Response.json({
      success: true,
      order_id: result.orderId,
      orderId: result.orderId,
      amount: result.amount,
      currency: result.currency,
      key_id: result.keyId,
      keyId: result.keyId,
      paymentOrderId: result.paymentOrderId,
      plan: result.plan,
    });
  } catch (error: any) {
    console.error("[Billing Subscription Create Order Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to create subscription order" },
      { status: error?.status || 500 }
    );
  }
}
