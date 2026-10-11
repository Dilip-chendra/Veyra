import test from "node:test";
import assert from "node:assert/strict";
import { AuthorizationService, AuthorizationError } from "../src/lib/auth/authorization.ts";
import { OrganizationService } from "../src/lib/services/organizationService.ts";
import { CompanyService } from "../src/lib/services/companyService.ts";

test("Employer Multi-Tenant Isolation: Company A vs Company B Requisitions and Pipeline", async () => {
  const companyAId = "org_apple_corp_001";
  const companyBId = "org_google_cloud_002";

  const recruiterASession = {
    userId: "usr_recruiter_alice",
    email: "alice@apple.com",
    role: "EMPLOYER",
    orgId: companyAId,
    name: "Alice Recruiter",
  };

  const recruiterBSession = {
    userId: "usr_recruiter_bob",
    email: "bob@google.com",
    role: "EMPLOYER",
    orgId: companyBId,
    name: "Bob Recruiter",
  };

  const candidateCharlieSession = {
    userId: "usr_candidate_charlie",
    email: "charlie@gmail.com",
    role: "CANDIDATE",
    orgId: null,
    name: "Charlie Candidate",
  };

  // 1. Roles belonging to Company A and Company B
  const companyARole1 = { id: "role_a_1", orgId: companyAId, title: "Staff iOS Engineer" };
  const companyARole2 = { id: "role_a_2", orgId: companyAId, title: "Hardware Architect" };
  const companyBRole1 = { id: "role_b_1", orgId: companyBId, title: "Principal Cloud Architect" };

  // 2. Candidate interviews
  const companyAInterview1 = {
    id: "iv_cand_1_apple",
    userId: "usr_candidate_david",
    orgId: companyAId,
    role: "Staff iOS Engineer",
  };
  const companyAInterview2 = {
    id: "iv_cand_2_apple",
    userId: "usr_candidate_eva",
    orgId: companyAId,
    role: "Hardware Architect",
  };
  const companyBInterview1 = {
    id: "iv_cand_3_google",
    userId: "usr_candidate_frank",
    orgId: companyBId,
    role: "Principal Cloud Architect",
  };
  const candidatePersonalPracticeInterview = {
    id: "iv_practice_charlie",
    userId: "usr_candidate_charlie",
    orgId: null,
    role: "Full Stack Engineer",
  };

  // Assertion 1: Company A recruiter can access Company A interviews
  assert.equal(
    AuthorizationService.canAccessInterview(recruiterASession, companyAInterview1),
    true,
    "Company A recruiter must be allowed to access Company A candidate interview"
  );
  assert.equal(
    AuthorizationService.canAccessInterview(recruiterASession, companyAInterview2),
    true,
    "Company A recruiter must be allowed to access Company A second interview"
  );

  // Assertion 2: Company A recruiter CANNOT access Company B interview
  assert.equal(
    AuthorizationService.canAccessInterview(recruiterASession, companyBInterview1),
    false,
    "Company A recruiter must be FORBIDDEN from accessing Company B candidate interview"
  );
  assert.throws(
    () => AuthorizationService.assertInterviewAccess(recruiterASession, companyBInterview1),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      return true;
    },
    "Accessing competitor company interview must throw 403 AuthorizationError"
  );

  // Assertion 3: Company B recruiter CANNOT access Company A interviews
  assert.equal(
    AuthorizationService.canAccessInterview(recruiterBSession, companyAInterview1),
    false,
    "Company B recruiter must be FORBIDDEN from accessing Company A candidate interview"
  );
  assert.throws(
    () => AuthorizationService.assertInterviewAccess(recruiterBSession, companyAInterview1),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      return true;
    }
  );

  // Assertion 4: Neither employer can access a candidate's private practice session
  assert.equal(
    AuthorizationService.canAccessInterview(recruiterASession, candidatePersonalPracticeInterview),
    false,
    "Company A recruiter must NEVER see or access candidate's personal practice session"
  );
  assert.equal(
    AuthorizationService.canAccessInterview(recruiterBSession, candidatePersonalPracticeInterview),
    false,
    "Company B recruiter must NEVER see or access candidate's personal practice session"
  );

  // Assertion 5: The candidate who owns the personal session CAN access it
  assert.equal(
    AuthorizationService.canAccessInterview(candidateCharlieSession, candidatePersonalPracticeInterview),
    true,
    "Candidate must have access to their own practice interview"
  );

  // Assertion 6: Candidate CANNOT access another company's interviews
  assert.equal(
    AuthorizationService.canAccessInterview(candidateCharlieSession, companyAInterview1),
    false,
    "Candidate must NOT access other candidates' company interviews"
  );
  assert.equal(
    AuthorizationService.canAccessInterview(candidateCharlieSession, companyBInterview1),
    false,
    "Candidate must NOT access other candidates' company interviews"
  );
});

test("Employer Multi-Tenant Isolation: Human Takeover & Deletion Boundaries", () => {
  const companyAId = "org_netflix_001";
  const companyBId = "org_amazon_002";

  const netflixRecruiter = {
    userId: "usr_recruiter_netflix",
    email: "recruiter@netflix.com",
    role: "EMPLOYER",
    orgId: companyAId,
    name: "Netflix Hiring Lead",
  };

  const amazonRecruiter = {
    userId: "usr_recruiter_amazon",
    email: "recruiter@amazon.com",
    role: "EMPLOYER",
    orgId: companyBId,
    name: "Amazon Hiring Lead",
  };

  const netflixInterview = {
    id: "iv_netflix_candidate_01",
    userId: "usr_candidate_grace",
    orgId: companyAId,
  };

  const amazonInterview = {
    id: "iv_amazon_candidate_02",
    userId: "usr_candidate_helen",
    orgId: companyBId,
  };

  // 1. Netflix recruiter can takeover Netflix interview
  assert.equal(
    AuthorizationService.canAccessInterview(netflixRecruiter, netflixInterview),
    true,
    "Recruiter can observe and takeover their own company's live session"
  );

  // 2. Netflix recruiter cannot takeover Amazon interview
  assert.equal(
    AuthorizationService.canAccessInterview(netflixRecruiter, amazonInterview),
    false,
    "Recruiter cannot takeover another company's candidate live session"
  );

  // 3. Amazon recruiter cannot takeover Netflix interview
  assert.equal(
    AuthorizationService.canAccessInterview(amazonRecruiter, netflixInterview),
    false,
    "Amazon recruiter cannot takeover Netflix live session"
  );

  // 4. Organization membership check
  OrganizationService.assertOrganizationAccess(netflixRecruiter, companyAId);
  assert.throws(
    () => OrganizationService.assertOrganizationAccess(netflixRecruiter, companyBId),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      return true;
    },
    "Cross-organization access must throw 403"
  );
});

test("Employer Multi-Tenant Isolation: Unauthenticated & Setup Required Enforcement", () => {
  // Unauthenticated user
  assert.throws(
    () => OrganizationService.assertOrganizationAccess(null, "org_any"),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 401);
      return true;
    },
    "Unauthenticated session must throw 401"
  );

  // User with no organization attempting to access org resources
  const userNoOrg = {
    userId: "usr_unassigned",
    email: "unassigned@example.com",
    role: "CANDIDATE",
    orgId: null,
  };

  assert.throws(
    () => OrganizationService.assertOrganizationAccess(userNoOrg, "org_acme"),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      return true;
    },
    "User without organization must throw 403"
  );
});

test("Employer Multi-Tenant Isolation: Slugify & Sanitization Helpers", () => {
  assert.equal(OrganizationService.slugify("Acme Technologies Inc."), "acme-technologies-inc");
  assert.equal(OrganizationService.slugify("Google / Cloud AI Platform"), "google-cloud-ai-platform");
  assert.equal(OrganizationService.slugify("Veyra   Engineering!"), "veyra-engineering");
});

test("Employer Multi-Tenant Isolation: API Route Handlers Unauthenticated & Tenant Protection", async () => {
  const rolesRoute = await import("../src/app/api/company/roles/route.ts");
  const orgRoute = await import("../src/app/api/company/organization/route.ts");
  const inviteRoute = await import("../src/app/api/company/invite/route.ts");
  const takeoverRoute = await import("../src/app/api/interviews/[id]/takeover/route.ts");
  const resumeRoute = await import("../src/app/api/interviews/[id]/resume/route.ts");

  // 1. GET /api/company/roles without cookie -> 401
  const unauthReq = new Request("http://localhost:3000/api/company/roles");
  const unauthRes = await rolesRoute.GET(unauthReq);
  assert.equal(unauthRes.status, 401, "Unauthenticated request to /api/company/roles must return 401");

  // 2. POST /api/company/roles without cookie -> 401
  const unauthPostReq = new Request("http://localhost:3000/api/company/roles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Senior AI Engineer" }),
  });
  const unauthPostRes = await rolesRoute.POST(unauthPostReq);
  assert.equal(unauthRes.status, 401, "Unauthenticated POST to /api/company/roles must return 401");

  // 3. POST /api/company/organization without cookie -> 401
  const unauthOrgReq = new Request("http://localhost:3000/api/company/organization", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Acme Corp" }),
  });
  const unauthOrgRes = await orgRoute.POST(unauthOrgReq);
  assert.equal(unauthOrgRes.status, 401, "Unauthenticated POST to /api/company/organization must return 401");

  // 4. POST /api/company/invite without cookie -> 401
  const unauthInviteReq = new Request("http://localhost:3000/api/company/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ candidateEmail: "candidate@example.com" }),
  });
  const unauthInviteRes = await inviteRoute.POST(unauthInviteReq);
  assert.equal(unauthInviteRes.status, 401, "Unauthenticated POST to /api/company/invite must return 401");

  // 5. POST /api/interviews/[id]/takeover without cookie -> 401
  const unauthTakeoverReq = new Request("http://localhost:3000/api/interviews/iv_test/takeover", {
    method: "POST",
  });
  const unauthTakeoverRes = await takeoverRoute.POST(unauthTakeoverReq, {
    params: Promise.resolve({ id: "iv_test" }),
  });
  assert.equal(unauthTakeoverRes.status, 401, "Unauthenticated takeover must return 401");

  // 6. POST /api/interviews/[id]/resume without cookie -> 401
  const unauthResumeReq = new Request("http://localhost:3000/api/interviews/iv_test/resume", {
    method: "POST",
  });
  const unauthResumeRes = await resumeRoute.POST(unauthResumeReq, {
    params: Promise.resolve({ id: "iv_test" }),
  });
  assert.equal(unauthResumeRes.status, 401, "Unauthenticated resume must return 401");
});

