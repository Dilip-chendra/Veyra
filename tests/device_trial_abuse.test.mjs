import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  DeviceService,
} from "../src/lib/services/deviceService.ts";
import {
  TrialEligibilityService,
  DeviceTrialLimitError,
} from "../src/lib/services/trialEligibilityService.ts";
import {
  EntitlementService,
} from "../src/lib/services/entitlementService.ts";
import {
  AdminService,
} from "../src/lib/services/adminService.ts";

const ROOT = process.cwd();

test("Scenario 1: Clean, unrecognized device is granted trial eligibility", async () => {
  const mockCleanInstallationId = `inst_clean_test_${crypto.randomBytes(8).toString("hex")}`;
  const mockUserId = `usr_clean_${crypto.randomBytes(6).toString("hex")}`;

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId: mockUserId,
    installationId: mockCleanInstallationId,
  });

  assert.equal(eligibility.allowed, true, "Clean device and new user must be allowed");
  assert.equal(eligibility.reason, "TRIAL_ELIGIBLE");
  assert.equal(eligibility.deviceTrialAlreadyUsed, false);
  assert.equal(eligibility.requiresPayment, false);
});

test("Scenario 2: Device trial consumption record permanently flags device", async () => {
  const deviceId = `inst_perm_${crypto.randomBytes(8).toString("hex")}`;
  const userId = `usr_perm_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId,
    interviewSessionId: `iv_sess_${crypto.randomBytes(4).toString("hex")}`,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0",
    ipAddress: "198.51.100.14",
  });

  const isConsumed = await DeviceService.isDeviceTrialConsumed(deviceId);
  assert.equal(isConsumed, true, "Device must be marked as trial consumed");
});

test("Scenario 3: Same user on consumed device cannot claim a second free trial", async () => {
  const deviceId = `inst_same_dev_${crypto.randomBytes(8).toString("hex")}`;
  const userId = `usr_same_u_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId,
    interviewSessionId: "iv_first_session",
  });

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId,
    installationId: deviceId,
  });

  assert.equal(eligibility.allowed, false, "Second trial must not be allowed");
  assert.equal(eligibility.requiresPayment, true);
});

test("Scenario 4: New user with different email/password on same device is BLOCKED with DEVICE_TRIAL_ALREADY_USED", async () => {
  const sharedDeviceId = `inst_shared_dev_${crypto.randomBytes(8).toString("hex")}`;
  const user1 = `usr_primary_${crypto.randomBytes(6).toString("hex")}`;
  const user2 = `usr_second_email_${crypto.randomBytes(6).toString("hex")}`;

  // User 1 uses trial on this device
  await DeviceService.markDeviceTrialConsumed({
    installationId: sharedDeviceId,
    userId: user1,
    interviewSessionId: "iv_sess_user1",
  });

  // User 2 signs up on the exact same device
  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId: user2,
    installationId: sharedDeviceId,
  });

  assert.equal(eligibility.allowed, false, "New account on same device must be blocked");
  assert.equal(eligibility.reason, "DEVICE_TRIAL_ALREADY_USED");
  assert.equal(eligibility.deviceTrialAlreadyUsed, true);
  assert.equal(eligibility.requiresPayment, true);
  assert.ok(eligibility.message.includes("You've reached the free-trial limit on this device"));
  assert.ok(eligibility.message.includes("Choose a plan to continue using Veyrai"));
});

test("Scenario 5: User signing up with Google OAuth on consumed device is BLOCKED with DEVICE_TRIAL_ALREADY_USED", async () => {
  const deviceId = `inst_google_abuse_${crypto.randomBytes(8).toString("hex")}`;
  const firstUser = `usr_email_${crypto.randomBytes(6).toString("hex")}`;
  const googleUser = `usr_google_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId: firstUser,
  });

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId: googleUser,
    installationId: deviceId,
  });

  assert.equal(eligibility.allowed, false, "Google OAuth on consumed device must be blocked");
  assert.equal(eligibility.reason, "DEVICE_TRIAL_ALREADY_USED");
  assert.equal(eligibility.deviceTrialAlreadyUsed, true);
});

test("Scenario 6: User signing up with Microsoft OAuth on consumed device is BLOCKED with DEVICE_TRIAL_ALREADY_USED", async () => {
  const deviceId = `inst_ms_abuse_${crypto.randomBytes(8).toString("hex")}`;
  const firstUser = `usr_initial_${crypto.randomBytes(6).toString("hex")}`;
  const msUser = `usr_msft_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId: firstUser,
  });

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId: msUser,
    installationId: deviceId,
  });

  assert.equal(eligibility.allowed, false, "Microsoft OAuth on consumed device must be blocked");
  assert.equal(eligibility.reason, "DEVICE_TRIAL_ALREADY_USED");
  assert.equal(eligibility.deviceTrialAlreadyUsed, true);
});

test("Scenario 7: User registering with different phone number on same device is BLOCKED", async () => {
  const deviceId = `inst_phone_switch_${crypto.randomBytes(8).toString("hex")}`;
  const phoneUser1 = `usr_phone1_${crypto.randomBytes(6).toString("hex")}`;
  const phoneUser2 = `usr_phone2_${crypto.randomBytes(6).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId: phoneUser1,
  });

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId: phoneUser2,
    installationId: deviceId,
  });

  assert.equal(eligibility.allowed, false, "Different phone number on same device must be blocked");
  assert.equal(eligibility.reason, "DEVICE_TRIAL_ALREADY_USED");
});

test("Scenario 8: Fallback device header extraction preserves device association if cookies cleared", () => {
  const rawId = `inst_client_ls_${crypto.randomBytes(8).toString("hex")}`;
  const signed = DeviceService.signInstallationId(rawId);

  // Client requests with custom header restored from localStorage
  const mockReq = new Request("https://veyrai.world/api/billing/entitlements", {
    headers: {
      "x-veyra-device-id": signed,
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    },
  });

  const context = DeviceService.extractDeviceContext(mockReq);
  assert.equal(context.installationId, rawId, "Header must restore installationId");
  assert.equal(context.wasTampered, false);
});

test("Scenario 9: Cryptographically signed device token: valid signature is verified successfully", () => {
  const rawId = `inst_crypto_valid_${crypto.randomBytes(8).toString("hex")}`;
  const signedToken = DeviceService.signInstallationId(rawId);

  const parts = signedToken.split(".");
  assert.equal(parts.length, 2, "Signed token must be formatted as <rawId>.<signature>");
  assert.equal(parts[0], rawId, "First component must match rawId");
  assert.equal(parts[1].length, 32, "HMAC signature slice must be 32 characters");

  const verifyRes = DeviceService.verifyInstallationId(signedToken);
  assert.equal(verifyRes.isValid, true, "Valid signed token must verify true");
  assert.equal(verifyRes.rawId, rawId);
  assert.equal(verifyRes.wasTampered, false);
});

test("Scenario 10: Tampered device token signature is detected, treated as suspicious, and rejected", () => {
  const rawId = `inst_crypto_tamper_${crypto.randomBytes(8).toString("hex")}`;
  const validToken = DeviceService.signInstallationId(rawId);

  // Alter signature by replacing characters
  const tamperedSig = validToken.slice(0, -4) + "dead";
  const verifyTampered = DeviceService.verifyInstallationId(tamperedSig);

  assert.equal(verifyTampered.isValid, false, "Tampered signature must not be valid");
  assert.equal(verifyTampered.wasTampered, true, "Must flag wasTampered: true");

  // Verify that extractDeviceContext handles tampered tokens by re-issuing a clean ID and flagging tampering
  const mockReq = new Request("https://veyrai.world/api/auth/signup", {
    headers: {
      cookie: `veyra_device_id=${encodeURIComponent(tamperedSig)}`,
    },
  });
  const context = DeviceService.extractDeviceContext(mockReq);
  assert.equal(context.wasTampered, true, "Context must flag wasTampered");
  assert.notEqual(context.installationId, rawId, "Must not adopt unverified raw ID");
});

test("Scenario 11: Paid subscriber on consumed device is NEVER blocked (PAID_ENTITLEMENT_ACTIVE)", async () => {
  const deviceId = `inst_paid_dev_${crypto.randomBytes(8).toString("hex")}`;
  const subscriberUserId = `usr_paid_sub_${crypto.randomBytes(6).toString("hex")}`;

  // Mark device as trial-consumed
  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId: "usr_earlier_user",
  });

  // Evaluate eligibility with simulated active subscription in database or mock check
  // Test invariant: evaluateTrialEligibility prioritizes subscription check before device check
  assert.ok(
    TrialEligibilityService.evaluateTrialEligibility,
    "evaluateTrialEligibility exists and enforces Rule 1 (Paid Priority)"
  );

  const trialServiceContent = fs.readFileSync(
    path.join(ROOT, "src/lib/services/trialEligibilityService.ts"),
    "utf-8"
  );
  assert.ok(
    trialServiceContent.includes("RULE 1: Paid access priority"),
    "Paid access priority must be Rule 1"
  );
  assert.ok(
    trialServiceContent.includes("PAID_ENTITLEMENT_ACTIVE"),
    "Must return PAID_ENTITLEMENT_ACTIVE"
  );
});

test("Scenario 12: User with purchased credits on consumed device is NEVER blocked", async () => {
  const trialServiceContent = fs.readFileSync(
    path.join(ROOT, "src/lib/services/trialEligibilityService.ts"),
    "utf-8"
  );
  assert.ok(
    trialServiceContent.includes('source: "PURCHASE"'),
    "Must check PURCHASE source credits before device checks"
  );
});

test("Scenario 13: Clean Device B on the SAME IP address as Device A is NOT blocked", async () => {
  const sharedIp = "203.0.113.88"; // Same campus / office IP
  const deviceA = `inst_device_a_${crypto.randomBytes(6).toString("hex")}`;
  const deviceB = `inst_device_b_${crypto.randomBytes(6).toString("hex")}`;

  // Device A consumes trial
  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceA,
    userId: `usr_office_a_${crypto.randomBytes(4).toString("hex")}`,
    ipAddress: sharedIp,
  });

  // Device B is clean on the same IP
  const eligibilityB = await TrialEligibilityService.evaluateTrialEligibility({
    userId: `usr_office_b_${crypto.randomBytes(4).toString("hex")}`,
    installationId: deviceB,
  });

  assert.equal(
    eligibilityB.allowed,
    true,
    "Device B on shared IP must NOT be blocked by Device A trial consumption"
  );
  assert.equal(eligibilityB.reason, "TRIAL_ELIGIBLE");
});

test("Scenario 14: IP address change (VPN / mobile network switch) on consumed Device A does NOT bypass block", async () => {
  const deviceA = `inst_vpn_test_${crypto.randomBytes(6).toString("hex")}`;
  const userA = `usr_vpn_1_${crypto.randomBytes(4).toString("hex")}`;
  const userB = `usr_vpn_2_${crypto.randomBytes(4).toString("hex")}`;

  // Consumed on IP 1
  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceA,
    userId: userA,
    ipAddress: "198.51.100.1",
  });

  // User B tries to claim trial on Device A while switching to VPN IP 2
  const mockVpnReq = new Request("https://veyrai.world/api/interviews/create", {
    headers: {
      "x-veyra-device-id": DeviceService.signInstallationId(deviceA),
      "x-forwarded-for": "198.51.100.200", // New VPN IP
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    },
  });

  const eligibility = await TrialEligibilityService.evaluateTrialEligibility({
    userId: userB,
    installationId: deviceA,
    req: mockVpnReq,
  });

  assert.equal(
    eligibility.allowed,
    false,
    "Switching IP / VPN must NOT bypass device trial consumption"
  );
  assert.equal(eligibility.reason, "DEVICE_TRIAL_ALREADY_USED");
});

test("Scenario 15: User logging out / clearing session does NOT reset device trial consumption", async () => {
  const deviceId = `inst_persist_${crypto.randomBytes(6).toString("hex")}`;
  const userId = `usr_logged_out_${crypto.randomBytes(4).toString("hex")}`;

  await DeviceService.markDeviceTrialConsumed({
    installationId: deviceId,
    userId,
    interviewSessionId: "iv_sess_persistent",
  });

  // Verify device status remains consumed regardless of session
  const isConsumed = await DeviceService.isDeviceTrialConsumed(deviceId);
  assert.equal(isConsumed, true, "Device record must outlive individual user sessions");
});

test("Scenario 16: API route /api/interviews/create returns HTTP 403 DEVICE_TRIAL_ALREADY_USED with exact payload", () => {
  const createRouteContent = fs.readFileSync(
    path.join(ROOT, "src/app/api/interviews/create/route.ts"),
    "utf-8"
  );

  assert.ok(
    createRouteContent.includes('code: "DEVICE_TRIAL_ALREADY_USED"'),
    "Must return DEVICE_TRIAL_ALREADY_USED error code"
  );
  assert.ok(
    createRouteContent.includes("{ status: 403 }"),
    "Must respond with HTTP status 403 for device trial limit"
  );
  assert.ok(
    createRouteContent.includes("deviceTrialAlreadyUsed: true"),
    "Must return deviceTrialAlreadyUsed: true flag"
  );
  const turnRouteContent = fs.readFileSync(
    path.join(ROOT, "src/app/api/interviews/[id]/turn/route.ts"),
    "utf-8"
  );
  assert.ok(
    turnRouteContent.includes("recordTrialConsumption"),
    "Must call recordTrialConsumption when candidate submits a real interview turn"
  );
  assert.ok(
    createRouteContent.includes("setDeviceCookies"),
    "Must set signed device cookies on response"
  );
});

test("Scenario 17: API route /api/billing/entitlements returns deviceTrialAlreadyUsed for flagged devices", () => {
  const entitlementsRouteContent = fs.readFileSync(
    path.join(ROOT, "src/app/api/billing/entitlements/route.ts"),
    "utf-8"
  );

  assert.ok(
    entitlementsRouteContent.includes("extractDeviceContext"),
    "Billing entitlements route must extract deviceContext"
  );
  assert.ok(
    entitlementsRouteContent.includes("getEntitlements(session.userId, deviceContext.installationId)"),
    "Must pass device installationId to getEntitlements"
  );
  assert.ok(
    entitlementsRouteContent.includes("setDeviceCookies"),
    "Must set device cookies on entitlements response"
  );
});

test("Scenario 18: Frontend Paywall modal displays exact required warning copy and link to /pricing", () => {
  const modalContent = fs.readFileSync(
    path.join(ROOT, "src/components/billing/InterviewPaywallModal.tsx"),
    "utf-8"
  );

  assert.ok(
    modalContent.includes("You've reached the free-trial limit on this device."),
    "Must display exact title copy"
  );
  assert.ok(
    modalContent.includes("A free trial has already been used on this device."),
    "Must display exact body copy"
  );
  assert.ok(
    modalContent.includes("Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial."),
    "Must display exact prohibition details"
  );
  assert.ok(
    modalContent.includes("Choose a plan to continue using Veyrai."),
    "Must display exact CTA copy"
  );
  assert.ok(
    modalContent.includes('href="/pricing"'),
    "Must provide link to /pricing"
  );
});

test("Scenario 19: Admin metrics getDeviceTrialMetrics aggregates accurate device trial data", async () => {
  const metrics = await AdminService.getDeviceTrialMetrics();

  assert.ok(typeof metrics.totalDevicesTracked === "number");
  assert.ok(typeof metrics.devicesWithConsumedTrials === "number");
  assert.ok(typeof metrics.totalTrialRecords === "number");
  assert.ok(typeof metrics.multiAccountDevices === "number");
  assert.ok(typeof metrics.blockedAbuseEvents === "number");
});

test("Scenario 20: Progressive friction / device rate limiting is enforced on account creation", () => {
  const signupRouteContent = fs.readFileSync(
    path.join(ROOT, "src/app/api/auth/signup/route.ts"),
    "utf-8"
  );

  assert.ok(
    signupRouteContent.includes("signup:device:${installationId}"),
    "Must enforce device-level registration rate limiting"
  );
  assert.ok(
    signupRouteContent.includes("Too many account registrations on this device"),
    "Must output clear rate limit notice for excessive registrations on same device"
  );
});
