/**
 * Global Monetisation Engine — Official Dodo Payments Integration (STRICTLY TEST-MODE ONLY)
 *
 * - Preserves all existing Razorpay INR flows cleanly without modification.
 * - Live Dodo Payments charges are strictly blocked until merchant eligibility
 *   and explicit Founder production approval are confirmed (`ALLOW_LIVE_DODO_PAYMENTS === "true"`
 *   AND `DODO_PAYMENTS_TEST_MODE === "false"`).
 * - Clearly distinguishes REAL Dodo Payments Test-Mode API (`https://test.dodopayments.com`)
 *   sessions from internal DB preview sessions when merchant keys/products are absent.
 * - Uses standard Web Crypto API & Web Fetch so it executes identically on Node.js & Cloudflare Edge.
 */

export interface GlobalPlanSpec {
  code: string;
  name: string;
  audience: "INDIVIDUAL" | "ORGANISATION";
  currency: "USD" | "EUR" | "GBP";
  amountMinor: number;
  displayPrice: string;
  creditsOrSeatsLabel: string;
  dodoProductIdEnvKey: string;
  description: string;
}

export const GLOBAL_MONETISATION_PLANS: readonly GlobalPlanSpec[] = [
  {
    code: "global_single_usd",
    name: "Single Interview Pass",
    audience: "INDIVIDUAL",
    currency: "USD",
    amountMinor: 400,
    displayPrice: "$4 USD",
    creditsOrSeatsLabel: "1 adaptive interview credit",
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_SINGLE_USD",
    description: "Staged international single-session preview (not published on veyrai.world).",
  },
  {
    code: "global_pack_usd",
    name: "Career Prep Pack (4x)",
    audience: "INDIVIDUAL",
    currency: "USD",
    amountMinor: 1200,
    displayPrice: "$12 USD",
    creditsOrSeatsLabel: "4 interview credits ($3/session)",
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_PACK_USD",
    description: "Staged 4-pack preview (not published on veyrai.world).",
  },
  {
    code: "global_starter_eur",
    name: "European Prep Bundle",
    audience: "INDIVIDUAL",
    currency: "EUR",
    amountMinor: 1100,
    displayPrice: "€11 EUR",
    creditsOrSeatsLabel: "4 interview credits",
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_STARTER_EUR",
    description: "Staged EU EUR preview (not published on veyrai.world).",
  },
  {
    code: "global_institute_usd",
    name: "Institution Studio Pilot",
    audience: "ORGANISATION",
    currency: "USD",
    amountMinor: 4900,
    displayPrice: "$49 USD / month",
    creditsOrSeatsLabel: "150 monthly cohort interviews",
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_INSTITUTE_USD",
    description: "Staged organisation pilot preview (not published on veyrai.world).",
  },
];

export function findGlobalPlan(code: string | null | undefined): GlobalPlanSpec | null {
  if (!code) return null;
  const clean = String(code).trim().toLowerCase();
  return GLOBAL_MONETISATION_PLANS.find((p) => p.code === clean) || null;
}

function readEnvVal(key: string, envLike?: Record<string, string | undefined>): string {
  const raw = envLike && Object.prototype.hasOwnProperty.call(envLike, key)
    ? envLike[key]
    : typeof process !== "undefined" && process.env
      ? process.env[key]
      : "";
  return String(raw || "").trim();
}

export interface DodoRuntimePolicy {
  mode: "TEST" | "LIVE_BLOCKED";
  testModeOnly: boolean;
  liveChargesBlocked: boolean;
  hasTestApiKey: boolean;
  hasWebhookSecret: boolean;
  apiBaseUrl: string;
}

export function resolveDodoRuntimePolicy(envLike?: Record<string, string | undefined>): DodoRuntimePolicy {
  const allowLive = readEnvVal("ALLOW_LIVE_DODO_PAYMENTS", envLike).toLowerCase() === "true";
  const forceTest = (readEnvVal("DODO_PAYMENTS_TEST_MODE", envLike) || "true").toLowerCase() !== "false";
  const apiKey = readEnvVal("DODO_PAYMENTS_API_KEY", envLike);
  const webhookSecret = readEnvVal("DODO_PAYMENTS_WEBHOOK_SECRET", envLike);

  const looksLiveKey = /^dodo_live_/i.test(apiKey);
  const isValidTestKey = Boolean(
    apiKey &&
    !/placeholder|example|dummy|unset/i.test(apiKey) &&
    !looksLiveKey
  );

  // Strictly enforce TEST MODE unless BOTH explicit overrides confirm merchant approval
  if (!forceTest && allowLive && looksLiveKey) {
    return {
      mode: "LIVE_BLOCKED", // Still guarded until explicit production checkout rollout
      testModeOnly: true,
      liveChargesBlocked: true,
      hasTestApiKey: false,
      hasWebhookSecret: Boolean(webhookSecret),
      apiBaseUrl: "https://test.dodopayments.com",
    };
  }

  return {
    mode: "TEST",
    testModeOnly: true,
    liveChargesBlocked: true,
    hasTestApiKey: isValidTestKey,
    hasWebhookSecret: Boolean(webhookSecret),
    apiBaseUrl: "https://test.dodopayments.com",
  };
}

export function isDodoLiveChargePermitted(envLike?: Record<string, string | undefined>): boolean {
  return (
    readEnvVal("ALLOW_LIVE_DODO_PAYMENTS", envLike).toLowerCase() === "true" &&
    (readEnvVal("DODO_PAYMENTS_TEST_MODE", envLike) || "true").toLowerCase() === "false"
  );
}

export function resolveConfiguredDodoProductId(
  planCode: string,
  envLike?: Record<string, string | undefined>
): string | null {
  const plan = findGlobalPlan(planCode);
  if (!plan) return null;
  const val = readEnvVal(plan.dodoProductIdEnvKey, envLike);
  if (!val || /placeholder|example|unset/i.test(val)) return null;
  return val;
}

export interface DodoSandboxPrerequisitesStatus {
  readyForRealApi: boolean;
  apiBaseUrl: "https://test.dodopayments.com";
  hasTestApiKey: boolean;
  hasWebhookSecret: boolean;
  configuredProductCodes: string[];
  missingProductEnvKeys: string[];
  missingPrerequisites: string[];
}

export function checkDodoSandboxPrerequisites(
  envLike?: Record<string, string | undefined>
): DodoSandboxPrerequisitesStatus {
  const policy = resolveDodoRuntimePolicy(envLike);
  const configuredProductCodes: string[] = [];
  const missingProductEnvKeys: string[] = [];

  for (const plan of GLOBAL_MONETISATION_PLANS) {
    if (resolveConfiguredDodoProductId(plan.code, envLike)) {
      configuredProductCodes.push(plan.code);
    } else {
      missingProductEnvKeys.push(plan.dodoProductIdEnvKey);
    }
  }

  const missingPrerequisites: string[] = [];
  if (!policy.hasTestApiKey) {
    missingPrerequisites.push("DODO_PAYMENTS_API_KEY (official Dodo test-mode bearer key starting with dodo_test_)");
  }
  if (!policy.hasWebhookSecret) {
    missingPrerequisites.push("DODO_PAYMENTS_WEBHOOK_SECRET (official Dodo test webhook signing secret whsec_...)");
  }
  if (configuredProductCodes.length === 0) {
    missingPrerequisites.push(
      `Configured Dodo test product IDs (${GLOBAL_MONETISATION_PLANS.map((p) => p.dodoProductIdEnvKey).join(", ")})`
    );
  }

  return {
    readyForRealApi: policy.hasTestApiKey && policy.hasWebhookSecret && configuredProductCodes.length > 0,
    apiBaseUrl: "https://test.dodopayments.com",
    hasTestApiKey: policy.hasTestApiKey,
    hasWebhookSecret: policy.hasWebhookSecret,
    configuredProductCodes,
    missingProductEnvKeys,
    missingPrerequisites,
  };
}

export async function createRealDodoTestCheckoutSession(params: {
  plan: GlobalPlanSpec;
  productId: string;
  userId: string;
  orgId?: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
  returnUrl: string;
  veyraSessionRef: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{ sessionId: string; checkoutUrl: string; raw: Record<string, any> }> {
  const policy = resolveDodoRuntimePolicy(params.env);
  if (!policy.hasTestApiKey) {
    throw new Error("DODO_TEST_API_KEY_MISSING");
  }
  const apiKey = readEnvVal("DODO_PAYMENTS_API_KEY", params.env);
  if (/^dodo_live_/i.test(apiKey)) {
    throw new Error("LIVE_KEY_REJECTED_IN_TEST_MODE");
  }

  const doFetch = params.fetchImpl || fetch;
  const endpoint = `${policy.apiBaseUrl}/checkouts`;
  const payload = {
    product_cart: [{ product_id: params.productId, quantity: 1 }],
    customer: params.customerEmail
      ? {
          email: params.customerEmail,
          ...(params.customerName ? { name: params.customerName } : {}),
        }
      : undefined,
    return_url: params.returnUrl,
    metadata: {
      veyraSessionRef: params.veyraSessionRef,
      userId: params.userId,
      ...(params.orgId ? { orgId: params.orgId } : {}),
      planCode: params.plan.code,
      expectedCurrency: params.plan.currency,
      expectedAmountMinor: String(params.plan.amountMinor),
      mode: "TEST",
    },
  };

  const res = await doFetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data?.session_id || !data?.checkout_url) {
    const msg = data?.message || data?.error || `Dodo test checkout API error (HTTP ${res.status})`;
    const err = new Error(String(msg)) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return {
    sessionId: String(data.session_id),
    checkoutUrl: String(data.checkout_url),
    raw: data,
  };
}

export async function fetchDodoTestPayment(params: {
  paymentId: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<Record<string, any>> {
  const policy = resolveDodoRuntimePolicy(params.env);
  if (!policy.hasTestApiKey) throw new Error("DODO_TEST_API_KEY_MISSING");
  const apiKey = readEnvVal("DODO_PAYMENTS_API_KEY", params.env);
  const doFetch = params.fetchImpl || fetch;

  const res = await doFetch(
    `${policy.apiBaseUrl}/payments/${encodeURIComponent(params.paymentId)}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    throw new Error(String(data?.message || data?.error || `Dodo payment lookup failed (${res.status})`));
  }
  return data;
}

export async function cancelDodoTestSubscription(params: {
  subscriptionId: string;
  cancelAtPeriodEnd?: boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<Record<string, any>> {
  const policy = resolveDodoRuntimePolicy(params.env);
  if (!policy.hasTestApiKey) throw new Error("DODO_TEST_API_KEY_MISSING");
  const apiKey = readEnvVal("DODO_PAYMENTS_API_KEY", params.env);
  const doFetch = params.fetchImpl || fetch;

  const body = params.cancelAtPeriodEnd
    ? { cancel_at_next_billing_date: true }
    : { status: "cancelled" };

  const res = await doFetch(
    `${policy.apiBaseUrl}/subscriptions/${encodeURIComponent(params.subscriptionId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    throw new Error(String(data?.message || data?.error || `Dodo subscription cancel failed (${res.status})`));
  }
  return data;
}

export async function createDodoTestRefund(params: {
  paymentId: string;
  amountMinor?: number;
  reason?: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<Record<string, any>> {
  const policy = resolveDodoRuntimePolicy(params.env);
  if (!policy.hasTestApiKey) throw new Error("DODO_TEST_API_KEY_MISSING");
  const apiKey = readEnvVal("DODO_PAYMENTS_API_KEY", params.env);
  const doFetch = params.fetchImpl || fetch;

  const res = await doFetch(`${policy.apiBaseUrl}/refunds`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      payment_id: params.paymentId,
      ...(typeof params.amountMinor === "number" ? { amount: params.amountMinor } : {}),
      ...(params.reason ? { reason: params.reason } : {}),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    throw new Error(String(data?.message || data?.error || `Dodo test refund failed (${res.status})`));
  }
  return data;
}

export function reconcileDodoPaymentAgainstSession(params: {
  session: {
    planCode: string;
    currency: string;
    amountMinor: number;
    mode: string;
  };
  payment: {
    payment_id?: string | null;
    currency?: string | null;
    total_amount?: number | null;
    amount?: number | null;
    status?: string | null;
    livemode?: boolean | null;
    mode?: string | null;
    product_id?: string | null;
    product_cart?: Array<{ product_id?: string }> | null;
  };
  expectedProductId?: string | null;
}): { verified: boolean; discrepancies: string[] } {
  const discrepancies: string[] = [];
  const { session, payment, expectedProductId } = params;

  if (payment.livemode === true || String(payment.mode || "").toUpperCase() === "LIVE") {
    discrepancies.push("Live payment payload rejected in test-mode sandbox");
  }
  if (session.mode !== "TEST") {
    discrepancies.push("Checkout session is not TEST mode");
  }
  if (
    payment.currency &&
    String(payment.currency).toUpperCase() !== String(session.currency).toUpperCase()
  ) {
    discrepancies.push(`Currency mismatch: expected ${session.currency}, got ${payment.currency}`);
  }
  const actualAmount =
    typeof payment.total_amount === "number"
      ? payment.total_amount
      : typeof payment.amount === "number"
        ? payment.amount
        : null;
  if (actualAmount !== null && actualAmount !== session.amountMinor) {
    discrepancies.push(`Amount mismatch: expected ${session.amountMinor}, got ${actualAmount}`);
  }
  if (expectedProductId) {
    const paidProductId =
      payment.product_id || payment.product_cart?.[0]?.product_id || null;
    if (paidProductId && paidProductId !== expectedProductId) {
      discrepancies.push(`Product ID mismatch: expected ${expectedProductId}, got ${paidProductId}`);
    }
  }

  return {
    verified: discrepancies.length === 0,
    discrepancies,
  };
}

/**
 * Standard Webhooks HMAC-SHA256 verification compatible with Dodo Payments (`webhook-id`, `webhook-timestamp`, `webhook-signature`).
 * Enforces timestamp tolerance (default 300s) to block replay attacks.
 */
export async function verifyDodoWebhookSignature(params: {
  rawBody: string;
  webhookId: string | null;
  webhookTimestamp: string | null;
  webhookSignature: string | null;
  secret: string;
  nowEpochSeconds?: number;
  toleranceSeconds?: number;
}): Promise<{ valid: boolean; reason?: string }> {
  const {
    rawBody,
    webhookId,
    webhookTimestamp,
    webhookSignature,
    secret,
    nowEpochSeconds = Math.floor(Date.now() / 1000),
    toleranceSeconds = 300,
  } = params;

  if (!secret || !webhookId || !webhookTimestamp || !webhookSignature) {
    return { valid: false, reason: "Missing required webhook headers or secret" };
  }

  const tsNum = Number(webhookTimestamp);
  if (!Number.isFinite(tsNum) || Math.abs(nowEpochSeconds - tsNum) > toleranceSeconds) {
    return { valid: false, reason: "Webhook timestamp outside replay tolerance window" };
  }

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const cleanSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  let keyBytes: Uint8Array;
  try {
    const bin = atob(cleanSecret);
    keyBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) keyBytes[i] = bin.charCodeAt(i);
  } catch {
    keyBytes = new TextEncoder().encode(cleanSecret);
  }

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(signedContent));
  const sigBytes = new Uint8Array(sigBuf);
  let binSig = "";
  for (let i = 0; i < sigBytes.length; i++) binSig += String.fromCharCode(sigBytes[i]);
  const expectedB64 = btoa(binSig);

  // Signature header format: "v1,<base64>" (space-separated when rotated)
  const candidates = webhookSignature
    .split(/\s+/)
    .map((part) => {
      const idx = part.indexOf(",");
      return idx > 0 ? part.slice(idx + 1).trim() : "";
    })
    .filter(Boolean);

  for (const cand of candidates) {
    if (cand.length !== expectedB64.length) continue;
    let diff = 0;
    for (let i = 0; i < expectedB64.length; i++) {
      diff |= expectedB64.charCodeAt(i) ^ cand.charCodeAt(i);
    }
    if (diff === 0) return { valid: true };
  }

  return { valid: false, reason: "Signature mismatch" };
}

export async function signDodoTestWebhookForVerification(params: {
  rawBody: string;
  webhookId: string;
  webhookTimestamp: string;
  secret: string;
}): Promise<string> {
  const { rawBody, webhookId, webhookTimestamp, secret } = params;
  const cleanSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  let keyBytes: Uint8Array;
  try {
    const bin = atob(cleanSecret);
    keyBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) keyBytes[i] = bin.charCodeAt(i);
  } catch {
    keyBytes = new TextEncoder().encode(cleanSecret);
  }
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    new TextEncoder().encode(`${webhookId}.${webhookTimestamp}.${rawBody}`)
  );
  const sigBytes = new Uint8Array(sigBuf);
  let binSig = "";
  for (let i = 0; i < sigBytes.length; i++) binSig += String.fromCharCode(sigBytes[i]);
  return `v1,${btoa(binSig)}`;
}
