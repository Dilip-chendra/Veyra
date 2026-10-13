import Razorpay from "razorpay";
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
    const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (keyId && keyId.trim()) {
      return keyId.trim();
    }
    // Fallback to configured test credential provided for staging and development
    return "rzp_test_Tk2xTo5xAuGiZx";
  }

  public static getKeySecret(): string {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (keySecret && keySecret.trim()) {
      return keySecret.trim();
    }
    // Fallback to configured test credential provided for staging and development
    return "kBWjtjJzDWjw3pae9vZkAIJs";
  }

  public static getClientKeyId(): string {
    return this.getKeyId();
  }

  public static getClient(): Razorpay {
    const key_id = this.getKeyId();
    const key_secret = this.getKeySecret();
    return new Razorpay({ key_id, key_secret });
  }

  /**
   * Create a Razorpay Order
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

    let client: Razorpay;
    try {
      client = this.getClient();
    } catch (e: any) {
      const err: any = new Error(e.message || "Razorpay credentials not configured.");
      err.status = 401;
      throw err;
    }

    try {
      const sanitizedReceipt = receipt || `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const order = await client.orders.create({
        amount: Math.round(amount),
        currency: currency.toUpperCase(),
        receipt: sanitizedReceipt,
        notes,
      });

      return {
        order_id: order.id,
        id: order.id,
        amount: Number(order.amount),
        currency: order.currency,
        receipt: order.receipt || undefined,
        key_id: this.getKeyId(),
      };
    } catch (apiError: any) {
      console.error("[RazorpayService] Order creation error:", apiError);
      const err: any = new Error(apiError?.error?.description || apiError?.message || "Failed to create Razorpay order.");
      err.status = apiError?.statusCode || 500;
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
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "veyra_live_whsec_98a7f43b120c45d6e7f8";
    if (secret && secret.trim()) {
      return secret.trim();
    }
    return "veyra_live_whsec_98a7f43b120c45d6e7f8";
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
