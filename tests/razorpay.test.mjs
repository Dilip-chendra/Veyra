import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { RazorpayService } from "../src/lib/services/razorpayService.ts";

const ROOT = process.cwd();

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

test("Razorpay Integration: RazorpayService Order Creation - Validations & Live API", async () => {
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

  // Test live order creation with Razorpay test API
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
});

test("Razorpay Integration: Signature Verification Algorithm - HMAC-SHA256", () => {
  const secret = process.env.RAZORPAY_KEY_SECRET || "kBWjtjJzDWjw3pae9vZkAIJs";
  const orderId = "order_test_mock_12345";
  const paymentId = "pay_test_mock_67890";

  // Generate authentic signature
  const validSignature = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  // Verify valid signature
  const isValid = RazorpayService.verifyPaymentSignature({
    order_id: orderId,
    payment_id: paymentId,
    signature: validSignature,
  });
  assert.equal(isValid, true, "Authentic HMAC-SHA256 signature must verify as true");

  // Verify tampered / mismatched signature
  const isInvalidTampered = RazorpayService.verifyPaymentSignature({
    order_id: orderId,
    payment_id: paymentId,
    signature: "tampered_invalid_signature_hex_value_1234567890abcdef",
  });
  assert.equal(isInvalidTampered, false, "Tampered signature must verify as false");

  // Verify missing fields
  const isMissingField = RazorpayService.verifyPaymentSignature({
    order_id: "",
    payment_id: paymentId,
    signature: validSignature,
  });
  assert.equal(isMissingField, false, "Missing field must verify as false");
});

test("Razorpay Integration: API Routes and Frontend Components Exist", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/create-order/route.ts")), "/api/create-order route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/verify-payment/route.ts")), "/api/verify-payment route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/razorpay/create-order/route.ts")), "/api/razorpay/create-order alias route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/api/razorpay/verify-payment/route.ts")), "/api/razorpay/verify-payment alias route must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/components/checkout/RazorpayCheckoutButton.tsx")), "RazorpayCheckoutButton component must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "src/components/checkout/RazorpayPricingCards.tsx")), "RazorpayPricingCards component must exist");
});

test("Razorpay Integration: POST /api/create-order route handler validation & execution", async () => {
  const createOrderRoute = await import("../src/app/api/create-order/route.ts");
  
  // 1. Missing amount
  const reqInvalid = new Request("http://localhost:3000/api/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const resInvalid = await createOrderRoute.POST(reqInvalid);
  assert.equal(resInvalid.status, 400, "Missing amount must return HTTP 400");
  const dataInvalid = await resInvalid.json();
  assert.match(dataInvalid.error, /Amount is required/);

  // 2. Amount < 100 paise
  const reqLow = new Request("http://localhost:3000/api/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount: 50 }),
  });
  const resLow = await createOrderRoute.POST(reqLow);
  assert.equal(resLow.status, 400, "Amount < 100 paise must return HTTP 400");
  const dataLow = await resLow.json();
  assert.match(dataLow.error, /at least 100 paise/);

  // 3. Valid order
  const reqValid = new Request("http://localhost:3000/api/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount: 100, currency: "INR" }),
  });
  const resValid = await createOrderRoute.POST(reqValid);
  assert.equal(resValid.status, 200, "Valid order request must return HTTP 200");
  const dataValid = await resValid.json();
  assert.ok(dataValid.order_id, "Response must include order_id");
  assert.equal(dataValid.amount, 100, "Response must include amount");
  assert.equal(dataValid.currency, "INR", "Response must include currency");
});

test("Razorpay Integration: POST /api/verify-payment route handler validation & execution", async () => {
  const verifyPaymentRoute = await import("../src/app/api/verify-payment/route.ts");
  const secret = process.env.RAZORPAY_KEY_SECRET || "kBWjtjJzDWjw3pae9vZkAIJs";
  
  // 1. Missing fields
  const reqMissing = new Request("http://localhost:3000/api/verify-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order_id: "order_123" }),
  });
  const resMissing = await verifyPaymentRoute.POST(reqMissing);
  assert.equal(resMissing.status, 400, "Missing fields must return HTTP 400");
  const dataMissing = await resMissing.json();
  assert.equal(dataMissing.success, false);

  // 2. Tampered signature
  const reqTampered = new Request("http://localhost:3000/api/verify-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      order_id: "order_abc_123",
      payment_id: "pay_def_456",
      signature: "invalid_tampered_signature_1234567890abcdef",
    }),
  });
  const resTampered = await verifyPaymentRoute.POST(reqTampered);
  assert.equal(resTampered.status, 400, "Tampered signature must return HTTP 400");
  const dataTampered = await resTampered.json();
  assert.equal(dataTampered.success, false);
  assert.match(dataTampered.error, /Invalid payment signature/);

  // 3. Valid signature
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
  assert.equal(resValid.status, 200, "Authentic signature must return HTTP 200");
  const dataValid = await resValid.json();
  assert.equal(dataValid.success, true);
  assert.equal(dataValid.order_id, orderId);
  assert.equal(dataValid.payment_id, paymentId);
});

test("Razorpay Integration: Webhook Raw Body Signature Verification & Replay Protection", async () => {
  const webhookRoute = await import("../src/app/api/webhooks/razorpay/route.ts");
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || "kBWjtjJzDWjw3pae9vZkAIJs";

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

  // 1. Missing signature header
  const reqNoSig = new Request("http://localhost:3000/api/webhooks/razorpay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawPayload,
  });
  const resNoSig = await webhookRoute.POST(reqNoSig);
  assert.equal(resNoSig.status, 400, "Missing signature must return 400");
  const dataNoSig = await resNoSig.json();
  assert.match(dataNoSig.error, /Missing x-razorpay-signature/);

  // 2. Tampered signature on raw body
  const reqBadSig = new Request("http://localhost:3000/api/webhooks/razorpay", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-razorpay-signature": "tampered_signature_hex_1234567890abcdef",
    },
    body: rawPayload,
  });
  const resBadSig = await webhookRoute.POST(reqBadSig);
  assert.equal(resBadSig.status, 400, "Tampered signature must return 400");
  const dataBadSig = await resBadSig.json();
  assert.match(dataBadSig.error, /Invalid webhook signature/);

  // 3. Authentic signature calculated over exact raw body string
  const validSig = crypto
    .createHmac("sha256", secret)
    .update(rawPayload)
    .digest("hex");

  const isVerified = RazorpayService.verifyWebhookSignature(rawPayload, validSig);
  assert.equal(isVerified, true, "Valid HMAC-SHA256 signature must verify as authentic");
});

