import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AuthorizationError } from "../src/lib/auth/authorization.ts";
import { FOUNDER_EMAIL, COFOUNDER_EMAIL } from "../src/lib/auth/rbac.ts";
import {
  sanitizeOrganizationBrandInput,
  hasOrgPermission,
  isFounderActor,
} from "../src/lib/services/tenantAccessService.ts";
import {
  TenantConflictError,
  TenantValidationError,
  acceptOrganizationInvitation,
  assertCanAccessTenantInterview,
  checkOrgQuotaAndRecordInterview,
  createInMemoryTenantStore,
  decideOrganizationRequest,
  enforceOrganizationExecutionAllowance,
  getOrganizationWorkspaceSnapshot,
  hashInviteToken,
  inviteOrganizationMember,
  resolveTenantContext,
  revokeOrganizationInvitation,
  submitOrganizationRequest,
  switchActiveOrganization,
  updateOrganizationBranding,
  updateOrganizationFeatures,
  updateOrganizationMember,
} from "../src/lib/services/organizationProvisioningService.ts";
import { handleEdgeApi } from "../src/cloudflare/edgeApiRouter.ts";

const toSeedUser = (s) => ({
  id: s.userId,
  email: s.email,
  name: s.name,
  role: s.role,
  orgId: s.orgId ?? null,
});

const founderSession = {
  userId: "usr_founder",
  email: FOUNDER_EMAIL,
  name: "Dilip Founder",
  role: "ADMIN",
  orgId: null,
};

const cofounderSession = {
  userId: "usr_cofounder",
  email: COFOUNDER_EMAIL,
  name: "Co-Founder",
  role: "COFOUNDER",
  orgId: null,
};

const alphaOwner = {
  userId: "usr_alpha_owner",
  email: "owner@alpha-college.edu",
  name: "Alpha Owner",
  role: "EMPLOYER",
  orgId: null,
};

const betaOwner = {
  userId: "usr_beta_owner",
  email: "owner@beta-agency.com",
  name: "Beta Owner",
  role: "EMPLOYER",
  orgId: null,
};

const multiOrgUser = {
  userId: "usr_multi_trainer",
  email: "mentor@shared-talent.org",
  name: "Shared Mentor",
  role: "CANDIDATE",
  orgId: null,
};

const alphaStudent = {
  userId: "usr_alpha_student_1",
  email: "student1@alpha-college.edu",
  name: "Student One",
  role: "CANDIDATE",
  orgId: null,
};

const alphaStudentOther = {
  userId: "usr_alpha_student_2",
  email: "student2@alpha-college.edu",
  name: "Student Two",
  role: "CANDIDATE",
  orgId: null,
};

const individualStudent = {
  userId: "usr_ind_student",
  email: "solo@gmail.com",
  name: "Solo Learner",
  role: "CANDIDATE",
  orgId: null,
};

test("1. Founder vs Co-Founder boundary strictly prevents Co-Founder org approval access", async () => {
  const store = createInMemoryTenantStore({
    users: [founderSession, cofounderSession, alphaOwner].map(toSeedUser),
  });

  assert.equal(isFounderActor(founderSession), true);
  assert.equal(isFounderActor(cofounderSession), false);

  const submitted = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo College Alpha",
      organizationType: "University / College",
    },
    store
  );

  // Deduplication check on identical submission
  const duplicateSubmit = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo College Alpha",
      organizationType: "UNIVERSITY_COLLEGE",
    },
    store
  );
  assert.equal(duplicateSubmit.deduplicated, true);
  assert.equal(duplicateSubmit.request.id, submitted.request.id);

  // Co-Founder & non-founder rejected with 403
  await assert.rejects(
    () =>
      decideOrganizationRequest(
        { requestId: submitted.request.id, decision: "APPROVE", actor: cofounderSession },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );
  await assert.rejects(
    () =>
      decideOrganizationRequest(
        { requestId: submitted.request.id, decision: "APPROVE", actor: alphaOwner },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Founder approves once
  const firstApproval = await decideOrganizationRequest(
    {
      requestId: submitted.request.id,
      decision: "APPROVE",
      actor: founderSession,
      plan: "PRO",
      monthlyInterviewLimit: 100,
    },
    store
  );
  assert.equal(firstApproval.status, "APPROVED");
  assert.equal(firstApproval.idempotentReplay, false);
  assert.ok(firstApproval.organization?.id);

  // Re-approving same request MUST NOT duplicate org
  const secondApproval = await decideOrganizationRequest(
    {
      requestId: submitted.request.id,
      decision: "APPROVE",
      actor: founderSession,
    },
    store
  );
  assert.equal(secondApproval.idempotentReplay, true);
  assert.equal(secondApproval.organization?.id, firstApproval.organization?.id);
  assert.equal(store.organizations.size, 1);
});

test("2. Cross-tenant isolation across Alpha & Beta + student sibling protection", async () => {
  const store = createInMemoryTenantStore({
    users: [
      founderSession,
      alphaOwner,
      betaOwner,
      alphaStudent,
      alphaStudentOther,
      individualStudent,
    ].map(toSeedUser),
  });

  const reqA = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo College Alpha",
      organizationType: "UNIVERSITY_COLLEGE",
      requestedFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS", "CUSTOM_BRANDING"],
    },
    store
  );
  const reqB = await submitOrganizationRequest(
    {
      applicantUserId: betaOwner.userId,
      requesterName: betaOwner.name,
      requesterEmail: betaOwner.email,
      organizationName: "Demo Agency Beta",
      organizationType: "RECRUITMENT_AGENCY",
    },
    store
  );

  const orgA = (await decideOrganizationRequest({ requestId: reqA.request.id, decision: "APPROVE", actor: founderSession }, store)).organization;
  const orgB = (await decideOrganizationRequest({ requestId: reqB.request.id, decision: "APPROVE", actor: founderSession }, store)).organization;

  await store.upsertOrganizationMember({
    orgId: orgA.id,
    userId: alphaStudent.userId,
    orgRole: "STUDENT_CANDIDATE",
    status: "ACTIVE",
  });
  await store.upsertOrganizationMember({
    orgId: orgA.id,
    userId: alphaStudentOther.userId,
    orgRole: "STUDENT_CANDIDATE",
    status: "ACTIVE",
  });

  const ivA1 = {
    id: "iv_alpha_s1",
    userId: alphaStudent.userId,
    orgId: orgA.id,
    title: "Campus Backend Screen",
    role: "SDE Intern",
    status: "COMPLETED",
    overallScore: 84,
    createdAt: new Date(),
  };
  const ivA2 = {
    id: "iv_alpha_s2",
    userId: alphaStudentOther.userId,
    orgId: orgA.id,
    title: "Campus ML Screen",
    role: "ML Intern",
    status: "COMPLETED",
    overallScore: 79,
    createdAt: new Date(),
  };
  const ivB1 = {
    id: "iv_beta_1",
    userId: "usr_ext",
    orgId: orgB.id,
    title: "Agency Principal Engineer",
    role: "Principal",
    status: "COMPLETED",
    overallScore: 90,
    createdAt: new Date(),
  };
  const ivPersonal = {
    id: "iv_solo",
    userId: individualStudent.userId,
    orgId: null,
    title: "Solo Practice",
    role: "Frontend",
    status: "COMPLETED",
    overallScore: 72,
    createdAt: new Date(),
  };

  store.interviews.set(ivA1.id, ivA1);
  store.interviews.set(ivA2.id, ivA2);
  store.interviews.set(ivB1.id, ivB1);
  store.interviews.set(ivPersonal.id, ivPersonal);

  // Alpha owner cannot resolve Beta tenant context
  await assert.rejects(
    () => resolveTenantContext(alphaOwner, orgB.id, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Alpha owner cannot inspect Beta interview or individual user interview
  await assert.rejects(
    () => assertCanAccessTenantInterview({ interviewId: ivB1.id, actor: alphaOwner }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );
  await assert.rejects(
    () => assertCanAccessTenantInterview({ interviewId: ivPersonal.id, actor: alphaOwner }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Alpha Student 1 can view own interview, MUST NOT view Alpha Student 2's interview
  const own = await assertCanAccessTenantInterview({ interviewId: ivA1.id, actor: alphaStudent }, store);
  assert.equal(own.id, ivA1.id);
  await assert.rejects(
    () => assertCanAccessTenantInterview({ interviewId: ivA2.id, actor: alphaStudent }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Alpha Student workspace snapshot hides members, invites, billing, and sibling interviews
  const studentSnap = await getOrganizationWorkspaceSnapshot(
    { actor: alphaStudent, requestedOrgId: orgA.id },
    store
  );
  assert.equal(studentSnap.members.length, 0);
  assert.equal(studentSnap.invitations.length, 0);
  assert.equal(studentSnap.billingAgreements.length, 0);
  assert.equal(studentSnap.interviews.length, 1);
  assert.equal(studentSnap.interviews[0].id, ivA1.id);

  // Individual learner remains completely isolated with personal workspace mode
  const indSnap = await getOrganizationWorkspaceSnapshot({ actor: individualStudent }, store);
  assert.equal(indSnap.hasOrganization, false);
  assert.equal(indSnap.memberships.length, 0);
});

test("3. Invites: hashing, expiry, revocation, mismatch guard, single-use & multi-org switch", async () => {
  const store = createInMemoryTenantStore({
    users: [founderSession, alphaOwner, betaOwner, multiOrgUser].map(toSeedUser),
  });

  const reqA = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo College Alpha",
      organizationType: "UNIVERSITY_COLLEGE",
    },
    store
  );
  const reqB = await submitOrganizationRequest(
    {
      applicantUserId: betaOwner.userId,
      requesterName: betaOwner.name,
      requesterEmail: betaOwner.email,
      organizationName: "Demo Agency Beta",
      organizationType: "RECRUITMENT_AGENCY",
    },
    store
  );

  const orgA = (await decideOrganizationRequest({ requestId: reqA.request.id, decision: "APPROVE", actor: founderSession }, store)).organization;
  const orgB = (await decideOrganizationRequest({ requestId: reqB.request.id, decision: "APPROVE", actor: founderSession }, store)).organization;

  // Revoked invite cannot be accepted
  const invRevoked = await inviteOrganizationMember(
    {
      orgId: orgA.id,
      email: multiOrgUser.email,
      orgRole: "ORG_ADMIN",
      actor: alphaOwner,
    },
    store
  );
  assert.notEqual(invRevoked.invitation.tokenHash, invRevoked.inviteToken);
  assert.equal(invRevoked.invitation.tokenHash, hashInviteToken(invRevoked.inviteToken));

  await revokeOrganizationInvitation(
    { orgId: orgA.id, invitationId: invRevoked.invitation.id, actor: alphaOwner },
    store
  );
  await assert.rejects(
    () => acceptOrganizationInvitation({ token: invRevoked.inviteToken, actor: multiOrgUser }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Expired invite fails
  const invExpired = await inviteOrganizationMember(
    {
      orgId: orgA.id,
      email: multiOrgUser.email,
      orgRole: "ORG_ADMIN",
      actor: alphaOwner,
      expiresInHours: 1,
    },
    store
  );
  store.invitations.get(invExpired.invitation.id).expiresAt = new Date(Date.now() - 5000);
  await assert.rejects(
    () => acceptOrganizationInvitation({ token: invExpired.inviteToken, actor: multiOrgUser }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Valid invites for BOTH orgs work for same single user without duplicate user rows
  const invA = await inviteOrganizationMember(
    { orgId: orgA.id, email: multiOrgUser.email, orgRole: "ORG_ADMIN", actor: alphaOwner },
    store
  );
  const invB = await inviteOrganizationMember(
    { orgId: orgB.id, email: multiOrgUser.email, orgRole: "TRAINER_RECRUITER", actor: betaOwner },
    store
  );

  // Wrong user trying to hijack invite link gets 403
  await assert.rejects(
    () => acceptOrganizationInvitation({ token: invA.inviteToken, actor: alphaStudent }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  await acceptOrganizationInvitation({ token: invA.inviteToken, actor: multiOrgUser }, store);
  // Single-use replay blocked
  await assert.rejects(
    () => acceptOrganizationInvitation({ token: invA.inviteToken, actor: multiOrgUser }, store),
    (err) => err instanceof TenantConflictError && err.statusCode === 409
  );

  await acceptOrganizationInvitation({ token: invB.inviteToken, actor: multiOrgUser }, store);

  // Switch between Org A (ORG_ADMIN) and Org B (TRAINER_RECRUITER)
  const swA = await switchActiveOrganization({ orgId: orgA.id, actor: multiOrgUser }, store);
  assert.equal(swA.orgRole, "ORG_ADMIN");
  assert.equal(hasOrgPermission("ORG_ADMIN", "org:manage_members"), true);

  const swB = await switchActiveOrganization({ orgId: orgB.id, actor: multiOrgUser }, store);
  assert.equal(swB.orgRole, "TRAINER_RECRUITER");
  assert.equal(hasOrgPermission("TRAINER_RECRUITER", "org:manage_members"), false);
  assert.equal(store.users.size, 4);

  // Trainer cannot invite ORG_ADMIN in Org B
  await assert.rejects(
    () =>
      inviteOrganizationMember(
        { orgId: orgB.id, email: "someone@beta.com", orgRole: "ORG_ADMIN", actor: multiOrgUser },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Last Owner protection check
  await assert.rejects(
    () =>
      updateOrganizationMember(
        {
          orgId: orgA.id,
          targetUserId: alphaOwner.userId,
          orgRole: "ORG_ADMIN",
          actor: alphaOwner,
        },
        store
      ),
    (err) => err instanceof TenantConflictError && err.statusCode === 409
  );
});

test("4. Feature gating, SVG logo XSS rejection, and monthly quota enforcement", async () => {
  const store = createInMemoryTenantStore({
    users: [founderSession, alphaOwner].map(toSeedUser),
  });

  // Check sanitizer blocks SVG & javascript URLs
  const svgBlocked = sanitizeOrganizationBrandInput({
    logoUrl: "https://cdn.example.com/malicious.svg",
  });
  assert.equal(svgBlocked.ok, false);
  const svgDataBlocked = sanitizeOrganizationBrandInput({
    logoUrl: "data:image/svg+xml;base64,PHN2Zz4=",
  });
  assert.equal(svgDataBlocked.ok, false);

  const reqA = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo College Alpha",
      organizationType: "UNIVERSITY_COLLEGE",
      // CUSTOM_BRANDING omitted initially
      requestedFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS"],
    },
    store
  );
  const orgA = (
    await decideOrganizationRequest(
      {
        requestId: reqA.request.id,
        decision: "APPROVE",
        actor: founderSession,
        plan: "FREE",
        monthlyInterviewLimit: 2,
      },
      store
    )
  ).organization;

  // Branding fails while CUSTOM_BRANDING feature is disabled
  await assert.rejects(
    () =>
      updateOrganizationBranding(
        {
          orgId: orgA.id,
          brand: { displayName: "Alpha Campus", primaryColor: "#D4AF37" },
          actor: alphaOwner,
        },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Owner cannot self-enable Founder-only CUSTOM_DOMAIN or upgrade quota
  await assert.rejects(
    () =>
      updateOrganizationFeatures(
        {
          orgId: orgA.id,
          enabledFeatures: ["VOICE_INTERVIEWS", "CUSTOM_DOMAIN"],
          actor: alphaOwner,
        },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Founder enables CUSTOM_BRANDING on PRO plan
  await updateOrganizationFeatures(
    {
      orgId: orgA.id,
      enabledFeatures: ["VOICE_INTERVIEWS", "SCORE_REPORTS", "CUSTOM_BRANDING"],
      plan: "PRO",
      monthlyInterviewLimit: 2,
      actor: founderSession,
    },
    store
  );

  // SVG logo still fails validation (400)
  await assert.rejects(
    () =>
      updateOrganizationBranding(
        {
          orgId: orgA.id,
          brand: { displayName: "Alpha Campus", logoUrl: "https://example.com/logo.svg" },
          actor: alphaOwner,
        },
        store
      ),
    (err) => err instanceof TenantValidationError && err.statusCode === 400
  );

  // Valid PNG logo saves cleanly
  const branded = await updateOrganizationBranding(
    {
      orgId: orgA.id,
      brand: {
        displayName: "Alpha Institute Portal",
        logoUrl: "https://veyrai.world/veyrai-logo.png",
        primaryColor: "#D4AF37",
        secondaryColor: "#4F46E5",
        aiInterviewerName: "Prof. Aria",
      },
      actor: alphaOwner,
    },
    store
  );
  assert.equal(branded.displayName, "Alpha Institute Portal");

  // Monthly quota enforcement: 2 permitted, 3rd blocked cleanly
  const q1 = await checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store);
  const q2 = await checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store);
  const q3 = await checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store);
  assert.equal(q1.allowed, true);
  assert.equal(q2.allowed, true);
  assert.equal(q3.allowed, false);
});

test("5. Cloudflare Edge router auth/shell isolation guards for /org and /admin/organisations", async () => {
  const ctx = { waitUntil() {} };
  const env = { AUTH_SECRET: "test-secret-key" };

  // Unauthenticated /org redirects to login without exposing shell
  const orgRes = await handleEdgeApi(new Request("https://veyrai.world/org"), env, ctx);
  assert.equal(orgRes?.status, 307);
  assert.ok(orgRes?.headers.get("location")?.startsWith("/login"));

  // Unauthenticated /admin/organisations redirects to login
  const founderUiRes = await handleEdgeApi(
    new Request("https://veyrai.world/admin/organisations"),
    env,
    ctx
  );
  assert.equal(founderUiRes?.status, 307);
  assert.ok(founderUiRes?.headers.get("location")?.startsWith("/login"));

  // Unauthenticated /api/org/workspace and /api/admin/org-requests return 401 no-store
  const orgApiRes = await handleEdgeApi(
    new Request("https://veyrai.world/api/org/workspace"),
    env,
    ctx
  );
  assert.equal(orgApiRes?.status, 401);
  assert.match(orgApiRes?.headers.get("cache-control") || "", /no-store/);

  const adminApiRes = await handleEdgeApi(
    new Request("https://veyrai.world/api/admin/org-requests"),
    env,
    ctx
  );
  assert.equal(adminApiRes?.status, 401);
  assert.match(adminApiRes?.headers.get("cache-control") || "", /no-store/);
});

test("6. Concurrent invite acceptance & quota races enforce strict single-use and monthly limits", async () => {
  const store = createInMemoryTenantStore({
    users: [founderSession, alphaOwner, multiOrgUser].map(toSeedUser),
  });

  const reqA = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo Training Institute Alpha",
      organizationType: "TRAINING_INSTITUTE",
    },
    store
  );

  // Concurrent approval decisions only create 1 organisation
  const [ap1, ap2] = await Promise.all([
    decideOrganizationRequest(
      {
        requestId: reqA.request.id,
        decision: "APPROVE",
        actor: founderSession,
        plan: "PRO",
        monthlyInterviewLimit: 2,
      },
      store
    ),
    decideOrganizationRequest(
      {
        requestId: reqA.request.id,
        decision: "APPROVE",
        actor: founderSession,
      },
      store
    ),
  ]);
  assert.equal(store.organizations.size, 1);
  const orgA = ap1.organization || ap2.organization;

  // Concurrent invite accept: strictly 1 succeeds, second rejected with 409
  const inv = await inviteOrganizationMember(
    {
      orgId: orgA.id,
      email: multiOrgUser.email,
      orgRole: "TRAINER_RECRUITER",
      actor: alphaOwner,
    },
    store
  );

  const acceptResults = await Promise.allSettled([
    acceptOrganizationInvitation({ token: inv.inviteToken, actor: multiOrgUser }, store),
    acceptOrganizationInvitation({ token: inv.inviteToken, actor: multiOrgUser }, store),
  ]);
  assert.equal(acceptResults.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(acceptResults.filter((r) => r.status === "rejected").length, 1);

  // Concurrent interview quota consumption: limit 2, 4 parallel requests -> 2 succeed, 2 blocked
  const quotaRuns = await Promise.all([
    checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store),
    checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store),
    checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store),
    checkOrgQuotaAndRecordInterview({ orgId: orgA.id, stage: "CREATED" }, store),
  ]);
  assert.equal(quotaRuns.filter((q) => q.allowed).length, 2);
  assert.equal(quotaRuns.filter((q) => !q.allowed).length, 2);
});

test("7. Least-privilege trainer scope, candidate usage stripping, and org execution enforcement", async () => {
  const trainerAlpha = {
    userId: "usr_trainer_alpha",
    email: "trainer@alpha-college.edu",
    name: "Trainer Alpha",
    role: "CANDIDATE",
    orgId: null,
  };
  const suspendedUser = {
    userId: "usr_suspended",
    email: "suspended@alpha-college.edu",
    name: "Suspended User",
    role: "CANDIDATE",
    orgId: null,
    trustState: "SUSPENDED",
  };
  const store = createInMemoryTenantStore({
    users: [
      founderSession,
      alphaOwner,
      trainerAlpha,
      alphaStudent,
      alphaStudentOther,
      suspendedUser,
    ].map((u) => ({ ...toSeedUser(u), trustState: u.trustState })),
  });

  const reqA = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Demo Training Institute Alpha",
      organizationType: "TRAINING_INSTITUTE",
      // Intentionally omit LIVE_CODING
      requestedFeatures: ["VOICE_INTERVIEWS", "SCORE_REPORTS"],
    },
    store
  );
  const orgA = (
    await decideOrganizationRequest(
      {
        requestId: reqA.request.id,
        decision: "APPROVE",
        actor: founderSession,
        plan: "FREE",
        monthlyInterviewLimit: 5,
      },
      store
    )
  ).organization;

  await store.upsertOrganizationMember({
    orgId: orgA.id,
    userId: trainerAlpha.userId,
    orgRole: "TRAINER_RECRUITER",
    status: "ACTIVE",
  });
  await store.upsertOrganizationMember({
    orgId: orgA.id,
    userId: alphaStudent.userId,
    orgRole: "STUDENT_CANDIDATE",
    status: "ACTIVE",
  });
  await store.upsertOrganizationMember({
    orgId: orgA.id,
    userId: suspendedUser.userId,
    orgRole: "ORG_ADMIN",
    status: "ACTIVE",
  });

  store.interviews.set("iv_assigned", {
    id: "iv_assigned",
    userId: alphaStudent.userId,
    orgId: orgA.id,
    title: "Assigned Campus Screen",
    role: "Backend Engineer",
    status: "COMPLETED",
    overallScore: null,
    blueprint: JSON.stringify({ invitedBy: trainerAlpha.userId }),
    createdAt: new Date(),
  });
  store.interviews.set("iv_unassigned", {
    id: "iv_unassigned",
    userId: alphaStudentOther.userId,
    orgId: orgA.id,
    title: "Unassigned Cohort Screen",
    role: "ML Engineer",
    status: "COMPLETED",
    overallScore: null,
    blueprint: JSON.stringify({ invitedBy: alphaOwner.userId }),
    createdAt: new Date(),
  });

  // Trainer only sees assigned interview, forbidden from unassigned candidate interview
  const trainerSnap = await getOrganizationWorkspaceSnapshot(
    { actor: trainerAlpha, requestedOrgId: orgA.id },
    store
  );
  assert.equal(trainerSnap.interviews.length, 1);
  assert.equal(trainerSnap.interviews[0].id, "iv_assigned");
  assert.equal(trainerSnap.usage, null);
  assert.equal(trainerSnap.billingAgreements.length, 0);

  await assert.rejects(
    () => assertCanAccessTenantInterview({ interviewId: "iv_unassigned", actor: trainerAlpha }, store),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  // Candidate receives zero org usage/billing data
  const studentSnap = await getOrganizationWorkspaceSnapshot(
    { actor: alphaStudent, requestedOrgId: orgA.id },
    store
  );
  assert.equal(studentSnap.usage, null);
  assert.equal(studentSnap.organization.monthlyInterviewLimit, null);
  assert.equal(studentSnap.billingAgreements.length, 0);

  // Disabled LIVE_CODING blocked on execution check; suspended user blocked; individual learner passes
  await assert.rejects(
    () =>
      enforceOrganizationExecutionAllowance(
        {
          actor: alphaOwner,
          orgId: orgA.id,
          requiredFeature: "LIVE_CODING",
          consumeSlot: false,
        },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  await assert.rejects(
    () =>
      enforceOrganizationExecutionAllowance(
        {
          actor: suspendedUser,
          orgId: orgA.id,
          requiredFeature: "VOICE_INTERVIEWS",
          consumeSlot: false,
        },
        store
      ),
    (err) => err instanceof AuthorizationError && err.statusCode === 403
  );

  const ind = await enforceOrganizationExecutionAllowance(
    { actor: individualStudent, orgId: null, requiredFeature: "LIVE_CODING", consumeSlot: true },
    store
  );
  assert.deepEqual(ind, { mode: "INDIVIDUAL", allowed: true, orgId: null });
});

test("8. Founder unlimited operations bypass suspended orgs, quotas, rate limits & false 403 paywalls", async () => {
  const store = createInMemoryTenantStore({
    users: [toSeedUser(founderSession), toSeedUser(alphaOwner)],
  });
  const req = await submitOrganizationRequest(
    {
      applicantUserId: alphaOwner.userId,
      requesterName: alphaOwner.name,
      requesterEmail: alphaOwner.email,
      organizationName: "Suspended Test Org",
      organizationType: "BUSINESS_COMPANY",
      requestedFeatures: ["VOICE_INTERVIEWS"],
    },
    store
  );
  const org = (
    await decideOrganizationRequest(
      {
        requestId: req.request.id,
        decision: "APPROVE",
        actor: founderSession,
        plan: "FREE",
        monthlyInterviewLimit: 0,
      },
      store
    )
  ).organization;
  org.status = "SUSPENDED";
  store.organizations.set(org.id, org);

  // Founder executes LIVE_CODING even when org is SUSPENDED, feature disabled, and quota is 0
  const allowed = await enforceOrganizationExecutionAllowance(
    { actor: founderSession, orgId: org.id, requiredFeature: "LIVE_CODING", consumeSlot: true },
    store
  );
  assert.deepEqual(allowed, { mode: "ORGANISATION", allowed: true, orgId: org.id });

  const edgeTenantSrc = fs.readFileSync(path.join(process.cwd(), "src/cloudflare/edgeTenant.ts"), "utf8");
  const edgeInterviewsSrc = fs.readFileSync(path.join(process.cwd(), "src/cloudflare/edgeInterviews.ts"), "utf8");
  const edgeVoiceSrc = fs.readFileSync(path.join(process.cwd(), "src/cloudflare/edgeVoice.ts"), "utf8");
  const edgeStudioSrc = fs.readFileSync(path.join(process.cwd(), "src/cloudflare/edgePartnerStudio.ts"), "utf8");
  const resourceSvcSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/services/resourceAccessService.ts"), "utf8");
  const newIvSrc = fs.readFileSync(path.join(process.cwd(), "src/app/interviews/new/page.tsx"), "utf8");

  assert.match(edgeTenantSrc, /if\s*\(!orgId \|\| isFounderActor\(session\)\)/);
  assert.match(edgeInterviewsSrc, /!isFounder && !checkIsolateRateLimit\(`iv_create:/);
  assert.match(edgeInterviewsSrc, /!isFounderActor\(session\) && !checkIsolateRateLimit\(`iv_turn:/);
  assert.match(edgeVoiceSrc, /!isFounderActor\(session\) && !checkVoiceRateLimit\(`stt_token:/);
  assert.match(edgeVoiceSrc, /!isFounderActor\(session\) && !checkVoiceRateLimit\(`code_exec:/);
  assert.match(edgeStudioSrc, /if\s*\(!isFounder\)\s*\{\s*const ipOk = await consumeRateLimit/s);
  assert.match(resourceSvcSrc, /if\s*\(isFounder\)\s*\{\s*return;\s*\}/s);
  assert.ok(!newIvSrc.includes("res.status === 403 || data.code === \"DEVICE_TRIAL_ALREADY_USED\""), "Generic 403 must not masquerade as Device Free-Trial Limit Reached");
});
