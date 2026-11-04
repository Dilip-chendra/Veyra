import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Issue 1: No paid purchase or credit paywall on JobDetailView referral cards", () => {
  const jobDetailViewPath = path.join(ROOT, "src/components/jobs/JobDetailView.tsx");
  const content = fs.readFileSync(jobDetailViewPath, "utf-8");

  // Verify that paid purchase and credit purchase prompts were completely removed
  assert.ok(!content.includes("PAID PURCHASE REQUIRED"), "Should not contain 'PAID PURCHASE REQUIRED'");
  assert.ok(!content.includes("Buy Interview Credit to Unlock"), "Should not contain 'Buy Interview Credit to Unlock'");
  assert.ok(!content.includes("Free credits received through Refer & Earn"), "Should not contain restriction on free credits");

  // Verify that the Founder's Launch Offer 100% Free card is rendered
  assert.ok(content.includes("100% FREE — LAUNCH OFFER"), "Should render 100% FREE — LAUNCH OFFER");
  assert.ok(content.includes("Request Free Referral Pass"), "Should render 'Request Free Referral Pass'");
  assert.ok(content.includes("Your Next Opportunity Shouldn&apos;t Come With a Price Tag."), "Should render launch offer slogan");
});

test("Issue 1: Referral pass API returns isEligible: true and LAUNCH_OFFER_ACTIVE even for guests", () => {
  const routePath = path.join(ROOT, "src/app/api/jobs/[slug]/referral-pass/route.ts");
  const content = fs.readFileSync(routePath, "utf-8");

  assert.ok(content.includes('isEligible: true'), "Guest response should declare isEligible: true");
  assert.ok(content.includes('reason: "LAUNCH_OFFER_ACTIVE"'), "Reason should be LAUNCH_OFFER_ACTIVE");
  assert.ok(content.includes('isLaunchOffer: true'), "isLaunchOffer should be true");
});

test("Issue 2: CompanyLogo component supports configurable background (LIGHT, DARK, TRANSPARENT)", () => {
  const logoPath = path.join(ROOT, "src/components/jobs/CompanyLogo.tsx");
  const content = fs.readFileSync(logoPath, "utf-8");

  assert.ok(content.includes('background?: "LIGHT" | "DARK" | "TRANSPARENT"'), "CompanyLogoProps must support background options");
  assert.ok(content.includes('bg-white border-slate-200/90'), "Must support light/white background styling");
  assert.ok(content.includes('bg-[#090d16] border-white/10'), "Must support dark/black background styling");
  assert.ok(content.includes('bg-slate-900/40 border-white/5'), "Must support transparent/glass background styling");
});

test("Issue 2: Admin forms and APIs support logoBackground configuration and live preview", () => {
  const adminJobsPage = path.join(ROOT, "src/app/admin/jobs/page.tsx");
  const pageContent = fs.readFileSync(adminJobsPage, "utf-8");
  assert.ok(pageContent.includes("logoBackground"), "Admin jobs create form must include logoBackground state");
  assert.ok(pageContent.includes("Logo Card Background Contrast"), "Admin create modal must include contrast toggle");

  const editModalPath = path.join(ROOT, "src/components/admin/EditJobModal.tsx");
  const modalContent = fs.readFileSync(editModalPath, "utf-8");
  assert.ok(modalContent.includes("logoBackground"), "EditJobModal must include logoBackground");
  assert.ok(modalContent.includes("Company Logo Background"), "EditJobModal must include contrast toggle");

  const apiRoutePath = path.join(ROOT, "src/app/api/admin/jobs/route.ts");
  const apiContent = fs.readFileSync(apiRoutePath, "utf-8");
  assert.ok(apiContent.includes("logoBackground: body.logoBackground || \"LIGHT\""), "Admin jobs POST must save logoBackground");

  const apiIdRoutePath = path.join(ROOT, "src/app/api/admin/jobs/[id]/route.ts");
  const apiIdContent = fs.readFileSync(apiIdRoutePath, "utf-8");
  assert.ok(apiIdContent.includes("updateData.logoBackground = body.logoBackground"), "Admin jobs PATCH must update logoBackground");
});

test("Issue 3: JobSearchBar has glassmorphism command bar styling, chevron indicators, and quick chips", () => {
  const searchBarPath = path.join(ROOT, "src/components/jobs/JobSearchBar.tsx");
  const content = fs.readFileSync(searchBarPath, "utf-8");

  // Chevron dropdown indicators
  assert.ok(content.includes("<ChevronDown"), "Must render custom ChevronDown arrows for dropdowns");
  
  // Quick-Discovery chips
  assert.ok(content.includes("100% Free Referrals"), "Must render 100% Free Referrals quick chip");
  assert.ok(content.includes("Remote Roles"), "Must render Remote Roles quick chip");
  assert.ok(content.includes("SDE Internships"), "Must render SDE Internships quick chip");
  assert.ok(content.includes("Fresher (2025/2026)"), "Must render Fresher quick chip");
  assert.ok(content.includes("AI & ML"), "Must render AI & ML quick chip");

  // Submit button styling
  assert.ok(content.includes("bg-gradient-to-r from-indigo-600"), "Must have sleek gradient submit button");
  assert.ok(content.includes("Clear filters"), "Must have clean filter clear action");
});
