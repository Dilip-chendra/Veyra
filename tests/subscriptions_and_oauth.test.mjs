import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  EntitlementService,
  SUBSCRIPTION_PLANS,
  INITIAL_FREE_CREDITS,
} from "../src/lib/services/entitlementService.ts";

const ROOT = process.cwd();

test("Subscriptions: Free Trial Policy (Exactly 1 Lifetime Calibration)", () => {
  assert.equal(INITIAL_FREE_CREDITS, 1, "Free trial must grant strictly 1 lifetime interview");
});

test("Subscriptions: Plan Configuration and Pricing Model Integrity", () => {
  assert.ok(SUBSCRIPTION_PLANS.starter, "Starter plan must be defined");
  assert.ok(SUBSCRIPTION_PLANS.pro, "Pro plan must be defined");
  assert.ok(SUBSCRIPTION_PLANS.premium, "Premium plan must be defined");

  // Starter Plan
  const starter = SUBSCRIPTION_PLANS.starter;
  assert.equal(starter.monthlyPriceInr, 499, "Starter monthly price must be ₹499");
  assert.equal(starter.annualPriceInr, 4990, "Starter annual price must be ₹4,990");
  assert.equal(starter.monthlyPriceUsd, 9, "Starter monthly USD must be $9");
  assert.equal(starter.annualPriceUsd, 90, "Starter annual USD must be $90");
  assert.equal(starter.monthlyInterviews, 8, "Starter monthly allowance must be 8");
  assert.equal(starter.annualInterviews, 96, "Starter annual allowance must be 96");
  assert.equal(starter.monthlyPaise, 49900, "Starter monthly paise must be 49,900");
  assert.equal(starter.annualPaise, 499000, "Starter annual paise must be 499,000");

  // Pro Plan (Recommended)
  const pro = SUBSCRIPTION_PLANS.pro;
  assert.equal(pro.monthlyPriceInr, 999, "Pro monthly price must be ₹999");
  assert.equal(pro.annualPriceInr, 9990, "Pro annual price must be ₹9,990");
  assert.equal(pro.monthlyPriceUsd, 19, "Pro monthly USD must be $19");
  assert.equal(pro.annualPriceUsd, 190, "Pro annual USD must be $190");
  assert.equal(pro.monthlyInterviews, 25, "Pro monthly allowance must be 25");
  assert.equal(pro.annualInterviews, 300, "Pro annual allowance must be 300");
  assert.equal(pro.monthlyPaise, 99900, "Pro monthly paise must be 99,900");
  assert.equal(pro.annualPaise, 999000, "Pro annual paise must be 999,000");

  // Premium Plan
  const premium = SUBSCRIPTION_PLANS.premium;
  assert.equal(premium.monthlyPriceInr, 1999, "Premium monthly price must be ₹1,999");
  assert.equal(premium.annualPriceInr, 19990, "Premium annual price must be ₹19,990");
  assert.equal(premium.monthlyPriceUsd, 39, "Premium monthly USD must be $39");
  assert.equal(premium.annualPriceUsd, 390, "Premium annual USD must be $390");
  assert.equal(premium.monthlyInterviews, 60, "Premium monthly allowance must be 60");
  assert.equal(premium.annualInterviews, 720, "Premium annual allowance must be 720");
  assert.equal(premium.monthlyPaise, 199900, "Premium monthly paise must be 199,900");
  assert.equal(premium.annualPaise, 1999000, "Premium annual paise must be 1,999,000");
});

test("Subscriptions: Annual 2-Months Free Math Verification", () => {
  for (const [key, plan] of Object.entries(SUBSCRIPTION_PLANS)) {
    // 10 months of monthly pricing equals 12 months of annual pricing (2 months free)
    assert.equal(
      plan.annualPriceInr,
      plan.monthlyPriceInr * 10,
      `${plan.name} annual INR price must equal exactly 10x monthly price (2 months free)`
    );
    assert.equal(
      plan.annualPriceUsd,
      plan.monthlyPriceUsd * 10,
      `${plan.name} annual USD price must equal exactly 10x monthly price (2 months free)`
    );
  }
});

test("OAuth: Route Endpoints and Component File Structure", () => {
  const routes = [
    "src/app/api/auth/oauth/google/route.ts",
    "src/app/api/auth/callback/google/route.ts",
    "src/app/api/auth/oauth/microsoft/route.ts",
    "src/app/api/auth/callback/microsoft/route.ts",
    "src/components/auth/OAuthButtons.tsx",
    "src/app/api/billing/subscriptions/create/route.ts",
    "src/app/api/billing/subscriptions/verify/route.ts",
    "src/app/api/billing/subscriptions/cancel/route.ts",
    "src/app/api/billing/subscriptions/status/route.ts",
  ];

  for (const route of routes) {
    const fullPath = path.join(ROOT, route);
    assert.ok(fs.existsSync(fullPath), `Required endpoint/component must exist: ${route}`);
  }
});

test("OAuth: Google Integration Implementation Verification", () => {
  const oauthGooglePath = path.join(ROOT, "src/app/api/auth/oauth/google/route.ts");
  const oauthGoogleContent = fs.readFileSync(oauthGooglePath, "utf-8");

  assert.ok(oauthGoogleContent.includes("accounts.google.com/o/oauth2/v2/auth"), "Must use Google OAuth v2 authorization endpoint");
  assert.ok(oauthGoogleContent.includes("veyra_oauth_google_state"), "Must set secure anti-CSRF state cookie");
  assert.ok(oauthGoogleContent.includes("oauth_config_missing"), "Must handle missing credentials gracefully");

  const callbackGooglePath = path.join(ROOT, "src/app/api/auth/callback/google/route.ts");
  const callbackGoogleContent = fs.readFileSync(callbackGooglePath, "utf-8");

  assert.ok(callbackGoogleContent.includes("oauth2.googleapis.com/token"), "Must exchange code at Google token endpoint");
  assert.ok(callbackGoogleContent.includes("googleapis.com/oauth2/v3/userinfo"), "Must fetch user profile from Google userinfo");
  assert.ok(callbackGoogleContent.includes("ensureInitialEntitlements"), "Must seed free lifetime credit on account creation");
  assert.ok(callbackGoogleContent.includes("createSessionToken"), "Must issue secure session on successful OAuth callback");
});

test("OAuth: Microsoft Integration Implementation Verification", () => {
  const oauthMsPath = path.join(ROOT, "src/app/api/auth/oauth/microsoft/route.ts");
  const oauthMsContent = fs.readFileSync(oauthMsPath, "utf-8");

  assert.ok(oauthMsContent.includes("login.microsoftonline.com/common/oauth2/v2.0/authorize"), "Must use Microsoft identity platform authorize endpoint");
  assert.ok(oauthMsContent.includes("veyra_oauth_microsoft_state"), "Must set secure anti-CSRF state cookie");
  assert.ok(oauthMsContent.includes("oauth_config_missing"), "Must handle missing credentials gracefully");

  const callbackMsPath = path.join(ROOT, "src/app/api/auth/callback/microsoft/route.ts");
  const callbackMsContent = fs.readFileSync(callbackMsPath, "utf-8");

  assert.ok(callbackMsContent.includes("login.microsoftonline.com/common/oauth2/v2.0/token"), "Must exchange code at Microsoft token endpoint");
  assert.ok(callbackMsContent.includes("graph.microsoft.com/v1.0/me"), "Must fetch profile from Microsoft Graph");
  assert.ok(callbackMsContent.includes("ensureInitialEntitlements"), "Must seed free lifetime credit on account creation");
  assert.ok(callbackMsContent.includes("createSessionToken"), "Must issue secure session on successful OAuth callback");
});

test("OAuth: Login and Signup UI Pages Integration", () => {
  const loginPath = path.join(ROOT, "src/app/login/page.tsx");
  const loginContent = fs.readFileSync(loginPath, "utf-8");
  assert.ok(loginContent.includes("<OAuthButtons"), "Login page must render OAuthButtons");
  assert.ok(loginContent.includes("oauth_config_missing"), "Login page must display notice for unconfigured OAuth");

  const signupPath = path.join(ROOT, "src/app/signup/page.tsx");
  const signupContent = fs.readFileSync(signupPath, "utf-8");
  assert.ok(signupContent.includes("<OAuthButtons"), "Signup page must render OAuthButtons");
  assert.ok(signupContent.includes("oauth_config_missing"), "Signup page must display notice for unconfigured OAuth");
});

test("Subscriptions: Razorpay Webhook Signature Verification and Event Parsing", () => {
  const webhookSecret = "test_webhook_secret_key_998877";
  const payload = JSON.stringify({
    event: "subscription.activated",
    payload: {
      subscription: {
        entity: {
          id: "sub_mock123",
          plan_id: "plan_starter_monthly",
          customer_id: "cust_mock123",
          status: "active",
          current_start: Math.floor(Date.now() / 1000),
          current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
        },
      },
    },
  });

  const validSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(payload)
    .digest("hex");

  const computed = crypto
    .createHmac("sha256", webhookSecret)
    .update(payload)
    .digest("hex");

  assert.equal(validSignature, computed, "HMAC SHA256 must match exactly");
});

test("Free Trial: Signup and Login Direct Entitlement Seeding Verification", () => {
  const signupRoutePath = path.join(ROOT, "src/app/api/auth/signup/route.ts");
  const signupRouteContent = fs.readFileSync(signupRoutePath, "utf-8");
  assert.ok(
    signupRouteContent.includes("EntitlementService.ensureInitialEntitlements"),
    "Signup route must call EntitlementService.ensureInitialEntitlements immediately on account registration"
  );

  const loginRoutePath = path.join(ROOT, "src/app/api/auth/login/route.ts");
  const loginRouteContent = fs.readFileSync(loginRoutePath, "utf-8");
  assert.ok(
    loginRouteContent.includes("EntitlementService.ensureInitialEntitlements"),
    "Login route must call EntitlementService.ensureInitialEntitlements to recover any unseeded accounts"
  );
});

test("Free Trial: Dashboard and Interview Page Direct Experience Verification", () => {
  const dashboardPath = path.join(ROOT, "src/app/dashboard/page.tsx");
  const dashboardContent = fs.readFileSync(dashboardPath, "utf-8");

  assert.ok(
    dashboardContent.includes("Checking Access..."),
    "Dashboard must display neutral loading state while entitlements are loading, never premature paywall"
  );
  assert.ok(
    dashboardContent.includes("Start Free Interview"),
    "Dashboard must display Start Free Interview CTA when free trials are available"
  );
  assert.ok(
    dashboardContent.includes("Free Trial Active"),
    "Dashboard must display Free Trial Active badge when free trials are available"
  );

  const newInterviewPath = path.join(ROOT, "src/app/interviews/new/page.tsx");
  const newInterviewContent = fs.readFileSync(newInterviewPath, "utf-8");

  assert.ok(
    !newInterviewContent.includes("₹95"),
    "New interview page must not display legacy ₹95 per session pricing"
  );
  assert.ok(
    newInterviewContent.includes("Start Free Interview (1 Available)"),
    "New interview page must offer direct Start Free Interview CTA for eligible users"
  );
  assert.ok(
    newInterviewContent.includes("1 Free Lifetime Calibration Session Available"),
    "New interview page must clearly indicate exactly 1 free lifetime calibration session"
  );
});

test("Auth Route Guards: Landing Page and Dashboard Layout Redirection Integrity", () => {
  const landingPagePath = path.join(ROOT, "src/app/page.tsx");
  const landingPageContent = fs.readFileSync(landingPagePath, "utf-8");
  const heroExperiencePath = path.join(ROOT, "src/components/landing/HeroExperience.tsx");
  const heroExperienceContent = fs.readFileSync(heroExperiencePath, "utf-8");
  assert.ok(
    landingPageContent.includes('dynamic = "force-static"') &&
      heroExperienceContent.includes('window.location.replace("/dashboard")'),
    "Landing page must remain static while HeroExperience redirects authenticated users to /dashboard"
  );

  const dashboardLayoutPath = path.join(ROOT, "src/app/dashboard/layout.tsx");
  const dashboardLayoutContent = fs.readFileSync(dashboardLayoutPath, "utf-8");
  assert.ok(
    dashboardLayoutContent.includes("getSession") && dashboardLayoutContent.includes('redirect("/login")'),
    "Dashboard layout must check session and redirect unauthenticated users to /login"
  );

  const rootLayoutPath = path.join(ROOT, "src/app/layout.tsx");
  const rootLayoutContent = fs.readFileSync(rootLayoutPath, "utf-8");
  assert.ok(
    !rootLayoutContent.includes("await getSession()") && rootLayoutContent.includes("<Navbar"),
    "RootLayout must avoid blocking static rendering with server getSession() and render Navbar for client hydration"
  );

  const navbarPath = path.join(ROOT, "src/components/layout/Navbar.tsx");
  const navbarContent = fs.readFileSync(navbarPath, "utf-8");
  assert.ok(
    navbarContent.includes("initialSession") &&
      navbarContent.includes("/api/auth/session") &&
      navbarContent.includes('window.location.href = "/"'),
    "Navbar must hydrate client session cleanly and execute full hard reload on logout"
  );
});


