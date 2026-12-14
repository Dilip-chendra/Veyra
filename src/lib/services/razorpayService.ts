import crypto from "crypto";

export interface CreateOrderParams {
  amount: number; // in paise (e.g., 100 = 1 INR)
  currency?: string;
  receipt?: string;
  notes?: Record<string, string>;
}

export interface CreateOrderResult {
  order_id: string;
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  key_id?: string;
}

export interface VerifySignatureParams {
  order_id: string;
  payment_id: string;
  signature: string;
}

export class RazorpayService {
  public static getKeyId(): string {
    const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
    if (keyId) {
      return keyId;
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error("RAZORPAY_KEY_ID is not configured in production environment.");
    }
    return "rzp_test_local_unconfigured";
  }

  public static getKeySecret(): string {
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
    if (keySecret) {
      return keySecret;
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error("RAZORPAY_KEY_SECRET is not configured in production environment.");
    }
    return "razorpay_test_local_secret_unconfigured";
  }

  public static getClientKeyId(): string {
    return this.getKeyId();
  }

  /**
   * Create a Razorpay Order using standard fetch (Cloudflare Workers + Node.js compatible)
   * @param params { amount, currency, receipt, notes }
   * @throws Error with status code indicators if validation or API fails
   */
  public static async createOrder(params: CreateOrderParams): Promise<CreateOrderResult> {
    const { amount, currency = "INR", receipt, notes = {} } = params;

    // Validate amount (must be integer paise, minimum 100 paise)
    if (typeof amount !== "number" || isNaN(amount) || amount < 100) {
      const err: any = new Error("Invalid order amount. Minimum amount is 100 paise (1 INR).");
      err.status = 400;
      throw err;
    }

    let keyId: string;
    let keySecret: string;
    try {
      keyId = this.getKeyId();
      keySecret = this.getKeySecret();
    } catch (e: any) {
      const err: any = new Error(e.message || "Razorpay credentials not configured.");
      err.status = 401;
      throw err;
    }

    try {
      const sanitizedReceipt = receipt || `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;

      const apiRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify({
          amount: Math.round(amount),
          currency: currency.toUpperCase(),
          receipt: sanitizedReceipt,
          notes,
        }),
        signal: AbortSignal.timeout(12000),
      });

      const order = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok || !order?.id) {
        const err: any = new Error(
          order?.error?.description || order?.message || `Razorpay API returned HTTP ${apiRes.status}`
        );
        err.status = apiRes.status || 500;
        err.details = order;
        throw err;
      }

      return {
        order_id: order.id,
        id: order.id,
        amount: Number(order.amount),
        currency: order.currency,
        receipt: order.receipt || undefined,
        key_id: keyId,
      };
    } catch (apiError: any) {
      if (apiError?.status) throw apiError;
      console.error("[RazorpayService] Order creation error:", apiError);
      const err: any = new Error(apiError?.message || "Failed to create Razorpay order.");
      err.status = 500;
      err.details = apiError;
      throw err;
    }
  }

  /**
   * Verify Razorpay Payment Signature
   * Algorithm: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
   */
  public static verifyPaymentSignature(params: VerifySignatureParams): boolean {
    const { order_id, payment_id, signature } = params;

    if (!order_id || !payment_id || !signature) {
      return false;
    }

    let secret: string;
    try {
      secret = this.getKeySecret();
    } catch {
      return false;
    }

    const payload = `${order_id}|${payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");

    if (expectedSignature.length !== signature.length) {
      return false;
    }

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf-8"),
        Buffer.from(signature, "utf-8")
      );
    } catch {
      return false;
    }
  }

  public static getWebhookSecret(): string {
    const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
    if (secret) {
      return secret;
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured in production environment.");
    }
    return (process.env.RAZORPAY_KEY_SECRET || "razorpay_test_local_webhook_secret").trim();
  }

  /**
   * Verify Razorpay Webhook Signature
   * Algorithm: HMAC-SHA256(rawBody, WEBHOOK_SECRET)
   */
  public static verifyWebhookSignature(rawBody: string, signature: string, webhookSecret?: string): boolean {
    if (!rawBody || !signature) {
      return false;
    }

    let secret = webhookSecret;
    if (!secret) {
      try {
        secret = this.getWebhookSecret();
      } catch {
        return false;
      }
    }

    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    if (expectedSignature.length !== signature.length) {
      return false;
    }

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf-8"),
        Buffer.from(signature, "utf-8")
      );
    } catch {
      return false;
    }
  }
}
