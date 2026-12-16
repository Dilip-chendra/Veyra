import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GA_MEASUREMENT_ID,
  GA_STREAM_ID,
  isAnalyticsProductionHost,
  markAnalyticsDedupe,
  sanitizeAnalyticsPath,
  scrubAnalyticsParams,
} from "../src/lib/analytics.ts";

test("GA4 Integration: Uses exact G-Y385FZNN4X and removes legacy GA tags cleanly", () => {
  assert.equal(GA_MEASUREMENT_ID, "G-Y385FZNN4X");
  assert.equal(GA_STREAM_ID, "16559315212");

  const layoutSrc = fs.readFileSync(path.resolve("src/app/layout.tsx"), "utf8");
  assert.ok(!layoutSrc.includes("G-22M8L5B6QG"), "Legacy GA ID must not exist in layout.tsx");
  assert.ok(layoutSrc.includes("GoogleAnalyticsConsent"), "Consent-aware GA component must mount in root layout");
  assert.equal(
    (layoutSrc.match(/googletagmanager\.com\/gtag\/js/g) || []).length,
    0,
    "Root layout must not hardcode raw unconditional gtag script tags"
  );

  const wranglerSrc = fs.readFileSync(path.resolve("wrangler.jsonc"), "utf8");
  const parsed = JSON.parse(wranglerSrc.replace(/^\s*\/\/.*$/gm, ""));
  assert.equal(parsed.vars.NEXT_PUBLIC_GA_MEASUREMENT_ID, "G-Y385FZNN4X");
  assert.equal(
    parsed.env?.staging?.vars?.NEXT_PUBLIC_GA_MEASUREMENT_ID || "",
    "",
    "Staging Worker must not inject production GA measurement ID"
  );
});

test("GA4 Host & Automation Filtering: Tracks production veyrai.world only", () => {
  assert.equal(isAnalyticsProductionHost("veyrai.world", { webdriver: false }), true);
  assert.equal(isAnalyticsProductionHost("www.veyrai.world", { webdriver: false }), true);

  assert.equal(isAnalyticsProductionHost("veyrai.world", { webdriver: true }), false);
  assert.equal(isAnalyticsProductionHost("localhost", { webdriver: false }), false);
  assert.equal(isAnalyticsProductionHost("127.0.0.1:3000", { webdriver: false }), false);
  assert.equal(
    isAnalyticsProductionHost("veyra-staging.soultech351.workers.dev", { webdriver: false }),
    false
  );
  assert.equal(
    isAnalyticsProductionHost("preview.veyrai.world", { webdriver: false }),
    false
  );
  assert.equal(isAnalyticsProductionHost("veyra.vercel.app", { webdriver: false }), false);
});

test("GA4 Privacy & Deduplication: Scrubs PII, sensitive paths, invite tokens, and prevents duplicate conversions", () => {
  assert.equal(sanitizeAnalyticsPath("/org?inviteToken=secret123&orgId=org_abc"), "/org");
  assert.equal(sanitizeAnalyticsPath("/interviews/cm12345abc/report"), "/interviews/[session]/report");
  assert.equal(sanitizeAnalyticsPath("/referral/MYCODE123"), "/referral/[code]");
  assert.equal(sanitizeAnalyticsPath("/jobs/senior-sde-india"), "/jobs/senior-sde-india");

  const clean = scrubAnalyticsParams({
    plan_tier: "pro",
    currency: "INR",
    value: 999,
    email: "candidate@example.com",
    inviteToken: "abc_secret",
    transcript: "confidential answer",
    orgName: "Demo Training Institute Alpha",
    overallScore: 88,
    safeNote: "contains@email.com",
  });

  assert.deepEqual(clean, {
    plan_tier: "pro",
    currency: "INR",
    value: 999,
  });

  assert.equal(markAnalyticsDedupe("purchase:order_001"), true);
  assert.equal(markAnalyticsDedupe("purchase:order_001"), false);
  assert.equal(markAnalyticsDedupe("purchase:order_002"), true);
});
