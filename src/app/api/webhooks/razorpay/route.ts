import { EntitlementService } from "../../../../lib/services/entitlementService.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const signature = req.headers.get("x-razorpay-signature");
    if (!signature) {
      return Response.json({ error: "Missing x-razorpay-signature header" }, { status: 400 });
    }

    const rawBody = await req.text();
    if (!rawBody) {
      return Response.json({ error: "Missing webhook payload" }, { status: 400 });
    }

    const result = await EntitlementService.processWebhook(rawBody, signature);

    return Response.json({
      success: true,
      message: "Webhook processed successfully",
      ...result,
    });
  } catch (error: any) {
    console.error("[Razorpay Webhook Error]:", error);
    return Response.json(
      { error: error?.message || "Webhook processing error" },
      { status: error?.status || 500 }
    );
  }
}
