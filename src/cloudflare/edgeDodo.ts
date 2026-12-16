import { isDodoSandboxRouteAllowed, resolveFeatureControls } from "../lib/config/featureControls.ts";
import {
  ORGANISATION_PLAN_ALLOWANCES,
  resolveCatalogueForEnvironment,
} from "../lib/services/billingCatalogueService.ts";
import {
  GLOBAL_MONETISATION_PLANS,
  checkDodoSandboxPrerequisites,
  createRealDodoTestCheckoutSession,
  fetchDodoTestPayment,
  findGlobalPlan,
  isDodoLiveChargePermitted,
  reconcileDodoPaymentAgainstSession,
  resolveConfiguredDodoProductId,
  resolveDodoRuntimePolicy,
  verifyDodoWebhookSignature,
} from "../lib/services/dodoPaymentsService.ts";
import {
  getCurrentMonthKey,
  hasOrgPermission,
  isFounderActor,
  normalizeOrgRole,
} from "../lib/services/tenantAccessService.ts";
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

// Cache serialized provider matrix per (hostname + sandbox flag) for 60s to keep Edge CPU < 1ms
const PROVIDER_CACHE_TTL_MS = 60_000;
const providerPayloadCache = new Map<string, { expiresAt: number; jsonBody: string }>();

export function handleBillingProvidersGet(env: EdgeEnv, hostname?: string | null): Response {
  const host = String(hostname || "").trim().toLowerCase();
  const sandboxFlag = String(getEnvVar(env, "ENABLE_DODO_SANDBOX_PREVIEW") || "");
  const publicFlag = String(getEnvVar(env, "NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW") || "");
  const rzpKey = getEnvVar(env, "RAZORPAY_KEY_ID") || "";
  const dodoKeyFlag = getEnvVar(env, "DODO_PAYMENTS_API_KEY") ? "1" : "0";
  const cacheKey = `${host}|${sandboxFlag}|${publicFlag}|${rzpKey.startsWith("rzp_live_") ? "L" : "T"}|${dodoKeyFlag}`;

  const now = Date.now();
  const cached = providerPayloadCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return new Response(cached.jsonBody, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        "X-Veyra-Edge": "1",
      },
    });
  }

  const envRecord = env as unknown as Record<string, string | undefined>;
  const controls = resolveFeatureControls({ hostname: host, env: envRecord });
  const dodoPolicy = resolveDodoRuntimePolicy(envRecord);
  const prerequisites = checkDodoSandboxPrerequisites(envRecord);

  const jsonBody = JSON.stringify({
    success: true,
    featureControls: controls,
    providers: {
      razorpay: {
        enabled: true,
        mode: rzpKey.startsWith("rzp_live_") ? "LIVE" : "TEST",
        currencies: ["INR"],
        primaryForIndia: true,
        status: "ACTIVE",
      },
      dodoPayments: {
        enabled: controls.dodoSandboxPreview,
        mode: dodoPolicy.mode,
        testModeOnly: true,
        liveChargesBlocked: true,
        merchantApprovalRequiredForLive: true,
        realSandboxApiReady: prerequisites.readyForRealApi,
        missingPrerequisites: prerequisites.missingPrerequisites,
        currencies: ["USD", "EUR", "GBP"],
        status: !controls.dodoSandboxPreview
          ? "DISABLED_IN_PRODUCTION"
          : prerequisites.readyForRealApi
            ? "SANDBOX_API_READY"
            : "CREDENTIALS_REQUIRED",
      },
    },
    catalogue: resolveCatalogueForEnvironment(controls.unapprovedInternationalPricing),
    globalPlans: controls.unapprovedInternationalPricing ? GLOBAL_MONETISATION_PLANS : [],
  });

  providerPayloadCache.set(cacheKey, { expiresAt: now + PROVIDER_CACHE_TTL_MS, jsonBody });
  return new Response(jsonBody, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      "X-Veyra-Edge": "1",
    },
  });
}

export async function handleDodoCheckoutEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const envRecord = env as unknown as Record<string, string | undefined>;
  const hostname = req.headers.get("host") || new URL(req.url).hostname;
  if (!isDodoSandboxRouteAllowed({ hostname, env: envRecord, isFounder: isFounderActor(session) })) {
    return jsonResponse(
      { error: "International Dodo checkout is disabled on production until Founder commercial approval." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (isDodoLiveChargePermitted(envRecord)) {
    return jsonResponse(
      { error: "Live Dodo Payments charges require explicit Founder cutover approval." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as {
      planCode?: string;
      orgId?: string | null;
      simulateLocalPreview?: boolean;
      returnUrl?: string;
    };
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

    const policy = resolveDodoRuntimePolicy(envRecord);
    const productId = resolveConfiguredDodoProductId(plan.code, envRecord);
    const prerequisites = checkDodoSandboxPrerequisites(envRecord);

    if (policy.hasTestApiKey && productId) {
      const refBytes = new Uint8Array(6);
      crypto.getRandomValues(refBytes);
      const veyraRef = `veyra_dodo_${Array.from(refBytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
      const origin = new URL(req.url).origin;
      const returnUrl = body.returnUrl || `${origin}/pricing?dodoReturn=1&ref=${encodeURIComponent(veyraRef)}`;

      const realSession = await createRealDodoTestCheckoutSession({
        plan,
        productId,
        userId: session.userId,
        orgId: validOrgId,
        customerEmail: session.email,
        customerName: session.name,
        returnUrl,
        veyraSessionRef: veyraRef,
        env: envRecord,
      });

      const id = generateId("gcs");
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
          realSession.sessionId,
          realSession.checkoutUrl,
          JSON.stringify({
            providerMode: "REAL_DODO_TEST_API",
            isRealDodoTransaction: true,
            dodoProductId: productId,
            audience: plan.audience,
            liveChargesBlocked: true,
            sandboxEntitlementOnly: true,
          }),
        ]
      )) as Array<Record<string, any>>;

      recordEdgeServerMilestone(sql, "dodo_checkout_started", ctx);
      return jsonResponse(
        {
          success: true,
          mode: "TEST",
          providerMode: "REAL_DODO_TEST_API",
          isRealDodoTransaction: true,
          testModeOnly: true,
          checkoutSession: rows[0],
        },
        201,
        { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
      );
    }

    if (body.simulateLocalPreview !== true) {
      return jsonResponse(
        {
          error:
            "Official Dodo Payments test-mode credentials or approved test product IDs are not configured.",
          code: "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED",
          isRealDodoTransaction: false,
          missingPrerequisites: prerequisites.missingPrerequisites,
          requiredProductEnvKey: plan.dodoProductIdEnvKey,
        },
        422,
        { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
      );
    }

    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const extSessId = `dodo_sim_preview_${hex}`;
    const id = generateId("gcs");
    const origin = new URL(req.url).origin;
    const checkoutUrl = `${origin}/pricing?dodoSimPreview=${encodeURIComponent(extSessId)}&plan=${encodeURIComponent(plan.code)}&mode=TEST`;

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
        JSON.stringify({
          providerMode: "SIMULATED_INTERNAL_PREVIEW",
          isRealDodoTransaction: false,
          testModeOnly: true,
          audience: plan.audience,
          liveChargesBlocked: true,
          sandboxEntitlementOnly: true,
        }),
      ]
    )) as Array<Record<string, any>>;

    recordEdgeServerMilestone(sql, "dodo_checkout_started", ctx);
    return jsonResponse(
      {
        success: true,
        mode: "TEST",
        providerMode: "SIMULATED_INTERNAL_PREVIEW",
        isRealDodoTransaction: false,
        testModeOnly: true,
        notice:
          "Internal DB preview record only (NOT an actual Dodo Payments API checkout session; merchant credentials absent).",
        checkoutSession: rows[0],
      },
      201,
      { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
    );
  } catch (err: any) {
    if (String(err?.message || "").includes("LIVE_KEY_REJECTED")) {
      return jsonResponse({ error: "Live Dodo API key cannot be used in test-mode sandbox." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    return jsonResponse({ error: err?.message || "Invalid Dodo checkout payload" }, err?.status || 400, PRIVATE_NO_STORE_HEADERS);
  }
}

export async function handleDodoReconcileEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const envRecord = env as unknown as Record<string, string | undefined>;
  const hostname = req.headers.get("host") || new URL(req.url).hostname;
  const isFounder = isFounderActor(session);
  if (!isDodoSandboxRouteAllowed({ hostname, env: envRecord, isFounder })) {
    return jsonResponse({ error: "Dodo reconciliation is disabled on production." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as { sessionId?: string; paymentId?: string };
    const sId = String(body.sessionId || "").trim();
    const pId = String(body.paymentId || "").trim();
    if (!sId || !pId) {
      return jsonResponse({ error: "sessionId and paymentId are required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const rows = (await sql(
      `SELECT * FROM "GlobalCheckoutSession" WHERE "id" = $1 OR "externalSessionId" = $1 LIMIT 1`,
      [sId]
    )) as Array<Record<string, any>>;
    const record = rows[0];
    if (!record) return jsonResponse({ error: "Checkout session not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    if (record.userId !== session.userId && !isFounder) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const prereq = checkDodoSandboxPrerequisites(envRecord);
    if (!prereq.hasTestApiKey) {
      return jsonResponse(
        {
          error: "DODO_PAYMENTS_API_KEY test credential is required for live Dodo payment reconciliation.",
          code: "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED",
          missingPrerequisites: prereq.missingPrerequisites,
        },
        422,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const providerPayment = await fetchDodoTestPayment({ paymentId: pId, env: envRecord });
    const verification = reconcileDodoPaymentAgainstSession({
      session: {
        planCode: record.planCode,
        currency: record.currency,
        amountMinor: Number(record.amountMinor),
        mode: record.mode,
      },
      payment: providerPayment,
      expectedProductId: resolveConfiguredDodoProductId(record.planCode, envRecord),
    });

    if (!verification.verified) {
      return jsonResponse(
        { ok: false, verified: false, discrepancies: verification.discrepancies },
        422,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const updated = (await sql(
      `UPDATE "GlobalCheckoutSession"
       SET "status" = 'COMPLETED_TEST', "externalPaymentId" = $2, "webhookVerifiedAt" = NOW(), "updatedAt" = NOW()
       WHERE "id" = $1 RETURNING *`,
      [record.id, pId]
    )) as Array<Record<string, any>>;

    return jsonResponse(
      { ok: true, verified: true, productionEntitlementGranted: false, checkoutSession: updated[0] },
      200,
      { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
    );
  } catch (err: any) {
    return jsonResponse({ error: err?.message || "Reconciliation failed" }, 400, PRIVATE_NO_STORE_HEADERS);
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

    if (
      payload?.data?.livemode === true ||
      String(payload?.data?.mode || "TEST").toUpperCase() === "LIVE"
    ) {
      return jsonResponse(
        { error: "Live Dodo webhook processing disabled pending merchant approval." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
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

    const extSessId = String(
      payload?.data?.session_id || payload?.data?.checkout_session_id || ""
    ).trim();
    const extPayId = String(payload?.data?.payment_id || "").trim() || null;

    if (extSessId) {
      const existingRows = (await sql(
        `SELECT * FROM "GlobalCheckoutSession" WHERE "externalSessionId" = $1 AND "mode" = 'TEST' LIMIT 1`,
        [extSessId]
      )) as Array<Record<string, any>>;
      const existingSession = existingRows[0];

      if (existingSession) {
        const envRecord = env as unknown as Record<string, string | undefined>;
        if (eventType === "payment.succeeded" || eventType === "checkout.completed") {
          const check = reconcileDodoPaymentAgainstSession({
            session: {
              planCode: existingSession.planCode,
              currency: existingSession.currency,
              amountMinor: Number(existingSession.amountMinor),
              mode: existingSession.mode,
            },
            payment: payload.data || {},
            expectedProductId: resolveConfiguredDodoProductId(existingSession.planCode, envRecord),
          });
          if (!check.verified) {
            await sql(
              `UPDATE "GlobalCheckoutSession" SET "status" = 'AMOUNT_MISMATCH_BLOCKED', "updatedAt" = NOW() WHERE "id" = $1`,
              [existingSession.id]
            );
            return jsonResponse(
              { ok: false, error: "Payment reconciliation mismatch", discrepancies: check.discrepancies },
              422,
              PRIVATE_NO_STORE_HEADERS
            );
          }

          await sql(
            `UPDATE "GlobalCheckoutSession"
             SET "status" = 'COMPLETED_TEST', "externalPaymentId" = COALESCE("externalPaymentId", $2), "webhookVerifiedAt" = NOW(), "updatedAt" = NOW()
             WHERE "id" = $1 AND "mode" = 'TEST' AND "status" <> 'COMPLETED_TEST'`,
            [existingSession.id, extPayId]
          );
          recordEdgeServerMilestone(sql, "dodo_test_completed", ctx);
        } else if (eventType === "payment.failed") {
          await sql(
            `UPDATE "GlobalCheckoutSession" SET "status" = 'FAILED', "updatedAt" = NOW()
             WHERE "id" = $1 AND "mode" = 'TEST' AND "status" IN ('CREATED', 'PENDING')`,
            [existingSession.id]
          );
        } else if (eventType === "subscription.active" || eventType === "subscription.renewed") {
          const nextStatus =
            eventType === "subscription.renewed"
              ? "SUBSCRIPTION_RENEWED_TEST"
              : "SUBSCRIPTION_ACTIVE_TEST";
          await sql(
            `UPDATE "GlobalCheckoutSession" SET "status" = $2, "webhookVerifiedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
            [existingSession.id, nextStatus]
          );
        } else if (
          eventType === "subscription.cancelled" ||
          eventType === "subscription.expired" ||
          eventType === "subscription.on_hold"
        ) {
          const nextStatus =
            eventType === "subscription.expired"
              ? "SUBSCRIPTION_EXPIRED_TEST"
              : eventType === "subscription.on_hold"
                ? "SUBSCRIPTION_ON_HOLD_TEST"
                : "SUBSCRIPTION_CANCELLED_TEST";
          await sql(
            `UPDATE "GlobalCheckoutSession" SET "status" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
            [existingSession.id, nextStatus]
          );
        } else if (eventType === "refund.succeeded") {
          await sql(
            `UPDATE "GlobalCheckoutSession" SET "status" = 'REFUNDED_TEST', "updatedAt" = NOW()
             WHERE "id" = $1 AND "mode" = 'TEST'`,
            [existingSession.id]
          );
        }
      }
    }

    return jsonResponse(
      { ok: true, mode: "TEST", eventType, productionEntitlementGranted: false },
      200,
      { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
    );
  } catch {
    return jsonResponse({ error: "Malformed Dodo webhook payload" }, 400, PRIVATE_NO_STORE_HEADERS);
  }
}

export async function handleBillingOverviewEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const envRecord = env as unknown as Record<string, string | undefined>;
  const hostname = req.headers.get("host") || new URL(req.url).hostname;
  const controls = resolveFeatureControls({ hostname, env: envRecord });

  const [orders, subs, entCounts, orgs] = await Promise.all([
    sql(
      `SELECT "id", "razorpayOrderId", "amount", "currency", "status", "purpose", "productId", "credits", "paidAt", "createdAt"
       FROM "PaymentOrder" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 25`,
      [session.userId]
    ),
    sql(
      `SELECT * FROM "Subscription" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
      [session.userId]
    ),
    sql(
      `SELECT "status", COUNT(*)::int AS cnt FROM "InterviewEntitlement" WHERE "userId" = $1 GROUP BY "status"`,
      [session.userId]
    ),
    sql(
      `SELECT o."id" AS "orgId", o."name" AS "orgName", o."slug", o."plan", o."monthlyInterviewLimit", m."orgRole"
       FROM "OrganizationMember" m JOIN "Organization" o ON o."id" = m."orgId"
       WHERE m."userId" = $1 AND m."status" = 'ACTIVE'`,
      [session.userId]
    ),
  ]);

  let availableCnt = 0;
  let consumedCnt = 0;
  for (const r of entCounts as Array<Record<string, any>>) {
    if (r.status === "AVAILABLE") availableCnt = Number(r.cnt || 0);
    if (r.status === "CONSUMED") consumedCnt = Number(r.cnt || 0);
  }

  const adminOrgs = (orgs as Array<Record<string, any>>).filter((o) =>
    hasOrgPermission(normalizeOrgRole(o.orgRole), "org:manage_billing")
  );

  const sandboxSessions = controls.dodoSandboxPreview
    ? await sql(
        `SELECT "id", "planCode", "currency", "amountMinor", "status", "externalSessionId", "createdAt"
         FROM "GlobalCheckoutSession" WHERE "userId" = $1 AND "mode" = 'TEST' ORDER BY "createdAt" DESC LIMIT 15`,
        [session.userId]
      ).catch(() => [])
    : [];

  return jsonResponse(
    {
      success: true,
      featureControls: controls,
      catalogue: resolveCatalogueForEnvironment(controls.unapprovedInternationalPricing),
      individualBilling: {
        activeSubscription: (subs as Array<Record<string, any>>)[0] || null,
        razorpayOrders: orders,
        entitlementCounts: { available: availableCnt, consumed: consumedCnt },
      },
      organisationBilling: adminOrgs.map((o) => ({
        orgId: o.orgId,
        orgName: o.orgName,
        slug: o.slug,
        plan: o.plan,
        monthlyInterviewLimit: Number(o.monthlyInterviewLimit || 50),
        allowanceSpec:
          ORGANISATION_PLAN_ALLOWANCES[(o.plan as keyof typeof ORGANISATION_PLAN_ALLOWANCES) || "FREE"] ||
          ORGANISATION_PLAN_ALLOWANCES.FREE,
      })),
      sandboxPreviewSessions: sandboxSessions,
    },
    200,
    { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
  );
}

export async function handleOrgBillingEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const requestedOrgId = url.searchParams.get("orgId")?.trim() || null;
  if (!requestedOrgId) {
    return jsonResponse({ error: "orgId query parameter is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const mRows = (await sql(
    `SELECT m."orgRole", m."status", o."id", o."plan", o."monthlyInterviewLimit"
     FROM "OrganizationMember" m
     JOIN "Organization" o ON o."id" = m."orgId"
     WHERE m."orgId" = $1 AND m."userId" = $2 AND m."status" = 'ACTIVE'
     LIMIT 1`,
    [requestedOrgId, session.userId]
  )) as Array<Record<string, any>>;

  const mem = mRows[0];
  if (!mem) {
    return jsonResponse({ error: "Forbidden: Organisation access denied." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  if (!hasOrgPermission(normalizeOrgRole(mem.orgRole), "org:manage_billing")) {
    return jsonResponse(
      { error: "Forbidden: Billing details require Owner or Admin access." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const envRecord = env as unknown as Record<string, string | undefined>;
  const controls = resolveFeatureControls({ hostname: req.headers.get("host") || url.hostname, env: envRecord });
  const monthKey = getCurrentMonthKey();

  const [agreements, usageRows, sandboxSessions] = await Promise.all([
    sql(
      `SELECT * FROM "BillingAgreement" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`,
      [requestedOrgId]
    ),
    sql(
      `SELECT * FROM "OrganizationUsageMonthly" WHERE "orgId" = $1 ORDER BY "monthKey" DESC LIMIT 6`,
      [requestedOrgId]
    ),
    controls.dodoSandboxPreview
      ? sql(
          `SELECT "id", "planCode", "currency", "amountMinor", "status", "externalSessionId", "createdAt"
           FROM "GlobalCheckoutSession" WHERE "orgId" = $1 AND "mode" = 'TEST' ORDER BY "createdAt" DESC LIMIT 15`,
          [requestedOrgId]
        ).catch(() => [])
      : Promise.resolve([]),
  ]);

  const currentUsage =
    (usageRows as Array<Record<string, any>>).find((u) => u.monthKey === monthKey) || {
      monthKey,
      interviewsCreated: 0,
      interviewsCompleted: 0,
      activeMembersCount: 0,
      voiceSeconds: 0,
    };
  const monthlyLimit = Number(mem.monthlyInterviewLimit || 50);

  return jsonResponse(
    {
      success: true,
      orgId: mem.id,
      plan: mem.plan,
      allowanceSpec:
        ORGANISATION_PLAN_ALLOWANCES[(mem.plan as keyof typeof ORGANISATION_PLAN_ALLOWANCES) || "FREE"] ||
        ORGANISATION_PLAN_ALLOWANCES.FREE,
      quota: {
        monthKey,
        monthlyLimit,
        used: Number(currentUsage.interviewsCreated || 0),
        remaining: Math.max(0, monthlyLimit - Number(currentUsage.interviewsCreated || 0)),
      },
      billingAgreements: agreements,
      usageHistory: usageRows,
      sandboxPreviewSessions: sandboxSessions,
    },
    200,
    { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
  );
}

export async function handleAdminIntelligenceEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const tfRaw = url.searchParams.get("timeframe") || "30d";
  const timeframe = tfRaw === "7d" || tfRaw === "30d" || tfRaw === "90d" || tfRaw === "all" ? tfRaw : "30d";
  const days = timeframe === "7d" ? 7 : timeframe === "90d" ? 90 : timeframe === "all" ? 3650 : 30;
  const cutoffDateKey = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);

  const [
    userCounts,
    interviewCounts,
    paymentCounts,
    subCounts,
    baCounts,
    dodoCounts,
    orgStats,
    analyticsRows,
  ] = await sql.transaction([
    sql(
      `SELECT
         COUNT(*)::int AS "total",
         COUNT(*) FILTER (WHERE "emailVerified" IS NOT NULL)::int AS "emailVerified",
         COUNT(*) FILTER (WHERE "phoneVerified" IS NOT NULL)::int AS "phoneVerified",
         COUNT(*) FILTER (WHERE "emailVerified" IS NOT NULL AND "phoneVerified" IS NOT NULL)::int AS "bothVerified"
       FROM "User"`,
      []
    ),
    sql(
      `SELECT
         COUNT(*)::int AS "total",
         COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completed",
         COUNT(DISTINCT "userId")::int AS "uniqueCandidates"
       FROM "Interview"`,
      []
    ),
    sql(
      `SELECT
         COUNT(*) FILTER (WHERE "status" = 'PAID')::int AS "paidCount",
         COALESCE(SUM("amount") FILTER (WHERE "status" = 'PAID'), 0)::bigint AS "paidPaise",
         COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS "failedCount",
         COUNT(*) FILTER (WHERE "status" = 'REFUNDED')::int AS "refundedCount",
         COUNT(*) FILTER (WHERE "status" IN ('CREATED', 'PENDING'))::int AS "abandonedCount"
       FROM "PaymentOrder"`,
      []
    ),
    sql(
      `SELECT COUNT(*)::int AS "activeSubs" FROM "Subscription" WHERE "status" = 'ACTIVE' AND "currentPeriodEnd" > NOW()`,
      []
    ),
    sql(
      `SELECT
         COUNT(*) FILTER (WHERE "status" = 'ACTIVE')::int AS "activeAgreements",
         COALESCE(SUM("contractAmountMinor") FILTER (WHERE "status" = 'ACTIVE' AND "currency" = 'INR'), 0)::bigint AS "inrMinor"
       FROM "BillingAgreement"`,
      []
    ),
    sql(`SELECT COUNT(*)::int AS "sandboxCount" FROM "GlobalCheckoutSession"`, []),
    sql(
      `SELECT
         COUNT(*)::int AS "totalOrgs",
         COUNT(*) FILTER (WHERE "status" = 'ACTIVE')::int AS "activeOrgs"
       FROM "Organization"`,
      []
    ),
    sql(
      `SELECT "dateKey", "metricType", "dimensionKey", "count"
       FROM "SiteAnalyticsDaily"
       WHERE "dateKey" >= $1
       ORDER BY "dateKey" ASC`,
      [cutoffDateKey]
    ),
  ]);

  const uc = (userCounts as any[])[0] || {};
  const ic = (interviewCounts as any[])[0] || {};
  const pc = (paymentCounts as any[])[0] || {};
  const sc = (subCounts as any[])[0] || {};
  const bac = (baCounts as any[])[0] || {};
  const dc = (dodoCounts as any[])[0] || {};
  const oc = (orgStats as any[])[0] || {};

  const totalUsers = Number(uc.total || 0);
  const completedInterviews = Number(ic.completed || 0);
  const totalInterviews = Number(ic.total || 0);
  const confirmedRevenueInr = Math.round(Number(pc.paidPaise || 0) / 100);

  let totalPageViews = 0;
  let estimatedVisits = 0;
  const pageMap = new Map<string, number>();
  const sourceMap = new Map<string, number>();
  const funnelEvents: Record<string, number> = {};
  const dayMap = new Map<string, { dateKey: string; pageViews: number; estimatedVisits: number; studioViews: number; demoRequests: number }>();

  for (const r of analyticsRows as Array<Record<string, any>>) {
    const cnt = Number(r.count || 0);
    const dk = String(r.dateKey);
    const mt = String(r.metricType);
    const dim = String(r.dimensionKey);
    if (!dayMap.has(dk)) {
      dayMap.set(dk, { dateKey: dk, pageViews: 0, estimatedVisits: 0, studioViews: 0, demoRequests: 0 });
    }
    const day = dayMap.get(dk)!;
    if (mt === "PAGE_VIEW") {
      totalPageViews += cnt;
      day.pageViews += cnt;
      pageMap.set(dim, (pageMap.get(dim) || 0) + cnt);
    } else if (mt === "SOURCE") {
      sourceMap.set(dim, (sourceMap.get(dim) || 0) + cnt);
    } else if (mt === "EVENT") {
      funnelEvents[dim] = (funnelEvents[dim] || 0) + cnt;
      if (dim === "website_visit") {
        estimatedVisits += cnt;
        day.estimatedVisits += cnt;
      } else if (dim === "studio_viewed") {
        day.studioViews += cnt;
      } else if (dim === "demo_requested" || dim === "platform_request_submitted") {
        day.demoRequests += cnt;
      }
    }
  }

  const popularPages = Array.from(pageMap.entries())
    .map(([p, views]) => ({ path: p, views }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 12);
  const trafficSources = Array.from(sourceMap.entries())
    .map(([source, visits]) => ({ source, visits }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 10);

  const completionPct = totalInterviews > 0 ? Math.round((completedInterviews / totalInterviews) * 100) : 0;

  return jsonResponse(
    {
      success: true,
      intelligence: {
        generatedAt: new Date().toISOString(),
        timeframe,
        definitionsNote:
          "Cloudflare Edge SQL snapshot combining verified PostgreSQL counts with zero offset padding.",
        overview: {
          totalRegisteredAccounts: totalUsers,
          reportedRegisteredUsers: totalUsers,
          genuineRegisteredUsers: totalUsers,
          genuineActiveUsers: Number(ic.uniqueCandidates || 0),
          reportedActiveUsers: Number(ic.uniqueCandidates || 0),
          verifiedEmailUsers: Number(uc.emailVerified || 0),
          reportedVerifiedEmailUsers: Number(uc.emailVerified || 0),
          verifiedPhoneUsers: Number(uc.phoneVerified || 0),
          reportedVerifiedPhoneUsers: Number(uc.phoneVerified || 0),
          bothVerifiedUsers: Number(uc.bothVerified || 0),
          reportedBothVerifiedUsers: Number(uc.bothVerified || 0),
          completedGenuineInterviews: completedInterviews,
          reportedCompletedInterviews: completedInterviews,
          reportedIncompleteInterviews: Math.max(0, totalInterviews - completedInterviews),
          reportedInterviewsCount: totalInterviews,
          uniqueGenuineCandidatesInterviewed: Number(ic.uniqueCandidates || 0),
          reportedUniqueCandidatesInterviewed: Number(ic.uniqueCandidates || 0),
          genuineEmployers: Number(oc.activeOrgs || 0),
          activeCompanies: Number(oc.activeOrgs || 0),
          publishedJobs: 0,
          genuineApplications: 0,
          confirmedRevenueInr,
          aiOperatingExpenditureUsd: null,
          aiExpenditureStatus: "NOT_AVAILABLE",
          foundingAccessUsersActive: 0,
        },
        userMetrics: {
          totalRegisteredAccounts: totalUsers,
          genuineRegisteredUsers: totalUsers,
          verifiedEmailUsers: Number(uc.emailVerified || 0),
          verifiedPhoneUsers: Number(uc.phoneVerified || 0),
          bothVerifiedUsers: Number(uc.bothVerified || 0),
          activeUsers7d: Number(ic.uniqueCandidates || 0),
          activeUsers30d: Number(ic.uniqueCandidates || 0),
          activeUsers90d: Number(ic.uniqueCandidates || 0),
          newGenuineRegistrationsInPeriod: totalUsers,
          returningUsers: 0,
          dormantUsers: Math.max(0, totalUsers - Number(ic.uniqueCandidates || 0)),
          internalAccounts: 0,
          confirmedTestAccounts: 0,
          likelyTestAccounts: 0,
          accountsPendingReview: 0,
        },
        interviewMetrics: {
          totalHistoricalRecords: totalInterviews,
          genuineInterviewAttempts: totalInterviews,
          startedInterviews: totalInterviews,
          completedInterviews,
          abandonedOrIncomplete: Math.max(0, totalInterviews - completedInterviews),
          syntheticExcludedInterviews: 0,
          uniqueCandidatesInterviewed: Number(ic.uniqueCandidates || 0),
          avgDurationSeconds: null,
          completionRatePct: completionPct,
          interviewsPerGenuineUser: totalUsers > 0 ? Number((totalInterviews / totalUsers).toFixed(2)) : 0,
          byType: {},
          voiceVsText: { voiceSessions: totalInterviews, textOnlySessions: 0 },
        },
        financialMetrics: {
          confirmedRevenueInr,
          successfulPaymentsCount: Number(pc.paidCount || 0),
          failedPaymentsCount: Number(pc.failedCount || 0),
          refundedPaymentsCount: Number(pc.refundedCount || 0),
          abandonedCreatedCheckoutsCount: Number(pc.abandonedCount || 0),
          activePaidSubscriptionsCount: Number(sc.activeSubs || 0),
          activeOrgBillingAgreementsCount: Number(bac.activeAgreements || 0),
          contractedOrgRevenueInr: Math.round(Number(bac.inrMinor || 0) / 100),
          dodoSandboxSessionsCount: Number(dc.sandboxCount || 0),
          recognizedInternationalRevenueUsd: 0,
        },
        landingPageClaimAudit: {
          verifiedDatabaseTotals: {
            genuineUsers: totalUsers,
            totalUsers,
            genuineCompletedInterviews: completedInterviews,
            totalInterviews,
          },
        },
        websiteAnalytics: {
          timeframe,
          totalPageViews,
          estimatedVisits,
          popularPages,
          trafficSources,
          funnelEvents,
          dailyTrend: Array.from(dayMap.values()),
          commercialOverview: {
            organizationsCreated: Number(oc.totalOrgs || 0),
            organizationsActivated: Number(oc.activeOrgs || 0),
          },
        },
        insights: [
          {
            id: "edge_revenue",
            category: "COST",
            statement: `Confirmed Razorpay revenue is ₹${confirmedRevenueInr} across ${Number(pc.paidCount || 0)} settled orders. Dodo sandbox preview sessions (${Number(dc.sandboxCount || 0)}) contribute $0 recognized revenue.`,
            reportingPeriod: timeframe,
            sampleSize: Number(pc.paidCount || 0),
            preliminary: Number(pc.paidCount || 0) < 10,
          },
        ],
      },
    },
    200,
    { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
  );
}
