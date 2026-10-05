import { RazorpayService } from "../../../lib/services/razorpayService.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { amount, currency = "INR", receipt, notes } = body;

    // Validate amount (must be provided and >= 100 paise)
    if (amount === undefined || amount === null || typeof amount !== "number" || isNaN(amount)) {
      return Response.json(
        { error: "Amount is required and must be a valid number in paise." },
        { status: 400 }
      );
    }

    if (amount < 100) {
      return Response.json(
        { error: "Amount must be at least 100 paise (1 INR)." },
        { status: 400 }
      );
    }

    const order = await RazorpayService.createOrder({
      amount,
      currency,
      receipt,
      notes,
    });

    return Response.json(
      {
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency,
        key_id: order.key_id,
        receipt: order.receipt,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("[API:create-order] Error creating order:", error);

    const status = error.status || 500;
    const message = error.message || "Failed to create Razorpay order";

    return Response.json(
      { error: message },
      { status: status >= 400 && status < 600 ? status : 500 }
    );
  }
}
