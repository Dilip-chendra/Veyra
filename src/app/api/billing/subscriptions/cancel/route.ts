import { getSessionFromRequest } from "@/lib/auth";
import { EntitlementService } from "@/lib/services/entitlementService";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const updated = await EntitlementService.cancelSubscription(session.userId);

    return Response.json({
      success: true,
      message: "Your subscription will cancel at the end of the current billing period. You retain access until then.",
      subscription: updated,
    });
  } catch (error: any) {
    console.error("[Billing Subscription Cancel Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to cancel subscription" },
      { status: 400 }
    );
  }
}
