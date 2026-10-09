import test from "node:test";
import assert from "node:assert/strict";
import { AuthorizationService, AuthorizationError } from "../src/lib/auth/authorization.ts";

test("Multi-User Authorization Isolation: Two Candidates Cannot Access Each Other's Resources", () => {
  const aliceSession = {
    userId: "usr_alice_123",
    email: "alice@example.com",
    role: "CANDIDATE",
  };

  const bobSession = {
    userId: "usr_bob_456",
    email: "bob@example.com",
    role: "CANDIDATE",
  };

  const aliceInterview = {
    id: "iv_alice_789",
    userId: "usr_alice_123",
    orgId: null,
  };

  const bobInterview = {
    id: "iv_bob_999",
    userId: "usr_bob_456",
    orgId: null,
  };

  // 1. Owner can access their own interview
  assert.equal(
    AuthorizationService.canAccessInterview(aliceSession, aliceInterview),
    true,
    "Alice must be allowed to access her own interview"
  );
  assert.equal(
    AuthorizationService.canAccessInterview(bobSession, bobInterview),
    true,
    "Bob must be allowed to access his own interview"
  );

  // 2. Cross-user interview access is strictly forbidden
  assert.equal(
    AuthorizationService.canAccessInterview(bobSession, aliceInterview),
    false,
    "Bob must NOT be allowed to access Alice's interview"
  );
  assert.equal(
    AuthorizationService.canAccessInterview(aliceSession, bobInterview),
    false,
    "Alice must NOT be allowed to access Bob's interview"
  );

  // 3. Assertions throw 403 AuthorizationError
  assert.throws(
    () => AuthorizationService.assertInterviewAccess(bobSession, aliceInterview),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /Forbidden/);
      return true;
    },
    "Accessing another candidate's interview must throw 403 AuthorizationError"
  );

  assert.throws(
    () => AuthorizationService.assertInterviewAccess(aliceSession, bobInterview),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /Forbidden/);
      return true;
    },
    "Accessing another candidate's interview must throw 403 AuthorizationError"
  );
});

test("Multi-User Authorization Isolation: Candidate Personal Resources (Resumes, Projects, Claims, Credits)", () => {
  const aliceSession = {
    userId: "usr_alice_123",
    email: "alice@example.com",
    role: "CANDIDATE",
  };

  const bobSession = {
    userId: "usr_bob_456",
    email: "bob@example.com",
    role: "CANDIDATE",
  };

  // Alice's personal resources
  assert.equal(AuthorizationService.canAccessUserResource(aliceSession, aliceSession.userId), true);
  assert.equal(AuthorizationService.canAccessUserResource(bobSession, aliceSession.userId), false);

  assert.throws(
    () => AuthorizationService.assertUserResourceAccess(bobSession, aliceSession.userId, "candidate claims"),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /candidate claims/);
      return true;
    }
  );

  assert.throws(
    () => AuthorizationService.assertUserResourceAccess(bobSession, aliceSession.userId, "repository credentials"),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /repository credentials/);
      return true;
    }
  );
});

test("Multi-Tenant Organization Scoping: Employer Scoped to Org, Cannot Leak Across Orgs", () => {
  const orgAlphaEmployer = {
    userId: "usr_emp_alpha",
    email: "recruiter@alpha.com",
    role: "EMPLOYER",
    orgId: "org_alpha",
  };

  const orgBetaEmployer = {
    userId: "usr_emp_beta",
    email: "recruiter@beta.com",
    role: "EMPLOYER",
    orgId: "org_beta",
  };

  const alphaOrgInterview = {
    id: "iv_alpha_session",
    userId: "usr_candidate_gamma",
    orgId: "org_alpha",
  };

  const betaOrgInterview = {
    id: "iv_beta_session",
    userId: "usr_candidate_delta",
    orgId: "org_beta",
  };

  // Employer can access candidates under their own org
  assert.equal(
    AuthorizationService.canAccessInterview(orgAlphaEmployer, alphaOrgInterview),
    true,
    "Alpha employer can access Alpha candidate interview"
  );

  // Employer CANNOT access candidates under a competitor org
  assert.equal(
    AuthorizationService.canAccessInterview(orgAlphaEmployer, betaOrgInterview),
    false,
    "Alpha employer must NOT access Beta candidate interview"
  );

  assert.equal(
    AuthorizationService.canAccessInterview(orgBetaEmployer, alphaOrgInterview),
    false,
    "Beta employer must NOT access Alpha candidate interview"
  );

  assert.throws(
    () => AuthorizationService.assertInterviewAccess(orgAlphaEmployer, betaOrgInterview),
    (err) => {
      assert.ok(err instanceof AuthorizationError);
      assert.equal(err.statusCode, 403);
      return true;
    }
  );
});

test("Multi-Tenant Administrative Override: Superadmin Role Access", () => {
  const adminSession = {
    userId: "usr_superadmin",
    email: "admin@veyrai.world",
    role: "ADMIN",
  };

  const candidateInterview = {
    id: "iv_any_candidate",
    userId: "usr_cand_random",
    orgId: "org_any",
  };

  assert.equal(
    AuthorizationService.canAccessInterview(adminSession, candidateInterview),
    true,
    "Platform administrator must possess system-level audit access"
  );
  assert.equal(
    AuthorizationService.canAccessUserResource(adminSession, "usr_cand_random"),
    true,
    "Platform administrator can inspect system records"
  );
});
