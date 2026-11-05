import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Referral Pass Security: Service exists and checks PaymentOrder exclusively", () => {
  const servicePath = path.join(ROOT, "src/lib/services/referralPassService.ts");
  const content = fs.readFileSync(servicePath, "utf-8");

  // Must query PaymentOrder for PAID status
  assert.ok(content.includes('db.paymentOrder.findFirst'), "Must check PaymentOrder table in DB");
  assert.ok(content.includes('status: "PAID"'), "Must strictly require status: PAID");
  assert.ok(content.includes('gt: 0'), "Must require amount > 0 (prevent zero-cost fake orders)");

  // Free credits and referral rewards MUST NOT be used for referral pass eligibility
  assert.ok(
    !content.includes('source: "REFERRAL"'),
    "Free referral rewards must never be queried to unlock internal referral pass"
  );
});

test("Referral Pass Security: Candidate referral pass API enforces auth and eligibility checks", () => {
  const apiPath = path.join(ROOT, "src/app/api/jobs/[slug]/referral-pass/route.ts");
  const content = fs.readFileSync(apiPath, "utf-8");

  assert.ok(content.includes("getSessionFromRequest"), "Must check session authentication");
  assert.ok(content.includes("ReferralPassService"), "Must invoke referral pass eligibility service");
  assert.ok(content.includes("submitPassRequest"), "Must invoke submitPassRequest");
  assert.ok(content.includes("status: 401"), "Must return 401 for unauthenticated requests");
  assert.ok(content.includes("error?.statusCode"), "Must propagate 403 statusCode from eligibility service");
});

test("Referral Pass Security: Founder admin endpoints are protected by FounderAuthorizationService", () => {
  const founderPassApi = path.join(ROOT, "src/app/api/admin/referral-passes/route.ts");
  const founderPassContent = fs.readFileSync(founderPassApi, "utf-8");
  assert.ok(
    founderPassContent.includes("FounderAuthorizationService.assertFounder(req)") ||
      founderPassContent.includes("FounderAuthorizationService.assertJobsAdmin(req)"),
    "Admin referral passes route must enforce FounderAuthorizationService"
  );

  const founderPassIdApi = path.join(ROOT, "src/app/api/admin/referral-passes/[id]/route.ts");
  const founderPassIdContent = fs.readFileSync(founderPassIdApi, "utf-8");
  assert.ok(
    founderPassIdContent.includes("FounderAuthorizationService.assertFounder(req)") ||
      founderPassIdContent.includes("FounderAuthorizationService.assertJobsAdmin(req)"),
    "Admin referral pass [id] route must enforce FounderAuthorizationService"
  );

  const jobsPostApi = path.join(ROOT, "src/app/api/jobs/route.ts");
  const jobsPostContent = fs.readFileSync(jobsPostApi, "utf-8");
  assert.ok(
    jobsPostContent.includes("FounderAuthorizationService.assertFounder(req)") ||
      jobsPostContent.includes("FounderAuthorizationService.assertJobsAdmin(req)"),
    "POST /api/jobs must strictly enforce FounderAuthorizationService (prevent public job postings)"
  );
});

test("Referral Pass UI: Public 'Post an Opportunity (Free)' button is removed from public jobs portal", () => {
  const portalPath = path.join(ROOT, "src/app/jobs/JobsPortalClient.tsx");
  const portalContent = fs.readFileSync(portalPath, "utf-8");

  assert.ok(
    !portalContent.includes("Post an Opportunity (Free)"),
    "Public 'Post an Opportunity (Free)' button must NOT be present in JobsPortalClient"
  );
  assert.ok(
    !portalContent.includes("SubmitJobModal"),
    "SubmitJobModal must NOT be mounted in public JobsPortalClient"
  );
});

test("Referral Pass UI: JobDetailView implements 3 states for Internal Employee Referral Pass", () => {
  const detailPath = path.join(ROOT, "src/components/jobs/JobDetailView.tsx");
  const detailContent = fs.readFileSync(detailPath, "utf-8");

  // State A: Ineligible (CTA to pricing)
  assert.ok(detailContent.includes("/pricing"), "Ineligible card must route users to /pricing to unlock pass");
  assert.ok(
    detailContent.includes("do not qualify for Referral Pass access"),
    "Must explain that free referral credits do not unlock the pass"
  );

  // State B: Eligible
  assert.ok(
    detailContent.includes("Eligible for the Internal Referral Pass"),
    "Must display eligible state when user has purchased at least 1 credit"
  );
  assert.ok(
    detailContent.includes("setIsPassModalOpen(true)"),
    "Must trigger pass request modal on click"
  );

  // State C: Request submitted
  assert.ok(
    detailContent.includes("passData.existingRequest"),
    "Must display submission status and founder notes once requested"
  );

  // Modal mounted
  assert.ok(
    detailContent.includes("<RequestReferralPassModal"),
    "Must mount RequestReferralPassModal"
  );
});

test("Referral Pass UI: Founder dashboard includes Referral Pass Requests management tab", () => {
  const adminJobsPath = path.join(ROOT, "src/app/admin/jobs/page.tsx");
  const adminJobsContent = fs.readFileSync(adminJobsPath, "utf-8");

  assert.ok(
    adminJobsContent.includes("ReferralPassRequestsTab"),
    "Founder Jobs dashboard must include ReferralPassRequestsTab"
  );
  assert.ok(
    adminJobsContent.includes('tab === "referral-passes"'),
    "Must support 'referral-passes' tab"
  );
});

test("Navbar: Founder Hub is strictly restricted to authorized founder email", () => {
  const navPath = path.join(ROOT, "src/components/layout/Navbar.tsx");
  const navContent = fs.readFileSync(navPath, "utf-8");

  assert.ok(
    navContent.includes('dilip.madagari@gmail.com'),
    "Founder Hub in Navbar must strictly check for dilip.madagari@gmail.com"
  );
  assert.ok(
    navContent.includes("isAuthorizedFounder"),
    "Founder Hub in Navbar must be gated behind isAuthorizedFounder"
  );
});
