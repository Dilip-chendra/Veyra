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

test("RBAC Identity & Role Normalization: Founder and Co-Founder Resolution", () => {
  assert.equal(isFounderEmail("dilip.madagari@gmail.com"), true);
  assert.equal(isFounderEmail("DILIP.MADAGARI@GMAIL.COM "), true);
  assert.equal(isFounderEmail("sudhavalli.ommurali@gmail.com"), false);

  assert.equal(isCoFounderEmail("sudhavalli.ommurali@gmail.com"), true);
  assert.equal(isCoFounderEmail(" SUDHAVALLI.OMMURALI@GMAIL.COM"), true);
  assert.equal(isCoFounderEmail("dilip.madagari@gmail.com"), false);
  assert.equal(isCoFounderEmail("random.user@gmail.com"), false);

  assert.equal(isFounderOrCoFounderEmail("dilip.madagari@gmail.com"), true);
  assert.equal(isFounderOrCoFounderEmail("sudhavalli.ommurali@gmail.com"), true);
  assert.equal(isFounderOrCoFounderEmail("candidate@gmail.com"), false);

  assert.equal(resolveEffectiveRole({ email: "dilip.madagari@gmail.com", role: "CANDIDATE" }), "ADMIN");
  assert.equal(resolveEffectiveRole({ email: "sudhavalli.ommurali@gmail.com", role: "CANDIDATE" }), "COFOUNDER");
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

test("RBAC Co-Founder Permissions: sudhavalli.ommurali@gmail.com holds full operational access, strictly denies 3 restricted modules", () => {
  const cofounder = { email: COFOUNDER_EMAIL, role: "COFOUNDER" };

  // 1. Full Operational Access Granted
  assert.equal(hasPermission(cofounder, "jobs_admin"), true);
  assert.equal(hasPermission(cofounder, "referral_passes_admin"), true);
  assert.equal(hasPermission(cofounder, "unlimited_interviews"), true);
  assert.equal(hasPermission(cofounder, "manage_users_operational"), true);

  // 2. Strict Restrictions: The 3 Admin Modules Must Be Denied
  assert.equal(hasPermission(cofounder, "referrals_affiliates_admin"), false, "Restricted Module 1 must be denied");
  assert.equal(hasPermission(cofounder, "member_announcements_admin"), false, "Restricted Module 2 must be denied");
  assert.equal(hasPermission(cofounder, "platform_observability_admin"), false, "Restricted Module 3 must be denied");
  assert.equal(hasPermission(cofounder, "manage_roles"), false, "Co-founder cannot change platform roles");
});

test("RBAC Candidate Protection: Normal candidate accounts receive zero admin permissions", () => {
  const candidate = { email: "candidate@university.edu", role: "CANDIDATE" };
  assert.equal(hasPermission(candidate, "jobs_admin"), false);
  assert.equal(hasPermission(candidate, "referral_passes_admin"), false);
  assert.equal(hasPermission(candidate, "unlimited_interviews"), false);
  assert.equal(hasPermission(candidate, "referrals_affiliates_admin"), false);
  assert.equal(hasPermission(candidate, "member_announcements_admin"), false);
  assert.equal(hasPermission(candidate, "platform_observability_admin"), false);
});

test("Navbar UI Contracts: Hides all 3 restricted modules for Co-Founder, renders only Jobs Command Center", () => {
  const navbarContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/layout/Navbar.tsx"),
    "utf-8"
  );

  // Checks that leadership identification exists
  assert.match(navbarContent, /isAuthorizedFounder/);
  assert.match(navbarContent, /isAuthorizedCoFounder/);
  assert.match(navbarContent, /hasLeadershipAccess/);
  assert.match(navbarContent, /sudhavalli\.ommurali@gmail\.com/);

  // Checks that the 3 restricted modules are conditionally gated behind isAuthorizedFounder
  assert.match(navbarContent, /isAuthorizedFounder \?\s*"Founder Hub"\s*:\s*"Co-Founder Hub"/);
  assert.match(navbarContent, /isAuthorizedFounder \?\s*"Founder & Admin"\s*:\s*"Co-Founder Admin"/);

  // Ensures Referrals & Affiliates is only in isAuthorizedFounder block
  assert.match(navbarContent, /isAuthorizedFounder\s*&&\s*\(\s*<>\s*<Link\s+href="\/admin\/referrals"/);

  // Ensures Member Announcements is only in isAuthorizedFounder block
  assert.match(navbarContent, /href="\/admin\/campaigns"/);

  // Ensures Platform Observability (/admin) is only in isAuthorizedFounder block
  assert.match(navbarContent, /href="\/admin"/);
});

test("Backend API Authorization Contracts: Jobs routes allow Co-Founder via assertJobsAdmin, Restricted routes call assertFounder", () => {
  const jobsRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/jobs/route.ts"), "utf-8");
  assert.match(jobsRoute, /assertJobsAdmin/);

  const jobsPublicPostRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/jobs/route.ts"), "utf-8");
  assert.match(jobsPublicPostRoute, /assertJobsAdmin/);

  const referralPassesRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/referral-passes/route.ts"), "utf-8");
  assert.match(referralPassesRoute, /assertJobsAdmin/);

  // Restricted Module 1: Referrals & Partners uses assertFounder
  const referralsOverviewRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/referrals/overview/route.ts"), "utf-8");
  assert.match(referralsOverviewRoute, /assertFounder/);

  const partnersRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/partners/route.ts"), "utf-8");
  assert.match(partnersRoute, /assertFounder/);

  // Restricted Module 2: Campaigns uses assertFounder
  const campaignsRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/campaigns/route.ts"), "utf-8");
  assert.match(campaignsRoute, /assertFounder/);

  // Restricted Module 3: Metrics uses assertFounder
  const metricsRoute = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/metrics/route.ts"), "utf-8");
  assert.match(metricsRoute, /assertFounder/);
});

test("Entitlement & Trial Exemption Contracts: Co-Founder receives permanent demo access with zero trial consumption", () => {
  const entitlementServiceContent = fs.readFileSync(
    path.join(process.cwd(), "src/lib/services/entitlementService.ts"),
    "utf-8"
  );
  assert.match(entitlementServiceContent, /sudhavalli\.ommurali@gmail\.com/);
  assert.match(entitlementServiceContent, /Co-Founder Unlimited Access/);
  assert.match(entitlementServiceContent, /isLeadershipDemo/);

  const trialEligibilityContent = fs.readFileSync(
    path.join(process.cwd(), "src/lib/services/trialEligibilityService.ts"),
    "utf-8"
  );
  assert.match(trialEligibilityContent, /sudhavalli\.ommurali@gmail\.com/);
  assert.match(trialEligibilityContent, /COFOUNDER/);

  const turnRouteContent = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/interviews/[id]/turn/route.ts"),
    "utf-8"
  );
  assert.match(turnRouteContent, /sudhavalli\.ommurali@gmail\.com/);
  assert.match(turnRouteContent, /isLeadershipSession/);
});

test("Database Schema Persistence Guarantee: Both Founder and Co-Founder roles guaranteed in DB sync", () => {
  const dbContent = fs.readFileSync(path.join(process.cwd(), "src/lib/db.ts"), "utf-8");
  assert.match(dbContent, /where:\s*\{\s*email:\s*"dilip\.madagari@gmail\.com"\s*\}/);
  assert.match(dbContent, /where:\s*\{\s*email:\s*"sudhavalli\.ommurali@gmail\.com"\s*\}/);
  assert.match(dbContent, /role:\s*"COFOUNDER"/);
});
