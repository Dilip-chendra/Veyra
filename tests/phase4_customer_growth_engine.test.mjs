import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { parseCsvInviteLines, MAX_BULK_INVITE_BATCH } from "../src/lib/services/bulkInvitationService.ts";
import {
  normalizeTrafficSource,
  sanitizeAggregateDimension,
  sanitizeClientBeaconDimension,
  resolveAnalyticsGeoPolicy,
} from "../src/lib/services/siteAnalyticsHelpers.ts";
import {
  isAnalyticsProductionHost,
  readStoredAnalyticsConsent,
  sanitizeAnalyticsPath,
  scrubAnalyticsParams,
} from "../src/lib/analytics.ts";

const ROOT = process.cwd();

test("Phase 4 CSV Parser: validates rows, skips header, detects duplicates, rejects invalid emails, enforces max batch 25", () => {
  const rows = [
    "email,role,cohortGroup",
    "Alice@Uni.edu,STUDENT_CANDIDATE,Batch-A",
    "alice@uni.edu,STUDENT_CANDIDATE,Batch-A",
    "bad-email-format,STUDENT_CANDIDATE,Batch-A",
    "Trainer@Uni.edu,TRAINER_RECRUITER,Faculty",
  ];
  for (let i = 0; i < 30; i++) {
    rows.push(`student${i}@uni.edu,STUDENT_CANDIDATE,Batch-B`);
  }

  const parsed = parseCsvInviteLines(rows.join("\n"));
  assert.equal(parsed.validRows.length, MAX_BULK_INVITE_BATCH);
  assert.equal(parsed.duplicateInCsv.length, 1);
  assert.equal(parsed.invalidRows.length, 1);
  assert.equal(parsed.truncatedCount, 7); // 2 valid + 30 loop - 25 cap = 7 truncated
  assert.equal(parsed.validRows[0].email, "alice@uni.edu");
  assert.equal(parsed.validRows[1].orgRole, "TRAINER_RECRUITER");
  assert.equal(parsed.validRows[1].cohortGroup, "Faculty");
});

test("Phase 4 Analytics Privacy: sanitizes paths & traffic sources cleanly without leaking tokens or PII", () => {
  assert.equal(sanitizeAnalyticsPath("/demo/abcdef1234567890?utm=1"), "/demo/[token]");
  assert.equal(sanitizeAggregateDimension("PAGE_VIEW", "/p/code-academy?inviteToken=secret"), "/p/[portal]");
  assert.equal(sanitizeAggregateDimension("EVENT", "demo_created"), "demo_created");
  assert.equal(sanitizeClientBeaconDimension("EVENT", "demo_created"), null);
  assert.equal(sanitizeClientBeaconDimension("EVENT", "purchase"), null);
  assert.equal(sanitizeClientBeaconDimension("EVENT", "sign_up"), null);
  assert.equal(sanitizeClientBeaconDimension("EVENT", "studio_viewed"), "studio_viewed");
  assert.equal(resolveAnalyticsGeoPolicy(null).optInRequired, true);
  assert.equal(resolveAnalyticsGeoPolicy("XX").optInRequired, true);
  assert.equal(resolveAnalyticsGeoPolicy("DE").optInRequired, true);
  assert.equal(resolveAnalyticsGeoPolicy("US", "CA").optInRequired, true);
  assert.equal(resolveAnalyticsGeoPolicy("US", "NY").optInRequired, false);
  assert.equal(sanitizeAggregateDimension("EVENT", "unlisted_custom_event"), null);
  assert.equal(normalizeTrafficSource("https://www.google.com/search?q=veyrai+private+query"), "google");
  assert.equal(normalizeTrafficSource("https://www.linkedin.com/feed/"), "linkedin");
  assert.equal(normalizeTrafficSource(""), "direct");

  const scrubbed = scrubAnalyticsParams({
    org_type: "TRAINING_INSTITUTE",
    contactEmail: "secret@org.com",
    email: "user@test.com",
    inviteToken: "abc",
  });
  assert.deepEqual(scrubbed, { org_type: "TRAINING_INSTITUTE" });
});

test("Phase 4 Jurisdiction-Aware Consent: respects EEA opt-in default unset, DNT/GPC, and never blocks site entry", () => {
  const prevWindow = globalThis.window;
  const prevNavigator = globalThis.navigator;
  const origDTF = Intl.DateTimeFormat;

  try {
    // 1. Europe timezone with unset choice -> returns "unset" (GA4 stays disabled, non-blocking)
    Intl.DateTimeFormat = function MockEuropeIntl() {
      return { resolvedOptions: () => ({ timeZone: "Europe/Berlin" }) };
    };
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: { getItem: () => null } },
      configurable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { doNotTrack: "0", globalPrivacyControl: false, webdriver: false },
      configurable: true,
    });
    assert.equal(readStoredAnalyticsConsent(), "unset");

    // 2. Missing server policy MUST NOT auto-enable GA4 from browser timezone alone ("unset")
    Intl.DateTimeFormat = function MockNonEuIntl() {
      return { resolvedOptions: () => ({ timeZone: "America/New_York" }) };
    };
    assert.equal(readStoredAnalyticsConsent(null), "unset");

    // 2b. Confirmed non-opt-in server policy + matching timezone -> "granted"
    assert.equal(readStoredAnalyticsConsent({ optInRequired: false, country: "US" }), "granted");

    // 2c. Europe timezone with server opt-in false -> still blocked conservatively ("unset")
    Intl.DateTimeFormat = function MockEuropeMismatch() {
      return { resolvedOptions: () => ({ timeZone: "Europe/Berlin" }) };
    };
    assert.equal(readStoredAnalyticsConsent({ optInRequired: false, country: "US" }), "unset");

    // 3. Global Privacy Control active -> "denied" everywhere
    Object.defineProperty(globalThis, "navigator", {
      value: { doNotTrack: "0", globalPrivacyControl: true, webdriver: false },
      configurable: true,
    });
    assert.equal(readStoredAnalyticsConsent(), "denied");

    assert.equal(isAnalyticsProductionHost("veyrai.world"), true);
    assert.equal(isAnalyticsProductionHost("veyra-staging.soultech351.workers.dev"), false);
  } finally {
    Intl.DateTimeFormat = origDTF;
    Object.defineProperty(globalThis, "window", { value: prevWindow, configurable: true });
    Object.defineProperty(globalThis, "navigator", { value: prevNavigator, configurable: true });
  }
});

test("Phase 4 RBAC, Token Hashing, Rate Limits & NoIndex Contracts", () => {
  const demosRoute = fs.readFileSync(path.join(ROOT, "src/app/api/admin/demos/route.ts"), "utf8");
  assert.match(demosRoute, /isFounderActor/);
  assert.match(demosRoute, /sha256/);

  const demoPage = fs.readFileSync(path.join(ROOT, "src/app/demo/[token]/page.tsx"), "utf8");
  assert.match(demoPage, /index:\s*false/);
  assert.match(demoPage, /REVOKED/);

  const pipelineRoute = fs.readFileSync(path.join(ROOT, "src/app/api/admin/pipeline/route.ts"), "utf8");
  assert.match(pipelineRoute, /isFounderActor/);
  assert.match(pipelineRoute, /NEW_ENQUIRY/);
  assert.match(pipelineRoute, /CUSTOMER_CONVERTED/);

  const bulkRoute = fs.readFileSync(path.join(ROOT, "src/app/api/org/invitations/bulk/route.ts"), "utf8");
  assert.match(bulkRoute, /MAX_BULK_INVITE_BATCH/);
  assert.match(bulkRoute, /429/);

  const edgeRouter = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeApiRouter.ts"), "utf8");
  assert.match(edgeRouter, /\/api\/analytics\/collect/);
  assert.match(edgeRouter, /handleAdminDemosGet/);
  assert.match(edgeRouter, /handleAdminPipelineGet/);
  assert.match(edgeRouter, /handleOrgInvitationsBulkPost/);

  const adminPage = fs.readFileSync(path.join(ROOT, "src/app/admin/page.tsx"), "utf8");
  assert.doesNotMatch(adminPage, /827 \+|841 \+/);
});
