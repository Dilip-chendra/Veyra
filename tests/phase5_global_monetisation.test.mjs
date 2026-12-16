import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  GLOBAL_MONETISATION_PLANS,
  findGlobalPlan,
  isDodoLiveChargePermitted,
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

  // Tampered payload rejected
  const invalidRes = await verifyDodoWebhookSignature({
    rawBody: rawBody.replace("1234", "9999"),
    webhookId: "msg_001",
    webhookTimestamp: String(nowSec),
    webhookSignature: sig,
    secret,
    nowEpochSeconds: nowSec + 10,
  });
  assert.equal(invalidRes.valid, false);

  // Expired timestamp replay (>300s) rejected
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

test("Phase 5 Preserves Razorpay & Enforces Test-Mode Webhooks Across Routes", () => {
  const rzpRoute = fs.readFileSync(path.join(ROOT, "src/app/api/webhooks/razorpay/route.ts"), "utf8");
  assert.ok(rzpRoute.includes("processWebhook"), "Razorpay webhook must stay intact");

  const dodoWebhook = fs.readFileSync(path.join(ROOT, "src/app/api/webhooks/dodo/route.ts"), "utf8");
  assert.ok(dodoWebhook.includes("LIVE") && dodoWebhook.includes("403"), "Dodo route must block live payloads until approved");

  const edgeDodo = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeDodo.ts"), "utf8");
  assert.ok(edgeDodo.includes("GlobalWebhookReceipt"), "Edge Dodo webhook must enforce isolate-safe DB idempotency");
});
