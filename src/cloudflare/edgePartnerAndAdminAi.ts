import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getEnvVar,
  getOrgMemberRoleSql,
  getSql,
  jsonResponse,
  sha256Hex,
} from "./edgeShared.ts";
import {
  CARTESIA_API_VERSION,
  CARTESIA_VERIFIED_MODELS,
  CARTESIA_VERIFIED_MODEL_MAP,
  DEFAULT_TASK_ROUTING,
  loadEdgeAIPolicyConfig,
} from "../lib/ai/cartesiaAIGateway.ts";
import { ModelRegistry } from "../lib/ai/modelRegistry.ts";
import { getMultiModelTelemetrySnapshot } from "../lib/ai/multiModelOrchestrator.ts";
import { getKnowledgeBankStats } from "../lib/knowledge-bank/index.ts";
import { analyzeResumeIntelligence } from "../lib/resume/intelligenceEngine.ts";
import { parseResumeDocumentInput } from "../lib/resume/documentParser.ts";
import {
  hasOrgFeature,
  isFounderActor,
  parseEnabledFeatures,
} from "../lib/services/tenantAccessService.ts";
import { validateWebhookEndpointUrl } from "../lib/partner/webhookSecurity.ts";

/**
 * GET /api/org/resume-analytics
 * Cohort readiness & skill gap summary strictly scoped to the caller's active organization.
 */
export async function handleOrgResumeAnalyticsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!session.orgId) {
    return jsonResponse({ error: "No active organization context" }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const orgRole = await getOrgMemberRoleSql(sql, session.orgId, session.userId);
  const allowedRoles = new Set(["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER"]);
  if (!allowedRoles.has(String(orgRole || "")) && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Organization staff role required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const orgRows = await sql(
    `SELECT "id", "name", "slug", "enabledFeaturesJson" FROM "Organization" WHERE "id" = $1 LIMIT 1`,
    [session.orgId]
  );
  const org = orgRows[0] as any;
  if (!org) return jsonResponse({ error: "Organization not found" }, 404, PRIVATE_NO_STORE_HEADERS);

  const enabledFeatures = parseEnabledFeatures(org.enabledFeaturesJson);
  if (!hasOrgFeature(enabledFeatures, "RESUME_INTELLIGENCE")) {
    return jsonResponse(
      { error: "RESUME_INTELLIGENCE feature is not enabled for this organization." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const [aggRows, recentRows] = await sql.transaction([
    sql(
      `SELECT COUNT(*)::int AS "totalAnalyses",
              COUNT(DISTINCT "userId")::int AS "uniqueCandidates",
              COALESCE(ROUND(AVG("overallScore")::numeric, 1), 0)::float AS "avgScore",
              COALESCE(ROUND(AVG("atsCompatibilityScore")::numeric, 1), 0)::float AS "avgAtsScore",
              COUNT(*) FILTER (WHERE "promptInjectionDetected" = true)::int AS "injectionFlagsCount"
       FROM "ResumeIntelligenceAnalysis"
       WHERE "orgId" = $1`,
      [session.orgId]
    ),
    sql(
      `SELECT "id", "userId", "mode", "targetRoleTitle", "overallScore", "gradeLabel", "missingKeywordsJson", "createdAt"
       FROM "ResumeIntelligenceAnalysis"
       WHERE "orgId" = $1
       ORDER BY "createdAt" DESC
       LIMIT 30`,
      [session.orgId]
    ),
  ]);

  const gapFreq = new Map<string, number>();
  for (const row of recentRows as any[]) {
    try {
      const m = JSON.parse(row.missingKeywordsJson || "{}");
      for (const kw of m.critical || []) {
        gapFreq.set(kw, (gapFreq.get(kw) || 0) + 1);
      }
    } catch {}
  }

  const topMissingSkills = Array.from(gapFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([skill, count]) => ({ skill, count }));

  return jsonResponse(
    {
      organization: { id: org.id, name: org.name, slug: org.slug },
      summary: aggRows[0] || {
        totalAnalyses: 0,
        uniqueCandidates: 0,
        avgScore: 0,
        avgAtsScore: 0,
        injectionFlagsCount: 0,
      },
      topMissingSkills,
      recentAnalyses: (recentRows as any[]).map((r) => ({
        id: r.id,
        mode: r.mode,
        targetRoleTitle: r.targetRoleTitle,
        overallScore: r.overallScore,
        gradeLabel: r.gradeLabel,
        createdAt: r.createdAt,
      })),
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

/**
 * Founder AI Control Centre API:
 * - GET /api/admin/ai-control (policy, 14 Cartesia models, task matrix, blocked external traces, honest Wallet A/B status)
 * - PATCH /api/admin/ai-control (update policy, defaultVoiceModel, taskRouting, emergencyKillSwitch, allowExternalInference)
 */
import {
  DEFAULT_ROLE_TAXONOMY,
  getCombinedRoleTaxonomy,
  type RoleTaxonomyProfile,
} from "../lib/resume/taxonomyRegistry.ts";

function sanitizeCustomRolesInput(raw: unknown): RoleTaxonomyProfile[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((item: any): RoleTaxonomyProfile | null => {
      const key = String(item?.key || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "_");
      const title = String(item?.title || "").trim().slice(0, 80);
      if (!key || !title) return null;
      const toSkillList = (val: unknown) =>
        Array.isArray(val)
          ? val.map((s) => String(s).trim()).filter(Boolean).slice(0, 20)
          : String(val || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 20);
      const recType = String(item?.recommendedInterviewType || "TECHNICAL").toUpperCase();
      return {
        key,
        title,
        category: String(item?.category || "Custom").trim().slice(0, 50) || "Custom",
        experienceLevels: Array.isArray(item?.experienceLevels)
          ? item.experienceLevels.map((s: any) => String(s).trim()).filter(Boolean)
          : ["Mid-Level", "Senior"],
        requiredSkills: toSkillList(item?.requiredSkills),
        preferredSkills: toSkillList(item?.preferredSkills),
        expectedCapabilities: toSkillList(item?.expectedCapabilities),
        recommendedInterviewType:
          recType === "CODING" || recType === "SYSTEM_DESIGN" || recType === "BEHAVIORAL"
            ? recType
            : "TECHNICAL",
        keyExpectation: String(item?.keyExpectation || "Role-aligned production engineering delivery.").slice(0, 200),
        isCustom: true,
      };
    })
    .filter((r): r is RoleTaxonomyProfile => Boolean(r));
}

function extractCustomRolesFromPolicy(policy: { taskRouting?: Record<string, any> }): RoleTaxonomyProfile[] {
  const raw = (policy.taskRouting as any)?._customRolesJson;
  if (!raw) return [];
  try {
    return sanitizeCustomRolesInput(typeof raw === "string" ? JSON.parse(raw) : raw);
  } catch {
    return [];
  }
}

export async function handleAdminAiControlGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const policy = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, null);

  const [traceSummary, recentTraces, agentRows] = await sql.transaction([
    sql(
      `SELECT "policyOutcome", COUNT(*)::int AS "count", COALESCE(ROUND(AVG("latencyMs")::numeric, 0), 0)::int AS "avgLatencyMs"
       FROM "AIExecutionTrace"
       GROUP BY "policyOutcome"`
    ),
    sql(
      `SELECT "traceId", "taskType", "workflow", "requestedProvider", "actualProvider", "actualModel",
              "evaluationSource", "policyOutcome", "blockedReason", "latencyMs", "createdAt"
       FROM "AIExecutionTrace"
       ORDER BY "createdAt" DESC
       LIMIT 35`
    ),
    sql(
      `SELECT "id", "providerName", "settings", "isActive", "isHealthy"
       FROM "ProviderConfig"
       WHERE "providerType" = 'VOICE_AGENT'
       LIMIT 10`
    ),
  ]);

  const adminKey = getEnvVar(env, "CARTESIA_ADMIN_API_KEY");
  let walletStatus: {
    status: "LIVE" | "UNAVAILABLE";
    reason?: string;
    speechCreditsRemaining?: number | null;
    agentCentsRemaining?: number | null;
  } = {
    status: "UNAVAILABLE",
    reason:
      "CARTESIA_ADMIN_API_KEY is not configured; live Cartesia credit/dollar balances cannot be verified automatically.",
  };

  if (adminKey) {
    try {
      const balRes = await fetch("https://api.cartesia.ai/balance", {
        headers: { Authorization: `Bearer ${adminKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
        signal: AbortSignal.timeout(5000),
      });
      if (balRes.ok) {
        const bJson: any = await balRes.json();
        walletStatus = {
          status: "LIVE",
          speechCreditsRemaining: bJson?.credits ?? null,
          agentCentsRemaining: bJson?.cents ?? null,
        };
      } else {
        walletStatus.reason = `Cartesia Admin /balance returned HTTP ${balRes.status}.`;
      }
    } catch {
      walletStatus.reason = "Cartesia Admin /balance network timeout.";
    }
  }

  return jsonResponse(
    {
      policy,
      defaultTaskRouting: DEFAULT_TASK_ROUTING,
      verifiedCartesiaModels: CARTESIA_VERIFIED_MODELS,
      featureRoutingMatrix: ModelRegistry.getFeatureRoutingMatrix(),
      customResumeRoles: extractCustomRolesFromPolicy(policy),
      defaultRoleCount: DEFAULT_ROLE_TAXONOMY.length,
      walletTelemetry: walletStatus,
      multiModelTelemetry: getMultiModelTelemetrySnapshot(env as Record<string, string | undefined>),
      knowledgeBankStats: getKnowledgeBankStats(),
      traceSummary,
      recentTraces,
      provisionedAgents: agentRows,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleAdminAiControlPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as {
    cartesiaOnlyMode?: boolean;
    allowExternalInference?: boolean;
    emergencyKillSwitch?: boolean;
    defaultVoiceModel?: string;
    taskRouting?: Record<string, string>;
    customResumeRoles?: RoleTaxonomyProfile[];
    approvedExternalProviders?: string[];
    dailySoftBudgetUsd?: number;
    monthlyHardCapUsd?: number;
  };

  const current = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, null);
  const nextModel =
    body.defaultVoiceModel && CARTESIA_VERIFIED_MODEL_MAP.has(body.defaultVoiceModel)
      ? body.defaultVoiceModel
      : current.defaultVoiceModel;

  const nextRouting: Record<string, any> = body.taskRouting
    ? { ...current.taskRouting, ...body.taskRouting }
    : { ...current.taskRouting };

  if (Array.isArray(body.customResumeRoles)) {
    nextRouting._customRolesJson = JSON.stringify(sanitizeCustomRolesInput(body.customResumeRoles));
  }

  const nextAllowExternal =
    typeof body.allowExternalInference === "boolean"
      ? body.allowExternalInference
      : current.allowExternalInference;
  const nextCartesiaOnly =
    typeof body.cartesiaOnlyMode === "boolean"
      ? body.cartesiaOnlyMode
      : !nextAllowExternal;
  const nextKillSwitch =
    typeof body.emergencyKillSwitch === "boolean"
      ? body.emergencyKillSwitch
      : current.emergencyKillSwitch;

  await sql(
    `INSERT INTO "AIPolicyConfig" (
      "id", "scopeKey", "cartesiaOnlyMode", "allowExternalInference", "emergencyKillSwitch",
      "defaultVoiceModel", "taskRoutingJson", "approvedExternalProvidersJson",
      "dailySoftBudgetUsd", "monthlyHardCapUsd", "updatedByUserId", "updatedAt"
    ) VALUES (
      'global', 'global', $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW()
    )
    ON CONFLICT ("scopeKey") DO UPDATE SET
      "cartesiaOnlyMode" = EXCLUDED."cartesiaOnlyMode",
      "allowExternalInference" = EXCLUDED."allowExternalInference",
      "emergencyKillSwitch" = EXCLUDED."emergencyKillSwitch",
      "defaultVoiceModel" = EXCLUDED."defaultVoiceModel",
      "taskRoutingJson" = EXCLUDED."taskRoutingJson",
      "approvedExternalProvidersJson" = EXCLUDED."approvedExternalProvidersJson",
      "dailySoftBudgetUsd" = EXCLUDED."dailySoftBudgetUsd",
      "monthlyHardCapUsd" = EXCLUDED."monthlyHardCapUsd",
      "updatedByUserId" = EXCLUDED."updatedByUserId",
      "updatedAt" = NOW()`,
    [
      nextCartesiaOnly,
      nextAllowExternal,
      nextKillSwitch,
      nextModel,
      JSON.stringify(nextRouting),
      JSON.stringify(body.approvedExternalProviders ?? current.approvedExternalProviders),
      Number(body.dailySoftBudgetUsd ?? current.dailySoftBudgetUsd),
      Number(body.monthlyHardCapUsd ?? current.monthlyHardCapUsd),
      session.userId,
    ]
  );

  const updated = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, null);

  // Sync updated Primary Voice Model to active Cartesia Managed Agents via PATCH /v1/agents/{id}
  const syncedAgents: Array<{ agentId: string; status: number }> = [];
  const cartesiaKey = getEnvVar(env, "CARTESIA_API_KEY");
  if (body.defaultVoiceModel && CARTESIA_VERIFIED_MODEL_MAP.has(body.defaultVoiceModel) && cartesiaKey) {
    const targetModelSpec = CARTESIA_VERIFIED_MODEL_MAP.get(body.defaultVoiceModel)!;
    const cfgRows = (await sql(
      `SELECT "settings" FROM "ProviderConfig" WHERE "providerType" = 'VOICE_AGENT' AND "isActive" = true LIMIT 10`
    )) as any[];
    const agentIds = new Set<string>();
    for (const id of [
      getEnvVar(env, "CARTESIA_ELENA_AGENT_ID"),
      getEnvVar(env, "CARTESIA_MARCUS_AGENT_ID"),
      getEnvVar(env, "RESUME_CARTESIA_AGENT"),
    ]) {
      if (id) agentIds.add(id);
    }
    for (const r of cfgRows) {
      try {
        const s = JSON.parse(r.settings || "{}");
        if (s.agentId) agentIds.add(String(s.agentId));
      } catch {}
    }

    for (const aId of agentIds) {
      try {
        const patchRes = await fetch(`https://api.cartesia.ai/v1/agents/${encodeURIComponent(aId)}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${cartesiaKey}`,
            "Cartesia-Version": CARTESIA_API_VERSION,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            config: {
              model: {
                id: targetModelSpec.id,
                ...(typeof targetModelSpec.fixedTemp === "number"
                  ? { temperature: targetModelSpec.fixedTemp }
                  : {}),
              },
            },
          }),
          signal: AbortSignal.timeout(5000),
        });
        syncedAgents.push({ agentId: aId, status: patchRes.status });
      } catch {
        syncedAgents.push({ agentId: aId, status: 504 });
      }
    }
  }

  return jsonResponse({ updated: true, policy: updated, syncedAgents }, 200, PRIVATE_NO_STORE_HEADERS);
}

/**
 * Reusable Partner API Key Management (`/api/org/partner-keys`)
 */
export async function handleOrgPartnerKeysGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !session.orgId) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const orgRole = await getOrgMemberRoleSql(sql, session.orgId, session.userId);
  if (orgRole !== "ORG_OWNER" && orgRole !== "ORG_ADMIN" && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const keys = await sql(
    `SELECT "id", "name", "environment", "keyPrefix", "scopesJson", "status", "webhookUrl",
            "monthlyQuota", "monthlyUsed", "lastUsedAt", "revokedAt", "createdAt"
     FROM "PartnerApiKey"
     WHERE "orgId" = $1
     ORDER BY "createdAt" DESC`,
    [session.orgId]
  );
  return jsonResponse({ keys }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgPartnerKeysPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !session.orgId) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const orgRole = await getOrgMemberRoleSql(sql, session.orgId, session.userId);
  if (orgRole !== "ORG_OWNER" && orgRole !== "ORG_ADMIN" && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const orgCheck = (await sql(
    `SELECT "status" FROM "Organization" WHERE "id" = $1 LIMIT 1`,
    [session.orgId]
  )) as Array<{ status: string }>;
  if (!orgCheck[0] || orgCheck[0].status !== "ACTIVE") {
    return jsonResponse({ error: "Organization is suspended or inactive.", code: "ORGANIZATION_SUSPENDED" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "create" | "rotate" | "revoke";
    keyId?: string;
    name?: string;
    environment?: "SANDBOX" | "LIVE";
    scopes?: string[];
    webhookUrl?: string;
    monthlyQuota?: number;
  };

  if (body.action === "revoke" && body.keyId) {
    await sql(
      `UPDATE "PartnerApiKey" SET "status" = 'REVOKED', "revokedAt" = NOW(), "updatedAt" = NOW()
       WHERE "id" = $1 AND "orgId" = $2`,
      [body.keyId, session.orgId]
    );
    return jsonResponse({ revoked: true, keyId: body.keyId }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  let normalizedWebhook: string | null = null;
  if (body.webhookUrl?.trim()) {
    const check = validateWebhookEndpointUrl(body.webhookUrl.trim());
    if (!check.valid) {
      return jsonResponse({ error: check.reason, code: "WEBHOOK_SSRF_BLOCKED" }, 400, PRIVATE_NO_STORE_HEADERS);
    }
    normalizedWebhook = check.normalizedUrl;
  }

  const environment: "SANDBOX" | "LIVE" = body.environment === "SANDBOX" ? "SANDBOX" : "LIVE";
  const orgRows = await sql(
    `SELECT "plan", "onboardingSource", "monthlyInterviewLimit", "partnerTier" FROM "Organization" WHERE "id" = $1 LIMIT 1`,
    [session.orgId]
  ).catch(() => []) as Array<Record<string, any>>;
  const orgRec = orgRows[0] || {};
  const isFreeSelfService =
    String(orgRec.plan || "").toUpperCase() === "FREE" &&
    String(orgRec.onboardingSource || "FOUNDER_PROVISIONED") === "SELF_SERVICE";

  if (environment === "LIVE" && isFreeSelfService && !isFounderActor(session)) {
    return jsonResponse(
      {
        error: "Free onboarding organizations include instant Sandbox API keys (vyk_test_). Request commercial activation or an account upgrade before minting Live production keys (vyk_live_).",
        code: "LIVE_KEY_UPGRADE_REQUIRED",
      },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (isFreeSelfService && !isFounderActor(session) && body.action !== "rotate") {
    const activeKeys = (await sql(
      `SELECT COUNT(*)::int AS cnt FROM "PartnerApiKey" WHERE "orgId" = $1 AND "status" = 'ACTIVE'`,
      [session.orgId]
    ).catch(() => [])) as Array<{ cnt: number }>;
    if (Number(activeKeys[0]?.cnt || 0) >= 5) {
      return jsonResponse(
        {
          error: "Free starter plan allows up to 5 active sandbox API keys. Rotate or revoke an unused key first.",
          code: "FREE_PLAN_KEY_LIMIT_REACHED",
        },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  const maxAllowedQuota = isFreeSelfService && !isFounderActor(session)
    ? Math.max(50, Number(orgRec.monthlyInterviewLimit || 15) * 10)
    : 100000;
  const requestedQuota = Math.max(50, Math.min(maxAllowedQuota, Number(body.monthlyQuota || (isFreeSelfService && !isFounderActor(session) ? 100 : 1000))));
  const prefixTag = environment === "SANDBOX" ? "vyk_test_" : "vyk_live_";

  const rawBytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(rawBytes);
  const rawSecret = Array.from(rawBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const plaintextKey = `${prefixTag}${rawSecret}`;
  const keyPrefix = plaintextKey.slice(0, 16);
  const keyHash = await sha256Hex(plaintextKey);
  const newId = generateId("pak");

  if (body.action === "rotate" && body.keyId) {
    await sql(
      `UPDATE "PartnerApiKey" SET "status" = 'ROTATED', "revokedAt" = NOW(), "updatedAt" = NOW()
       WHERE "id" = $1 AND "orgId" = $2`,
      [body.keyId, session.orgId]
    );
  }

  await sql(
    `INSERT INTO "PartnerApiKey" (
      "id", "orgId", "name", "environment", "keyPrefix", "keyHash", "scopesJson", "status",
      "webhookUrl", "monthlyQuota", "rotatedFromId", "createdByUserId"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', $8, $9, $10, $11)`,
    [
      newId,
      session.orgId,
      body.name?.trim() || (environment === "SANDBOX" ? "Sandbox API Key" : "Partner Live API Key"),
      environment,
      keyPrefix,
      keyHash,
      JSON.stringify(body.scopes || ["learners:write", "cohorts:write", "assessments:launch", "results:read", "interviews:read", "resume:analyze", "usage:read"]),
      normalizedWebhook,
      requestedQuota,
      body.action === "rotate" ? body.keyId || null : null,
      session.userId,
    ]
  );

  return jsonResponse(
    {
      id: newId,
      environment,
      keyPrefix,
      apiKeyOnce: plaintextKey,
      warning: "Store this API key securely now — Veyrai persists only its SHA-256 digest and never displays it again.",
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

/**
 * Reusable Partner API Key authenticator shared across all `/api/partner/v1/*` routes.
 */
export async function authenticatePartnerBearerKey(
  req: Request,
  sql: NonNullable<ReturnType<typeof getSql>>,
  requiredScope: string | string[]
) {
  const authHeader = req.headers.get("authorization") || req.headers.get("x-veyrai-api-key") || "";
  const rawToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!rawToken || !rawToken.startsWith("vyk_")) {
    return { errorStatus: 401 as const, error: "Missing or invalid Bearer Partner API key." };
  }
  const digest = await sha256Hex(rawToken);
  const rows = await sql(
    `SELECT k.*, o."status" AS "orgStatus", o."slug" AS "orgSlug", o."name" AS "orgName",
            o."displayName" AS "orgDisplayName", o."enabledFeaturesJson" AS "orgEnabledFeaturesJson",
            o."monthlyInterviewLimit" AS "orgMonthlyInterviewLimit", o."partnerTier" AS "orgPartnerTier",
            o."commercialModel" AS "orgCommercialModel", o."pilotStatus" AS "orgPilotStatus"
     FROM "PartnerApiKey" k
     JOIN "Organization" o ON o."id" = k."orgId"
     WHERE k."keyHash" = $1
     LIMIT 1`,
    [digest]
  );
  const keyRec = rows[0] as Record<string, any> | undefined;
  if (!keyRec) return { errorStatus: 401 as const, error: "Invalid API key." };
  if (keyRec.status !== "ACTIVE") {
    return { errorStatus: 403 as const, error: `API key is ${keyRec.status}.` };
  }
  if (keyRec.orgStatus !== "ACTIVE") {
    return { errorStatus: 403 as const, error: "Organization account is suspended or inactive." };
  }
  const scopes: string[] = (() => {
    try { return JSON.parse(keyRec.scopesJson || "[]"); } catch { return []; }
  })();
  const allowedScopes = Array.isArray(requiredScope) ? requiredScope : [requiredScope];
  if (!allowedScopes.some((s) => scopes.includes(s)) && !scopes.includes("*")) {
    return { errorStatus: 403 as const, error: `Missing scope "${allowedScopes.join(" | ")}".` };
  }
  if (Number(keyRec.monthlyUsed || 0) >= Number(keyRec.monthlyQuota || 0)) {
    return { errorStatus: 429 as const, error: "Partner API monthly quota exhausted." };
  }
  await sql(
    `UPDATE "PartnerApiKey" SET "monthlyUsed" = "monthlyUsed" + 1, "lastUsedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
    [keyRec.id]
  );
  return { keyRec };
}

export async function handlePartnerV1ResumeAnalyzePost(
  req: Request,
  env: EdgeEnv
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const auth = await authenticatePartnerBearerKey(req, sql, "resume:analyze");
  if ("error" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    text?: string;
    resumeText?: string;
    mode?: "GENERAL" | "TARGET_ROLE" | "MULTI_JD";
    targetRoleKey?: string;
    jdText?: string;
  };
  const resolvedText = (body.text || body.resumeText || "").trim();
  if (resolvedText.length < 20) {
    return jsonResponse({ error: "text or resumeText (minimum 20 characters) is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const parsed = await parseResumeDocumentInput({ manualText: resolvedText });
  if (!parsed.extractionValid) {
    return jsonResponse(
      {
        error: parsed.extractionDiagnostics.userMessage || "Unreadable resume text",
        code: parsed.extractionFailureReason || "EXTRACTION_FAILED",
      },
      422,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  const aiPolicy = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, auth.keyRec.orgId);
  const customRoles = extractCustomRolesFromPolicy(aiPolicy);
  const report = analyzeResumeIntelligence({
    sanitizedText: parsed.sanitizedText,
    extractionQuality: parsed.extractionQuality,
    mode: body.mode || (body.targetRoleKey ? "TARGET_ROLE" : "GENERAL"),
    targetRoleKey: body.targetRoleKey || null,
    jdInputs: body.jdText ? [{ jdText: body.jdText }] : [],
    customRoles,
  });

  return jsonResponse(
    {
      orgId: auth.keyRec.orgId,
      quotaRemaining: Math.max(0, Number(auth.keyRec.monthlyQuota) - Number(auth.keyRec.monthlyUsed) - 1),
      promptInjectionDetected: parsed.promptInjectionDetected,
      analysis: report,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handlePartnerV1UsageGet(
  req: Request,
  env: EdgeEnv
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const auth = await authenticatePartnerBearerKey(req, sql, ["usage:read", "interviews:read"]);
  if ("error" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  const orgStats = await sql(
    `SELECT COUNT(*)::int AS "interviewsCount" FROM "Interview" WHERE "orgId" = $1`,
    [auth.keyRec.orgId]
  );
  return jsonResponse(
    {
      orgId: auth.keyRec.orgId,
      keyPrefix: auth.keyRec.keyPrefix,
      monthlyQuota: auth.keyRec.monthlyQuota,
      monthlyUsed: Number(auth.keyRec.monthlyUsed || 0) + 1,
      interviewsCount: Number((orgStats[0] as any)?.interviewsCount || 0),
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}
