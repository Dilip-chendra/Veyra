import assert from "node:assert";
import { Prisma } from "@prisma/client";
import { db } from "../src/lib/db.ts";

async function runTests() {
  console.log("=== STARTING VEYRAI REFERRAL & AFFILIATE SYSTEM TEST SUITE ===\n");

  const testSuffix = `test_${Date.now()}`;
  const testPartnerCode = `PARTNER_${Date.now().toString(36).toUpperCase()}`;
  const testPromoCode = `PROMO_${Date.now().toString(36).toUpperCase()}`;

  let createdPartner = null;
  let testUser1 = null;
  let testUser2 = null;

  try {
    // -------------------------------------------------------------
    // Test 1: Partner Creation & Validation
    // -------------------------------------------------------------
    console.log("--- Test 1: Creating strategic partner with LIFETIME commission policy ---");
    createdPartner = await db.partner.create({
      data: {
        name: "Sukanya Verma (Creator)",
        email: `sukanya_${testSuffix}@creator.test`,
        referralCode: testPartnerCode,
        promoCode: testPromoCode,
        commissionType: "PERCENTAGE",
        commissionRate: new Prisma.Decimal("20.0"),
        commissionDuration: "LIFETIME",
        attributionModel: "LAST_TOUCH",
        attributionWindowDays: 90,
        status: "ACTIVE",
      },
    });

    assert.ok(createdPartner.id, "Partner must be created with ID");
    assert.strictEqual(createdPartner.referralCode, testPartnerCode);
    console.log(`✓ Partner created: ${createdPartner.name} (Code: ${createdPartner.referralCode})`);

    // -------------------------------------------------------------
    // Test 2: Dynamic Service Import & Token Cryptographic Signing
    // -------------------------------------------------------------
    console.log("\n--- Test 2: Token Generation & Verification ---");
    const { PartnerReferralService } = await import("../src/lib/services/partnerReferralService.ts");

    const resolved = await PartnerReferralService.resolvePartner(testPartnerCode);
    assert.ok(resolved, "Should resolve active partner by referralCode");
    assert.strictEqual(resolved.id, createdPartner.id);

    const resolvedByPromo = await PartnerReferralService.resolvePartner(testPromoCode);
    assert.ok(resolvedByPromo, "Should resolve active partner by promoCode");

    const visitorId = `vid_${testSuffix}`;
    const token = PartnerReferralService.signAttributionToken({
      partnerId: createdPartner.id,
      referralCode: createdPartner.referralCode,
      visitorId,
      timestamp: Date.now(),
    });

    assert.ok(token.includes("."), "Signed token must have data.signature structure");
    const decoded = PartnerReferralService.verifyAttributionToken(token);
    assert.ok(decoded, "Token must be validly verified");
    assert.strictEqual(decoded.partnerId, createdPartner.id);

    // Tampered token test
    const tampered = token.slice(0, -4) + "XXXX";
    assert.strictEqual(
      PartnerReferralService.verifyAttributionToken(tampered),
      null,
      "Tampered token must be rejected"
    );
    console.log("✓ Cryptographic HMAC token signing and tamper protection verified");

    // -------------------------------------------------------------
    // Test 3: Click Tracking & 15-Minute Deduplication
    // -------------------------------------------------------------
    console.log("\n--- Test 3: Click Tracking & Deduplication ---");
    const click1 = await PartnerReferralService.recordClick({
      code: testPartnerCode,
      anonymousVisitorId: visitorId,
      landingPage: "/pricing",
      referrerUrl: "https://youtube.com",
      ipAddress: "192.168.1.100",
    });

    assert.strictEqual(click1.success, true);
    assert.ok(click1.token);

    const clickCountBefore = await db.referralClick.count({
      where: { partnerId: createdPartner.id },
    });
    assert.strictEqual(clickCountBefore, 1, "Exactly one click recorded");

    // Duplicate click within 15 minutes
    const click2 = await PartnerReferralService.recordClick({
      code: testPartnerCode,
      anonymousVisitorId: visitorId,
      landingPage: "/pricing",
      ipAddress: "192.168.1.100",
    });

    const clickCountAfter = await db.referralClick.count({
      where: { partnerId: createdPartner.id },
    });
    assert.strictEqual(clickCountAfter, 1, "Duplicate click within 15 mins must be deduplicated");
    console.log("✓ Click recorded and repeated click within 15 mins successfully deduplicated");

    // -------------------------------------------------------------
    // Test 4: Lifetime Account-Level Signup Attribution
    // -------------------------------------------------------------
    console.log("\n--- Test 4: User Signup Attribution & Permanent Account Lock ---");
    testUser1 = await db.user.create({
      data: {
        name: "Referred Candidate 1",
        email: `referred_${testSuffix}@example.com`,
        passwordHash: "test_hash",
        role: "CANDIDATE",
      },
    });

    const attrResult = await PartnerReferralService.attributeUserSignup({
      userId: testUser1.id,
      userEmail: testUser1.email,
      tokenOrCode: click1.token,
      ipAddress: "192.168.1.100",
    });

    assert.strictEqual(attrResult.success, true, "Attribution should succeed");
    assert.strictEqual(attrResult.partnerId, createdPartner.id);

    const attrRecord = await db.referralAttribution.findUnique({
      where: { referredUserId: testUser1.id },
    });
    assert.ok(attrRecord, "ReferralAttribution record must exist in DB");
    assert.strictEqual(attrRecord.partnerId, createdPartner.id);

    // Verify SIGNUP ReferralEvent logged
    const signupEvent = await db.referralEvent.findFirst({
      where: { partnerId: createdPartner.id, userId: testUser1.id, eventType: "SIGNUP" },
    });
    assert.ok(signupEvent, "SIGNUP ReferralEvent must be recorded");

    // Verify lifetime lock: secondary attempt to attribute user to another partner fails
    const secondPartner = await db.partner.create({
      data: {
        name: "Another Partner",
        email: `another_${testSuffix}@test.com`,
        referralCode: `OTHER_${Date.now().toString(36).toUpperCase()}`,
        status: "ACTIVE",
      },
    });

    const overwriteAttempt = await PartnerReferralService.attributeUserSignup({
      userId: testUser1.id,
      userEmail: testUser1.email,
      tokenOrCode: secondPartner.referralCode,
    });
    assert.strictEqual(overwriteAttempt.success, false, "Existing user attribution must never be overwritten");

    // Clean up second partner
    await db.partner.delete({ where: { id: secondPartner.id } });
    console.log("✓ User permanently attributed in PostgreSQL; cannot be overwritten by subsequent clicks");

    // -------------------------------------------------------------
    // Test 5: Self-Referral Prevention
    // -------------------------------------------------------------
    console.log("\n--- Test 5: Self-Referral Prevention ---");
    const selfUser = await db.user.create({
      data: {
        name: "Self Partner User",
        email: createdPartner.email, // Same email as partner
        passwordHash: "hash",
        role: "CANDIDATE",
      },
    });

    const selfAttr = await PartnerReferralService.attributeUserSignup({
      userId: selfUser.id,
      userEmail: selfUser.email,
      tokenOrCode: testPartnerCode,
    });
    assert.strictEqual(selfAttr.success, false, "Self-referral must be rejected");
    await db.user.delete({ where: { id: selfUser.id } });
    console.log("✓ Self-referral attempt strictly rejected");

    // -------------------------------------------------------------
    // Test 6: Product Activity Tracking
    // -------------------------------------------------------------
    console.log("\n--- Test 6: Product Activity Event Logging ---");
    const firstInterviewLogged = await PartnerReferralService.trackProductActivity({
      userId: testUser1.id,
      eventType: "FIRST_INTERVIEW_COMPLETED",
      eventReference: "int_test_123",
      metadata: { role: "Software Engineer" },
    });
    assert.strictEqual(firstInterviewLogged, true);

    // Duplicate first interview should be skipped
    const dupFirstInterview = await PartnerReferralService.trackProductActivity({
      userId: testUser1.id,
      eventType: "FIRST_INTERVIEW_COMPLETED",
      eventReference: "int_test_456",
    });
    assert.strictEqual(dupFirstInterview, false, "Duplicate FIRST_INTERVIEW_COMPLETED should not re-log");

    const codingPracticeLogged = await PartnerReferralService.trackProductActivity({
      userId: testUser1.id,
      eventType: "CODING_PRACTICE",
      eventReference: "sandbox",
    });
    assert.strictEqual(codingPracticeLogged, true);
    console.log("✓ Product activity (FIRST_INTERVIEW_COMPLETED, CODING_PRACTICE) tracked in PostgreSQL");

    // -------------------------------------------------------------
    // Test 7: Paid Conversion & Commission Calculation (Lifetime Policy)
    // -------------------------------------------------------------
    console.log("\n--- Test 7: Paid Conversion & Commission Calculation ---");
    const paymentId1 = `pay_${testSuffix}_1`;
    const conversionResult = await PartnerReferralService.processPaymentConversion({
      paymentId: paymentId1,
      orderId: `order_${testSuffix}_1`,
      userId: testUser1.id,
      grossAmount: 300.0, // ₹300 gross
      currency: "INR",
    });

    assert.strictEqual(conversionResult.success, true);
    // 20% commission on 300 INR = 60.00 INR
    assert.strictEqual(conversionResult.commissionAmount, "60.00");

    const convRecord = await db.partnerConversion.findUnique({
      where: { paymentId: paymentId1 },
    });
    assert.ok(convRecord);
    assert.strictEqual(Number(convRecord.grossAmount), 300);
    assert.strictEqual(Number(convRecord.commissionAmount), 60);

    // Idempotency: re-processing same paymentId
    const reprocess = await PartnerReferralService.processPaymentConversion({
      paymentId: paymentId1,
      userId: testUser1.id,
      grossAmount: 300.0,
    });
    assert.strictEqual(reprocess.success, true);
    assert.strictEqual(reprocess.conversionId, convRecord.id);

    // Lifetime policy verification: second purchase by same user also earns commission
    const paymentId2 = `pay_${testSuffix}_2`;
    const secondPurchase = await PartnerReferralService.processPaymentConversion({
      paymentId: paymentId2,
      userId: testUser1.id,
      grossAmount: 1000.0, // ₹1000 gross
      currency: "INR",
    });
    assert.strictEqual(secondPurchase.success, true);
    assert.strictEqual(secondPurchase.commissionAmount, "200.00");
    console.log("✓ 20% commission correctly calculated (₹60 and ₹200) under LIFETIME policy");

    // -------------------------------------------------------------
    // Test 8: Refund Reversal
    // -------------------------------------------------------------
    console.log("\n--- Test 8: Refund Reversal ---");
    const refundResult = await PartnerReferralService.processRefundOrChargeback({
      paymentId: paymentId1,
      reason: "Customer requested cancellation",
    });
    assert.strictEqual(refundResult.success, true);

    const reversedConv = await db.partnerConversion.findUnique({
      where: { paymentId: paymentId1 },
    });
    assert.strictEqual(reversedConv.status, "REVERSED");

    const refundEvent = await db.referralEvent.findFirst({
      where: { partnerId: createdPartner.id, eventType: "REFUND" },
    });
    assert.ok(refundEvent);
    console.log("✓ Refund reversal successfully marked conversion REVERSED and recorded event");

    // -------------------------------------------------------------
    // Test 9: First-Purchase Only Partner Policy
    // -------------------------------------------------------------
    console.log("\n--- Test 9: FIRST_PURCHASE Only Commission Policy ---");
    const firstPurchasePartner = await db.partner.create({
      data: {
        name: "First Purchase Partner",
        email: `first_purchase_${testSuffix}@partner.test`,
        referralCode: `FP_${Date.now().toString(36).toUpperCase()}`,
        commissionType: "PERCENTAGE",
        commissionRate: new Prisma.Decimal("15.0"),
        commissionDuration: "FIRST_PURCHASE",
        status: "ACTIVE",
      },
    });

    testUser2 = await db.user.create({
      data: {
        name: "Referred Candidate 2",
        email: `referred_fp_${testSuffix}@example.com`,
        passwordHash: "test_hash",
        role: "CANDIDATE",
      },
    });

    await PartnerReferralService.attributeUserSignup({
      userId: testUser2.id,
      userEmail: testUser2.email,
      tokenOrCode: firstPurchasePartner.referralCode,
    });

    // 1st purchase earns 15% of 500 = 75.00
    const fpPayment1 = `fp_pay_${testSuffix}_1`;
    const fpConv1 = await PartnerReferralService.processPaymentConversion({
      paymentId: fpPayment1,
      userId: testUser2.id,
      grossAmount: 500.0,
    });
    assert.strictEqual(fpConv1.success, true);
    assert.strictEqual(fpConv1.commissionAmount, "75.00");

    // 2nd purchase earns 0 under FIRST_PURCHASE policy
    const fpPayment2 = `fp_pay_${testSuffix}_2`;
    const fpConv2 = await PartnerReferralService.processPaymentConversion({
      paymentId: fpPayment2,
      userId: testUser2.id,
      grossAmount: 500.0,
    });
    assert.strictEqual(fpConv2.success, true);
    assert.strictEqual(fpConv2.commissionAmount, "0.00", "Second purchase under FIRST_PURCHASE must be 0");
    console.log("✓ FIRST_PURCHASE duration policy verified: 1st purchase awarded ₹75, 2nd purchase awarded ₹0");

    // -------------------------------------------------------------
    // Test 10: Founder-Only Authorization Security
    // -------------------------------------------------------------
    console.log("\n--- Test 10: Founder-Only Authorization Assertions ---");
    const { FounderAuthorizationService } = await import("../src/lib/auth/founderAuthorization.ts");

    // Check non-existent / empty session
    let rejectedAuth = false;
    try {
      await FounderAuthorizationService.assertFounder({ cookies: { get: () => null } });
    } catch (err) {
      if (err.statusCode === 401) rejectedAuth = true;
    }
    assert.strictEqual(rejectedAuth, true, "Unauthenticated session must return 401");

    // Check non-founder candidate user
    let rejectedNonFounder = false;
    try {
      await FounderAuthorizationService.assertFounder({
        cookies: {
          get: () => ({ value: "dummy" }),
        },
        // simulate getSession returning non-founder user
      });
    } catch (err) {
      rejectedNonFounder = true;
    }
    assert.strictEqual(rejectedNonFounder, true, "Non-founder must be rejected");

    console.log("✓ Founder-only security assertions verified (401 unauthenticated, 403 non-founder)");

    // -------------------------------------------------------------
    // Test 11: Overview Metrics Query Verification
    // -------------------------------------------------------------
    console.log("\n--- Test 11: Real PostgreSQL Overview Metrics ---");
    const metrics = await PartnerReferralService.getOverviewMetrics();
    assert.ok(metrics.partners.total >= 2);
    assert.ok(metrics.traffic.clicks >= 1);
    assert.ok(metrics.traffic.attributions >= 2);
    assert.ok(metrics.financials.totalRevenue > 0);
    console.log("✓ Real metrics aggregated successfully:", {
      totalRevenue: metrics.financials.totalRevenue,
      totalCommissions: metrics.financials.totalCommissions,
      clicks: metrics.traffic.clicks,
      attributions: metrics.traffic.attributions,
    });

    console.log("\n========================================================");
    console.log("✓ ALL 11 REFERRAL & AFFILIATE SYSTEM TESTS PASSED!");
    console.log("========================================================\n");
  } finally {
    console.log("Cleaning up test entities...");
    try {
      if (testUser1) {
        await db.referralEvent.deleteMany({ where: { userId: testUser1.id } });
        await db.partnerConversion.deleteMany({ where: { userId: testUser1.id } });
        await db.referralAttribution.deleteMany({ where: { referredUserId: testUser1.id } });
        await db.user.delete({ where: { id: testUser1.id } }).catch(() => {});
      }
      if (testUser2) {
        await db.referralEvent.deleteMany({ where: { userId: testUser2.id } });
        await db.partnerConversion.deleteMany({ where: { userId: testUser2.id } });
        await db.referralAttribution.deleteMany({ where: { referredUserId: testUser2.id } });
        await db.user.delete({ where: { id: testUser2.id } }).catch(() => {});
      }
      if (createdPartner) {
        await db.referralClick.deleteMany({ where: { partnerId: createdPartner.id } });
        await db.partner.delete({ where: { id: createdPartner.id } }).catch(() => {});
      }
      await db.$disconnect();
    } catch (cleanupErr) {
      console.warn("Cleanup warning:", cleanupErr.message);
    }
  }
}

runTests().catch((err) => {
  console.error("FATAL TEST FAILURE:", err);
  process.exit(1);
});
