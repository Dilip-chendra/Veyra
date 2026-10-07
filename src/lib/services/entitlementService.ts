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
      const user = await client.user.findUnique({
        where: { id: userId },
        select: { id: true, phone: true, phoneVerified: true, trustState: true },
      });

      // Strict Anti-Abuse Check:
      // If phone is present, verify whether another account already claimed the primary free entitlement for this phone.
      if (user && user.phone) {
        const existingVerifiedPhone = await client.verifiedPhone.findUnique({
          where: { phoneNumber: user.phone },
        });

        if (existingVerifiedPhone && existingVerifiedPhone.primaryUserId !== userId) {
          // DUPLICATE IDENTITY DETECTED: Do NOT grant free credits.
          console.warn(`[EntitlementService] Duplicate phone ${user.phone} for user ${userId}. Free entitlement denied.`);
          return;
        }

        // Phone Intelligence Check (VoIP / High Risk)
        const { PhoneIntelligenceService } = await import("./phoneIntelligenceService.ts");
        const phoneIntel = await PhoneIntelligenceService.lookup(user.phone);
        const phoneRisk = PhoneIntelligenceService.evaluatePhoneRisk(phoneIntel);
        if (phoneRisk.decision === "RESTRICTED" || phoneRisk.decision === "HELD_FOR_REVIEW") {
          console.warn(`[EntitlementService] Phone intelligence decision ${phoneRisk.decision} for user ${userId}. Free entitlement held.`);
          return;
        }

        // Identity Cluster Graph Check (Multi-Account / Farming Cluster)
        const { IdentityClusterService } = await import("./identityClusterService.ts");
        const clusterEval = await IdentityClusterService.evaluateClusterEntitlement(userId);
        if (!clusterEval.canClaimFreeQuota) {
          console.warn(`[EntitlementService] Cluster limit reached for user ${userId}. Free entitlement denied.`);
          return;
        }

        // Grant 3 free credits to the verified phone identity
        const freeCredits = Array.from({ length: INITIAL_FREE_CREDITS }).map(() => ({
          userId,
          source: "FREE",
          status: "AVAILABLE",
          phoneIdentity: user.phone,
        }));

        await client.interviewEntitlement.createMany({
          data: freeCredits,
        });

        await IdentityClusterService.recordClusterFreeClaim(userId);

        await client.interviewEntitlementEvent.create({
          data: {
            userId,
            eventType: "GRANTED",
            source: "FREE",
            quantity: INITIAL_FREE_CREDITS,
            idempotencyKey: `init_free_${userId}`,
            details: JSON.stringify({ phone: user.phone, clusterId: clusterEval.clusterId }),
          },
        }).catch(() => {});
        return;
      }

      // If user is restricted or suspended, do not grant free credits
      if (user && (user.trustState === "RESTRICTED" || user.trustState === "SUSPENDED")) {
        return;
      }

      // Legacy / Unrestricted initial account creation
      const freeCredits = Array.from({ length: INITIAL_FREE_CREDITS }).map(() => ({
        userId,
        source: "FREE",
        status: "AVAILABLE",
      }));

      await client.interviewEntitlement.createMany({
        data: freeCredits,
      });

      await client.interviewEntitlementEvent.create({
        data: {
          userId,
          eventType: "GRANTED",
          source: "FREE",
          quantity: INITIAL_FREE_CREDITS,
          idempotencyKey: `init_free_${userId}`,
          details: JSON.stringify({ initial: true }),
        },
      }).catch(() => {});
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
      if (item.source === "FREE" || item.source === "PROMO" || item.source === "REFERRAL") {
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
   * Priority: FREE / PROMO / REFERRAL credit first, then PURCHASE credit.
   * Throws PaymentRequiredError if no credits are available.
   */
  public static async reserveCredit(userId: string) {
    return await db.$transaction(async (tx) => {
      await this.ensureInitialEntitlements(userId, tx);

      // Check if user is restricted
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { trustState: true },
      });

      const isRestricted = user?.trustState === "RESTRICTED" || user?.trustState === "SUSPENDED";

      // 1. Prioritize FREE / PROMO credits (if not restricted)
      let candidate = null;
      if (!isRestricted) {
        candidate = await tx.interviewEntitlement.findFirst({
          where: {
            userId,
            status: "AVAILABLE",
            source: { in: ["FREE", "PROMO", "REFERRAL"] },
          },
          orderBy: { createdAt: "asc" },
        });
      }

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

      // 3. Mark as RESERVED atomically with conditional WHERE check
      const updateRes = await tx.interviewEntitlement.updateMany({
        where: {
          id: candidate.id,
          status: "AVAILABLE",
        },
        data: {
          status: "RESERVED",
          reservedAt: new Date(),
        },
      });

      if (updateRes.count === 0) {
        throw new PaymentRequiredError("Credit already reserved by concurrent request.");
      }

      return candidate;
    });
  }

  /**
   * Finalize consumption of a reserved credit and attach it to the interview session.
   * Creates an immutable FreeUsageLedger / InterviewEntitlementEvent record.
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
    const updated = await client.interviewEntitlement.update({
      where: { id: entitlementId },
      data,
    });

    // Record immutable consumption ledger entry
    await client.interviewEntitlementEvent.create({
      data: {
        userId: updated.userId,
        entitlementId: updated.id,
        eventType: "CONSUMED",
        source: updated.source,
        quantity: 1,
        idempotencyKey: `consume_${updated.id}_${interviewSessionId || Date.now()}`,
        details: JSON.stringify({ interviewSessionId }),
      },
    }).catch(() => {});

    return updated;
  }

  /**
   * Release a reserved credit back to AVAILABLE if interview creation aborts or fails.
   */
  public static async releaseCredit(entitlementId: string, tx?: any) {
    const client = tx || db;
    const updated = await client.interviewEntitlement.update({
      where: { id: entitlementId },
      data: {
        status: "AVAILABLE",
        reservedAt: null,
        releasedAt: new Date(),
      },
    });

    // Record reversal in ledger
    await client.interviewEntitlementEvent.create({
      data: {
        userId: updated.userId,
        entitlementId: updated.id,
        eventType: "REVERSED",
        source: updated.source,
        quantity: 1,
        idempotencyKey: `release_${updated.id}_${Date.now()}`,
      },
    }).catch(() => {});

    return updated;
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

      await tx.interviewEntitlementEvent.create({
        data: {
          userId,
          entitlementId: entitlement.id,
          eventType: "GRANTED",
          source: "PURCHASE",
          quantity: 1,
          idempotencyKey: `purchase_${updatedOrder.id}`,
          details: JSON.stringify({ razorpayPaymentId }),
        },
      }).catch(() => {});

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
