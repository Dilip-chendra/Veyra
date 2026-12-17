import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  isDodoSandboxRouteAllowed,
  resolveFeatureControls,
} from "../src/lib/config/featureControls.ts";
import {
  DEFENSIBLE_PRICING_MODELS,
  ORGANISATION_PLAN_ALLOWANCES,
  resolveCatalogueForEnvironment,
} from "../src/lib/services/billingCatalogueService.ts";
import {
  GLOBAL_MONETISATION_PLANS,
  checkDodoSandboxPrerequisites,
  createRealDodoTestCheckoutSession,
  findGlobalPlan,
  isDodoLiveChargePermitted,
  reconcileDodoPaymentAgainstSession,
  resolveDodoRuntimePolicy,
  signDodoTestWebhookForVerification,
  verifyDodoWebhookSignature,
} from "../src/lib/services/dodoPaymentsService.ts";

const ROOT = process.cwd();

test("Phase 5 Global Plans & Strict Dodo Test-Mode Lock", () => {
  assert.ok(GLOBAL_MONETISATION_PLANS.some((p) => p.currency === "USD"));
  assert.ok(GLOBAL_MONETISATION_PLANS.some((p) => p.currency === "EUR"));
  assert.equal(findGlobalPlan("global_pack_usd")?.amountMinor, 1200);
  assert.equal(findGlobalPlan("nonexistent_plan"), null);

  // Default runtime MUST strictly stay TEST mode & block live charges
  const policyDefault = resolveDodoRuntimePolicy({});
  assert.equal(policyDefault.mode, "TEST");
  assert.equal(policyDefault.testModeOnly, true);
  assert.equal(policyDefault.liveChargesBlocked, true);
  assert.equal(isDodoLiveChargePermitted({}), false);
  assert.equal(isDodoLiveChargePermitted({ DODO_PAYMENTS_TEST_MODE: "false" }), false);
  assert.equal(
    isDodoLiveChargePermitted({ DODO_PAYMENTS_TEST_MODE: "false", ALLOW_LIVE_DODO_PAYMENTS: "true" }),
    true
  );
});

test("Phase 5.1 Production Feature Controls Hide Unapproved International Prices & Test Controls", () => {
  const prodControls = resolveFeatureControls({
    hostname: "veyrai.world",
    env: {
      NEXT_PUBLIC_APP_URL: "https://veyrai.world",
      NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW: "false",
      ENABLE_DODO_SANDBOX_PREVIEW: "false",
      DODO_PAYMENTS_TEST_MODE: "true",
      ALLOW_LIVE_DODO_PAYMENTS: "false",
    },
  });
  assert.equal(prodControls.isProductionEnvironment, true);
  assert.equal(prodControls.individualStudents, true);
  assert.equal(prodControls.veyraiStudio, true);
  assert.equal(prodControls.razorpayPayments, true);
  assert.equal(prodControls.dodoSandboxPreview, false);
  assert.equal(prodControls.unapprovedInternationalPricing, false);
  assert.equal(prodControls.liveDodoPayments, false);

  assert.equal(
    isDodoSandboxRouteAllowed({
      hostname: "veyrai.world",
      env: { ENABLE_DODO_SANDBOX_PREVIEW: "false", NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW: "false" },
      isFounder: false,
    }),
    false
  );

  const stagingControls = resolveFeatureControls({
    hostname: "veyra-staging.soultech351.workers.dev",
    env: {
      NEXT_PUBLIC_APP_URL: "https://veyra-staging.soultech351.workers.dev",
      NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW: "true",
      ENABLE_DODO_SANDBOX_PREVIEW: "true",
    },
  });
  assert.equal(stagingControls.isProductionEnvironment, false);
  assert.equal(stagingControls.dodoSandboxPreview, true);
  assert.equal(stagingControls.liveDodoPayments, false);
});

test("Phase 5.1 Unified Catalogue & 3 Defensible Cost-Basis Pricing Models", () => {
  const prodCatalogue = resolveCatalogueForEnvironment(false);
  assert.ok(prodCatalogue.some((i) => i.code === "single" && i.currency === "INR"));
  assert.ok(prodCatalogue.some((i) => i.code === "founding_access_8m"));
  assert.equal(
    prodCatalogue.some((i) => i.releaseStage === "SANDBOX_PROPOSAL_UNAPPROVED"),
    false,
    "Production catalogue must exclude unapproved international USD/EUR proposals"
  );

  assert.equal(DEFENSIBLE_PRICING_MODELS.length, 3);
  for (const model of DEFENSIBLE_PRICING_MODELS) {
    assert.ok(model.individualTiers.length >= 3);
    assert.ok(model.organisationTiers.length >= 3);
    assert.ok(model.unitCostAssumptions.cartesiaTtsAndSttPer30MinUsd > 0);
  }
  assert.ok(ORGANISATION_PLAN_ALLOWANCES.PRO.monthlyInterviewLimit > ORGANISATION_PLAN_ALLOWANCES.FREE.monthlyInterviewLimit);
});

test("Phase 5.1 Official Dodo Test API Client, Prerequisite Gating & Reconciliation", async () => {
  const missing = checkDodoSandboxPrerequisites({
    DODO_PAYMENTS_WEBHOOK_SECRET: "whsec_dGhpcyBpcyBhIHNhbXBsZSB0ZXN0IHNlY3JldA==",
  });
  assert.equal(missing.readyForRealApi, false);
  assert.equal(missing.hasTestApiKey, false);
  assert.ok(missing.missingPrerequisites.length >= 2);

  // Official test API checkout session creation against test.dodopayments.com (mocked HTTP transport)
  let capturedUrl = "";
  let capturedAuth = "";
  let capturedBody = null;
  const mockRes = await createRealDodoTestCheckoutSession({
    plan: GLOBAL_MONETISATION_PLANS[0],
    productId: "pdt_test_12345",
    userId: "usr_test_1",
    customerEmail: "candidate@example.test",
    customerName: "Test Candidate",
    returnUrl: "https://veyra-staging.soultech351.workers.dev/pricing?dodoReturn=1",
    veyraSessionRef: "veyra_ref_1",
    env: { DODO_PAYMENTS_API_KEY: "dodo_test_secret_abc123" },
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      capturedAuth = String(init?.headers?.Authorization || "");
      capturedBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          session_id: "cks_test_real_999",
          checkout_url: "https://test.checkout.dodopayments.com/session/cks_test_real_999",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    },
  });

  assert.equal(capturedUrl, "https://test.dodopayments.com/checkouts");
  assert.equal(capturedAuth, "Bearer dodo_test_secret_abc123");
  assert.equal(capturedBody.product_cart[0].product_id, "pdt_test_12345");
  assert.equal(mockRes.sessionId, "cks_test_real_999");

  // Reconciliation check passes on matching USD + 400 + product_id, blocks mismatch & livemode
  const okRec = reconcileDodoPaymentAgainstSession({
    session: { planCode: "global_single_usd", currency: "USD", amountMinor: 400, mode: "TEST" },
    payment: { payment_id: "pay_1", currency: "USD", total_amount: 400, product_id: "pdt_test_12345", livemode: false },
    expectedProductId: "pdt_test_12345",
  });
  assert.equal(okRec.verified, true);

  const badRec = reconcileDodoPaymentAgainstSession({
    session: { planCode: "global_single_usd", currency: "USD", amountMinor: 400, mode: "TEST" },
    payment: { payment_id: "pay_2", currency: "EUR", total_amount: 100, livemode: true },
    expectedProductId: "pdt_test_12345",
  });
  assert.equal(badRec.verified, false);
  assert.ok(badRec.discrepancies.length >= 3);
});

test("Phase 5 Standard Webhooks HMAC-SHA256 Verification & Replay Window", async () => {
  const secret = "whsec_dGhpcyBpcyBhIHNhbXBsZSB0ZXN0IHNlY3JldA==";
  const rawBody = JSON.stringify({
    type: "payment.succeeded",
    event_id: "evt_dodo_test_001",
    data: { session_id: "dodo_test_sess_1234", payment_id: "pay_dodo_test_99", mode: "TEST" },
  });
  const nowSec = 1_797_500_000;
  const sig = await signDodoTestWebhookForVerification({
    rawBody,
    webhookId: "msg_001",
    webhookTimestamp: String(nowSec),
    secret,
  });

  const validRes = await verifyDodoWebhookSignature({
    rawBody,
    webhookId: "msg_001",
    webhookTimestamp: String(nowSec),
    webhookSignature: sig,
    secret,
    nowEpochSeconds: nowSec + 10,
  });
  assert.equal(validRes.valid, true);

  const invalidRes = await verifyDodoWebhookSignature({
    rawBody: rawBody.replace("1234", "9999"),
    webhookId: "msg_001",
    webhookTimestamp: String(nowSec),
    webhookSignature: sig,
    secret,
    nowEpochSeconds: nowSec + 10,
  });
  assert.equal(invalidRes.valid, false);

  const staleRes = await verifyDodoWebhookSignature({
    rawBody,
    webhookId: "msg_001",
    webhookTimestamp: String(nowSec - 600),
    webhookSignature: sig,
    secret,
    nowEpochSeconds: nowSec,
  });
  assert.equal(staleRes.valid, false);
});

test("Phase 5 Preserves Razorpay & Keeps Sandbox Isolated From Production Entitlements", () => {
  const rzpRoute = fs.readFileSync(path.join(ROOT, "src/app/api/webhooks/razorpay/route.ts"), "utf8");
  assert.ok(rzpRoute.includes("processWebhook"), "Razorpay webhook must stay intact");

  const dodoWebhook = fs.readFileSync(path.join(ROOT, "src/app/api/webhooks/dodo/route.ts"), "utf8");
  assert.ok(dodoWebhook.includes("LIVE") && dodoWebhook.includes("403"), "Dodo route must block live payloads until approved");
  assert.equal(dodoWebhook.includes("interviewEntitlement.create"), false, "Test-mode webhook must never create production InterviewEntitlement");

  const edgeDodo = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeDodo.ts"), "utf8");
  assert.ok(edgeDodo.includes("GlobalWebhookReceipt"), "Edge Dodo webhook must enforce isolate-safe DB idempotency");
  assert.equal(edgeDodo.includes('INSERT INTO "InterviewEntitlement"'), false, "Edge Dodo test mode must never grant production InterviewEntitlement");

  const pricingPage = fs.readFileSync(path.join(ROOT, "src/app/pricing/page.tsx"), "utf8");
  assert.ok(pricingPage.includes("featureControls.unapprovedInternationalPricing"), "Pricing page must gate unapproved international prices");

  const rbPhase4 = fs.readFileSync(path.join(ROOT, "prisma/migrations/20261216_phase4_customer_growth_engine/rollback.sql"), "utf8");
  assert.ok(
    rbPhase4.includes("INCLUDING INDEXES") &&
      (rbPhase4.includes('ON CONFLICT ("id") DO UPDATE') || rbPhase4.includes('ON CONFLICT ("id") DO NOTHING')),
    "Archival rollback must prevent duplicate rows and support reconciliation"
  );
});
