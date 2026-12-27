import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Release Closure Security: Zod upgraded to >=4.6.7 resolving GHSA-mrhx-c7xc-m3w5 cleanly", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
  const zodInstalled = lock.packages?.["node_modules/zod"]?.version || "";
  assert.match(zodInstalled, /^4\.(?:[6-9]|\d{2,})\./, `Expected root zod >= 4.6.x, found ${zodInstalled}`);
  assert.ok(!String(pkg.dependencies?.zod || "").startsWith("^3."), "package.json must track zod v4");
});

test("Release Closure UI A: Navbar excludes /edge-shell/org-portal and /edge-shell/demo-preview preventing React #418", () => {
  const navSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Navbar.tsx"), "utf8");
  assert.match(navSrc, /pathname === "\/edge-shell\/org-portal"/);
  assert.match(navSrc, /pathname === "\/edge-shell\/demo-preview"/);
});

test("Release Closure UI B: Footer disables background RSC prefetch & category edge shell handles canonical categories", () => {
  const footerSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Footer.tsx"), "utf8");
  assert.match(footerSrc, /href="\/jobs\/category\/fresher-jobs" prefetch=\{false\}/);
  assert.match(footerSrc, /href="\/jobs\/category\/ai-ml-jobs" prefetch=\{false\}/);

  const routerSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeApiRouter.ts"), "utf8");
  assert.match(routerSrc, /url\.searchParams\.has\("_rsc"\)\s*\|\|\s*request\.headers\.get\("RSC"\)\s*===\s*"1"/);

  const edgeJobsSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeJobs.ts"), "utf8");
  assert.match(edgeJobsSrc, /VIRTUAL_JOB_CATEGORIES/);
  const catPageSrc = fs.readFileSync(path.join(ROOT, "src/app/jobs/category/[category]/page.tsx"), "utf8");
  assert.match(catPageSrc, /VIRTUAL_CATEGORY_FALLBACKS/);
});

test("Release Closure LiveRoom UX: Preflight banner clears cleanly after mic+camera grant & AI card uses opaque surface", () => {
  const modalSrc = fs.readFileSync(path.join(ROOT, "src/components/interview/SecureAssessmentModal.tsx"), "utf8");
  assert.match(modalSrc, /isMicReady && isCameraReady \?/);
  assert.match(modalSrc, /Camera &amp; Microphone Verified/);

  const badgeSrc = fs.readFileSync(path.join(ROOT, "src/components/ai/AIInfrastructureBadge.tsx"), "utf8");
  assert.ok(!badgeSrc.includes("bg-slate-950/98"), "Must not use invalid Tailwind v3 /98 opacity class");
  assert.match(badgeSrc, /bg-\[#0a0f1e\]/);
  assert.match(badgeSrc, /z-\[120\]/);

  const liveRoomSrc = fs.readFileSync(path.join(ROOT, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.match(liveRoomSrc, /<header className="relative bg-slate-900\/95 border-b border-slate-800 z-40/);
});

test("Release Closure Assessment Reliability: Deterministic calibration, candidate lock & prior score preservation", () => {
  const edgeIntSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeInterviews.ts"), "utf8");
  assert.match(edgeIntSrc, /temperature:\s*0,/);
  assert.match(edgeIntSrc, /seed:\s*42,/);
  assert.match(edgeIntSrc, /lockedFinalized:\s*!isPending/);
  assert.match(edgeIntSrc, /regenerationHistory/);
  assert.match(edgeIntSrc, /"REPORT_REGENERATED"/);

  const reportSrc = fs.readFileSync(path.join(ROOT, "src/app/interviews/[id]/report/page.tsx"), "utf8");
  assert.match(reportSrc, /Deliberately Regenerated/);
});

test("Production Launch Override: Pricing & Org Billing display Domestic + Coming-Soon International visibility safely", () => {
  const panelSrc = fs.readFileSync(
    path.join(ROOT, "src/components/checkout/PaymentMethodsVisibilitySection.tsx"),
    "utf8"
  );
  assert.match(panelSrc, /Domestic Payments/);
  assert.match(panelSrc, /Razorpay\s*·\s*INR/);
  assert.match(panelSrc, /Available/);
  assert.match(panelSrc, /International Payments/);
  assert.match(panelSrc, /Powered by Dodo Payments, pending activation/);
  assert.match(panelSrc, /Coming soon/);
  assert.match(panelSrc, /International billing is being prepared\. Contact our team to discuss global and institutional access\./);
  assert.match(panelSrc, /Contact our team/);
  assert.equal(panelSrc.includes("/api/billing/dodo/checkout"), false, "Visibility panel must never invoke Dodo checkout");
  assert.equal(panelSrc.includes("<input"), false, "Visibility panel must never collect card details");

  const pricingSrc = fs.readFileSync(path.join(ROOT, "src/app/pricing/page.tsx"), "utf8");
  assert.match(pricingSrc, /PaymentMethodsVisibilitySection/);
  assert.match(pricingSrc, /featureControls\.unapprovedInternationalPricing/);

  const orgSrc = fs.readFileSync(path.join(ROOT, "src/components/org/OrganisationWorkspaceClient.tsx"), "utf8");
  assert.match(orgSrc, /PaymentMethodsVisibilitySection/);
});

test("Ecosystem Credibility & Sign-In UI: 9 auth circular AI logos + Supported by (LiveKit/MongoDB/Yandex Cloud/Cartesia/Backblaze)", async () => {
  const { AIProviderRegistry } = await import("../src/lib/ai/providerRegistry.ts");
  const authProviders = AIProviderRegistry.getAllProviders();
  assert.equal(authProviders.length, 9, `Expected 9 circular AI logos for auth context, got ${authProviders.length}`);

  const loginSrc = fs.readFileSync(path.join(ROOT, "src/app/login/page.tsx"), "utf8");
  const signupSrc = fs.readFileSync(path.join(ROOT, "src/app/signup/page.tsx"), "utf8");
  assert.match(loginSrc, /<AIProviderStack/);
  assert.match(signupSrc, /<AIProviderStack/);
  assert.match(fs.readFileSync(path.join(ROOT, "src/components/ai/AIProviderStack.tsx"), "utf8"), /getAllProviders\(\)/);

  const infoPanelSrc = fs.readFileSync(path.join(ROOT, "src/components/ai/AIProviderInformationPanel.tsx"), "utf8");
  const studioSrc = fs.readFileSync(path.join(ROOT, "src/components/studio/YourStudioExperience.tsx"), "utf8");
  const commSrc = fs.readFileSync(path.join(ROOT, "src/components/marketing/CommercialPageLayout.tsx"), "utf8");
  for (const s of [infoPanelSrc, studioSrc, commSrc]) {
    assert.equal(s.toLowerCase().includes("supported through global startup programs"), false);
  }
  const footerSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Footer.tsx"), "utf8");
  assert.ok(footerSrc.includes("StartupProgramSupporters"), "Footer must include StartupProgramSupporters");
  assert.equal(studioSrc.includes("StartupProgramSupporters"), false, "YourStudio must not duplicate Footer StartupProgramSupporters");
  assert.equal(commSrc.includes("StartupProgramSupporters"), false, "CommercialPageLayout must not duplicate Footer StartupProgramSupporters");
});
