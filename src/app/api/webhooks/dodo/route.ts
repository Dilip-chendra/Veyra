import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "../../../../lib/db.ts";
import {
  reconcileDodoPaymentAgainstSession,
  resolveConfiguredDodoProductId,
  verifyDodoWebhookSignature,
} from "../../../../lib/services/dodoPaymentsService.ts";
import { recordServerMilestoneSafe } from "../../../../lib/services/siteAnalyticsService.ts";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const webhookId = req.headers.get("webhook-id");
    const webhookTimestamp = req.headers.get("webhook-timestamp");
    const webhookSignature = req.headers.get("webhook-signature");
    const secret = String(process.env.DODO_PAYMENTS_WEBHOOK_SECRET || "").trim();

    if (!secret) {
      return NextResponse.json(
        { error: "DODO_PAYMENTS_WEBHOOK_SECRET is not configured." },
        { status: 503 }
      );
    }

    const sigCheck = await verifyDodoWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      secret,
    });
    if (!sigCheck.valid) {
      return NextResponse.json(
        { error: sigCheck.reason || "Invalid Dodo webhook signature." },
        { status: 400 }
      );
    }

    const payload = JSON.parse(rawBody) as {
      type?: string;
      event_id?: string;
      data?: {
        session_id?: string;
        checkout_session_id?: string;
        payment_id?: string;
        subscription_id?: string;
        product_id?: string;
        product_cart?: Array<{ product_id?: string }>;
        currency?: string;
        total_amount?: number;
        amount?: number;
        livemode?: boolean;
        mode?: string;
      };
    };

    // Never accept live payment webhook mutations on test-only route
    if (
      payload?.data?.livemode === true ||
      String(payload?.data?.mode || "TEST").toUpperCase() === "LIVE"
    ) {
      return NextResponse.json(
        { error: "Live Dodo webhook processing disabled pending merchant approval." },
        { status: 403 }
      );
    }

    const eventId = String(payload.event_id || webhookId || "").trim();
    const eventType = String(payload.type || "").trim();
    const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");

    // DB atomic idempotency across isolates
    const claimed = await db.globalWebhookReceipt
      .create({
        data: {
          provider: "DODO_PAYMENTS",
          externalEventId: eventId,
          eventType,
          payloadHash,
        },
      })
      .catch(() => null);

    if (!claimed) {
      return NextResponse.json({ ok: true, idempotentReplay: true }, { status: 200 });
    }

    const extSessId = String(
      payload?.data?.session_id || payload?.data?.checkout_session_id || ""
    ).trim();
    const extPayId = String(payload?.data?.payment_id || "").trim() || null;

    if (extSessId) {
      const existingSession = await db.globalCheckoutSession.findFirst({
        where: { externalSessionId: extSessId, mode: "TEST" },
      });

      if (existingSession) {
        if (eventType === "payment.succeeded" || eventType === "checkout.completed") {
          const check = reconcileDodoPaymentAgainstSession({
            session: existingSession,
            payment: payload.data || {},
            expectedProductId: resolveConfiguredDodoProductId(existingSession.planCode),
          });
          if (!check.verified) {
            await db.globalCheckoutSession.update({
              where: { id: existingSession.id },
              data: {
                status: "AMOUNT_MISMATCH_BLOCKED",
                metadataJson: JSON.stringify({
                  ...safeJson(existingSession.metadataJson),
                  reconciliationDiscrepancies: check.discrepancies,
                  sandboxEntitlementGranted: false,
                }),
              },
            });
            return NextResponse.json(
              { ok: false, error: "Payment reconciliation mismatch", discrepancies: check.discrepancies },
              { status: 422 }
            );
          }

          await db.globalCheckoutSession.updateMany({
            where: {
              id: existingSession.id,
              mode: "TEST",
              status: { not: "COMPLETED_TEST" },
            },
            data: {
              status: "COMPLETED_TEST",
              externalPaymentId: extPayId || undefined,
              webhookVerifiedAt: new Date(),
              metadataJson: JSON.stringify({
                ...safeJson(existingSession.metadataJson),
                sandboxEntitlementGranted: true,
                productionEntitlementGranted: false,
                subscriptionId: payload.data?.subscription_id || null,
                lastWebhookEventType: eventType,
              }),
            },
          });
          await recordServerMilestoneSafe("dodo_test_completed");
        } else if (eventType === "payment.failed") {
          await db.globalCheckoutSession.updateMany({
            where: { id: existingSession.id, mode: "TEST", status: { in: ["CREATED", "PENDING"] } },
            data: { status: "FAILED" },
          });
        } else if (
          eventType === "subscription.active" ||
          eventType === "subscription.renewed"
        ) {
          await db.globalCheckoutSession.update({
            where: { id: existingSession.id },
            data: {
              status: eventType === "subscription.renewed" ? "SUBSCRIPTION_RENEWED_TEST" : "SUBSCRIPTION_ACTIVE_TEST",
              webhookVerifiedAt: new Date(),
              metadataJson: JSON.stringify({
                ...safeJson(existingSession.metadataJson),
                subscriptionId: payload.data?.subscription_id || null,
                sandboxSubscriptionStatus: "ACTIVE_TEST",
                productionEntitlementGranted: false,
              }),
            },
          });
        } else if (
          eventType === "subscription.cancelled" ||
          eventType === "subscription.expired" ||
          eventType === "subscription.on_hold"
        ) {
          await db.globalCheckoutSession.update({
            where: { id: existingSession.id },
            data: {
              status:
                eventType === "subscription.expired"
                  ? "SUBSCRIPTION_EXPIRED_TEST"
                  : eventType === "subscription.on_hold"
                    ? "SUBSCRIPTION_ON_HOLD_TEST"
                    : "SUBSCRIPTION_CANCELLED_TEST",
              metadataJson: JSON.stringify({
                ...safeJson(existingSession.metadataJson),
                sandboxSubscriptionStatus: eventType.toUpperCase(),
                productionEntitlementGranted: false,
              }),
            },
          });
        } else if (eventType === "refund.succeeded") {
          await db.globalCheckoutSession.update({
            where: { id: existingSession.id },
            data: {
              status: "REFUNDED_TEST",
              metadataJson: JSON.stringify({
                ...safeJson(existingSession.metadataJson),
                sandboxEntitlementGranted: false,
                productionEntitlementGranted: false,
                refundedAt: new Date().toISOString(),
              }),
            },
          });
        }
      }
    }

    // NEVER mutates InterviewEntitlement or Organization.monthlyInterviewLimit from TEST mode webhooks
    return NextResponse.json({
      ok: true,
      mode: "TEST",
      eventType,
      productionEntitlementGranted: false,
    });
  } catch {
    return NextResponse.json({ error: "Malformed Dodo webhook payload" }, { status: 400 });
  }
}

function safeJson(raw: string | null | undefined): Record<string, any> {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}
