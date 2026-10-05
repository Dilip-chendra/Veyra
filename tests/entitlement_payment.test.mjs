import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  EntitlementService,
  PaymentRequiredError,
  INITIAL_FREE_CREDITS,
  PRICE_PER_INTERVIEW_PAISE,
  PRICE_PER_INTERVIEW_INR,
  PAYMENT_CURRENCY,
} from "../src/lib/services/entitlementService.ts";
import { RazorpayService } from "../src/lib/services/razorpayService.ts";
import { GET as getEntitlementsHandler } from "../src/app/api/billing/entitlements/route.ts";
import { POST as createOrderHandler } from "../src/app/api/payments/create-order/route.ts";
import { POST as verifyPaymentHandler } from "../src/app/api/payments/verify/route.ts";
import { POST as webhookHandler } from "../src/app/api/webhooks/razorpay/route.ts";

import { db } from "../src/lib/db.ts";

const ROOT = process.cwd();

test("Interview Entitlements: Constants & Commercial Model Configuration", () => {
  assert.equal(INITIAL_FREE_CREDITS, 3, "New authenticated users must receive exactly 3 free lifetime interviews");
  assert.equal(PRICE_PER_INTERVIEW_PAISE, 9500, "1 additional interview must cost exactly 9500 paise (₹95.00 INR)");
  assert.equal(PRICE_PER_INTERVIEW_INR, 95, "Display price must be exactly ₹95 INR");
  assert.equal(PAYMENT_CURRENCY, "INR", "Billing currency must be strictly INR");
});

test("Interview Entitlements: PaymentRequiredError Structure & HTTP 402", () => {
  const error = new PaymentRequiredError("Your 3 free interviews are complete.");
  assert.equal(error.statusCode, 402, "PaymentRequiredError must define HTTP status 402");
  assert.equal(error.code, "PAYMENT_REQUIRED", "Error code must be PAYMENT_REQUIRED");
  assert.equal(error.pricePaise, 9500, "Price paise must be 9500");
  assert.equal(error.priceInr, 95, "Price INR must be 95");
  assert.equal(error.currency, "INR", "Currency must be INR");
});

test("Interview Entitlements: Prisma Schema Integrity", () => {
  const schemaContent = fs.readFileSync(path.join(ROOT, "prisma/schema.prisma"), "utf-8");

  assert.ok(schemaContent.includes("model InterviewEntitlement"), "InterviewEntitlement model must exist in Prisma schema");
  assert.ok(schemaContent.includes("model PaymentOrder"), "PaymentOrder model must exist in Prisma schema");
  assert.ok(schemaContent.includes("model PaymentWebhookEvent"), "PaymentWebhookEvent model must exist in Prisma schema");
  assert.match(schemaContent, /entitlements\s+InterviewEntitlement\[\]/, "User must have relation to InterviewEntitlement");
  assert.match(schemaContent, /paymentOrders\s+PaymentOrder\[\]/, "User must have relation to PaymentOrder");
});

test("Interview Entitlements: Full Lifecycle (3 Free -> Blocked 4th -> ₹95 Purchase -> Granted -> Blocked 5th)", async () => {
  // Create an actual user row in PostgreSQL so foreign key constraints resolve cleanly
  const testUser = await db.user.create({
    data: {
      email: `test_entitlement_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`,
      passwordHash: "mock_password_hash_for_test",
      name: "Entitlement Test User",
      role: "CANDIDATE",
    },
  });
  const testUserId = testUser.id;

  try {
    // 1. Initial State: Ensure free credits seeded
    await EntitlementService.ensureInitialEntitlements(testUserId);
    const initialBalance = await EntitlementService.getEntitlements(testUserId);

    assert.equal(initialBalance.freeRemaining, 3, "User must start with exactly 3 free remaining interviews");
    assert.equal(initialBalance.paidRemaining, 0, "User must start with 0 paid interviews");
    assert.equal(initialBalance.totalRemaining, 3, "User must have 3 total available interviews");
    assert.equal(initialBalance.requiresPayment, false, "User must not require payment initially");

  // Calling ensureInitialEntitlements again should be idempotent
  await EntitlementService.ensureInitialEntitlements(testUserId);
  const idempotentBalance = await EntitlementService.getEntitlements(testUserId);
  assert.equal(idempotentBalance.totalRemaining, 3, "Idempotent ensureInitialEntitlements must not duplicate credits");

  // 2. Consume 1st interview
  const interview1 = await db.interview.create({
    data: { userId: testUserId, role: "Software Engineer", status: "SCHEDULED" },
  });
  const reserved1 = await EntitlementService.reserveCredit(testUserId);
  assert.equal(reserved1.source, "FREE", "First interview must consume FREE credit");
  await EntitlementService.consumeCredit(reserved1.id, interview1.id);

  const balanceAfter1 = await EntitlementService.getEntitlements(testUserId);
  assert.equal(balanceAfter1.freeRemaining, 2, "Must have 2 free interviews left after first consumption");
  assert.equal(balanceAfter1.requiresPayment, false);

  // 3. Consume 2nd interview
  const interview2 = await db.interview.create({
    data: { userId: testUserId, role: "Software Engineer", status: "SCHEDULED" },
  });
  const reserved2 = await EntitlementService.reserveCredit(testUserId);
  assert.equal(reserved2.source, "FREE");
  await EntitlementService.consumeCredit(reserved2.id, interview2.id);

  const balanceAfter2 = await EntitlementService.getEntitlements(testUserId);
  assert.equal(balanceAfter2.freeRemaining, 1, "Must have 1 free interview left after second consumption");
  assert.equal(balanceAfter2.requiresPayment, false);

  // 4. Consume 3rd interview (Last free interview)
  const interview3 = await db.interview.create({
    data: { userId: testUserId, role: "Software Engineer", status: "SCHEDULED" },
  });
  const reserved3 = await EntitlementService.reserveCredit(testUserId);
  assert.equal(reserved3.source, "FREE");
  await EntitlementService.consumeCredit(reserved3.id, interview3.id);

  const balanceAfter3 = await EntitlementService.getEntitlements(testUserId);
  assert.equal(balanceAfter3.freeRemaining, 0, "Must have 0 free interviews left after third consumption");
  assert.equal(balanceAfter3.totalRemaining, 0, "Must have 0 total interviews left");
  assert.equal(balanceAfter3.requiresPayment, true, "Must require payment once 3 free credits are exhausted");

  // 5. Attempt 4th interview -> MUST BE REJECTED WITH PaymentRequiredError (402)
  await assert.rejects(
    async () => {
      await EntitlementService.reserveCredit(testUserId);
    },
    (err) => {
      assert.ok(err instanceof PaymentRequiredError, "Must throw PaymentRequiredError");
      assert.equal(err.statusCode, 402, "Error status must be 402");
      assert.equal(err.code, "PAYMENT_REQUIRED", "Error code must be PAYMENT_REQUIRED");
      return true;
    },
    "4th interview must fail with 402 PAYMENT_REQUIRED when 0 credits remain"
  );

  // 6. Paid Access: Create Razorpay Order for ₹95
  const orderResult = await EntitlementService.createOrderForInterview(testUserId);
  assert.ok(orderResult.orderId.startsWith("order_"), "Razorpay order ID must be returned");
  assert.equal(orderResult.amount, 9500, "Order amount must be strictly 9500 paise (₹95.00)");
  assert.equal(orderResult.currency, "INR", "Order currency must be INR");

  // 7. Generate valid signature for payment verification
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const mockPaymentId = `pay_mock_${Date.now()}`;
  const validSignature = crypto
    .createHmac("sha256", secret)
    .update(`${orderResult.orderId}|${mockPaymentId}`)
    .digest("hex");

  // 8. Verify and grant exactly 1 interview credit
  const grantResult = await EntitlementService.verifyAndGrantCredit({
    userId: testUserId,
    razorpayOrderId: orderResult.orderId,
    razorpayPaymentId: mockPaymentId,
    razorpaySignature: validSignature,
  });

  assert.equal(grantResult.granted, true, "Must successfully grant credit on valid payment");
  assert.equal(grantResult.entitlement.source, "PURCHASE", "Granted credit source must be PURCHASE");
  assert.equal(grantResult.entitlement.status, "AVAILABLE", "Granted credit must be AVAILABLE");

  // Verify entitlement balance updated
  const balanceAfterPayment = await EntitlementService.getEntitlements(testUserId);
  assert.equal(balanceAfterPayment.freeRemaining, 0, "Free remaining is 0");
  assert.equal(balanceAfterPayment.paidRemaining, 1, "Paid remaining is exactly 1");
  assert.equal(balanceAfterPayment.totalRemaining, 1, "Total remaining is exactly 1");
  assert.equal(balanceAfterPayment.requiresPayment, false, "User has credit, requiresPayment is false");

  // Idempotent check: calling verify again with same payment must not double-grant credit
  const reGrantResult = await EntitlementService.verifyAndGrantCredit({
    userId: testUserId,
    razorpayOrderId: orderResult.orderId,
    razorpayPaymentId: mockPaymentId,
    razorpaySignature: validSignature,
  });
  assert.equal(reGrantResult.granted, false, "Must not double grant credit on duplicate verify");

  // 9. Consume the purchased 4th credit
  const interview4 = await db.interview.create({
    data: { userId: testUserId, role: "Software Engineer", status: "SCHEDULED" },
  });
  const reserved4 = await EntitlementService.reserveCredit(testUserId);
  assert.equal(reserved4.source, "PURCHASE", "Must consume the PURCHASE credit");
  await EntitlementService.consumeCredit(reserved4.id, interview4.id);

  const balanceAfter4thConsumed = await EntitlementService.getEntitlements(testUserId);
  assert.equal(balanceAfter4thConsumed.totalRemaining, 0, "Balance must return to 0 after paid credit is consumed");
  assert.equal(balanceAfter4thConsumed.requiresPayment, true, "Requires payment must be true again");

    // 10. Attempt 5th interview -> MUST BE REJECTED AGAIN WITH 402
    await assert.rejects(
      async () => {
        await EntitlementService.reserveCredit(testUserId);
      },
      (err) => {
        assert.ok(err instanceof PaymentRequiredError);
        return true;
      },
      "5th interview must fail with 402 once purchased credit is consumed"
    );
  } finally {
    await db.user.delete({ where: { id: testUserId } }).catch(() => {});
  }
});

test("Interview Entitlements: Webhook Signature Verification & Idempotency", async () => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "test_webhook_secret_key_12345";
  const mockEventId = `evt_test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload = JSON.stringify({
    event_id: mockEventId,
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_test_wh_123",
          order_id: "order_test_wh_456",
          amount: 9500,
          currency: "INR",
          status: "captured",
        },
      },
    },
  });

  const validSignature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  // Test signature verification in RazorpayService
  assert.equal(
    RazorpayService.verifyWebhookSignature(payload, validSignature, secret),
    true,
    "Valid webhook signature must verify as true"
  );

  assert.equal(
    RazorpayService.verifyWebhookSignature(payload, "invalid_sig_abc", secret),
    false,
    "Invalid webhook signature must verify as false"
  );

  // Test webhook handler endpoint
  const req = new Request("http://localhost:3000/api/webhooks/razorpay", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-razorpay-signature": validSignature,
    },
    body: payload,
  });

  // Temporarily set webhook secret if not in env
  const origSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;

  try {
    const res = await webhookHandler(req);
    assert.equal(res.status, 200, "Webhook endpoint must return 200 OK on valid signature");

    // Second delivery of duplicate eventId must return duplicate: true idempotently
    const reqDuplicate = new Request("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": validSignature,
      },
      body: payload,
    });

    const resDuplicate = await webhookHandler(reqDuplicate);
    assert.equal(resDuplicate.status, 200, "Duplicate webhook must return 200 OK");
    const jsonDuplicate = await resDuplicate.json();
    assert.equal(jsonDuplicate.duplicate, true, "Must flag duplicate webhook event");
  } finally {
    process.env.RAZORPAY_WEBHOOK_SECRET = origSecret;
  }
});

test("Interview Entitlements: API Routes Unauthorized Handling (Security)", async () => {
  // Test GET /api/billing/entitlements with no auth cookie -> HTTP 401
  const req1 = new Request("http://localhost:3000/api/billing/entitlements");
  const res1 = await getEntitlementsHandler(req1);
  assert.equal(res1.status, 401, "GET /api/billing/entitlements must require authentication");

  // Test POST /api/payments/create-order with no auth -> HTTP 401
  const req2 = new Request("http://localhost:3000/api/payments/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const res2 = await createOrderHandler(req2);
  assert.equal(res2.status, 401, "POST /api/payments/create-order must require authentication");

  // Test POST /api/payments/verify with no auth -> HTTP 401
  const req3 = new Request("http://localhost:3000/api/payments/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      razorpay_order_id: "order_123",
      razorpay_payment_id: "pay_123",
      razorpay_signature: "sig_123",
    }),
  });
  const res3 = await verifyPaymentHandler(req3);
  assert.equal(res3.status, 401, "POST /api/payments/verify must require authentication");
});

test("Interview Entitlements: UI Paywall & Pricing Components Exist", () => {
  const paywallModalPath = path.join(ROOT, "src/components/billing/InterviewPaywallModal.tsx");
  assert.ok(fs.existsSync(paywallModalPath), "InterviewPaywallModal.tsx must exist");

  const paywallContent = fs.readFileSync(paywallModalPath, "utf-8");
  assert.ok(paywallContent.includes("₹95"), "Paywall must display ₹95");
  assert.ok(paywallContent.includes("/api/payments/create-order"), "Paywall must call /api/payments/create-order");
  assert.ok(paywallContent.includes("/api/payments/verify"), "Paywall must call /api/payments/verify");

  const newInterviewPath = path.join(ROOT, "src/app/interviews/new/page.tsx");
  const newInterviewContent = fs.readFileSync(newInterviewPath, "utf-8");
  assert.ok(newInterviewContent.includes("InterviewPaywallModal"), "New interview page must import and render InterviewPaywallModal");
  assert.ok(newInterviewContent.includes("PAYMENT_REQUIRED") || newInterviewContent.includes("402"), "New interview page must handle 402 / PAYMENT_REQUIRED");
});
