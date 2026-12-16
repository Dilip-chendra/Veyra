import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { RazorpayService } from "../src/lib/services/razorpayService.ts";

import {
  handleCreateOrderEdgePost,
  handleVerifyPaymentEdgePost,
} from "../src/cloudflare/edgeWorkspace.ts";

const ROOT = process.cwd();

function withTestModeRazorpay(fn) {
  return async () => {
    const origKeyId = process.env.RAZORPAY_KEY_ID;
    const origKeySecret = process.env.RAZORPAY_KEY_SECRET;
    const origWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const origFetch = globalThis.fetch;

    const isLiveKey = (origKeyId || "").startsWith("rzp_live_");
    const isTestKey = (origKeyId || "").startsWith("rzp_test_") && Boolean(origKeySecret);

    if (!isTestKey) {
      // Never hit live rzp_live_ keys or unconfigured defaults during automated tests
      process.env.RAZORPAY_KEY_ID = "rzp_test_sandbox_automated";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_automated_only";
      process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_test_webhook_secret_only";
      globalThis.fetch = async (url, init) => {
        if (String(url).startsWith("https://api.razorpay.com/v1/orders")) {
          const payload = JSON.parse(String(init?.body || "{}"));
          return new Response(
            JSON.stringify({
              id: `order_test_mock_${Date.now()}`,
              amount: payload.amount,
              currency: payload.currency || "INR",
              receipt: payload.receipt,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return origFetch(url, init);
      };
    }

    try {
      await fn({ isLiveKey, isTestKey });
    } finally {
      globalThis.fetch = origFetch;
      if (origKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
      else process.env.RAZORPAY_KEY_ID = origKeyId;
      if (origKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
      else process.env.RAZORPAY_KEY_SECRET = origKeySecret;
      if (origWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
      else process.env.RAZORPAY_WEBHOOK_SECRET = origWebhookSecret;
    }
  };
}

test("Razorpay Integration: Credentials & Environment Validation", () => {
  const envContent = fs.readFileSync(path.join(ROOT, ".env"), "utf-8");
  
  assert.match(envContent, /RAZORPAY_KEY_ID="rzp_(test|live)_[a-zA-Z0-9]+"/, "RAZORPAY_KEY_ID must be set in .env");
  assert.match(envContent, /RAZORPAY_KEY_SECRET="[a-zA-Z0-9]+"/, "RAZORPAY_KEY_SECRET must be set in .env");
  assert.match(envContent, /NEXT_PUBLIC_RAZORPAY_KEY_ID="rzp_(test|live)_[a-zA-Z0-9]+"/, "NEXT_PUBLIC_RAZORPAY_KEY_ID must be set in .env");

  // Ensure KEY_SECRET is never exposed with NEXT_PUBLIC_
  assert.ok(!envContent.includes("NEXT_PUBLIC_RAZORPAY_KEY_SECRET"), "RAZORPAY_KEY_SECRET must NEVER have NEXT_PUBLIC_ prefix");
});

test("Razorpay Integration: Package installed in package.json", () => {
  const pkgContent = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
  assert.ok(pkgContent.dependencies.razorpay, "razorpay dependency must exist in package.json");
});

test(
  "Razorpay Integration: RazorpayService Order Creation - Validations & Safe Test-Mode API",
  withTestModeRazorpay(async () => {
    // Test invalid amount < 100 paise
    await assert.rejects(
      async () => {
        await RazorpayService.createOrder({ amount: 50 });
      },
      (err) => {
        assert.match(err.message, /Minimum amount is 100 paise/);
        assert.equal(err.status, 400);
        return true;
      },
      "Must reject amounts under 100 paise with status 400"
    );

    const testAmount = 50000; // ₹500.00
    const order = await RazorpayService.createOrder({
      amount: testAmount,
      currency: "INR",
      receipt: `test_rcpt_${Date.now()}`,
      notes: { test: "automated_verification" },
    });

    assert.ok(order.order_id, "Order ID must be returned");
    assert.ok(order.order_id.startsWith("order_"), "Order ID must start with order_");
    assert.equal(order.amount, testAmount, "Order amount must match request");
    assert.equal(order.currency, "INR", "Order currency must match request");
  })
);

test(
  "Razorpay Integration: Signature Verification Algorithm - HMAC-SHA256",
  withTestModeRazorpay(async () => {
    const secret = RazorpayService.getKeySecret();
    const orderId = "order_test_mock_12345";
    const paymentId = "pay_test_mock_67890";

    const validSignature = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    assert.equal(
      RazorpayService.verifyPaymentSignature({
        order_id: orderId,
        payment_id: paymentId,
        signature: validSignature,
      }),
      true,
      "Authentic HMAC-SHA256 signature must verify as true"
    );

    assert.equal(
      RazorpayService.verifyPaymentSignature({
        order_id: orderId,
        payment_id: paymentId,
        signature: "tampered_invalid_signature_hex_value_1234567890abcdef",
      }),
      false,
      "Tampered signature must verify as false"
    );

    assert.equal(
      RazorpayService.verifyPaymentSignature({
        order_id: "",
        payment_id: paymentId,
        signature: validSignature,
      }),
      false,
      "Missing field must verify as false"
    );
  })
);

test("Razorpay Integration: API Routes and Frontend Components Exist", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/create-order/route.ts")), "/api/create-order route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/verify-payment/route.ts")), "/api/verify-payment route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/razorpay/create-order/route.ts")), "/api/razorpay/create-order alias route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/razorpay/verify-payment/route.ts")), "/api/razorpay/verify-payment alias route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/components/checkout/RazorpayCheckoutButton.tsx")), "RazorpayCheckoutButton component must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/components/checkout/RazorpayPricingCards.tsx")), "RazorpayPricingCards component must exist");
});

test(
  "Razorpay Integration: POST /api/create-order (Next & Edge) validation & execution",
  withTestModeRazorpay(async () => {
    const createOrderRoute = await import("../src/app/api/create-order/route.ts");
    const fakeEnv = {
      RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
      RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    };

    const reqInvalid = new Request("http://localhost:3000/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal((await createOrderRoute.POST(reqInvalid)).status, 400);

    const reqLow = new Request("http://localhost:3000/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 50 }),
    });
    assert.equal((await createOrderRoute.POST(reqLow)).status, 400);

    const reqValid = new Request("http://localhost:3000/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 100, currency: "INR" }),
    });
    const resValid = await createOrderRoute.POST(reqValid);
    assert.equal(resValid.status, 200);
    const dataValid = await resValid.json();
    assert.ok(dataValid.order_id);
    assert.equal(dataValid.amount, 100);

    // Also verify Edge worker handler parity
    const edgeRes = await handleCreateOrderEdgePost(
      new Request("https://veyra-staging.soultech351.workers.dev/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 9500, currency: "INR" }),
      }),
      fakeEnv
    );
    assert.equal(edgeRes.status, 200);
    const edgeJson = await edgeRes.json();
    assert.equal(edgeJson.amount, 9500);
  })
);

test(
  "Razorpay Integration: POST /api/verify-payment (Next & Edge) validation & execution",
  withTestModeRazorpay(async () => {
    const verifyPaymentRoute = await import("../src/app/api/verify-payment/route.ts");
    const secret = RazorpayService.getKeySecret();
    const fakeEnv = { RAZORPAY_KEY_SECRET: secret };

    const reqMissing = new Request("http://localhost:3000/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: "order_123" }),
    });
    assert.equal((await verifyPaymentRoute.POST(reqMissing)).status, 400);

    const reqTampered = new Request("http://localhost:3000/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "order_abc_123",
        payment_id: "pay_def_456",
        signature: "invalid_tampered_signature_1234567890abcdef",
      }),
    });
    assert.equal((await verifyPaymentRoute.POST(reqTampered)).status, 400);

    const orderId = "order_valid_789";
    const paymentId = "pay_valid_012";
    const validSignature = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const reqValid = new Request("http://localhost:3000/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature,
      }),
    });
    const resValid = await verifyPaymentRoute.POST(reqValid);
    assert.equal(resValid.status, 200);

    const edgeRes = await handleVerifyPaymentEdgePost(
      new Request("https://veyra-staging.soultech351.workers.dev/api/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSignature,
        }),
      }),
      fakeEnv
    );
    assert.equal(edgeRes.status, 200);
    assert.equal((await edgeRes.json()).success, true);
  })
);

test(
  "Razorpay Integration: Webhook Raw Body Signature Verification & Replay Protection",
  withTestModeRazorpay(async () => {
    const webhookRoute = await import("../src/app/api/webhooks/razorpay/route.ts");
    const secret = RazorpayService.getWebhookSecret();

    const rawPayload = JSON.stringify({
      event_id: `evt_test_${Date.now()}`,
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_wh_12345",
            order_id: "order_test_wh_67890",
            amount: 9500,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });

    const reqNoSig = new Request("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: rawPayload,
    });
    assert.equal((await webhookRoute.POST(reqNoSig)).status, 400);

    const reqBadSig = new Request("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "tampered_signature_hex_1234567890abcdef",
      },
      body: rawPayload,
    });
    assert.equal((await webhookRoute.POST(reqBadSig)).status, 400);

    const validSig = crypto
      .createHmac("sha256", secret)
      .update(rawPayload)
      .digest("hex");

    assert.equal(
      RazorpayService.verifyWebhookSignature(rawPayload, validSig, secret),
      true,
      "Valid HMAC-SHA256 signature must verify as authentic"
    );

    // 4. Duplicate webhook replay idempotency via EntitlementService.processWebhook
    const { EntitlementService } = await import("../src/lib/services/entitlementService.ts");
    const { db } = await import("../src/lib/db.ts");
    const uniqueEvt = JSON.parse(rawPayload).event_id;
    try {
      const first = await EntitlementService.processWebhook(rawPayload, validSig);
      assert.equal(first.duplicate, undefined);
      const second = await EntitlementService.processWebhook(rawPayload, validSig);
      assert.equal(second.duplicate, true, "Duplicate webhook event_id must return duplicate: true idempotently");
    } finally {
      await db.paymentWebhookEvent.deleteMany({ where: { eventId: uniqueEvt } }).catch(() => {});
    }
  })
);

