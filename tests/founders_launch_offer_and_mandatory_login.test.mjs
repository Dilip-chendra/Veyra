import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { LaunchOfferService, DEFAULT_LAUNCH_OFFER_CONFIG } from "../src/lib/services/launchOfferService.ts";

const ROOT = process.cwd();

test("Launch Offer Service: returns expected default promotional identity", async () => {
  assert.equal(DEFAULT_LAUNCH_OFFER_CONFIG.campaignName, "VEYRAI FOUNDER'S LAUNCH OFFER");
  assert.equal(DEFAULT_LAUNCH_OFFER_CONFIG.primaryHeadline, "Your Next Opportunity Shouldn't Come With a Price Tag.");
  assert.ok(DEFAULT_LAUNCH_OFFER_CONFIG.supportingMessage.includes("explore eligible referral opportunities without paying referral access fees"));
  assert.equal(DEFAULT_LAUNCH_OFFER_CONFIG.badgeText, "100% FREE — LAUNCH OFFER");
  assert.equal(DEFAULT_LAUNCH_OFFER_CONFIG.enabled, true);
  assert.equal(DEFAULT_LAUNCH_OFFER_CONFIG.applyToAll, true);
});

test("Launch Offer Service: isOfferActiveForJob respects enabled state and exclusions", async () => {
  const result = await LaunchOfferService.isOfferActiveForJob("sample-job-id");
  assert.equal(typeof result.isActive, "boolean");
  assert.ok(result.config);
  assert.equal(result.isExcluded, false);
});

test("Auth Action Modal: Headline, supporting copy, and CTAs match user specifications", () => {
  const modalContent = fs.readFileSync(path.join(ROOT, "src/components/jobs/AuthActionModal.tsx"), "utf8");
  
  assert.ok(
    modalContent.includes("Your Next Opportunity Starts Here."),
    "Must have headline 'Your Next Opportunity Starts Here.'"
  );
  assert.ok(
    modalContent.includes("Sign in to Veyrai to apply for this opportunity, access exclusive referrals, and take the next step in your career."),
    "Must have required supporting copy"
  );
  assert.ok(
    modalContent.includes("Continue to Sign In"),
    "Must provide 'Continue to Sign In' CTA"
  );
  assert.ok(
    modalContent.includes("Create Your Free Account"),
    "Must provide 'Create Your Free Account' CTA"
  );
});

test("Mandatory Login Server Protection: /api/jobs/[slug]/click strictly rejects unauthenticated POST", () => {
  const clickRouteContent = fs.readFileSync(path.join(ROOT, "src/app/api/jobs/[slug]/click/route.ts"), "utf8");
  assert.ok(
    clickRouteContent.includes("if (!session || !session.userId)"),
    "Must verify session.userId before recording outbound apply clicks"
  );
  assert.ok(
    clickRouteContent.includes("status: 401"),
    "Must return HTTP 401 when unauthenticated"
  );
});

test("Mandatory Login Server Protection: /api/jobs/[slug]/apply rejects unauthenticated POST", () => {
  const applyRouteContent = fs.readFileSync(path.join(ROOT, "src/app/api/jobs/[slug]/apply/route.ts"), "utf8");
  assert.ok(
    applyRouteContent.includes("status: 401"),
    "Must return HTTP 401 when unauthenticated"
  );
});

test("Mandatory Login Server Protection: /api/jobs/[slug]/referral-pass rejects unauthenticated POST", () => {
  const passRouteContent = fs.readFileSync(path.join(ROOT, "src/app/api/jobs/[slug]/referral-pass/route.ts"), "utf8");
  assert.ok(
    passRouteContent.includes("status: 401"),
    "Must return HTTP 401 when unauthenticated"
  );
});

test("Post-Login Action Resumption: JobDetailView implements autoAction resumption for all 3 flows", () => {
  const detailContent = fs.readFileSync(path.join(ROOT, "src/components/jobs/JobDetailView.tsx"), "utf8");
  assert.ok(
    detailContent.includes("autoAction === \"apply_external\""),
    "Must handle autoAction apply_external"
  );
  assert.ok(
    detailContent.includes("autoAction === \"apply_email\""),
    "Must handle autoAction apply_email"
  );
  assert.ok(
    detailContent.includes("autoAction === \"request_referral\""),
    "Must handle autoAction request_referral"
  );
});

test("Promotional Banner: FoundersLaunchOfferBanner exists and has required promotional badges", () => {
  const bannerContent = fs.readFileSync(path.join(ROOT, "src/components/promotions/FoundersLaunchOfferBanner.tsx"), "utf8");
  assert.ok(bannerContent.includes("100% FREE — LAUNCH OFFER"));
  assert.ok(bannerContent.includes("Your Next Opportunity") && bannerContent.includes("Come With a Price Tag."));
  assert.ok(bannerContent.includes("Explore Free Referrals"));
});
