import { verifyEdgeSession, issueEdgeSessionForUser, consumeRateLimit } from "./edgeAuth.ts";
import { authenticatePartnerBearerKey } from "./edgePartnerAndAdminAi.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getAuthSecret,
  getClientIp,
  getEnvVar,
  getOrgMemberRoleSql,
  getSql,
  jsonResponse,
  sha256Hex,
} from "./edgeShared.ts";
import {
  BUILT_IN_PARTNER_TEMPLATES,
  DEFAULT_SELF_SERVICE_FREE_PLAN,
  PARTNER_COMMERCIAL_MODELS,
  SELF_SERVICE_FREE_PLAN_TEMPLATE_KEY,
  type SelfServiceFreePlanConfig,
  buildPartnerEmailDraft,
  computeIllustrativePartnerEconomics,
  getBlueprintByKey,
  normalizeOptionalWebsiteUrl,
  resolveBlueprintKeyForOrgCategory,
  sanitizeFreePlanConfig,
} from "../lib/partner/partnerBlueprints.ts";
import { parseAndPreviewLearnerCsv, parseQuestionsCsv } from "../lib/partner/csvLearnerParser.ts";
import {
  buildIntegrationGuideMarkdown,
  buildIntegrationZipBytes,
  buildPartnerOpenApiSpec,
  buildPartnerPostmanCollection,
} from "../lib/partner/openApiSpec.ts";
import {
  decryptWebhookSigningSecret,
  encryptWebhookSigningSecret,
  signWebhookPayload,
  validateWebhookEndpointUrl,
} from "../lib/partner/webhookSecurity.ts";
import { isFounderActor, parseEnabledFeatures } from "../lib/services/tenantAccessService.ts";

function slugifySafe(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isSchemaMissing(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return msg.includes("does not exist") || msg.includes("42P01") || msg.includes("42703");
}

function generateOpaqueSecret(prefix: string, bytesLen = 24): string {
  const arr = new Uint8Array(bytesLen);
  globalThis.crypto.getRandomValues(arr);
  const hex = Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${prefix}${hex}`;
}

async function seedBuiltInTemplatesIfNeeded(sql: NonNullable<ReturnType<typeof getSql>>) {
  try {
    for (const tpl of BUILT_IN_PARTNER_TEMPLATES) {
      await sql(
        `INSERT INTO "PartnerConfigTemplate" (
          "id", "key", "name", "category", "version", "isBuiltIn", "description", "configJson"
        ) VALUES ($1, $2, $3, $4, $5, true, $6, $7)
        ON CONFLICT ("key") DO NOTHING`,
        [
          generateId("ptpl"),
          tpl.key,
          tpl.name,
          tpl.category,
          tpl.version,
          tpl.description,
          JSON.stringify(tpl),
        ]
      );
    }
  } catch (err) {
    if (!isSchemaMissing(err)) throw err;
  }
}

async function loadSelfServiceFreePlan(sql: NonNullable<ReturnType<typeof getSql>>): Promise<SelfServiceFreePlanConfig> {
  try {
    const rows = (await sql(
      `SELECT "configJson" FROM "PartnerConfigTemplate" WHERE "key" = $1 LIMIT 1`,
      [SELF_SERVICE_FREE_PLAN_TEMPLATE_KEY]
    )) as Array<{ configJson?: string }>;
    if (rows[0]?.configJson) {
      return sanitizeFreePlanConfig(parseJsonSafe(rows[0].configJson, DEFAULT_SELF_SERVICE_FREE_PLAN));
    }
  } catch {}
  return DEFAULT_SELF_SERVICE_FREE_PLAN;
}

export async function dispatchSignedWebhookEvent(params: {
  sql: NonNullable<ReturnType<typeof getSql>>;
  env: EdgeEnv;
  orgId: string;
  eventType: string;
  payload: Record<string, unknown>;
  onlyEndpointId?: string | null;
}) {
  const { sql, env, orgId, eventType, payload, onlyEndpointId } = params;
  const appSecret = getAuthSecret(env) || "veyrai-webhook-fallback";
  const endpoints = (await sql(
    onlyEndpointId
      ? `SELECT * FROM "PartnerWebhookEndpoint" WHERE "id" = $1 AND "orgId" = $2 AND "status" = 'ACTIVE'`
      : `SELECT * FROM "PartnerWebhookEndpoint" WHERE "orgId" = $1 AND "status" = 'ACTIVE'`,
    onlyEndpointId ? [onlyEndpointId, orgId] : [orgId]
  )) as Array<Record<string, any>>;

  const deliveries: Array<Record<string, any>> = [];
  for (const ep of endpoints) {
    const subscribed = parseJsonSafe<string[]>(ep.eventsJson, []);
    if (!onlyEndpointId && subscribed.length > 0 && !subscribed.includes(eventType) && !subscribed.includes("*")) {
      continue;
    }
    const urlCheck = validateWebhookEndpointUrl(String(ep.url || ""));
    const eventId = generateId("evt");
    const envelope = {
      id: eventId,
      eventType,
      orgId,
      createdAt: new Date().toISOString(),
      data: payload,
    };
    const payloadJson = JSON.stringify(envelope);
    const decryptedSecret = ep.encryptedSecret
      ? await decryptWebhookSigningSecret(String(ep.encryptedSecret), appSecret)
      : null;
    const signingKey = decryptedSecret || String(ep.secretHash || ep.id);
    const sig = await signWebhookPayload(signingKey, payloadJson);

    const deliveryId = generateId("whd");
    let httpStatus: number | null = null;
    let status = "QUEUED_INVALID_URL";
    let responseSnippet = "";

    if (!urlCheck.valid) {
      status = "BLOCKED_SSRF";
      responseSnippet = urlCheck.reason;
    } else {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(urlCheck.normalizedUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Veyrai-Partner-Webhooks/1.0",
            "X-Veyrai-Event-Id": eventId,
            "X-Veyrai-Event-Type": eventType,
            "X-Veyrai-Signature": sig.headerValue,
          },
          body: payloadJson,
          signal: controller.signal,
        });
        clearTimeout(timer);
        httpStatus = res.status;
        responseSnippet = (await res.text().catch(() => "")).slice(0, 280);
        status = res.ok ? "DELIVERED" : "RETRY_SCHEDULED";
      } catch (err) {
        status = "RETRY_SCHEDULED";
        responseSnippet = err instanceof Error ? err.message.slice(0, 200) : "Network delivery failed";
      }
    }

    await sql(
      `INSERT INTO "PartnerWebhookDelivery" (
        "id", "endpointId", "orgId", "eventType", "eventId", "payloadJson",
        "signatureHeader", "httpStatus", "attemptCount", "maxAttempts", "status",
        "responseSnippet", "nextRetryAt", "deliveredAt"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1, 3, $9, $10,
        CASE WHEN $9 = 'RETRY_SCHEDULED' THEN NOW() + INTERVAL '5 minutes' ELSE NULL END,
        CASE WHEN $9 = 'DELIVERED' THEN NOW() ELSE NULL END
      )`,
      [
        deliveryId,
        ep.id,
        orgId,
        eventType,
        eventId,
        payloadJson,
        sig.headerValue,
        httpStatus,
        status,
        responseSnippet,
      ]
    );

    if (status === "DELIVERED") {
      await sql(
        `UPDATE "PartnerWebhookEndpoint" SET "lastDeliveredAt" = NOW(), "failureCount" = 0, "updatedAt" = NOW() WHERE "id" = $1`,
        [ep.id]
      );
    } else {
      await sql(
        `UPDATE "PartnerWebhookEndpoint" SET "failureCount" = "failureCount" + 1, "updatedAt" = NOW() WHERE "id" = $1`,
        [ep.id]
      );
    }

    deliveries.push({
      id: deliveryId,
      endpointId: ep.id,
      url: ep.url,
      eventId,
      eventType,
      httpStatus,
      status,
      responseSnippet,
    });
  }
  return deliveries;
}

// =============================================================================
// 1. FOUNDER PARTNER STUDIO (`/api/admin/partner-studio*`)
// =============================================================================

export async function handleAdminPartnerStudioOverviewGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  await seedBuiltInTemplatesIfNeeded(sql);
  const freePlanConfig = await loadSelfServiceFreePlan(sql);

  const monthKey = new Date().toISOString().slice(0, 7);
  const [orgs, templates, requests, leads, drafts, aiPolicies, securityEvents] = await Promise.all([
    sql(
      `SELECT o.*,
              COALESCE((SELECT SUM(u."interviewsCreated") FROM "OrganizationUsageMonthly" u WHERE u."orgId" = o."id" AND u."monthKey" = $1), 0)::int AS "monthInterviewsCreated",
              COALESCE((SELECT SUM(u."interviewsCompleted") FROM "OrganizationUsageMonthly" u WHERE u."orgId" = o."id" AND u."monthKey" = $1), 0)::int AS "monthInterviewsCompleted",
              COALESCE((SELECT SUM(u."voiceSeconds") FROM "OrganizationUsageMonthly" u WHERE u."orgId" = o."id" AND u."monthKey" = $1), 0)::int AS "monthVoiceSeconds",
              COALESCE((SELECT COUNT(*) FROM "AIExecutionTrace" t WHERE t."orgId" = o."id"), 0)::int AS "aiTraceCount",
              COALESCE((SELECT SUM(t."estimatedCostUsd") FROM "AIExecutionTrace" t WHERE t."orgId" = o."id"), 0)::float8 AS "aiEstimatedCostUsd",
              (SELECT COUNT(*)::int FROM "OrganizationMember" m WHERE m."orgId" = o."id" AND m."status" = 'ACTIVE') AS "membersCount",
              (SELECT COUNT(*)::int FROM "AssessmentTemplate" a WHERE a."orgId" = o."id" AND a."status" = 'ACTIVE') AS "assessmentCount",
              (SELECT COUNT(*)::int FROM "PartnerCohort" c WHERE c."orgId" = o."id") AS "cohortCount",
              (SELECT COUNT(*)::int FROM "PartnerApiKey" k WHERE k."orgId" = o."id" AND k."status" = 'ACTIVE') AS "activeKeysCount",
              (SELECT COUNT(*)::int FROM "PartnerWebhookEndpoint" w WHERE w."orgId" = o."id" AND w."status" = 'ACTIVE') AS "webhooksCount"
       FROM "Organization" o
       ORDER BY o."createdAt" DESC
       LIMIT 100`,
      [monthKey]
    ),
    sql(`SELECT * FROM "PartnerConfigTemplate" WHERE "key" <> $1 ORDER BY "isBuiltIn" DESC, "updatedAt" DESC`, [SELF_SERVICE_FREE_PLAN_TEMPLATE_KEY]),
    sql(`SELECT * FROM "OrganizationRequest" ORDER BY "createdAt" DESC LIMIT 40`).catch(() => []),
    sql(`SELECT * FROM "CommercialLead" ORDER BY "updatedAt" DESC LIMIT 40`).catch(() => []),
    sql(`SELECT * FROM "PartnerEmailDraftTemplate" ORDER BY "updatedAt" DESC LIMIT 40`).catch(() => []),
    sql(`SELECT "scopeKey", "cartesiaOnlyMode", "allowExternalInference", "emergencyKillSwitch", "defaultVoiceModel" FROM "AIPolicyConfig" WHERE "scopeKey" = 'global' LIMIT 1`).catch(() => []),
    sql(
      `SELECT "id", "adminUserId", "action", "targetId" AS "targetUserId", "metadata" AS "details", "createdAt"
       FROM "AdminAuditLog"
       WHERE "action" IN ('ORG_SELF_REGISTERED', 'PARTNER_STUDIO_PROVISIONED', 'PARTNER_FREE_PLAN_UPDATED', 'PARTNER_LIFECYCLE_ACTIVE', 'PARTNER_LIFECYCLE_SUSPENDED', 'PARTNER_LIFECYCLE_UPDATED')
          OR "action" LIKE 'PARTNER_%'
          OR "action" LIKE 'ORG_%'
       ORDER BY "createdAt" DESC LIMIT 30`
    ).catch(() => []),
  ]);

  const parsedTemplates = (templates as Array<Record<string, any>>).map((row) => ({
    ...row,
    config: parseJsonSafe(row.configJson, {}),
  }));

  return jsonResponse(
    {
      monthKey,
      freePlanConfig,
      organizations: (orgs as Array<Record<string, any>>).map((o) => ({
        ...o,
        enabledFeatures: parseEnabledFeatures(o.enabledFeaturesJson),
        partnerConfig: parseJsonSafe(o.partnerConfigJson, {}),
      })),
      templates: parsedTemplates.length > 0 ? parsedTemplates : BUILT_IN_PARTNER_TEMPLATES.map((t) => ({ ...t, isBuiltIn: true, config: t })),
      commercialModels: PARTNER_COMMERCIAL_MODELS,
      requests,
      leads,
      emailDrafts: drafts,
      securityEvents,
      aiPolicy: aiPolicies[0] || {
        scopeKey: "global",
        cartesiaOnlyMode: true,
        allowExternalInference: false,
        emergencyKillSwitch: false,
        defaultVoiceModel: "gpt-5.4-mini",
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleAdminPartnerStudioFreePlanGetOrPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  if (req.method === "GET") {
    return jsonResponse({ freePlanConfig: await loadSelfServiceFreePlan(sql) }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as Partial<SelfServiceFreePlanConfig>;
  const current = await loadSelfServiceFreePlan(sql);
  const next = sanitizeFreePlanConfig({ ...current, ...body });

  await sql(
    `INSERT INTO "PartnerConfigTemplate" (
      "id", "key", "name", "category", "version", "isBuiltIn", "description", "configJson", "createdByUserId", "updatedAt"
    ) VALUES ($1, $2, 'Self-Service Free Plan Limits', 'SYSTEM_CONFIG', 1, false, 'Central Founder-configurable limits for automated self-service B2B onboarding', $3, $4, NOW())
    ON CONFLICT ("key") DO UPDATE SET
      "configJson" = EXCLUDED."configJson",
      "version" = "PartnerConfigTemplate"."version" + 1,
      "updatedAt" = NOW()`,
    [generateId("ptpl"), SELF_SERVICE_FREE_PLAN_TEMPLATE_KEY, JSON.stringify(next), session.userId]
  );

  await sql(
    `INSERT INTO "AdminAuditLog" ("id", "adminUserId", "adminEmail", "action", "targetType", "targetId", "metadata")
     VALUES ($1, $2, $3, 'PARTNER_FREE_PLAN_UPDATED', 'PARTNER_CONFIG', $4, $5)`,
    [
      generateId("aal"),
      session.userId,
      session.email,
      SELF_SERVICE_FREE_PLAN_TEMPLATE_KEY,
      JSON.stringify({ monthlyInterviewLimit: next.monthlyInterviewLimit, apiKeyMonthlyQuota: next.apiKeyMonthlyQuota, registrationRateLimitPerHour: next.registrationRateLimitPerHour }),
    ]
  ).catch(() => {});

  return jsonResponse({ updated: true, freePlanConfig: next }, 200, PRIVATE_NO_STORE_HEADERS);
}

async function provisionOrganizationWorkspace(params: {
  sql: NonNullable<ReturnType<typeof getSql>>;
  baseAppUrl: string;
  actorUserId: string;
  actorEmail: string;
  name: string;
  slug?: string;
  templateKey?: string;
  organizationType?: string;
  partnerTier?: string;
  commercialModel?: string;
  plan?: string;
  monthlyInterviewLimit?: number;
  apiKeyMonthlyQuota?: number;
  privacyRetentionDays?: number;
  enabledFeatures?: string[];
  displayName?: string;
  logoUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  aiInterviewerName?: string;
  welcomeMessage?: string;
  customDomain?: string | null;
  pilotStatus?: string;
  pilotDays?: number;
  currency?: string;
  ownerEmail?: string | null;
  ownerName?: string | null;
  initialCohortName?: string;
  requestId?: string | null;
  issueSandboxKey?: boolean;
  defaultAssessment?: any;
  websiteUrl?: string | null;
  country?: string | null;
  expectedLearners?: string | null;
  onboardingSource: "FOUNDER_PROVISIONED" | "SELF_SERVICE";
  auditAction: "PARTNER_STUDIO_PROVISIONED" | "ORG_SELF_REGISTERED";
  wizardState?: Record<string, any>;
}) {
  const { sql, baseAppUrl, actorUserId, name } = params;
  const tpl = getBlueprintByKey(params.templateKey);
  const rawSlug = slugifySafe(params.slug || name) || `partner-${Date.now().toString(36)}`;
  const organizationType = String(params.organizationType || tpl.organizationType);
  const partnerTier = String(params.partnerTier || tpl.partnerTier);
  const commercialModel = String(params.commercialModel || tpl.commercialModel);
  const plan = String(params.plan || tpl.defaultPlan);
  const monthlyInterviewLimit = Math.max(1, Math.min(50000, Number(params.monthlyInterviewLimit || tpl.monthlyInterviewLimit)));
  const apiKeyMonthlyQuota = Math.max(10, Math.min(200000, Number(params.apiKeyMonthlyQuota || monthlyInterviewLimit * 3)));
  const privacyRetentionDays = Math.max(30, Math.min(1825, Number(params.privacyRetentionDays || tpl.privacyRetentionDays)));
  const enabledFeatures =
    Array.isArray(params.enabledFeatures) && params.enabledFeatures.length > 0
      ? params.enabledFeatures
      : tpl.enabledFeatures;
  const primaryColor = /^#[0-9a-fA-F]{3,8}$/.test(String(params.primaryColor || "")) ? String(params.primaryColor) : tpl.primaryColor;
  const secondaryColor = /^#[0-9a-fA-F]{3,8}$/.test(String(params.secondaryColor || "")) ? String(params.secondaryColor) : tpl.secondaryColor;
  const aiInterviewerName = String(params.aiInterviewerName || tpl.aiInterviewerName).trim();
  const displayName = String(params.displayName || name).trim();
  const welcomeMessage = String(params.welcomeMessage || tpl.welcomeMessage).trim();
  const pilotStatus = String(params.pilotStatus || (commercialModel === "MODEL_A_PILOT" ? "PILOT_ACTIVE" : "NONE"));
  const pilotDays = Math.max(7, Math.min(365, Number(params.pilotDays || 14)));
  const pilotEndsAt = pilotStatus === "PILOT_ACTIVE" ? new Date(Date.now() + pilotDays * 86400_000).toISOString() : null;

  const assessmentInput = params.defaultAssessment || tpl.defaultAssessment;
  const economics = computeIllustrativePartnerEconomics({
    monthlyAssessments: monthlyInterviewLimit,
    avgDurationMinutes: Number(assessmentInput.durationMinutes || tpl.defaultAssessment.durationMinutes),
    commercialModel: commercialModel as any,
    currency: params.currency === "USD" ? "USD" : "INR",
  });

  const existingBySlug = (await sql(`SELECT "id", "slug" FROM "Organization" WHERE "slug" = $1 LIMIT 1`, [rawSlug])) as Array<Record<string, any>>;
  const finalSlug = existingBySlug.length === 0 ? rawSlug : `${rawSlug}-${Math.random().toString(36).slice(2, 6)}`;
  const orgId = generateId("org");
  const partnerConfig = {
    templateKey: tpl.key,
    customDomainStatus: params.customDomain ? "DNS_PENDING_VERIFICATION" : "SUBPATH_ACTIVE",
    supportEmail: String(params.ownerEmail || "").trim().toLowerCase() || null,
    onboardingSource: params.onboardingSource,
    wizardVersion: 2,
  };

  try {
    await sql(
      `INSERT INTO "Organization" (
        "id", "name", "slug", "plan", "organizationType", "status",
        "displayName", "logoUrl", "primaryColor", "secondaryColor",
        "aiInterviewerName", "welcomeMessage", "customDomain",
        "enabledFeaturesJson", "monthlyInterviewLimit",
        "partnerTier", "commercialModel", "pilotStatus", "pilotEndsAt",
        "privacyRetentionDays", "configTemplateKey", "partnerConfigJson",
        "websiteUrl", "country", "expectedLearners", "onboardingSource",
        "approvedByUserId", "approvedAt"
      ) VALUES (
        $1, $2, $3, $4, $5, 'ACTIVE',
        $6, $7, $8, $9,
        $10, $11, $12,
        $13, $14,
        $15, $16, $17, $18::timestamptz,
        $19, $20, $21,
        $22, $23, $24, $25,
        $26, NOW()
      )`,
      [
        orgId,
        name,
        finalSlug,
        plan,
        organizationType,
        displayName,
        params.logoUrl?.trim() || null,
        primaryColor,
        secondaryColor,
        aiInterviewerName,
        welcomeMessage,
        params.customDomain?.trim() || null,
        JSON.stringify(enabledFeatures),
        monthlyInterviewLimit,
        partnerTier,
        commercialModel,
        pilotStatus,
        pilotEndsAt,
        privacyRetentionDays,
        tpl.key,
        JSON.stringify(partnerConfig),
        params.websiteUrl || null,
        params.country || null,
        params.expectedLearners || null,
        params.onboardingSource,
        actorUserId,
      ]
    );
  } catch (err) {
    // Graceful fallback if newly added columns have not yet migrated in an offline env
    if (!isSchemaMissing(err)) throw err;
    await sql(
      `INSERT INTO "Organization" (
        "id", "name", "slug", "plan", "organizationType", "status",
        "displayName", "logoUrl", "primaryColor", "secondaryColor",
        "aiInterviewerName", "welcomeMessage", "customDomain",
        "enabledFeaturesJson", "monthlyInterviewLimit",
        "partnerTier", "commercialModel", "pilotStatus", "pilotEndsAt",
        "privacyRetentionDays", "configTemplateKey", "partnerConfigJson",
        "approvedByUserId", "approvedAt"
      ) VALUES (
        $1, $2, $3, $4, $5, 'ACTIVE',
        $6, $7, $8, $9,
        $10, $11, $12,
        $13, $14,
        $15, $16, $17, $18::timestamptz,
        $19, $20, $21,
        $22, NOW()
      )`,
      [
        orgId, name, finalSlug, plan, organizationType, displayName, params.logoUrl?.trim() || null,
        primaryColor, secondaryColor, aiInterviewerName, welcomeMessage, params.customDomain?.trim() || null,
        JSON.stringify(enabledFeatures), monthlyInterviewLimit, partnerTier, commercialModel, pilotStatus, pilotEndsAt,
        privacyRetentionDays, tpl.key, JSON.stringify(partnerConfig), actorUserId,
      ]
    );
  }

  const ownerEmail = String(params.ownerEmail || "").trim().toLowerCase();
  let inviteTokenOnce: string | null = null;
  if (ownerEmail) {
    const foundUser = (await sql(`SELECT "id" FROM "User" WHERE LOWER("email") = $1 LIMIT 1`, [ownerEmail])) as Array<{ id: string }>;
    if (foundUser[0]?.id) {
      await sql(
        `INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "invitedByUserId", "updatedAt")
         VALUES ($1, $2, $3, 'ORG_OWNER', 'ACTIVE', $4, NOW())
         ON CONFLICT ("orgId", "userId") DO UPDATE SET "orgRole" = 'ORG_OWNER', "status" = 'ACTIVE', "updatedAt" = NOW()`,
        [generateId("omb"), orgId, foundUser[0].id, actorUserId]
      );
    } else {
      inviteTokenOnce = generateOpaqueSecret("oinv_", 16);
      const tokenHash = await sha256Hex(inviteTokenOnce);
      await sql(
        `INSERT INTO "OrganizationInvitation" (
          "id", "orgId", "email", "orgRole", "tokenHash", "invitedByUserId", "expiresAt", "cohortGroup"
        ) VALUES ($1, $2, $3, 'ORG_OWNER', $4, $5, NOW() + INTERVAL '14 days', 'Partner Admin')`,
        [generateId("inv"), orgId, ownerEmail, tokenHash, actorUserId]
      );
    }
  }

  const assessId = generateId("asmt");
  const assessSlug = slugifySafe(assessmentInput.title || "default-assessment") || "default-assessment";
  await sql(
    `INSERT INTO "AssessmentTemplate" (
      "id", "orgId", "slug", "title", "roleTitle", "category", "mode", "difficulty",
      "durationMinutes", "passingThreshold", "rubricJson", "questionsJson",
      "codingChallengesJson", "systemDesignPromptJson", "proctoringMode", "status",
      "version", "isPublicPortalListed", "createdByUserId"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'ACTIVE', 1, true, $16)`,
    [
      assessId,
      orgId,
      assessSlug,
      String(assessmentInput.title || tpl.defaultAssessment.title),
      String(assessmentInput.roleTitle || tpl.defaultAssessment.roleTitle),
      String(assessmentInput.category || tpl.defaultAssessment.category),
      String(assessmentInput.mode || tpl.defaultAssessment.mode),
      String(assessmentInput.difficulty || tpl.defaultAssessment.difficulty),
      Math.max(10, Math.min(120, Number(assessmentInput.durationMinutes || 30))),
      Math.max(30, Math.min(95, Number(assessmentInput.passingThreshold || 65))),
      JSON.stringify(assessmentInput.rubricWeights || tpl.defaultAssessment.rubricWeights),
      JSON.stringify(assessmentInput.questions || tpl.defaultAssessment.questions),
      JSON.stringify(assessmentInput.codingChallenges || tpl.defaultAssessment.codingChallenges || []),
      JSON.stringify(assessmentInput.systemDesignPrompt || tpl.defaultAssessment.systemDesignPrompt || {}),
      String(assessmentInput.proctoringMode || tpl.defaultAssessment.proctoringMode || "STANDARD"),
      actorUserId,
    ]
  );

  const cohortId = generateId("chrt");
  const cohortName = String(params.initialCohortName || tpl.defaultCohortName).trim();
  const cohortCode = slugifySafe(cohortName).toUpperCase().replace(/-/g, "_") || "COHORT_1";
  await sql(
    `INSERT INTO "PartnerCohort" ("id", "orgId", "name", "code", "assessmentTemplateId", "status", "createdByUserId")
     VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6)`,
    [cohortId, orgId, cohortName, cohortCode, assessId, actorUserId]
  );

  await sql(
    `INSERT INTO "OrganizationProvisioningBlueprint" (
      "id", "orgId", "requestId", "templateKey", "wizardStateJson", "commercialAgreementJson", "provisionedByUserId"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      generateId("opb"),
      orgId,
      params.requestId ? String(params.requestId) : null,
      tpl.key,
      JSON.stringify(params.wizardState || { onboardingSource: params.onboardingSource }),
      JSON.stringify({ commercialModel, plan, monthlyInterviewLimit, illustrativeEconomics: economics }),
      actorUserId,
    ]
  );

  let sandboxApiKeyOnce: string | null = null;
  let sandboxKeyPrefix: string | null = null;
  if (params.issueSandboxKey !== false) {
    sandboxApiKeyOnce = generateOpaqueSecret("vyk_test_", 24);
    sandboxKeyPrefix = sandboxApiKeyOnce.slice(0, 16);
    const keyHash = await sha256Hex(sandboxApiKeyOnce);
    await sql(
      `INSERT INTO "PartnerApiKey" (
        "id", "orgId", "name", "environment", "keyPrefix", "keyHash", "scopesJson", "status", "monthlyQuota", "createdByUserId"
      ) VALUES ($1, $2, $3, 'SANDBOX', $4, $5, $6, 'ACTIVE', $7, $8)`,
      [
        generateId("pak"),
        orgId,
        `${displayName} Sandbox Key`,
        sandboxKeyPrefix,
        keyHash,
        JSON.stringify(tpl.apiScopes),
        apiKeyMonthlyQuota,
        actorUserId,
      ]
    );
  }

  await sql(
    `INSERT INTO "BillingAgreement" ("id", "orgId", "provider", "billingMode", "currency", "status", "notes")
     VALUES ($1, $2, 'MANUAL_AGREEMENT', $3, $4, 'ACTIVE', $5)
     ON CONFLICT DO NOTHING`,
    [
      generateId("bag"),
      orgId,
      commercialModel,
      params.currency === "USD" ? "USD" : "INR",
      `Provisioned via ${params.onboardingSource} (${commercialModel})`,
    ]
  ).catch(() => {});

  const portalUrl = `${baseAppUrl}/p/${finalSlug}`;
  const draft = buildPartnerEmailDraft({
    templateKey: "ONBOARDING_WELCOME",
    partnerName: displayName,
    contactName: params.ownerName || null,
    portalUrl,
    developerDocsUrl: `${baseAppUrl}/developers`,
    pilotEndDateIso: pilotEndsAt,
  });
  await sql(
    `INSERT INTO "PartnerEmailDraftTemplate" ("id", "orgId", "templateKey", "subject", "bodyMarkdown", "stage", "status", "updatedByUserId")
     VALUES ($1, $2, $3, $4, $5, 'ONBOARDING', 'DRAFT', $6)`,
    [generateId("ped"), orgId, draft.templateKey, draft.subject, draft.bodyMarkdown, actorUserId]
  );

  if (params.requestId) {
    await sql(
      `UPDATE "OrganizationRequest" SET "status" = 'APPROVED', "reviewedByUserId" = $2, "reviewedAt" = NOW(), "provisionedOrgId" = $3, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [String(params.requestId), actorUserId, orgId]
    ).catch(() => {});
  }

  await sql(
    `INSERT INTO "AdminAuditLog" ("id", "adminUserId", "adminEmail", "action", "targetType", "targetId", "metadata")
     VALUES ($1, $2, $3, $4, 'ORGANIZATION', $5, $6)`,
    [
      generateId("aal"),
      actorUserId,
      params.actorEmail,
      params.auditAction,
      orgId,
      JSON.stringify({ onboardingSource: params.onboardingSource, displayName, slug: finalSlug, template: tpl.key, plan, monthlyInterviewLimit }),
    ]
  ).catch(() => {});

  return {
    organization: {
      id: orgId,
      name,
      displayName,
      slug: finalSlug,
      status: "ACTIVE",
      plan,
      onboardingSource: params.onboardingSource,
      partnerTier,
      commercialModel,
      pilotStatus,
      pilotEndsAt,
      monthlyInterviewLimit,
      apiKeyMonthlyQuota,
      portalUrl,
    },
    assessmentTemplateId: assessId,
    cohortId,
    sandboxApiKeyOnce,
    sandboxKeyPrefix,
    ownerInviteUrl: inviteTokenOnce ? `${baseAppUrl}/org?invite=${encodeURIComponent(inviteTokenOnce)}` : null,
    emailDraft: draft,
    economics,
  };
}

export async function handleAdminPartnerStudioProvisionPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const name = String(body.organizationName || body.name || "").trim();
  if (!name || name.length < 2) {
    return jsonResponse({ error: "Organization name is required (at least 2 characters)." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const tpl = getBlueprintByKey(body.templateKey);
  const rawSlug = slugifySafe(body.slug || name) || `partner-${Date.now().toString(36)}`;
  const baseAppUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");

  if (body.requestId) {
    const existingReq = (await sql(
      `SELECT r."provisionedOrgId", o."slug", o."name", o."status"
       FROM "OrganizationRequest" r
       LEFT JOIN "Organization" o ON o."id" = r."provisionedOrgId"
       WHERE r."id" = $1 LIMIT 1`,
      [String(body.requestId)]
    )) as Array<Record<string, any>>;
    if (existingReq[0]?.provisionedOrgId) {
      return jsonResponse(
        {
          idempotentReplay: true,
          organization: {
            id: existingReq[0].provisionedOrgId,
            slug: existingReq[0].slug,
            name: existingReq[0].name,
            status: existingReq[0].status,
            portalUrl: `${baseAppUrl}/p/${existingReq[0].slug}`,
          },
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  if (body.previewOnly) {
    const existingBySlug = (await sql(`SELECT "id", "slug" FROM "Organization" WHERE "slug" = $1 LIMIT 1`, [rawSlug])) as Array<Record<string, any>>;
    const resolvedSlug = existingBySlug.length === 0 ? rawSlug : `${rawSlug}-${Date.now().toString(36).slice(-4)}`;
    return jsonResponse(
      {
        previewOnly: true,
        slugAvailable: existingBySlug.length === 0,
        resolvedSlug,
        portalUrl: `${baseAppUrl}/p/${resolvedSlug}`,
        template: tpl.name,
        enabledFeatures: Array.isArray(body.enabledFeatures) && body.enabledFeatures.length > 0 ? body.enabledFeatures : tpl.enabledFeatures,
        commercialModel: String(body.commercialModel || tpl.commercialModel),
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const provisioned = await provisionOrganizationWorkspace({
    sql,
    baseAppUrl,
    actorUserId: session.userId,
    actorEmail: session.email,
    name,
    slug: body.slug,
    templateKey: body.templateKey,
    organizationType: body.organizationType,
    partnerTier: body.partnerTier,
    commercialModel: body.commercialModel,
    plan: body.plan,
    monthlyInterviewLimit: body.monthlyInterviewLimit,
    privacyRetentionDays: body.privacyRetentionDays,
    enabledFeatures: body.enabledFeatures,
    displayName: body.displayName,
    logoUrl: body.logoUrl,
    primaryColor: body.primaryColor,
    secondaryColor: body.secondaryColor,
    aiInterviewerName: body.aiInterviewerName,
    welcomeMessage: body.welcomeMessage,
    customDomain: body.customDomain,
    pilotStatus: body.pilotStatus,
    pilotDays: body.pilotDays,
    currency: body.currency,
    ownerEmail: body.ownerEmail,
    ownerName: body.ownerName,
    initialCohortName: body.initialCohortName,
    requestId: body.requestId,
    issueSandboxKey: body.issueSandboxKey,
    defaultAssessment: body.defaultAssessment,
    onboardingSource: "FOUNDER_PROVISIONED",
    auditAction: "PARTNER_STUDIO_PROVISIONED",
    wizardState: body,
  });

  return jsonResponse(provisioned, 201, PRIVATE_NO_STORE_HEADERS);
}

/**
 * GET /api/org/self-register
 * Publicly exposes configurable free onboarding limits plus optional authenticated user org summary.
 */
export async function handleOrgSelfRegisterConfigGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const freePlan = await loadSelfServiceFreePlan(sql);
  const session = await verifyEdgeSession(req, env, ctx);
  let userSummary: Record<string, any> | null = null;
  if (session) {
    const memberships = (await sql(
      `SELECT m."orgId", m."orgRole", o."name", o."slug", o."plan", o."status", o."onboardingSource"
       FROM "OrganizationMember" m
       JOIN "Organization" o ON o."id" = m."orgId"
       WHERE m."userId" = $1 AND m."status" = 'ACTIVE'
       ORDER BY m."joinedAt" DESC`,
      [session.userId]
    ).catch(() => [])) as Array<Record<string, any>>;

    userSummary = {
      userId: session.userId,
      email: session.email,
      name: session.name,
      emailVerified: Boolean(session.emailVerified),
      organizations: memberships,
      adminOrg: memberships.find((m) => m.status === "ACTIVE" && ["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER"].includes(String(m.orgRole || ""))) || null,
    };
  }

  return jsonResponse({ freePlan, userSummary }, 200, PRIVATE_NO_STORE_HEADERS);
}

/**
 * POST /api/org/self-register
 * Automated, zero-wait self-service B2B organization provisioning with verified email,
 * rate limiting, duplicate protection, free starter quota caps, and instant Sandbox API credentials.
 */
export async function handleOrgSelfRegisterPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse(
      { error: "Please verify your work email before creating an organization.", code: "AUTH_REQUIRED" },
      401,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const userRows = (await sql(
    `SELECT "id", "email", "name", "role", "emailVerified", "trustState" FROM "User" WHERE "id" = $1 LIMIT 1`,
    [session.userId]
  )) as Array<Record<string, any>>;
  const dbUser = userRows[0];
  const isVerified = Boolean(dbUser?.emailVerified) || ["EMAIL_VERIFIED", "TRUSTED_ACTIVE"].includes(String(dbUser?.trustState || ""));
  if (!dbUser || !isVerified) {
    return jsonResponse(
      { error: "Email verification is required prior to automatic organization provisioning.", code: "EMAIL_VERIFICATION_REQUIRED" },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const isFounder = isFounderActor(session);
  const freePlan = await loadSelfServiceFreePlan(sql);
  const clientIp = getClientIp(req);
  if (!isFounder) {
    const ipOk = await consumeRateLimit(sql, `org_self_reg:ip:${clientIp}`, 15, 3600);
    const userOk = await consumeRateLimit(sql, `org_self_reg:user:${session.userId}`, freePlan.registrationRateLimitPerHour, 3600);
    if (!ipOk || !userOk) {
      return jsonResponse(
        { error: "Organization registration rate limit reached. Please try again later.", code: "REGISTRATION_RATE_LIMITED" },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const organizationName = String(body.organizationName || "").trim();
  const adminName = String(body.adminName || dbUser.name || "").trim();
  const country = String(body.country || "").trim().slice(0, 80);
  const expectedLearners = String(body.expectedLearners || "1-25").trim().slice(0, 60);

  if (organizationName.length < 2 || organizationName.length > 100) {
    return jsonResponse({ error: "Organization name must be between 2 and 100 characters." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  if (adminName.length < 2 || adminName.length > 80) {
    return jsonResponse({ error: "Administrator name is required (2–80 characters)." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const siteCheck = normalizeOptionalWebsiteUrl(body.websiteUrl);
  if (!siteCheck.valid) {
    return jsonResponse({ error: siteCheck.error }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  // Duplicate organization & abuse cap checks
  const existingOwned = (await sql(
    `SELECT o."id", o."name", o."slug", o."status"
     FROM "OrganizationMember" m
     JOIN "Organization" o ON o."id" = m."orgId"
     WHERE m."userId" = $1 AND m."orgRole" = 'ORG_OWNER'`,
    [session.userId]
  )) as Array<Record<string, any>>;

  const sameNameMatch = existingOwned.find((o) => String(o.name || "").trim().toLowerCase() === organizationName.toLowerCase());
  if (sameNameMatch) {
    return jsonResponse(
      {
        error: `You already created an organization named "${sameNameMatch.name}" (/p/${sameNameMatch.slug}). Open your Organization Workspace directly.`,
        code: "DUPLICATE_ORGANIZATION",
        existingOrganization: sameNameMatch,
      },
      409,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (existingOwned.length >= 3 && !isFounderActor(session)) {
    return jsonResponse(
      {
        error: "Self-service accounts may create up to 3 free organizations. Contact sales if you operate a multi-brand reseller network.",
        code: "SELF_SERVICE_ORG_LIMIT_REACHED",
      },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const templateKey = resolveBlueprintKeyForOrgCategory(body.organizationType);
  const blueprint = getBlueprintByKey(templateKey);
  const requestedServices = Array.isArray(body.requiredServices) && body.requiredServices.length > 0
    ? parseEnabledFeatures(body.requiredServices).filter((f) => isFounder || freePlan.defaultEnabledFeatures.includes(f) || f === "CUSTOM_BRANDING")
    : freePlan.defaultEnabledFeatures;
  const enabledFeatures = requestedServices.length > 0 ? requestedServices : freePlan.defaultEnabledFeatures;

  const baseAppUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  const provisioned = await provisionOrganizationWorkspace({
    sql,
    baseAppUrl,
    actorUserId: session.userId,
    actorEmail: session.email,
    name: organizationName,
    slug: body.requestedSlug,
    templateKey,
    organizationType: blueprint.organizationType,
    partnerTier: blueprint.partnerTier,
    commercialModel: "MODEL_A_PILOT",
    plan: "FREE",
    monthlyInterviewLimit: freePlan.monthlyInterviewLimit,
    apiKeyMonthlyQuota: freePlan.apiKeyMonthlyQuota,
    enabledFeatures,
    displayName: body.displayName || organizationName,
    logoUrl: body.logoUrl,
    primaryColor: body.primaryColor,
    secondaryColor: body.secondaryColor,
    welcomeMessage: body.welcomeMessage,
    pilotStatus: "PILOT_ACTIVE",
    pilotDays: freePlan.freeAccessDays,
    currency: country.toLowerCase().includes("india") || country === "IN" ? "INR" : "USD",
    ownerEmail: dbUser.email,
    ownerName: adminName,
    issueSandboxKey: true,
    websiteUrl: siteCheck.value,
    country: country || null,
    expectedLearners,
    onboardingSource: "SELF_SERVICE",
    auditAction: "ORG_SELF_REGISTERED",
    wizardState: {
      adminName,
      country,
      expectedLearners,
      websiteUrl: siteCheck.value,
      requiredServices: enabledFeatures,
    },
  });

  // Bind caller's User record to their newly created Organization & refresh session cookie immediately
  await sql(
    `UPDATE "User" SET "orgId" = $2, "name" = COALESCE(NULLIF("name", ''), $3), "updatedAt" = NOW() WHERE "id" = $1`,
    [session.userId, provisioned.organization.id, adminName]
  ).catch(() => {});

  const authSecret = getAuthSecret(env);
  let sessionCookieHeader: string | null = null;
  if (authSecret) {
    const issued = await issueEdgeSessionForUser({
      req,
      sql,
      authSecret,
      user: {
        id: session.userId,
        email: dbUser.email,
        name: adminName || dbUser.name,
        role: String(dbUser.role || "CANDIDATE"),
        orgId: provisioned.organization.id,
        emailVerified: dbUser.emailVerified,
      },
      clientIp,
      userAgent: (req.headers.get("user-agent") || "").slice(0, 250),
    });
    sessionCookieHeader = issued.cookieHeader;
  }

  const headers: Record<string, string> = { ...PRIVATE_NO_STORE_HEADERS };
  if (sessionCookieHeader) {
    headers["Set-Cookie"] = sessionCookieHeader;
  }

  return jsonResponse(
    {
      ...provisioned,
      freePlanApplied: {
        planName: freePlan.planName,
        monthlyInterviewLimit: freePlan.monthlyInterviewLimit,
        apiKeyMonthlyQuota: freePlan.apiKeyMonthlyQuota,
        maxCohorts: freePlan.maxCohorts,
        maxAssessmentTemplates: freePlan.maxAssessmentTemplates,
        maxWebhooks: freePlan.maxWebhooks,
        freeAccessDays: freePlan.freeAccessDays,
      },
    },
    201,
    headers
  );
}

export async function handleAdminPartnerStudioTemplatesPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as {
    key?: string;
    name?: string;
    category?: string;
    description?: string;
    config?: Record<string, any>;
    cloneFromKey?: string;
  };

  let configObj = body.config;
  if (!configObj && body.cloneFromKey) {
    configObj = getBlueprintByKey(body.cloneFromKey);
  }
  if (!body.name?.trim() && !body.key?.trim()) {
    return jsonResponse({ error: "Template name or key is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const key = (body.key?.trim() || slugifySafe(body.name || "custom")).toUpperCase().replace(/-/g, "_");
  const existing = (await sql(`SELECT * FROM "PartnerConfigTemplate" WHERE "key" = $1 LIMIT 1`, [key])) as Array<Record<string, any>>;
  if (existing[0]) {
    const nextVersion = Number(existing[0].version || 1) + 1;
    const merged = { ...parseJsonSafe(existing[0].configJson, {}), ...(configObj || {}), version: nextVersion };
    await sql(
      `UPDATE "PartnerConfigTemplate"
       SET "name" = COALESCE($2, "name"), "category" = COALESCE($3, "category"),
           "description" = COALESCE($4, "description"), "configJson" = $5,
           "version" = $6, "updatedAt" = NOW()
       WHERE "key" = $1`,
      [key, body.name?.trim() || null, body.category?.trim() || null, body.description?.trim() || null, JSON.stringify(merged), nextVersion]
    );
    return jsonResponse({ updated: true, key, version: nextVersion, config: merged }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const newId = generateId("ptpl");
  await sql(
    `INSERT INTO "PartnerConfigTemplate" ("id", "key", "name", "category", "version", "isBuiltIn", "description", "configJson", "createdByUserId")
     VALUES ($1, $2, $3, $4, 1, false, $5, $6, $7)`,
    [newId, key, body.name?.trim() || key, body.category?.trim() || "Custom", body.description?.trim() || "", JSON.stringify(configObj || {}), session.userId]
  );
  return jsonResponse({ created: true, id: newId, key, version: 1 }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handleAdminPartnerStudioLifecyclePatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as {
    orgId?: string;
    status?: "ACTIVE" | "SUSPENDED" | "REJECTED";
    pilotStatus?: string;
    commercialModel?: string;
    monthlyInterviewLimit?: number;
    privacyRetentionDays?: number;
    lifecycleReason?: string;
    extendPilotDays?: number;
  };
  if (!body.orgId) {
    return jsonResponse({ error: "orgId is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sets: string[] = [`"updatedAt" = NOW()`];
  const vals: unknown[] = [body.orgId];
  const pushParam = (col: string, val: unknown, cast = "") => {
    vals.push(val);
    sets.push(`"${col}" = $${vals.length}${cast}`);
  };

  if (body.status && ["ACTIVE", "SUSPENDED", "REJECTED"].includes(body.status)) {
    pushParam("status", body.status);
  }
  if (body.pilotStatus) pushParam("pilotStatus", body.pilotStatus);
  if (body.commercialModel) pushParam("commercialModel", body.commercialModel);
  if (Number.isFinite(Number(body.monthlyInterviewLimit))) {
    pushParam("monthlyInterviewLimit", Math.max(5, Math.min(100000, Number(body.monthlyInterviewLimit))));
  }
  if (Number.isFinite(Number(body.privacyRetentionDays))) {
    pushParam("privacyRetentionDays", Math.max(30, Math.min(1825, Number(body.privacyRetentionDays))));
  }
  if (body.lifecycleReason !== undefined) {
    pushParam("lifecycleReason", String(body.lifecycleReason || ""));
  }
  if (Number.isFinite(Number(body.extendPilotDays)) && Number(body.extendPilotDays) > 0) {
    const newEnd = new Date(Date.now() + Number(body.extendPilotDays) * 86400_000).toISOString();
    pushParam("pilotEndsAt", newEnd, "::timestamptz");
  }

  const updated = (await sql(
    `UPDATE "Organization" SET ${sets.join(", ")} WHERE "id" = $1 RETURNING "id", "slug", "status", "pilotStatus", "commercialModel", "monthlyInterviewLimit", "pilotEndsAt"`,
    vals
  )) as Array<Record<string, any>>;

  if (!updated[0]) {
    return jsonResponse({ error: "Organization not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  await sql(
    `INSERT INTO "AdminAuditLog" ("id", "adminUserId", "adminEmail", "action", "targetType", "targetId", "metadata")
     VALUES ($1, $2, $3, 'PARTNER_LIFECYCLE_UPDATED', 'ORGANIZATION', $4, $5)`,
    [generateId("aal"), session.userId, session.email, body.orgId, JSON.stringify({ status: updated[0].status, pilotStatus: updated[0].pilotStatus, reason: body.lifecycleReason || null })]
  ).catch(() => {});

  return jsonResponse({ organization: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleAdminPartnerStudioEmailDraftsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as {
    orgId?: string;
    templateKey?: "ONBOARDING_WELCOME" | "PILOT_MIDPOINT_REVIEW" | "API_INTEGRATION_KICKOFF";
    partnerName?: string;
    contactName?: string;
    portalSlug?: string;
    subject?: string;
    bodyMarkdown?: string;
  };
  const baseAppUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  const generated = buildPartnerEmailDraft({
    templateKey: body.templateKey || "ONBOARDING_WELCOME",
    partnerName: body.partnerName?.trim() || "Partner Organization",
    contactName: body.contactName || null,
    portalUrl: `${baseAppUrl}/p/${body.portalSlug || "your-org"}`,
    developerDocsUrl: `${baseAppUrl}/developers`,
  });

  const draftId = generateId("ped");
  const subject = body.subject?.trim() || generated.subject;
  const bodyMarkdown = body.bodyMarkdown?.trim() || generated.bodyMarkdown;
  await sql(
    `INSERT INTO "PartnerEmailDraftTemplate" ("id", "orgId", "templateKey", "subject", "bodyMarkdown", "stage", "status", "updatedByUserId")
     VALUES ($1, $2, $3, $4, $5, $6, 'DRAFT', $7)`,
    [draftId, body.orgId || null, generated.templateKey, subject, bodyMarkdown, generated.templateKey, session.userId]
  );

  return jsonResponse({ draft: { id: draftId, templateKey: generated.templateKey, subject, bodyMarkdown, status: "DRAFT" } }, 201, PRIVATE_NO_STORE_HEADERS);
}

// =============================================================================
// 2. PARTNER PORTAL WORKSPACE (`/api/org/partner-studio*`)
// =============================================================================

export async function requireOrgStaffSession(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  allowedRoles = new Set(["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER"])
): Promise<
  | { error: Response; sql?: never; org?: never; session?: never }
  | { error?: never; session: NonNullable<Awaited<ReturnType<typeof verifyEdgeSession>>>; sql: NonNullable<ReturnType<typeof getSql>>; org: Record<string, any>; orgRole: string }
> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return { error: jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS) };
  const sql = getSql(env);
  if (!sql) return { error: jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS) };

  const requestedOrgId = new URL(req.url).searchParams.get("orgId") || session.orgId;
  if (!requestedOrgId) {
    return { error: jsonResponse({ error: "Active organization context required." }, 400, PRIVATE_NO_STORE_HEADERS) };
  }

  const orgRows = (await sql(`SELECT * FROM "Organization" WHERE "id" = $1 LIMIT 1`, [requestedOrgId])) as Array<Record<string, any>>;
  const org = orgRows[0];
  if (!org) return { error: jsonResponse({ error: "Organization not found" }, 404, PRIVATE_NO_STORE_HEADERS) };
  if (org.status !== "ACTIVE" && !isFounderActor(session)) {
    return { error: jsonResponse({ error: "Organization is suspended or inactive.", code: "ORGANIZATION_SUSPENDED" }, 403, PRIVATE_NO_STORE_HEADERS) };
  }
  const orgRole = await getOrgMemberRoleSql(sql, requestedOrgId, session.userId);
  if (!allowedRoles.has(String(orgRole || "")) && !isFounderActor(session)) {
    return { error: jsonResponse({ error: "Forbidden: Organization staff permissions required." }, 403, PRIVATE_NO_STORE_HEADERS) };
  }

  return { session, sql, org, orgRole: orgRole || (isFounderActor(session) ? "FOUNDER_OVERRIDE" : "") };
}

export async function handleOrgLaunchPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org } = auth;

  const body = (await req.json().catch(() => ({}))) as {
    learnerEmail?: string;
    learnerName?: string;
    assessmentTemplateId?: string;
    cohortId?: string;
    expiresInMinutes?: number;
  };
  const learnerEmail = String(body.learnerEmail || "").trim().toLowerCase();
  if (!learnerEmail || !learnerEmail.includes("@")) {
    return jsonResponse({ error: "Valid learnerEmail is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.assessmentTemplateId) {
    const tplCheck = (await sql(
      `SELECT "id" FROM "AssessmentTemplate" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
      [body.assessmentTemplateId, org.id]
    )) as Array<{ id: string }>;
    if (!tplCheck[0]) {
      return jsonResponse({ error: "Assessment template not found for this organization." }, 404, PRIVATE_NO_STORE_HEADERS);
    }
  }

  const rawToken = generateOpaqueSecret("vlch_", 24);
  const tokenHash = await sha256Hex(rawToken);
  const expiresMins = Math.max(5, Math.min(10080, Number(body.expiresInMinutes || 1440)));
  const expiresAtIso = new Date(Date.now() + expiresMins * 60_000).toISOString();
  const sessionId = generateId("pas");

  await sql(
    `INSERT INTO "PartnerAssessmentSession" (
      "id", "orgId", "assessmentTemplateId", "cohortId", "learnerEmail", "learnerName",
      "launchTokenHash", "launchExpiresAt", "status", "metadataJson"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, 'INVITED', $9)`,
    [
      sessionId,
      org.id,
      body.assessmentTemplateId || null,
      body.cohortId || null,
      learnerEmail,
      body.learnerName?.trim() || null,
      tokenHash,
      expiresAtIso,
      JSON.stringify({ issuedVia: "ORG_DASHBOARD", environment: "SANDBOX" }),
    ]
  );

  const baseAppUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  const launchUrl = `${baseAppUrl}/p/${org.slug}/launch?token=${encodeURIComponent(rawToken)}`;

  return jsonResponse(
    {
      sessionId,
      orgSlug: org.slug,
      learnerEmail,
      launchUrl,
      expiresAt: expiresAtIso,
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleOrgPartnerStudioGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org } = auth;
  const monthKey = new Date().toISOString().slice(0, 7);

  const [assessments, cohorts, sessions, imports, webhooks, deliveries, apiKeys, usageStats, aiTraceStats] = await Promise.all([
    sql(`SELECT * FROM "AssessmentTemplate" WHERE "orgId" = $1 ORDER BY "updatedAt" DESC`, [org.id]).catch(() => []),
    sql(`SELECT * FROM "PartnerCohort" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`, [org.id]).catch(() => []),
    sql(`SELECT "id", "assessmentTemplateId", "cohortId", "learnerEmail", "learnerName", "status", "score", "gradeLabel", "externalReferenceId", "launchConsumedAt", "launchExpiresAt", "completedAt", "createdAt" FROM "PartnerAssessmentSession" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 50`, [org.id]).catch(() => []),
    sql(`SELECT "id", "cohortId", "filename", "totalRows", "validRows", "duplicateRows", "invalidRows", "status", "createdAt" FROM "PartnerOnboardingImport" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 20`, [org.id]).catch(() => []),
    sql(`SELECT "id", "environment", "url", "eventsJson", "secretHint", "status", "failureCount", "lastDeliveredAt", "createdAt" FROM "PartnerWebhookEndpoint" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`, [org.id]).catch(() => []),
    sql(`SELECT "id", "endpointId", "eventType", "eventId", "httpStatus", "attemptCount", "status", "responseSnippet", "createdAt", "deliveredAt" FROM "PartnerWebhookDelivery" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 25`, [org.id]).catch(() => []),
    sql(`SELECT "id", "name", "environment", "keyPrefix", "scopesJson", "status", "monthlyQuota", "monthlyUsed", "lastUsedAt", "createdAt" FROM "PartnerApiKey" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`, [org.id]).catch(() => []),
    sql(`SELECT * FROM "OrganizationUsageMonthly" WHERE "orgId" = $1 AND "monthKey" = $2 LIMIT 1`, [org.id, monthKey]).catch(() => []),
    sql(`SELECT COUNT(*)::int AS "traceCount", COALESCE(SUM("estimatedCostUsd"), 0)::float8 AS "estCostUsd" FROM "AIExecutionTrace" WHERE "orgId" = $1`, [org.id]).catch(() => []),
  ]);

  const completedSessions = (sessions as Array<Record<string, any>>).filter((s) => s.status === "COMPLETED" && s.score !== null);
  const avgScore = completedSessions.length > 0
    ? Math.round((completedSessions.reduce((a, b) => a + Number(b.score || 0), 0) / completedSessions.length) * 10) / 10
    : null;

  const freePlanConfig = await loadSelfServiceFreePlan(sql);

  return jsonResponse(
    {
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        displayName: org.displayName || org.name,
        status: org.status,
        plan: org.plan,
        onboardingSource: org.onboardingSource || "FOUNDER_PROVISIONED",
        partnerTier: org.partnerTier,
        commercialModel: org.commercialModel,
        pilotStatus: org.pilotStatus,
        pilotEndsAt: org.pilotEndsAt,
        monthlyInterviewLimit: org.monthlyInterviewLimit,
        enabledFeatures: parseEnabledFeatures(org.enabledFeaturesJson),
      },
      freePlanConfig,
      assessments: (assessments as Array<Record<string, any>>).map((a) => ({
        ...a,
        rubric: parseJsonSafe(a.rubricJson, {}),
        questions: parseJsonSafe(a.questionsJson, []),
        codingChallenges: parseJsonSafe(a.codingChallengesJson, []),
        systemDesignPrompt: parseJsonSafe(a.systemDesignPromptJson, {}),
      })),
      cohorts,
      sessions,
      imports,
      webhooks: (webhooks as Array<Record<string, any>>).map((w) => ({
        ...w,
        events: parseJsonSafe(w.eventsJson, []),
      })),
      deliveries,
      apiKeys,
      analytics: {
        monthKey,
        monthlyUsage: usageStats[0] || { interviewsCreated: 0, interviewsCompleted: 0, voiceSeconds: 0 },
        aiTraceCount: Number((aiTraceStats[0] as any)?.traceCount || 0),
        estimatedAiCostUsd: Number((aiTraceStats[0] as any)?.estCostUsd || 0),
        assessmentSessionCount: sessions.length,
        completedSessionCount: completedSessions.length,
        averageScore: avgScore,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleOrgAssessmentsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  if (body.action === "delete" && body.assessmentId) {
    await sql(`DELETE FROM "AssessmentTemplate" WHERE "id" = $1 AND "orgId" = $2`, [String(body.assessmentId), org.id]);
    return jsonResponse({ deleted: true, assessmentId: body.assessmentId }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  let questions = Array.isArray(body.questions) ? body.questions : [];
  if (body.questionsCsv && typeof body.questionsCsv === "string") {
    const importedQs = parseQuestionsCsv(body.questionsCsv);
    questions = [...questions, ...importedQs];
  }

  const title = String(body.title || "").trim();
  if (!title) return jsonResponse({ error: "Assessment title is required." }, 400, PRIVATE_NO_STORE_HEADERS);

  if (body.assessmentId) {
    const existing = (await sql(`SELECT "version" FROM "AssessmentTemplate" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`, [String(body.assessmentId), org.id])) as Array<{ version: number }>;
    if (!existing[0]) return jsonResponse({ error: "Assessment template not found" }, 404, PRIVATE_NO_STORE_HEADERS);
    const nextVersion = Number(existing[0].version || 1) + 1;
    await sql(
      `UPDATE "AssessmentTemplate"
       SET "title" = $3, "roleTitle" = $4, "category" = $5, "mode" = $6, "difficulty" = $7,
           "durationMinutes" = $8, "passingThreshold" = $9, "rubricJson" = $10,
           "questionsJson" = $11, "codingChallengesJson" = $12, "systemDesignPromptJson" = $13,
           "proctoringMode" = $14, "status" = $15, "isPublicPortalListed" = $16,
           "version" = $17, "updatedAt" = NOW()
       WHERE "id" = $1 AND "orgId" = $2`,
      [
        String(body.assessmentId),
        org.id,
        title,
        String(body.roleTitle || "Software Engineer"),
        String(body.category || "TECHNICAL_INTERVIEW"),
        String(body.mode || "MIXED"),
        String(body.difficulty || "MID_LEVEL"),
        Math.max(10, Math.min(120, Number(body.durationMinutes || 30))),
        Math.max(20, Math.min(95, Number(body.passingThreshold || 65))),
        JSON.stringify(body.rubric || { technicalDepth: 40, problemSolving: 35, communication: 25 }),
        JSON.stringify(questions),
        JSON.stringify(Array.isArray(body.codingChallenges) ? body.codingChallenges : []),
        JSON.stringify(body.systemDesignPrompt || {}),
        String(body.proctoringMode || "STANDARD"),
        String(body.status || "ACTIVE"),
        body.isPublicPortalListed !== false,
        nextVersion,
      ]
    );
    return jsonResponse({ updated: true, assessmentId: body.assessmentId, version: nextVersion }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const id = generateId("asmt");
  if (String(org.plan || "").toUpperCase() === "FREE" && !isFounderActor(session)) {
    const freePlan = await loadSelfServiceFreePlan(sql);
    const activeCountRows = (await sql(
      `SELECT COUNT(*)::int AS cnt FROM "AssessmentTemplate" WHERE "orgId" = $1 AND "status" = 'ACTIVE'`,
      [org.id]
    ).catch(() => [])) as Array<{ cnt: number }>;
    if (Number(activeCountRows[0]?.cnt || 0) >= freePlan.maxAssessmentTemplates) {
      return jsonResponse(
        {
          error: `Free onboarding plan allows up to ${freePlan.maxAssessmentTemplates} active assessment templates. Delete or edit an existing template, or request an upgrade.`,
          code: "FREE_PLAN_TEMPLATE_LIMIT_REACHED",
        },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }
  const slug = `${slugifySafe(title) || "assessment"}-${Math.random().toString(36).slice(2, 6)}`;
  await sql(
    `INSERT INTO "AssessmentTemplate" (
      "id", "orgId", "slug", "title", "roleTitle", "category", "mode", "difficulty",
      "durationMinutes", "passingThreshold", "rubricJson", "questionsJson",
      "codingChallengesJson", "systemDesignPromptJson", "proctoringMode", "status",
      "version", "isPublicPortalListed", "createdByUserId"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'ACTIVE', 1, $16, $17)`,
    [
      id,
      org.id,
      slug,
      title,
      String(body.roleTitle || "Software Engineer"),
      String(body.category || "TECHNICAL_INTERVIEW"),
      String(body.mode || "MIXED"),
      String(body.difficulty || "MID_LEVEL"),
      Math.max(10, Math.min(120, Number(body.durationMinutes || 30))),
      Math.max(20, Math.min(95, Number(body.passingThreshold || 65))),
      JSON.stringify(body.rubric || { technicalDepth: 40, problemSolving: 35, communication: 25 }),
      JSON.stringify(questions),
      JSON.stringify(Array.isArray(body.codingChallenges) ? body.codingChallenges : []),
      JSON.stringify(body.systemDesignPrompt || {}),
      String(body.proctoringMode || "STANDARD"),
      body.isPublicPortalListed !== false,
      session.userId,
    ]
  );

  return jsonResponse({ created: true, assessment: { id, slug, title, version: 1, questionsCount: questions.length } }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgCohortsAndCsvPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  subroute: "cohorts" | "learners-import"
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, any>;

  if (subroute === "cohorts") {
    const name = String(body.name || "").trim();
    if (!name) return jsonResponse({ error: "Cohort name is required." }, 400, PRIVATE_NO_STORE_HEADERS);
    const code = (slugifySafe(body.code || name) || "COHORT").toUpperCase().replace(/-/g, "_");
    if (String(org.plan || "").toUpperCase() === "FREE" && !isFounderActor(session)) {
      const existingCohort = (await sql(`SELECT "id" FROM "PartnerCohort" WHERE "orgId" = $1 AND "code" = $2 LIMIT 1`, [org.id, code])) as Array<{ id: string }>;
      if (!existingCohort[0]) {
        const freePlan = await loadSelfServiceFreePlan(sql);
        const cohortCount = (await sql(`SELECT COUNT(*)::int AS cnt FROM "PartnerCohort" WHERE "orgId" = $1`, [org.id]).catch(() => [])) as Array<{ cnt: number }>;
        if (Number(cohortCount[0]?.cnt || 0) >= freePlan.maxCohorts) {
          return jsonResponse(
            {
              error: `Free onboarding plan supports up to ${freePlan.maxCohorts} cohorts. Upgrade or contact sales to expand cohort capacity.`,
              code: "FREE_PLAN_COHORT_LIMIT_REACHED",
            },
            403,
            PRIVATE_NO_STORE_HEADERS
          );
        }
      }
    }
    const id = generateId("chrt");
    await sql(
      `INSERT INTO "PartnerCohort" ("id", "orgId", "name", "code", "description", "assessmentTemplateId", "status", "createdByUserId")
       VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7)
       ON CONFLICT ("orgId", "code") DO UPDATE SET "name" = EXCLUDED."name", "description" = COALESCE(EXCLUDED."description", "PartnerCohort"."description"), "updatedAt" = NOW()`,
      [id, org.id, name, code, body.description?.trim() || null, body.assessmentTemplateId || null, session.userId]
    );
    const row = (await sql(`SELECT * FROM "PartnerCohort" WHERE "orgId" = $1 AND "code" = $2 LIMIT 1`, [org.id, code]))[0];
    return jsonResponse({ cohort: row }, 201, PRIVATE_NO_STORE_HEADERS);
  }

  // learners-import
  const csvText = String(body.csvText || "").trim();
  if (!csvText) return jsonResponse({ error: "csvText is required." }, 400, PRIVATE_NO_STORE_HEADERS);

  const preview = parseAndPreviewLearnerCsv(csvText, String(body.defaultCohort || "Default Cohort"), 500);
  if (body.previewOnly) {
    return jsonResponse({ previewOnly: true, ...preview }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;
  if (idempotencyKey) {
    const prev = (await sql(
      `SELECT * FROM "PartnerOnboardingImport" WHERE "orgId" = $1 AND "idempotencyKey" = $2 LIMIT 1`,
      [org.id, idempotencyKey]
    )) as Array<Record<string, any>>;
    if (prev[0]) {
      return jsonResponse(
        { idempotentReplay: true, importRecord: prev[0], ...preview },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  let cohortId: string | null = body.cohortId ? String(body.cohortId) : null;
  if (!cohortId && preview.validRows[0]?.cohort) {
    const code = slugifySafe(preview.validRows[0].cohort).toUpperCase().replace(/-/g, "_") || "IMPORT_COHORT";
    const tmpId = generateId("chrt");
    await sql(
      `INSERT INTO "PartnerCohort" ("id", "orgId", "name", "code", "status", "createdByUserId")
       VALUES ($1, $2, $3, $4, 'ACTIVE', $5)
       ON CONFLICT ("orgId", "code") DO NOTHING`,
      [tmpId, org.id, preview.validRows[0].cohort, code, session.userId]
    );
    const ch = (await sql(`SELECT "id" FROM "PartnerCohort" WHERE "orgId" = $1 AND "code" = $2 LIMIT 1`, [org.id, code]))[0] as { id: string } | undefined;
    cohortId = ch?.id || null;
  }

  let createdInvites = 0;
  for (const row of preview.validRows) {
    const existingInvite = (await sql(
      `SELECT "id" FROM "OrganizationInvitation" WHERE "orgId" = $1 AND LOWER("email") = $2 AND "revokedAt" IS NULL LIMIT 1`,
      [org.id, row.email]
    )) as Array<{ id: string }>;
    if (existingInvite.length === 0) {
      const tok = generateOpaqueSecret("inv_", 16);
      const tokHash = await sha256Hex(tok);
      await sql(
        `INSERT INTO "OrganizationInvitation" (
          "id", "orgId", "email", "orgRole", "tokenHash", "invitedByUserId", "expiresAt", "cohortGroup"
        ) VALUES ($1, $2, $3, 'STUDENT_CANDIDATE', $4, $5, NOW() + INTERVAL '30 days', $6)`,
        [generateId("inv"), org.id, row.email, tokHash, session.userId, row.cohort || "Default Cohort"]
      );
      createdInvites++;
    }
  }

  if (cohortId && createdInvites > 0) {
    await sql(
      `UPDATE "PartnerCohort" SET "learnerCount" = "learnerCount" + $2, "updatedAt" = NOW() WHERE "id" = $1 AND "orgId" = $3`,
      [cohortId, createdInvites, org.id]
    );
  }

  const importId = generateId("pimp");
  await sql(
    `INSERT INTO "PartnerOnboardingImport" (
      "id", "orgId", "cohortId", "idempotencyKey", "filename", "totalRows", "validRows", "duplicateRows", "invalidRows", "status", "summaryJson", "createdByUserId"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'COMPLETED', $10, $11)`,
    [
      importId,
      org.id,
      cohortId,
      idempotencyKey,
      String(body.filename || "learners.csv").slice(0, 120),
      preview.totalRows,
      preview.validRows.length,
      preview.duplicateRows.length,
      preview.invalidRows.length,
      JSON.stringify({ createdInvites, cohortId }),
      session.userId,
    ]
  );

  return jsonResponse(
    {
      importId,
      cohortId,
      createdInvites,
      totalRows: preview.totalRows,
      validCount: preview.validRows.length,
      duplicateCount: preview.duplicateRows.length,
      invalidCount: preview.invalidRows.length,
      csvReportText: preview.csvReportText,
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleOrgWebhooksPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx, new Set(["ORG_OWNER", "ORG_ADMIN"]));
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, any>;

  if (body.action === "disable" && body.endpointId) {
    await sql(
      `UPDATE "PartnerWebhookEndpoint" SET "status" = 'DISABLED', "updatedAt" = NOW() WHERE "id" = $1 AND "orgId" = $2`,
      [String(body.endpointId), org.id]
    );
    return jsonResponse({ disabled: true, endpointId: body.endpointId }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.action === "test" && body.endpointId) {
    const deliveries = await dispatchSignedWebhookEvent({
      sql,
      env,
      orgId: org.id,
      eventType: "partner.webhook.test",
      payload: { orgSlug: org.slug, message: "Signed Veyrai Partner Studio webhook connectivity check" },
      onlyEndpointId: String(body.endpointId),
    });
    return jsonResponse({ tested: true, deliveries }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const urlCheck = validateWebhookEndpointUrl(String(body.url || ""));
  if (!urlCheck.valid) {
    return jsonResponse({ error: urlCheck.reason, code: "WEBHOOK_SSRF_BLOCKED" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  if (String(org.plan || "").toUpperCase() === "FREE" && !isFounderActor(session)) {
    const freePlan = await loadSelfServiceFreePlan(sql);
    const whCount = (await sql(
      `SELECT COUNT(*)::int AS cnt FROM "PartnerWebhookEndpoint" WHERE "orgId" = $1 AND "status" = 'ACTIVE'`,
      [org.id]
    ).catch(() => [])) as Array<{ cnt: number }>;
    if (Number(whCount[0]?.cnt || 0) >= freePlan.maxWebhooks) {
      return jsonResponse(
        {
          error: `Free starter plan allows up to ${freePlan.maxWebhooks} active webhook endpoints.`,
          code: "FREE_PLAN_WEBHOOK_LIMIT_REACHED",
        },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  const rawSecret = generateOpaqueSecret("whsec_", 24);
  const secretHash = await sha256Hex(rawSecret);
  const encryptedSecret = await encryptWebhookSigningSecret(rawSecret, getAuthSecret(env) || "veyrai-webhook-fallback");
  const id = generateId("whe");
  const events = Array.isArray(body.events) && body.events.length > 0
    ? body.events
    : ["assessment.completed", "assessment.launched", "learner.onboarded"];

  await sql(
    `INSERT INTO "PartnerWebhookEndpoint" (
      "id", "orgId", "environment", "url", "eventsJson", "secretHash", "encryptedSecret", "secretHint", "status", "createdByUserId"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9)`,
    [
      id,
      org.id,
      body.environment === "SANDBOX" ? "SANDBOX" : "LIVE",
      urlCheck.normalizedUrl,
      JSON.stringify(events),
      secretHash,
      encryptedSecret,
      rawSecret.slice(0, 12) + "...",
      session.userId,
    ]
  );

  return jsonResponse(
    {
      endpoint: { id, url: urlCheck.normalizedUrl, events, status: "ACTIVE" },
      webhookSecretOnce: rawSecret,
      warning: "Store this webhook signing secret safely now; Veyrai only retains its digest.",
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

// =============================================================================
// 3. VERSIONED PARTNER REST API (`/api/partner/v1/*`)
// =============================================================================

export async function handlePartnerV1CapabilitiesGet(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, "usage:read");
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  return jsonResponse(
    {
      apiVersion: "v1",
      environment: auth.keyRec.environment || "LIVE",
      organization: {
        id: auth.keyRec.orgId,
        slug: auth.keyRec.orgSlug,
        name: auth.keyRec.orgDisplayName || auth.keyRec.orgName,
        partnerTier: auth.keyRec.orgPartnerTier,
        commercialModel: auth.keyRec.orgCommercialModel,
        pilotStatus: auth.keyRec.orgPilotStatus,
        enabledFeatures: parseEnabledFeatures(auth.keyRec.orgEnabledFeaturesJson),
      },
      scopes: parseJsonSafe<string[]>(auth.keyRec.scopesJson, []),
      engines: {
        voiceAi: "Cartesia Managed Agents (API 2026-08-14) + Sonic-3.6 + Ink-2",
        codingLanguages: ["python", "javascript", "typescript", "java", "cpp", "c"],
        resumeIntelligence: "Deterministic 6-Dimension ATS & Role Taxonomy v2",
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handlePartnerV1Learners(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const isPost = req.method === "POST";
  const auth = await authenticatePartnerBearerKey(req, sql, isPost ? "learners:write" : "interviews:read");
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  if (!isPost) {
    const members = await sql(
      `SELECT m."id", m."userId", m."orgRole", m."status", m."joinedAt", u."email", u."name"
       FROM "OrganizationMember" m
       JOIN "User" u ON u."id" = m."userId"
       WHERE m."orgId" = $1
       ORDER BY m."joinedAt" DESC
       LIMIT 100`,
      [auth.keyRec.orgId]
    );
    const pendingInvites = await sql(
      `SELECT "id", "email", "orgRole", "cohortGroup", "createdAt", "expiresAt"
       FROM "OrganizationInvitation"
       WHERE "orgId" = $1 AND "acceptedAt" IS NULL AND "revokedAt" IS NULL
       ORDER BY "createdAt" DESC
       LIMIT 100`,
      [auth.keyRec.orgId]
    );
    return jsonResponse({ members, pendingInvites }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    cohortCode?: string;
    externalLearnerId?: string;
  };
  const email = String(body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return jsonResponse({ error: "Valid learner email is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const existingMember = (await sql(
    `SELECT m."id", m."userId" FROM "OrganizationMember" m JOIN "User" u ON u."id" = m."userId" WHERE m."orgId" = $1 AND LOWER(u."email") = $2 LIMIT 1`,
    [auth.keyRec.orgId, email]
  )) as Array<{ id: string; userId: string }>;
  if (existingMember[0]) {
    return jsonResponse({ synced: true, membershipId: existingMember[0].id, userId: existingMember[0].userId, email }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const existingInv = (await sql(
    `SELECT "id" FROM "OrganizationInvitation" WHERE "orgId" = $1 AND LOWER("email") = $2 AND "revokedAt" IS NULL LIMIT 1`,
    [auth.keyRec.orgId, email]
  )) as Array<{ id: string }>;
  if (existingInv[0]) {
    return jsonResponse({ synced: true, invitationId: existingInv[0].id, email }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const invId = generateId("inv");
  const tokHash = await sha256Hex(generateOpaqueSecret("inv_", 16));
  await sql(
    `INSERT INTO "OrganizationInvitation" ("id", "orgId", "email", "orgRole", "tokenHash", "invitedByUserId", "expiresAt", "cohortGroup")
     VALUES ($1, $2, $3, 'STUDENT_CANDIDATE', $4, $5, NOW() + INTERVAL '30 days', $6)`,
    [invId, auth.keyRec.orgId, email, tokHash, auth.keyRec.createdByUserId, body.cohortCode || "API Cohort"]
  );
  return jsonResponse({ created: true, invitationId: invId, email, externalLearnerId: body.externalLearnerId || null }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1Cohorts(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const isPost = req.method === "POST";
  const auth = await authenticatePartnerBearerKey(req, sql, isPost ? "cohorts:write" : "interviews:read");
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  if (!isPost) {
    const cohorts = await sql(`SELECT * FROM "PartnerCohort" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`, [auth.keyRec.orgId]);
    return jsonResponse({ cohorts }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as { name?: string; code?: string; description?: string; assessmentTemplateId?: string };
  const name = String(body.name || "").trim();
  if (!name) return jsonResponse({ error: "Cohort name is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  const code = (slugifySafe(body.code || name) || "COHORT").toUpperCase().replace(/-/g, "_");
  const id = generateId("chrt");
  await sql(
    `INSERT INTO "PartnerCohort" ("id", "orgId", "name", "code", "description", "assessmentTemplateId", "status", "createdByUserId")
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7)
     ON CONFLICT ("orgId", "code") DO UPDATE SET "name" = EXCLUDED."name", "updatedAt" = NOW()`,
    [id, auth.keyRec.orgId, name, code, body.description || null, body.assessmentTemplateId || null, auth.keyRec.createdByUserId]
  );
  const row = (await sql(`SELECT * FROM "PartnerCohort" WHERE "orgId" = $1 AND "code" = $2 LIMIT 1`, [auth.keyRec.orgId, code]))[0];
  return jsonResponse({ cohort: row }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1AssessmentTemplates(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const isPost = req.method === "POST";
  const auth = await authenticatePartnerBearerKey(req, sql, isPost ? "assessments:launch" : "interviews:read");
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  if (!isPost) {
    const templates = await sql(
      `SELECT "id", "slug", "title", "roleTitle", "category", "mode", "difficulty", "durationMinutes", "passingThreshold", "status", "version", "createdAt"
       FROM "AssessmentTemplate" WHERE "orgId" = $1 ORDER BY "updatedAt" DESC`,
      [auth.keyRec.orgId]
    );
    return jsonResponse({ templates }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const title = String(body.title || "").trim();
  if (!title) return jsonResponse({ error: "title is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  const id = generateId("asmt");
  const slug = `${slugifySafe(title) || "asmt"}-${Math.random().toString(36).slice(2, 6)}`;
  await sql(
    `INSERT INTO "AssessmentTemplate" ("id", "orgId", "slug", "title", "roleTitle", "category", "mode", "difficulty", "durationMinutes", "passingThreshold", "rubricJson", "questionsJson", "proctoringMode", "status", "createdByUserId")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'ACTIVE', $14)`,
    [
      id,
      auth.keyRec.orgId,
      slug,
      title,
      String(body.roleTitle || "Software Engineer"),
      String(body.category || "TECHNICAL_INTERVIEW"),
      String(body.mode || "MIXED"),
      String(body.difficulty || "MID_LEVEL"),
      Math.max(10, Math.min(120, Number(body.durationMinutes || 30))),
      Math.max(20, Math.min(95, Number(body.passingThreshold || 65))),
      JSON.stringify({
        ...(typeof body.rubric === "object" && body.rubric ? body.rubric : { technicalDepth: 40, problemSolving: 35, communication: 25 }),
        ...(body.integrityMode ? { integrityMode: String(body.integrityMode).toUpperCase() } : {}),
      }),
      JSON.stringify(Array.isArray(body.questions) ? body.questions : []),
      String(body.integrityMode || body.proctoringMode || "VERIFIED_ASSESSMENT").toUpperCase(),
      auth.keyRec.createdByUserId,
    ]
  );
  return jsonResponse({ template: { id, slug, title, version: 1 } }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1AssessmentsOrLaunch(
  req: Request,
  env: EdgeEnv,
  mode: "assessments" | "launch"
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const isPost = req.method === "POST";
  const auth = await authenticatePartnerBearerKey(req, sql, isPost ? "assessments:launch" : "interviews:read");
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  if (!isPost) {
    const sessions = await sql(
      `SELECT "id", "assessmentTemplateId", "cohortId", "learnerEmail", "learnerName", "externalLearnerId", "externalReferenceId", "status", "score", "gradeLabel", "launchExpiresAt", "launchConsumedAt", "completedAt", "createdAt"
       FROM "PartnerAssessmentSession" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 50`,
      [auth.keyRec.orgId]
    );
    return jsonResponse({ sessions }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    learnerEmail?: string;
    learnerName?: string;
    assessmentTemplateId?: string;
    cohortId?: string;
    externalLearnerId?: string;
    externalReferenceId?: string;
    callbackUrl?: string;
    expiresInMinutes?: number;
  };
  const learnerEmail = String(body.learnerEmail || "").trim().toLowerCase();
  if (!learnerEmail || !learnerEmail.includes("@")) {
    return jsonResponse({ error: "Valid learnerEmail is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  if (body.callbackUrl?.trim()) {
    const chk = validateWebhookEndpointUrl(body.callbackUrl.trim());
    if (!chk.valid) return jsonResponse({ error: chk.reason, code: "WEBHOOK_SSRF_BLOCKED" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  // Enforce tenant template ownership when assessmentTemplateId supplied
  if (body.assessmentTemplateId) {
    const tplCheck = (await sql(
      `SELECT "id" FROM "AssessmentTemplate" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
      [body.assessmentTemplateId, auth.keyRec.orgId]
    )) as Array<{ id: string }>;
    if (!tplCheck[0]) {
      return jsonResponse({ error: "Assessment template not found for this partner organization." }, 404, PRIVATE_NO_STORE_HEADERS);
    }
  }

  // Check idempotency via externalReferenceId when creating assessment without rotating token
  if (mode === "assessments" && body.externalReferenceId?.trim()) {
    const existing = (await sql(
      `SELECT "id", "status", "externalReferenceId", "launchExpiresAt" FROM "PartnerAssessmentSession" WHERE "orgId" = $1 AND "externalReferenceId" = $2 LIMIT 1`,
      [auth.keyRec.orgId, body.externalReferenceId.trim()]
    )) as Array<Record<string, any>>;
    if (existing[0]) {
      return jsonResponse({ idempotentReplay: true, session: existing[0] }, 200, PRIVATE_NO_STORE_HEADERS);
    }
  }

  const rawToken = generateOpaqueSecret("vlch_", 24);
  const tokenHash = await sha256Hex(rawToken);
  const expiresMins = Math.max(5, Math.min(10080, Number(body.expiresInMinutes || 60)));
  const expiresAtIso = new Date(Date.now() + expiresMins * 60_000).toISOString();
  const sessionId = generateId("pas");

  await sql(
    `INSERT INTO "PartnerAssessmentSession" (
      "id", "orgId", "assessmentTemplateId", "cohortId", "learnerEmail", "learnerName",
      "externalLearnerId", "externalReferenceId", "callbackUrl",
      "launchTokenHash", "launchExpiresAt", "status", "metadataJson"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::timestamptz, 'INVITED', $12)`,
    [
      sessionId,
      auth.keyRec.orgId,
      body.assessmentTemplateId || null,
      body.cohortId || null,
      learnerEmail,
      body.learnerName?.trim() || null,
      body.externalLearnerId?.trim() || null,
      body.externalReferenceId?.trim() || null,
      body.callbackUrl?.trim() || null,
      tokenHash,
      expiresAtIso,
      JSON.stringify({ issuedVia: mode === "launch" ? "PARTNER_V1_LAUNCH" : "PARTNER_V1_ASSESSMENT", environment: auth.keyRec.environment || "LIVE" }),
    ]
  );

  const baseAppUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  const launchUrl = `${baseAppUrl}/p/${auth.keyRec.orgSlug}/launch?token=${encodeURIComponent(rawToken)}`;

  return jsonResponse(
    {
      sessionId,
      orgSlug: auth.keyRec.orgSlug,
      learnerEmail,
      status: "INVITED",
      launchUrl,
      expiresAt: expiresAtIso,
      singleUse: true,
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handlePartnerV1ResultsGet(
  req: Request,
  env: EdgeEnv,
  sessionId?: string | null
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const authRes = await authenticatePartnerBearerKey(req, sql, "interviews:read");
  const finalAuth = "error" in authRes && String(authRes.error || "").includes("Missing scope")
    ? await authenticatePartnerBearerKey(req, sql, "results:read")
    : authRes;
  if ("error" in finalAuth) {
    return jsonResponse({ error: finalAuth.error }, finalAuth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  if (sessionId) {
    const rows = (await sql(
      `SELECT s.*, i."status" AS "interviewStatus", i."role" AS "interviewRole",
              r."overallSummary" AS "executiveSummary", r."technicalEvidence", r."gaps", r."recommendations"
       FROM "PartnerAssessmentSession" s
       LEFT JOIN "Interview" i ON i."id" = s."interviewId" AND i."orgId" = s."orgId"
       LEFT JOIN "InterviewReport" r ON r."interviewId" = i."id"
       WHERE s."id" = $1 AND s."orgId" = $2
       LIMIT 1`,
      [sessionId, finalAuth.keyRec.orgId]
    )) as Array<Record<string, any>>;
    if (!rows[0]) {
      return jsonResponse({ error: "Result session not found for your organization." }, 404, PRIVATE_NO_STORE_HEADERS);
    }
    return jsonResponse({ result: rows[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const results = await sql(
    `SELECT s."id", s."learnerEmail", s."learnerName", s."externalLearnerId", s."externalReferenceId",
            s."status", s."score", s."gradeLabel", s."completedAt", s."createdAt",
            s."score" AS "reportOverallScore", r."overallSummary" AS "executiveSummary"
     FROM "PartnerAssessmentSession" s
     LEFT JOIN "Interview" i ON i."id" = s."interviewId" AND i."orgId" = s."orgId"
     LEFT JOIN "InterviewReport" r ON r."interviewId" = i."id"
     WHERE s."orgId" = $1
     ORDER BY s."createdAt" DESC
     LIMIT 100`,
    [finalAuth.keyRec.orgId]
  );
  return jsonResponse({ results }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1Webhooks(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const isPost = req.method === "POST";
  const auth = await authenticatePartnerBearerKey(req, sql, isPost ? "webhooks:write" : "usage:read");
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  if (!isPost) {
    const endpoints = await sql(
      `SELECT "id", "environment", "url", "eventsJson", "secretHint", "status", "failureCount", "lastDeliveredAt", "createdAt"
       FROM "PartnerWebhookEndpoint" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`,
      [auth.keyRec.orgId]
    );
    const deliveries = await sql(
      `SELECT "id", "endpointId", "eventType", "eventId", "httpStatus", "status", "responseSnippet", "createdAt"
       FROM "PartnerWebhookDelivery" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 25`,
      [auth.keyRec.orgId]
    );
    return jsonResponse({ endpoints, deliveries }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as { url?: string; events?: string[]; testPing?: boolean; endpointId?: string };
  if (body.testPing) {
    const deliveries = await dispatchSignedWebhookEvent({
      sql,
      env,
      orgId: auth.keyRec.orgId,
      eventType: "partner.api.test",
      payload: { orgSlug: auth.keyRec.orgSlug, triggeredBy: "partner_v1_api" },
      onlyEndpointId: body.endpointId || null,
    });
    return jsonResponse({ deliveries }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const chk = validateWebhookEndpointUrl(String(body.url || ""));
  if (!chk.valid) return jsonResponse({ error: chk.reason, code: "WEBHOOK_SSRF_BLOCKED" }, 400, PRIVATE_NO_STORE_HEADERS);

  const rawSecret = generateOpaqueSecret("whsec_", 24);
  const encryptedSecret = await encryptWebhookSigningSecret(rawSecret, getAuthSecret(env) || "veyrai-webhook-fallback");
  const id = generateId("whe");
  await sql(
    `INSERT INTO "PartnerWebhookEndpoint" ("id", "orgId", "environment", "url", "eventsJson", "secretHash", "encryptedSecret", "secretHint", "status", "createdByUserId")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9)`,
    [
      id,
      auth.keyRec.orgId,
      auth.keyRec.environment || "LIVE",
      chk.normalizedUrl,
      JSON.stringify(body.events || ["assessment.completed", "assessment.launched"]),
      await sha256Hex(rawSecret),
      encryptedSecret,
      rawSecret.slice(0, 12) + "...",
      auth.keyRec.createdByUserId,
    ]
  );
  return jsonResponse({ endpoint: { id, url: chk.normalizedUrl, status: "ACTIVE" }, webhookSecretOnce: rawSecret }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1OpenApiOrPackageGet(
  req: Request,
  env: EdgeEnv,
  kind: "openapi" | "package"
): Promise<Response> {
  const urlObj = new URL(req.url);
  const baseUrl = (getEnvVar(env, "APP_URL") || urlObj.origin).replace(/\/$/, "");
  const orgName = urlObj.searchParams.get("orgName") || undefined;
  const orgSlug = urlObj.searchParams.get("orgSlug") || undefined;
  const keyPrefix = urlObj.searchParams.get("keyPrefix") || undefined;

  if (kind === "openapi") {
    return jsonResponse(buildPartnerOpenApiSpec(baseUrl), 200, { "Cache-Control": "public, max-age=300" });
  }

  const fmt = (urlObj.searchParams.get("format") || "zip").toLowerCase();
  if (fmt === "markdown" || fmt === "md") {
    return new Response(buildIntegrationGuideMarkdown({ baseUrl, orgName, orgSlug, keyPrefix }), {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM.md"`,
      },
    });
  }
  if (fmt === "postman") {
    return new Response(JSON.stringify(buildPartnerPostmanCollection(baseUrl), null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="veyrai-partner-api.postman_collection.json"`,
      },
    });
  }
  if (fmt === "json") {
    return jsonResponse(
      {
        integrationGuideMarkdown: buildIntegrationGuideMarkdown({ baseUrl, orgName, orgSlug, keyPrefix }),
        openApiSpec: buildPartnerOpenApiSpec(baseUrl),
        postmanCollection: buildPartnerPostmanCollection(baseUrl),
      },
      200
    );
  }

  const zipBytes = buildIntegrationZipBytes({ baseUrl, orgName, orgSlug, keyPrefix });
  return new Response(zipBytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="veyrai-partner-integration-kit.zip"`,
      "Cache-Control": "no-store",
    },
  });
}

// =============================================================================
// 4. HOSTED REPLAY-PROTECTED LAUNCH REDEMPTION (`/api/org/public/[slug]/launch`)
// =============================================================================

export async function handlePublicPortalLaunch(
  slug: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const orgRows = (await sql(
    `SELECT "id", "slug", "name", "displayName", "logoUrl", "primaryColor", "secondaryColor",
            "aiInterviewerName", "status", "enabledFeaturesJson", "monthlyInterviewLimit"
     FROM "Organization" WHERE "slug" = $1 LIMIT 1`,
    [slug]
  )) as Array<Record<string, any>>;
  const org = orgRows[0];
  if (!org) return jsonResponse({ error: "Partner portal not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  if (org.status !== "ACTIVE") {
    return jsonResponse({ error: "This organization portal is currently suspended or inactive.", code: "ORGANIZATION_SUSPENDED" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  if (req.method === "GET") {
    const token = new URL(req.url).searchParams.get("token") || "";
    const templates = await sql(
      `SELECT "id", "slug", "title", "roleTitle", "category", "mode", "difficulty", "durationMinutes", "passingThreshold"
       FROM "AssessmentTemplate" WHERE "orgId" = $1 AND "status" = 'ACTIVE' AND "isPublicPortalListed" = true ORDER BY "createdAt" DESC`,
      [org.id]
    ).catch(() => []);

    if (!token) {
      return jsonResponse({ organization: org, templates }, 200, PRIVATE_NO_STORE_HEADERS);
    }

    const tokHash = await sha256Hex(token);
    const sessRows = (await sql(
      `SELECT s."id", s."learnerEmail", s."learnerName", s."status", s."launchExpiresAt", s."launchConsumedAt",
              t."title" AS "templateTitle", t."roleTitle" AS "templateRole", t."durationMinutes"
       FROM "PartnerAssessmentSession" s
       LEFT JOIN "AssessmentTemplate" t ON t."id" = s."assessmentTemplateId"
       WHERE s."launchTokenHash" = $1 AND s."orgId" = $2 LIMIT 1`,
      [tokHash, org.id]
    )) as Array<Record<string, any>>;
    const ps = sessRows[0];
    if (!ps) return jsonResponse({ error: "Invalid launch link.", code: "INVALID_LAUNCH_TOKEN" }, 404, PRIVATE_NO_STORE_HEADERS);
    if (ps.launchConsumedAt) return jsonResponse({ error: "Launch link has already been redeemed.", code: "LAUNCH_TOKEN_ALREADY_USED" }, 410, PRIVATE_NO_STORE_HEADERS);
    if (ps.launchExpiresAt && new Date(ps.launchExpiresAt).getTime() <= Date.now()) {
      return jsonResponse({ error: "Launch link has expired.", code: "LAUNCH_TOKEN_EXPIRED" }, 410, PRIVATE_NO_STORE_HEADERS);
    }
    return jsonResponse({ valid: true, organization: org, session: ps }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  // POST = Atomic Single-Use Token Redemption
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const rawToken = String(body.token || "").trim();
  if (!rawToken) return jsonResponse({ error: "token is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  const tokHash = await sha256Hex(rawToken);

  const consumedRows = (await sql(
    `UPDATE "PartnerAssessmentSession"
     SET "launchConsumedAt" = NOW(), "status" = 'LAUNCHED', "updatedAt" = NOW()
     WHERE "launchTokenHash" = $1 AND "orgId" = $2 AND "launchConsumedAt" IS NULL AND "launchExpiresAt" > NOW()
     RETURNING *`,
    [tokHash, org.id]
  )) as Array<Record<string, any>>;

  if (!consumedRows[0]) {
    const check = (await sql(
      `SELECT "launchConsumedAt", "launchExpiresAt" FROM "PartnerAssessmentSession" WHERE "launchTokenHash" = $1 AND "orgId" = $2 LIMIT 1`,
      [tokHash, org.id]
    )) as Array<{ launchConsumedAt: string | null; launchExpiresAt: string | null }>;
    if (!check[0]) return jsonResponse({ error: "Invalid launch link.", code: "INVALID_LAUNCH_TOKEN" }, 404, PRIVATE_NO_STORE_HEADERS);
    if (check[0].launchConsumedAt) return jsonResponse({ error: "This single-use launch link has already been used.", code: "LAUNCH_TOKEN_ALREADY_USED" }, 410, PRIVATE_NO_STORE_HEADERS);
    return jsonResponse({ error: "This launch link has expired.", code: "LAUNCH_TOKEN_EXPIRED" }, 410, PRIVATE_NO_STORE_HEADERS);
  }

  const launchSess = consumedRows[0];
  const existingSession = await verifyEdgeSession(req, env, ctx);
  const existingUserRows = (await sql(
    `SELECT "id", "email", "name", "role", "passwordHash" FROM "User" WHERE LOWER("email") = $1 LIMIT 1`,
    [String(launchSess.learnerEmail).toLowerCase()]
  )) as Array<{ id: string; email: string; name: string | null; role: string; passwordHash: string }>;

  let targetUserId: string;
  let issuedCookie: string | null = null;
  if (existingSession) {
    if (String(existingSession.email || "").toLowerCase() !== String(launchSess.learnerEmail || "").toLowerCase()) {
      return jsonResponse(
        {
          requiresSignIn: true,
          accountMismatch: true,
          expectedLearnerEmail: launchSess.learnerEmail,
          signInUrl: `/login?email=${encodeURIComponent(launchSess.learnerEmail)}&callbackUrl=${encodeURIComponent(`/p/${slug}`)}`,
          sessionId: launchSess.id,
          error: `Please sign in with the invited learner email (${launchSess.learnerEmail}) to launch this assessment.`,
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    targetUserId = existingSession.userId;
  } else if (existingUserRows[0]) {
    const u = existingUserRows[0];
    // Existing account owners must authenticate via Email OTP or OAuth to prevent link-forwarding session takeover
    return jsonResponse(
      {
        requiresSignIn: true,
        signInUrl: `/login?email=${encodeURIComponent(u.email)}&callbackUrl=${encodeURIComponent(`/p/${slug}`)}`,
        sessionId: launchSess.id,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } else {
    // Provision brand-new hosted learner account + scoped session token seamlessly
    targetUserId = generateId("usr");
    const newUserEmail = launchSess.learnerEmail;
    const newUserName = launchSess.learnerName || newUserEmail.split("@")[0];
    await sql(
      `INSERT INTO "User" ("id", "email", "name", "passwordHash", "role", "orgId", "emailVerified", "trustState", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, '__HOSTED_PARTNER_LAUNCH__', 'CANDIDATE', $4, NOW(), 'TRUSTED_ACTIVE', NOW(), NOW())`,
      [targetUserId, newUserEmail, newUserName, org.id]
    );
    await sql(
      `INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "updatedAt")
       VALUES ($1, $2, $3, 'STUDENT_CANDIDATE', 'ACTIVE', NOW())
       ON CONFLICT ("orgId", "userId") DO NOTHING`,
      [generateId("omb"), org.id, targetUserId]
    );
    const authSecret = getAuthSecret(env);
    if (authSecret) {
      const issued = await issueEdgeSessionForUser({
        req,
        sql,
        authSecret,
        user: { id: targetUserId, email: newUserEmail, name: newUserName, role: "CANDIDATE", orgId: org.id, emailVerified: new Date().toISOString() },
        clientIp: getClientIp(req),
        userAgent: req.headers.get("user-agent") || "HostedPartnerLaunch",
      });
      issuedCookie = issued.cookieHeader;
    }
  }

  // Ensure membership in partner org
  await sql(
    `INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "updatedAt")
     VALUES ($1, $2, $3, 'STUDENT_CANDIDATE', 'ACTIVE', NOW())
     ON CONFLICT ("orgId", "userId") DO NOTHING`,
    [generateId("omb"), org.id, targetUserId]
  );

  // Load AssessmentTemplate config if present
  const tplRow = launchSess.assessmentTemplateId
    ? ((await sql(`SELECT * FROM "AssessmentTemplate" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`, [launchSess.assessmentTemplateId, org.id]))[0] as Record<string, any> | undefined)
    : undefined;

  const interviewId = generateId("ivw");
  const isWorkforceStudioMode = tplRow?.mode === "AI_WORKFORCE_STUDIO";
  const interviewType =
    tplRow?.mode === "SYSTEM_DESIGN"
      ? "SYSTEM_DESIGN"
      : tplRow?.mode === "LIVE_CODING"
        ? "CODING"
        : isWorkforceStudioMode
          ? "FORK"
          : "TECHNICAL";
  const resolvedIntegrityMode = isWorkforceStudioMode
    ? "HUMAN_AI_COLLABORATION"
    : (() => {
        const parsedRubric = parseJsonSafe(tplRow?.rubricJson, {}) as Record<string, any>;
        const pm = String(parsedRubric?.integrityMode || tplRow?.proctoringMode || "VERIFIED_ASSESSMENT").toUpperCase();
        if (pm === "PRACTICE" || pm === "PRACTICE_MODE") return "PRACTICE";
        if (pm === "HUMAN_AI_COLLABORATION" || pm === "COLLABORATIVE_AI" || pm === "FORK") return "HUMAN_AI_COLLABORATION";
        return "VERIFIED_ASSESSMENT";
      })();
  await sql(
    `INSERT INTO "Interview" (
      "id", "userId", "orgId", "title", "role", "interviewType", "durationMinutes",
      "difficulty", "interviewerStyle", "status", "blueprint"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PROFESSIONAL', 'SCHEDULED', $9)`,
    [
      interviewId,
      targetUserId,
      org.id,
      String(tplRow?.title || org.displayName || org.name || "Partner Technical Assessment"),
      String(tplRow?.roleTitle || "Software Engineer"),
      interviewType,
      Number(tplRow?.durationMinutes || 30),
      String(tplRow?.difficulty || "MEDIUM"),
      JSON.stringify({
        partnerSessionId: launchSess.id,
        assessmentTemplateId: tplRow?.id || null,
        assessmentTitle: tplRow?.title || org.displayName || org.name,
        mode: tplRow?.mode || "MIXED",
        proctoringMode: tplRow?.proctoringMode || "VERIFIED_ASSESSMENT",
        integrityMode: resolvedIntegrityMode,
        enableWorkforceStudioRound: isWorkforceStudioMode || resolvedIntegrityMode === "HUMAN_AI_COLLABORATION",
        requireVoice: !isWorkforceStudioMode && resolvedIntegrityMode !== "HUMAN_AI_COLLABORATION",
        autoConnectVoice: !isWorkforceStudioMode && resolvedIntegrityMode !== "HUMAN_AI_COLLABORATION",
        requireCamera: !isWorkforceStudioMode && resolvedIntegrityMode === "VERIFIED_ASSESSMENT",
        initialRound: isWorkforceStudioMode ? "ai_collaboration" : undefined,
        orgSlug: org.slug,
        questions: parseJsonSafe(tplRow?.questionsJson, []),
        codingChallenges: parseJsonSafe(tplRow?.codingChallengesJson, []),
        systemDesignPrompt: parseJsonSafe(tplRow?.systemDesignPromptJson, {}),
        rubric: parseJsonSafe(tplRow?.rubricJson, {}),
      }),
    ]
  );

  await sql(
    `UPDATE "PartnerAssessmentSession" SET "userId" = $2, "interviewId" = $3, "updatedAt" = NOW() WHERE "id" = $1`,
    [launchSess.id, targetUserId, interviewId]
  );

  // Fire signed webhook asynchronously via ctx.waitUntil cleanly
  ctx.waitUntil(
    dispatchSignedWebhookEvent({
      sql,
      env,
      orgId: org.id,
      eventType: "assessment.launched",
      payload: {
        sessionId: launchSess.id,
        interviewId,
        learnerEmail: launchSess.learnerEmail,
        externalReferenceId: launchSess.externalReferenceId || null,
      },
    }).catch(() => {})
  );

  const headers: Record<string, string> = { ...PRIVATE_NO_STORE_HEADERS };
  if (issuedCookie) headers["Set-Cookie"] = issuedCookie;

  return jsonResponse(
    {
      launched: true,
      sessionId: launchSess.id,
      interviewId,
      redirectUrl: `/interviews/${interviewId}`,
    },
    200,
    headers
  );
}
