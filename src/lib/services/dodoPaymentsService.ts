/**
 * Global Monetisation Engine — Dodo Payments Integration (STRICTLY TEST-MODE ONLY)
 *
 * - Preserves all existing Razorpay INR flows cleanly without modification.
 * - Live Dodo Payments charges are strictly blocked until merchant eligibility
 *   and explicit Founder production approval are confirmed (`ALLOW_LIVE_DODO_PAYMENTS === "true"`).
 * - Uses standard Web Crypto API so it executes seamlessly on both Node.js and Cloudflare Workers.
 */

export interface GlobalPlanSpec {
  code: string;
  name: string;
  audience: "INDIVIDUAL" | "ORGANISATION";
  currency: "USD" | "EUR" | "GBP";
  amountMinor: number;
  displayPrice: string;
  creditsOrSeatsLabel: string;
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
    description: "One unconstrained technical, live-coding, or system-design session with PDF scorecard.",
  },
  {
    code: "global_pack_usd",
    name: "Career Prep Pack (4x)",
    audience: "INDIVIDUAL",
    currency: "USD",
    amountMinor: 1200,
    displayPrice: "$12 USD",
    creditsOrSeatsLabel: "4 interview credits ($3/session)",
    description: "Multi-round interview preparation bundle with lifetime non-expiring credits.",
  },
  {
    code: "global_starter_eur",
    name: "European Prep Bundle",
    audience: "INDIVIDUAL",
    currency: "EUR",
    amountMinor: 1100,
    displayPrice: "€11 EUR",
    creditsOrSeatsLabel: "4 interview credits",
    description: "GDPR-aligned international preparation pack billed in EUR.",
  },
  {
    code: "global_institute_usd",
    name: "Institution Studio Pilot",
    audience: "ORGANISATION",
    currency: "USD",
    amountMinor: 4900,
    displayPrice: "$49 USD / month",
    creditsOrSeatsLabel: "150 monthly cohort interviews",
    description: "Dedicated branded portal (/p/your-brand), CSV cohort onboarding, and candidate reports.",
  },
];

export function findGlobalPlan(code: string | null | undefined): GlobalPlanSpec | null {
  if (!code) return null;
  const clean = String(code).trim().toLowerCase();
  return GLOBAL_MONETISATION_PLANS.find((p) => p.code === clean) || null;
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
  const e = envLike || (typeof process !== "undefined" ? process.env : {});
  const allowLive = String(e.ALLOW_LIVE_DODO_PAYMENTS || "false").toLowerCase() === "true";
  const forceTest = String(e.DODO_PAYMENTS_TEST_MODE ?? "true").toLowerCase() !== "false";
  const apiKey = String(e.DODO_PAYMENTS_API_KEY || "").trim();
  const webhookSecret = String(e.DODO_PAYMENTS_WEBHOOK_SECRET || "").trim();

  // Strictly enforce TEST MODE unless BOTH explicit overrides confirm merchant approval
  if (!forceTest && allowLive && apiKey && !apiKey.includes("test") && !apiKey.includes("sandbox")) {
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
    hasTestApiKey: Boolean(apiKey && !apiKey.includes("placeholder")),
    hasWebhookSecret: Boolean(webhookSecret),
    apiBaseUrl: "https://test.dodopayments.com",
  };
}

export function isDodoLiveChargePermitted(envLike?: Record<string, string | undefined>): boolean {
  const e = envLike || (typeof process !== "undefined" ? process.env : {});
  return (
    String(e.ALLOW_LIVE_DODO_PAYMENTS || "false").toLowerCase() === "true" &&
    String(e.DODO_PAYMENTS_TEST_MODE || "true").toLowerCase() === "false"
  );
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
