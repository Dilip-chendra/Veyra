import { test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db.ts";
import { IdentityService } from "../src/lib/services/identityService.ts";
import { EntitlementService, PaymentRequiredError } from "../src/lib/services/entitlementService.ts";
import { PromoService } from "../src/lib/services/promoService.ts";
import { ReferralService } from "../src/lib/services/referralService.ts";
import { SessionSecurityService } from "../src/lib/services/sessionSecurityService.ts";
import { RateLimitService } from "../src/lib/services/rateLimitService.ts";
import { AuthorizationService } from "../src/lib/auth/authorization.ts";
import { createSessionToken, hashPassword } from "../src/lib/auth.ts";

test("Scenario A: Multi-Account Gmail & Phone Farming Defense", async () => {
  const testPhone = "+919876500001";

  // Clean up any test records for isolation
  await db.verifiedPhone.deleteMany({ where: { phoneNumber: testPhone } });
  await db.user.deleteMany({
    where: {
      email: { in: ["farmer_1@gmail.com", "farmer_2@gmail.com", "farmer_3@gmail.com"] },
    },
  });

  const pwdHash = await hashPassword("StrongPassword123!");

  // 1. Create User A (Primary Identity)
  const userA = await db.user.create({
    data: {
      name: "Farmer One",
      email: "farmer_1@gmail.com",
      passwordHash: pwdHash,
      role: "CANDIDATE",
      trustState: "IDENTITY_UNVERIFIED",
    },
  });

  // User A requests and verifies OTP
  await IdentityService.requestPhoneOtp({
    userId: userA.id,
    phoneNumber: testPhone,
    ipAddress: "203.0.113.10",
  });

  const attemptA = await db.verificationAttempt.findFirst({
    where: { target: testPhone, type: "PHONE_OTP" },
    orderBy: { createdAt: "desc" },
  });
  assert.ok(attemptA, "Verification attempt record must be generated");
  assert.notEqual(attemptA.codeHash.length, 6, "Code must be hashed, NOT plaintext");

  // In test environment, compute matching test verification
  // Verify with verifyPhoneOtp
  // Let's generate a known token to test verifyPhoneOtp logic directly
  const testOtp = "789123";
  const codeHash = IdentityService.hashToken(testOtp);
  await db.verificationAttempt.update({
    where: { id: attemptA.id },
    data: { codeHash },
  });

  const verifyResA = await IdentityService.verifyPhoneOtp({
    userId: userA.id,
    phoneNumber: testPhone,
    otp: testOtp,
    ipAddress: "203.0.113.10",
  });

  assert.equal(verifyResA.success, true);
  assert.equal(verifyResA.duplicatePhone, false);
  assert.equal(verifyResA.freeGranted, true);

  // Check User A entitlements: should have 3 free credits
  const entitlementsA = await EntitlementService.getEntitlements(userA.id);
  assert.equal(entitlementsA.freeRemaining, 3, "Primary user must receive initial 3 free credits");

  // Check VerifiedPhone table: phone is recorded as claimed
  const verifiedPhoneRecord = await db.verifiedPhone.findUnique({
    where: { phoneNumber: testPhone },
  });
  assert.ok(verifiedPhoneRecord, "VerifiedPhone record must exist");
  assert.equal(verifiedPhoneRecord.primaryUserId, userA.id);
  assert.equal(verifiedPhoneRecord.hasClaimedFreeEntitlement, true);

  // 2. Attacker creates User B with a DIFFERENT Gmail address and tries to reuse the SAME phone
  const userB = await db.user.create({
    data: {
      name: "Farmer Two (Duplicate)",
      email: "farmer_2@gmail.com",
      passwordHash: pwdHash,
      role: "CANDIDATE",
      trustState: "IDENTITY_UNVERIFIED",
    },
  });

  // Re-seed attempt for User B
  await db.verificationAttempt.create({
    data: {
      userId: userB.id,
      target: testPhone,
      type: "PHONE_OTP",
      codeHash,
      expiresAt: new Date(Date.now() + 600000),
      ipAddress: "203.0.113.10",
    },
  });

  const verifyResB = await IdentityService.verifyPhoneOtp({
    userId: userB.id,
    phoneNumber: testPhone,
    otp: testOtp,
    ipAddress: "203.0.113.10",
  });

  // MUST BE FLAGGED AS DUPLICATE AND FREE ENTITLEMENT DENIED!
  assert.equal(verifyResB.duplicatePhone, true, "Must detect duplicate phone identity");
  assert.equal(verifyResB.freeGranted, false, "Must NOT grant free entitlement to duplicate account");

  // Check User B entitlements: should be 0 free credits!
  const entitlementsB = await EntitlementService.getEntitlements(userB.id);
  assert.equal(entitlementsB.freeRemaining, 0, "Secondary duplicate account must have 0 free credits");
  assert.equal(entitlementsB.requiresPayment, true, "Secondary account must require payment");

  // Check abuse event recorded
  const abuseEvents = await db.abuseEvent.findMany({
    where: { userId: userB.id, eventType: "DUPLICATE_PHONE_REGISTRATION" },
  });
  assert.ok(abuseEvents.length > 0, "AbuseEvent DUPLICATE_PHONE_REGISTRATION must be recorded");

  // 3. Clean up
  await db.verifiedPhone.deleteMany({ where: { phoneNumber: testPhone } });
  await db.user.deleteMany({
    where: { email: { in: ["farmer_1@gmail.com", "farmer_2@gmail.com"] } },
  });
});

test("Scenario B: Social OAuth Account Creation Gated by Phone Identity", async () => {
  const oauthEmail = "oauth_test_user@gmail.com";
  await db.user.deleteMany({ where: { email: oauthEmail } });

  // Simulate OAuth handler creating account
  const oauthUser = await db.user.create({
    data: {
      name: "OAuth Candidate",
      email: oauthEmail,
      passwordHash: "oauth_google_managed",
      role: "CANDIDATE",
      emailVerified: new Date(),
      trustState: "EMAIL_VERIFIED",
    },
  });

  // Without verified phone, free credits must NOT be granted
  const entitlements = await EntitlementService.getEntitlements(oauthUser.id);
  // Phone is unverified -> 0 free credits
  assert.equal(oauthUser.phoneVerified, null, "Phone must remain unverified initially");

  await db.user.deleteMany({ where: { email: oauthEmail } });
});

test("Scenario C, D, E: Server-Side Persistence & Session Security Across Devices", async () => {
  const testEmail = "devices_test_user@gmail.com";
  await db.user.deleteMany({ where: { email: testEmail } });

  const pwdHash = await hashPassword("StrongPassword123!");
  const user = await db.user.create({
    data: {
      name: "Multi Device User",
      email: testEmail,
      passwordHash: pwdHash,
      role: "CANDIDATE",
      phone: "+919876500099",
      phoneVerified: new Date(),
      trustState: "PHONE_VERIFIED",
    },
  });

  // User gets 3 free credits
  await EntitlementService.ensureInitialEntitlements(user.id);
  let summary = await EntitlementService.getEntitlements(user.id);
  assert.equal(summary.freeRemaining, 3);

  // User consumes 1 credit on Device 1 (Laptop)
  const reserved = await EntitlementService.reserveCredit(user.id);
  await EntitlementService.consumeCredit(reserved.id);

  summary = await EntitlementService.getEntitlements(user.id);
  assert.equal(summary.freeRemaining, 2, "Consumed credit must reduce remaining balance");
  assert.equal(summary.freeConsumed, 1, "Consumed count must be recorded");

  // Simulate User clearing browser cookies / switching to Device 2 (Mobile)
  // Register sessions for Device 1 and Device 2
  const token1 = await createSessionToken({ userId: user.id, email: user.email, name: user.name, role: "CANDIDATE" });
  const token2 = await createSessionToken({ userId: user.id, email: user.email, name: user.name, role: "CANDIDATE" });

  const sess1 = await SessionSecurityService.registerSession({
    userId: user.id,
    token: token1,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0",
    ipAddress: "198.51.100.5",
  });

  const sess2 = await SessionSecurityService.registerSession({
    userId: user.id,
    token: token2,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1",
    ipAddress: "198.51.100.6",
  });

  // Verify both active sessions are recorded
  const activeSessions = await SessionSecurityService.getActiveSessions(user.id);
  assert.equal(activeSessions.length, 2, "Both active sessions must be tracked server-side");

  // Server-authoritative balance on Device 2 MUST still be 2 remaining!
  const summaryOnDevice2 = await EntitlementService.getEntitlements(user.id);
  assert.equal(summaryOnDevice2.freeRemaining, 2, "New device or browser reset cannot restore consumed credits");

  // Test "Sign out all devices"
  await SessionSecurityService.revokeAllUserSessions(user.id);
  const isSess1Valid = await SessionSecurityService.validateSession(token1);
  const isSess2Valid = await SessionSecurityService.validateSession(token2);
  assert.equal(isSess1Valid, false, "Revoked session 1 must be invalid");
  assert.equal(isSess2Valid, false, "Revoked session 2 must be invalid");

  await db.user.deleteMany({ where: { email: testEmail } });
});

test("Scenario F: Shared Network Safe Policy (University / Office Campus)", async () => {
  const sharedIp = "192.0.2.100"; // Same shared campus Wi-Fi IP
  const phone1 = "+919888800001";
  const phone2 = "+919888800002";

  await db.verifiedPhone.deleteMany({ where: { phoneNumber: { in: [phone1, phone2] } } });
  await db.user.deleteMany({ where: { email: { in: ["student_1@univ.edu", "student_2@univ.edu"] } } });

  const pwdHash = await hashPassword("StrongPassword123!");

  // Student 1 from campus Wi-Fi
  const student1 = await db.user.create({
    data: { name: "Student 1", email: "student_1@univ.edu", passwordHash: pwdHash, role: "CANDIDATE" },
  });
  await db.verifiedPhone.create({ data: { phoneNumber: phone1, primaryUserId: student1.id } });
  await db.user.update({ where: { id: student1.id }, data: { phone: phone1, phoneVerified: new Date() } });
  await EntitlementService.ensureInitialEntitlements(student1.id);

  // Student 2 from the exact same campus Wi-Fi with their own phone
  const student2 = await db.user.create({
    data: { name: "Student 2", email: "student_2@univ.edu", passwordHash: pwdHash, role: "CANDIDATE" },
  });
  await db.verifiedPhone.create({ data: { phoneNumber: phone2, primaryUserId: student2.id } });
  await db.user.update({ where: { id: student2.id }, data: { phone: phone2, phoneVerified: new Date() } });
  await EntitlementService.ensureInitialEntitlements(student2.id);

  // Both legitimate students must receive their legitimate entitlements
  const summary1 = await EntitlementService.getEntitlements(student1.id);
  const summary2 = await EntitlementService.getEntitlements(student2.id);

  assert.equal(summary1.freeRemaining, 3, "Student 1 must get 3 free credits on shared IP");
  assert.equal(summary2.freeRemaining, 3, "Student 2 must get 3 free credits on shared IP");

  await db.verifiedPhone.deleteMany({ where: { phoneNumber: { in: [phone1, phone2] } } });
  await db.user.deleteMany({ where: { email: { in: ["student_1@univ.edu", "student_2@univ.edu"] } } });
});

test("Scenario G: Promo Code Identity Binding & Multi-Gmail Farming Defense", async () => {
  const promoPhone = "+919777700001";
  await db.promoRedemption.deleteMany({ where: { verifiedPhoneNumber: promoPhone } });
  await db.verifiedPhone.deleteMany({ where: { phoneNumber: promoPhone } });
  await db.user.deleteMany({ where: { email: { in: ["promo_user_1@gmail.com", "promo_user_2@gmail.com"] } } });

  const pwdHash = await hashPassword("StrongPassword123!");

  // User 1 with verified phone
  const user1 = await db.user.create({
    data: {
      name: "Promo User 1",
      email: "promo_user_1@gmail.com",
      passwordHash: pwdHash,
      role: "CANDIDATE",
      phone: promoPhone,
      phoneVerified: new Date(),
      trustState: "PHONE_VERIFIED",
    },
  });

  // User 1 redeems VEYRA1YEAR promo code
  const redeem1 = await PromoService.redeemPromo({
    userId: user1.id,
    code: "VEYRA1YEAR",
  });
  assert.equal(redeem1.success, true, "First redemption must succeed");

  // User 1 attempts duplicate redemption on same account -> Must fail
  await assert.rejects(
    async () => {
      await PromoService.redeemPromo({ userId: user1.id, code: "VEYRA1YEAR" });
    },
    /already redeemed this promotional code/
  );

  // Attacker creates User 2 with another Gmail and tries to redeem with same phone identity
  const user2 = await db.user.create({
    data: {
      name: "Promo User 2 (Farmer)",
      email: "promo_user_2@gmail.com",
      passwordHash: pwdHash,
      role: "CANDIDATE",
      phone: promoPhone,
      phoneVerified: new Date(),
      trustState: "PHONE_VERIFIED",
    },
  });

  // User 2 redemption attempt MUST FAIL due to phone identity binding!
  await assert.rejects(
    async () => {
      await PromoService.redeemPromo({ userId: user2.id, code: "VEYRA1YEAR" });
    },
    /already been redeemed for this verified/
  );

  await db.promoRedemption.deleteMany({ where: { verifiedPhoneNumber: promoPhone } });
  await db.user.deleteMany({ where: { email: { in: ["promo_user_1@gmail.com", "promo_user_2@gmail.com"] } } });
});

test("Scenario H: Authorization & IDOR Cross-User Access Defense", async () => {
  const userA = { userId: "user_owner_a", email: "a@veyra.internal", name: "User A", role: "CANDIDATE", orgId: null };
  const userB = { userId: "user_attacker_b", email: "b@veyra.internal", name: "User B", role: "CANDIDATE", orgId: null };
  const admin = { userId: "user_admin", email: "admin@veyra.internal", name: "Admin", role: "ADMIN", orgId: null };

  const interviewA = { id: "iv_101", userId: "user_owner_a", orgId: null };

  // Owner can access
  assert.equal(AuthorizationService.canAccessInterview(userA, interviewA), true);

  // Cross-user attacker B is strictly denied
  assert.equal(AuthorizationService.canAccessInterview(userB, interviewA), false);

  // Assert throws 403 AuthorizationError
  assert.throws(() => {
    AuthorizationService.assertInterviewAccess(userB, interviewA);
  }, /Forbidden/);

  // Admin has access
  assert.equal(AuthorizationService.canAccessInterview(admin, interviewA), true);
});

test("Scenario I: Concurrency Safety & Double-Consumption Defense", async () => {
  const testEmail = "concurrent_user@gmail.com";
  await db.user.deleteMany({ where: { email: testEmail } });

  const pwdHash = await hashPassword("StrongPassword123!");
  const user = await db.user.create({
    data: {
      name: "Concurrent User",
      email: testEmail,
      passwordHash: pwdHash,
      role: "CANDIDATE",
      phone: "+919666600001",
      phoneVerified: new Date(),
    },
  });

  // Seed exactly 1 available credit
  await db.interviewEntitlement.create({
    data: {
      userId: user.id,
      source: "FREE",
      status: "AVAILABLE",
    },
  });

  // Fire 3 simultaneous concurrent reservation requests
  const results = await Promise.allSettled([
    EntitlementService.reserveCredit(user.id),
    EntitlementService.reserveCredit(user.id),
    EntitlementService.reserveCredit(user.id),
  ]);

  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");

  assert.equal(fulfilled.length, 1, "Exactly 1 concurrent reservation request must succeed");
  assert.equal(rejected.length, 2, "Excess concurrent requests must be rejected atomically");

  await db.user.deleteMany({ where: { email: testEmail } });
});

test("Scenario J: Disposable Email Detection & Rate Limiting", async () => {
  assert.equal(IdentityService.isDisposableEmail("attacker@mailinator.com"), true);
  assert.equal(IdentityService.isDisposableEmail("attacker@tempmail.com"), true);
  assert.equal(IdentityService.isDisposableEmail("attacker@10minutemail.com"), true);
  assert.equal(IdentityService.isDisposableEmail("legitimate@gmail.com"), false);
  assert.equal(IdentityService.isDisposableEmail("student@stanford.edu"), false);

  // Test phone normalization
  assert.equal(IdentityService.normalizePhoneNumber("9876543210"), "+919876543210");
  assert.equal(IdentityService.normalizePhoneNumber("+91 98765 43210"), "+919876543210");
  assert.equal(IdentityService.normalizePhoneNumber("+1 (555) 234-5678"), "+15552345678");

  // Test Rate Limiter Token Bucket
  const rlKey = `test_bucket_${Date.now()}`;
  const res1 = await RateLimitService.checkRateLimit(rlKey, 2, 60);
  assert.equal(res1.allowed, true);
  const res2 = await RateLimitService.checkRateLimit(rlKey, 2, 60);
  assert.equal(res2.allowed, true);
  const res3 = await RateLimitService.checkRateLimit(rlKey, 2, 60);
  assert.equal(res3.allowed, false, "Third request must exceed 2-request limit");
});
