import { test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db.ts";
import {
  ReviewerAccessService,
  AUTHORIZED_REVIEWER_EMAIL,
  REVIEWER_GRANT_REASON,
  REVIEWER_GRANT_DURATION_DAYS,
} from "../src/lib/services/reviewerAccessService.ts";
import { EntitlementService } from "../src/lib/services/entitlementService.ts";
import { maskEmail } from "../src/lib/auth.ts";

test("Requirement 1: Exact Authorized Email Validation", async () => {
  assert.equal(AUTHORIZED_REVIEWER_EMAIL, "nandavoice559@gmail.com");

  // Create mock non-matching user
  const otherUser = await db.user.create({
    data: {
      email: `unauthorized_${Date.now()}@example.com`,
      passwordHash: "mock_hash",
      name: "Unauthorized Candidate",
      emailVerified: new Date(),
    },
  });

  try {
    const result = await ReviewerAccessService.ensureReviewerAccess(otherUser.id);
    assert.equal(result, null, "Unrelated accounts must never receive reviewer access grant");
  } finally {
    await db.user.delete({ where: { id: otherUser.id } }).catch(() => {});
  }
});

test("Requirement 5: Email Verification Required Before Activation", async () => {
  // Create authorized user but with emailVerified = null
  const unverifiedUser = await db.user.create({
    data: {
      email: AUTHORIZED_REVIEWER_EMAIL,
      passwordHash: "mock_hash",
      name: "Nanda Reviewer Unverified",
      emailVerified: null,
    },
  });

  try {
    const result = await ReviewerAccessService.ensureReviewerAccess(unverifiedUser.id);
    assert.ok(result, "Result object must be returned for authorized user");
    assert.equal(result.authorized, true);
    assert.equal(result.activated, false, "Access must NOT be activated without verified email");
    assert.equal(result.status, "PENDING_EMAIL_VERIFICATION");

    // Verify no subscription record was created
    const sub = await db.subscription.findFirst({
      where: { userId: unverifiedUser.id },
    });
    assert.equal(sub, null, "No subscription should be created for unverified email");
  } finally {
    await db.user.delete({ where: { id: unverifiedUser.id } }).catch(() => {});
  }
});

test("Requirements 2, 3, 6, 7, 9: Full Lifecycle, Idempotency, Reason, and Expiration", async () => {
  // Clean up any stale records first
  const existingUser = await db.user.findUnique({
    where: { email: AUTHORIZED_REVIEWER_EMAIL },
  });
  if (existingUser) {
    await db.subscription.deleteMany({ where: { userId: existingUser.id } }).catch(() => {});
    await db.user.delete({ where: { id: existingUser.id } }).catch(() => {});
  }

  // 1. Create verified user
  const verifiedUser = await db.user.create({
    data: {
      email: AUTHORIZED_REVIEWER_EMAIL,
      passwordHash: "mock_hash",
      name: "Nanda Reviewer",
      emailVerified: new Date(),
    },
  });

  try {
    // 2. Activate grant
    const grant = await ReviewerAccessService.ensureReviewerAccess(verifiedUser.id);
    assert.ok(grant, "Grant must be created");
    assert.equal(grant.authorized, true);
    assert.equal(grant.activated, true);
    assert.equal(grant.status, "ACTIVE");
    assert.equal(grant.reason, REVIEWER_GRANT_REASON);
    assert.equal(grant.daysRemaining, 7);

    // Verify startsAt and expiresAt
    const startMs = grant.startsAt.getTime();
    const expiryMs = grant.expiresAt.getTime();
    const durationDays = (expiryMs - startMs) / (1000 * 60 * 60 * 24);
    assert.equal(durationDays, 7, "Duration must be exactly 7 days");

    // Verify Subscription record in DB
    const sub = await db.subscription.findFirst({
      where: { userId: verifiedUser.id, plan: "REVIEWER" },
    });
    assert.ok(sub, "Subscription record must exist in DB");
    assert.equal(sub.status, "ACTIVE");
    assert.equal(sub.razorpayOrderId, REVIEWER_GRANT_REASON);

    // Verify Audit Event was recorded (Requirement 6)
    const auditEvent = await db.auditEvent.findFirst({
      where: { userId: verifiedUser.id, action: "REVIEWER_ACCESS_ACTIVATED" },
    });
    assert.ok(auditEvent, "Audit event must be logged");
    assert.ok(auditEvent.details.includes(REVIEWER_GRANT_REASON));

    // 3. Test Idempotency (Requirement 9): Re-running must NOT extend the trial
    const rerunGrant = await ReviewerAccessService.ensureReviewerAccess(verifiedUser.id);
    assert.equal(rerunGrant.status, "ACTIVE");
    assert.equal(rerunGrant.startsAt.toISOString(), grant.startsAt.toISOString(), "Original start time must be preserved");
    assert.equal(rerunGrant.expiresAt.toISOString(), grant.expiresAt.toISOString(), "Expiry date must NOT be extended");

    // 4. Test Integration with EntitlementService
    const accessStatus = await EntitlementService.getInterviewAccessStatus(verifiedUser.id);
    assert.equal(accessStatus.statusCode, "ACTIVE_SUBSCRIPTION");
    assert.equal(accessStatus.canStartInterview, true);
    assert.equal(accessStatus.accessType, "SUBSCRIPTION");
    assert.ok(accessStatus.headline.includes("Reviewer"), "Headline must acknowledge reviewer access");

    // 5. Test Automatic Revocation on Expiry (Requirement 7)
    // Manually backdate subscription to expired state (8 days ago)
    await db.subscription.update({
      where: { id: sub.id },
      data: {
        currentPeriodStart: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
        currentPeriodEnd: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      },
    });

    const expiredResult = await ReviewerAccessService.ensureReviewerAccess(verifiedUser.id);
    assert.equal(expiredResult.activated, false, "Expired access must be inactive");
    assert.equal(expiredResult.status, "EXPIRED");

    // Verify EntitlementService revokes access once expired
    const expiredAccessStatus = await EntitlementService.getInterviewAccessStatus(verifiedUser.id);
    assert.notEqual(expiredAccessStatus.statusCode, "ACTIVE_SUBSCRIPTION", "Expired subscription cannot grant access");
  } finally {
    await db.subscription.deleteMany({ where: { userId: verifiedUser.id } }).catch(() => {});
    await db.interviewEntitlementEvent.deleteMany({ where: { userId: verifiedUser.id } }).catch(() => {});
    await db.auditEvent.deleteMany({ where: { userId: verifiedUser.id } }).catch(() => {});
    await db.user.delete({ where: { id: verifiedUser.id } }).catch(() => {});
  }
});

test("Requirement 8: Paid Subscriptions are Never Downgraded", async () => {
  const paidUser = await db.user.create({
    data: {
      email: AUTHORIZED_REVIEWER_EMAIL,
      passwordHash: "mock_hash",
      name: "Nanda Paid Reviewer",
      emailVerified: new Date(),
    },
  });

  try {
    // User already has an active PRO subscription
    const proSub = await db.subscription.create({
      data: {
        userId: paidUser.id,
        plan: "PRO",
        interval: "monthly",
        status: "ACTIVE",
        interviewsIncluded: 25,
        interviewsUsed: 2,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    const result = await ReviewerAccessService.ensureReviewerAccess(paidUser.id);
    assert.equal(result.status, "PAID_SUBSCRIPTION_PRESERVED");
    assert.equal(result.activated, false);

    // Verify PRO subscription is intact and untouched
    const currentSub = await db.subscription.findUnique({
      where: { id: proSub.id },
    });
    assert.equal(currentSub.plan, "PRO");
    assert.equal(currentSub.status, "ACTIVE");
  } finally {
    await db.subscription.deleteMany({ where: { userId: paidUser.id } }).catch(() => {});
    await db.user.delete({ where: { id: paidUser.id } }).catch(() => {});
  }
});

test("Requirement 10: Admin-Visible Record without Sensitive Data", async () => {
  const record = await ReviewerAccessService.getReviewerAccessRecord();

  assert.ok(record, "Admin record must exist");
  assert.equal(record.targetEmailMasked, maskEmail(AUTHORIZED_REVIEWER_EMAIL));
  assert.ok(!record.targetEmailMasked.includes("nandavoice559"), "Full email must not be exposed in raw form");
  assert.ok(record.targetEmailMasked.startsWith("n••••@"));
  assert.equal(record.authorized, true);
  assert.equal(record.reason, REVIEWER_GRANT_REASON);
  assert.equal(record.daysRemaining, 7);

  // Ensure zero sensitive credentials in record
  assert.equal(record.passwordHash, undefined);
  assert.equal(record.token, undefined);
  assert.equal(record.password, undefined);
});
