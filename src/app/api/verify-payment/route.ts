import { RazorpayService } from "../../../lib/services/razorpayService.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    
    const order_id = body.razorpay_order_id || body.order_id;
    const payment_id = body.razorpay_payment_id || body.payment_id;
    const signature = body.razorpay_signature || body.signature;

    // Validate missing fields -> return 400
    if (!order_id || !payment_id || !signature) {
      return Response.json(
        {
          error: "Missing required payment verification fields (order_id, payment_id, signature).",
          success: false,
        },
        { status: 400 }
      );
    }

    // Verify HMAC-SHA256 signature
    const isValid = RazorpayService.verifyPaymentSignature({
      order_id,
      payment_id,
      signature,
    });

    if (!isValid) {
      return Response.json(
        {
          error: "Invalid payment signature. Verification failed.",
          success: false,
        },
        { status: 400 }
      );
    }

    // Signatures match -> return success
    return Response.json(
      {
        success: true,
        message: "Payment signature verified successfully.",
        order_id,
        payment_id,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("[API:verify-payment] Error verifying payment:", error);
    return Response.json(
      {
        error: error.message || "Internal server error during payment verification.",
        success: false,
      },
      { status: 500 }
    );
  }
}
