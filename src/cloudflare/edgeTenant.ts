import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getSql,
  jsonResponse,
} from "./edgeShared.ts";
import {
  DEFAULT_ORG_FEATURES,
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
  let memberships: Array<Record<string, any>> = [];
  try {
    memberships = (await sql(
      `SELECT m."id", m."orgId", m."userId", m."orgRole", m."status", m."joinedAt",
              o."name", o."slug", o."plan", o."organizationType", o."status" AS "orgStatus",
              o."displayName", o."logoUrl", o."primaryColor", o."secondaryColor",
              o."aiInterviewerName", o."enabledFeaturesJson", o."monthlyInterviewLimit"
       FROM "OrganizationMember" m
       JOIN "Organization" o ON o."id" = m."orgId"
       WHERE m."userId" = $1 AND m."status" = 'ACTIVE'
       ORDER BY m."joinedAt" ASC`,
      [userId]
    )) as Array<Record<string, any>>;
  } catch (err) {
    if (!isRelationMissing(err)) throw err;
    const legacyUsers = (await sql(
      `SELECT u."orgId", u."role", o."name", o."slug", o."plan"
       FROM "User" u
       JOIN "Organization" o ON o."id" = u."orgId"
       WHERE u."id" = $1 AND u."orgId" IS NOT NULL`,
      [userId]
    )) as Array<Record<string, any>>;
    memberships = legacyUsers.map((r) => ({
      id: `legacy_${userId}_${r.orgId}`,
      orgId: r.orgId,
      userId,
      orgRole: normalizeOrgRole(r.role),
      status: "ACTIVE",
      name: r.name,
      slug: r.slug,
      plan: r.plan,
      organizationType: "BUSINESS_COMPANY",
      orgStatus: "ACTIVE",
      displayName: r.name,
      logoUrl: null,
      primaryColor: null,
      secondaryColor: null,
      aiInterviewerName: null,
      enabledFeaturesJson: JSON.stringify(DEFAULT_ORG_FEATURES),
      monthlyInterviewLimit: 50,
    }));
  }

  const userRows = (await sql(`SELECT "orgId" FROM "User" WHERE "id" = $1 LIMIT 1`, [userId])) as Array<{
    orgId: string | null;
  }>;
  const sessionOrgId = userRows[0]?.orgId ?? null;
  const targetOrgId =
    (requestedOrgId && requestedOrgId.trim()) ||
    sessionOrgId ||
    memberships[0]?.orgId ||
    null;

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
              "aiInterviewerName", "enabledFeaturesJson", "monthlyInterviewLimit"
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
          `SELECT "id", "email", "orgRole", "expiresAt", "acceptedAt", "revokedAt", "createdAt"
           FROM "OrganizationInvitation"
           WHERE "orgId" = $1
           ORDER BY "createdAt" DESC LIMIT 100`,
          [resolved.org.orgId]
        )) as Array<Record<string, any>>)
      : [];

    const interviews = (await sql(
      canViewAllInterviews
        ? `SELECT i."id", i."title", i."role", i."status", i."createdAt", u."name" AS "candidateName",
                  NULL::integer AS "overallScore"
           FROM "Interview" i
           LEFT JOIN "User" u ON u."id" = i."userId"
           WHERE i."orgId" = $1
           ORDER BY i."createdAt" DESC LIMIT 100`
        : `SELECT i."id", i."title", i."role", i."status", i."createdAt",
                  NULL::integer AS "overallScore"
           FROM "Interview" i
           WHERE i."orgId" = $1 AND i."userId" = $2
           ORDER BY i."createdAt" DESC LIMIT 100`,
      canViewAllInterviews ? [resolved.org.orgId] : [resolved.org.orgId, session.userId]
    )) as Array<Record<string, any>>;

    let usageRow: Record<string, any> | null = null;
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
          enabledFeatures: parseEnabledFeatures(resolved.org.enabledFeaturesJson),
          monthlyInterviewLimit: Number(resolved.org.monthlyInterviewLimit ?? 50),
        },
        metrics: {
          totalMembers: canViewMembers ? members.length : null,
          activeInvitations: canViewInvites
            ? invitations.filter(
                (i) => !i.acceptedAt && !i.revokedAt && new Date(i.expiresAt).getTime() > nowMs
              ).length
            : null,
          totalInterviews: interviews.length,
          completedInterviews: interviews.filter((i) => i.status === "COMPLETED").length,
        },
        members,
        invitations: invitations.map((inv) => ({
          id: inv.id,
          email: inv.email,
          orgRole: normalizeOrgRole(inv.orgRole),
          expiresAt: inv.expiresAt,
          acceptedAt: inv.acceptedAt,
          revokedAt: inv.revokedAt,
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
          ...i,
          candidateName: canViewAllInterviews ? i.candidateName : session.name,
        })),
        usage: {
          monthKey,
          interviewsCreated: Number(usageRow?.interviewsCreated ?? 0),
          interviewsCompleted: Number(usageRow?.interviewsCompleted ?? 0),
          limit: Number(resolved.org.monthlyInterviewLimit ?? 50),
        },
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
           "updatedAt" = NOW()
       WHERE "id" = $1
       RETURNING "id", "name", "displayName", "logoUrl", "primaryColor", "secondaryColor", "aiInterviewerName"`,
      [
        orgId,
        sanitized.brand.displayName,
        sanitized.brand.logoUrl,
        sanitized.brand.primaryColor,
        sanitized.brand.secondaryColor,
        sanitized.brand.aiInterviewerName,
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

    if (existingReq.status === "APPROVED" && existingReq.provisionedOrgId) {
      const existingOrg = (await sql(
        `SELECT * FROM "Organization" WHERE "id" = $1 LIMIT 1`,
        [existingReq.provisionedOrgId]
      )) as Array<Record<string, any>>;
      return jsonResponse(
        {
          success: true,
          status: "APPROVED",
          request: existingReq,
          organization: existingOrg[0] ?? null,
          idempotentReplay: true,
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const baseSlug =
      existingReq.requestedSlug ||
      getTenantSlug(existingReq.organizationName) ||
      `org-${requestId.slice(0, 6)}`;
    const slugHit = (await sql(`SELECT "id" FROM "Organization" WHERE "slug" = $1 LIMIT 1`, [baseSlug])) as Array<{
      id: string;
    }>;
    const finalSlug = slugHit.length > 0 ? `${baseSlug}-${randomHexEdge(2)}` : baseSlug;
    const orgId = generateId("org");
    const features = body.enabledFeatures?.length
      ? parseEnabledFeatures(body.enabledFeatures)
      : parseEnabledFeatures(existingReq.requestedFeaturesJson);

    const orgRows = (await sql(
      `INSERT INTO "Organization"
       ("id", "name", "slug", "plan", "organizationType", "status", "displayName", "enabledFeaturesJson", "monthlyInterviewLimit", "approvedByUserId", "approvedAt")
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, $7, $8, $9, NOW())
       RETURNING *`,
      [
        orgId,
        existingReq.organizationName,
        finalSlug,
        body.plan || "PRO",
        normalizeOrganizationType(existingReq.organizationType),
        existingReq.organizationName,
        JSON.stringify(features),
        body.monthlyInterviewLimit ?? 150,
        session.userId,
      ]
    )) as Array<Record<string, any>>;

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
       SET "status" = 'APPROVED', "reviewedByUserId" = $2, "reviewedAt" = NOW(), "reviewNote" = $3, "provisionedOrgId" = $4, "updatedAt" = NOW()
       WHERE "id" = $1 AND "provisionedOrgId" IS NULL
       RETURNING *`,
      [requestId, session.userId, body.note ?? null, orgId]
    )) as Array<Record<string, any>>;

    return jsonResponse(
      {
        success: true,
        status: "APPROVED",
        request: updatedReq[0] ?? existingReq,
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
