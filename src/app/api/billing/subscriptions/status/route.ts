import { getSessionFromRequest } from "@/lib/auth";
import { EntitlementService, SUBSCRIPTION_PLANS } from "@/lib/services/entitlementService";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const entitlements = await EntitlementService.getEntitlements(session.userId);
    const subscription = await EntitlementService.getSubscription(session.userId);

    return Response.json({
      success: true,
      entitlements,
      subscription,
      availablePlans: SUBSCRIPTION_PLANS,
    });
  } catch (error: any) {
    console.error("[Billing Subscription Status Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to retrieve subscription status" },
      { status: 500 }
    );
  }
}
