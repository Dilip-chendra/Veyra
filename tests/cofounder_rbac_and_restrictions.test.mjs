import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  FOUNDER_EMAIL,
  COFOUNDER_EMAIL,
  isFounderEmail,
  isCoFounderEmail,
  isFounderOrCoFounderEmail,
  hasPermission,
  resolveEffectiveRole,
} from "../src/lib/auth/rbac.ts";

test("RBAC Identity & Role Normalization: Founder Preserved, Co-Founder Revoked", () => {
  assert.equal(isFounderEmail("dilip.madagari@gmail.com"), true);
  assert.equal(isFounderEmail("DILIP.MADAGARI@GMAIL.COM "), true);
  assert.equal(isFounderEmail("sudhavalli.ommurali@gmail.com"), false);

  assert.equal(COFOUNDER_EMAIL, "");
  assert.equal(isCoFounderEmail("sudhavalli.ommurali@gmail.com"), false);
  assert.equal(isCoFounderEmail(" SUDHAVALLI.OMMURALI@GMAIL.COM"), false);
  assert.equal(isCoFounderEmail("dilip.madagari@gmail.com"), false);

  assert.equal(isFounderOrCoFounderEmail("dilip.madagari@gmail.com"), true);
  assert.equal(isFounderOrCoFounderEmail("sudhavalli.ommurali@gmail.com"), false);
  assert.equal(isFounderOrCoFounderEmail("candidate@gmail.com"), false);

  assert.equal(resolveEffectiveRole({ email: "dilip.madagari@gmail.com", role: "CANDIDATE" }), "ADMIN");
  assert.equal(resolveEffectiveRole({ email: "sudhavalli.ommurali@gmail.com", role: "COFOUNDER" }), "CANDIDATE");
  assert.equal(resolveEffectiveRole({ email: "other@gmail.com", role: "CANDIDATE" }), "CANDIDATE");
});

test("RBAC Founder Unrestricted Entitlements: dilip.madagari@gmail.com holds all permissions", () => {
  const founder = { email: FOUNDER_EMAIL, role: "ADMIN" };
  assert.equal(hasPermission(founder, "jobs_admin"), true);
  assert.equal(hasPermission(founder, "referral_passes_admin"), true);
  assert.equal(hasPermission(founder, "unlimited_interviews"), true);
  assert.equal(hasPermission(founder, "manage_users_operational"), true);
  assert.equal(hasPermission(founder, "referrals_affiliates_admin"), true);
  assert.equal(hasPermission(founder, "member_announcements_admin"), true);
  assert.equal(hasPermission(founder, "platform_observability_admin"), true);
  assert.equal(hasPermission(founder, "manage_roles"), true);
});

test("RBAC Co-Founder Revocation: sudhavalli.ommurali@gmail.com and COFOUNDER receive zero permissions", () => {
  const former = { email: "sudhavalli.ommurali@gmail.com", role: "COFOUNDER" };
  assert.equal(hasPermission(former, "jobs_admin"), false);
  assert.equal(hasPermission(former, "referral_passes_admin"), false);
  assert.equal(hasPermission(former, "unlimited_interviews"), false);
  assert.equal(hasPermission(former, "manage_users_operational"), false);
  assert.equal(hasPermission(former, "referrals_affiliates_admin"), false);
  assert.equal(hasPermission(former, "member_announcements_admin"), false);
  assert.equal(hasPermission(former, "platform_observability_admin"), false);
  assert.equal(hasPermission(former, "manage_roles"), false);
});

test("Account Recreation & Entitlement Services Never Restore Co-Founder Privileges", () => {
  const files = [
    "src/components/layout/Navbar.tsx",
    "src/lib/services/entitlementService.ts",
    "src/lib/services/trialEligibilityService.ts",
    "src/app/api/interviews/[id]/turn/route.ts",
    "src/app/api/auth/signup/route.ts",
    "src/app/api/auth/oauth/google/route.ts",
    "src/lib/db.ts",
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), "utf-8");
    assert.ok(!content.includes("sudhavalli.ommurali@gmail.com"), `${rel} must not contain former cofounder allowlist`);
    assert.ok(!content.includes('"COFOUNDER"'), `${rel} must not assign or elevate COFOUNDER role`);
  }

  const dbContent = fs.readFileSync(path.join(process.cwd(), "src/lib/db.ts"), "utf-8");
  assert.match(dbContent, /where:\s*\{\s*email:\s*"dilip\.madagari@gmail\.com"\s*\}/);
});
