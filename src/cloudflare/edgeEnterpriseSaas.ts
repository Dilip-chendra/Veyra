import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  getSql,
  getEnvVar,
  getAuthSecret,
  sha256Hex,
  generateId,
  jsonResponse,
  getClientIp,
} from "./edgeShared.ts";
import { verifyEdgeSession, issueEdgeSessionForUser } from "./edgeAuth.ts";
import { loadShellHtml } from "./edgeJobs.ts";
import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import {
  applySanitizedWhiteLabelUpdate,
  getEnterprisePlanFeaturePool,
  hasEnterprisePermission,
  normalizeEnterpriseRole,
  parseEnterpriseFeatures,
  parseWhiteLabelEnvelope,
  type EnterpriseFeatureKey,
} from "../lib/enterprise/whiteLabelConfig.ts";
import {
  DEFAULT_SAAS_CNAME_TARGET,
  PLATFORM_CANONICAL_HOSTS,
  buildDomainVerificationRecords,
  normalizeRawHostname,
  validateEnterpriseHostname,
  verifyDomainDnsRecords,
  type OrganizationDomainStatus,
} from "../lib/enterprise/domainLifecycle.ts";
import {
  SUPPORTED_BYOK_PROVIDERS,
  encryptByokSecret,
  validateRawByokKey,
  type ByokProvider,
} from "../lib/enterprise/byokVault.ts";
import { executeWithTenantRls, recordOrganizationAuditLog } from "../lib/enterprise/tenantRlsContext.ts";
import { evaluateQuotaAlertLevel, evaluateStorageUsage } from "../lib/enterprise/usageMetering.ts";
import { SYNTHETIC_PROSPECTIVE_DEMO_SEEDS } from "../lib/enterprise/syntheticDemos.ts";

const TENANT_HOST_CACHE_TTL_MS = 60_000;
const tenantHostCache = new Map<
  string,
  { expiresAt: number; blockedReason: string | null; statusCode: number; payload: any | null }
>();

export function invalidateTenantHostCache(hostname?: string | null, orgId?: string | null): void {
  if (hostname) {
    tenantHostCache.delete(normalizeRawHostname(hostname));
  }
  if (orgId) {
    for (const [key, entry] of tenantHostCache.entries()) {
      if (entry.payload?.id === orgId) {
        tenantHostCache.delete(key);
      }
    }
  }
}

export function clearAllTenantHostCache(): void {
  tenantHostCache.clear();
}

function getByokMasterSecret(env: EdgeEnv): string {
  return (getEnvVar(env, "BYOK_MASTER_KEY") || getAuthSecret(env) || "").trim();
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeJsonForInlineScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function isPlatformCanonicalHost(hostname: string): boolean {
  const clean = normalizeRawHostname(hostname);
  if (!clean) return true;
  if (PLATFORM_CANONICAL_HOSTS.has(clean)) return true;
  if (clean.endsWith(".workers.dev") && (clean.startsWith("veyra") || clean.startsWith("veyrai"))) {
    return true;
  }
  return false;
}

async function resolveOrgAndMembership(sql: any, userId: string, requestedOrgId?: string | null, isFounder = false) {
  let orgId = requestedOrgId ? String(requestedOrgId).trim() : null;
  if (!orgId) {
    const mRows = (await sql(
      `SELECT m."orgId"
       FROM "OrganizationMember" m
       WHERE m."userId" = $1 AND m."status" = 'ACTIVE'
       ORDER BY m."joinedAt" ASC LIMIT 1`,
      [userId]
    )) as Array<Record<string, any>>;
    orgId = mRows[0]?.orgId || null;
  }
  if (!orgId) return { org: null, membership: null };

  const [orgRows, memberRows] = await Promise.all([
    sql(`SELECT * FROM "Organization" WHERE "id" = $1 LIMIT 1`, [orgId]),
    sql(
      `SELECT * FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`,
      [orgId, userId]
    ),
  ]);
  const org = (orgRows as any[])[0] || null;
  let membership = (memberRows as any[])[0] || null;
  if (!membership && isFounder && org) {
    membership = { orgId: org.id, userId, orgRole: "ORG_OWNER", status: "ACTIVE" };
  }
  return { org, membership };
}

function buildPublicPortalBrandingFromOrg(org: Record<string, any>, resolvedHost?: string | null) {
  const env = parseWhiteLabelEnvelope(org);
  const pub = env.publishedSnapshot;
  return {
    id: org.id,
    slug: org.slug,
    name: org.name,
    displayName: pub.displayName || org.displayName || org.name,
    organizationType: org.organizationType,
    status: org.status,
    hostingMode: org.hostingMode || "SUBPATH",
    customDomain: resolvedHost || org.customDomain || null,
    logoUrl: pub.logoDarkUrl || pub.logoLightUrl || org.logoUrl || null,
    logoLightUrl: pub.logoLightUrl,
    logoDarkUrl: pub.logoDarkUrl,
    faviconUrl: pub.faviconUrl,
    primaryColor: pub.primaryColor,
    secondaryColor: pub.secondaryColor,
    accentColor: pub.accentColor,
    fontPreset: pub.fontPreset,
    aiInterviewerName: pub.aiInterviewerName,
    welcomeMessage: pub.welcomeMessage,
    loginTitle: pub.loginTitle,
    loginSubtitle: pub.loginSubtitle,
    heroHeadline: pub.heroHeadline,
    heroSubheadline: pub.heroSubheadline,
    footerText: pub.footerText,
    supportEmail: pub.supportEmail,
    privacyUrl: pub.privacyUrl,
    termsUrl: pub.termsUrl,
    removePoweredBy: pub.removePoweredBy,
    whiteLabelContractEnabled: env.whiteLabelContractEnabled,
    enabledFeatures: parseEnterpriseFeatures(org.enabledFeaturesJson),
  };
}

/**
 * Intercepts custom-domain and *.veyrai.world subdomain requests before static assets / generic UI.
 * Returns null immediately (~0.01 ms) on canonical veyrai.world / workers.dev hosts.
 */
export async function handleTenantHostRouting(
  req: Request,
  url: URL,
  env: EdgeEnv,
  _ctx: EdgeExecutionContext
): Promise<Response | null> {
  const hostHeader = (req.headers.get("host") || url.host || "").toLowerCase().split(":")[0];
  if (!hostHeader || isPlatformCanonicalHost(hostHeader)) {
    // Fast zero-SSR pass-through to static pre-rendered HTML assets on canonical Veyrai domains
    if (req.method === "GET" && env.ASSETS && (url.pathname === "/" || url.pathname === "/login")) {
      const targetAsset = url.pathname === "/" ? "/index.html" : "/login.html";
      try {
        const assetUrl = new URL(targetAsset, req.url);
        const res = await env.ASSETS.fetch(new Request(assetUrl.toString()));
        if (res && res.ok) return res;
      } catch {
        // fallback to OpenNext handler cleanly
      }
    }
    return null;
  }

  const pathname = url.pathname;
  // Static immutable chunks/images pass through cleanly
  if (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/brand/") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico" ||
    pathname === "/brand_logo.svg" ||
    pathname === "/logo.png" ||
    pathname === "/robots.txt"
  ) {
    return null;
  }

  // APIs handle their own tenant context, except /api/org/public/host resolves by Host
  if (pathname.startsWith("/api/") && pathname !== "/api/org/public/by-host") {
    return null;
  }

  const cleanHost = normalizeRawHostname(hostHeader);
  const now = Date.now();
  let cached = tenantHostCache.get(cleanHost);
  if (!cached || cached.expiresAt <= now) {
    const sql = getSql(env);
    if (!sql) {
      return jsonResponse({ error: "Service temporarily unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
    }

    const domRows = (await sql(
      `SELECT d."status" AS "domainStatus", d."domainType", d."hostname", o.*
       FROM "OrganizationDomain" d
       JOIN "Organization" o ON o."id" = d."orgId"
       WHERE lower(d."hostname") = $1 AND d."status" <> 'REMOVED'
       LIMIT 1`,
      [cleanHost]
    )) as Array<Record<string, any>>;

    let row = domRows[0] || null;
    if (!row && cleanHost.endsWith(".veyrai.world")) {
      const slug = cleanHost.slice(0, -".veyrai.world".length);
      if (slug && !slug.includes(".")) {
        const subRows = (await sql(
          `SELECT 'ACTIVE' AS "domainStatus", 'SUBDOMAIN' AS "domainType", $2::text AS "hostname", o.*
           FROM "Organization" o
           WHERE lower(o."slug") = $1 AND o."hostingMode" IN ('SUBDOMAIN', 'CUSTOM_DOMAIN')
           LIMIT 1`,
          [slug, cleanHost]
        )) as Array<Record<string, any>>;
        row = subRows[0] || null;
      }
    }

    if (!row) {
      cached = {
        expiresAt: now + TENANT_HOST_CACHE_TTL_MS,
        blockedReason: "This hostname is not registered to any active portal.",
        statusCode: 404,
        payload: null,
      };
    } else if (row.status === "SUSPENDED" || row.status === "REJECTED" || row.domainStatus === "SUSPENDED") {
      cached = {
        expiresAt: now + TENANT_HOST_CACHE_TTL_MS,
        blockedReason: "This partner portal is currently suspended.",
        statusCode: 403,
        payload: null,
      };
    } else if (row.domainStatus !== "ACTIVE" || row.status !== "ACTIVE") {
      cached = {
        expiresAt: now + 15_000,
        blockedReason: `Hostname verification incomplete (${row.domainStatus}).`,
        statusCode: 404,
        payload: null,
      };
    } else {
      cached = {
        expiresAt: now + TENANT_HOST_CACHE_TTL_MS,
        blockedReason: null,
        statusCode: 200,
        payload: buildPublicPortalBrandingFromOrg(row, cleanHost),
      };
    }
    tenantHostCache.set(cleanHost, cached);
  }

  if (pathname === "/api/org/public/by-host") {
    if (!cached.payload) {
      return jsonResponse({ error: cached.blockedReason || "Unknown host" }, cached.statusCode, PRIVATE_NO_STORE_HEADERS);
    }
    return jsonResponse({ organization: cached.payload, host: cleanHost }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (!cached.payload) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portal Unavailable</title></head><body style="margin:0;background:#080C18;color:#F8FAFC;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px"><div style="max-width:460px;text-align:center;border:1px solid rgba(255,255,255,.12);background:#111827;border-radius:16px;padding:32px"><h1 style="font-size:20px;margin:0 0 10px">Portal Unavailable (${cached.statusCode})</h1><p style="font-size:14px;color:#94A3B8;line-height:1.6;margin:0">${escapeHtmlAttr(cached.blockedReason || "Hostname not active.")}</p></div></body></html>`;
    return new Response(html, {
      status: cached.statusCode,
      headers: { "Content-Type": "text/html; charset=utf-8", ...PRIVATE_NO_STORE_HEADERS },
    });
  }

  // On verified custom domains or tenant subdomains, serve the branded org portal at /, /login, /p/_host, or /p/*
  if (pathname === "/" || pathname === "/login" || pathname === "/p/_host" || pathname === `/p/${cached.payload.slug}`) {
    const shellHtml = await loadShellHtml(env, req.url, "/_edge_shells/org-portal.html");
    if (!shellHtml) return null;
    const brand = cached.payload;
    const titleSuffix = brand.removePoweredBy ? "" : " | Powered by Veyrai";
    const safeTitle = escapeHtmlAttr(`${brand.displayName}${titleSuffix}`);
    const faviconTag = brand.faviconUrl
      ? `<link rel="icon" href="${escapeHtmlAttr(brand.faviconUrl)}" />`
      : "";
    const styleVars = `<style>:root{--veyrai-primary:${escapeHtmlAttr(brand.primaryColor)};--veyrai-secondary:${escapeHtmlAttr(brand.secondaryColor)};--veyrai-accent:${escapeHtmlAttr(brand.accentColor)};}</style>`;
    const injectScript = `<script>window.__VEYRAI_INITIAL_PORTAL__=${safeJsonForInlineScript(brand)};</script>`;
    const personalizedHtml = shellHtml
      .replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>${faviconTag}${styleVars}`)
      .replace("</head>", `${injectScript}</head>`);
    return new Response(personalizedHtml, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", ...PRIVATE_NO_STORE_HEADERS },
    });
  }

  return null;
}

export async function handleOrgDomainsEdge(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const isFounder = isFounderActor(session);
  const body = req.method === "GET" ? {} : ((await req.json().catch(() => ({}))) as Record<string, any>);
  const requestedOrgId = url.searchParams.get("orgId") || body.orgId || session.orgId;
  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);

  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden: Organization access denied." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const role = membership?.orgRole || "STUDENT_CANDIDATE";

  if (req.method === "GET") {
    if (!hasEnterprisePermission(role, "org:view_workspace") && !isFounder) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    const [domains] = await executeWithTenantRls(
      sql,
      { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
      (txSql) => [
        txSql(
          `SELECT * FROM "OrganizationDomain" WHERE "orgId" = $1 AND "status" <> 'REMOVED' ORDER BY "isPrimary" DESC, "createdAt" DESC`,
          [org.id]
        ),
      ]
    );
    const features = parseEnterpriseFeatures(org.enabledFeaturesJson);
    return jsonResponse(
      {
        success: true,
        orgId: org.id,
        slug: org.slug,
        hostingMode: org.hostingMode || "SUBPATH",
        customDomainEligible: isFounder || features.includes("CUSTOM_DOMAIN"),
        cnameTarget: getEnvVar(env, "VEYRAI_SAAS_CNAME_TARGET") || DEFAULT_SAAS_CNAME_TARGET,
        domains,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!hasEnterprisePermission(role, "org:manage_domains") && !isFounder) {
    return jsonResponse({ error: "Forbidden: Owner or Admin permissions required for domain changes." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  if (url.pathname.endsWith("/verify") && req.method === "POST") {
    const domainId = String(body.domainId || "").trim();
    if (!domainId) return jsonResponse({ error: "domainId is required." }, 400, PRIVATE_NO_STORE_HEADERS);
    const dRows = (await sql(
      `SELECT * FROM "OrganizationDomain" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
      [domainId, org.id]
    )) as Array<Record<string, any>>;
    const dom = dRows[0];
    if (!dom) return jsonResponse({ error: "Domain not found for this organization." }, 404, PRIVATE_NO_STORE_HEADERS);

    const saasZoneActive = Boolean(
      getEnvVar(env, "CLOUDFLARE_SAAS_ZONE_ID") && getEnvVar(env, "CLOUDFLARE_SAAS_API_TOKEN")
    );
    const dnsResult = await verifyDomainDnsRecords({
      hostname: dom.hostname,
      domainType: dom.domainType,
      txtRecordName: dom.txtRecordName,
      txtRecordValue: dom.txtRecordValue,
      cnameTarget: dom.cnameTarget,
      saasZoneActive,
    });

    const forceActivate = isFounder && body.founderForceStatus === "ACTIVE";
    const finalStatus: OrganizationDomainStatus = forceActivate ? "ACTIVE" : dnsResult.nextStatus;
    const finalSsl = forceActivate ? "ACTIVE" : dnsResult.sslStatus;
    const updatedRows = (await sql(
      `UPDATE "OrganizationDomain"
       SET "status" = $2,
           "sslStatus" = $3,
           "lastCheckedAt" = NOW(),
           "verifiedAt" = CASE WHEN $2 = 'ACTIVE' THEN COALESCE("verifiedAt", NOW()) ELSE "verifiedAt" END,
           "failureReason" = $4,
           "updatedAt" = NOW()
       WHERE "id" = $1
       RETURNING *`,
      [dom.id, finalStatus, finalSsl, forceActivate ? null : dnsResult.failureReason]
    )) as Array<Record<string, any>>;

    if (finalStatus === "ACTIVE") {
      await sql(
        `UPDATE "Organization" SET "customDomain" = $2, "hostingMode" = $3, "updatedAt" = NOW() WHERE "id" = $1`,
        [org.id, dom.hostname, dom.domainType === "SUBDOMAIN" ? "SUBDOMAIN" : "CUSTOM_DOMAIN"]
      );
    }

    invalidateTenantHostCache(dom.hostname, org.id);
    await recordOrganizationAuditLog(sql, {
      id: generateId("aud"),
      orgId: org.id,
      actorUserId: session.userId,
      actorEmail: session.email,
      action: finalStatus === "ACTIVE" ? "DOMAIN_VERIFIED" : "DOMAIN_CHECKED",
      targetType: "ORGANIZATION_DOMAIN",
      targetId: dom.id,
      summary: `Checked ${dom.hostname} -> ${finalStatus}`,
      details: { ...dnsResult, forceActivate },
      ipAddress: getClientIp(req),
    });

    return jsonResponse(
      { success: true, domain: updatedRows[0], dnsCheck: dnsResult },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (req.method === "POST") {
    const features = parseEnterpriseFeatures(org.enabledFeaturesJson);
    const hostingModeReq = String(body.hostingMode || "").toUpperCase();
    const validation = validateEnterpriseHostname(body.hostname || "");
    if (!validation.valid || !validation.hostname || !validation.domainType) {
      return jsonResponse({ error: validation.error || "Invalid hostname." }, 400, PRIVATE_NO_STORE_HEADERS);
    }
    if (validation.domainType === "CUSTOM_DOMAIN" && !isFounder && !features.includes("CUSTOM_DOMAIN")) {
      return jsonResponse(
        { error: "Custom external domains require the CUSTOM_DOMAIN plan entitlement. Subpath /p/[slug] and subdomain setup remain available." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const existing = (await sql(
      `SELECT "id", "orgId", "status" FROM "OrganizationDomain" WHERE lower("hostname") = $1 LIMIT 1`,
      [validation.hostname]
    )) as Array<Record<string, any>>;
    if (existing[0] && existing[0].status !== "REMOVED" && existing[0].orgId !== org.id) {
      return jsonResponse(
        { error: "This hostname is already claimed by another organization." },
        409,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const cnameTarget = getEnvVar(env, "VEYRAI_SAAS_CNAME_TARGET") || DEFAULT_SAAS_CNAME_TARGET;
    const tokenHex = (await sha256Hex(`${org.id}:${validation.hostname}:${crypto.randomUUID()}`)).slice(0, 24);
    const instructions = buildDomainVerificationRecords({
      hostname: validation.hostname,
      domainType: validation.domainType,
      txtToken: tokenHex,
      cnameTarget,
    });
    const initialStatus: OrganizationDomainStatus =
      validation.domainType === "SUBDOMAIN" ? "PENDING_DNS" : "PENDING_OWNERSHIP_VERIFICATION";
    const id = existing[0]?.id || generateId("dom");

    const rows = (await sql(
      `INSERT INTO "OrganizationDomain"
       ("id", "orgId", "hostname", "domainType", "status", "verificationMethod", "txtRecordName", "txtRecordValue", "cnameTarget", "isPrimary", "sslStatus", "metadataJson", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, 'DNS_TXT_CNAME', $6, $7, $8, $9, 'PENDING', $10, NOW())
       ON CONFLICT ("hostname") DO UPDATE SET
         "status" = EXCLUDED."status",
         "txtRecordName" = EXCLUDED."txtRecordName",
         "txtRecordValue" = EXCLUDED."txtRecordValue",
         "cnameTarget" = EXCLUDED."cnameTarget",
         "failureReason" = NULL,
         "updatedAt" = NOW()
       RETURNING *`,
      [
        id,
        org.id,
        validation.hostname,
        validation.domainType,
        initialStatus,
        instructions.txtRecordName,
        instructions.txtRecordValue,
        cnameTarget,
        Boolean(body.isPrimary ?? true),
        JSON.stringify({ requestedBy: session.email, instructions: instructions.steps }),
      ]
    )) as Array<Record<string, any>>;

    const nextMode = hostingModeReq || (validation.domainType === "SUBDOMAIN" ? "SUBDOMAIN" : "CUSTOM_DOMAIN");
    await sql(`UPDATE "Organization" SET "hostingMode" = $2, "updatedAt" = NOW() WHERE "id" = $1`, [org.id, nextMode]);

    invalidateTenantHostCache(validation.hostname, org.id);
    await recordOrganizationAuditLog(sql, {
      id: generateId("aud"),
      orgId: org.id,
      actorUserId: session.userId,
      actorEmail: session.email,
      action: "DOMAIN_ADDED",
      targetType: "ORGANIZATION_DOMAIN",
      targetId: rows[0]?.id || id,
      summary: `Registered ${validation.hostname} (${validation.domainType})`,
      details: { hostname: validation.hostname, domainType: validation.domainType },
      ipAddress: getClientIp(req),
    });

    return jsonResponse({ success: true, domain: rows[0], instructions }, 201, PRIVATE_NO_STORE_HEADERS);
  }

  if (req.method === "PATCH") {
    const domainId = String(body.domainId || "").trim();
    const nextStatus = String(body.status || "").toUpperCase();
    if (!domainId || !["ACTIVE", "SUSPENDED", "REMOVED"].includes(nextStatus)) {
      return jsonResponse({ error: "Valid domainId and status (ACTIVE|SUSPENDED|REMOVED) required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }
    if (nextStatus === "ACTIVE" && !isFounder) {
      return jsonResponse({ error: "Use /verify to activate a verified domain." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    const rows = (await sql(
      `UPDATE "OrganizationDomain" SET "status" = $3, "updatedAt" = NOW() WHERE "id" = $1 AND "orgId" = $2 RETURNING *`,
      [domainId, org.id, nextStatus]
    )) as Array<Record<string, any>>;
    if (!rows[0]) return jsonResponse({ error: "Domain not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    invalidateTenantHostCache(rows[0].hostname, org.id);
    await recordOrganizationAuditLog(sql, {
      id: generateId("aud"),
      orgId: org.id,
      actorUserId: session.userId,
      actorEmail: session.email,
      action: `DOMAIN_${nextStatus}`,
      targetType: "ORGANIZATION_DOMAIN",
      targetId: domainId,
      summary: `Changed domain ${rows[0].hostname} status to ${nextStatus}`,
      ipAddress: getClientIp(req),
    });
    return jsonResponse({ success: true, domain: rows[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  return jsonResponse({ error: "Method not allowed" }, 405, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgWhiteLabelEdge(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const isFounder = isFounderActor(session);
  const body = req.method === "GET" ? {} : ((await req.json().catch(() => ({}))) as Record<string, any>);
  const requestedOrgId = url.searchParams.get("orgId") || body.orgId || session.orgId;
  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);

  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const role = membership?.orgRole || "STUDENT_CANDIDATE";
  const envelope = parseWhiteLabelEnvelope(org);

  if (req.method === "GET") {
    return jsonResponse(
      {
        success: true,
        orgId: org.id,
        slug: org.slug,
        hostingMode: org.hostingMode || "SUBPATH",
        enterprisePlanName: org.enterprisePlanName || org.plan,
        concurrencyLimit: Number(org.concurrencyLimit || 25),
        storageLimitMb: Number(org.storageLimitMb || 512),
        aiConfig: (() => { try { return JSON.parse(org.aiConfigJson || "{}"); } catch { return {}; } })(),
        proctoringPolicy: (() => { try { return JSON.parse(org.proctoringPolicyJson || "{}"); } catch { return {}; } })(),
        enabledFeatures: parseEnterpriseFeatures(org.enabledFeaturesJson),
        allowedFeaturePool: getEnterprisePlanFeaturePool(org.plan, envelope.whiteLabelContractEnabled),
        whiteLabel: envelope,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!hasEnterprisePermission(role, "org:manage_branding") && !isFounder) {
    return jsonResponse({ error: "Forbidden: Branding requires Owner or Admin permissions." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  let nextEnvelope;
  try {
    nextEnvelope = applySanitizedWhiteLabelUpdate(envelope, body, {
      publishNow: body.publishNow !== false,
      founderActor: isFounder,
    });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || "Invalid white-label branding input." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const pub = nextEnvelope.publishedSnapshot;
  const nextHostingMode =
    body.hostingMode && ["SUBPATH", "SUBDOMAIN", "CUSTOM_DOMAIN"].includes(String(body.hostingMode).toUpperCase())
      ? String(body.hostingMode).toUpperCase()
      : org.hostingMode || "SUBPATH";

  const proctoringJson =
    body.proctoringPolicy && typeof body.proctoringPolicy === "object"
      ? JSON.stringify(body.proctoringPolicy).slice(0, 4000)
      : org.proctoringPolicyJson || "{}";
  const aiJson =
    body.aiConfig && typeof body.aiConfig === "object"
      ? JSON.stringify(body.aiConfig).slice(0, 4000)
      : org.aiConfigJson || "{}";

  const nextFeaturesJson =
    isFounder && Array.isArray(body.enabledFeatures)
      ? JSON.stringify(parseEnterpriseFeatures(body.enabledFeatures) as EnterpriseFeatureKey[])
      : org.enabledFeaturesJson;

  const updated = (await sql(
    `UPDATE "Organization"
     SET "displayName" = $2,
         "logoUrl" = $3,
         "primaryColor" = $4,
         "secondaryColor" = $5,
         "aiInterviewerName" = $6,
         "welcomeMessage" = $7,
         "whiteLabelConfigJson" = $8,
         "hostingMode" = $9,
         "proctoringPolicyJson" = $10,
         "aiConfigJson" = $11,
         "enabledFeaturesJson" = $12,
         "enterprisePlanName" = COALESCE($13, "enterprisePlanName"),
         "concurrencyLimit" = COALESCE($14, "concurrencyLimit"),
         "storageLimitMb" = COALESCE($15, "storageLimitMb"),
         "updatedAt" = NOW()
     WHERE "id" = $1
     RETURNING *`,
    [
      org.id,
      pub.displayName,
      pub.logoDarkUrl || pub.logoLightUrl,
      pub.primaryColor,
      pub.secondaryColor,
      pub.aiInterviewerName,
      pub.welcomeMessage,
      JSON.stringify(nextEnvelope),
      nextHostingMode,
      proctoringJson,
      aiJson,
      nextFeaturesJson,
      isFounder && body.enterprisePlanName ? String(body.enterprisePlanName).slice(0, 80) : null,
      isFounder && Number.isFinite(Number(body.concurrencyLimit)) ? Math.max(1, Math.min(5000, Number(body.concurrencyLimit))) : null,
      isFounder && Number.isFinite(Number(body.storageLimitMb)) ? Math.max(64, Math.min(1048576, Number(body.storageLimitMb))) : null,
    ]
  )) as Array<Record<string, any>>;

  invalidateTenantHostCache(org.customDomain, org.id);
  await recordOrganizationAuditLog(sql, {
    id: generateId("aud"),
    orgId: org.id,
    actorUserId: session.userId,
    actorEmail: session.email,
    action: body.publishNow === false ? "BRANDING_SAVED_DRAFT" : "BRANDING_PUBLISHED",
    summary: body.publishNow === false ? "Saved white-label branding draft" : "Published white-label branding update",
    details: { displayName: pub.displayName, hostingMode: nextHostingMode, removePoweredBy: pub.removePoweredBy },
    ipAddress: getClientIp(req),
  });

  return jsonResponse(
    {
      success: true,
      organization: updated[0],
      whiteLabel: nextEnvelope,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleOrgAnalyticsEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const isFounder = isFounderActor(session);
  const requestedOrgId = url.searchParams.get("orgId") || session.orgId;
  const department = (url.searchParams.get("department") || "").trim();
  const academicYear = (url.searchParams.get("academicYear") || "").trim();
  const format = (url.searchParams.get("format") || "json").toLowerCase();

  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);
  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const role = membership?.orgRole || "STUDENT_CANDIDATE";
  if (!hasEnterprisePermission(role, "org:view_analytics") && !isFounder) {
    return jsonResponse({ error: "Forbidden: Institutional analytics access requires Placement/Admin/Trainer role." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const monthKey = new Date().toISOString().slice(0, 7);
  const [members, interviews, usageRows] = await executeWithTenantRls(
    sql,
    { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
    (txSql) => [
      txSql(
        `SELECT m."userId", m."orgRole", m."status", m."department", m."academicYear", m."cohortLabel", m."rollNumber", u."name", u."email"
         FROM "OrganizationMember" m
         JOIN "User" u ON u."id" = m."userId"
         WHERE m."orgId" = $1
         ORDER BY m."department" NULLS LAST, u."name" ASC`,
        [org.id]
      ),
      txSql(
        `SELECT i."id", i."userId", i."role", i."status", i."interviewType", i."createdAt", i."completedAt",
                r."problemSolvingObservations"
         FROM "Interview" i
         LEFT JOIN "InterviewReport" r ON r."interviewId" = i."id"
         WHERE i."orgId" = $1
         ORDER BY i."createdAt" DESC
         LIMIT 500`,
        [org.id]
      ),
      txSql(`SELECT * FROM "OrganizationUsageMonthly" WHERE "orgId" = $1 AND "monthKey" = $2 LIMIT 1`, [org.id, monthKey]),
    ]
  );

  const memberMap = new Map<string, any>();
  for (const m of members as any[]) memberMap.set(m.userId, m);

  const filteredMembers = (members as any[]).filter((m) => {
    if (department && String(m.department || "") !== department) return false;
    if (academicYear && String(m.academicYear || "") !== academicYear) return false;
    return true;
  });
  const allowedUserIds = new Set(filteredMembers.map((m) => m.userId));
  const scopedInterviews = (interviews as any[])
    .filter((i) => (!department && !academicYear ? true : allowedUserIds.has(i.userId)))
    .map((i) => {
      let overallScore: number | null = null;
      try {
        const obs = JSON.parse(String(i.problemSolvingObservations || "{}"));
        if (typeof obs?.rubricScores?.overallScore === "number") {
          overallScore = Math.round(obs.rubricScores.overallScore * 10) / 10;
        }
      } catch {}
      return { ...i, overallScore };
    });

  const scored = scopedInterviews
    .map((i) => Number(i.overallScore))
    .filter((s) => Number.isFinite(s) && s > 0);
  const avgScore = scored.length > 0 ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10 : null;
  const completedCount = scopedInterviews.filter((i) => i.status === "COMPLETED").length;

  const deptStatsMap = new Map<string, { department: string; learners: number; assessments: number; completed: number; scores: number[] }>();
  for (const m of filteredMembers) {
    const dept = m.department || "Unassigned";
    if (!deptStatsMap.has(dept)) {
      deptStatsMap.set(dept, { department: dept, learners: 0, assessments: 0, completed: 0, scores: [] });
    }
    deptStatsMap.get(dept)!.learners += 1;
  }
  for (const iv of scopedInterviews) {
    const m = memberMap.get(iv.userId);
    const dept = m?.department || "Unassigned";
    if (!deptStatsMap.has(dept)) {
      deptStatsMap.set(dept, { department: dept, learners: 0, assessments: 0, completed: 0, scores: [] });
    }
    const bucket = deptStatsMap.get(dept)!;
    bucket.assessments += 1;
    if (iv.status === "COMPLETED") bucket.completed += 1;
    const sc = Number(iv.overallScore);
    if (Number.isFinite(sc) && sc > 0) bucket.scores.push(sc);
  }

  const departmentBreakdown = Array.from(deptStatsMap.values()).map((d) => ({
    department: d.department,
    learners: d.learners,
    assessments: d.assessments,
    completed: d.completed,
    averageScore: d.scores.length ? Math.round((d.scores.reduce((a, b) => a + b, 0) / d.scores.length) * 10) / 10 : null,
  }));

  if (format === "csv") {
    if (!hasEnterprisePermission(role, "org:export_reports") && !isFounder) {
      return jsonResponse({ error: "Forbidden: Export requires Placement/Admin access." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    const csvCell = (val: unknown) => {
      const s = String(val ?? "").replace(/"/g, '""');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe}"`;
    };
    const header = ["Department", "AcademicYear", "RollNumber", "MemberName", "Role", "Status", "InterviewCount", "CompletedCount", "LatestScore"];
    const lines = [header.join(",")];
    for (const m of filteredMembers) {
      const uIvs = scopedInterviews.filter((i) => i.userId === m.userId);
      const uComp = uIvs.filter((i) => i.status === "COMPLETED");
      const latestScore = uIvs.find((i) => Number.isFinite(Number(i.overallScore)))?.overallScore ?? "";
      lines.push(
        [
          m.department || "",
          m.academicYear || "",
          m.rollNumber || "",
          m.name || "",
          m.orgRole,
          m.status,
          uIvs.length,
          uComp.length,
          latestScore,
        ]
          .map(csvCell)
          .join(",")
      );
    }
    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${org.slug}-placement-readiness.csv"`,
        ...PRIVATE_NO_STORE_HEADERS,
      },
    });
  }

  const uRow = (usageRows as any[])[0] || {};
  const quotaStatus = evaluateQuotaAlertLevel(
    Number(uRow.interviewsCreated || 0),
    Number(org.monthlyInterviewLimit || 50)
  );
  const storageStatus = evaluateStorageUsage(
    Number(uRow.storageBytesUsed || 0),
    Number(org.storageLimitMb || 512)
  );

  return jsonResponse(
    {
      success: true,
      orgId: org.id,
      readinessDisclaimer:
        "Assessment scores reflect observed technical demonstration during AI and coding rounds and do not guarantee employment or placement outcomes.",
      summary: {
        totalMembers: filteredMembers.length,
        activeLearners: filteredMembers.filter((m) => m.orgRole === "STUDENT_CANDIDATE" && m.status === "ACTIVE").length,
        assessmentsTotal: scopedInterviews.length,
        assessmentsCompleted: completedCount,
        completionRatePct: scopedInterviews.length > 0 ? Math.round((completedCount / scopedInterviews.length) * 100) : 0,
        averageReadinessScore: avgScore,
      },
      departmentBreakdown,
      metering: {
        monthKey,
        interviewsCreated: Number(uRow.interviewsCreated || 0),
        interviewsCompleted: Number(uRow.interviewsCompleted || 0),
        monthlyInterviewLimit: Number(org.monthlyInterviewLimit || 50),
        aiRequestsCount: Number(uRow.aiRequestsCount || 0),
        aiTokensTotal: Number(uRow.aiTokensTotal || 0),
        voiceSeconds: Number(uRow.voiceSeconds || 0),
        sttSeconds: Number(uRow.sttSeconds || 0),
        ttsSeconds: Number(uRow.ttsSeconds || 0),
        codingExecutionsCount: Number(uRow.codingExecutionsCount || 0),
        codingExecutionSeconds: Number(uRow.codingExecutionSeconds || 0),
        ...quotaStatus,
        ...storageStatus,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleOrgProctoringReviewsEdge(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const isFounder = isFounderActor(session);
  const body = req.method === "GET" ? {} : ((await req.json().catch(() => ({}))) as Record<string, any>);
  const requestedOrgId = url.searchParams.get("orgId") || body.orgId || session.orgId;
  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);

  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const role = membership?.orgRole || "STUDENT_CANDIDATE";

  if (req.method === "GET") {
    if (!hasEnterprisePermission(role, "org:view_analytics") && !isFounder) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    const [rows] = (await executeWithTenantRls(
      sql,
      { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
      (txSql) => [
        txSql(
          `SELECT i."id" AS "interviewId", i."role" AS "interviewRole", i."status" AS "interviewStatus", i."blueprint",
                  i."createdAt", u."name" AS "candidateName",
                  d."id" AS "decisionId", d."status" AS "reviewStatus", d."notes" AS "reviewNotes",
                  d."reviewerEmail", d."reviewedAt", d."accommodationApplied", d."consentRecordedAt", d."retentionExpiresAt"
           FROM "Interview" i
           JOIN "User" u ON u."id" = i."userId"
           LEFT JOIN "InterviewReviewDecision" d ON d."interviewId" = i."id"
           WHERE i."orgId" = $1
           ORDER BY i."createdAt" DESC
           LIMIT 100`,
          [org.id]
        ),
      ]
    )) as [Array<Record<string, any>>];

    const items = rows.map((r) => {
      let integritySummary: Record<string, any> = {};
      try {
        const bp = JSON.parse(r.blueprint || "{}");
        integritySummary = bp.integritySummary || {};
      } catch {
        integritySummary = {};
      }
      return {
        interviewId: r.interviewId,
        candidateName: r.candidateName,
        interviewRole: r.interviewRole,
        interviewStatus: r.interviewStatus,
        createdAt: r.createdAt,
        riskTier: integritySummary.riskTier || "LOW",
        overallFlag: integritySummary.overallFlag || "NORMAL",
        confirmedEvents: {
          fullscreenExits: Number(integritySummary.fullscreenExits || 0),
          tabSwitches: Number(integritySummary.tabSwitches || 0),
          pastesRecorded: Number(integritySummary.pastesRecorded || 0),
          blockedPastesCount: Number(integritySummary.blockedPastesCount || 0),
          concurrentSessions: Number(integritySummary.concurrentSessions || 0),
        },
        probabilisticObservations: {
          cameraAnomalies: Number(integritySummary.cameraAnomalies || 0),
          readingGlancesCount: Number(integritySummary.readingGlancesCount || 0),
          phoneDetections: Number(integritySummary.phoneDetections || 0),
          multiFaceEvents: Number(integritySummary.multiFaceEvents || 0),
        },
        reviewStatus: r.reviewStatus || (integritySummary.overallFlag === "MANUAL_REVIEW_RECOMMENDED" ? "PENDING_REVIEW" : "NONE"),
        reviewNotes: r.reviewNotes || "",
        reviewerEmail: r.reviewerEmail || null,
        reviewedAt: r.reviewedAt || null,
        accommodationApplied: r.accommodationApplied || null,
        consentRecordedAt: r.consentRecordedAt || null,
        retentionExpiresAt: r.retentionExpiresAt || null,
      };
    });

    return jsonResponse(
      {
        success: true,
        policyDisclaimer:
          "Automated behavioral signals are advisory observations, never proof of misconduct. Flagged assessments require human review.",
        reviews: items,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!hasEnterprisePermission(role, "org:manage_proctoring_reviews") && !isFounder) {
    return jsonResponse({ error: "Forbidden: Human review decision permission required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const interviewId = String(body.interviewId || "").trim();
  const status = String(body.status || "").toUpperCase();
  const notes = String(body.notes || "").trim().slice(0, 1000);
  const accommodationApplied = body.accommodationApplied ? String(body.accommodationApplied).trim().slice(0, 120) : null;

  if (!interviewId || !["PENDING_REVIEW", "CLEARED", "FLAGGED_CONFIRMED", "INVALIDATED", "ACCOMMODATED"].includes(status)) {
    return jsonResponse({ error: "Valid interviewId and review status required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  if (!notes || notes.length < 3) {
    return jsonResponse({ error: "A human review rationale note is required for auditability." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const [ivRows] = (await executeWithTenantRls(
    sql,
    { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
    (txSql) => [
      txSql(`SELECT "id", "orgId", "userId" FROM "Interview" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`, [interviewId, org.id]),
    ]
  )) as [Array<Record<string, any>>];
  if (!ivRows[0]) {
    return jsonResponse({ error: "Interview not found in this organization." }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const retentionDays = Math.max(7, Math.min(1825, Number(org.privacyRetentionDays || 365)));
  const retentionExpiresAt = new Date(Date.now() + retentionDays * 86_400_000).toISOString();

  const [saved] = (await executeWithTenantRls(
    sql,
    { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
    (txSql) => [
      txSql(
        `INSERT INTO "InterviewReviewDecision"
         ("id", "orgId", "interviewId", "candidateUserId", "status", "reviewerUserId", "reviewerEmail", "notes", "consentRecordedAt", "retentionExpiresAt", "accommodationApplied", "reviewedAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), $9::timestamptz, $10, NOW(), NOW())
         ON CONFLICT ("interviewId") DO UPDATE SET
           "status" = EXCLUDED."status",
           "reviewerUserId" = EXCLUDED."reviewerUserId",
           "reviewerEmail" = EXCLUDED."reviewerEmail",
           "notes" = EXCLUDED."notes",
           "accommodationApplied" = COALESCE(EXCLUDED."accommodationApplied", "InterviewReviewDecision"."accommodationApplied"),
           "reviewedAt" = NOW(),
           "updatedAt" = NOW()
         RETURNING *`,
        [
          generateId("rev"),
          org.id,
          interviewId,
          ivRows[0].userId,
          status,
          session.userId,
          session.email,
          notes,
          retentionExpiresAt,
          accommodationApplied,
        ]
      ),
    ]
  )) as [Array<Record<string, any>>];

  await recordOrganizationAuditLog(sql, {
    id: generateId("aud"),
    orgId: org.id,
    actorUserId: session.userId,
    actorEmail: session.email,
    action: "PROCTORING_REVIEW_DECISION",
    targetType: "INTERVIEW",
    targetId: interviewId,
    summary: `Human review marked ${status}`,
    details: { status, accommodationApplied },
    ipAddress: getClientIp(req),
  });

  return jsonResponse({ success: true, decision: saved[0] }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgMembersDirectoryPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const isFounder = isFounderActor(session);
  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const requestedOrgId = body.orgId || session.orgId;
  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);
  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const actorRole = membership?.orgRole || "STUDENT_CANDIDATE";
  if (!hasEnterprisePermission(actorRole, "org:manage_members") && !isFounder) {
    return jsonResponse({ error: "Forbidden: Member directory management requires Owner or Admin access." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const memberIds: string[] = Array.isArray(body.memberIds)
    ? body.memberIds.map((x: unknown) => String(x || "").trim()).filter(Boolean)
    : body.memberId
    ? [String(body.memberId).trim()]
    : [];
  if (memberIds.length === 0 || memberIds.length > 200) {
    return jsonResponse({ error: "Provide 1 to 200 memberIds." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const nextRole = body.orgRole ? normalizeEnterpriseRole(body.orgRole) : null;
  if (nextRole === "ORG_OWNER" && actorRole !== "ORG_OWNER" && !isFounder) {
    return jsonResponse({ error: "Only an Owner or Founder can promote to ORG_OWNER." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const nextStatus = body.status && ["ACTIVE", "SUSPENDED"].includes(String(body.status).toUpperCase())
    ? String(body.status).toUpperCase()
    : null;
  const department = body.department !== undefined ? String(body.department || "").trim().slice(0, 80) : undefined;
  const academicYear = body.academicYear !== undefined ? String(body.academicYear || "").trim().slice(0, 32) : undefined;
  const cohortLabel = body.cohortLabel !== undefined ? String(body.cohortLabel || "").trim().slice(0, 80) : undefined;
  const rollNumber = body.rollNumber !== undefined ? String(body.rollNumber || "").trim().slice(0, 48) : undefined;
  const accommodationsJson =
    body.accommodations && typeof body.accommodations === "object"
      ? JSON.stringify(body.accommodations).slice(0, 1000)
      : undefined;

  let updatedCount = 0;
  for (const mId of memberIds) {
    const res = (await sql(
      `UPDATE "OrganizationMember"
       SET "orgRole" = COALESCE($3, "orgRole"),
           "status" = COALESCE($4, "status"),
           "department" = CASE WHEN $5::text IS NOT NULL THEN NULLIF($5::text, '') ELSE "department" END,
           "academicYear" = CASE WHEN $6::text IS NOT NULL THEN NULLIF($6::text, '') ELSE "academicYear" END,
           "cohortLabel" = CASE WHEN $7::text IS NOT NULL THEN NULLIF($7::text, '') ELSE "cohortLabel" END,
           "rollNumber" = CASE WHEN $8::text IS NOT NULL THEN NULLIF($8::text, '') ELSE "rollNumber" END,
           "accommodationsJson" = COALESCE($9, "accommodationsJson"),
           "updatedAt" = NOW()
       WHERE "id" = $1 AND "orgId" = $2
       RETURNING "id"`,
      [
        mId,
        org.id,
        nextRole,
        nextStatus,
        department ?? null,
        academicYear ?? null,
        cohortLabel ?? null,
        rollNumber ?? null,
        accommodationsJson ?? null,
      ]
    )) as Array<Record<string, any>>;
    if (res[0]) updatedCount += 1;
  }

  await recordOrganizationAuditLog(sql, {
    id: generateId("aud"),
    orgId: org.id,
    actorUserId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_DIRECTORY_UPDATED",
    summary: `Updated ${updatedCount} member(s) in directory`,
    details: { memberCount: updatedCount, nextRole, nextStatus, department, academicYear },
    ipAddress: getClientIp(req),
  });

  return jsonResponse({ success: true, updatedCount }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgByokEdge(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const isFounder = isFounderActor(session);
  const body = req.method === "GET" ? {} : ((await req.json().catch(() => ({}))) as Record<string, any>);
  const requestedOrgId = url.searchParams.get("orgId") || body.orgId || session.orgId;
  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);
  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const role = membership?.orgRole || "STUDENT_CANDIDATE";

  if (req.method === "GET") {
    if (!hasEnterprisePermission(role, "org:manage_byok") && !isFounder) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }
    const [creds] = (await executeWithTenantRls(
      sql,
      { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
      (txSql) => [
        txSql(
          `SELECT "id", "provider", "keyFingerprint", "status", "updatedAt" FROM "OrganizationByokCredential" WHERE "orgId" = $1 ORDER BY "provider" ASC`,
          [org.id]
        ),
      ]
    )) as [Array<Record<string, any>>];
    return jsonResponse({ success: true, orgId: org.id, credentials: creds }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (!hasEnterprisePermission(role, "org:manage_byok") && !isFounder) {
    return jsonResponse({ error: "Forbidden: BYOK requires Owner or Admin access." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const provider = String(body.provider || url.searchParams.get("provider") || "").toUpperCase() as ByokProvider;
  if (!SUPPORTED_BYOK_PROVIDERS.includes(provider)) {
    return jsonResponse({ error: `Provider must be one of: ${SUPPORTED_BYOK_PROVIDERS.join(", ")}` }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  if (req.method === "DELETE") {
    await executeWithTenantRls(
      sql,
      { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
      (txSql) => [
        txSql(`DELETE FROM "OrganizationByokCredential" WHERE "orgId" = $1 AND "provider" = $2`, [org.id, provider]),
      ]
    );
    await recordOrganizationAuditLog(sql, {
      id: generateId("aud"),
      orgId: org.id,
      actorUserId: session.userId,
      actorEmail: session.email,
      action: "BYOK_REVOKED",
      targetType: "BYOK",
      targetId: provider,
      summary: `Removed BYOK credential for ${provider}`,
      ipAddress: getClientIp(req),
    });
    return jsonResponse({ success: true, provider, status: "REVOKED" }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const features = parseEnterpriseFeatures(org.enabledFeaturesJson);
  if (!isFounder && !features.includes("BYOK_AI")) {
    return jsonResponse({ error: "BYOK_AI feature is not enabled on this organization plan." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  let cleanKey: string;
  try {
    cleanKey = validateRawByokKey(provider, body.apiKey || "");
  } catch (err: any) {
    return jsonResponse({ error: err?.message || "Invalid API key." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sealed = await encryptByokSecret({
    masterSecret: getByokMasterSecret(env),
    orgId: org.id,
    plaintextKey: cleanKey,
  });

  const [rows] = (await executeWithTenantRls(
    sql,
    { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
    (txSql) => [
      txSql(
        `INSERT INTO "OrganizationByokCredential" ("id", "orgId", "provider", "encryptedKey", "keyFingerprint", "status", "updatedByUserId", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, NOW())
         ON CONFLICT ("orgId", "provider") DO UPDATE SET
           "encryptedKey" = EXCLUDED."encryptedKey",
           "keyFingerprint" = EXCLUDED."keyFingerprint",
           "status" = 'ACTIVE',
           "updatedByUserId" = EXCLUDED."updatedByUserId",
           "updatedAt" = NOW()
         RETURNING "id", "provider", "keyFingerprint", "status", "updatedAt"`,
        [generateId("byok"), org.id, provider, sealed.encryptedKey, sealed.keyFingerprint, session.userId]
      ),
    ]
  )) as [Array<Record<string, any>>];

  await recordOrganizationAuditLog(sql, {
    id: generateId("aud"),
    orgId: org.id,
    actorUserId: session.userId,
    actorEmail: session.email,
    action: "BYOK_UPDATED",
    targetType: "BYOK",
    targetId: provider,
    summary: `Configured encrypted BYOK credential for ${provider} (${sealed.keyFingerprint})`,
    ipAddress: getClientIp(req),
  });

  return jsonResponse({ success: true, credential: rows[0] }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgAuditLogsEdgeGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const isFounder = isFounderActor(session);
  const requestedOrgId = url.searchParams.get("orgId") || session.orgId;
  const { org, membership } = await resolveOrgAndMembership(sql, session.userId, requestedOrgId, isFounder);
  if (!org || (!membership && !isFounder)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const role = membership?.orgRole || "STUDENT_CANDIDATE";
  if (!hasEnterprisePermission(role, "org:view_analytics") && !isFounder) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const [logs] = (await executeWithTenantRls(
    sql,
    { orgId: org.id, userId: session.userId, isPlatformAdmin: isFounder },
    (txSql) => [
      txSql(
        `SELECT "id", "actorEmail", "action", "targetType", "targetId", "summary", "createdAt"
         FROM "OrganizationAuditLog"
         WHERE "orgId" = $1
         ORDER BY "createdAt" DESC
         LIMIT 60`,
        [org.id]
      ),
    ]
  )) as [Array<Record<string, any>>];

  return jsonResponse({ success: true, orgId: org.id, logs }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleCrossDomainAuthHandoff(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  action: "start" | "redeem"
): Promise<Response> {
  const sql = getSql(env);
  const authSecret = getAuthSecret(env);
  if (!sql || !authSecret) {
    return jsonResponse({ error: "Auth infrastructure unavailable." }, 500, PRIVATE_NO_STORE_HEADERS);
  }

  if (action === "start") {
    const session = await verifyEdgeSession(req, env, ctx);
    if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const rawTarget = String(body.targetOrigin || "").trim();
    const returnPath = String(body.returnPath || "/dashboard");
    const safeReturn = returnPath.startsWith("/") && !returnPath.startsWith("//") ? returnPath : "/dashboard";

    let targetUrl: URL;
    try {
      targetUrl = new URL(rawTarget);
    } catch {
      return jsonResponse({ error: "Valid targetOrigin URL required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }
    const cleanTargetHost = normalizeRawHostname(targetUrl.hostname);
    if (targetUrl.protocol !== "https:" && cleanTargetHost !== "localhost") {
      return jsonResponse({ error: "Target origin must use HTTPS." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    // Verify target hostname belongs to an ACTIVE verified org domain (prevents open redirect / token phishing!)
    const domRows = (await sql(
      `SELECT d."orgId", o."slug", o."status" AS "orgStatus", d."status" AS "domStatus"
       FROM "OrganizationDomain" d
       JOIN "Organization" o ON o."id" = d."orgId"
       WHERE lower(d."hostname") = $1 AND d."status" = 'ACTIVE' AND o."status" = 'ACTIVE'
       LIMIT 1`,
      [cleanTargetHost]
    )) as Array<Record<string, any>>;

    const targetOrg = domRows[0];
    if (!targetOrg) {
      return jsonResponse(
        { error: "Target custom domain is not an ACTIVE verified portal hostname." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const rawCode = `${crypto.randomUUID()}.${crypto.randomUUID()}`;
    const codeHash = await sha256Hex(rawCode);
    const expiresAt = new Date(Date.now() + 90_000).toISOString();

    await sql(
      `INSERT INTO "OrganizationAuthHandoff" ("id", "codeHash", "userId", "orgId", "targetOrigin", "returnPath", "expiresAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
      [generateId("hnd"), codeHash, session.userId, targetOrg.orgId, targetUrl.origin, safeReturn, expiresAt]
    );

    return jsonResponse(
      {
        success: true,
        handoffUrl: `${targetUrl.origin}/api/auth/handoff/redeem?code=${encodeURIComponent(rawCode)}`,
        expiresAt,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  // REDEEM: Single-use atomic consumption bound strictly to request Host/origin
  const reqUrl = new URL(req.url);
  const rawCode = reqUrl.searchParams.get("code") || "";
  if (!rawCode || rawCode.length < 16) {
    return jsonResponse({ error: "Invalid handoff code." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  const currentHost = normalizeRawHostname(req.headers.get("host") || reqUrl.host);
  const codeHash = await sha256Hex(rawCode);

  const consumedRows = (await sql(
    `UPDATE "OrganizationAuthHandoff"
     SET "consumedAt" = NOW()
     WHERE "codeHash" = $1
       AND "consumedAt" IS NULL
       AND "expiresAt" > NOW()
     RETURNING *`,
    [codeHash]
  )) as Array<Record<string, any>>;

  const handoff = consumedRows[0];
  if (!handoff) {
    return jsonResponse({ error: "Handoff code expired, invalid, or already consumed." }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const expectedHost = normalizeRawHostname(new URL(handoff.targetOrigin).hostname);
  if (expectedHost !== currentHost) {
    return jsonResponse({ error: "Host mismatch during cross-domain handoff." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const userRows = (await sql(
    `SELECT "id", "email", "name", "role", "orgId", "emailVerified" FROM "User" WHERE "id" = $1 LIMIT 1`,
    [handoff.userId]
  )) as Array<Record<string, any>>;
  if (!userRows[0]) {
    return jsonResponse({ error: "Account unavailable." }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const issued = await issueEdgeSessionForUser({
    req,
    sql,
    authSecret,
    user: {
      id: userRows[0].id,
      email: userRows[0].email,
      name: userRows[0].name,
      role: userRows[0].role,
      orgId: handoff.orgId || userRows[0].orgId,
      emailVerified: userRows[0].emailVerified,
    },
    clientIp: getClientIp(req),
    userAgent: req.headers.get("user-agent") || "",
  });

  const safePath =
    String(handoff.returnPath || "/dashboard").startsWith("/") && !String(handoff.returnPath).startsWith("//")
      ? handoff.returnPath
      : "/dashboard";
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${reqUrl.origin}${safePath}`,
      "Set-Cookie": issued.cookieHeader,
      ...PRIVATE_NO_STORE_HEADERS,
    },
  });
}

export async function handleAdminSeedSyntheticDemosPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder role required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const provisioned: Array<Record<string, any>> = [];
  for (const seed of SYNTHETIC_PROSPECTIVE_DEMO_SEEDS) {
    const existing = (await sql(
      `SELECT "id", "slug" FROM "Organization" WHERE "slug" = $1 LIMIT 1`,
      [seed.slug]
    )) as Array<Record<string, any>>;

    const wlConfig = {
      whiteLabelContractEnabled: seed.whiteLabelContractEnabled,
      publishedAt: new Date().toISOString(),
      draftSnapshot: {
        displayName: seed.name,
        logoLightUrl: null,
        logoDarkUrl: null,
        faviconUrl: null,
        primaryColor: seed.primaryColor,
        secondaryColor: seed.secondaryColor,
        accentColor: seed.accentColor,
        fontPreset: "INTER",
        aiInterviewerName: seed.aiInterviewerName,
        welcomeMessage: seed.welcomeMessage,
        loginTitle: seed.loginTitle,
        loginSubtitle: seed.loginSubtitle,
        heroHeadline: seed.heroHeadline,
        heroSubheadline: seed.heroSubheadline,
        footerText: seed.footerText,
        supportEmail: seed.supportEmail,
        privacyUrl: "https://veyrai.world/privacy",
        termsUrl: "https://veyrai.world/terms",
        emailSenderName: seed.name,
        replyToEmail: seed.supportEmail,
        removePoweredBy: seed.removePoweredBy,
      },
      publishedSnapshot: {
        displayName: seed.name,
        logoLightUrl: null,
        logoDarkUrl: null,
        faviconUrl: null,
        primaryColor: seed.primaryColor,
        secondaryColor: seed.secondaryColor,
        accentColor: seed.accentColor,
        fontPreset: "INTER",
        aiInterviewerName: seed.aiInterviewerName,
        welcomeMessage: seed.welcomeMessage,
        loginTitle: seed.loginTitle,
        loginSubtitle: seed.loginSubtitle,
        heroHeadline: seed.heroHeadline,
        heroSubheadline: seed.heroSubheadline,
        footerText: seed.footerText,
        supportEmail: seed.supportEmail,
        privacyUrl: "https://veyrai.world/privacy",
        termsUrl: "https://veyrai.world/terms",
        emailSenderName: seed.name,
        replyToEmail: seed.supportEmail,
        removePoweredBy: seed.removePoweredBy,
      },
    };

    const orgId = existing[0]?.id || generateId("org");
    if (!existing[0]) {
      await sql(
        `INSERT INTO "Organization"
         ("id", "name", "slug", "plan", "organizationType", "status", "displayName", "primaryColor", "secondaryColor",
          "aiInterviewerName", "welcomeMessage", "enabledFeaturesJson", "monthlyInterviewLimit", "partnerTier",
          "commercialModel", "pilotStatus", "hostingMode", "enterprisePlanName", "concurrencyLimit", "storageLimitMb",
          "whiteLabelConfigJson", "partnerConfigJson", "onboardingSource", "approvedByUserId", "approvedAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $2, $6, $7, $8, $9, $10, $11, $12, $13, 'PILOT', $14, $15, $16, $17, $18, $19, 'FOUNDER_SYNTHETIC_DEMO', $20, NOW(), NOW())`,
        [
          orgId,
          seed.name,
          seed.slug,
          seed.plan,
          seed.organizationType,
          seed.primaryColor,
          seed.secondaryColor,
          seed.aiInterviewerName,
          seed.welcomeMessage,
          JSON.stringify(seed.enabledFeatures),
          seed.monthlyInterviewLimit,
          seed.partnerTier,
          seed.commercialModel,
          seed.hostingMode,
          seed.enterprisePlanName,
          seed.concurrencyLimit,
          seed.storageLimitMb,
          JSON.stringify(wlConfig),
          JSON.stringify({ isSyntheticDemo: true, disclaimer: seed.disclaimer, key: seed.key }),
          session.userId,
        ]
      );
    }

    // Seed founder ownership membership + cohort + domain record (all synthetic)
    await sql(
      `INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "department", "updatedAt")
       VALUES ($1, $2, $3, 'ORG_OWNER', 'ACTIVE', 'Platform Administration', NOW())
       ON CONFLICT ("orgId", "userId") DO NOTHING`,
      [generateId("mem"), orgId, session.userId]
    );

    const cnameTarget = getEnvVar(env, "VEYRAI_SAAS_CNAME_TARGET") || DEFAULT_SAAS_CNAME_TARGET;
    const tokenHex = (await sha256Hex(`${orgId}:${seed.demoHostname}`)).slice(0, 24);
    const instructions = buildDomainVerificationRecords({
      hostname: seed.demoHostname,
      domainType: seed.domainType,
      txtToken: tokenHex,
      cnameTarget,
    });
    await sql(
      `INSERT INTO "OrganizationDomain"
       ("id", "orgId", "hostname", "domainType", "status", "verificationMethod", "txtRecordName", "txtRecordValue", "cnameTarget", "isPrimary", "sslStatus", "metadataJson", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, 'DNS_TXT_CNAME', $6, $7, $8, true, 'PENDING', $9, NOW())
       ON CONFLICT ("hostname") DO NOTHING`,
      [
        generateId("dom"),
        orgId,
        seed.demoHostname,
        seed.domainType,
        seed.initialDomainStatus,
        instructions.txtRecordName,
        instructions.txtRecordValue,
        cnameTarget,
        JSON.stringify({ isSyntheticDemo: true, disclaimer: seed.disclaimer }),
      ]
    );

    await sql(
      `INSERT INTO "PartnerCohort" ("id", "orgId", "name", "code", "status", "updatedAt")
       VALUES ($1, $2, $3, $4, 'ACTIVE', NOW())
       ON CONFLICT DO NOTHING`,
      [generateId("coh"), orgId, seed.cohortName, seed.cohortCode]
    );

    await sql(
      `INSERT INTO "AssessmentTemplate"
       ("id", "orgId", "title", "roleTitle", "category", "mode", "difficulty", "durationMinutes", "passingThreshold", "isDefault", "status", "updatedAt")
       VALUES ($1, $2, $3, $4, 'ENTERPRISE_DEMO', 'MIXED', 'MID_LEVEL', 30, 70, true, 'ACTIVE', NOW())
       ON CONFLICT DO NOTHING`,
      [generateId("atpl"), orgId, seed.assessmentTitle, seed.assessmentRoleTitle]
    );

    for (const student of seed.sampleStudents) {
      const existingUsers = (await sql(
        `SELECT "id" FROM "User" WHERE lower("email") = $1 LIMIT 1`,
        [student.email.toLowerCase()]
      )) as Array<Record<string, any>>;
      const sUserId = existingUsers[0]?.id || generateId("usr");
      if (!existingUsers[0]) {
        await sql(
          `INSERT INTO "User" ("id", "email", "passwordHash", "name", "role", "orgId", "trustState", "emailVerified", "updatedAt")
           VALUES ($1, $2, '', $3, 'USER', $4, 'TRUSTED_ACTIVE', NOW(), NOW())`,
          [sUserId, student.email.toLowerCase(), student.name, orgId]
        );
      }
      await sql(
        `INSERT INTO "OrganizationMember"
         ("id", "orgId", "userId", "orgRole", "status", "department", "academicYear", "cohortLabel", "rollNumber", "updatedAt")
         VALUES ($1, $2, $3, $4, 'ACTIVE', $5, $6, $7, $8, NOW())
         ON CONFLICT ("orgId", "userId") DO UPDATE SET
           "department" = EXCLUDED."department",
           "academicYear" = EXCLUDED."academicYear",
           "cohortLabel" = EXCLUDED."cohortLabel",
           "rollNumber" = EXCLUDED."rollNumber"`,
        [generateId("mem"), orgId, sUserId, student.role, student.department, student.academicYear, seed.cohortCode, student.rollNumber]
      );
    }

    await recordOrganizationAuditLog(sql, {
      id: generateId("aud"),
      orgId,
      actorUserId: session.userId,
      actorEmail: session.email,
      action: "SYNTHETIC_DEMO_PROVISIONED",
      summary: `Seeded synthetic prospective demo for ${seed.key}`,
      details: { disclaimer: seed.disclaimer, slug: seed.slug, demoHostname: seed.demoHostname },
    });

    provisioned.push({
      key: seed.key,
      orgId,
      slug: seed.slug,
      portalPath: `/p/${seed.slug}`,
      demoHostname: seed.demoHostname,
      isSyntheticDemo: true,
      disclaimer: seed.disclaimer,
    });
  }

  return jsonResponse({ success: true, provisioned }, 200, PRIVATE_NO_STORE_HEADERS);
}
