import { db, ensureDatabaseSchema } from "../db.ts";
import { RazorpayService } from "./razorpayService.ts";

export const INITIAL_FREE_CREDITS = 1;
export const PRICE_PER_INTERVIEW_PAISE = 9500; // Legacy fallback
export const PRICE_PER_INTERVIEW_INR = 95;
export const PAYMENT_CURRENCY = "INR";

export interface PlanConfig {
  id: string; // "starter" | "pro" | "premium"
  name: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  monthlyPaise: number;
  annualPaise: number;
  monthlyInterviews: number;
  annualInterviews: number;
  description: string;
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<string, PlanConfig> = {
  starter: {
    id: "starter",
    name: "Starter",
    monthlyPriceInr: 499,
    annualPriceInr: 4990,
    monthlyPriceUsd: 9,
    annualPriceUsd: 90,
    monthlyPaise: 49900,
    annualPaise: 499000,
    monthlyInterviews: 8,
    annualInterviews: 96,
    description: "Essential interview calibration for targeted job searches.",
    features: [
      "8 Full-Length Adaptive AI Interviews per month",
      "All Modes: Technical, Live Coding, System Design, Behavioral",
      "Resume & GitHub context grounding",
      "Interactive code execution in 8 languages",
      "Instant rubric scorecards & diagnostic analysis",
      "Detailed gap remediation plan",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyPriceInr: 999,
    annualPriceInr: 9990,
    monthlyPriceUsd: 19,
    annualPriceUsd: 190,
    monthlyPaise: 99900,
    annualPaise: 999000,
    monthlyInterviews: 25,
    annualInterviews: 300,
    description: "Intensive preparation for active technical interview rounds.",
    features: [
      "25 Full-Length Adaptive AI Interviews per month",
      "All Interview Modes + Project Defense & System Design",
      "Elena Rostova & Marcus Vance executive personas",
      "Whiteboard architecture & live canvas diagramming",
      "Deep skill trajectory & weakness drill tracking",
      "Priority AI inference & ultra-low latency voice",
    ],
  },
  premium: {
    id: "premium",
    name: "Premium",
    monthlyPriceInr: 1999,
    annualPriceInr: 19990,
    monthlyPriceUsd: 39,
    annualPriceUsd: 390,
    monthlyPaise: 199900,
    annualPaise: 1999000,
    monthlyInterviews: 60,
    annualInterviews: 720,
    description: "Maximum mastery for career transitions and staff-level interviews.",
    features: [
      "60 Full-Length Adaptive AI Interviews per month",
      "Comprehensive multi-round mock simulation loops",
      "Custom company interview rubrics (Google, Meta, Amazon styles)",
      "Unlimited micro-drills & targeted answer repairs",
      "Full exportable candidate diagnostic PDF reports",
      "Dedicated high-speed voice & LLM streaming channels",
    ],
  },
};

export class PaymentRequiredError extends Error {
  public statusCode = 402;
  public code = "PAYMENT_REQUIRED";
  public pricePaise = PRICE_PER_INTERVIEW_PAISE;
  public priceInr = PRICE_PER_INTERVIEW_INR;
  public currency = PAYMENT_CURRENCY;

  constructor(message = "Your 1 free interview is complete. Please choose a subscription plan to continue practicing.") {
    super(message);
    this.name = "PaymentRequiredError";
  }
}

export class DeviceTrialLimitError extends Error {
  public statusCode = 403;
  public code = "DEVICE_TRIAL_ALREADY_USED";
  public deviceTrialAlreadyUsed = true;
  public requiresPayment = true;

  constructor(
    message = "You've reached the free-trial limit on this device. A free trial has already been used on this device. Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial. Choose a plan to continue using Veyrai."
  ) {
    super(message);
    this.name = "DeviceTrialLimitError";
  }
}

export interface UserEntitlementsSummary {
  freeRemaining: number;
  paidRemaining: number;
  subscriptionRemaining: number;
  totalRemaining: number;
  freeConsumed: number;
  paidConsumed: number;
  subscriptionConsumed: number;
  requiresPayment: boolean;
  deviceTrialAlreadyUsed?: boolean;
  deviceTrialMessage?: string;
  activeSubscription?: {
    plan: string;
    interval: string;
    status: string;
    interviewsIncluded: number;
    interviewsUsed: number;
    interviewsRemaining: number;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  } | null;
  pricePaise: number;
  priceInr: number;
  currency: string;
}

export class EntitlementService {
  /**
   * Idempotently ensure that a user has their initial 1 free lifetime interview credit.
   * If the user already has any entitlement rows, do nothing.
   */
  public static async ensureInitialEntitlements(userId: string, tx?: any, installationId?: string | null): Promise<void> {
    const client = tx || db;
    const existingCount = await client.interviewEntitlement.count({
      where: { userId },
    });

    if (existingCount === 0) {
      // Check device trial status if installationId provided
      if (installationId) {
        try {
          const { DeviceService } = await import("./deviceService.ts");
          const isConsumed = await DeviceService.isDeviceTrialConsumed(installationId);
          if (isConsumed) {
            console.warn(`[EntitlementService] Device ${installationId} already consumed free trial. Free entitlement withheld for user ${userId}.`);
            return;
          }
        } catch {}
      }

      const user = await client.user.findUnique({
        where: { id: userId },
        select: { id: true, phone: true, phoneVerified: true, trustState: true },
      });

      if (!user) return;

      // If user account is explicitly restricted or suspended, do not grant free credits
      if (user.trustState === "RESTRICTED" || user.trustState === "SUSPENDED") {
        return;
      }

      // Check phone deduplication: If a verified phone record exists for this number and belongs to another primary user
      if (user.phone) {
        const existingVerifiedPhone = await client.verifiedPhone.findUnique({
          where: { phoneNumber: user.phone },
        });

        if (existingVerifiedPhone && existingVerifiedPhone.primaryUserId !== userId && existingVerifiedPhone.hasClaimedFreeEntitlement) {
          console.warn(`[EntitlementService] Duplicate phone ${user.phone} for user ${userId}. Free entitlement denied.`);
          return;
        }
      }

      // Check if user is part of an actively restricted identity cluster (e.g. flagged bot farming ring)
      try {
        const { IdentityClusterService } = await import("./identityClusterService.ts");
        const clusterEval = await IdentityClusterService.evaluateClusterEntitlement(userId);
        if (clusterEval && clusterEval.isRestricted) {
          console.warn(`[EntitlementService] Restricted cluster for user ${userId}. Free entitlement held.`);
          return;
        }
      } catch {}

      // Grant exactly 1 free lifetime interview credit to every eligible candidate
      const freeCredits = [{
        userId,
        source: "FREE",
        status: "AVAILABLE",
        phoneIdentity: user.phone || null,
      }];

      await client.interviewEntitlement.createMany({
        data: freeCredits,
      });

      try {
        const { IdentityClusterService } = await import("./identityClusterService.ts");
        await IdentityClusterService.recordClusterFreeClaim(userId);
      } catch {}

      await db.interviewEntitlementEvent.create({
        data: {
          userId,
          eventType: "GRANTED",
          source: "FREE",
          quantity: INITIAL_FREE_CREDITS,
          idempotencyKey: `init_free_${userId}`,
          details: JSON.stringify({ initial: true, phone: user.phone }),
        },
      }).catch(() => {});
    }
  }

  /**
   * Get the entitlement balance summary for a user, including active subscription allowances.
   */
  public static async getEntitlements(userId: string, installationId?: string | null): Promise<UserEntitlementsSummary> {
    await ensureDatabaseSchema().catch(() => {});
    await this.ensureInitialEntitlements(userId, null, installationId);

    const entitlements = await db.interviewEntitlement.findMany({
      where: { userId },
      select: {
        source: true,
        status: true,
      },
    });

    // Check active subscription (safe fallback if table is newly migrating)
    const activeSub = await db.subscription.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        currentPeriodEnd: { gt: new Date() },
      },
    }).catch(() => null);

    let subscriptionRemaining = 0;
    let subscriptionConsumed = 0;
    let activeSubscriptionData = null;

    if (activeSub) {
      subscriptionRemaining = Math.max(0, activeSub.interviewsIncluded - activeSub.interviewsUsed);
      subscriptionConsumed = activeSub.interviewsUsed;
      activeSubscriptionData = {
        plan: activeSub.plan,
        interval: activeSub.interval,
        status: activeSub.status,
        interviewsIncluded: activeSub.interviewsIncluded,
        interviewsUsed: activeSub.interviewsUsed,
        interviewsRemaining: subscriptionRemaining,
        currentPeriodEnd: activeSub.currentPeriodEnd.toISOString(),
        cancelAtPeriodEnd: activeSub.cancelAtPeriodEnd,
      };
    }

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

    // Device-level check if installationId is provided
    let deviceTrialAlreadyUsed = false;
    let deviceTrialMessage: string | undefined = undefined;

    if (installationId) {
      try {
        const { TrialEligibilityService } = await import("./trialEligibilityService.ts");
        const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
          userId,
          installationId,
        });

        if (eligibility.reason === "DEVICE_TRIAL_ALREADY_USED" || eligibility.deviceTrialAlreadyUsed) {
          deviceTrialAlreadyUsed = true;
          deviceTrialMessage = eligibility.message;
          freeRemaining = 0;
        }
      } catch {}
    }

    const totalRemaining = freeRemaining + paidRemaining + subscriptionRemaining;
    const requiresPayment = totalRemaining === 0;

    return {
      freeRemaining,
      paidRemaining,
      subscriptionRemaining,
      totalRemaining,
      freeConsumed,
      paidConsumed,
      subscriptionConsumed,
      requiresPayment,
      deviceTrialAlreadyUsed,
      deviceTrialMessage,
      activeSubscription: activeSubscriptionData,
      pricePaise: PRICE_PER_INTERVIEW_PAISE,
      priceInr: PRICE_PER_INTERVIEW_INR,
      currency: PAYMENT_CURRENCY,
    };
  }

  /**
   * Atomically reserve one available interview credit for a user.
   * Priority: Active Subscription Allowance first, then FREE / PROMO / REFERRAL credit, then PURCHASE credit.
   * Throws PaymentRequiredError if no credits are available.
   */
  public static async reserveCredit(userId: string, installationId?: string | null) {
    await ensureDatabaseSchema().catch(() => {});

    // Check if user has an active subscription with remaining allowance BEFORE starting the atomic transaction
    let activeSubId: string | null = null;
    try {
      const activeSub = await db.subscription.findFirst({
        where: {
          userId,
          status: "ACTIVE",
          currentPeriodEnd: { gt: new Date() },
        },
      });
      if (activeSub && activeSub.interviewsUsed < activeSub.interviewsIncluded) {
        activeSubId = activeSub.id;
      }
    } catch {
      // Table may not exist yet or query failed; safe fallback to FREE credits
    }

    return await db.$transaction(async (tx) => {
      await this.ensureInitialEntitlements(userId, tx, installationId);

      // Check if user is restricted
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { trustState: true },
      });

      const isRestricted = user?.trustState === "RESTRICTED" || user?.trustState === "SUSPENDED";

      // 1. Prioritize active SUBSCRIPTION allowance if found outside transaction
      if (!isRestricted && activeSubId) {
        try {
          const updatedSub = await tx.subscription.updateMany({
            where: {
              id: activeSubId,
              status: "ACTIVE",
              currentPeriodEnd: { gt: new Date() },
            },
            data: {
              interviewsUsed: { increment: 1 },
            },
          });

          if (updatedSub.count > 0) {
            // Create an explicit SUBSCRIPTION entitlement marked as RESERVED
            const subEntitlement = await tx.interviewEntitlement.create({
              data: {
                userId,
                source: "SUBSCRIPTION",
                status: "RESERVED",
                reservedAt: new Date(),
              },
            });

            return subEntitlement;
          }
        } catch (subErr: any) {
          console.warn("[EntitlementService] Active subscription deduction warning:", subErr?.message);
        }
      }

      // 2. Prioritize FREE / PROMO credits (if not restricted and device trial is clean)
      let candidate = null;
      if (!isRestricted) {
        if (installationId) {
          const { TrialEligibilityService } = await import("./trialEligibilityService.ts");
          const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
            userId,
            installationId,
          });
          if (eligibility.reason === "DEVICE_TRIAL_ALREADY_USED" || eligibility.deviceTrialAlreadyUsed) {
            throw new DeviceTrialLimitError(eligibility.message);
          }
        }

        candidate = await tx.interviewEntitlement.findFirst({
          where: {
            userId,
            status: "AVAILABLE",
            source: { in: ["FREE", "PROMO", "REFERRAL"] },
          },
          orderBy: { createdAt: "asc" },
        });
      }

      // 3. Fall back to legacy PURCHASE credits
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

      // 4. Mark as RESERVED atomically with conditional WHERE check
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
    const current = await client.interviewEntitlement.findUnique({
      where: { id: entitlementId },
      select: { id: true, userId: true, source: true },
    });

    if (current && current.source === "SUBSCRIPTION") {
      // Revert the incremented interviewsUsed on the active subscription using db (outside tx)
      try {
        const activeSub = await db.subscription.findFirst({
          where: { userId: current.userId, status: "ACTIVE" },
        });
        if (activeSub && activeSub.interviewsUsed > 0) {
          await db.subscription.update({
            where: { id: activeSub.id },
            data: { interviewsUsed: { decrement: 1 } },
          });
        }
      } catch (err: any) {
        console.warn("[EntitlementService] Revert subscription allowance warning:", err?.message);
      }
    }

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

    // Handle Razorpay subscription webhook events
    if (eventType === "subscription.activated" || eventType === "subscription.charged") {
      const subEntity = payload.payload?.subscription?.entity;
      const paymentEntity = payload.payload?.payment?.entity;
      const notes = subEntity?.notes || paymentEntity?.notes || {};
      const userId = notes.userId;
      const planId = notes.planId || "starter";
      const interval = (notes.interval === "yearly" ? "yearly" : "monthly") as "monthly" | "yearly";

      if (userId) {
        const plan = SUBSCRIPTION_PLANS[planId.toLowerCase()] || SUBSCRIPTION_PLANS.starter;
        const interviewsIncluded = interval === "yearly" ? plan.annualInterviews : plan.monthlyInterviews;
        const now = new Date();
        const durationDays = interval === "yearly" ? 365 : 30;
        const currentPeriodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

        await db.$transaction(async (tx) => {
          let existingSub = await tx.subscription.findFirst({
            where: { userId },
            orderBy: { createdAt: "desc" },
          });

          if (existingSub) {
            await tx.subscription.update({
              where: { id: existingSub.id },
              data: {
                plan: plan.name.toUpperCase(),
                interval,
                status: "ACTIVE",
                interviewsIncluded,
                interviewsUsed: 0,
                currentPeriodStart: now,
                currentPeriodEnd,
                cancelAtPeriodEnd: false,
                razorpaySubscriptionId: subEntity?.id || null,
                razorpayPaymentId: paymentEntity?.id || null,
              },
            });
          } else {
            await tx.subscription.create({
              data: {
                userId,
                plan: plan.name.toUpperCase(),
                interval,
                status: "ACTIVE",
                interviewsIncluded,
                interviewsUsed: 0,
                currentPeriodStart: now,
                currentPeriodEnd,
                cancelAtPeriodEnd: false,
                razorpaySubscriptionId: subEntity?.id || null,
                razorpayPaymentId: paymentEntity?.id || null,
              },
            });
          }

          await tx.interviewEntitlementEvent.create({
            data: {
              userId,
              eventType: "GRANTED",
              source: "SUBSCRIPTION",
              quantity: interviewsIncluded,
              idempotencyKey: `webhook_sub_${eventId}`,
              details: JSON.stringify({ eventType, planId: plan.id, interval }),
            },
          }).catch(() => {});
        });
      }
    } else if (eventType === "subscription.cancelled" || eventType === "subscription.halted") {
      const subEntity = payload.payload?.subscription?.entity;
      if (subEntity?.id) {
        await db.subscription.updateMany({
          where: { razorpaySubscriptionId: subEntity.id },
          data: { status: "CANCELLED", cancelAtPeriodEnd: true },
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

  /**
   * Create Razorpay Order for starting or renewing a recurring subscription plan.
   */
  public static async createSubscriptionOrder(params: {
    userId: string;
    planId: "starter" | "pro" | "premium";
    interval: "monthly" | "yearly";
    notes?: Record<string, string>;
  }) {
    const { userId, planId, interval, notes } = params;
    const plan = SUBSCRIPTION_PLANS[planId.toLowerCase()];
    if (!plan) {
      const err: any = new Error(`Invalid plan identifier: ${planId}`);
      err.status = 400;
      throw err;
    }

    const amountPaise = interval === "yearly" ? plan.annualPaise : plan.monthlyPaise;
    const interviewsIncluded = interval === "yearly" ? plan.annualInterviews : plan.monthlyInterviews;

    const rzpOrder = await RazorpayService.createOrder({
      amount: amountPaise,
      currency: PAYMENT_CURRENCY,
      receipt: `sub_${plan.id}_${interval.slice(0, 1)}_${Date.now()}_${userId.slice(-6)}`,
      notes: {
        userId,
        planId: plan.id,
        planName: plan.name,
        interval,
        interviewsIncluded: String(interviewsIncluded),
        purpose: "SUBSCRIPTION",
        ...notes,
      },
    });

    const paymentOrder = await db.paymentOrder.create({
      data: {
        userId,
        razorpayOrderId: rzpOrder.order_id,
        amount: amountPaise,
        currency: PAYMENT_CURRENCY,
        status: "CREATED",
        purpose: `SUBSCRIPTION_${plan.name.toUpperCase()}_${interval.toUpperCase()}`,
      },
    });

    return {
      orderId: rzpOrder.order_id,
      amount: amountPaise,
      currency: PAYMENT_CURRENCY,
      keyId: rzpOrder.key_id,
      paymentOrderId: paymentOrder.id,
      plan: {
        id: plan.id,
        name: plan.name,
        interval,
        interviewsIncluded,
        amountPaise,
        amountInr: interval === "yearly" ? plan.annualPriceInr : plan.monthlyPriceInr,
      },
    };
  }

  /**
   * Verify signature and activate or extend a user's subscription.
   */
  public static async verifyAndActivateSubscription(params: {
    userId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    planId: "starter" | "pro" | "premium";
    interval: "monthly" | "yearly";
  }) {
    const { userId, razorpayOrderId, razorpayPaymentId, razorpaySignature, planId, interval } = params;
    const plan = SUBSCRIPTION_PLANS[planId.toLowerCase()];
    if (!plan) {
      const err: any = new Error(`Invalid plan identifier: ${planId}`);
      err.status = 400;
      throw err;
    }

    // 1. Verify HMAC signature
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

    const interviewsIncluded = interval === "yearly" ? plan.annualInterviews : plan.monthlyInterviews;
    const now = new Date();
    const periodDurationMs = interval === "yearly" ? 365 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    const currentPeriodEnd = new Date(now.getTime() + periodDurationMs);

    return await db.$transaction(async (tx) => {
      // Mark payment order as PAID
      await tx.paymentOrder.updateMany({
        where: { razorpayOrderId },
        data: {
          status: "PAID",
          razorpayPaymentId,
          paidAt: now,
        },
      });

      // Find or create Subscription record
      let subscription = await tx.subscription.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
      });

      if (subscription) {
        subscription = await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            plan: plan.name.toUpperCase(),
            interval,
            status: "ACTIVE",
            interviewsIncluded,
            interviewsUsed: 0, // Reset usage counter on new paid period
            currentPeriodStart: now,
            currentPeriodEnd,
            cancelAtPeriodEnd: false,
            razorpayPaymentId,
            razorpayOrderId,
          },
        });
      } else {
        subscription = await tx.subscription.create({
          data: {
            userId,
            plan: plan.name.toUpperCase(),
            interval,
            status: "ACTIVE",
            interviewsIncluded,
            interviewsUsed: 0,
            currentPeriodStart: now,
            currentPeriodEnd,
            cancelAtPeriodEnd: false,
            razorpayPaymentId,
            razorpayOrderId,
          },
        });
      }

      // Record entitlement event in ledger
      await tx.interviewEntitlementEvent.create({
        data: {
          userId,
          eventType: "GRANTED",
          source: "SUBSCRIPTION",
          quantity: interviewsIncluded,
          idempotencyKey: `sub_activate_${subscription.id}_${razorpayPaymentId}`,
          details: JSON.stringify({
            plan: plan.id,
            interval,
            razorpayPaymentId,
            razorpayOrderId,
            currentPeriodEnd,
          }),
        },
      }).catch(() => {});

      return subscription;
    });
  }

  /**
   * Cancel subscription at current billing period end
   */
  public static async cancelSubscription(userId: string) {
    const sub = await db.subscription.findFirst({
      where: { userId, status: "ACTIVE" },
    });
    if (!sub) {
      throw new Error("No active subscription found to cancel.");
    }
    return await db.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: true },
    });
  }

  /**
   * Get active subscription for a user
   */
  public static async getSubscription(userId: string) {
    return await db.subscription.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }).catch(() => null);
  }
}

