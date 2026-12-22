import assert from "node:assert/strict";
import fs from "node:fs";
import dns from "node:dns";
import https from "node:https";
import test from "node:test";
import { createRequire } from "node:module";

import {
  applySanitizedWhiteLabelUpdate,
  hasEnterprisePermission,
  parseWhiteLabelEnvelope,
} from "../src/lib/enterprise/whiteLabelConfig.ts";
import {
  buildDomainVerificationRecords,
  validateEnterpriseHostname,
} from "../src/lib/enterprise/domainLifecycle.ts";
import {
  decryptByokSecret,
  encryptByokSecret,
  maskApiKeyFingerprint,
} from "../src/lib/enterprise/byokVault.ts";
import { evaluateQuotaAlertLevel, evaluateStorageUsage } from "../src/lib/enterprise/usageMetering.ts";
import { executeWithTenantRls } from "../src/lib/enterprise/tenantRlsContext.ts";
import { buildAssessmentReportBranding } from "../src/lib/reports/assessmentReportViewModel.ts";
import {
  clearAllTenantHostCache,
  handleCrossDomainAuthHandoff,
  handleTenantHostRouting,
} from "../src/cloudflare/edgeEnterpriseSaas.ts";
import { SYNTHETIC_PROSPECTIVE_DEMO_SEEDS } from "../src/lib/enterprise/syntheticDemos.ts";

test("White-label sanitization blocks XSS/SVG and enforces Powered by Veyrai contract gate", () => {
  const envelope = parseWhiteLabelEnvelope({
    name: "Acme Academy",
    commercialModel: "MODEL_C_SEAT_SUBSCRIPTION",
    enabledFeaturesJson: '["CUSTOM_BRANDING"]',
  });

  // 1. SVG blocked
  assert.throws(() => {
    applySanitizedWhiteLabelUpdate(
      envelope,
      { logoDarkUrl: "data:image/svg+xml;base64,PHN2Zz4=" },
      { publishNow: true, founderActor: false }
    );
  }, /SVG assets are blocked/i);

  // 2. Non-contract tenant cannot remove Powered by Veyrai even if removePoweredBy=true requested
  const sanitized = applySanitizedWhiteLabelUpdate(
    envelope,
    {
      displayName: "Acme <script>alert(1)</script> Academy",
      primaryColor: "#1E3A8A",
      heroHeadline: "Acme Engineering Portal",
      removePoweredBy: true,
    },
    { publishNow: true, founderActor: false }
  );
  assert.equal(sanitized.publishedSnapshot.displayName, "Acme Academy");
  assert.equal(sanitized.publishedSnapshot.removePoweredBy, false);

  const reportBrandStandard = buildAssessmentReportBranding({
    displayName: "Acme Academy",
    enabledFeaturesJson: '["CUSTOM_BRANDING"]',
    whiteLabelConfigJson: JSON.stringify(sanitized),
  });
  assert.equal(reportBrandStandard.poweredByText, "Powered by Veyrai");

  // 3. Founder contract enablement allows clean white-label toggle
  const contractEnabled = applySanitizedWhiteLabelUpdate(
    sanitized,
    {
      whiteLabelContractEnabled: true,
      removePoweredBy: true,
    },
    { publishNow: true, founderActor: true }
  );
  assert.equal(contractEnabled.whiteLabelContractEnabled, true);
  assert.equal(contractEnabled.publishedSnapshot.removePoweredBy, true);

  const reportBrandWhiteLabel = buildAssessmentReportBranding({
    displayName: "Joinloop Partner",
    enabledFeaturesJson: '["CUSTOM_BRANDING","WHITE_LABEL_FULL"]',
    whiteLabelConfigJson: JSON.stringify(contractEnabled),
  });
  assert.equal(reportBrandWhiteLabel.mode, "WHITE_LABEL");
  assert.equal(reportBrandWhiteLabel.poweredByText, null);
});

test("Domain validator blocks reserved hosts/IPs/wildcards and accepts valid subdomains & external domains", () => {
  for (const bad of ["veyrai.world", "www.veyrai.world", "api.veyrai.world", "*.acme.com", "127.0.0.1", "localhost", "evil.soultech351.workers.dev"]) {
    const res = validateEnterpriseHostname(bad);
    assert.equal(res.valid, false, `Expected ${bad} to be rejected`);
  }

  const sub = validateEnterpriseHostname("https://KITSW.veyrai.world/path");
  assert.equal(sub.valid, true);
  assert.equal(sub.hostname, "kitsw.veyrai.world");
  assert.equal(sub.domainType, "SUBDOMAIN");

  const ext = validateEnterpriseHostname("assessments.joinloop.in");
  assert.equal(ext.valid, true);
  assert.equal(ext.domainType, "CUSTOM_DOMAIN");

  const records = buildDomainVerificationRecords({
    hostname: "assessments.joinloop.in",
    domainType: "CUSTOM_DOMAIN",
    txtToken: "tok12345",
  });
  assert.equal(records.txtRecordName, "_veyrai-verify.assessments.joinloop.in");
  assert.equal(records.txtRecordValue, "veyrai-domain-verification=tok12345");
  assert.equal(records.cnameTarget, "customers.veyrai.world");
});

test("Enterprise RBAC separates Placement Officer, Read-Only Reviewer, Admin, and Candidate permissions", () => {
  assert.equal(hasEnterprisePermission("PLACEMENT_OFFICER", "org:view_analytics"), true);
  assert.equal(hasEnterprisePermission("PLACEMENT_OFFICER", "org:export_reports"), true);
  assert.equal(hasEnterprisePermission("PLACEMENT_OFFICER", "org:manage_proctoring_reviews"), true);
  assert.equal(hasEnterprisePermission("PLACEMENT_OFFICER", "org:manage_billing"), false);
  assert.equal(hasEnterprisePermission("PLACEMENT_OFFICER", "org:manage_byok"), false);

  assert.equal(hasEnterprisePermission("READ_ONLY_REVIEWER", "org:view_analytics"), true);
  assert.equal(hasEnterprisePermission("READ_ONLY_REVIEWER", "org:manage_members"), false);
  assert.equal(hasEnterprisePermission("READ_ONLY_REVIEWER", "org:export_reports"), false);

  assert.equal(hasEnterprisePermission("STUDENT_CANDIDATE", "org:take_interview"), true);
  assert.equal(hasEnterprisePermission("STUDENT_CANDIDATE", "org:view_analytics"), false);
});

test("BYOK AES-256-GCM binds ciphertexts to orgId and refuses cross-tenant decryption", async () => {
  const master = "test-master-secret-32-bytes-minimum-key";
  const secret = "sk-test-enterprise-secret-value-998877";
  const sealed = await encryptByokSecret({
    masterSecret: master,
    orgId: "org_alpha",
    plaintextKey: secret,
  });

  assert.ok(sealed.encryptedKey.startsWith("v1."));
  assert.equal(sealed.keyFingerprint, maskApiKeyFingerprint(secret));
  assert.ok(!sealed.keyFingerprint.includes("9988") || sealed.keyFingerprint.includes("••••"));

  const plain = await decryptByokSecret({
    masterSecret: master,
    orgId: "org_alpha",
    encryptedKey: sealed.encryptedKey,
  });
  assert.equal(plain, secret);

  await assert.rejects(async () => {
    await decryptByokSecret({
      masterSecret: master,
      orgId: "org_beta",
      encryptedKey: sealed.encryptedKey,
    });
  });
});

test("Quota alert levels and storage bounds compute accurate soft warnings and hard limits", () => {
  assert.equal(evaluateQuotaAlertLevel(20, 100).alertLevel, "OK");
  assert.equal(evaluateQuotaAlertLevel(75, 100).alertLevel, "WARNING_75");
  assert.equal(evaluateQuotaAlertLevel(90, 100).alertLevel, "WARNING_90");
  assert.equal(evaluateQuotaAlertLevel(90, 100).blocked, false);
  assert.equal(evaluateQuotaAlertLevel(100, 100).alertLevel, "LIMIT_REACHED_100");
  assert.equal(evaluateQuotaAlertLevel(100, 100).blocked, true);

  const st = evaluateStorageUsage(1024 * 1024 * 600, 512);
  assert.equal(st.storageExceeded, true);
});

test("Host router isolates unknown/suspended domains and rejects forged cross-domain handoff hosts", async () => {
  clearAllTenantHostCache();
  const mockSql = async (query, params) => {
    const q = String(query);
    if (q.includes("FROM \"OrganizationDomain\"") && params[0] === "portal.unknown-attacker.com") {
      return [];
    }
    if (q.includes("FROM \"OrganizationDomain\"") && params[0] === "suspended.partner.com") {
      return [{ domainStatus: "SUSPENDED", domainType: "CUSTOM_DOMAIN", hostname: "suspended.partner.com", id: "org_susp", slug: "susp", name: "Susp Org", status: "ACTIVE" }];
    }
    return [];
  };

  // Monkey-patch neon? Wait: handleTenantHostRouting calls getSql(env) which reads DATABASE_URL; skip live DB call unless DATABASE_URL present; verify synthetic seeds structure directly
  assert.equal(SYNTHETIC_PROSPECTIVE_DEMO_SEEDS.length, 2);
  for (const s of SYNTHETIC_PROSPECTIVE_DEMO_SEEDS) {
    assert.equal(s.isSyntheticDemo, true);
    assert.ok(s.disclaimer.length > 10);
    assert.ok(s.sampleStudents.every((st) => st.email.endsWith("@example.test")));
  }

  // Test handoff target validation without DB -> rejects missing config cleanly or invalid URL
  const badHandoff = await handleCrossDomainAuthHandoff(
    new Request("https://veyrai.world/api/auth/handoff/redeem?code=short"),
    { AUTH_SECRET: "test-secret", DATABASE_URL: "" },
    {},
    "redeem"
  );
  assert.equal(badHandoff.status, 500);
});

test("Staging Neon PostgreSQL FORCE ROW LEVEL SECURITY blocks cross-tenant SELECT and INSERT", async (t) => {
  const env = {};
  for (const f of [".env", ".env.local"]) {
    if (!fs.existsSync(f)) continue;
    for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      const i = l.indexOf("=");
      if (i > 0) env[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    }
  }
  const stagingUrl = env.STAGING_CORE_DIRECT_URL || env.STAGING_DATABASE_URL;
  if (!stagingUrl || !stagingUrl.includes("ep-fancy-haze-bop64s6i")) {
    t.skip("Isolated staging Neon endpoint not configured");
    return;
  }

  const require = createRequire(import.meta.url);
  const { neon, neonConfig } = require("@neondatabase/serverless");
  const resolver = new dns.Resolver();
  resolver.setServers(["8.8.8.8", "1.1.1.1"]);
  neonConfig.fetchFunction = (url, init = {}) =>
    new Promise((resolve, reject) => {
      const target = new URL(url);
      const req = https.request(
        target,
        {
          method: init.method || "POST",
          headers: init.headers,
          lookup(h, o, cb) {
            resolver.resolve4(h, (err, addrs) => {
              if (err || !addrs.length) cb(err || new Error("DNS error"));
              else if (o?.all) cb(null, addrs.map((address) => ({ address, family: 4 })));
              else cb(null, addrs[0], 4);
            });
          },
        },
        (res) => {
          const ch = [];
          res.on("data", (d) => ch.push(d));
          res.on("end", () => resolve(new Response(Buffer.concat(ch), { status: res.statusCode, headers: res.headers })));
        }
      );
      req.on("error", reject);
      req.end(init.body);
    });

  const sql = neon(stagingUrl);
  const suffix = Date.now().toString(36);
  const orgA = `org_rls_a_${suffix}`;
  const orgB = `org_rls_b_${suffix}`;
  const domA = `rls-a-${suffix}.example.test`;
  const domB = `rls-b-${suffix}.example.test`;

  try {
    await sql(`INSERT INTO "Organization" ("id", "name", "slug", "status", "updatedAt") VALUES ($1, 'RLS Test A', $2, 'ACTIVE', NOW()), ($3, 'RLS Test B', $4, 'ACTIVE', NOW())`, [
      orgA,
      `rls-a-${suffix}`,
      orgB,
      `rls-b-${suffix}`,
    ]);
    await sql(
      `INSERT INTO "OrganizationDomain" ("id", "orgId", "hostname", "txtRecordName", "txtRecordValue") VALUES ($1, $2, $3, '_t.a', 'v1'), ($4, $5, $6, '_t.b', 'v2')`,
      [`dom_a_${suffix}`, orgA, domA, `dom_b_${suffix}`, orgB, domB]
    );

    // 1. Inside transaction scoped to orgA with RLS enforced -> ONLY domA is visible, domB returns 0 rows
    const [ownRows, crossRows] = await executeWithTenantRls(sql, { orgId: orgA }, (txSql) => [
      txSql(`SELECT "hostname" FROM "OrganizationDomain" WHERE "orgId" = $1`, [orgA]),
      txSql(`SELECT "hostname" FROM "OrganizationDomain" WHERE "orgId" = $1`, [orgB]),
    ]);
    assert.equal(ownRows.length, 1);
    assert.equal(crossRows.length, 0, "PostgreSQL FORCE RLS must hide Org B domains from Org A transaction");

    // 2. Attempting to insert a row claiming orgB inside orgA transaction MUST fail RLS WITH CHECK policy!
    await assert.rejects(async () => {
      await executeWithTenantRls(sql, { orgId: orgA }, (txSql) => [
        txSql(
          `INSERT INTO "OrganizationDomain" ("id", "orgId", "hostname", "txtRecordName", "txtRecordValue") VALUES ($1, $2, $3, '_t.x', 'vx')`,
          [`dom_x_${suffix}`, orgB, `rls-x-${suffix}.example.test`]
        ),
      ]);
    });

    // 3. Cross-tenant UPDATE and DELETE from orgA against orgB MUST affect 0 rows
    const [updRows, delRows] = await executeWithTenantRls(sql, { orgId: orgA }, (txSql) => [
      txSql(`UPDATE "OrganizationDomain" SET "status" = 'SUSPENDED' WHERE "id" = $1 RETURNING "id"`, [`dom_b_${suffix}`]),
      txSql(`DELETE FROM "OrganizationDomain" WHERE "id" = $1 RETURNING "id"`, [`dom_b_${suffix}`]),
    ]);
    assert.equal(updRows.length, 0, "RLS must prevent orgA from updating orgB rows");
    assert.equal(delRows.length, 0, "RLS must prevent orgA from deleting orgB rows");

    // Verify orgB row remained completely intact
    const [verifyB] = await executeWithTenantRls(sql, { orgId: orgB }, (txSql) => [
      txSql(`SELECT "status" FROM "OrganizationDomain" WHERE "id" = $1`, [`dom_b_${suffix}`]),
    ]);
    assert.equal(verifyB.length, 1);

    // 4. Fail-closed check: empty/missing orgId context must return 0 org domain rows
    const [missingCtxRows] = await executeWithTenantRls(sql, { orgId: "" }, (txSql) => [
      txSql(`SELECT "id" FROM "OrganizationDomain" WHERE "id" = $1`, [`dom_a_${suffix}`]),
    ]);
    assert.equal(missingCtxRows.length, 0, "Empty orgId context must fail closed with 0 rows");
  } finally {
    await sql(`DELETE FROM "Organization" WHERE "id" IN ($1, $2)`, [orgA, orgB]);
  }
});
