import {
  verifyEdgeSession,
  invalidateEdgeSessionCache,
  issueEdgeSessionForUser,
} from "./edgeAuth.ts";
import { MAX_BULK_INVITE_BATCH } from "../lib/services/bulkInvitationService.ts";
import {
  ALL_COMMERCIAL_PIPELINE_STAGES,
  computePipelineSummary,
  parseLeadPrivateMetadata,
  serializeLeadPrivateMetadata,
} from "../lib/services/crmPipelineMeta.ts";
import { getUtcDateKey } from "../lib/services/siteAnalyticsHelpers.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  escapeHtml,
  generateId,
  getAuthSecret,
  getClientIp,
  getSql,
  jsonResponse,
  recordEdgeServerMilestone,
  emitEdgeAnalyticsEvents,
  safeJsonForScriptTag,
} from "./edgeShared.ts";
import {
  DEFAULT_ORG_FEATURES,
  canAccessOrgScopedInterview,
  getCurrentMonthKey,
  getPermissionsForOrgRole,
  getPlanAllowedFeaturePool,
  getTenantSlug,
  hasOrgFeature,
  hasOrgPermission,
  isFounderActor,
  normalizeOrgRole,
  normalizeOrganizationType,
  parseEnabledFeatures,
  sanitizeOrganizationBrandInput,
} from "../lib/services/tenantAccessService.ts";

async function sha256HexEdge(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomHexEdge(byteLen = 24): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function isRelationMissing(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return msg.includes("42P01") || msg.includes("does not exist") || msg.includes("42703");
}

function handleSqlError(err: unknown, ctxName: string): Response {
  if (isRelationMissing(err)) {
    return jsonResponse(
      {
        error: "Phase 2 organisation database migration has not been applied on this database yet.",
        migrationPending: true,
      },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  console.error(`[EdgeTenant:${ctxName}]`, err);
  return jsonResponse({ error: "Internal server error" }, 500, PRIVATE_NO_STORE_HEADERS);
}

async function resolveEdgeTenant(
  sql: NonNullable<ReturnType<typeof getSql>>,
  userId: string,
  userEmail: string,
  userRole: string,
  requestedOrgId: string | null
): Promise<{
  org: Record<string, any> | null;
  membership: Record<string, any> | null;
  memberships: Array<Record<string, any>>;
  errorResponse: Response | null;
}> {
  let orgMemberTableAvailable = true;
  let memberships: Array<Record<string, any>> = [];
  let suspendedOrgIds = new Set<string>();
  try {
    const allRows = (await sql(
      `SELECT m."id", m."orgId", m."userId", m."orgRole", m."status", m."joinedAt",
              o."name", o."slug", o."plan", o."organizationType", o."status" AS "orgStatus",
              o."displayName", o."logoUrl", o."primaryColor", o."secondaryColor",
              o."aiInterviewerName", o."welcomeMessage", o."customDomain", o."setupSkippedStepsJson", o."enabledFeaturesJson", o."monthlyInterviewLimit"
       FROM "OrganizationMember" m
       JOIN "Organization" o ON o."id" = m."orgId"
       WHERE m."userId" = $1
       ORDER BY m."joinedAt" ASC`,
      [userId]
    )) as Array<Record<string, any>>;
    for (const row of allRows) {
      if (row.status === "ACTIVE") {
        memberships.push(row);
      } else {
        suspendedOrgIds.add(String(row.orgId));
      }
    }
  } catch (err) {
    if (!isRelationMissing(err)) throw err;
    orgMemberTableAvailable = false;
  }

  const userRows = (await sql(
    `SELECT "orgId", "role", "name", "email", "trustState" FROM "User" WHERE "id" = $1 LIMIT 1`,
    [userId]
  )) as Array<{
    orgId: string | null;
    role: string;
    name: string;
    email: string;
    trustState: string | null;
  }>;
  const userRec = userRows[0];
  if (userRec?.trustState === "SUSPENDED") {
    return {
      org: null,
      membership: null,
      memberships: [],
      errorResponse: jsonResponse(
        { error: "Forbidden: User account is currently suspended." },
        403,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }

  // Allow legacy User.orgId fallback ONLY pre-migration or when the org has zero OrganizationMember rows
  if (!orgMemberTableAvailable || (memberships.length === 0 && suspendedOrgIds.size === 0 && userRec?.orgId)) {
    let allowLegacyFallback = !orgMemberTableAvailable;
    if (orgMemberTableAvailable && userRec?.orgId) {
      const orgMemberCountRows = (await sql(
        `SELECT COUNT(*)::int AS "cnt" FROM "OrganizationMember" WHERE "orgId" = $1`,
        [userRec.orgId]
      )) as Array<{ cnt: number }>;
      allowLegacyFallback = Number(orgMemberCountRows[0]?.cnt ?? 0) === 0;
    }
    if (allowLegacyFallback && userRec?.orgId) {
      const legacyOrgs = (await sql(
        `SELECT "id", "name", "slug", "plan", "status" FROM "Organization" WHERE "id" = $1 LIMIT 1`,
        [userRec.orgId]
      )) as Array<Record<string, any>>;
      if (legacyOrgs[0]) {
        memberships = [
          {
            id: `legacy_${userId}_${legacyOrgs[0].id}`,
            orgId: legacyOrgs[0].id,
            userId,
            orgRole: normalizeOrgRole(userRec.role),
            status: "ACTIVE",
            name: legacyOrgs[0].name,
            slug: legacyOrgs[0].slug,
            plan: legacyOrgs[0].plan,
            organizationType: "BUSINESS_COMPANY",
            orgStatus: legacyOrgs[0].status || "ACTIVE",
            displayName: legacyOrgs[0].name,
            logoUrl: null,
            primaryColor: null,
            secondaryColor: null,
            aiInterviewerName: null,
            welcomeMessage: null,
            customDomain: null,
            setupSkippedStepsJson: "[]",
            enabledFeaturesJson: JSON.stringify(DEFAULT_ORG_FEATURES),
            monthlyInterviewLimit: 50,
          },
        ];
      }
    }
  }

  const sessionOrgId = userRec?.orgId ?? null;
  const explicitTarget = requestedOrgId && requestedOrgId.trim() ? requestedOrgId.trim() : null;
  const targetOrgId = explicitTarget || sessionOrgId || memberships[0]?.orgId || null;

  if (!targetOrgId) {
    return { org: null, membership: null, memberships, errorResponse: null };
  }

  const matched = memberships.find((m) => m.orgId === targetOrgId);
  if (matched) {
    if (matched.orgStatus === "SUSPENDED" && !isFounderActor({ email: userEmail, role: userRole as any })) {
      return {
        org: null,
        membership: null,
        memberships,
        errorResponse: jsonResponse(
          { error: "Organisation access is currently suspended." },
          403,
          PRIVATE_NO_STORE_HEADERS
        ),
      };
    }
    return { org: matched, membership: matched, memberships, errorResponse: null };
  }

  if (isFounderActor({ email: userEmail, role: userRole as any })) {
    const orgRows = (await sql(
      `SELECT "id", "name", "slug", "plan", "organizationType", "status" AS "orgStatus",
              "displayName", "logoUrl", "primaryColor", "secondaryColor",
              "aiInterviewerName", "welcomeMessage", "customDomain", "setupSkippedStepsJson", "enabledFeaturesJson", "monthlyInterviewLimit"
       FROM "Organization" WHERE "id" = $1 LIMIT 1`,
      [targetOrgId]
    )) as Array<Record<string, any>>;
    if (orgRows.length === 0) {
      return {
        org: null,
        membership: null,
        memberships,
        errorResponse: jsonResponse({ error: "Organisation not found." }, 404, PRIVATE_NO_STORE_HEADERS),
      };
    }
    const founderSynthetic: Record<string, any> = {
      ...orgRows[0],
      orgId: orgRows[0].id,
      orgRole: "ORG_OWNER",
      status: "ACTIVE",
    };
    return { org: founderSynthetic, membership: founderSynthetic, memberships, errorResponse: null };
  }

  return {
    org: null,
    membership: null,
    memberships,
    errorResponse: jsonResponse(
      { error: "Forbidden: You do not belong to the requested organisation." },
      403,
      PRIVATE_NO_STORE_HEADERS
    ),
  };
}

export async function handleOrgWorkspaceGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const requestedOrgId = new URL(req.url).searchParams.get("orgId");
    const resolved = await resolveEdgeTenant(
      sql,
      session.userId,
      session.email,
      session.role,
      requestedOrgId
    );
    if (resolved.errorResponse) return resolved.errorResponse;

    const summaryMemberships = resolved.memberships.map((m) => ({
      orgId: m.orgId,
      orgRole: normalizeOrgRole(m.orgRole),
      status: m.status,
      organizationName: m.displayName || m.name,
      organizationSlug: m.slug,
      organizationType: normalizeOrganizationType(m.organizationType),
    }));

    if (!resolved.org || !resolved.membership) {
      return jsonResponse(
        {
          authenticated: true,
          hasOrganization: false,
          activeOrgId: null,
          orgRole: null,
          permissions: [],
          memberships: summaryMemberships,
          organization: null,
          members: [],
          invitations: [],
          interviews: [],
          usage: null,
          billingAgreements: [],
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const orgRole = normalizeOrgRole(resolved.membership.orgRole);
    const permissions = getPermissionsForOrgRole(orgRole);
    const canViewMembers = hasOrgPermission(orgRole, "org:view_members");
    const canViewInvites = hasOrgPermission(orgRole, "org:view_invitations");
    const canViewAllInterviews = hasOrgPermission(orgRole, "org:view_all_interviews");
    const canViewAssignedInterviews = hasOrgPermission(orgRole, "org:view_assigned_interviews");
    const canViewUsage = hasOrgPermission(orgRole, "org:view_usage");
    const canViewBilling = hasOrgPermission(orgRole, "org:view_billing");
    const monthKey = getCurrentMonthKey();

    const members = canViewMembers
      ? ((await sql(
          `SELECT m."id", m."userId", u."name", u."email", m."orgRole", m."status", m."joinedAt"
           FROM "OrganizationMember" m
           JOIN "User" u ON u."id" = m."userId"
           WHERE m."orgId" = $1
           ORDER BY m."joinedAt" ASC`,
          [resolved.org.orgId]
        )) as Array<Record<string, any>>)
      : [];

    const invitations = canViewInvites
      ? ((await sql(
          `SELECT "id", "email", "orgRole", "expiresAt", "acceptedAt", "revokedAt", "cohortGroup", "resentCount", "lastSentAt", "createdAt"
           FROM "OrganizationInvitation"
           WHERE "orgId" = $1
           ORDER BY "createdAt" DESC LIMIT 100`,
          [resolved.org.orgId]
        )) as Array<Record<string, any>>)
      : [];

    const assignedPattern = `%"invitedBy":"${session.userId}"%`;
    const trainerPattern = `%"assignedTrainerId":"${session.userId}"%`;
    const interviewsRaw = (await sql(
      canViewAllInterviews
        ? `SELECT i."id", i."title", i."role", i."status", i."createdAt", u."name" AS "candidateName",
                  rep."problemSolvingObservations", rep."gaps"
           FROM "Interview" i
           LEFT JOIN "User" u ON u."id" = i."userId"
           LEFT JOIN "InterviewReport" rep ON rep."interviewId" = i."id"
           WHERE i."orgId" = $1
           ORDER BY i."createdAt" DESC LIMIT 100`
        : canViewAssignedInterviews
          ? `SELECT i."id", i."title", i."role", i."status", i."createdAt", u."name" AS "candidateName",
                    rep."problemSolvingObservations", rep."gaps"
             FROM "Interview" i
             LEFT JOIN "User" u ON u."id" = i."userId"
             LEFT JOIN "InterviewReport" rep ON rep."interviewId" = i."id"
             WHERE i."orgId" = $1
               AND (i."userId" = $2 OR i."blueprint" LIKE $3 OR i."blueprint" LIKE $4)
             ORDER BY i."createdAt" DESC LIMIT 100`
          : `SELECT i."id", i."title", i."role", i."status", i."createdAt",
                    rep."problemSolvingObservations", rep."gaps"
             FROM "Interview" i
             LEFT JOIN "InterviewReport" rep ON rep."interviewId" = i."id"
             WHERE i."orgId" = $1 AND i."userId" = $2
             ORDER BY i."createdAt" DESC LIMIT 100`,
      canViewAllInterviews
        ? [resolved.org.orgId]
        : canViewAssignedInterviews
          ? [resolved.org.orgId, session.userId, assignedPattern, trainerPattern]
          : [resolved.org.orgId, session.userId]
    )) as Array<Record<string, any>>;

    const interviews = interviewsRaw.map((i) => {
      let overallScore: number | null = null;
      let reportGaps: string[] = [];
      try {
        const obs = JSON.parse(String(i.problemSolvingObservations || "{}"));
        if (typeof obs?.rubricScores?.overallScore === "number") {
          overallScore = Math.round(obs.rubricScores.overallScore);
        }
      } catch {}
      try {
        const gArr = JSON.parse(String(i.gaps || "[]"));
        if (Array.isArray(gArr)) {
          reportGaps = gArr.filter((g: unknown) => typeof g === "string" && g.trim().length > 0).slice(0, 5);
        }
      } catch {}
      return {
        id: i.id,
        title: i.title,
        role: i.role,
        status: i.status,
        createdAt: i.createdAt,
        candidateName: i.candidateName,
        overallScore,
        reportGaps,
      };
    });

    let usageRow: Record<string, any> | null = null;
    if (canViewUsage) {
      try {
        const usageRows = (await sql(
          `SELECT "monthKey", "interviewsCreated", "interviewsCompleted", "voiceSeconds"
           FROM "OrganizationUsageMonthly"
           WHERE "orgId" = $1 AND "monthKey" = $2 LIMIT 1`,
          [resolved.org.orgId, monthKey]
        )) as Array<Record<string, any>>;
        usageRow = usageRows[0] ?? null;
      } catch (err) {
        if (!isRelationMissing(err)) throw err;
      }
    }

    let billingAgreements: Array<Record<string, any>> = [];
    if (canViewBilling) {
      try {
        billingAgreements = (await sql(
          `SELECT "id", "provider", "billingMode", "currency", "contractAmountMinor", "status", "notes", "startsAt", "endsAt"
           FROM "BillingAgreement"
           WHERE "orgId" = $1
           ORDER BY "createdAt" DESC`,
          [resolved.org.orgId]
        )) as Array<Record<string, any>>;
      } catch (err) {
        if (!isRelationMissing(err)) throw err;
      }
    }

    const nowMs = Date.now();
    const completedList = interviews.filter((i) => i.status === "COMPLETED");
    const completedCount = completedList.length;
    const scoredList = completedList.filter((i) => typeof i.overallScore === "number");
    const averageScore =
      scoredList.length > 0
        ? Math.round(scoredList.reduce((acc, i) => acc + Number(i.overallScore), 0) / scoredList.length)
        : null;
    const gapFreq = new Map<string, number>();
    for (const iv of completedList) {
      for (const g of iv.reportGaps) {
        const clean = g.trim().slice(0, 120);
        if (clean) gapFreq.set(clean, (gapFreq.get(clean) || 0) + 1);
      }
    }
    const commonSkillGaps = Array.from(gapFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([gap, count]) => ({ gap, count }));

    let setupSkippedSteps: string[] = [];
    try {
      const parsedSkip = JSON.parse(String(resolved.org.setupSkippedStepsJson || "[]"));
      if (Array.isArray(parsedSkip)) setupSkippedSteps = parsedSkip.map(String);
    } catch {}

    const activeInvitesCount = canViewInvites
      ? invitations.filter((i) => !i.acceptedAt && !i.revokedAt && new Date(i.expiresAt).getTime() > nowMs).length
      : 0;
    const limitVal = Number(resolved.org.monthlyInterviewLimit ?? 50);
    const createdMonth = Number(usageRow?.interviewsCreated ?? 0);
    const remainingQuota = canViewUsage ? Math.max(0, limitVal - createdMonth) : null;
    const recommendedNextAction =
      interviews.length === 0
        ? {
            label: "Configure & Launch First Assessment",
            href: `/interviews/new?orgId=${encodeURIComponent(resolved.org.orgId)}`,
            reason: "Launch an initial voice or coding interview to generate evidence scorecards.",
          }
        : activeInvitesCount === 0 && canViewMembers && members.length <= 1
          ? {
              label: "Invite Team & Candidates",
              href: "#tab-members",
              reason: "Add trainers or upload candidate CSV batches to populate your workspace.",
            }
          : completedCount === 0
            ? {
                label: "Resume Pending Session",
                href: `/interviews/${interviews[0].id}/live`,
                reason: "Complete your active interview to unlock your first verified competency report.",
              }
            : {
                label: "Review Verified Reports",
                href: `/interviews/${completedList[0].id}/report`,
                reason: "Inspect completed evidence citations and export branded PDF scorecards.",
              };

    return jsonResponse(
      {
        authenticated: true,
        hasOrganization: true,
        activeOrgId: resolved.org.orgId,
        orgRole,
        permissions,
        memberships: summaryMemberships,
        organization: {
          id: resolved.org.orgId,
          name: resolved.org.name,
          slug: resolved.org.slug,
          plan: resolved.org.plan,
          organizationType: normalizeOrganizationType(resolved.org.organizationType),
          status: resolved.org.orgStatus || "ACTIVE",
          displayName: resolved.org.displayName || resolved.org.name,
          logoUrl: resolved.org.logoUrl ?? null,
          primaryColor: resolved.org.primaryColor || "#D4AF37",
          secondaryColor: resolved.org.secondaryColor || "#4F46E5",
          aiInterviewerName: resolved.org.aiInterviewerName || "Elena Rostova",
          welcomeMessage: resolved.org.welcomeMessage ?? null,
          customDomain: resolved.org.customDomain ?? null,
          setupSkippedSteps,
          enabledFeatures: parseEnabledFeatures(resolved.org.enabledFeaturesJson),
          monthlyInterviewLimit: canViewUsage ? limitVal : null,
        },
        metrics: {
          totalMembers: canViewMembers ? members.length : null,
          activeInvitations: canViewInvites ? activeInvitesCount : null,
          totalInterviews: interviews.length,
          completedInterviews: completedCount,
        },
        customerSuccess: {
          completionRatePct: interviews.length > 0 ? Math.round((completedCount / interviews.length) * 100) : 0,
          averageScore,
          pendingInvitationsCount: canViewInvites ? activeInvitesCount : null,
          remainingQuota,
          commonSkillGaps,
          recommendedNextAction,
        },
        members,
        invitations: invitations.map((inv) => ({
          id: inv.id,
          email: inv.email,
          orgRole: normalizeOrgRole(inv.orgRole),
          expiresAt: inv.expiresAt,
          acceptedAt: inv.acceptedAt,
          revokedAt: inv.revokedAt,
          cohortGroup: inv.cohortGroup ?? null,
          resentCount: Number(inv.resentCount ?? 0),
          lastSentAt: inv.lastSentAt ?? null,
          createdAt: inv.createdAt,
          status: inv.revokedAt
            ? "REVOKED"
            : inv.acceptedAt
              ? "ACCEPTED"
              : new Date(inv.expiresAt).getTime() <= nowMs
                ? "EXPIRED"
                : "PENDING",
        })),
        interviews: interviews.map((i) => ({
          id: i.id,
          title: i.title,
          role: i.role,
          status: i.status,
          overallScore: i.overallScore,
          createdAt: i.createdAt,
          candidateName:
            canViewAllInterviews || canViewAssignedInterviews ? i.candidateName : session.name,
        })),
        usage: canViewUsage
          ? {
              monthKey,
              interviewsCreated: Number(usageRow?.interviewsCreated ?? 0),
              interviewsCompleted: Number(usageRow?.interviewsCompleted ?? 0),
              limit: Number(resolved.org.monthlyInterviewLimit ?? 50),
            }
          : null,
        billingAgreements,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "workspace");
  }
}

export async function handleOrgInvitationsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as {
      orgId?: string;
      email?: string;
      orgRole?: string;
      expiresInHours?: number;
    };
    const orgId = String(body.orgId || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const orgRole = normalizeOrgRole(body.orgRole);
    if (!orgId || !email.includes("@")) {
      return jsonResponse({ error: "Valid orgId and email are required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    if (!resolved.membership) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const actorRole = normalizeOrgRole(resolved.membership.orgRole);
    const canManage = hasOrgPermission(actorRole, "org:manage_invitations");
    const canInviteCandidate = hasOrgPermission(actorRole, "org:invite_candidates");
    if (!canManage && (!canInviteCandidate || orgRole !== "STUDENT_CANDIDATE")) {
      return jsonResponse({ error: "Forbidden: Role cannot invite this user type." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    if (orgRole === "ORG_OWNER" && actorRole !== "ORG_OWNER" && !isFounderActor(session)) {
      return jsonResponse({ error: "Forbidden: Only Owner can invite Owner." }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const rawToken = randomHexEdge(24);
    const tokenHash = await sha256HexEdge(rawToken);
    const hours = Math.max(1, Math.min(336, Number(body.expiresInHours || 72)));
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
    const invId = generateId("inv");

    await sql(
      `INSERT INTO "OrganizationInvitation" ("id", "orgId", "email", "orgRole", "tokenHash", "invitedByUserId", "expiresAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [invId, orgId, email, orgRole, tokenHash, session.userId, expiresAt.toISOString()]
    );

    const origin = new URL(req.url).origin;
    return jsonResponse(
      {
        success: true,
        invitation: { id: invId, email, orgRole, expiresAt },
        inviteUrl: `${origin}/org?inviteToken=${encodeURIComponent(rawToken)}`,
      },
      201,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "invitations-post");
  }
}

export async function handleOrgInvitationsDelete(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const url = new URL(req.url);
    const orgId = url.searchParams.get("orgId") || "";
    const invitationId = url.searchParams.get("invitationId") || "";
    if (!orgId || !invitationId) {
      return jsonResponse({ error: "orgId and invitationId required" }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    if (!resolved.membership || !hasOrgPermission(normalizeOrgRole(resolved.membership.orgRole), "org:manage_invitations")) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const updated = (await sql(
      `UPDATE "OrganizationInvitation"
       SET "revokedAt" = NOW()
       WHERE "id" = $1 AND "orgId" = $2 AND "acceptedAt" IS NULL
       RETURNING "id"`,
      [invitationId, orgId]
    )) as Array<{ id: string }>;

    if (updated.length === 0) {
      return jsonResponse({ error: "Invitation not found or already accepted." }, 404, PRIVATE_NO_STORE_HEADERS);
    }
    return jsonResponse({ success: true, invitationId }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "invitations-delete");
  }
}

export async function handleOrgBrandingPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as Record<string, any>;
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return jsonResponse({ error: "orgId required" }, 400, PRIVATE_NO_STORE_HEADERS);

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    if (
      !resolved.org ||
      !resolved.membership ||
      !hasOrgPermission(normalizeOrgRole(resolved.membership.orgRole), "org:manage_branding")
    ) {
      return jsonResponse({ error: "Forbidden: Branding permission required." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    if (!hasOrgFeature(resolved.org.enabledFeaturesJson, "CUSTOM_BRANDING") && !isFounderActor(session)) {
      return jsonResponse(
        { error: "Forbidden: Custom branding is not enabled on this organisation plan." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const sanitized = sanitizeOrganizationBrandInput(body);
    if (!sanitized.ok) {
      return jsonResponse({ error: sanitized.error }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const rows = (await sql(
      `UPDATE "Organization"
       SET "displayName" = $2,
           "logoUrl" = $3,
           "primaryColor" = $4,
           "secondaryColor" = $5,
           "aiInterviewerName" = $6,
           "welcomeMessage" = $7,
           "updatedAt" = NOW()
       WHERE "id" = $1
       RETURNING "id", "name", "displayName", "logoUrl", "primaryColor", "secondaryColor", "aiInterviewerName", "welcomeMessage"`,
      [
        orgId,
        sanitized.brand.displayName,
        sanitized.brand.logoUrl,
        sanitized.brand.primaryColor,
        sanitized.brand.secondaryColor,
        sanitized.brand.aiInterviewerName,
        sanitized.brand.welcomeMessage,
      ]
    )) as Array<Record<string, any>>;

    return jsonResponse({ success: true, organization: rows[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "branding-patch");
  }
}

export async function handleOrgFeaturesPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as Record<string, any>;
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return jsonResponse({ error: "orgId required" }, 400, PRIVATE_NO_STORE_HEADERS);

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    if (!resolved.org || !resolved.membership) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const founderOverride = isFounderActor(session);
    const orgRole = normalizeOrgRole(resolved.membership.orgRole);
    if (!founderOverride && !hasOrgPermission(orgRole, "org:manage_features")) {
      return jsonResponse({ error: "Forbidden: Owner or Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const requested = parseEnabledFeatures(body.enabledFeatures);
    if (!founderOverride) {
      const allowedPool = new Set(getPlanAllowedFeaturePool(resolved.org.plan));
      const disallowed = requested.filter((f) => !allowedPool.has(f));
      if (disallowed.length > 0) {
        return jsonResponse(
          { error: `Forbidden: Features (${disallowed.join(", ")}) require Founder approval.` },
          403,
          PRIVATE_NO_STORE_HEADERS
        );
      }
      if (typeof body.monthlyInterviewLimit === "number" || body.plan || body.status) {
        return jsonResponse(
          { error: "Forbidden: Plan tier, status, and monthly quota are Founder-controlled." },
          403,
          PRIVATE_NO_STORE_HEADERS
        );
      }
    }

    const updated = (await sql(
      `UPDATE "Organization"
       SET "enabledFeaturesJson" = $2,
           "monthlyInterviewLimit" = COALESCE($3, "monthlyInterviewLimit"),
           "plan" = COALESCE($4, "plan"),
           "status" = COALESCE($5, "status"),
           "updatedAt" = NOW()
       WHERE "id" = $1
       RETURNING "id", "enabledFeaturesJson", "monthlyInterviewLimit", "plan", "status"`,
      [
        orgId,
        JSON.stringify(requested),
        founderOverride && typeof body.monthlyInterviewLimit === "number"
          ? body.monthlyInterviewLimit
          : null,
        founderOverride && body.plan ? String(body.plan) : null,
        founderOverride && body.status ? String(body.status) : null,
      ]
    )) as Array<Record<string, any>>;

    return jsonResponse({ success: true, organization: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "features-patch");
  }
}

export async function handleAdminOrgRequestsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse(
      { error: "Forbidden: Founder access required." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const status = new URL(req.url).searchParams.get("status");
    const rows = (await sql(
      status
        ? `SELECT * FROM "OrganizationRequest" WHERE "status" = $1 ORDER BY "createdAt" DESC LIMIT 100`
        : `SELECT * FROM "OrganizationRequest" ORDER BY "createdAt" DESC LIMIT 100`,
      status ? [status] : []
    )) as Array<Record<string, any>>;

    return jsonResponse({ requests: rows }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "admin-org-requests-get");
  }
}

export async function handleAdminOrgRequestDecisionPost(
  requestId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse(
      { error: "Forbidden: Only the verified Veyrai Founder can review organisation approvals." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as {
      decision?: "APPROVE" | "REJECT";
      note?: string;
      plan?: string;
      monthlyInterviewLimit?: number;
      enabledFeatures?: string[];
    };
    if (body.decision !== "APPROVE" && body.decision !== "REJECT") {
      return jsonResponse({ error: "decision must be APPROVE or REJECT" }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const reqRows = (await sql(
      `SELECT * FROM "OrganizationRequest" WHERE "id" = $1 LIMIT 1`,
      [requestId]
    )) as Array<Record<string, any>>;
    const existingReq = reqRows[0];
    if (!existingReq) {
      return jsonResponse({ error: "Organisation request not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    }

    if (body.decision === "REJECT") {
      if (existingReq.status === "APPROVED") {
        return jsonResponse({ error: "Approved requests cannot be rejected." }, 409, PRIVATE_NO_STORE_HEADERS);
      }
      const rejected = (await sql(
        `UPDATE "OrganizationRequest"
         SET "status" = 'REJECTED', "reviewedByUserId" = $2, "reviewedAt" = NOW(), "reviewNote" = $3, "updatedAt" = NOW()
         WHERE "id" = $1
         RETURNING *`,
        [requestId, session.userId, body.note ?? null]
      )) as Array<Record<string, any>>;
      return jsonResponse(
        { success: true, status: "REJECTED", request: rejected[0], organization: null, idempotentReplay: false },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    // Atomic CAS lock prevents concurrent duplicate provisioning across workers
    const claimedRows = (await sql(
      `UPDATE "OrganizationRequest"
       SET "status" = 'APPROVED', "reviewedByUserId" = $2, "reviewedAt" = NOW(), "reviewNote" = $3, "updatedAt" = NOW()
       WHERE "id" = $1 AND "status" = 'PENDING' AND "provisionedOrgId" IS NULL
       RETURNING *`,
      [requestId, session.userId, body.note ?? null]
    )) as Array<Record<string, any>>;

    if (claimedRows.length === 0) {
      let latest = (
        await sql(`SELECT * FROM "OrganizationRequest" WHERE "id" = $1 LIMIT 1`, [requestId])
      )[0] as Record<string, any> | undefined;
      if (!latest) {
        return jsonResponse({ error: "Organisation request not found." }, 404, PRIVATE_NO_STORE_HEADERS);
      }
      if (latest.status === "APPROVED" && !latest.provisionedOrgId) {
        await new Promise((r) => setTimeout(r, 40));
        latest = (
          await sql(`SELECT * FROM "OrganizationRequest" WHERE "id" = $1 LIMIT 1`, [requestId])
        )[0] as Record<string, any> | undefined;
      }
      const existingOrg = latest?.provisionedOrgId
        ? ((await sql(`SELECT * FROM "Organization" WHERE "id" = $1 LIMIT 1`, [latest.provisionedOrgId]))[0] ?? null)
        : null;
      return jsonResponse(
        {
          success: true,
          status: latest?.status || "APPROVED",
          request: latest,
          organization: existingOrg,
          idempotentReplay: true,
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const claimedReq = claimedRows[0];
    const baseSlug =
      claimedReq.requestedSlug ||
      getTenantSlug(claimedReq.organizationName) ||
      `org-${requestId.slice(0, 6)}`;
    const slugHit = (await sql(`SELECT "id" FROM "Organization" WHERE "slug" = $1 LIMIT 1`, [baseSlug])) as Array<{
      id: string;
    }>;
    const finalSlug = slugHit.length > 0 ? `${baseSlug}-${randomHexEdge(2)}` : baseSlug;
    const orgId = generateId("org");
    const features = body.enabledFeatures?.length
      ? parseEnabledFeatures(body.enabledFeatures)
      : parseEnabledFeatures(claimedReq.requestedFeaturesJson);

    let parsedBrand: Record<string, any> = {};
    try {
      parsedBrand = JSON.parse(String(claimedReq.requestedBrandJson || "{}"));
    } catch {
      parsedBrand = {};
    }
    const safeBrand = sanitizeOrganizationBrandInput(parsedBrand);

    let orgRows: Array<Record<string, any>>;
    try {
      orgRows = (await sql(
        `INSERT INTO "Organization"
         ("id", "name", "slug", "plan", "organizationType", "status", "displayName", "logoUrl", "primaryColor", "secondaryColor", "aiInterviewerName", "welcomeMessage", "enabledFeaturesJson", "monthlyInterviewLimit", "approvedByUserId", "approvedAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())
         RETURNING *`,
        [
          orgId,
          existingReq.organizationName,
          finalSlug,
          body.plan || "PRO",
          normalizeOrganizationType(existingReq.organizationType),
          (safeBrand.ok ? safeBrand.brand.displayName : null) || existingReq.organizationName,
          safeBrand.ok ? safeBrand.brand.logoUrl : null,
          safeBrand.ok ? safeBrand.brand.primaryColor : null,
          safeBrand.ok ? safeBrand.brand.secondaryColor : null,
          safeBrand.ok ? safeBrand.brand.aiInterviewerName : null,
          safeBrand.ok ? safeBrand.brand.welcomeMessage : null,
          JSON.stringify(features),
          body.monthlyInterviewLimit ?? 150,
          session.userId,
        ]
      )) as Array<Record<string, any>>;
    } catch (insertErr) {
      await sql(
        `UPDATE "OrganizationRequest" SET "status" = 'PENDING', "updatedAt" = NOW() WHERE "id" = $1 AND "provisionedOrgId" IS NULL`,
        [requestId]
      ).catch(() => null);
      throw insertErr;
    }

    const ownerUsers = (await sql(
      `SELECT "id", "orgId" FROM "User" WHERE "id" = $1 OR LOWER("email") = LOWER($2) LIMIT 1`,
      [existingReq.applicantUserId || "__none__", existingReq.requesterEmail]
    )) as Array<{ id: string; orgId: string | null }>;

    if (ownerUsers[0]) {
      await sql(
        `INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "invitedByUserId")
         VALUES ($1, $2, $3, 'ORG_OWNER', 'ACTIVE', $4)
         ON CONFLICT ("orgId", "userId") DO UPDATE SET "orgRole" = 'ORG_OWNER', "status" = 'ACTIVE'`,
        [generateId("mem"), orgId, ownerUsers[0].id, session.userId]
      );
      if (!ownerUsers[0].orgId) {
        await sql(`UPDATE "User" SET "orgId" = $2 WHERE "id" = $1`, [ownerUsers[0].id, orgId]);
      }
    }

    await sql(
      `INSERT INTO "BillingAgreement" ("id", "orgId", "provider", "billingMode", "currency", "status", "notes", "startsAt")
       VALUES ($1, $2, 'MANUAL_AGREEMENT', 'MANUAL_INVOICE', 'INR', 'ACTIVE', 'Provisioned via Founder approval queue', NOW())`,
      [generateId("bill"), orgId]
    );

    const updatedReq = (await sql(
      `UPDATE "OrganizationRequest"
       SET "provisionedOrgId" = $2, "updatedAt" = NOW()
       WHERE "id" = $1 AND "provisionedOrgId" IS NULL
       RETURNING *`,
      [requestId, orgId]
    )) as Array<Record<string, any>>;

    await recordEdgeServerMilestone(sql, "organisation_approved", ctx);
    await emitEdgeAnalyticsEvents(
      sql,
      [
        { eventType: "ORGANIZATION_ACTIVATION", entityId: orgId, userId: ownerUsers[0]?.id || session.userId },
        ...(ownerUsers[0]
          ? [{ eventType: "EMPLOYER_REGISTRATION" as const, entityId: ownerUsers[0].id, userId: ownerUsers[0].id }]
          : []),
      ],
      ctx
    );
    return jsonResponse(
      {
        success: true,
        status: "APPROVED",
        request: updatedReq[0] ?? claimedReq,
        organization: orgRows[0],
        idempotentReplay: false,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "admin-org-decision");
  }
}

export async function handleOrgInvitationAcceptPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as { token?: string };
    const raw = String(body.token || "").trim();
    if (!raw) return jsonResponse({ error: "Invitation token is required." }, 400, PRIVATE_NO_STORE_HEADERS);

    const tokenHash = await sha256HexEdge(raw);
    const rows = (await sql(
      `SELECT * FROM "OrganizationInvitation" WHERE "tokenHash" = $1 LIMIT 1`,
      [tokenHash]
    )) as Array<Record<string, any>>;
    const inv = rows[0];
    if (!inv) return jsonResponse({ error: "Invitation link is invalid." }, 404, PRIVATE_NO_STORE_HEADERS);
    if (inv.revokedAt) return jsonResponse({ error: "Invitation has been revoked." }, 403, PRIVATE_NO_STORE_HEADERS);
    if (inv.acceptedAt) return jsonResponse({ error: "Invitation has already been accepted." }, 409, PRIVATE_NO_STORE_HEADERS);
    if (new Date(inv.expiresAt).getTime() <= Date.now()) {
      return jsonResponse({ error: "Invitation has expired." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    if (String(inv.email).toLowerCase().trim() !== session.email.toLowerCase().trim()) {
      return jsonResponse(
        { error: "Forbidden: Sign in with the invited email address to accept this invitation." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const orgRows = (await sql(
      `SELECT "id", "name", "displayName", "status" FROM "Organization" WHERE "id" = $1 LIMIT 1`,
      [inv.orgId]
    )) as Array<Record<string, any>>;
    const org = orgRows[0];
    if (!org) return jsonResponse({ error: "Target organisation not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    if (org.status === "SUSPENDED") {
      return jsonResponse({ error: "Target organisation is suspended." }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    // Atomic single-use CAS claim
    const claimed = (await sql(
      `UPDATE "OrganizationInvitation"
       SET "acceptedAt" = NOW(), "acceptedByUserId" = $2
       WHERE "id" = $1 AND "acceptedAt" IS NULL AND "revokedAt" IS NULL AND "expiresAt" > NOW()
       RETURNING "id"`,
      [inv.id, session.userId]
    )) as Array<{ id: string }>;

    if (claimed.length === 0) {
      return jsonResponse(
        { error: "Invitation was already accepted, revoked, or expired." },
        409,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const orgRole = normalizeOrgRole(inv.orgRole);
    await sql(
      `INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "invitedByUserId")
       VALUES ($1, $2, $3, $4, 'ACTIVE', $5)
       ON CONFLICT ("orgId", "userId") DO UPDATE SET "orgRole" = $4, "status" = 'ACTIVE'`,
      [generateId("mem"), org.id, session.userId, orgRole, inv.invitedByUserId]
    );
    await sql(`UPDATE "User" SET "orgId" = COALESCE("orgId", $2) WHERE "id" = $1`, [
      session.userId,
      org.id,
    ]);

    return jsonResponse(
      {
        success: true,
        orgId: org.id,
        organizationName: org.displayName || org.name,
        orgRole,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "invitation-accept");
  }
}

export async function enforceEdgeOrgExecutionPolicy(
  sql: NonNullable<ReturnType<typeof getSql>>,
  session: { userId: string; email: string; role: string; orgId?: string | null },
  orgId: string | null | undefined,
  requiredFeature: "VOICE_INTERVIEWS" | "LIVE_CODING" | "SYSTEM_DESIGN" | "SCORE_REPORTS",
  consumeInterviewSlot = false
): Promise<{ ok: true; mode: "INDIVIDUAL" | "ORGANISATION" } | { ok: false; response: Response }> {
  if (!orgId || isFounderActor(session)) {
    return { ok: true, mode: orgId ? "ORGANISATION" : "INDIVIDUAL" };
  }

  const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
  if (resolved.errorResponse) return { ok: false, response: resolved.errorResponse };
  if (!resolved.org || !resolved.membership) {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Forbidden: Active organisation membership required." },
        403,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }
  if (resolved.org.orgStatus && resolved.org.orgStatus !== "ACTIVE") {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Forbidden: Organisation account is suspended or inactive." },
        403,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }
  if (!hasOrgFeature(resolved.org.enabledFeaturesJson, requiredFeature)) {
    return {
      ok: false,
      response: jsonResponse(
        { error: `Forbidden: ${requiredFeature} is disabled for this organisation.` },
        403,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }

  if (consumeInterviewSlot) {
    try {
      const monthKey = getCurrentMonthKey();
      const limit = Number(resolved.org.monthlyInterviewLimit ?? 50);
      await sql(
        `INSERT INTO "OrganizationUsageMonthly" ("id", "orgId", "monthKey", "interviewsCreated", "interviewsCompleted", "voiceSeconds")
         VALUES ($1, $2, $3, 0, 0, 0)
         ON CONFLICT ("orgId", "monthKey") DO NOTHING`,
        [generateId("usg"), orgId, monthKey]
      );
      const bumped = (await sql(
        `UPDATE "OrganizationUsageMonthly"
         SET "interviewsCreated" = "interviewsCreated" + 1, "updatedAt" = NOW()
         WHERE "orgId" = $1 AND "monthKey" = $2 AND "interviewsCreated" < $3
         RETURNING "interviewsCreated"`,
        [orgId, monthKey, limit]
      )) as Array<{ interviewsCreated: number }>;

      if (bumped.length === 0) {
        return {
          ok: false,
          response: jsonResponse(
            { error: `Monthly organisation interview quota (${limit}) has been reached.` },
            403,
            PRIVATE_NO_STORE_HEADERS
          ),
        };
      }
    } catch (err) {
      if (!isRelationMissing(err)) throw err;
    }
  }

  return { ok: true, mode: "ORGANISATION" };
}

export async function canAccessEdgeInterviewStrict(
  sql: NonNullable<ReturnType<typeof getSql>>,
  session: { userId: string; email: string; role: string; orgId?: string | null },
  interview: { userId: string; orgId?: string | null; blueprint?: string | null }
): Promise<boolean> {
  if (session.role === "ADMIN" || session.role === "COFOUNDER") return true;
  if (interview.userId === session.userId) return true;
  if (session.role !== "EMPLOYER" || !session.orgId || !interview.orgId) {
    return false;
  }
  if (session.orgId !== interview.orgId) return false;

  try {
    const resolved = await resolveEdgeTenant(
      sql,
      session.userId,
      session.email,
      session.role,
      interview.orgId
    );
    if (resolved.errorResponse || !resolved.org || !resolved.membership) return false;
    if (resolved.org.orgStatus && resolved.org.orgStatus !== "ACTIVE") return false;
    if (resolved.membership.status && resolved.membership.status !== "ACTIVE") return false;
    const orgRole = normalizeOrgRole(resolved.membership.orgRole);
    return canAccessOrgScopedInterview({
      actor: session,
      membershipRole: orgRole,
      interview,
    });
  } catch (err) {
    if (isRelationMissing(err)) {
      return session.orgId === interview.orgId;
    }
    return false;
  }
}

function mapPublicPortalPayload(org: Record<string, any>) {
  let wl: Record<string, any> = {};
  try {
    if (org.whiteLabelConfigJson) wl = JSON.parse(org.whiteLabelConfigJson);
  } catch {
    wl = {};
  }
  const pub = wl?.publishedSnapshot && typeof wl.publishedSnapshot === "object" ? wl.publishedSnapshot : {};
  const contractEnabled =
    Boolean(wl?.whiteLabelContractEnabled) ||
    org.commercialModel === "MODEL_E_DEDICATED_WHITE_LABEL" ||
    org.partnerTier === "RESELLER_OEM";

  return {
    id: org.id,
    slug: org.slug,
    displayName: pub.displayName || org.displayName || org.name,
    logoUrl: pub.logoDarkUrl || pub.logoLightUrl || org.logoUrl || null,
    logoLightUrl: pub.logoLightUrl ?? null,
    logoDarkUrl: pub.logoDarkUrl ?? null,
    faviconUrl: pub.faviconUrl ?? null,
    primaryColor: pub.primaryColor || org.primaryColor || "#D4AF37",
    secondaryColor: pub.secondaryColor || org.secondaryColor || "#4F46E5",
    accentColor: pub.accentColor || "#FFE57F",
    fontPreset: pub.fontPreset || "INTER",
    aiInterviewerName: pub.aiInterviewerName || org.aiInterviewerName || "Elena Rostova",
    welcomeMessage: pub.welcomeMessage ?? org.welcomeMessage ?? null,
    heroHeadline: pub.heroHeadline ?? null,
    heroSubheadline: pub.heroSubheadline ?? null,
    loginTitle: pub.loginTitle ?? null,
    loginSubtitle: pub.loginSubtitle ?? null,
    footerText: pub.footerText ?? null,
    supportEmail: pub.supportEmail ?? null,
    privacyUrl: pub.privacyUrl ?? null,
    termsUrl: pub.termsUrl ?? null,
    removePoweredBy: contractEnabled && Boolean(pub.removePoweredBy),
    whiteLabelContractEnabled: contractEnabled,
    hostingMode: org.hostingMode || "SUBPATH",
    customDomain: org.customDomain ?? null,
    organizationType: normalizeOrganizationType(org.organizationType),
    status: org.status || "ACTIVE",
    enabledFeatures: parseEnabledFeatures(org.enabledFeaturesJson),
  };
}

export async function handlePublicOrgPortalGet(
  rawSlug: string,
  env: EdgeEnv
): Promise<Response> {
  const cleanSlug = String(rawSlug || "")
    .trim()
    .toLowerCase();
  if (!cleanSlug || !/^[a-z0-9-]{2,64}$/.test(cleanSlug)) {
    return jsonResponse({ error: "Platform not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const rows = (await sql(
      `SELECT "id", "name", "slug", "organizationType", "status", "displayName",
              "logoUrl", "primaryColor", "secondaryColor", "aiInterviewerName",
              "welcomeMessage", "customDomain", "enabledFeaturesJson",
              "whiteLabelConfigJson", "hostingMode", "commercialModel", "partnerTier"
       FROM "Organization"
       WHERE "slug" = $1
       LIMIT 1`,
      [cleanSlug]
    )) as Array<Record<string, any>>;

    const org = rows[0];
    if (!org || org.status === "SUSPENDED" || org.status === "REJECTED") {
      return jsonResponse({ error: "Platform not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    }

    return jsonResponse(
      { organization: mapPublicPortalPayload(org) },
      200,
      {
        ...PRIVATE_NO_STORE_HEADERS,
        "X-Veyra-Edge": "1",
      }
    );
  } catch (err) {
    return handleSqlError(err, "public-org-portal-get");
  }
}

export async function handleOrgRequestsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as Record<string, any>;
    const orgName = String(body.organizationName || "").trim();
    if (orgName.length < 2 || orgName.length > 120) {
      return jsonResponse(
        { error: "Organisation name must be between 2 and 120 characters." },
        400,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    const normalizedType = normalizeOrganizationType(body.organizationType);
    const slugCandidate = body.requestedSlug
      ? getTenantSlug(String(body.requestedSlug))
      : getTenantSlug(orgName);
    const email = session.email.toLowerCase().trim();
    const idempotencyKey = await sha256HexEdge(
      `${email}:${slugCandidate || orgName.toLowerCase()}:${normalizedType}`
    );

    const existingRows = (await sql(
      `SELECT * FROM "OrganizationRequest" WHERE "idempotencyKey" = $1 LIMIT 1`,
      [idempotencyKey]
    )) as Array<Record<string, any>>;

    if (existingRows[0] && existingRows[0].status !== "REJECTED") {
      return jsonResponse(
        { success: true, deduplicated: true, request: existingRows[0] },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const brandCheck =
      body.requestedBrand && typeof body.requestedBrand === "object"
        ? sanitizeOrganizationBrandInput(body.requestedBrand)
        : ({ ok: true, brand: {} } as const);
    if (!brandCheck.ok) {
      return jsonResponse({ error: brandCheck.error }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const features = Array.isArray(body.requestedFeatures) && body.requestedFeatures.length > 0
      ? parseEnabledFeatures(body.requestedFeatures)
      : DEFAULT_ORG_FEATURES;

    const inserted = (await sql(
      `INSERT INTO "OrganizationRequest"
       ("id", "idempotencyKey", "applicantUserId", "requesterName", "requesterEmail", "organizationName",
        "organizationType", "teamSize", "message", "requestedSlug", "requestedBrandJson", "requestedFeaturesJson", "status")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'PENDING')
       RETURNING *`,
      [
        generateId("oreq"),
        idempotencyKey,
        session.userId,
        session.name,
        email,
        orgName,
        normalizedType,
        typeof body.teamSize === "string" ? body.teamSize.trim().slice(0, 60) || null : null,
        typeof body.message === "string" ? body.message.trim().slice(0, 2000) || null : null,
        slugCandidate || null,
        JSON.stringify(brandCheck.brand),
        JSON.stringify(features),
      ]
    )) as Array<Record<string, any>>;

    await recordEdgeServerMilestone(sql, "platform_request_submitted", ctx);
    return jsonResponse(
      { success: true, deduplicated: false, request: inserted[0] },
      201,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "org-requests-post");
  }
}

export async function handleAdminOrganisationsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const monthKey = getCurrentMonthKey();
    const orgs = (await sql(
      `SELECT o.*,
              COALESCE(u."interviewsCreated", 0) AS "monthInterviewsCreated",
              COALESCE(u."interviewsCompleted", 0) AS "monthInterviewsCompleted",
              COALESCE(u."voiceSeconds", 0) AS "monthVoiceSeconds",
              (SELECT COUNT(*) FROM "OrganizationMember" m WHERE m."orgId" = o."id") AS "totalMembers",
              (SELECT COUNT(*) FROM "Interview" i WHERE i."orgId" = o."id") AS "totalInterviews"
       FROM "Organization" o
       LEFT JOIN "OrganizationUsageMonthly" u ON u."orgId" = o."id" AND u."monthKey" = $1
       ORDER BY o."createdAt" DESC
       LIMIT 100`,
      [monthKey]
    )) as Array<Record<string, any>>;

    const ownersRows = (await sql(
      `SELECT m."orgId", usr."name", usr."email"
       FROM "OrganizationMember" m
       JOIN "User" usr ON usr."id" = m."userId"
       WHERE m."status" = 'ACTIVE' AND m."orgRole" = 'ORG_OWNER'`
    )) as Array<Record<string, any>>;

    const agreements = (await sql(
      `SELECT DISTINCT ON ("orgId") "orgId", "provider", "billingMode", "currency", "status", "notes"
       FROM "BillingAgreement"
       ORDER BY "orgId", "createdAt" DESC`
    )) as Array<Record<string, any>>;

    const recentAudit = (await sql(
      `SELECT "id", "orgId", "action", "details", "timestamp"
       FROM "AuditEvent"
       WHERE "orgId" IS NOT NULL
       ORDER BY "timestamp" DESC
       LIMIT 40`
    )) as Array<Record<string, any>>;

    const ownersByOrg = new Map<string, Array<{ name: string; email: string }>>();
    for (const r of ownersRows) {
      const list = ownersByOrg.get(String(r.orgId)) || [];
      list.push({ name: String(r.name || ""), email: String(r.email || "") });
      ownersByOrg.set(String(r.orgId), list);
    }

    const agreementByOrg = new Map<string, Record<string, any>>();
    for (const a of agreements) {
      agreementByOrg.set(String(a.orgId), a);
    }

    return jsonResponse(
      {
        monthKey,
        organizations: orgs.map((o) => {
          const ag = agreementByOrg.get(String(o.id));
          return {
            id: o.id,
            name: o.name,
            slug: o.slug,
            plan: o.plan,
            organizationType: normalizeOrganizationType(o.organizationType),
            status: o.status || "ACTIVE",
            displayName: o.displayName || o.name,
            logoUrl: o.logoUrl ?? null,
            primaryColor: o.primaryColor || "#D4AF37",
            secondaryColor: o.secondaryColor || "#4F46E5",
            aiInterviewerName: o.aiInterviewerName || "Elena Rostova",
            welcomeMessage: o.welcomeMessage ?? null,
            customDomain: o.customDomain ?? null,
            enabledFeatures: parseEnabledFeatures(o.enabledFeaturesJson),
            monthlyInterviewLimit: Number(o.monthlyInterviewLimit ?? 50),
            totalMembers: Number(o.totalMembers ?? 0),
            totalInterviews: Number(o.totalInterviews ?? 0),
            monthUsage: {
              interviewsCreated: Number(o.monthInterviewsCreated ?? 0),
              interviewsCompleted: Number(o.monthInterviewsCompleted ?? 0),
              voiceSeconds: Number(o.monthVoiceSeconds ?? 0),
            },
            owners: ownersByOrg.get(String(o.id)) || [],
            agreement: ag
              ? {
                  provider: ag.provider,
                  billingMode: ag.billingMode,
                  currency: ag.currency,
                  status: ag.status,
                  notes: ag.notes,
                }
              : null,
            createdAt: o.createdAt,
            updatedAt: o.updatedAt,
          };
        }),
        recentAudit,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "admin-organisations-get");
  }
}

export async function handleAdminOrganisationPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as {
      orgId?: string;
      status?: "ACTIVE" | "SUSPENDED";
      plan?: string;
      monthlyInterviewLimit?: number;
      enabledFeatures?: string[];
    };
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return jsonResponse({ error: "orgId required" }, 400, PRIVATE_NO_STORE_HEADERS);

    const existingRows = (await sql(
      `SELECT * FROM "Organization" WHERE "id" = $1 LIMIT 1`,
      [orgId]
    )) as Array<Record<string, any>>;
    const existing = existingRows[0];
    if (!existing) {
      return jsonResponse({ error: "Organisation not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    }

    const nextStatus =
      body.status === "ACTIVE" || body.status === "SUSPENDED" ? body.status : existing.status;
    const nextPlan =
      body.plan && ["FREE", "PRO", "ENTERPRISE"].includes(body.plan) ? body.plan : existing.plan;
    const nextLimit =
      typeof body.monthlyInterviewLimit === "number" && body.monthlyInterviewLimit >= 0
        ? Math.min(100_000, Math.floor(body.monthlyInterviewLimit))
        : Number(existing.monthlyInterviewLimit ?? 50);
    const nextFeatures =
      Array.isArray(body.enabledFeatures) && body.enabledFeatures.length > 0
        ? JSON.stringify(parseEnabledFeatures(body.enabledFeatures))
        : existing.enabledFeaturesJson;

    const updated = (await sql(
      `UPDATE "Organization"
       SET "status" = $2,
           "plan" = $3,
           "monthlyInterviewLimit" = $4,
           "enabledFeaturesJson" = $5,
           "updatedAt" = NOW()
       WHERE "id" = $1
       RETURNING *`,
      [orgId, nextStatus, nextPlan, nextLimit, nextFeatures]
    )) as Array<Record<string, any>>;

    if (nextStatus === "SUSPENDED") {
      clearDemoEdgeCaches();
      const orgMemberUsers = (await sql(
        `SELECT "userId" FROM "OrganizationMember" WHERE "orgId" = $1`,
        [orgId]
      ).catch(() => [])) as Array<{ userId: string }>;
      for (const m of orgMemberUsers) {
        if (m.userId) invalidateEdgeSessionCache(undefined, m.userId);
      }
    }

    await sql(
      `INSERT INTO "AuditEvent" ("id", "userId", "orgId", "action", "details", "timestamp")
       VALUES ($1, $2, $3, 'FOUNDER_ORG_CONTROL_UPDATED', $4, NOW())`,
      [
        generateId("aud"),
        session.userId,
        orgId,
        JSON.stringify({ status: nextStatus, plan: nextPlan, monthlyInterviewLimit: nextLimit }),
      ]
    ).catch(() => null);

    return jsonResponse({ success: true, organization: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "admin-organisations-patch");
  }
}

export async function handleOrgOnboardingPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as {
      orgId?: string;
      skipStep?: string;
      unskipStep?: string;
      markSetupCompleted?: boolean;
    };
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return jsonResponse({ error: "orgId required" }, 400, PRIVATE_NO_STORE_HEADERS);

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    if (!resolved.org || !resolved.membership || !hasOrgPermission(normalizeOrgRole(resolved.membership.orgRole), "org:manage_branding")) {
      return jsonResponse({ error: "Forbidden: Onboarding updates require Admin or Owner role." }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const allowedSteps = new Set(["upload_logo", "select_colors", "preview_portal", "invite_team", "complete_first_assessment"]);
    let skipped: string[] = [];
    try {
      const arr = JSON.parse(String(resolved.org.setupSkippedStepsJson || "[]"));
      if (Array.isArray(arr)) skipped = arr.map(String);
    } catch {}
    const set = new Set(skipped);
    if (body.skipStep && allowedSteps.has(body.skipStep)) set.add(body.skipStep);
    if (body.unskipStep) set.delete(body.unskipStep);
    const nextSkipped = Array.from(set);

    await sql(
      `UPDATE "Organization" SET "setupSkippedStepsJson" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
      [orgId, JSON.stringify(nextSkipped)]
    );

    if (body.markSetupCompleted) {
      await sql(
        `INSERT INTO "SiteAnalyticsDaily" ("id", "dateKey", "metricType", "dimensionKey", "count", "updatedAt")
         VALUES ($1, $2, 'EVENT', 'organisation_setup_completed', 1, NOW())
         ON CONFLICT ("dateKey", "metricType", "dimensionKey")
         DO UPDATE SET "count" = "SiteAnalyticsDaily"."count" + 1, "updatedAt" = NOW()`,
        [generateId("ana"), getUtcDateKey()]
      ).catch(() => null);
    }

    return jsonResponse({ success: true, skippedSteps: nextSkipped }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "org-onboarding-patch");
  }
}

export async function handleOrgInvitationsPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as { orgId?: string; invitationId?: string };
    const orgId = String(body.orgId || "").trim();
    const invitationId = String(body.invitationId || "").trim();
    if (!orgId || !invitationId) return jsonResponse({ error: "orgId and invitationId required" }, 400, PRIVATE_NO_STORE_HEADERS);

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    const role = resolved.membership ? normalizeOrgRole(resolved.membership.orgRole) : "STUDENT_CANDIDATE";
    if (!resolved.org || !resolved.membership || (!hasOrgPermission(role, "org:manage_invitations") && !hasOrgPermission(role, "org:invite_candidates"))) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const existingRows = (await sql(
      `SELECT * FROM "OrganizationInvitation" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
      [invitationId, orgId]
    )) as Array<Record<string, any>>;
    const inv = existingRows[0];
    if (!inv) return jsonResponse({ error: "Invitation not found" }, 404, PRIVATE_NO_STORE_HEADERS);
    if (inv.acceptedAt || inv.revokedAt) {
      return jsonResponse({ error: "Cannot resend accepted or revoked invitation." }, 409, PRIVATE_NO_STORE_HEADERS);
    }

    const updated = (await sql(
      `UPDATE "OrganizationInvitation"
       SET "expiresAt" = NOW() + INTERVAL '72 hours',
           "resentCount" = COALESCE("resentCount", 0) + 1,
           "lastSentAt" = NOW()
       WHERE "id" = $1
       RETURNING "id", "email", "expiresAt", "resentCount"`,
      [inv.id]
    )) as Array<Record<string, any>>;

    return jsonResponse({ success: true, invitation: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "org-invitations-patch");
  }
}

export async function handleOrgInvitationsBulkPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await req.json()) as {
      orgId?: string;
      expiresInHours?: number;
      cohortGroup?: string;
      items?: Array<{ email?: string; orgRole?: string; cohortGroup?: string }>;
    };
    const orgId = String(body.orgId || "").trim();
    const items = Array.isArray(body.items) ? body.items : [];
    if (!orgId || items.length === 0 || items.length > MAX_BULK_INVITE_BATCH) {
      return jsonResponse({ error: `1 to ${MAX_BULK_INVITE_BATCH} invitations permitted per batch.` }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
    if (resolved.errorResponse) return resolved.errorResponse;
    const role = resolved.membership ? normalizeOrgRole(resolved.membership.orgRole) : "STUDENT_CANDIDATE";
    const canManageAll = hasOrgPermission(role, "org:manage_invitations");
    const canInviteCandidates = hasOrgPermission(role, "org:invite_candidates");
    if (!resolved.org || !resolved.membership || (!canManageAll && !canInviteCandidates)) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }

    const recentRows = (await sql(
      `SELECT COUNT(*) AS "cnt" FROM "OrganizationInvitation" WHERE "orgId" = $1 AND "createdAt" >= NOW() - INTERVAL '1 hour'`,
      [orgId]
    )) as Array<{ cnt: string | number }>;
    const recentCount = Number(recentRows[0]?.cnt ?? 0);
    if (!isFounderActor(session) && recentCount + items.length > 60) {
      return jsonResponse({ error: `Hourly invitation quota limit reached (${recentCount}/60).` }, 429, PRIVATE_NO_STORE_HEADERS);
    }

    const memberRows = (await sql(
      `SELECT LOWER(u."email") AS "email" FROM "OrganizationMember" m JOIN "User" u ON u."id" = m."userId" WHERE m."orgId" = $1 AND m."status" = 'ACTIVE'`,
      [orgId]
    )) as Array<{ email: string }>;
    const pendingRows = (await sql(
      `SELECT LOWER("email") AS "email" FROM "OrganizationInvitation" WHERE "orgId" = $1 AND "acceptedAt" IS NULL AND "revokedAt" IS NULL AND "expiresAt" > NOW()`,
      [orgId]
    )) as Array<{ email: string }>;

    const existingMemberEmails = new Set(memberRows.map((r) => r.email));
    const pendingEmails = new Set(pendingRows.map((r) => r.email));
    const seenInPayload = new Set<string>();
    const origin = new URL(req.url).origin;
    const hours = Math.max(1, Math.min(336, Number(body.expiresInHours ?? 72)));
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

    const created: Array<Record<string, any>> = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    for (const row of items) {
      const email = String(row.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        skipped.push({ email: email || "invalid", reason: "Invalid email address" });
        continue;
      }
      const targetRole = normalizeOrgRole(row.orgRole || "STUDENT_CANDIDATE");
      const cohortGroup = String(row.cohortGroup || body.cohortGroup || "").trim().slice(0, 64) || null;
      if (!canManageAll && targetRole !== "STUDENT_CANDIDATE") {
        skipped.push({ email, reason: "Your role can only invite candidates" });
        continue;
      }
      if (targetRole === "ORG_OWNER" && role !== "ORG_OWNER" && !isFounderActor(session)) {
        skipped.push({ email, reason: "Only Organisation Owners can invite Owners" });
        continue;
      }
      if (seenInPayload.has(email)) {
        skipped.push({ email, reason: "Duplicate in batch" });
        continue;
      }
      seenInPayload.add(email);
      if (existingMemberEmails.has(email)) {
        skipped.push({ email, reason: "Already an active member" });
        continue;
      }
      if (pendingEmails.has(email)) {
        skipped.push({ email, reason: "Pending invitation already exists" });
        continue;
      }

      const rawToken = randomHexEdge(24);
      const tokenHash = await sha256HexEdge(rawToken);
      const invId = generateId("inv");
      await sql(
        `INSERT INTO "OrganizationInvitation" ("id", "orgId", "email", "orgRole", "tokenHash", "invitedByUserId", "expiresAt", "cohortGroup", "lastSentAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
        [invId, orgId, email, targetRole, tokenHash, session.userId, expiresAt, cohortGroup]
      );
      created.push({
        id: invId,
        email,
        orgRole: targetRole,
        cohortGroup,
        inviteUrl: `${origin}/p/${resolved.org.slug}?inviteToken=${encodeURIComponent(rawToken)}`,
      });
    }

    return jsonResponse(
      { success: true, createdCount: created.length, skippedCount: skipped.length, created, skipped },
      created.length > 0 ? 201 : 200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "org-invitations-bulk-post");
  }
}

export async function handleAdminDemosGet(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const rows = (await sql(
      `SELECT "id", "organizationName", "organizationType", "primaryColor", "secondaryColor", "aiInterviewerName",
              "welcomeMessage", "enabledFeaturesJson", "status", "expiresAt", "viewCount", "lastViewedAt", "createdAt"
       FROM "CustomerDemoPreview" ORDER BY "createdAt" DESC LIMIT 100`,
      []
    )) as Array<Record<string, any>>;
    const now = Date.now();
    return jsonResponse(
      {
        demos: rows.map((d) => ({
          ...d,
          enabledFeatures: parseEnabledFeatures(d.enabledFeaturesJson),
          isExpired: new Date(d.expiresAt).getTime() <= now,
        })),
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "admin-demos-get");
  }
}

export async function handleAdminDemosPost(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const body = (await req.json()) as Record<string, any>;
    const orgName = String(body.organizationName || "").trim();
    if (orgName.length < 2) return jsonResponse({ error: "Organisation name required" }, 400, PRIVATE_NO_STORE_HEADERS);

    const sanitized = sanitizeOrganizationBrandInput({
      displayName: orgName,
      logoUrl: body.logoUrl ?? null,
      primaryColor: body.primaryColor || "#4F46E5",
      secondaryColor: body.secondaryColor || "#FFE57F",
      aiInterviewerName: body.aiInterviewerName || "Elena Rostova",
      welcomeMessage: body.welcomeMessage ?? null,
    });
    if (!sanitized.ok) return jsonResponse({ error: sanitized.error }, 400, PRIVATE_NO_STORE_HEADERS);

    const rawToken = randomHexEdge(24);
    const tokenHash = await sha256HexEdge(rawToken);
    const days = Math.max(1, Math.min(60, Number(body.expiresInDays ?? 14)));
    const expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
    const features = Array.isArray(body.enabledFeatures) && body.enabledFeatures.length > 0
      ? parseEnabledFeatures(body.enabledFeatures)
      : ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS"];
    const demoId = generateId("demo");

    const rows = (await sql(
      `INSERT INTO "CustomerDemoPreview"
       ("id", "tokenHash", "organizationName", "organizationType", "logoUrl", "primaryColor", "secondaryColor",
        "aiInterviewerName", "welcomeMessage", "enabledFeaturesJson", "status", "expiresAt", "createdByUserId", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ACTIVE', $11, $12, NOW())
       RETURNING "id", "organizationName", "organizationType", "status", "expiresAt"`,
      [
        demoId,
        tokenHash,
        sanitized.brand.displayName || orgName,
        normalizeOrganizationType(body.organizationType),
        sanitized.brand.logoUrl,
        sanitized.brand.primaryColor || "#4F46E5",
        sanitized.brand.secondaryColor || "#FFE57F",
        sanitized.brand.aiInterviewerName || "Elena Rostova",
        sanitized.brand.welcomeMessage,
        JSON.stringify(features),
        expiresAt,
        session.userId,
      ]
    )) as Array<Record<string, any>>;

    await recordEdgeServerMilestone(sql, "demo_created", ctx);
    const origin = new URL(req.url).origin;
    return jsonResponse(
      { success: true, demo: rows[0], shareUrl: `${origin}/demo/${rawToken}`, demoPath: `/demo/${rawToken}` },
      201,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "admin-demos-post");
  }
}

export async function handleAdminDemosPatch(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const body = (await req.json()) as { id?: string; status?: "ACTIVE" | "REVOKED"; extendDays?: number };
    const id = String(body.id || "").trim();
    if (!id) return jsonResponse({ error: "id required" }, 400, PRIVATE_NO_STORE_HEADERS);
    const updated = (await sql(
      `UPDATE "CustomerDemoPreview"
       SET "status" = COALESCE($2, "status"),
           "expiresAt" = CASE WHEN $3::int IS NOT NULL THEN NOW() + ($3::int * INTERVAL '1 day') ELSE "expiresAt" END,
           "updatedAt" = NOW()
       WHERE "id" = $1 RETURNING *`,
      [id, body.status === "ACTIVE" || body.status === "REVOKED" ? body.status : null, body.extendDays ?? null]
    )) as Array<Record<string, any>>;
    if (!updated[0]) return jsonResponse({ error: "Demo not found" }, 404, PRIVATE_NO_STORE_HEADERS);
    clearDemoEdgeCaches();
    return jsonResponse({ success: true, demo: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "admin-demos-patch");
  }
}

export async function handlePublicDemoTokenGet(rawToken: string, env: EdgeEnv): Promise<Response> {
  const clean = String(rawToken || "").trim();
  if (!clean || !/^[a-f0-9]{16,128}$/i.test(clean)) {
    return jsonResponse({ error: "Demonstration not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const tokenHash = await sha256HexEdge(clean);
    const rows = (await sql(`SELECT * FROM "CustomerDemoPreview" WHERE "tokenHash" = $1 LIMIT 1`, [tokenHash])) as Array<Record<string, any>>;
    const demo = rows[0];
    if (!demo) return jsonResponse({ error: "Demonstration not found" }, 404, PRIVATE_NO_STORE_HEADERS);
    if (demo.status === "REVOKED") return jsonResponse({ error: "Demonstration revoked", status: "REVOKED" }, 410, PRIVATE_NO_STORE_HEADERS);
    if (new Date(demo.expiresAt).getTime() <= Date.now()) return jsonResponse({ error: "Demonstration expired", status: "EXPIRED" }, 410, PRIVATE_NO_STORE_HEADERS);

    await sql(`UPDATE "CustomerDemoPreview" SET "viewCount" = COALESCE("viewCount",0)+1, "lastViewedAt" = NOW() WHERE "id" = $1`, [demo.id]).catch(() => null);
    return jsonResponse(
      {
        demo: {
          organizationName: demo.organizationName,
          organizationType: normalizeOrganizationType(demo.organizationType),
          logoUrl: demo.logoUrl,
          primaryColor: demo.primaryColor,
          secondaryColor: demo.secondaryColor,
          aiInterviewerName: demo.aiInterviewerName,
          welcomeMessage: demo.welcomeMessage,
          enabledFeatures: parseEnabledFeatures(demo.enabledFeaturesJson),
          expiresAt: demo.expiresAt,
          isSampleDemo: true,
        },
      },
      200,
      { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" }
    );
  } catch (err) {
    return handleSqlError(err, "public-demo-get");
  }
}

const EDGE_PIPELINE_STAGES: readonly string[] = ALL_COMMERCIAL_PIPELINE_STAGES;

export async function handleAdminPipelineGet(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const rawLeads = (await sql(
      `SELECT * FROM "CommercialLead" ORDER BY "followUpDate" ASC NULLS LAST, "createdAt" DESC LIMIT 200`,
      []
    )) as Array<Record<string, any>>;
    const summary = computePipelineSummary(rawLeads);
    const url = new URL(req.url);
    const stageFilter = (url.searchParams.get("stage") || "").trim();
    const industryFilter = (url.searchParams.get("industry") || "").trim().toLowerCase();
    const ownerFilter = (url.searchParams.get("owner") || "").trim().toLowerCase();
    const viewFilter = (url.searchParams.get("view") || "").trim().toLowerCase();

    const filteredLeads = summary.leads.filter((l: any) => {
      if (stageFilter && l.stage !== stageFilter) return false;
      if (industryFilter && !String(l.industry || l.organizationType || "").toLowerCase().includes(industryFilter)) return false;
      if (ownerFilter && !String(l.assignedOwner || "").toLowerCase().includes(ownerFilter)) return false;
      if (viewFilter === "overdue" && !l.isOverdue) return false;
      if (viewFilter === "active_pilots" && l.stage !== "PILOT_APPROVED" && l.stage !== "PILOT_ACTIVE") return false;
      if (viewFilter === "scheduled_demos" && l.stage !== "DEMO_SCHEDULED" && l.stage !== "DEMO_PREPARED") return false;
      if (viewFilter === "attention" && !l.needsAttention) return false;
      return true;
    });

    return jsonResponse(
      {
        leads: filteredLeads,
        stageCounts: summary.stageCounts,
        stages: summary.stages,
        summaryViews: summary.summaryViews,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    return handleSqlError(err, "admin-pipeline-get");
  }
}

export async function handleAdminPipelinePost(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const body = (await req.json()) as Record<string, any>;
    const orgName = String(body.organizationName || "").trim();
    if (orgName.length < 2) return jsonResponse({ error: "organizationName required" }, 400, PRIVATE_NO_STORE_HEADERS);
    const stage = EDGE_PIPELINE_STAGES.includes(String(body.stage)) ? String(body.stage) : "NEW_ENQUIRY";
    const serializedNotes = serializeLeadPrivateMetadata({
      notes: body.privateNotes ? String(body.privateNotes) : null,
      industry: body.industry ? String(body.industry) : null,
      businessRequirements: body.businessRequirements ? String(body.businessRequirements) : null,
      assignedOwner: body.assignedOwner ? String(body.assignedOwner) : null,
      pilotStatus: body.pilotStatus ? String(body.pilotStatus) : null,
      lastInteractionAt: body.lastInteractionAt ? String(body.lastInteractionAt) : new Date().toISOString(),
      outcomeReason: body.outcomeReason ? String(body.outcomeReason) : null,
    });
    const rows = (await sql(
      `INSERT INTO "CommercialLead"
       ("id", "organizationName", "organizationType", "contactName", "contactEmail", "stage", "privateNotes", "followUpDate", "demoPreviewId", "linkedOrgId", "createdByUserId", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
       RETURNING *`,
      [
        generateId("lead"),
        orgName.slice(0, 120),
        normalizeOrganizationType(body.organizationType),
        body.contactName ? String(body.contactName).trim().slice(0, 100) : null,
        body.contactEmail ? String(body.contactEmail).trim().toLowerCase().slice(0, 160) : null,
        stage,
        serializedNotes,
        body.followUpDate ? new Date(String(body.followUpDate)).toISOString() : null,
        body.demoPreviewId || null,
        body.linkedOrgId || null,
        session.userId,
      ]
    )) as Array<Record<string, any>>;
    const enriched = computePipelineSummary(rows).leads[0];
    return jsonResponse({ success: true, lead: enriched }, 201, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "admin-pipeline-post");
  }
}

export async function handleAdminPipelinePatch(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  try {
    const body = (await req.json()) as Record<string, any>;
    const id = String(body.id || "").trim();
    if (!id) return jsonResponse({ error: "id required" }, 400, PRIVATE_NO_STORE_HEADERS);
    const nextStage = body.stage && EDGE_PIPELINE_STAGES.includes(String(body.stage)) ? String(body.stage) : null;

    let mergedNotesParam: string | null = null;
    const hasMetaChange =
      body.privateNotes !== undefined ||
      body.industry !== undefined ||
      body.businessRequirements !== undefined ||
      body.assignedOwner !== undefined ||
      body.pilotStatus !== undefined ||
      body.lastInteractionAt !== undefined ||
      body.outcomeReason !== undefined ||
      nextStage !== null;

    if (hasMetaChange) {
      const existingRows = (await sql(`SELECT "privateNotes" FROM "CommercialLead" WHERE "id" = $1 LIMIT 1`, [
        id,
      ])) as Array<Record<string, any>>;
      if (!existingRows[0]) return jsonResponse({ error: "Lead not found" }, 404, PRIVATE_NO_STORE_HEADERS);
      const currentMeta = parseLeadPrivateMetadata(existingRows[0].privateNotes);
      mergedNotesParam = serializeLeadPrivateMetadata({
        notes: body.privateNotes !== undefined ? String(body.privateNotes ?? "") : currentMeta.notes,
        industry: body.industry !== undefined ? (body.industry ? String(body.industry) : null) : currentMeta.industry,
        businessRequirements:
          body.businessRequirements !== undefined
            ? body.businessRequirements
              ? String(body.businessRequirements)
              : null
            : currentMeta.businessRequirements,
        assignedOwner:
          body.assignedOwner !== undefined
            ? body.assignedOwner
              ? String(body.assignedOwner)
              : null
            : currentMeta.assignedOwner,
        pilotStatus:
          body.pilotStatus !== undefined ? (body.pilotStatus ? String(body.pilotStatus) : null) : currentMeta.pilotStatus,
        lastInteractionAt:
          body.lastInteractionAt !== undefined
            ? body.lastInteractionAt
              ? String(body.lastInteractionAt)
              : null
            : new Date().toISOString(),
        outcomeReason:
          body.outcomeReason !== undefined
            ? body.outcomeReason
              ? String(body.outcomeReason)
              : null
            : currentMeta.outcomeReason,
      }) ?? "";
    }

    const rows = (await sql(
      `UPDATE "CommercialLead"
       SET "stage" = COALESCE($2, "stage"),
           "privateNotes" = CASE WHEN $3::text IS NOT NULL THEN NULLIF($3::text,'') ELSE "privateNotes" END,
           "followUpDate" = CASE WHEN $4::text IS NOT NULL THEN NULLIF($4::text,'')::timestamptz ELSE "followUpDate" END,
           "updatedAt" = NOW()
       WHERE "id" = $1 RETURNING *`,
      [
        id,
        nextStage,
        mergedNotesParam,
        body.followUpDate !== undefined ? String(body.followUpDate ?? "") : null,
      ]
    )) as Array<Record<string, any>>;
    if (!rows[0]) return jsonResponse({ error: "Lead not found" }, 404, PRIVATE_NO_STORE_HEADERS);
    const enriched = computePipelineSummary(rows).leads[0];
    return jsonResponse({ success: true, lead: enriched }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    return handleSqlError(err, "admin-pipeline-patch");
  }
}

const splitShellByContent = new Map<string, { before: string; after: string }>();

function getPreSplitShell(shellHtml: string): { before: string; after: string } | null {
  const cached = splitShellByContent.get(shellHtml);
  if (cached) return cached;
  const headIdx = shellHtml.indexOf("</head>");
  if (headIdx < 0) return null;
  let headRaw = shellHtml.slice(0, headIdx);
  const tStart = headRaw.indexOf("<title>");
  const tEnd = tStart >= 0 ? headRaw.indexOf("</title>", tStart) : -1;
  if (tStart >= 0 && tEnd > tStart) {
    headRaw = headRaw.slice(0, tStart) + headRaw.slice(tEnd + 8);
  }
  const parts = { before: headRaw, after: shellHtml.slice(headIdx) };
  if (splitShellByContent.size < 16) {
    splitShellByContent.set(shellHtml, parts);
  }
  return parts;
}

function injectShellDocument(
  shellHtml: string,
  opts: {
    title: string;
    description: string;
    initVarName: string;
    initPayload: unknown;
    extraVarName?: string;
    extraPayload?: unknown;
  }
): string {
  const extraScript = opts.extraVarName
    ? `window.${opts.extraVarName}=${safeJsonForScriptTag(opts.extraPayload)};`
    : "";
  const headInjection = `<title>${escapeHtml(opts.title)}</title><meta name="description" content="${escapeHtml(opts.description)}" /><meta name="robots" content="noindex, nofollow" /><meta name="referrer" content="no-referrer" /><script>window.${opts.initVarName}=${safeJsonForScriptTag(opts.initPayload)};${extraScript}</script>`;
  const split = getPreSplitShell(shellHtml);
  if (split) {
    return `${split.before}${headInjection}${split.after}`;
  }
  return `${headInjection}${shellHtml}`;
}

export async function handlePublicOrgPortalHtmlGet(
  rawSlug: string,
  env: EdgeEnv
): Promise<Response | null> {
  const shellHtml = (globalThis as any).__VEYRAI_EDGE_SHELLS__?.["/_edge_shells/org-portal.html"];
  if (typeof shellHtml !== "string" || shellHtml.length === 0) return null;

  const cleanSlug = String(rawSlug || "").trim().toLowerCase();
  if (!cleanSlug || !/^[a-z0-9-]{2,64}$/.test(cleanSlug)) {
    return new Response("Not Found", {
      status: 404,
      headers: { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" },
    });
  }
  const sql = getSql(env);
  if (!sql) return null;

  try {
    const rows = (await sql(
      `SELECT "id", "name", "slug", "organizationType", "status", "displayName",
              "logoUrl", "primaryColor", "secondaryColor", "aiInterviewerName",
              "welcomeMessage", "customDomain", "enabledFeaturesJson",
              "whiteLabelConfigJson", "hostingMode", "commercialModel", "partnerTier"
       FROM "Organization" WHERE "slug" = $1 LIMIT 1`,
      [cleanSlug]
    )) as Array<Record<string, any>>;
    const org = rows[0];
    if (!org || org.status === "SUSPENDED" || org.status === "REJECTED") {
      return new Response("Platform Not Found", {
        status: 404,
        headers: { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "X-Veyra-Edge": "1" },
      });
    }

    const payload = mapPublicPortalPayload(org);
    const hidePoweredBy = Boolean(payload.removePoweredBy && payload.whiteLabelContractEnabled);
    const rendered = injectShellDocument(shellHtml, {
      title: hidePoweredBy
        ? `${payload.displayName} — AI Interview & Assessment Platform`
        : `${payload.displayName} — AI Interview & Assessment Platform | Powered by Veyrai`,
      description:
        payload.welcomeMessage ||
        (hidePoweredBy
          ? `${payload.displayName} interview, coding evaluation, and career development portal.`
          : `${payload.displayName} interview, coding evaluation, and career development portal powered by Veyrai.`),
      initVarName: "__VEYRAI_INITIAL_PORTAL__",
      initPayload: payload,
    });
    return new Response(rendered, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
        "X-Veyra-Edge": "1",
      },
    });
  } catch {
    return null;
  }
}

// Short 5s isolate burst cache; immediately cleared on /api/admin/demos PATCH and capped by demo.expiresAt.
const DEMO_HTML_CACHE_TTL_MS = 5_000;
const demoHtmlCache = new Map<string, { expiresAt: number; demoId: string; status: number; html: string }>();

export function clearDemoEdgeCaches(): void {
  demoHtmlCache.clear();
}

export async function handlePublicDemoHtmlGet(
  rawToken: string,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  const shellHtml = (globalThis as any).__VEYRAI_EDGE_SHELLS__?.["/_edge_shells/demo-preview.html"];
  if (typeof shellHtml !== "string" || shellHtml.length === 0) return null;

  const clean = String(rawToken || "").trim();
  if (!clean || !/^[a-f0-9]{16,128}$/i.test(clean)) {
    return new Response("Demonstration Not Found", {
      status: 404,
      headers: { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "X-Veyra-Edge": "1" },
    });
  }
  const sql = getSql(env);
  if (!sql) return null;

  try {
    const tokenHash = await sha256HexEdge(clean);
    const now = Date.now();

    // Always query authoritative DB state so REVOKED / EXPIRED updates propagate globally across all Edge isolates with 0ms stale window
    const rows = (await sql(
      `SELECT "id", "organizationName", "organizationType", "logoUrl", "primaryColor", "secondaryColor",
              "aiInterviewerName", "welcomeMessage", "enabledFeaturesJson", "expiresAt", "status", "updatedAt"
       FROM "CustomerDemoPreview" WHERE "tokenHash" = $1 LIMIT 1`,
      [tokenHash]
    )) as Array<Record<string, any>>;
    const demo = rows[0];
    if (!demo) {
      return new Response("Demonstration Not Found", {
        status: 404,
        headers: { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "X-Veyra-Edge": "1" },
      });
    }

    const isRevoked = demo.status === "REVOKED";
    const isExpired = new Date(demo.expiresAt).getTime() <= now;
    if (isRevoked || isExpired) {
      const renderedUnavailable = injectShellDocument(shellHtml, {
        title: "Personalised Platform Preview | Veyrai",
        description: "Personalised Veyrai Studio demonstration notice.",
        initVarName: "__VEYRAI_INITIAL_DEMO__",
        initPayload: null,
        extraVarName: "__VEYRAI_DEMO_UNAVAILABLE__",
        extraPayload: isRevoked ? "REVOKED" : "EXPIRED",
      });
      return new Response(renderedUnavailable, {
        status: 410,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "Referrer-Policy": "no-referrer",
          "X-Veyra-Edge": "1",
        },
      });
    }

    ctx.waitUntil(
      sql(
        `UPDATE "CustomerDemoPreview" SET "viewCount" = COALESCE("viewCount",0)+1, "lastViewedAt" = NOW() WHERE "id" = $1`,
        [demo.id]
      ).catch(() => null)
    );
    recordEdgeServerMilestone(sql, "demo_viewed", ctx);

    const cacheKey = `${tokenHash}:${demo.status}:${new Date(demo.updatedAt || demo.expiresAt).getTime()}`;
    const cached = demoHtmlCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return new Response(cached.html, {
        status: cached.status,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "Referrer-Policy": "no-referrer",
          "X-Veyra-Edge": "1",
          "X-Veyra-Edge-Cache": "HIT",
        },
      });
    }

    const payload = {
      organizationName: demo.organizationName,
      organizationType: normalizeOrganizationType(demo.organizationType),
      logoUrl: demo.logoUrl,
      primaryColor: demo.primaryColor,
      secondaryColor: demo.secondaryColor,
      aiInterviewerName: demo.aiInterviewerName,
      welcomeMessage: demo.welcomeMessage,
      enabledFeatures: parseEnabledFeatures(demo.enabledFeaturesJson),
      expiresAt: demo.expiresAt,
      isSampleDemo: true,
    };
    const rendered = injectShellDocument(shellHtml, {
      title: `${demo.organizationName} · Personalised Platform Preview | Veyrai`,
      description: `Sample demonstration prepared for ${demo.organizationName}.`,
      initVarName: "__VEYRAI_INITIAL_DEMO__",
      initPayload: payload,
    });
    if (demoHtmlCache.size >= 100) {
      const firstKey = demoHtmlCache.keys().next().value;
      if (firstKey) demoHtmlCache.delete(firstKey);
    }
    demoHtmlCache.set(cacheKey, {
      expiresAt: Math.min(now + DEMO_HTML_CACHE_TTL_MS, new Date(demo.expiresAt).getTime()),
      demoId: demo.id,
      status: 200,
      html: rendered,
    });
    return new Response(rendered, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
        "X-Veyra-Edge": "1",
      },
    });
  } catch {
    return null;
  }
}

export async function handleOrgSwitchEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  const authSecret = getAuthSecret(env);
  if (!sql || !authSecret) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const targetOrgId = typeof body.orgId === "string" ? body.orgId.trim() : "";
  if (!targetOrgId) {
    return jsonResponse({ error: "orgId is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const orgRows = (await sql(
    `SELECT "id", "name", "slug", "status" FROM "Organization" WHERE "id" = $1 LIMIT 1`,
    [targetOrgId]
  )) as Array<Record<string, any>>;
  const org = orgRows[0];
  if (!org) {
    return jsonResponse({ error: "Organisation not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  let authorized = isFounderActor(session);
  if (!authorized) {
    const memberRows = (await sql(
      `SELECT "id", "status", "orgRole" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 LIMIT 1`,
      [targetOrgId, session.userId]
    )) as Array<Record<string, any>>;
    const member = memberRows[0];
    if (member && String(member.status || "").toUpperCase() === "ACTIVE") {
      authorized = true;
    } else if (!member) {
      const legacyUser = (await sql(
        `SELECT "orgId" FROM "User" WHERE "id" = $1 LIMIT 1`,
        [session.userId]
      )) as Array<Record<string, any>>;
      if (legacyUser[0]?.orgId === targetOrgId) authorized = true;
    }
  }

  if (!authorized) {
    return jsonResponse({ error: "Forbidden: Active membership required to switch into this organisation." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  invalidateEdgeSessionCache(undefined, session.userId);
  const issued = await issueEdgeSessionForUser({
    req,
    sql,
    authSecret,
    user: {
      id: session.userId,
      email: session.email,
      name: session.name,
      role: session.role,
      orgId: targetOrgId,
      emailVerified: session.emailVerified,
    },
    clientIp: getClientIp(req),
    userAgent: (req.headers.get("user-agent") || "").slice(0, 250),
    extraSql: [
      sql(`UPDATE "User" SET "orgId" = $2, "updatedAt" = NOW() WHERE "id" = $1`, [session.userId, targetOrgId]),
    ],
  });

  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    ...PRIVATE_NO_STORE_HEADERS,
    "X-Veyra-Edge": "1",
  });
  headers.append("Set-Cookie", issued.cookieHeader);

  return new Response(
    JSON.stringify({
      success: true,
      activeOrgId: targetOrgId,
      organization: { id: org.id, name: org.name, slug: org.slug, status: org.status },
    }),
    { status: 200, headers }
  );
}

export async function handleOrgMembersEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const reqOrgId = new URL(req.url).searchParams.get("orgId");
  const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, reqOrgId);
  if (resolved.errorResponse) return resolved.errorResponse;
  if (!resolved.org || !resolved.membership) {
    return jsonResponse({ error: "Organisation membership not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  if (!hasOrgPermission(normalizeOrgRole(resolved.membership.orgRole), "org:view_members")) {
    return jsonResponse({ error: "Forbidden: Insufficient organisation role" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const members = (await sql(
    `SELECT m."id", m."orgId", m."userId", m."orgRole", m."status", m."createdAt", m."updatedAt",
            u."email", u."name"
     FROM "OrganizationMember" m
     LEFT JOIN "User" u ON u."id" = m."userId"
     WHERE m."orgId" = $1
     ORDER BY m."createdAt" ASC`,
    [resolved.org.id]
  )) as Array<Record<string, any>>;

  return jsonResponse({ orgId: resolved.org.id, members }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgMembersEdgePatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const orgId = typeof body.orgId === "string" ? body.orgId.trim() : "";
  const targetUserId = typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  const orgRole = String(body.orgRole || "").trim();
  const status = body.status === "ACTIVE" || body.status === "SUSPENDED" ? body.status : undefined;
  const validRoles = ["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER", "STUDENT_CANDIDATE"];

  if (!orgId || !targetUserId || !validRoles.includes(orgRole)) {
    return jsonResponse({ error: "Invalid member update payload" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const resolved = await resolveEdgeTenant(sql, session.userId, session.email, session.role, orgId);
  if (resolved.errorResponse) return resolved.errorResponse;
  if (!resolved.org || !resolved.membership) {
    return jsonResponse({ error: "Organisation membership not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  const actorOrgRole = normalizeOrgRole(resolved.membership.orgRole);
  if (!hasOrgPermission(actorOrgRole, "org:manage_members")) {
    return jsonResponse({ error: "Forbidden: Member management permission required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const targetRows = (await sql(
    `SELECT "id", "userId", "orgRole", "status" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 LIMIT 1`,
    [orgId, targetUserId]
  )) as Array<Record<string, any>>;
  const targetExisting = targetRows[0];
  if (!targetExisting) {
    return jsonResponse({ error: "Target user is not a member of this organisation." }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const founder = isFounderActor(session);
  if (targetExisting.orgRole === "ORG_OWNER" && actorOrgRole !== "ORG_OWNER" && !founder) {
    return jsonResponse({ error: "Forbidden: Admins cannot modify an Organisation Owner." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  if (orgRole === "ORG_OWNER" && actorOrgRole !== "ORG_OWNER" && !founder) {
    return jsonResponse({ error: "Forbidden: Only an Organisation Owner can grant Owner role." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const nextStatus = status ?? String(targetExisting.status || "ACTIVE");
  if (targetExisting.orgRole === "ORG_OWNER" && (orgRole !== "ORG_OWNER" || nextStatus === "SUSPENDED")) {
    const otherOwners = (await sql(
      `SELECT COUNT(*)::int AS "cnt" FROM "OrganizationMember"
       WHERE "orgId" = $1 AND "orgRole" = 'ORG_OWNER' AND "status" = 'ACTIVE' AND "userId" <> $2`,
      [orgId, targetUserId]
    )) as Array<Record<string, any>>;
    if (Number(otherOwners[0]?.cnt || 0) === 0) {
      return jsonResponse({ error: "Organisation must keep at least one active Owner." }, 409, PRIVATE_NO_STORE_HEADERS);
    }
  }

  const tx: any[] = [
    sql(
      `UPDATE "OrganizationMember" SET "orgRole" = $3, "status" = $4, "updatedAt" = NOW()
       WHERE "orgId" = $1 AND "userId" = $2`,
      [orgId, targetUserId, orgRole, nextStatus]
    ),
    sql(
      `INSERT INTO "AuditEvent" ("id", "userId", "action", "details")
       VALUES ($1, $2, 'ORG_MEMBER_UPDATED', $3)`,
      [generateId("aud"), session.userId, JSON.stringify({ orgId, targetUserId, orgRole, status: nextStatus })]
    ),
  ];

  if (nextStatus === "SUSPENDED") {
    tx.push(
      sql(
        `UPDATE "User" SET "orgId" = NULL, "updatedAt" = NOW() WHERE "id" = $1 AND "orgId" = $2`,
        [targetUserId, orgId]
      )
    );
    invalidateEdgeSessionCache(undefined, targetUserId);
  }
  await sql.transaction(tx);

  return jsonResponse(
    {
      success: true,
      member: {
        id: targetExisting.id,
        orgId,
        userId: targetUserId,
        orgRole,
        status: nextStatus,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}
