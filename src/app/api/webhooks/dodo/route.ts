import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "../../../../lib/db.ts";
import { verifyDodoWebhookSignature } from "../../../../lib/services/dodoPaymentsService.ts";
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
        payment_id?: string;
        mode?: string;
      };
    };

    // Never accept live payment webhook mutations on test-only route unless explicitly approved
    if (String(payload?.data?.mode || "TEST").toUpperCase() === "LIVE") {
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

    const extSessId = String(payload?.data?.session_id || "").trim();
    const extPayId = String(payload?.data?.payment_id || "").trim() || null;

    if (extSessId) {
      if (eventType === "payment.succeeded" || eventType === "checkout.completed") {
        await db.globalCheckoutSession.updateMany({
          where: { externalSessionId: extSessId, mode: "TEST", status: { not: "COMPLETED_TEST" } },
          data: {
            status: "COMPLETED_TEST",
            externalPaymentId: extPayId,
            webhookVerifiedAt: new Date(),
          },
        });
        recordServerMilestoneSafe("dodo_test_completed").catch(() => null);
      } else if (eventType === "payment.failed") {
        await db.globalCheckoutSession.updateMany({
          where: { externalSessionId: extSessId, mode: "TEST", status: { in: ["CREATED", "PENDING"] } },
          data: { status: "FAILED" },
        });
      } else if (eventType === "refund.succeeded") {
        await db.globalCheckoutSession.updateMany({
          where: { externalSessionId: extSessId, mode: "TEST" },
          data: { status: "REFUNDED_TEST" },
        });
      }
    }

    return NextResponse.json({ ok: true, mode: "TEST", eventType }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Malformed Dodo webhook payload" }, { status: 400 });
  }
}
