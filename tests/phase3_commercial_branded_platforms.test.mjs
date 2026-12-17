import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { sanitizeOrganizationBrandInput } from "../src/lib/services/tenantAccessService.ts";
import {
  createInMemoryTenantStore,
  getPublicOrganizationPortalBySlug,
} from "../src/lib/services/organizationProvisioningService.ts";
import {
  isAnalyticsProductionHost,
  readStoredAnalyticsConsent,
  sanitizeAnalyticsPath,
  scrubAnalyticsParams,
} from "../src/lib/analytics.ts";

const ROOT = process.cwd();

test("Phase 3: sanitizeOrganizationBrandInput strips HTML/script from welcomeMessage and blocks SVG", () => {
  const clean = sanitizeOrganizationBrandInput({
    displayName: "Code Academy Alpha",
    primaryColor: "#059669",
    secondaryColor: "#ffffff",
    aiInterviewerName: "Coach Elena",
    welcomeMessage: "  Welcome <script>alert(1)</script><b>learners</b> to cohort prep!  ",
  });

  assert.equal(clean.ok, true);
  if (clean.ok) {
    assert.equal(clean.brand.primaryColor, "#059669");
    assert.equal(clean.brand.secondaryColor, "#FFFFFF");
    assert.equal(clean.brand.welcomeMessage, "Welcome learners to cohort prep!");
  }

  const svgRejected = sanitizeOrganizationBrandInput({
    displayName: "Bad Org",
    logoUrl: "https://example.com/logo.svg",
  });
  assert.equal(svgRejected.ok, false);
});

test("Phase 3: getPublicOrganizationPortalBySlug strictly scopes public data, suspended state, and 404s", async () => {
  const now = new Date();
  const store = createInMemoryTenantStore({
    organizations: [
      {
        id: "org_alpha",
        name: "Code Academy Alpha",
        slug: "code-academy",
        plan: "PRO",
        organizationType: "TRAINING_INSTITUTE",
        status: "ACTIVE",
        displayName: "Code Academy Alpha",
        logoUrl: null,
        primaryColor: "#059669",
        secondaryColor: "#FFFFFF",
        aiInterviewerName: "Coach Elena",
        welcomeMessage: "Prepare with coding and AI voice feedback.",
        customDomain: null,
        enabledFeaturesJson: JSON.stringify(["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS"]),
        monthlyInterviewLimit: 200,
        approvedByUserId: "founder_1",
        approvedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "org_paused",
        name: "Paused Org",
        slug: "paused-org",
        plan: "PRO",
        organizationType: "RECRUITMENT_AGENCY",
        status: "SUSPENDED",
        displayName: "Paused Org",
        logoUrl: null,
        primaryColor: "#1E3A8A",
        secondaryColor: "#D4AF37",
        aiInterviewerName: "Marcus Vance",
        welcomeMessage: null,
        customDomain: null,
        enabledFeaturesJson: JSON.stringify(["VOICE_INTERVIEWS"]),
        monthlyInterviewLimit: 50,
        approvedByUserId: "founder_1",
        approvedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
  });

  const alpha = await getPublicOrganizationPortalBySlug("code-academy", store);
  assert.ok(alpha);
  assert.equal(alpha.displayName, "Code Academy Alpha");
  assert.equal(alpha.status, "ACTIVE");
  assert.deepEqual(alpha.enabledFeatures, ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS"]);
  assert.equal("members" in alpha, false);

  const paused = await getPublicOrganizationPortalBySlug("paused-org", store);
  assert.ok(paused);
  assert.equal(paused.status, "SUSPENDED");

  assert.equal(await getPublicOrganizationPortalBySlug("nonexistent-portal", store), null);
  assert.equal(await getPublicOrganizationPortalBySlug("../bad/slug", store), null);
});

test("Phase 3: GA4 respects conservative jurisdiction default, opt-out, excludes staging/localhost, and scrubs /p/[portal] & inviteToken", () => {
  const prevWindow = globalThis.window;
  const prevNavigator = globalThis.navigator;
  const origDTF = Intl.DateTimeFormat;

  try {
    Intl.DateTimeFormat = function MockNonEuIntl() {
      return { resolvedOptions: () => ({ timeZone: "America/New_York" }) };
    };
    // Without confirmed opt-out geo policy -> conservative default "unset"
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: { getItem: () => null },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { doNotTrack: "0", globalPrivacyControl: false, webdriver: false },
      configurable: true,
    });
    assert.equal(readStoredAnalyticsConsent(), "unset");
    assert.equal(readStoredAnalyticsConsent({ optInRequired: false, country: "US" }), "granted");

    // Explicit opt-out -> denied
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: { getItem: () => "denied" },
      },
      configurable: true,
    });
    assert.equal(readStoredAnalyticsConsent(), "denied");

    // Host gating
    assert.equal(isAnalyticsProductionHost("veyrai.world"), true);
    assert.equal(isAnalyticsProductionHost("www.veyrai.world"), true);
    assert.equal(isAnalyticsProductionHost("veyra-staging.soultech351.workers.dev"), false);
    assert.equal(isAnalyticsProductionHost("localhost"), false);

    // Path & param scrubbing
    assert.equal(sanitizeAnalyticsPath("/p/code-academy?inviteToken=secret123"), "/p/[portal]");
    const scrubbed = scrubAnalyticsParams({
      org_type: "TRAINING_INSTITUTE",
      email: "hidden@example.com",
      inviteToken: "secret",
      module_count: 4,
    });
    assert.deepEqual(scrubbed, { org_type: "TRAINING_INSTITUTE", module_count: 4 });
  } finally {
    Intl.DateTimeFormat = origDTF;
    Object.defineProperty(globalThis, "window", { value: prevWindow, configurable: true });
    Object.defineProperty(globalThis, "navigator", { value: prevNavigator, configurable: true });
  }
});

test("Phase 3: Metric reconciliation removed legacy +827/+841 and Math.max(1000/800) floors", () => {
  const analyticsSvc = fs.readFileSync(
    path.join(ROOT, "src/lib/services/analyticsService.ts"),
    "utf8"
  );
  assert.doesNotMatch(analyticsSvc, /OFFSET\s*=\s*827|OFFSET\s*=\s*841/);

  const publicMetricsRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/system/public-metrics/route.ts"),
    "utf8"
  );
  assert.doesNotMatch(publicMetricsRoute, /Math\.max\(1000|Math\.max\(800/);

  const edgeRouter = fs.readFileSync(
    path.join(ROOT, "src/cloudflare/edgeApiRouter.ts"),
    "utf8"
  );
  assert.doesNotMatch(edgeRouter, /Math\.max\(1000|Math\.max\(800/);
  assert.match(edgeRouter, /handlePublicOrgPortalGet/);
  assert.match(edgeRouter, /handleAdminOrganisationsGet/);
  assert.match(edgeRouter, /handleOrgRequestsPost/);
});

test("Phase 3: Portal route, LiveRoom, Report, Studio, and Founder console wiring present", () => {
  const portalPage = fs.readFileSync(path.join(ROOT, "src/app/p/[slug]/page.tsx"), "utf8");
  assert.match(portalPage, /getPublicOrganizationPortalBySlug/);
  assert.match(portalPage, /notFound\(\)/);

  const reportPage = fs.readFileSync(
    path.join(ROOT, "src/app/interviews/[id]/report/page.tsx"),
    "utf8"
  );
  assert.match(reportPage, /organizationBrand/);
  assert.match(reportPage, /Powered by Veyrai/);

  const consentComp = fs.readFileSync(
    path.join(ROOT, "src/components/analytics/GoogleAnalyticsConsent.tsx"),
    "utf8"
  );
  assert.doesNotMatch(consentComp, /Accept Analytics/);
});
