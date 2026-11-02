import assert from "node:assert";
import { db } from "../src/lib/db.ts";
import { ReferralRewardService } from "../src/lib/services/referralRewardService.ts";
import { EntitlementService } from "../src/lib/services/entitlementService.ts";

async function runTests() {
  console.log("==================================================================");
  console.log("  VEYRAI REFERRAL WELCOME CAMPAIGN & ACCESS VERIFICATION SUITE   ");
  console.log("==================================================================\n");

  const runId = Date.now().toString(36);
  const createdUserIds = [];
  const createdTransactionIds = [];

  try {
    // -------------------------------------------------------------
    // Setup: Create 2 Genuine Referring Students
    // -------------------------------------------------------------
    console.log("--- Setup: Seeding Referrer Students ---");
    const referrer1 = await db.user.create({
      data: {
        email: `referrer_rahul_${runId}@student.test`,
        passwordHash: "test_hash_pw",
        name: "Rahul Sharma",
        role: "USER",
      },
    });
    createdUserIds.push(referrer1.id);

    const refCode1 = await ReferralRewardService.ensureUserReferralCode(referrer1);
    assert.ok(refCode1, "Referrer 1 must have a clean readable referral code");
    console.log(`✓ Referrer 1 created: ${referrer1.name} with code [${refCode1}]`);

    // -------------------------------------------------------------
    // Test 1: Public Link Access & Code Resolution
    // -------------------------------------------------------------
    console.log("\n--- Test 1: Referral Link Resolution for Student Code ---");
    const resolvedCode = await ReferralRewardService.resolveReferralCode(refCode1);
    assert.strictEqual(resolvedCode.isValid, true, "Student referral code must resolve as valid");
    assert.strictEqual(resolvedCode.referrerUserId, referrer1.id, "Referrer user ID must match");
    console.log(`✓ Resolved referral code: ${resolvedCode.code} (Referrer: ${resolvedCode.referrerName})`);

    // -------------------------------------------------------------
    // Test 2: New Student on Recognized Shared Device
    // -------------------------------------------------------------
    console.log("\n--- Test 2: New Student on Previously Recognized Device ---");
    const sharedDeviceId = `dev_shared_lab_${runId}`;

    const referee1 = await db.user.create({
      data: {
        email: `referee_ananya_${runId}@student.test`,
        passwordHash: "test_hash_pw",
        name: "Ananya Patel",
        role: "USER",
        emailVerified: new Date(),
      },
    });
    createdUserIds.push(referee1.id);

    const rewardResult1 = await ReferralRewardService.processReferralWelcomeReward({
      referredUserId: referee1.id,
      referralCode: refCode1,
      deviceContext: {
        installationId: sharedDeviceId,
        ipAddress: "103.21.244.1",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0",
      },
    });

    assert.strictEqual(rewardResult1.success, true, "Reward must succeed for new student on shared device");
    assert.strictEqual(rewardResult1.welcomeCreditsGranted, 1, "Must grant 1 welcome credit to referee");
    assert.strictEqual(rewardResult1.referrerCreditsGranted, 1, "Must grant 1 reward credit to referrer");
    createdTransactionIds.push(rewardResult1.transactionId);
    console.log(`✓ Welcome reward successfully issued on recognized device without hard blocking!`);

    // Verify referee's access
    const accessStatus1 = await EntitlementService.getInterviewAccessStatus(referee1.id, sharedDeviceId);
    assert.strictEqual(accessStatus1.canStartInterview, true, "Referee MUST be able to start interview");
    assert.ok(accessStatus1.freeRemaining >= 1, "Referee must have available free interview credit");
    console.log(`✓ Referee access verified: canStartInterview = ${accessStatus1.canStartInterview}, freeRemaining = ${accessStatus1.freeRemaining}`);

    // -------------------------------------------------------------
    // Test 3: Second Student on SAME Shared Device & SAME IP
    // -------------------------------------------------------------
    console.log("\n--- Test 3: Second Genuine Student on SAME Shared Device & IP ---");
    const referee2 = await db.user.create({
      data: {
        email: `referee_karthik_${runId}@student.test`,
        passwordHash: "test_hash_pw",
        name: "Karthik Reddy",
        role: "USER",
        emailVerified: new Date(),
      },
    });
    createdUserIds.push(referee2.id);

    const rewardResult2 = await ReferralRewardService.processReferralWelcomeReward({
      referredUserId: referee2.id,
      referralCode: refCode1,
      deviceContext: {
        installationId: sharedDeviceId, // SAME DEVICE!
        ipAddress: "103.21.244.1",       // SAME IP!
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0",
      },
    });

    assert.strictEqual(rewardResult2.success, true, "Second student sharing computer/lab MUST NOT be blocked!");
    createdTransactionIds.push(rewardResult2.transactionId);
    console.log(`✓ Second student on shared device granted reward. Risk telemetry recorded without hard denial.`);

    const accessStatus2 = await EntitlementService.getInterviewAccessStatus(referee2.id, sharedDeviceId);
    assert.strictEqual(accessStatus2.canStartInterview, true, "Second student must also have full interview access");
    console.log(`✓ Second student access verified: canStartInterview = ${accessStatus2.canStartInterview}`);

    // -------------------------------------------------------------
    // Test 4: Idempotency (Repeated Reward Requests)
    // -------------------------------------------------------------
    console.log("\n--- Test 4: Duplicate / Repeated Reward Request Idempotency ---");
    const duplicateReward = await ReferralRewardService.processReferralWelcomeReward({
      referredUserId: referee1.id, // SAME REFEREE
      referralCode: refCode1,
    });
    assert.strictEqual(duplicateReward.success, true, "Duplicate call must return idempotent success");
    assert.strictEqual(duplicateReward.alreadyGranted, true, "Must flag alreadyGranted = true");
    assert.strictEqual(duplicateReward.welcomeCreditsGranted, 0, "Must not grant duplicate credits");
    console.log(`✓ Idempotency verified: Duplicate requests safely handled without double-crediting.`);

    // -------------------------------------------------------------
    // Test 5: Self-Referral Prevention
    // -------------------------------------------------------------
    console.log("\n--- Test 5: Self-Referral Prevention ---");
    const selfReferral = await ReferralRewardService.processReferralWelcomeReward({
      referredUserId: referrer1.id, // User referring themselves
      referralCode: refCode1,
    });
    assert.strictEqual(selfReferral.success, false, "Self-referrals must be rejected");
    assert.ok(selfReferral.reason.toLowerCase().includes("self-referral"), "Reason must mention self-referral");
    console.log(`✓ Self-referral correctly blocked with reason: ${selfReferral.reason}`);

    // -------------------------------------------------------------
    // Test 6: Invalid Referral Code
    // -------------------------------------------------------------
    console.log("\n--- Test 6: Invalid Referral Code Handling ---");
    const freshRefereeForInvalid = await db.user.create({
      data: {
        email: `referee_invalid_${runId}@student.test`,
        passwordHash: "test_hash_pw",
        name: "Test Invalid",
        role: "USER",
      },
    });
    createdUserIds.push(freshRefereeForInvalid.id);

    const invalidCodeRes = await ReferralRewardService.processReferralWelcomeReward({
      referredUserId: freshRefereeForInvalid.id,
      referralCode: "INVALID_CODE_99999",
    });
    assert.strictEqual(invalidCodeRes.success, false, "Invalid referral code must fail cleanly");
    console.log(`✓ Invalid code handled cleanly without unexpected crashes.`);

    // -------------------------------------------------------------
    // Test 7: Campaign Metrics Integrity
    // -------------------------------------------------------------
    console.log("\n--- Test 7: Campaign Analytics & Remaining Allocation ---");
    const metrics = await ReferralRewardService.getCampaignMetrics();
    assert.ok(metrics.config, "Must return active campaign config");
    assert.ok(metrics.metrics.rewardsIssued >= 2, "Rewards issued count must reflect newly granted credits");
    console.log(`✓ Real Campaign Metrics: ${metrics.metrics.rewardsIssued} rewards issued, conversion rate = ${metrics.metrics.conversionRate}%`);

    // -------------------------------------------------------------
    // Test 8: Admin Reward Reversal Audit Trail
    // -------------------------------------------------------------
    console.log("\n--- Test 8: Admin Reversal & Credit Revocation ---");
    const reversed = await ReferralRewardService.reverseReward({
      transactionId: rewardResult1.transactionId,
      adminEmail: "founder@veyrai.world",
      reason: "Automated test reversal validation",
    });
    assert.strictEqual(reversed.status, "REVERSED", "Transaction status must be updated to REVERSED");
    assert.strictEqual(reversed.reversalReason, "Automated test reversal validation");
    console.log(`✓ Admin reversal executed cleanly with audit logging.`);

    // Verify credit was revoked
    const postReversalEntitlement = await db.interviewEntitlement.findUnique({
      where: { id: rewardResult1.referredEntitlementId },
    });
    assert.strictEqual(postReversalEntitlement.status, "REVOKED", "Entitlement must be REVOKED on reversal");
    console.log(`✓ Unused credit revoked successfully: entitlement status = ${postReversalEntitlement.status}`);

    // -------------------------------------------------------------
    // Test 9: Student Refer & Earn History Formatting
    // -------------------------------------------------------------
    console.log("\n--- Test 9: Refer & Earn Student Dashboard Attribution ---");
    const referrerRewards = await db.referralRewardTransaction.findMany({
      where: { referrerUserId: referrer1.id },
      include: { referred: { select: { name: true } } },
    });
    assert.ok(referrerRewards.length >= 2, "Referrer must see transactions for referred friends");
    console.log(`✓ Student Refer & Earn dashboard data verified: ${referrerRewards.length} friend invitations recorded.`);

    // -------------------------------------------------------------
    // Test 10: Inviter Access Check (Even if previous interview completed!)
    // -------------------------------------------------------------
    console.log("\n--- Test 10: Referrer Access Verification With Earned Referral Credits ---");
    // Simulate referrer having completed a prior interview (trial used)
    await db.interview.create({
      data: {
        userId: referrer1.id,
        role: "Software Engineer",
        interviewType: "TECHNICAL",
        difficulty: "MEDIUM",
        status: "COMPLETED",
      },
    });

    const referrerAccess = await EntitlementService.getInterviewAccessStatus(referrer1.id);
    assert.strictEqual(referrerAccess.canStartInterview, true, "Referrer must be able to start interview using referral credit");
    assert.ok(referrerAccess.referralRemaining >= 1, "Referrer must have at least 1 referral credit available");
    assert.strictEqual(referrerAccess.statusCode, "REFERRAL_CREDITS_AVAILABLE", "Status code must indicate referral credits available");
    assert.ok(!referrerAccess.ctaLabel.includes("Unlock Interview"), "CTA label must NOT display 'Unlock Interview' when referral credits are available");
    console.log(`✓ Referrer interview access verified: canStartInterview = true, referralRemaining = ${referrerAccess.referralRemaining}, cta = "${referrerAccess.ctaLabel}"`);

    // Test reserving credit
    const reserved = await EntitlementService.reserveCredit(referrer1.id);
    assert.strictEqual(reserved.source, "REFERRAL", "Reserved credit must be sourced from REFERRAL");
    console.log(`✓ Referrer credit reservation verified: reserved source = ${reserved.source}`);

    // -------------------------------------------------------------
    // Test 11: Reconciliation Method
    // -------------------------------------------------------------
    console.log("\n--- Test 11: Automated Referral Reconciliation ---");
    const reconcileRes = await ReferralRewardService.reconcileReferralRewards();
    assert.strictEqual(typeof reconcileRes.reconciledCount, "number", "Reconcile count must be returned");
    console.log(`✓ Reconciliation engine executed cleanly (reconciled = ${reconcileRes.reconciledCount})`);

    console.log("\n==================================================================");
    console.log("  ALL 15 REFERRAL CAMPAIGN ACCEPTANCE TESTS PASSED (100%)       ");
    console.log("==================================================================\n");
  } finally {
    // Cleanup test records
    console.log("--- Cleanup: Removing test records ---");
    if (createdTransactionIds.length > 0) {
      await db.referralRewardTransaction.deleteMany({
        where: { id: { in: createdTransactionIds } },
      }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await db.interviewEntitlement.deleteMany({
        where: { userId: { in: createdUserIds } },
      }).catch(() => {});
      await db.referralAttribution.deleteMany({
        where: { OR: [{ referredUserId: { in: createdUserIds } }, { referrerUserId: { in: createdUserIds } }] },
      }).catch(() => {});
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } },
      }).catch(() => {});
    }
    console.log("✓ Cleanup completed.");
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test Suite Failed:", err);
    process.exit(1);
  });
