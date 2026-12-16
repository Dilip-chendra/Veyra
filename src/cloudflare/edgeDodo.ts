import {
  GLOBAL_MONETISATION_PLANS,
  findGlobalPlan,
  isDodoLiveChargePermitted,
  resolveDodoRuntimePolicy,
  verifyDodoWebhookSignature,
} from "../lib/services/dodoPaymentsService.ts";
import { hasOrgPermission, normalizeOrgRole } from "../lib/services/tenantAccessService.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getEnvVar,
  getSql,
  jsonResponse,
  recordEdgeServerMilestone,
  sha256Hex,
} from "./edgeShared.ts";

export function handleBillingProvidersGet(env: EdgeEnv): Response {
  const dodoPolicy = resolveDodoRuntimePolicy(env as unknown as Record<string, string | undefined>);
  const rzpKey = getEnvVar(env, "RAZORPAY_KEY_ID") || "";
  return jsonResponse(
    {
      success: true,
      providers: {
        razorpay: {
          enabled: true,
          mode: rzpKey.startsWith("rzp_live_") ? "LIVE" : "TEST",
          currencies: ["INR"],
          primaryForIndia: true,
          status: "ACTIVE",
        },
        dodoPayments: {
          enabled: true,
          mode: dodoPolicy.mode,
          testModeOnly: true,
          liveChargesBlocked: dodoPolicy.liveChargesBlocked,
          merchantApprovalRequiredForLive: true,
          currencies: ["USD", "EUR", "GBP"],
          status: "SANDBOX_TEST_MODE",
        },
      },
      globalPlans: GLOBAL_MONETISATION_PLANS,
    },
    200,
    { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120", "X-Veyra-Edge": "1" }
  );
}

export async function handleDodoCheckoutEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  if (isDodoLiveChargePermitted(env as unknown as Record<string, string | undefined>)) {
    return jsonResponse(
      { error: "Live Dodo Payments charges require explicit Founder cutover approval." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as { planCode?: string; orgId?: string | null };
    const plan = findGlobalPlan(body.planCode);
    if (!plan) return jsonResponse({ error: "Unknown international plan code." }, 404, PRIVATE_NO_STORE_HEADERS);

    let validOrgId: string | null = null;
    if (body.orgId) {
      const cleanOrgId = String(body.orgId).trim();
      const mRows = (await sql(
        `SELECT m."orgRole", m."status" FROM "OrganizationMember" m
         WHERE m."orgId" = $1 AND m."userId" = $2 AND m."status" = 'ACTIVE' LIMIT 1`,
        [cleanOrgId, session.userId]
      )) as Array<Record<string, any>>;
      const role = mRows[0] ? normalizeOrgRole(mRows[0].orgRole) : null;
      if (!role || !hasOrgPermission(role, "org:manage_billing")) {
        return jsonResponse(
          { error: "Forbidden: Organisation billing requires Owner or Admin access." },
          403,
          PRIVATE_NO_STORE_HEADERS
        );
      }
      validOrgId = cleanOrgId;
    }

    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const extSessId = `dodo_test_sess_${hex}`;
    const id = generateId("gcs");
    const origin = new URL(req.url).origin;
    const checkoutUrl = `${origin}/pricing?dodoTestSession=${encodeURIComponent(extSessId)}&plan=${encodeURIComponent(plan.code)}&mode=TEST`;

    const rows = (await sql(
      `INSERT INTO "GlobalCheckoutSession"
       ("id", "provider", "mode", "userId", "orgId", "planCode", "currency", "amountMinor", "status", "externalSessionId", "checkoutUrl", "metadataJson", "updatedAt")
       VALUES ($1, 'DODO_PAYMENTS', 'TEST', $2, $3, $4, $5, $6, 'CREATED', $7, $8, $9, NOW())
       RETURNING "id", "planCode", "currency", "amountMinor", "status", "externalSessionId", "checkoutUrl"`,
      [
        id,
        session.userId,
        validOrgId,
        plan.code,
        plan.currency,
        plan.amountMinor,
        extSessId,
        checkoutUrl,
        JSON.stringify({ testModeOnly: true, audience: plan.audience, liveChargesBlocked: true }),
      ]
    )) as Array<Record<string, any>>;

    await recordEdgeServerMilestone(sql, "dodo_checkout_started", ctx);
    return jsonResponse(
      {
        success: true,
        mode: "TEST",
        testModeOnly: true,
        notice: "Dodo Payments Test-Mode session created cleanly (no live financial charge).",
        checkoutSession: rows[0],
      },
      201,
      { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
    );
  } catch {
    return jsonResponse({ error: "Invalid Dodo checkout payload" }, 400, PRIVATE_NO_STORE_HEADERS);
  }
}

export async function handleDodoWebhookEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const secret = (getEnvVar(env, "DODO_PAYMENTS_WEBHOOK_SECRET") || "").trim();
  if (!secret) {
    return jsonResponse({ error: "DODO_PAYMENTS_WEBHOOK_SECRET is not configured." }, 503, PRIVATE_NO_STORE_HEADERS);
  }
  const rawBody = await req.text();
  const sigCheck = await verifyDodoWebhookSignature({
    rawBody,
    webhookId: req.headers.get("webhook-id"),
    webhookTimestamp: req.headers.get("webhook-timestamp"),
    webhookSignature: req.headers.get("webhook-signature"),
    secret,
  });
  if (!sigCheck.valid) {
    return jsonResponse({ error: sigCheck.reason || "Invalid Dodo webhook signature." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const payload = JSON.parse(rawBody) as {
      type?: string;
      event_id?: string;
      data?: { session_id?: string; payment_id?: string; mode?: string };
    };
    if (String(payload?.data?.mode || "TEST").toUpperCase() === "LIVE") {
      return jsonResponse({ error: "Live Dodo webhook processing disabled pending merchant approval." }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const eventId = String(payload.event_id || req.headers.get("webhook-id") || "").trim();
    const eventType = String(payload.type || "").trim();
    const payloadHash = await sha256Hex(rawBody);

    const receiptRows = (await sql(
      `INSERT INTO "GlobalWebhookReceipt" ("id", "provider", "externalEventId", "eventType", "payloadHash")
       VALUES ($1, 'DODO_PAYMENTS', $2, $3, $4)
       ON CONFLICT ("externalEventId") DO NOTHING
       RETURNING "id"`,
      [generateId("gwr"), eventId, eventType, payloadHash]
    )) as Array<Record<string, any>>;

    if (receiptRows.length === 0) {
      return jsonResponse({ ok: true, idempotentReplay: true }, 200, { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" });
    }

    const extSessId = String(payload?.data?.session_id || "").trim();
    const extPayId = String(payload?.data?.payment_id || "").trim() || null;

    if (extSessId) {
      if (eventType === "payment.succeeded" || eventType === "checkout.completed") {
        await sql(
          `UPDATE "GlobalCheckoutSession"
           SET "status" = 'COMPLETED_TEST', "externalPaymentId" = COALESCE("externalPaymentId", $2), "webhookVerifiedAt" = NOW(), "updatedAt" = NOW()
           WHERE "externalSessionId" = $1 AND "mode" = 'TEST' AND "status" <> 'COMPLETED_TEST'`,
          [extSessId, extPayId]
        );
        await recordEdgeServerMilestone(sql, "dodo_test_completed", ctx);
      } else if (eventType === "payment.failed") {
        await sql(
          `UPDATE "GlobalCheckoutSession" SET "status" = 'FAILED', "updatedAt" = NOW()
           WHERE "externalSessionId" = $1 AND "mode" = 'TEST' AND "status" IN ('CREATED', 'PENDING')`,
          [extSessId]
        );
      } else if (eventType === "refund.succeeded") {
        await sql(
          `UPDATE "GlobalCheckoutSession" SET "status" = 'REFUNDED_TEST', "updatedAt" = NOW()
           WHERE "externalSessionId" = $1 AND "mode" = 'TEST'`,
          [extSessId]
        );
      }
    }

    return jsonResponse({ ok: true, mode: "TEST", eventType }, 200, { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" });
  } catch {
    return jsonResponse({ error: "Malformed Dodo webhook payload" }, 400, PRIVATE_NO_STORE_HEADERS);
  }
}
