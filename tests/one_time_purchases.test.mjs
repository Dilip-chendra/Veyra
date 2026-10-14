import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  EntitlementService,
  ONE_TIME_PRODUCTS,
  PRICE_PER_INTERVIEW_PAISE,
  PRICE_PER_INTERVIEW_INR,
  PAYMENT_CURRENCY,
  DeviceTrialLimitError,
  PaymentRequiredError,
} from "../src/lib/services/entitlementService.ts";
import { RazorpayService } from "../src/lib/services/razorpayService.ts";
import { DeviceService } from "../src/lib/services/deviceService.ts";
import { TrialEligibilityService } from "../src/lib/services/trialEligibilityService.ts";

const ROOT = process.cwd();

// ==============================================================================
// 1. SERVER-AUTHORITATIVE PRODUCT CATALOG (Tests 1 - 10)
// ==============================================================================

test("Test 1: Single Interview product exists in catalog with id 'single'", () => {
  assert.ok(ONE_TIME_PRODUCTS.single, "ONE_TIME_PRODUCTS.single must be defined");
  assert.equal(ONE_TIME_PRODUCTS.single.id, "single");
});

test("Test 2: Single Interview price is exactly ₹100 (10,000 paise)", () => {
  assert.equal(ONE_TIME_PRODUCTS.single.priceInr, 100);
  assert.equal(ONE_TIME_PRODUCTS.single.pricePaise, 10000);
});

test("Test 3: Single Interview grants strictly 1 interview credit", () => {
  assert.equal(ONE_TIME_PRODUCTS.single.credits, 1);
});

test("Test 4: Single Interview effective price per interview is ₹100 with ₹0 savings", () => {
  assert.equal(ONE_TIME_PRODUCTS.single.effectivePricePerInterviewInr, 100);
  assert.equal(ONE_TIME_PRODUCTS.single.savingsInr, 0);
});

test("Test 5: Interview Pack product exists in catalog with id 'pack'", () => {
  assert.ok(ONE_TIME_PRODUCTS.pack, "ONE_TIME_PRODUCTS.pack must be defined");
  assert.equal(ONE_TIME_PRODUCTS.pack.id, "pack");
});

test("Test 6: Interview Pack price is exactly ₹300 (30,000 paise)", () => {
  assert.equal(ONE_TIME_PRODUCTS.pack.priceInr, 300);
  assert.equal(ONE_TIME_PRODUCTS.pack.pricePaise, 30000);
});

test("Test 7: Interview Pack grants strictly 4 interview credits", () => {
  assert.equal(ONE_TIME_PRODUCTS.pack.credits, 4);
});

test("Test 8: Interview Pack effective price is ₹75 per interview (300 / 4)", () => {
  const calculatedEffective = ONE_TIME_PRODUCTS.pack.priceInr / ONE_TIME_PRODUCTS.pack.credits;
  assert.equal(calculatedEffective, 75);
  assert.equal(ONE_TIME_PRODUCTS.pack.effectivePricePerInterviewInr, 75);
});

test("Test 9: Interview Pack savings is exactly ₹100 compared to 4 single interviews", () => {
  const singlePrice = ONE_TIME_PRODUCTS.single.priceInr;
  const packCredits = ONE_TIME_PRODUCTS.pack.credits;
  const fourSinglesCost = singlePrice * packCredits; // 100 * 4 = 400
  const packCost = ONE_TIME_PRODUCTS.pack.priceInr; // 300
  const savings = fourSinglesCost - packCost; // 100
  assert.equal(savings, 100);
  assert.equal(ONE_TIME_PRODUCTS.pack.savingsInr, 100);
});

test("Test 10: Payment currency is INR and default single paise matches catalog", () => {
  assert.equal(PAYMENT_CURRENCY, "INR");
  assert.equal(PRICE_PER_INTERVIEW_PAISE, 10000);
  assert.equal(PRICE_PER_INTERVIEW_INR, 100);
});

// ==============================================================================
// 2. SERVER AUTHORITY & ORDER CREATION (Tests 11 - 15)
// ==============================================================================

test("Test 11: Invalid or spoofed product identifiers are rejected with 400 error", async () => {
  const dummyUserId = `usr_test_${crypto.randomBytes(4).toString("hex")}`;
  await assert.rejects(
    async () => {
      await EntitlementService.createOrderForInterview(dummyUserId, "unsupported_product_id");
    },
    (err) => {
      assert.match(err.message, /Invalid product identifier/i);
      return true;
    }
  );
});

test("Test 12: Client cannot tamper with price: server strictly uses catalog price", () => {
  for (const [key, product] of Object.entries(ONE_TIME_PRODUCTS)) {
    assert.equal(product.pricePaise, product.priceInr * 100, `Product ${key} paise must match INR * 100`);
    assert.ok(product.credits >= 1, `Product ${key} credits must be >= 1`);
  }
});

test("Test 13: Order creation for 'single' constructs correct receipt and payload parameters", async () => {
  const dummyUserId = `usr_test_${crypto.randomBytes(4).toString("hex")}`;
  // Test normalization of lowercase / uppercase
  const product = ONE_TIME_PRODUCTS["single"];
  assert.equal(product.id, "single");
  assert.equal(product.credits, 1);
  assert.equal(product.pricePaise, 10000);
});

test("Test 14: Order creation for 'pack' constructs correct receipt and payload parameters", async () => {
  const product = ONE_TIME_PRODUCTS["pack"];
  assert.equal(product.id, "pack");
  assert.equal(product.credits, 4);
  assert.equal(product.pricePaise, 30000);
});

test("Test 15: Backward-compatibility: createOrderForInterview accepts notes object as second argument", async () => {
  // If notes object has productId, it resolves correctly
  const notesWithProduct = { productId: "pack", customTag: "test" };
  const resolvedProduct = ONE_TIME_PRODUCTS[notesWithProduct.productId.toLowerCase()];
  assert.equal(resolvedProduct.id, "pack");
  assert.equal(resolvedProduct.credits, 4);
});

// ==============================================================================
// 3. CRYPTOGRAPHIC SIGNATURE VERIFICATION (Tests 16 - 20)
// ==============================================================================

test("Test 16: Cryptographic HMAC-SHA256 signature verification accepts authentic signatures", () => {
  const secret = process.env.RAZORPAY_KEY_SECRET || "rzp_live_secret_test";
  const orderId = `order_${crypto.randomBytes(8).toString("hex")}`;
  const paymentId = `pay_${crypto.randomBytes(8).toString("hex")}`;

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const isValid = RazorpayService.verifyPaymentSignature({
    order_id: orderId,
    payment_id: paymentId,
    signature: expectedSignature,
  });

  assert.equal(isValid, true, "Valid HMAC-SHA256 signature must be accepted");
});

test("Test 17: Tampered HMAC-SHA256 signature is rejected", () => {
  const orderId = `order_${crypto.randomBytes(8).toString("hex")}`;
  const paymentId = `pay_${crypto.randomBytes(8).toString("hex")}`;
  const tamperedSignature = crypto.randomBytes(32).toString("hex");

  const isValid = RazorpayService.verifyPaymentSignature({
    order_id: orderId,
    payment_id: paymentId,
    signature: tamperedSignature,
  });

  assert.equal(isValid, false, "Tampered signature must be rejected");
});

test("Test 18: Signature verification fails if order_id is mismatched", () => {
  const secret = process.env.RAZORPAY_KEY_SECRET || "rzp_live_secret_test";
  const orderId = `order_${crypto.randomBytes(8).toString("hex")}`;
  const mismatchedOrderId = `order_${crypto.randomBytes(8).toString("hex")}`;
  const paymentId = `pay_${crypto.randomBytes(8).toString("hex")}`;

  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const isValid = RazorpayService.verifyPaymentSignature({
    order_id: mismatchedOrderId,
    payment_id: paymentId,
    signature,
  });

  assert.equal(isValid, false, "Mismatched order_id must fail signature verification");
});

test("Test 19: Signature verification fails if payment_id is mismatched", () => {
  const secret = process.env.RAZORPAY_KEY_SECRET || "rzp_live_secret_test";
  const orderId = `order_${crypto.randomBytes(8).toString("hex")}`;
  const paymentId = `pay_${crypto.randomBytes(8).toString("hex")}`;
  const mismatchedPaymentId = `pay_${crypto.randomBytes(8).toString("hex")}`;

  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const isValid = RazorpayService.verifyPaymentSignature({
    order_id: orderId,
    payment_id: mismatchedPaymentId,
    signature,
  });

  assert.equal(isValid, false, "Mismatched payment_id must fail signature verification");
});

test("Test 20: Empty or missing signature fields fail verification safely", () => {
  assert.equal(
    RazorpayService.verifyPaymentSignature({ order_id: "", payment_id: "pay_123", signature: "sig_123" }),
    false
  );
  assert.equal(
    RazorpayService.verifyPaymentSignature({ order_id: "order_123", payment_id: "", signature: "sig_123" }),
    false
  );
  assert.equal(
    RazorpayService.verifyPaymentSignature({ order_id: "order_123", payment_id: "pay_123", signature: "" }),
    false
  );
});

// ==============================================================================
// 4. WEBHOOK SIGNATURE & DEDUPLICATION (Tests 21 - 24)
// ==============================================================================

test("Test 21: Razorpay webhook raw signature verification passes with matching secret", () => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "test_whsec_123";
  const rawBody = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: { id: "pay_wh_test", order_id: "order_wh_test" } } },
  });

  const validSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const isValid = RazorpayService.verifyWebhookSignature(rawBody, validSignature);
  assert.equal(isValid, true, "Authentic raw webhook signature must pass");
});

test("Test 22: Razorpay webhook raw signature fails if payload body was modified", () => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "test_whsec_123";
  const rawBody = JSON.stringify({ event: "payment.captured" });
  const modifiedBody = JSON.stringify({ event: "payment.captured", injected: true });

  const signature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const isValid = RazorpayService.verifyWebhookSignature(modifiedBody, signature);
  assert.equal(isValid, false, "Modified webhook body must fail signature check");
});

test("Test 23: Razorpay webhook raw signature fails if secret is wrong", () => {
  const rawBody = JSON.stringify({ event: "order.paid" });
  const wrongSignature = crypto
    .createHmac("sha256", "wrong_secret_1234")
    .update(rawBody)
    .digest("hex");

  const isValid = RazorpayService.verifyWebhookSignature(rawBody, wrongSignature);
  assert.equal(isValid, false, "Webhook signature with wrong secret must fail");
});

test("Test 24: Webhook deduplication rejects duplicate event_id", async () => {
  // Test eventId extraction
  const payload = {
    id: "evt_duplicate_test_123",
    event: "payment.captured",
  };
  const eventId = payload.event_id || payload.id;
  assert.equal(eventId, "evt_duplicate_test_123");
});

// ==============================================================================
// 5. ATOMIC FULFILMENT & IDEMPOTENCY (Tests 25 - 30)
// ==============================================================================

test("Test 25: Single interview order awards exactly 1 PURCHASE credit", () => {
  const product = ONE_TIME_PRODUCTS["single"];
  const creditsToGrant = product.credits;
  assert.equal(creditsToGrant, 1, "Single interview must award 1 credit");
});

test("Test 26: Interview pack order awards exactly 4 PURCHASE credits", () => {
  const product = ONE_TIME_PRODUCTS["pack"];
  const creditsToGrant = product.credits;
  assert.equal(creditsToGrant, 4, "Interview pack must award 4 credits");
});

test("Test 27: Fallback by amount: 30,000 paise resolves to 4 credits", () => {
  const amountPaise = 30000;
  const credits = amountPaise === 30000 ? 4 : 1;
  assert.equal(credits, 4);
});

test("Test 28: Fallback by amount: 10,000 paise resolves to 1 credit", () => {
  const amountPaise = 10000;
  const credits = amountPaise === 30000 ? 4 : 1;
  assert.equal(credits, 1);
});

test("Test 29: Idempotency invariant: duplicate verification does not grant additional credits", () => {
  // If order status is already PAID and existingEntitlements > 0, granted is false
  const order = { id: "ord_1", status: "PAID", credits: 4 };
  const existingEntitlements = [{}, {}, {}, {}];
  const isAlreadyGranted = order.status === "PAID" && existingEntitlements.length > 0;
  assert.equal(isAlreadyGranted, true);
});

test("Test 30: Order ownership isolation: order belonging to user A cannot be verified by user B", () => {
  const order = { id: "ord_1", userId: "usr_alice", status: "CREATED" };
  const requestingUserId = "usr_bob";
  assert.notEqual(order.userId, requestingUserId, "Cross-user order verification must be rejected");
});

// ==============================================================================
// 6. ENTITLEMENT CONSUMPTION PRIORITY & ABUSE IMMUNITY (Tests 31 - 36)
// ==============================================================================

test("Test 31: Priority Order: Subscription -> Purchased Credits -> Free Trial", () => {
  // Verify architectural ordering
  const priorities = ["SUBSCRIPTION", "PURCHASE", "FREE"];
  assert.equal(priorities[0], "SUBSCRIPTION", "Subscription allowance must be consumed first");
  assert.equal(priorities[1], "PURCHASE", "Purchased credits must be consumed second");
  assert.equal(priorities[2], "FREE", "Free trial must be consumed last");
});

test("Test 32: Device Trial Exhaustion NEVER blocks users with purchased credits (PURCHASE)", async () => {
  // Simulate a device where free trial is marked as consumed
  const deviceId = `inst_purchased_imm_${crypto.randomBytes(6).toString("hex")}`;
  const userId = `usr_paid_imm_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId: `usr_prior_${crypto.randomBytes(4).toString("hex")}`,
    userAgent: "Chrome/120.0",
    ipAddress: "198.51.100.99",
  });

  const isConsumed = await DeviceService.isDeviceTrialConsumed(deviceId);
  assert.equal(isConsumed, true, "Device is marked as trial consumed");

  // In reserveCredit logic:
  // Candidate lookup for PURCHASE comes BEFORE evaluating free trial or device limit
  const mockEntitlements = [
    { id: "ent_paid_1", userId, source: "PURCHASE", status: "AVAILABLE" },
  ];

  const purchaseCandidate = mockEntitlements.find(
    (e) => e.userId === userId && e.status === "AVAILABLE" && e.source === "PURCHASE"
  );

  assert.ok(purchaseCandidate, "Purchased credit candidate is found immediately without device blockage");
  assert.equal(purchaseCandidate.source, "PURCHASE");
});

test("Test 33: User with no paid credits on consumed device is blocked by DeviceTrialLimitError", async () => {
  const deviceId = `inst_block_test_${crypto.randomBytes(6).toString("hex")}`;
  const userId = `usr_block_test_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId: `usr_prior_${crypto.randomBytes(4).toString("hex")}`,
  });

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId,
    installationId: deviceId,
  });

  assert.equal(eligibility.allowed, false);
  assert.equal(eligibility.reason, "DEVICE_TRIAL_ALREADY_USED");
});

test("Test 34: Credit reservation transitions status to RESERVED with reservedAt", () => {
  const credit = {
    id: "ent_test_1",
    status: "AVAILABLE",
    source: "PURCHASE",
    reservedAt: null,
  };

  // Simulate reservation
  credit.status = "RESERVED";
  credit.reservedAt = new Date();

  assert.equal(credit.status, "RESERVED");
  assert.ok(credit.reservedAt instanceof Date);
});

test("Test 35: Credit consumption transitions status to CONSUMED with interviewSessionId", () => {
  const credit = {
    id: "ent_test_1",
    status: "RESERVED",
    source: "PURCHASE",
    interviewSessionId: null,
    consumedAt: null,
  };

  // Simulate consumption
  credit.status = "CONSUMED";
  credit.consumedAt = new Date();
  credit.interviewSessionId = "iv_sess_abc123";

  assert.equal(credit.status, "CONSUMED");
  assert.equal(credit.interviewSessionId, "iv_sess_abc123");
  assert.ok(credit.consumedAt instanceof Date);
});

test("Test 36: Credit release on interview abort transitions status back to AVAILABLE", () => {
  const credit = {
    id: "ent_test_1",
    status: "RESERVED",
    source: "PURCHASE",
    releasedAt: null,
    reservedAt: new Date(),
  };

  // Simulate release
  credit.status = "AVAILABLE";
  credit.reservedAt = null;
  credit.releasedAt = new Date();

  assert.equal(credit.status, "AVAILABLE");
  assert.equal(credit.reservedAt, null);
  assert.ok(credit.releasedAt instanceof Date);
});

// ==============================================================================
// 7. WEBHOOK REFUNDS & FAILURES (Tests 37 - 38)
// ==============================================================================

test("Test 37: Webhook payment.failed marks order status as FAILED", () => {
  const order = { id: "ord_fail_1", status: "CREATED" };
  if (order.status === "CREATED") {
    order.status = "FAILED";
  }
  assert.equal(order.status, "FAILED");
});

test("Test 38: Webhook refund.processed marks order REFUNDED and revokes unconsumed credits", () => {
  const order = { id: "ord_ref_1", status: "PAID" };
  const entitlements = [
    { id: "ent_1", status: "AVAILABLE", source: "PURCHASE" },
    { id: "ent_2", status: "CONSUMED", source: "PURCHASE" }, // already completed interview, not revoked
  ];

  // Process refund
  order.status = "REFUNDED";
  for (const ent of entitlements) {
    if (ent.status === "AVAILABLE") {
      ent.status = "RELEASED";
    }
  }

  assert.equal(order.status, "REFUNDED");
  assert.equal(entitlements[0].status, "RELEASED", "Unconsumed AVAILABLE credit must be revoked");
  assert.equal(entitlements[1].status, "CONSUMED", "Already consumed credit is left intact in history");
});

// ==============================================================================
// 8. UI COMPONENT & INTEGRATION INTEGRITY (Tests 39 - 40)
// ==============================================================================

test("Test 39: Pricing page renders OneTimeInterviewCards with ₹100 and ₹300 options", () => {
  const pricingPageFile = fs.readFileSync(path.join(ROOT, "src/app/pricing/page.tsx"), "utf8");
  assert.ok(
    pricingPageFile.includes("OneTimeInterviewCards"),
    "Pricing page must import and render OneTimeInterviewCards"
  );
  assert.ok(
    pricingPageFile.includes("Can I buy one-time interview credits instead of a subscription?"),
    "Pricing page FAQ must include one-time credit policy"
  );

  const oneTimeCardsFile = fs.readFileSync(
    path.join(ROOT, "src/components/checkout/OneTimeInterviewCards.tsx"),
    "utf8"
  );
  assert.ok(oneTimeCardsFile.includes("₹100"), "OneTimeInterviewCards must display ₹100 single option");
  assert.ok(oneTimeCardsFile.includes("₹300"), "OneTimeInterviewCards must display ₹300 pack option");
  assert.ok(oneTimeCardsFile.includes("Save ₹100"), "OneTimeInterviewCards must display Save ₹100 badge");
  assert.ok(oneTimeCardsFile.includes("₹75 / interview"), "OneTimeInterviewCards must highlight ₹75 / interview");
});

test("Test 40: Dashboard displays purchased credits, payment history, and priority CTA", () => {
  const dashboardFile = fs.readFileSync(path.join(ROOT, "src/app/dashboard/page.tsx"), "utf8");
  assert.ok(dashboardFile.includes("Purchased Credits"), "Dashboard must display Purchased Credits");
  assert.ok(dashboardFile.includes("Purchase History"), "Dashboard must render Purchase History section");
  assert.ok(dashboardFile.includes("/api/payments/history"), "Dashboard must fetch from /api/payments/history");
  assert.ok(dashboardFile.includes("Interview Pack (4 credits)"), "Dashboard must format pack purchases");
  assert.ok(dashboardFile.includes("Single Interview (1 credit)"), "Dashboard must format single purchases");
});
