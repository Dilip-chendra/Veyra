import { db } from "../db.ts";
import { RazorpayService } from "./razorpayService.ts";

export const INITIAL_FREE_CREDITS = 3;
export const PRICE_PER_INTERVIEW_PAISE = 9500; // ₹95.00 INR
export const PRICE_PER_INTERVIEW_INR = 95;
export const PAYMENT_CURRENCY = "INR";

export class PaymentRequiredError extends Error {
  public statusCode = 402;
  public code = "PAYMENT_REQUIRED";
  public pricePaise = PRICE_PER_INTERVIEW_PAISE;
  public priceInr = PRICE_PER_INTERVIEW_INR;
  public currency = PAYMENT_CURRENCY;

  constructor(message = "Your 3 free interviews are complete. Please unlock another interview.") {
    super(message);
    this.name = "PaymentRequiredError";
  }
}

export interface UserEntitlementsSummary {
  freeRemaining: number;
  paidRemaining: number;
  totalRemaining: number;
  freeConsumed: number;
  paidConsumed: number;
  requiresPayment: boolean;
  pricePaise: number;
  priceInr: number;
  currency: string;
}

export class EntitlementService {
  /**
   * Idempotently ensure that a user has their initial 3 free interview credits.
   * If the user already has any entitlement rows, do nothing.
   */
  public static async ensureInitialEntitlements(userId: string, tx?: any): Promise<void> {
    const client = tx || db;
    const existingCount = await client.interviewEntitlement.count({
      where: { userId },
    });

    if (existingCount === 0) {
      // Seed 3 free available credits
      const freeCredits = Array.from({ length: INITIAL_FREE_CREDITS }).map(() => ({
        userId,
        source: "FREE",
        status: "AVAILABLE",
      }));

      await client.interviewEntitlement.createMany({
        data: freeCredits,
      });
    }
  }

  /**
   * Get the entitlement balance summary for a user.
   */
  public static async getEntitlements(userId: string): Promise<UserEntitlementsSummary> {
    await this.ensureInitialEntitlements(userId);

    const entitlements = await db.interviewEntitlement.findMany({
      where: { userId },
      select: {
        source: true,
        status: true,
      },
    });

    let freeRemaining = 0;
    let paidRemaining = 0;
    let freeConsumed = 0;
    let paidConsumed = 0;

    for (const item of entitlements) {
      if (item.source === "FREE") {
        if (item.status === "AVAILABLE" || item.status === "RESERVED") {
          freeRemaining++;
        } else if (item.status === "CONSUMED") {
          freeConsumed++;
        }
      } else if (item.source === "PURCHASE") {
        if (item.status === "AVAILABLE" || item.status === "RESERVED") {
          paidRemaining++;
        } else if (item.status === "CONSUMED") {
          paidConsumed++;
        }
      }
    }

    const totalRemaining = freeRemaining + paidRemaining;
    const requiresPayment = totalRemaining === 0;

    return {
      freeRemaining,
      paidRemaining,
      totalRemaining,
      freeConsumed,
      paidConsumed,
      requiresPayment,
      pricePaise: PRICE_PER_INTERVIEW_PAISE,
      priceInr: PRICE_PER_INTERVIEW_INR,
      currency: PAYMENT_CURRENCY,
    };
  }

  /**
   * Atomically reserve one available interview credit for a user.
   * Priority: FREE credit first, then PURCHASE credit.
   * Throws PaymentRequiredError if no credits are available.
   */
  public static async reserveCredit(userId: string) {
    return await db.$transaction(async (tx) => {
      await this.ensureInitialEntitlements(userId, tx);

      // 1. Prioritize FREE credits
      let candidate = await tx.interviewEntitlement.findFirst({
        where: {
          userId,
          status: "AVAILABLE",
          source: "FREE",
        },
        orderBy: { createdAt: "asc" },
      });

      // 2. Fall back to PURCHASE credits
      if (!candidate) {
        candidate = await tx.interviewEntitlement.findFirst({
          where: {
            userId,
            status: "AVAILABLE",
            source: "PURCHASE",
          },
          orderBy: { createdAt: "asc" },
        });
      }

      if (!candidate) {
        throw new PaymentRequiredError();
      }

      // 3. Mark as RESERVED
      const reserved = await tx.interviewEntitlement.update({
        where: { id: candidate.id },
        data: {
          status: "RESERVED",
          reservedAt: new Date(),
        },
      });

      return reserved;
    });
  }

  /**
   * Finalize consumption of a reserved credit and attach it to the interview session.
   */
  public static async consumeCredit(entitlementId: string, interviewSessionId?: string | null, tx?: any) {
    const client = tx || db;
    const data: any = {
      status: "CONSUMED",
      consumedAt: new Date(),
    };
    if (interviewSessionId) {
      data.interviewSessionId = interviewSessionId;
    }
    return await client.interviewEntitlement.update({
      where: { id: entitlementId },
      data,
    });
  }

  /**
   * Release a reserved credit back to AVAILABLE if interview creation aborts or fails.
   */
  public static async releaseCredit(entitlementId: string, tx?: any) {
    const client = tx || db;
    return await client.interviewEntitlement.update({
      where: { id: entitlementId },
      data: {
        status: "AVAILABLE",
        reservedAt: null,
        releasedAt: new Date(),
      },
    });
  }

  /**
   * Create a Razorpay Order for purchasing 1 interview credit (₹95 = 9500 paise).
   */
  public static async createOrderForInterview(userId: string, notes?: Record<string, string>) {
    const rzpOrder = await RazorpayService.createOrder({
      amount: PRICE_PER_INTERVIEW_PAISE,
      currency: PAYMENT_CURRENCY,
      receipt: `rcpt_iv_${Date.now()}_${userId.slice(-6)}`,
      notes: {
        userId,
        purpose: "INTERVIEW_CREDIT",
        ...notes,
      },
    });

    const paymentOrder = await db.paymentOrder.create({
      data: {
        userId,
        razorpayOrderId: rzpOrder.order_id,
        amount: PRICE_PER_INTERVIEW_PAISE,
        currency: PAYMENT_CURRENCY,
        status: "CREATED",
        purpose: "INTERVIEW_CREDIT",
      },
    });

    return {
      orderId: rzpOrder.order_id,
      amount: PRICE_PER_INTERVIEW_PAISE,
      currency: PAYMENT_CURRENCY,
      keyId: rzpOrder.key_id,
      paymentOrderId: paymentOrder.id,
    };
  }

  /**
   * Verify signature and grant 1 PURCHASE interview credit idempotently.
   */
  public static async verifyAndGrantCredit(params: {
    userId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    const { userId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = params;

    // 1. Verify cryptographic HMAC-SHA256 signature
    const isValid = RazorpayService.verifyPaymentSignature({
      order_id: razorpayOrderId,
      payment_id: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isValid) {
      const err: any = new Error("Invalid payment signature.");
      err.status = 400;
      throw err;
    }

    // 2. Atomic database update and credit grant
    return await db.$transaction(async (tx) => {
      const order = await tx.paymentOrder.findUnique({
        where: { razorpayOrderId },
      });

      if (!order) {
        // If order was created outside this table (e.g. direct Razorpay API test), create record
        const createdOrder = await tx.paymentOrder.create({
          data: {
            userId,
            razorpayOrderId,
            razorpayPaymentId,
            amount: PRICE_PER_INTERVIEW_PAISE,
            currency: PAYMENT_CURRENCY,
            status: "PAID",
            purpose: "INTERVIEW_CREDIT",
            paidAt: new Date(),
          },
        });

        const entitlement = await tx.interviewEntitlement.create({
          data: {
            userId,
            source: "PURCHASE",
            status: "AVAILABLE",
            paymentOrderId: createdOrder.id,
            razorpayPaymentId,
          },
        });

        return {
          order: createdOrder,
          entitlement,
          granted: true,
        };
      }

      if (order.userId !== userId) {
        const err: any = new Error("Order does not belong to the authenticated user.");
        err.status = 403;
        throw err;
      }

      // Check if already processed (Idempotent)
      if (order.status === "PAID") {
        const existingEntitlement = await tx.interviewEntitlement.findFirst({
          where: { paymentOrderId: order.id },
        });

        if (existingEntitlement) {
          return {
            order,
            entitlement: existingEntitlement,
            granted: false, // Already granted previously
          };
        }
      }

      // Update order to PAID
      const updatedOrder = await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: "PAID",
          razorpayPaymentId,
          paidAt: new Date(),
        },
      });

      // Grant exactly 1 PURCHASE interview credit
      const entitlement = await tx.interviewEntitlement.create({
        data: {
          userId,
          source: "PURCHASE",
          status: "AVAILABLE",
          paymentOrderId: updatedOrder.id,
          razorpayPaymentId,
        },
      });

      return {
        order: updatedOrder,
        entitlement,
        granted: true,
      };
    });
  }

  /**
   * Process Razorpay webhook events idempotently.
   */
  public static async processWebhook(rawBody: string, signature: string) {
    // 1. Verify webhook signature
    const isValid = RazorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      const err: any = new Error("Invalid webhook signature.");
      err.status = 400;
      throw err;
    }

    const payload = JSON.parse(rawBody);
    const eventId = payload.event_id || payload.id || `evt_${Date.now()}_${Math.random()}`;
    const eventType = payload.event || "unknown";

    // 2. Check for duplicate webhook event
    const existingEvent = await db.paymentWebhookEvent.findUnique({
      where: { eventId },
    });

    if (existingEvent) {
      return { duplicate: true, eventId, eventType };
    }

    // 3. Handle payment captured or order paid
    if (eventType === "payment.captured" || eventType === "order.paid") {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderEntity = payload.payload?.order?.entity;

      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id;

      if (orderId && paymentId) {
        await db.$transaction(async (tx) => {
          const order = await tx.paymentOrder.findUnique({
            where: { razorpayOrderId: orderId },
          });

          if (order && order.status !== "PAID") {
            await tx.paymentOrder.update({
              where: { id: order.id },
              data: {
                status: "PAID",
                razorpayPaymentId: paymentId,
                paidAt: new Date(),
              },
            });

            // Grant 1 credit if not already granted
            const existingEntitlement = await tx.interviewEntitlement.findFirst({
              where: { paymentOrderId: order.id },
            });

            if (!existingEntitlement) {
              await tx.interviewEntitlement.create({
                data: {
                  userId: order.userId,
                  source: "PURCHASE",
                  status: "AVAILABLE",
                  paymentOrderId: order.id,
                  razorpayPaymentId: paymentId,
                },
              });
            }
          }
        });
      }
    }

    // 4. Record event
    await db.paymentWebhookEvent.create({
      data: {
        eventId,
        eventType,
      },
    });

    return { success: true, eventId, eventType };
  }
}
