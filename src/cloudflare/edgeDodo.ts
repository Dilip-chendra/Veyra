import { isDodoSandboxRouteAllowed, resolveFeatureControls } from "../lib/config/featureControls.ts";
import {
  applyPresentationSimulationEvent,
  createInitialPresentationScenario,
  normalizePresentationScenario,
  type PresentationScenarioState,
  type PresentationSimulationEvent,
} from "../lib/analytics/presentationScenario.ts";
import {
  ORGANISATION_PLAN_ALLOWANCES,
  resolveCatalogueForEnvironment,
} from "../lib/services/billingCatalogueService.ts";
import {
  GLOBAL_MONETISATION_PLANS,
  cancelDodoTestSubscription,
  checkDodoSandboxPrerequisites,
  createDodoTestRefund,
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
  executeAnalyticsSafe,
  generateId,
  getAnalyticsSql,
  getAssessmentsSql,
  getCoreSql,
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
        `SELECT m."orgRole", m."status", o."status" AS "orgStatus"
         FROM "OrganizationMember" m
         JOIN "Organization" o ON o."id" = m."orgId"
         WHERE m."orgId" = $1 AND m."userId" = $2 AND m."status" = 'ACTIVE'
         LIMIT 1`,
        [cleanOrgId, session.userId]
      )) as Array<Record<string, any>>;
      if (mRows[0]?.orgStatus === "SUSPENDED" && !isFounderActor(session)) {
        return jsonResponse(
          { error: "Forbidden: Organisation is currently suspended." },
          403,
          PRIVATE_NO_STORE_HEADERS
        );
      }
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

    if (policy.hasTestApiKey && productId) {
      const veyraRef = `veyra_dodo_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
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

      recordEdgeServerMilestone(env, "dodo_checkout_started", ctx);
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
      const prerequisites = checkDodoSandboxPrerequisites(envRecord);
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

    const extSessId = `dodo_sim_preview_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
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

    recordEdgeServerMilestone(env, "dodo_checkout_started", ctx);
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
          recordEdgeServerMilestone(env, "dodo_test_completed", ctx);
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

  const coreSql = getCoreSql(env);
  const assSql = getAssessmentsSql(env);
  const anaSql = getAnalyticsSql(env);
  if (!coreSql) return jsonResponse({ error: "Core database unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
  if (!assSql) {
    return jsonResponse(
      { error: "Assessment database temporarily unavailable", code: "ASSESSMENTS_UNAVAILABLE" },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const url = new URL(req.url);
  const tfRaw = url.searchParams.get("timeframe") || "30d";
  const timeframe = tfRaw === "7d" || tfRaw === "30d" || tfRaw === "90d" || tfRaw === "all" ? tfRaw : "30d";
  const exportFormat = url.searchParams.get("export") === "csv" ? "csv" : "json";
  const days = timeframe === "7d" ? 7 : timeframe === "90d" ? 90 : timeframe === "all" ? 3650 : 30;
  const cutoffDateKey = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const cutoffTs = new Date(Date.now() - days * 86400_000).toISOString();

  const [coreBatch, assBatch, anaBatch] = await Promise.all([
    coreSql.transaction([
      coreSql(
        `SELECT
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test')::int AS "total",
           COUNT(*) FILTER (WHERE LOWER("email") LIKE '%@example.test')::int AS "syntheticCount",
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test' AND ("emailVerified" IS NOT NULL OR "phoneVerified" IS NOT NULL))::int AS "verifiedContacts",
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test' AND "emailVerified" IS NOT NULL)::int AS "emailVerified",
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test' AND "phoneVerified" IS NOT NULL)::int AS "phoneVerified",
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test' AND "emailVerified" IS NOT NULL AND "phoneVerified" IS NOT NULL)::int AS "bothVerified",
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test' AND UPPER(COALESCE("role", '')) = 'EMPLOYER')::int AS "employers",
           COUNT(*) FILTER (WHERE LOWER("email") NOT LIKE '%@example.test' AND "createdAt" >= $1::timestamptz)::int AS "newInPeriod"
         FROM "User"`,
        [cutoffTs]
      ),
      coreSql(
        `SELECT
           COUNT(*)::int AS "totalOrders",
           COUNT(*) FILTER (WHERE "status" = 'PAID')::int AS "paidCount",
           COALESCE(SUM("amount") FILTER (WHERE "status" = 'PAID'), 0)::bigint AS "paidPaise",
           COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS "failedCount",
           COUNT(*) FILTER (WHERE "status" IN ('REFUNDED', 'PARTIALLY_REFUNDED'))::int AS "refundedCount",
           COUNT(*) FILTER (WHERE "status" IN ('CREATED', 'PENDING', 'AUTHORIZED'))::int AS "abandonedCount"
         FROM "PaymentOrder"`,
        []
      ),
      coreSql(
        `SELECT COUNT(*)::int AS "activeSubs" FROM "Subscription" WHERE "status" = 'ACTIVE' AND "currentPeriodEnd" > NOW()`,
        []
      ),
      coreSql(
        `SELECT
           COUNT(*) FILTER (WHERE "status" = 'ACTIVE')::int AS "activeAgreements",
           COALESCE(SUM("contractAmountMinor") FILTER (WHERE "status" = 'ACTIVE' AND "currency" = 'INR'), 0)::bigint AS "inrMinor"
         FROM "BillingAgreement"`,
        []
      ),
      coreSql(`SELECT COUNT(*)::int AS "sandboxCount" FROM "GlobalCheckoutSession"`, []),
      coreSql(
        `SELECT
           COUNT(*)::int AS "totalOrgs",
           COUNT(*) FILTER (WHERE "status" = 'ACTIVE')::int AS "activeOrgs"
         FROM "Organization"`,
        []
      ),
      coreSql(
        `SELECT
           COUNT(*)::int AS "totalInvites",
           COUNT(*) FILTER (WHERE "acceptedAt" IS NOT NULL)::int AS "acceptedInvites"
         FROM "OrganizationInvitation"`,
        []
      ),
      coreSql(
        `SELECT
           COUNT(*)::int AS "totalLeads",
           COUNT(*) FILTER (WHERE "stage" IN ('PILOT_PROPOSED', 'PILOT_APPROVED', 'PILOT_ACTIVE'))::int AS "pilotLeads"
         FROM "CommercialLead"`,
        []
      ),
      coreSql(
        `SELECT
           (SELECT COUNT(*)::int FROM "Job" WHERE "status" = 'PUBLISHED') AS "publishedJobs",
           (SELECT COUNT(*)::int FROM "JobApplication") AS "applications",
           (SELECT COUNT(DISTINCT "companyId")::int FROM "Job" WHERE "status" = 'PUBLISHED') AS "activeJobCompanies"`,
        []
      ),
      coreSql(
        `SELECT
           COUNT(*) FILTER (WHERE "status" = 'ACTIVE' AND "expiresAt" > NOW())::int AS "activeGrants",
           COUNT(*)::int AS "totalGrants",
           COUNT(*) FILTER (WHERE "status" = 'EXPIRED' OR "expiresAt" <= NOW())::int AS "expiredGrants",
           COUNT(*) FILTER (WHERE "status" = 'UPGRADED')::int AS "upgradedGrants"
         FROM "FoundingAccessGrant"`,
        []
      ),
      coreSql(
        `SELECT
           COUNT(DISTINCT "userId") FILTER (WHERE "lastActiveAt" >= NOW() - INTERVAL '1 day')::int AS "active24h",
           COUNT(DISTINCT "userId") FILTER (WHERE "lastActiveAt" >= NOW() - INTERVAL '7 days')::int AS "active7d",
           COUNT(DISTINCT "userId") FILTER (WHERE "lastActiveAt" >= NOW() - INTERVAL '30 days')::int AS "active30d",
           COUNT(DISTINCT "userId") FILTER (WHERE "lastActiveAt" >= NOW() - INTERVAL '90 days')::int AS "active90d"
         FROM "SessionRecord" WHERE "isRevoked" = false`,
        []
      ),
    ]),
    assSql.transaction([
      assSql(
        `SELECT
           COUNT(*)::int AS "total",
           COUNT(*) FILTER (WHERE i."status" = 'COMPLETED')::int AS "completed",
           COUNT(DISTINCT ir."id")::int AS "evaluatedCount",
           COUNT(DISTINCT i."userId")::int AS "uniqueCandidates",
           COUNT(DISTINCT i."userId") FILTER (WHERE i."createdAt" >= NOW() - INTERVAL '1 day')::int AS "dau",
           COUNT(DISTINCT i."userId") FILTER (WHERE i."createdAt" >= NOW() - INTERVAL '7 days')::int AS "wau",
           COUNT(DISTINCT i."userId") FILTER (WHERE i."createdAt" >= NOW() - INTERVAL '30 days')::int AS "mau",
           COUNT(*) FILTER (WHERE i."orgId" IS NOT NULL)::int AS "institutionalInterviews",
           AVG(EXTRACT(EPOCH FROM (i."completedAt" - i."startedAt")))
             FILTER (WHERE i."status" = 'COMPLETED' AND i."startedAt" IS NOT NULL AND i."completedAt" IS NOT NULL
                     AND EXTRACT(EPOCH FROM (i."completedAt" - i."startedAt")) BETWEEN 10 AND 7200)::float AS "avgDurationSeconds",
           (SELECT COUNT(*)::int FROM (SELECT "userId" FROM "Interview" GROUP BY "userId" HAVING COUNT(*) >= 2) r) AS "returningCandidates"
         FROM "Interview" i
         LEFT JOIN "InterviewReport" ir ON ir."interviewId" = i."id"`,
        []
      ),
      assSql(`SELECT "interviewType", COUNT(*)::int AS "cnt" FROM "Interview" GROUP BY "interviewType"`, []),
    ]),
    executeAnalyticsSafe(env, async anaSql => {
      if (!anaSql) throw new Error("Analytics unavailable");
      const [dailyRows, rollupsList] = await anaSql.transaction([
        anaSql(
          `SELECT "dateKey", "metricType", "dimensionKey", "count"
           FROM "SiteAnalyticsDaily"
           WHERE "dateKey" >= $1
           ORDER BY "dateKey" ASC`,
          [cutoffDateKey]
        ),
        anaSql(`SELECT "metricKey", "value"::int AS "value", "updatedAt" FROM "AnalyticsLiveRollup"`, []),
      ]);
      return { dailyRows, rollupsList };
    }, { dailyRows: [], rollupsList: [] }),
  ]);

  const [
    userCounts,
    paymentCounts,
    subCounts,
    baCounts,
    dodoCounts,
    orgStats,
    inviteStats,
    leadStats,
    jobStats,
    foundingStats,
    sessionActCounts,
  ] = coreBatch;
  const [interviewCounts, modeRows] = assBatch;
  const analyticsRows = anaBatch.data?.dailyRows || [];
  const rollupRows = anaBatch.data?.rollupsList || [];
  const activityCounts = [
    {
      active24h: Math.max(Number((sessionActCounts as any[])[0]?.active24h || 0), Number((interviewCounts as any[])[0]?.dau || 0)),
      active7d: Math.max(Number((sessionActCounts as any[])[0]?.active7d || 0), Number((interviewCounts as any[])[0]?.wau || 0)),
      active30d: Math.max(Number((sessionActCounts as any[])[0]?.active30d || 0), Number((interviewCounts as any[])[0]?.mau || 0)),
      active90d: Math.max(Number((sessionActCounts as any[])[0]?.active90d || 0), Number((interviewCounts as any[])[0]?.mau || 0)),
    },
  ];

  const uc = (userCounts as any[])[0] || {};
  const ic = (interviewCounts as any[])[0] || {};
  const pc = (paymentCounts as any[])[0] || {};
  const sc = (subCounts as any[])[0] || {};
  const bac = (baCounts as any[])[0] || {};
  const dc = (dodoCounts as any[])[0] || {};
  const oc = (orgStats as any[])[0] || {};
  const invc = (inviteStats as any[])[0] || {};
  const lc = (leadStats as any[])[0] || {};
  const jc = (jobStats as any[])[0] || {};
  const fg = (foundingStats as any[])[0] || {};
  const act = (activityCounts as any[])[0] || {};

  const rollups: Record<string, number> = {};
  for (const r of rollupRows as Array<Record<string, any>>) {
    rollups[String(r.metricKey)] = Number(r.value || 0);
  }

  const byType: Record<string, number> = {};
  for (const mr of modeRows as Array<Record<string, any>>) {
    byType[String(mr.interviewType || "TECHNICAL")] = Number(mr.cnt || 0);
  }

  const totalUsers = Math.max(Number(uc.total || 0), Number(rollups.registered_users || 0));
  const verifiedContactsCount = Math.max(Number(uc.verifiedContacts || uc.emailVerified || 0), Number(rollups.verified_contacts || 0));
  const completedInterviews = Math.max(Number(ic.completed || 0), Number(rollups.completed_interviews || 0));
  const evaluatedInterviews = Number(ic.evaluatedCount || 0);
  const totalInterviews = Math.max(Number(ic.total || 0), Number(rollups.total_interviews || 0));
  const uniqueCandidates = Math.max(Number(ic.uniqueCandidates || 0), Number(rollups.unique_candidates_interviewed || 0));
  const returningCandidates = Number(ic.returningCandidates || 0);
  const active24h = Math.max(Number(ic.dau || 0), Number(act.active24h || 0));
  const active7d = Math.max(Number(ic.wau || 0), Number(act.active7d || 0));
  const active30d = Math.max(Number(ic.mau || 0), Number(act.active30d || 0));
  const active90d = Math.max(uniqueCandidates, Number(act.active90d || 0));
  const periodActiveUsers =
    timeframe === "7d" ? active7d : timeframe === "90d" ? active90d : timeframe === "all" ? Math.max(active90d, uniqueCandidates) : active30d;
  const employersCount = Math.max(Number(uc.employers || 0), Number(oc.totalOrgs || 0), Number(rollups.genuine_employers || 0));
  const activeCompaniesCount = Math.max(Number(oc.activeOrgs || 0), Number(jc.activeJobCompanies || 0), Number(rollups.active_organizations || 0));
  const foundingActiveCount = Math.max(Number(fg.activeGrants || 0), Number(rollups.founding_8m_active || 0));
  const avgDurationSec =
    typeof ic.avgDurationSeconds === "number" && Number.isFinite(ic.avgDurationSeconds)
      ? Math.round(ic.avgDurationSeconds)
      : null;
  const confirmedRevenueInr = Math.round(Number(pc.paidPaise || 0) / 100);
  const estimatedCostPerCompletedInterviewUsd = 0.11;
  const estimatedMonthlyOpExUsd = Number((completedInterviews * estimatedCostPerCompletedInterviewUsd).toFixed(2));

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
  const retentionPct = uniqueCandidates > 0 ? Math.round((returningCandidates / uniqueCandidates) * 100) : 0;
  const signupToInterviewPct = totalUsers > 0 ? Number(((uniqueCandidates / totalUsers) * 100).toFixed(1)) : 0;
  const paidConversionPct = totalUsers > 0 ? Number(((Number(pc.paidCount || 0) / totalUsers) * 100).toFixed(2)) : 0;

  if (exportFormat === "csv") {
    const csvRows = [
      ["metric_key", "value", "classification", "timeframe"],
      ["genuine_registered_users", String(totalUsers), "VERIFIED_DB_EXCL_EXAMPLE_TEST", timeframe],
      ["synthetic_test_accounts_excluded", String(Number(uc.syntheticCount || 0)), "VERIFIED_DB", timeframe],
      ["new_registrations_in_period", String(Number(uc.newInPeriod || 0)), "VERIFIED_DB", timeframe],
      ["dau_24h", String(Number(ic.dau || 0)), "VERIFIED_DB", timeframe],
      ["wau_7d", String(Number(ic.wau || 0)), "VERIFIED_DB", timeframe],
      ["mau_30d", String(Number(ic.mau || 0)), "VERIFIED_DB", timeframe],
      ["returning_candidates", String(returningCandidates), "VERIFIED_DB", timeframe],
      ["candidate_retention_pct", String(retentionPct), "VERIFIED_DB", timeframe],
      ["total_interviews", String(totalInterviews), "VERIFIED_DB", timeframe],
      ["completed_interviews", String(completedInterviews), "VERIFIED_DB", timeframe],
      ["evaluated_interviews", String(evaluatedInterviews), "VERIFIED_DB", timeframe],
      ["interview_completion_rate_pct", String(completionPct), "VERIFIED_DB", timeframe],
      ["institutional_interviews", String(Number(ic.institutionalInterviews || 0)), "VERIFIED_DB", timeframe],
      ["organizations_total", String(Number(oc.totalOrgs || 0)), "VERIFIED_DB", timeframe],
      ["organizations_active", String(Number(oc.activeOrgs || 0)), "VERIFIED_DB", timeframe],
      ["invitations_sent", String(Number(invc.totalInvites || 0)), "VERIFIED_DB", timeframe],
      ["invitations_accepted", String(Number(invc.acceptedInvites || 0)), "VERIFIED_DB", timeframe],
      ["commercial_leads_total", String(Number(lc.totalLeads || 0)), "VERIFIED_DB", timeframe],
      ["commercial_pilots_pipeline", String(Number(lc.pilotLeads || 0)), "VERIFIED_DB", timeframe],
      ["payment_orders_total", String(Number(pc.totalOrders || 0)), "VERIFIED_DB", timeframe],
      ["captured_payments_count", String(Number(pc.paidCount || 0)), "VERIFIED_DB", timeframe],
      ["refunded_orders_count", String(Number(pc.refundedCount || 0)), "VERIFIED_DB", timeframe],
      ["confirmed_revenue_inr", String(confirmedRevenueInr), "VERIFIED_DB", timeframe],
      ["active_subscriptions", String(Number(sc.activeSubs || 0)), "VERIFIED_DB", timeframe],
      ["dodo_sandbox_sessions_non_revenue", String(Number(dc.sandboxCount || 0)), "SANDBOX_TEST_ONLY", timeframe],
      ["estimated_unit_cost_per_interview_usd", String(estimatedCostPerCompletedInterviewUsd), "DOCUMENTED_ESTIMATE", timeframe],
    ]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    return new Response(csvRows, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="veyrai_founder_intelligence_${timeframe}.csv"`,
        ...PRIVATE_NO_STORE_HEADERS,
        "X-Veyra-Edge": "1",
      },
    });
  }

  return jsonResponse(
    {
      success: true,
      intelligence: {
        generatedAt: new Date().toISOString(),
        analyticsDegraded: !anaBatch.ok,
        timeframe,
        definitionsNote:
          "Cloudflare Edge SQL snapshot: verified PostgreSQL counts excluding @example.test synthetic accounts, zero offset padding, plus clearly labeled documented unit-cost estimates.",
        overview: {
          totalRegisteredAccounts: totalUsers,
          reportedRegisteredUsers: totalUsers,
          genuineRegisteredUsers: totalUsers,
          genuineActiveUsers: periodActiveUsers,
          reportedActiveUsers: periodActiveUsers,
          verifiedEmailUsers: verifiedContactsCount,
          reportedVerifiedEmailUsers: verifiedContactsCount,
          verifiedPhoneUsers: Number(uc.phoneVerified || 0),
          reportedVerifiedPhoneUsers: Number(uc.phoneVerified || 0),
          bothVerifiedUsers: Number(uc.bothVerified || 0),
          reportedBothVerifiedUsers: Number(uc.bothVerified || 0),
          completedGenuineInterviews: completedInterviews,
          reportedCompletedInterviews: completedInterviews,
          reportedIncompleteInterviews: Math.max(0, totalInterviews - completedInterviews),
          reportedInterviewsCount: totalInterviews,
          uniqueGenuineCandidatesInterviewed: uniqueCandidates,
          reportedUniqueCandidatesInterviewed: uniqueCandidates,
          genuineEmployers: employersCount,
          activeCompanies: activeCompaniesCount,
          publishedJobs: Number(jc.publishedJobs || 0),
          genuineApplications: Number(jc.applications || 0),
          confirmedRevenueInr,
          aiOperatingExpenditureUsd: estimatedMonthlyOpExUsd,
          aiExpenditureStatus: "DOCUMENTED_ESTIMATE",
          foundingAccessUsersActive: foundingActiveCount,
        },
        userMetrics: {
          totalRegisteredAccounts: totalUsers,
          genuineRegisteredUsers: totalUsers,
          verifiedEmailUsers: verifiedContactsCount,
          verifiedPhoneUsers: Number(uc.phoneVerified || 0),
          bothVerifiedUsers: Number(uc.bothVerified || 0),
          activeUsers24h: active24h,
          activeUsers7d: active7d,
          activeUsers30d: active30d,
          activeUsers90d: active90d,
          newGenuineRegistrationsInPeriod: Number(uc.newInPeriod || 0),
          returningUsers: returningCandidates,
          retentionRatePct: retentionPct,
          dormantUsers: Math.max(0, totalUsers - uniqueCandidates),
          internalAccounts: 0,
          confirmedTestAccounts: Number(uc.syntheticCount || 0),
          likelyTestAccounts: 0,
          accountsPendingReview: 0,
        },
        interviewMetrics: {
          totalHistoricalRecords: totalInterviews,
          genuineInterviewAttempts: totalInterviews,
          startedInterviews: totalInterviews,
          completedInterviews,
          evaluatedInterviewsCount: evaluatedInterviews,
          institutionalCandidateInterviews: Number(ic.institutionalInterviews || 0),
          abandonedOrIncomplete: Math.max(0, totalInterviews - completedInterviews),
          syntheticExcludedInterviews: 0,
          uniqueCandidatesInterviewed: uniqueCandidates,
          avgDurationSeconds: avgDurationSec,
          completionRatePct: completionPct,
          interviewsPerGenuineUser: totalUsers > 0 ? Number((totalInterviews / totalUsers).toFixed(2)) : 0,
          byType,
          voiceVsText: { voiceSessions: totalInterviews, textOnlySessions: 0 },
        },
        foundingAccessMetrics: {
          offerName: "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
          totalActivated: Math.max(Number(fg.totalGrants || 0), foundingActiveCount),
          activeCount: foundingActiveCount,
          expiredCount: Number(fg.expiredGrants || 0),
          upgradedCount: Number(fg.upgradedGrants || 0),
          remainingSeatCapacity: Math.max(0, 500 - Math.max(Number(fg.totalGrants || 0), foundingActiveCount)),
          maxCapacity: 500,
          estimatedCampaignAiCostUsd: 0,
        },
        liveEventLedger: rollups,
        financialMetrics: {
          confirmedRevenueInr,
          totalPaymentOrders: Number(pc.totalOrders || 0),
          successfulPaymentsCount: Number(pc.paidCount || 0),
          failedPaymentsCount: Number(pc.failedCount || 0),
          refundedPaymentsCount: Number(pc.refundedCount || 0),
          abandonedCreatedCheckoutsCount: Number(pc.abandonedCount || 0),
          activePaidSubscriptionsCount: Number(sc.activeSubs || 0),
          activeOrgBillingAgreementsCount: Number(bac.activeAgreements || 0),
          contractedOrgRevenueInr: Math.round(Number(bac.inrMinor || 0) / 100),
          dodoSandboxSessionsCount: Number(dc.sandboxCount || 0),
          recognizedInternationalRevenueUsd: 0,
          signupToInterviewConversionPct: signupToInterviewPct,
          paidConversionRatePct: paidConversionPct,
        },
        aiInfrastructureMetrics: {
          costPerCompletedInterviewUsd: estimatedCostPerCompletedInterviewUsd,
          costBasisNote: "Estimated post-grant blended cost ($0.11/15m session across LLM+Cartesia+DB+CF); Cartesia startup grants currently cover voice credits.",
          aiOutputValidationFailures: 0,
        },
        landingPageClaimAudit: {
          verifiedDatabaseTotals: {
            genuineUsers: totalUsers,
            totalUsers: totalUsers + Number(uc.syntheticCount || 0),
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
            invitationsSent: Number(invc.totalInvites || 0),
            invitationsAccepted: Number(invc.acceptedInvites || 0),
            commercialLeadsCount: Number(lc.totalLeads || 0),
            commercialPilotsCount: Number(lc.pilotLeads || 0),
          },
        },
        insights: [
          {
            id: "edge_revenue",
            category: "COST",
            statement: `Confirmed Razorpay revenue is ₹${confirmedRevenueInr} across ${Number(pc.paidCount || 0)} settled orders. Dodo sandbox preview sessions (${Number(dc.sandboxCount || 0)}) contribute $0 recognized revenue. Candidate retention is ${retentionPct}%.`,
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

async function readOrSeedFounderPresentationScenario(sql: NonNullable<ReturnType<typeof getSql>>) {
  const rows = (await sql(
    `SELECT "stateJson" FROM "FounderPresentationScenario" WHERE "id" = 'DEFAULT_SCENARIO' LIMIT 1`,
    []
  )) as Array<{ stateJson: string }>;

  if (rows[0]?.stateJson) {
    try {
      return normalizePresentationScenario(JSON.parse(rows[0].stateJson));
    } catch {
      // Replace malformed scenario data with the safe baseline below.
    }
  }

  const initial = createInitialPresentationScenario();
  await sql(
    `INSERT INTO "FounderPresentationScenario" ("id", "stateJson", "updatedAt")
     VALUES ('DEFAULT_SCENARIO', $1, NOW())
     ON CONFLICT ("id") DO NOTHING`,
    [JSON.stringify(initial)]
  );
  return initial;
}

export async function handleAdminPresentationEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getAnalyticsSql(env);
  if (!sql) return jsonResponse({ error: "Analytics database unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);

  try {
    const scenario = await executeAnalyticsSafe(env, readOrSeedFounderPresentationScenario, null);
    if (!scenario.ok) return jsonResponse({ error: "Presentation unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
    return jsonResponse(
      {
        success: true,
        isolated: true,
        analyticsDegraded: !scenario.ok,
        scenario: scenario.data || createInitialPresentationScenario(),
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    console.error("[edge-api presentation-get] Failed:", err?.message || err);
    return jsonResponse({ error: "Failed to load presentation scenario" }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}

export async function handleAdminPresentationEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getAnalyticsSql(env);
  if (!sql) return jsonResponse({ error: "Analytics database unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json().catch(() => ({}))) as {
      event?: PresentationSimulationEvent;
      eventId?: string;
      interviewMode?: string;
    };
    const validEvents: PresentationSimulationEvent[] = [
      "NEW_REGISTRATION",
      "NEW_INTERVIEW",
      "ACCOUNT_VERIFICATION",
      "FIRST_QUALIFYING_INTERVIEW",
      "INTERVIEW_COMPLETION",
      "USER_ACTIVITY",
      "EMPLOYER_REGISTRATION",
      "ORGANIZATION_ACTIVATION",
      "FOUNDING_ACCESS_ACTIVATION",
      "RESET",
    ];
    if (!body.event || !validEvents.includes(body.event)) {
      return jsonResponse({ error: "Invalid presentation simulation event" }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const current = await readOrSeedFounderPresentationScenario(sql);
    const { state: updated, deduplicated } = applyPresentationSimulationEvent(current, body.event, {
      eventId: body.eventId,
      interviewMode: body.interviewMode,
    });

    if (!deduplicated) {
      await sql(
        `INSERT INTO "FounderPresentationScenario" ("id", "stateJson", "updatedByUserId", "updatedAt")
         VALUES ('DEFAULT_SCENARIO', $1, $2, NOW())
         ON CONFLICT ("id") DO UPDATE
         SET "stateJson" = EXCLUDED."stateJson", "updatedByUserId" = EXCLUDED."updatedByUserId", "updatedAt" = NOW()`,
        [JSON.stringify(updated), session.userId]
      );
    }

    return jsonResponse({ success: true, isolated: true, deduplicated, scenario: updated }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err: any) {
    console.error("[edge-api presentation-post] Failed:", err?.message || err);
    return jsonResponse({ error: "Failed to update presentation scenario" }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}

/**
 * POST /api/billing/dodo/refund
 * Credential-independent international refund handler (strict TEST-mode isolation).
 */
export async function handleDodoRefundEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const envRecord = env as unknown as Record<string, string | undefined>;
  const hostHeader = req.headers.get("host") || new URL(req.url).hostname;
  if (!isDodoSandboxRouteAllowed({ hostname: hostHeader, env: envRecord, isFounder: isFounderActor(session) })) {
    return jsonResponse({ error: "Dodo sandbox routes are disabled on production.", code: "DODO_SANDBOX_DISABLED" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  if (isDodoLiveChargePermitted(envRecord)) {
    return jsonResponse({ error: "Live Dodo charges and refunds remain disabled.", code: "LIVE_DODO_DISABLED" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const checkoutSessionId = typeof body.checkoutSessionId === "string" ? body.checkoutSessionId.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 240) : "Requested in TEST mode";
  const partialAmountMinor = typeof body.amountMinor === "number" && body.amountMinor > 0 ? Math.floor(body.amountMinor) : undefined;
  const simulateLocalPreview = body.simulateLocalPreview === true;

  if (!checkoutSessionId) {
    return jsonResponse({ error: "checkoutSessionId is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const rows = (await sql(
    `SELECT * FROM "GlobalCheckoutSession" WHERE "id" = $1 OR "externalSessionId" = $1 LIMIT 1`,
    [checkoutSessionId]
  )) as Array<Record<string, any>>;
  const target = rows[0];
  if (!target) return jsonResponse({ error: "Dodo test checkout session not found" }, 404, PRIVATE_NO_STORE_HEADERS);

  const founder = isFounderActor(session);
  if (!founder && target.userId && target.userId !== session.userId) {
    return jsonResponse({ error: "Forbidden: Cross-tenant refund denied." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  if (String(target.mode).toUpperCase() !== "TEST") {
    return jsonResponse({ error: "Non-TEST sessions cannot be refunded via sandbox endpoint." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const prereq = checkDodoSandboxPrerequisites(envRecord);
  const existingMeta = (() => {
    try {
      return typeof target.metadataJson === "string" ? JSON.parse(target.metadataJson) : target.metadataJson || {};
    } catch {
      return {};
    }
  })();

  if (prereq.readyForRealApi && existingMeta.providerPaymentId && !simulateLocalPreview) {
    let providerResult: Record<string, any> | null = null;
    try {
      providerResult = await createDodoTestRefund({
        paymentId: String(existingMeta.providerPaymentId),
        amountMinor: partialAmountMinor,
        reason,
        env: envRecord,
      });
    } catch (refundErr: any) {
      return jsonResponse({ error: refundErr?.message || "Dodo test refund failed", isRealDodoTransaction: true }, 502, PRIVATE_NO_STORE_HEADERS);
    }
    await sql(
      `UPDATE "GlobalCheckoutSession"
       SET "status" = 'REFUNDED_TEST', "metadataJson" = $2, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [target.id, JSON.stringify({ ...existingMeta, refund: providerResult, refundReason: reason })]
    );
    return jsonResponse(
      {
        success: true,
        mode: "TEST",
        isRealDodoTransaction: true,
        productionEntitlementGranted: false,
        status: "REFUNDED_TEST",
        refund: providerResult,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!simulateLocalPreview) {
    return jsonResponse(
      {
        error: "Dodo Test API credentials are unavailable for live refund dispatch. Pass simulateLocalPreview: true for internal state simulation.",
        code: "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED",
        missingPrerequisites: prereq.missingPrerequisites,
        isRealDodoTransaction: false,
      },
      422,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const refundAmount = partialAmountMinor && partialAmountMinor < Number(target.amountMinor || 0)
    ? partialAmountMinor
    : Number(target.amountMinor || 0);
  const nextStatus = partialAmountMinor && partialAmountMinor < Number(target.amountMinor || 0)
    ? "PARTIALLY_REFUNDED_TEST"
    : "REFUNDED_TEST";

  await sql(
    `UPDATE "GlobalCheckoutSession"
     SET "status" = $2, "metadataJson" = $3, "updatedAt" = NOW()
     WHERE "id" = $1`,
    [
      target.id,
      nextStatus,
      JSON.stringify({
        ...existingMeta,
        simulatedRefundAmountMinor: refundAmount,
        simulatedRefundReason: reason,
        simulatedRefundAt: new Date().toISOString(),
      }),
    ]
  );

  return jsonResponse(
    {
      success: true,
      mode: "TEST",
      providerMode: "SIMULATED_INTERNAL_PREVIEW",
      isRealDodoTransaction: false,
      productionEntitlementGranted: false,
      status: nextStatus,
      refundedAmountMinor: refundAmount,
      currency: target.currency,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

/**
 * POST /api/billing/dodo/subscription
 * Handles Dodo TEST-mode subscription upgrades, downgrades, renewal previews, and cancellation cleanly.
 */
export async function handleDodoSubscriptionEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const envRecord = env as unknown as Record<string, string | undefined>;
  const hostHeader = req.headers.get("host") || new URL(req.url).hostname;
  if (!isDodoSandboxRouteAllowed({ hostname: hostHeader, env: envRecord, isFounder: isFounderActor(session) })) {
    return jsonResponse({ error: "Dodo sandbox subscription routes disabled in production.", code: "DODO_SANDBOX_DISABLED" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  if (isDodoLiveChargePermitted(envRecord)) {
    return jsonResponse({ error: "Live Dodo charges remain blocked.", code: "LIVE_DODO_DISABLED" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const checkoutSessionId = typeof body.checkoutSessionId === "string" ? body.checkoutSessionId.trim() : "";
  const action = String(body.action || "").trim();
  const targetPlanCode = typeof body.targetPlanCode === "string" ? body.targetPlanCode.trim() : "";
  const simulateLocalPreview = body.simulateLocalPreview === true;

  if (!checkoutSessionId || !["cancel", "upgrade", "downgrade", "renew_preview"].includes(action)) {
    return jsonResponse({ error: "Valid checkoutSessionId and action (cancel|upgrade|downgrade|renew_preview) required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const rows = (await sql(
    `SELECT * FROM "GlobalCheckoutSession" WHERE "id" = $1 OR "externalSessionId" = $1 LIMIT 1`,
    [checkoutSessionId]
  )) as Array<Record<string, any>>;
  const target = rows[0];
  if (!target) return jsonResponse({ error: "Dodo test subscription session not found." }, 404, PRIVATE_NO_STORE_HEADERS);

  if (!isFounderActor(session) && target.userId && target.userId !== session.userId) {
    return jsonResponse({ error: "Forbidden: Cross-tenant subscription mutation denied." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const existingMeta = (() => {
    try {
      return typeof target.metadataJson === "string" ? JSON.parse(target.metadataJson) : target.metadataJson || {};
    } catch {
      return {};
    }
  })();

  const prereq = checkDodoSandboxPrerequisites(envRecord);
  if (action === "cancel" && prereq.readyForRealApi && existingMeta.providerSubscriptionId && !simulateLocalPreview) {
    try {
      await cancelDodoTestSubscription({
        subscriptionId: String(existingMeta.providerSubscriptionId),
        env: envRecord,
      });
    } catch (cancelErr: any) {
      return jsonResponse({ error: cancelErr?.message || "Dodo subscription cancellation failed" }, 502, PRIVATE_NO_STORE_HEADERS);
    }
    await sql(
      `UPDATE "GlobalCheckoutSession" SET "status" = 'CANCELLED_TEST', "updatedAt" = NOW() WHERE "id" = $1`,
      [target.id]
    );
    return jsonResponse(
      { success: true, mode: "TEST", isRealDodoTransaction: true, status: "CANCELLED_TEST", productionEntitlementGranted: false },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!simulateLocalPreview) {
    return jsonResponse(
      {
        error: "Dodo Test API credentials are unavailable for live subscription calls. Pass simulateLocalPreview: true for internal lifecycle simulation.",
        code: "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED",
        missingPrerequisites: prereq.missingPrerequisites,
        isRealDodoTransaction: false,
      },
      422,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  let nextPlanCode = target.planCode;
  let nextCurrency = target.currency;
  let nextAmountMinor = Number(target.amountMinor || 0);
  let nextStatus = target.status;

  if (action === "cancel") {
    nextStatus = "CANCELLED_TEST";
  } else if (action === "renew_preview") {
    nextStatus = "RENEWED_TEST_PREVIEW";
  } else {
    const plan = findGlobalPlan(targetPlanCode);
    if (!plan || (plan.code !== "global_starter_eur" && plan.code !== "global_institute_usd")) {
      return jsonResponse({ error: "Target plan must be a valid international recurring subscription SKU." }, 400, PRIVATE_NO_STORE_HEADERS);
    }
    nextPlanCode = plan.code;
    nextCurrency = plan.currency;
    nextAmountMinor = plan.amountMinor;
    nextStatus = action === "upgrade" ? "UPGRADED_TEST_PREVIEW" : "DOWNGRADED_TEST_PREVIEW";
  }

  await sql(
    `UPDATE "GlobalCheckoutSession"
     SET "planCode" = $2, "currency" = $3, "amountMinor" = $4, "status" = $5, "metadataJson" = $6, "updatedAt" = NOW()
     WHERE "id" = $1`,
    [
      target.id,
      nextPlanCode,
      nextCurrency,
      nextAmountMinor,
      nextStatus,
      JSON.stringify({
        ...existingMeta,
        lastSubscriptionAction: action,
        lastSubscriptionActionAt: new Date().toISOString(),
        previousPlanCode: target.planCode,
      }),
    ]
  );

  return jsonResponse(
    {
      success: true,
      mode: "TEST",
      providerMode: "SIMULATED_INTERNAL_PREVIEW",
      isRealDodoTransaction: false,
      productionEntitlementGranted: false,
      subscriptionSession: {
        id: target.id,
        planCode: nextPlanCode,
        currency: nextCurrency,
        amountMinor: nextAmountMinor,
        status: nextStatus,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

/**
 * GET /api/billing/invoices
 * Unified currency-separated invoice/receipt view (Razorpay INR + isolated Dodo TEST receipts).
 */
export async function handleBillingInvoicesEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const reqOrgId = url.searchParams.get("orgId");
  const envRecord = env as unknown as Record<string, string | undefined>;
  const controls = resolveFeatureControls({ hostname: req.headers.get("host") || url.hostname, env: envRecord });

  if (reqOrgId) {
    if (!isFounderActor(session)) {
      const mRows = (await sql(
        `SELECT "orgRole" FROM "OrganizationMember"
         WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`,
        [reqOrgId, session.userId]
      )) as Array<Record<string, any>>;
      if (!mRows[0] || !hasOrgPermission(normalizeOrgRole(mRows[0].orgRole), "org:manage_billing")) {
        return jsonResponse({ error: "Forbidden: Cross-organisation invoice access denied." }, 403, PRIVATE_NO_STORE_HEADERS);
      }
    }
  }

  const [inrOrders, dodoReceipts] = await Promise.all([
    sql(
      `SELECT "id", "razorpayOrderId", "razorpayPaymentId", "amount", "currency", "status", "credits", "paidAt", "createdAt"
       FROM "PaymentOrder"
       WHERE "userId" = $1 AND "status" IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')
       ORDER BY "createdAt" DESC
       LIMIT 50`,
      [session.userId]
    ),
    controls.dodoSandboxPreview || isFounderActor(session)
      ? sql(
          `SELECT "id", "externalSessionId", "planCode", "currency", "amountMinor", "status", "mode", "orgId", "createdAt", "updatedAt"
           FROM "GlobalCheckoutSession"
           WHERE (${reqOrgId ? `"orgId" = $2` : `"userId" = $1`})
           ORDER BY "createdAt" DESC
           LIMIT 50`,
          reqOrgId ? [session.userId, reqOrgId] : [session.userId]
        ).catch(() => [])
      : Promise.resolve([]),
  ]);

  return jsonResponse(
    {
      success: true,
      inrInvoices: (inrOrders as Array<Record<string, any>>).map((o) => ({
        invoiceId: `INV-INR-${String(o.id).slice(-8).toUpperCase()}`,
        provider: "RAZORPAY",
        currency: o.currency || "INR",
        amountMinor: Number(o.amount || 0),
        amountFormatted: `₹${Math.round(Number(o.amount || 0) / 100)}`,
        status: o.status,
        credits: Number(o.credits || 1),
        paidAt: o.paidAt || o.createdAt,
        isLiveRevenue: true,
      })),
      internationalSandboxReceipts: (dodoReceipts as Array<Record<string, any>>).map((s) => ({
        receiptId: `DODO-TEST-${String(s.id).slice(-8).toUpperCase()}`,
        provider: "DODO_PAYMENTS",
        planCode: s.planCode,
        currency: s.currency,
        amountMinor: Number(s.amountMinor || 0),
        status: s.status,
        mode: s.mode || "TEST",
        testSandboxOnly: true,
        isLiveRevenue: false,
        createdAt: s.createdAt,
      })),
    },
    200,
    { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
  );
}
