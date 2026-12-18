/**
 * tests/ai_ecosystem_showcase.test.mjs
 *
 * Comprehensive Verification Suite for Veyrai's Global AI Model Ecosystem Showcase,
 * Multi-Provider Registry Accuracy, Application-Wide Placements & 8-Month Launch Offer.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  AIProviderRegistry,
  AI_PROVIDER_ECOSYSTEM,
} from "../src/lib/ai/providerRegistry.ts";

const ROOT = process.cwd();

test("1. Supplied Brand Logos Exist Locally with Valid Non-Zero Dimensions", () => {
  const expectedFiles = [
    "cartesia.png",
    "sarvam-ai.png",
    "openai.png",
    "claude.png",
    "gemini.png",
    "mistral.png",
    "qwen.png",
    "deepseek.png",
    "moonshot.jpg",
  ];

  for (const fname of expectedFiles) {
    const full = path.join(ROOT, "public", "ecosystem", fname);
    assert.ok(fs.existsSync(full), `Expected local ecosystem asset missing: ${fname}`);
    const stat = fs.statSync(full);
    assert.ok(stat.size > 1500, `Asset ${fname} appears corrupted or too small (${stat.size} bytes)`);
  }
});

test("2. AIProviderRegistry Enforces Cartesia-First Truthfulness & Isolates Disabled External Models", () => {
  assert.equal(AI_PROVIDER_ECOSYSTEM.length, 9);

  const grouped = AIProviderRegistry.getProvidersByCategory();
  assert.equal(grouped.directProviders.length, 0, "Direct external bypass providers must be disabled by default under Cartesia-First policy");
  assert.ok(grouped.cartesiaManagedAgents.length >= 3, "Cartesia Managed Agents must include OpenAI, Claude, and Gemini");
  assert.ok(grouped.voiceSpeechInfrastructure.length >= 1, "Core voice infra must include Cartesia");
  assert.ok(grouped.experimentalPlanned.length >= 5, "Policy-disabled & planned providers (Qwen, Mistral, Sarvam, DeepSeek, Moonshot) must be isolated");

  const active = AIProviderRegistry.getActiveProviders();
  const orbit = AIProviderRegistry.getOrbitShowcaseProviders();

  // DeepSeek and Moonshot Kimi MUST be flagged Planned & NOT active
  const deepseek = AIProviderRegistry.getProviderById("deepseek");
  const moonshot = AIProviderRegistry.getProviderById("moonshot");
  assert.equal(deepseek?.isIntegrated, false);
  assert.equal(deepseek?.publicDisplayStatus, "PLANNED");
  assert.equal(moonshot?.isIntegrated, false);
  assert.equal(moonshot?.publicDisplayStatus, "PLANNED");

  assert.equal(active.some((p) => p.providerId === "deepseek"), false);
  assert.equal(active.some((p) => p.providerId === "moonshot"), false);
  assert.equal(orbit.some((p) => p.providerId === "deepseek"), false);
  assert.equal(orbit.some((p) => p.providerId === "moonshot"), false);

  // Live interview context must ONLY show active verified infra
  const liveProviders = AIProviderRegistry.getProvidersForContext("live_interview");
  assert.ok(liveProviders.every((p) => p.isIntegrated && p.publicDisplayStatus === "ACTIVE"));

  // Every registry entry must reference an actual existing logo asset on disk
  for (const p of AI_PROVIDER_ECOSYSTEM) {
    const assetPath = path.join(ROOT, "public", p.logoAsset.replace(/^\//, ""));
    assert.ok(fs.existsSync(assetPath), `Registry asset missing on disk: ${p.logoAsset}`);
  }
});

test("3. Hero Viewport: Above-the-Fold Ecosystem Showcase & 8-Month Free Offer", () => {
  const heroSrc = fs.readFileSync(path.join(ROOT, "src/components/landing/HeroExperience.tsx"), "utf8");
  const landingSrc = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
  const navbarSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Navbar.tsx"), "utf8");
  const orbitSrc = fs.readFileSync(path.join(ROOT, "src/components/ai/AIProviderOrbit.tsx"), "utf8");
  const heroOfferSrc = fs.readFileSync(path.join(ROOT, "src/components/promotions/FoundingAccessHero.tsx"), "utf8");
  const lowerOfferSrc = fs.readFileSync(path.join(ROOT, "src/components/promotions/FoundingAccessLandingSection.tsx"), "utf8");

  // Required hero ecosystem copy
  assert.match(heroSrc, /THE INTELLIGENCE BEHIND VEYRAI/);
  assert.match(heroSrc, /One Platform\. Multiple Leading AI Models\. Endless Possibilities\./);
  assert.match(heroSrc, /<AIProviderOrbit/);
  assert.match(heroSrc, /Explore the AI technologies powering Veyrai/);
  assert.match(heroSrc, /<FoundingAccessHero/);

  // Primary reference visual characteristics: overlapping circles + diagonal lines + glow + animation
  assert.match(orbitSrc, /<line/);
  assert.match(orbitSrc, /rounded-full/);
  assert.match(orbitSrc, /-ml-3/);

  // Founding Access copy & CTAs
  assert.match(heroOfferSrc, /VEYRAI FOUNDING ACCESS/);
  assert.match(heroOfferSrc, /8 MONTHS FREE\. YOUR NEXT CHAPTER STARTS HERE\./);
  assert.match(heroOfferSrc, /CLAIM YOUR FREE ACCESS/);
  assert.match(heroOfferSrc, /EXPLORE THE PLATFORM/);

  // Announcement bar & lower landing page section
  assert.match(navbarSrc, /FoundingAccessAnnouncementBar/);
  assert.match(landingSrc, /FoundingAccessLandingSection/);
  assert.match(lowerOfferSrc, /8 exact calendar months/i);
  assert.match(lowerOfferSrc, /Zero Auto-Renewal/i);
});

test("4. Application-Wide Placement Coverage (5A–5L & Section 6 Live Interview)", () => {
  const placements = [
    ["src/app/dashboard/page.tsx", /AIProviderStack/],
    ["src/app/dashboard/page.tsx", /AIProviderInformationPanel/],
    ["src/app/dashboard/page.tsx", /FoundingAccessDashboardBadge/],
    ["src/app/interviews/new/page.tsx", /AIModelToolbar/],
    ["src/components/interview/SecureAssessmentModal.tsx", /AIModelToolbar/],
    ["src/components/interview/LiveRoom.tsx", /AIInfrastructureBadge/],
    ["src/app/coding/page.tsx", /AIModelToolbar/],
    ["src/app/system-design/page.tsx", /AIModelToolbar/],
    ["src/app/resumes/page.tsx", /AIModelToolbar/],
    ["src/app/projects/page.tsx", /AIModelToolbar/],
    ["src/app/interviews/[id]/report/page.tsx", /AIModelToolbar/],
    ["src/app/settings/page.tsx", /AIProviderInformationPanel/],
    ["src/components/layout/Footer.tsx", /AIModelToolbar/],
    ["src/app/signup/page.tsx", /FoundingAccessSignupReminder/],
    ["src/app/login/page.tsx", /AIProviderStack/],
  ];

  for (const [relPath, pattern] of placements) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.match(content, pattern, `Expected ${pattern} in ${relPath}`);
  }

  // Verify LiveRoom strictly respects existing test boundary (no marketing blobs directly in LiveRoom)
  const liveRoomSrc = fs.readFileSync(path.join(ROOT, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.equal(liveRoomSrc.includes("/ecosystem/cartesia.png"), false);
  assert.equal(liveRoomSrc.includes("TechnologyEcosystemSection"), false);

  // Verify Live Infrastructure Badge copy
  const badgeSrc = fs.readFileSync(path.join(ROOT, "src/components/ai/AIInfrastructureBadge.tsx"), "utf8");
  assert.match(badgeSrc, /Powered by Veyrai AI Infrastructure/);
  assert.match(badgeSrc, /Learn about the AI technologies behind this interview\./);

  // Reduced motion support in CSS
  const cssSrc = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
  assert.match(cssSrc, /prefers-reduced-motion:\s*reduce/);
  assert.match(cssSrc, /animate-ai-float/);
});

test("5. Zero False Endorsements or Fake Marketing Scarcity Claims", () => {
  const filesToAudit = [
    "src/lib/ai/providerRegistry.ts",
    "src/components/ai/AIProviderOrbit.tsx",
    "src/components/ai/AIProviderInformationPanel.tsx",
    "src/components/promotions/FoundingAccessHero.tsx",
    "src/components/promotions/FoundingAccessLandingSection.tsx",
  ];

  const prohibited = [
    /all the world's best models/i,
    /official partner/i,
    /sponsored by/i,
    /investor in veyrai/i,
  ];

  for (const rel of filesToAudit) {
    const txt = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of prohibited) {
      assert.equal(pat.test(txt), false, `Found prohibited wording ${pat} in ${rel}`);
    }
  }
});
