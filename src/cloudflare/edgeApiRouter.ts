import { neon } from "@neondatabase/serverless";
import { jwtVerify } from "jose";
import { resolveOAuthOrigin, isSecureOrigin } from "../lib/config/origin.ts";
import { AIProviderRegistry } from "../lib/ai/providerRegistry.ts";
import {
  NO_STORE_CACHE_HEADERS,
  isJobPublicDetailVisible,
  getJobAvailabilityState,
} from "../lib/jobs/jobVisibility.ts";
import {
  SITE_BASE_URL,
  STATIC_CONTENT_LASTMOD,
  STATIC_TOOL_PAGES,
  getPageSitemapEntries,
  getBlogSitemapEntries,
  renderUrlSetXml,
  renderSitemapIndexXml,
  type SitemapEntry,
} from "../lib/seo/sitemapCore.ts";

export interface EdgeEnv {
  DATABASE_URL?: string;
  AUTH_SECRET?: string;
  CARTESIA_API_KEY?: string;
  CARTESIA_MARCUS_VOICE_ID?: string;
  CARTESIA_ELENA_VOICE_ID?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_API_KEY?: string;
  R2_ACCOUNT_ID?: string;
  NEXT_PUBLIC_CLOUDFLARE_WS_URL?: string;
  STRICT_FREE_MODE?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  NODE_ENV?: string;
}

export interface EdgeExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

const SESSION_COOKIE = "veyra_session";
const PRIVATE_NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
  "CDN-Cache-Control": "no-store",
};

const SESSION_CACHE_TTL_MS = 45_000;
const SESSION_CACHE_MAX = 500;
const sessionCache = new Map<
  string,
  { valid: boolean; expiresAtMs: number; cachedUntil: number }
>();

const PUBLIC_METRICS_TTL_MS = 60_000;
let cachedPublicMetrics: { expiresAt: number; payload: any } | null = null;

const FOUNDING_OFFER_TTL_MS = 30_000;
let cachedFoundingOffer: { expiresAt: number; payload: any } | null = null;

const JOBS_FACET_TTL_MS = 30_000;
let cachedJobsFacets: {
  expiresAt: number;
  categories: any[];
  totalCompanies: number;
  activeCompanies: Array<{ id: string; name: string; slug: string; jobCount: number }>;
} | null = null;

const SITEMAP_CACHE_TTL_MS = 300_000;
const XML_CACHE_HEADERS: Record<string, string> = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
};
const cachedSitemaps = new Map<string, { expiresAt: number; xml: string }>();

function getCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getSql(env: EdgeEnv) {
  const url = env.DATABASE_URL || (typeof process !== "undefined" ? process.env.DATABASE_URL : undefined);
  if (!url) return null;
  return neon(url);
}

function getAuthSecret(env: EdgeEnv): string | null {
  return (
    env.AUTH_SECRET ||
    (typeof process !== "undefined" ? process.env.AUTH_SECRET || process.env.JWT_SECRET : undefined) ||
    null
  );
}

function formatCookie(
  name: string,
  value: string,
  opts: { maxAge: number; secure: boolean; httpOnly?: boolean; sameSite?: "lax" | "strict" | "none" }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${opts.maxAge}`,
    `SameSite=${opts.sameSite === "strict" ? "Strict" : opts.sameSite === "none" ? "None" : "Lax"}`,
  ];
  if (opts.httpOnly !== false) parts.push("HttpOnly");
  if (opts.secure) parts.push("Secure");
  return parts.join("; ");
}

function normalizeUserRole(email: string, dbRole: string, emailVerified: unknown) {
  const normalized = email.toLowerCase().trim();
  let role = dbRole;
  let verified = emailVerified;
  if (normalized === "dilip.madagari@gmail.com") {
    role = "ADMIN";
    if (!verified) verified = new Date().toISOString();
  } else if (normalized === "sudhavalli.ommurali@gmail.com" || role === "COFOUNDER") {
    role = "COFOUNDER";
    if (!verified) verified = new Date().toISOString();
  }
  return { role, emailVerified: verified };
}

async function verifyEdgeSession(
  req: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext
): Promise<{
  userId: string;
  email: string;
  name: string;
  role: string;
  orgId: string | null;
} | null> {
  const token = getCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const secret = getAuthSecret(env);
  if (!secret) return null;

  let payload: Record<string, unknown>;
  try {
    const res = await jwtVerify(token, new TextEncoder().encode(secret));
    payload = res.payload as Record<string, unknown>;
  } catch {
    return null;
  }

  const sql = getSql(env);
  if (!sql) return null;

  const tokenHash = await sha256Hex(token);
  const nowMs = Date.now();
  const cached = sessionCache.get(tokenHash);
  if (cached && cached.cachedUntil > nowMs) {
    if (!cached.valid || nowMs > cached.expiresAtMs) return null;
  } else {
    const rows = await sql(
      `SELECT "id", "userId", "isRevoked", "expiresAt", "lastActiveAt"
       FROM "SessionRecord" WHERE "sessionTokenHash" = $1 LIMIT 1`,
      [tokenHash]
    );
    const rec = rows[0] as Record<string, any> | undefined;
    if (rec) {
      const expiresAtMs = new Date(rec.expiresAt).getTime();
      const isValid = !rec.isRevoked && nowMs <= expiresAtMs;
      if (sessionCache.size >= SESSION_CACHE_MAX) {
        const firstKey = sessionCache.keys().next().value;
        if (firstKey) sessionCache.delete(firstKey);
      }
      sessionCache.set(tokenHash, {
        valid: isValid,
        expiresAtMs,
        cachedUntil: nowMs + SESSION_CACHE_TTL_MS,
      });
      if (!isValid) return null;

      const lastActiveMs = new Date(rec.lastActiveAt).getTime();
      if (ctx && nowMs - lastActiveMs > 5 * 60_000) {
        ctx.waitUntil(
          sql(`UPDATE "SessionRecord" SET "lastActiveAt" = NOW() WHERE "id" = $1`, [rec.id]).catch(() => {})
        );
      }
    }
  }

  return {
    userId: String(payload.userId || ""),
    email: String(payload.email || ""),
    name: String(payload.name || ""),
    role: String(payload.role || "CANDIDATE"),
    orgId: (payload.orgId as string) || null,
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

function handleCapabilities(env: EdgeEnv): Response {
  const hasCartesia = Boolean(env.CARTESIA_API_KEY);
  const marcusVoiceId = env.CARTESIA_MARCUS_VOICE_ID ?? "c0f43c66-9f21-4034-b485-8f1d3340d759";
  const elenaVoiceId = env.CARTESIA_ELENA_VOICE_ID ?? "0ee8beaa-db49-4024-940d-c7ea09b590b3";

  return jsonResponse(
    {
      status: "HEALTHY",
      timestamp: new Date().toISOString(),
      runtime: "Cloudflare Workers (Edge Fast-Path)",
      engines: {
        avatar: {
          active: "STATIC_HUMAN_PHOTO",
          description: "Professional human photograph — Marcus Vance (male) or Elena Rostova (female)",
          status: "READY",
        },
        voice: {
          active: hasCartesia ? "CARTESIA_SONIC_3_6" : "NOT_CONFIGURED",
          status: hasCartesia ? "READY" : "ERROR",
          model: "sonic-3.6",
          personas: {
            male: { name: "Marcus Vance", voiceId: marcusVoiceId, configured: hasCartesia },
            female: { name: "Elena Rostova", voiceId: elenaVoiceId, configured: hasCartesia },
          },
          error: hasCartesia ? null : "CARTESIA_API_KEY not configured. Set it server-side in .env",
        },
        stt: {
          active: hasCartesia ? "CARTESIA_INK_2" : "NOT_CONFIGURED",
          status: hasCartesia ? "READY" : "ERROR",
          model: "ink-2",
          features: ["turn.start", "turn.update", "turn.eager_end", "turn.end"],
          error: hasCartesia ? null : "CARTESIA_API_KEY not configured. Set it server-side in .env",
        },
        brain: { active: "VEYRA_ADAPTIVE_INTERVIEW_BRAIN", status: "READY" },
        database: { active: "POSTGRESQL_NEON", status: "CONNECTED" },
      },
    },
    200,
    { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" }
  );
}

function handleProviders(): Response {
  const grouped = AIProviderRegistry.getProvidersByCategory();
  return jsonResponse(
    {
      success: true,
      activeCount: AIProviderRegistry.getActiveProviders().length,
      providers: AIProviderRegistry.getAllProviders(),
      categories: grouped,
    },
    200,
    { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" }
  );
}

async function handleHealth(env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  let dbStatus = sql ? "disconnected" : "unconfigured";
  if (sql) {
    try {
      await sql("SELECT 1");
      dbStatus = "connected";
    } catch {
      dbStatus = "disconnected";
    }
  }

  const cartesiaConfigured = Boolean(env.CARTESIA_API_KEY);
  const groqConfigured = Boolean(env.GROQ_API_KEY);
  const openrouterConfigured = Boolean(env.OPENROUTER_API_KEY);
  const geminiConfigured = Boolean(env.GEMINI_API_KEY);
  const strictFree = env.STRICT_FREE_MODE === "true" || env.STRICT_FREE_MODE === undefined;
  const isHealthy = dbStatus === "connected" && (groqConfigured || openrouterConfigured || geminiConfigured);

  return jsonResponse(
    {
      status: isHealthy ? "healthy" : "degraded",
      environment: env.NODE_ENV || "production",
      strictFreeMode: strictFree,
      services: {
        database: dbStatus,
        cartesiaVoice: cartesiaConfigured ? "configured" : "unconfigured",
        aiProviders: {
          groq: groqConfigured ? "ready" : "unconfigured",
          openrouter: openrouterConfigured ? "ready" : "unconfigured",
          gemini: geminiConfigured ? "ready" : "unconfigured",
        },
        storage: env.R2_ACCOUNT_ID ? "Cloudflare_R2" : "database_fallback",
        realtimeTransport: env.NEXT_PUBLIC_CLOUDFLARE_WS_URL
          ? "CloudflareDurableObjectTransport"
          : "CartesiaDirectTokenWebSocket",
      },
      architecture: {
        framework: "Next.js 15 App Router",
        platform: "Cloudflare Workers (Edge Fast-Path)",
        databaseTarget: "PostgreSQL (Neon Free)",
        paymentRequired: false,
      },
      timestamp: new Date().toISOString(),
    },
    isHealthy ? 200 : 503,
    { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" }
  );
}

async function handlePublicMetrics(env: EdgeEnv): Promise<Response> {
  const nowMs = Date.now();
  if (cachedPublicMetrics && cachedPublicMetrics.expiresAt > nowMs) {
    return jsonResponse(cachedPublicMetrics.payload, 200, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    });
  }

  const sql = getSql(env);
  if (!sql) {
    return jsonResponse({ success: false, users: 1000, interviewsCompleted: 800, publishedJobs: 0 }, 500);
  }

  try {
    const rows = await sql(
      `SELECT
        (SELECT COUNT(*)::int FROM "User") AS "userCount",
        (SELECT COUNT(*)::int FROM "Interview" WHERE "status" = 'COMPLETED') AS "interviewCount",
        (SELECT COUNT(*)::int FROM "Job" WHERE "status" = 'PUBLISHED') AS "jobCount"`
    );
    const row = rows[0] as Record<string, any>;
    const payload = {
      success: true,
      users: Math.max(1000, Number(row?.userCount || 0)),
      interviewsCompleted: Math.max(800, Number(row?.interviewCount || 0)),
      publishedJobs: Number(row?.jobCount || 0),
      timestamp: new Date().toISOString(),
    };
    cachedPublicMetrics = { expiresAt: nowMs + PUBLIC_METRICS_TTL_MS, payload };
    return jsonResponse(payload, 200, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    });
  } catch (err) {
    console.error("[edge-api public-metrics] Failed:", err);
    return jsonResponse({ success: false, users: 1000, interviewsCompleted: 800, publishedJobs: 0 }, 500);
  }
}

async function handleSessionGet(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ user: null }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) {
    return jsonResponse({ user: session }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const rows = await sql(
    `SELECT "id", "email", "name", "role", "phone", "phoneVerified", "emailVerified", "trustState"
     FROM "User" WHERE "id" = $1 LIMIT 1`,
    [session.userId]
  );
  const user = rows[0] as Record<string, any> | undefined;
  if (user) {
    const norm = normalizeUserRole(String(user.email || ""), String(user.role || "CANDIDATE"), user.emailVerified);
    user.role = norm.role;
    user.emailVerified = norm.emailVerified;
  }

  return jsonResponse({ user: user || session }, 200, PRIVATE_NO_STORE_HEADERS);
}

async function handleFoundingAccessGet(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response | null> {
  // Fast path handles unauthenticated visitors (~95%+ of traffic); authenticated requests
  // pass through cleanly to Next.js FoundingAccessService.getUserFoundingStatus()
  if (getCookie(req, SESSION_COOKIE)) {
    const session = await verifyEdgeSession(req, env, ctx);
    if (session) return null;
  }

  const nowMs = Date.now();
  if (cachedFoundingOffer && cachedFoundingOffer.expiresAt > nowMs) {
    return jsonResponse(cachedFoundingOffer.payload, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return null;

  try {
    const [cfgRows, countRows] = await sql.transaction([
      sql(`SELECT "offerName", "status", "freeMonthsDuration", "maxFoundingAccounts", "candidateFairUseMonthlyCap", "employerPilotCap", "offerStartsAt", "offerClosesAt" FROM "FoundingAccessConfig" WHERE "id" = 'FOUNDING_ACCESS_8M' LIMIT 1`),
      sql(`SELECT COUNT(*)::int AS cnt FROM "FoundingAccessGrant" fg LEFT JOIN "AccountClassificationRecord" acr ON acr."userId" = fg."userId" WHERE COALESCE(acr."excludedFromAnalytics", false) = false`),
    ]);

    const cfg = (cfgRows[0] as Record<string, any>) || {};
    const status = String(cfg.status || "ACTIVE");
    const maxFoundingAccounts = Number(cfg.maxFoundingAccounts) || 500;
    const activatedGenuineAccounts = Number((countRows[0] as Record<string, any>)?.cnt || 0);
    const remainingCapacity = Math.max(0, maxFoundingAccounts - activatedGenuineAccounts);
    const now = new Date();
    const startsOk = !cfg.offerStartsAt || now >= new Date(cfg.offerStartsAt);
    const closesOk = !cfg.offerClosesAt || now <= new Date(cfg.offerClosesAt);
    const offerCurrentlyOpen = status === "ACTIVE" && startsOk && closesOk && remainingCapacity > 0;

    const payload = {
      success: true,
      authenticated: false,
      offer: {
        offerName: cfg.offerName || "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
        status,
        freeMonthsDuration: Number(cfg.freeMonthsDuration) || 8,
        candidateFairUseMonthlyCap: Number(cfg.candidateFairUseMonthlyCap) || 12,
        employerPilotCap: Number(cfg.employerPilotCap) || 25,
        maxFoundingAccounts,
        activatedGenuineAccounts,
        remainingCapacity,
        offerCurrentlyOpen,
        paymentCardRequired: false,
        autoRenew: false,
      },
    };
    cachedFoundingOffer = { expiresAt: nowMs + FOUNDING_OFFER_TTL_MS, payload };
    return jsonResponse(payload, 200, PRIVATE_NO_STORE_HEADERS);
  } catch {
    return null;
  }
}

function handleOAuthInit(req: Request, env: EdgeEnv, provider: "google" | "microsoft"): Response {
  const reqUrl = new URL(req.url);
  const origin = resolveOAuthOrigin({ headers: req.headers, nextUrl: reqUrl });
  const secureCookie = isSecureOrigin(origin);
  const state = crypto.randomUUID();
  const redirectUri = `${origin}/api/auth/callback/${provider}`;

  let authUrl: string;
  if (provider === "google") {
    const clientId = env.GOOGLE_CLIENT_ID;
    const clientSecret = env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      const target = !clientId
        ? `${origin}/login?error=oauth_config_missing&provider=google`
        : `${origin}/login?error=oauth_credentials_missing&provider=google`;
      return Response.redirect(target, 302);
    }
    const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    u.searchParams.set("client_id", clientId);
    u.searchParams.set("redirect_uri", redirectUri);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("scope", "openid email profile");
    u.searchParams.set("state", state);
    u.searchParams.set("prompt", "select_account");
    authUrl = u.toString();
  } else {
    const clientId = env.MICROSOFT_CLIENT_ID;
    const clientSecret = env.MICROSOFT_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      const target = !clientId
        ? `${origin}/login?error=oauth_config_missing&provider=microsoft`
        : `${origin}/login?error=oauth_credentials_missing&provider=microsoft`;
      return Response.redirect(target, 302);
    }
    const u = new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
    u.searchParams.set("client_id", clientId);
    u.searchParams.set("redirect_uri", redirectUri);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("scope", "openid email profile User.Read");
    u.searchParams.set("state", state);
    u.searchParams.set("prompt", "select_account");
    authUrl = u.toString();
  }

  const headers = new Headers({
    Location: authUrl,
    ...PRIVATE_NO_STORE_HEADERS,
  });
  headers.append("Set-Cookie", formatCookie(`veyra_oauth_${provider}_state`, state, { maxAge: 600, secure: secureCookie }));
  headers.append("Set-Cookie", formatCookie(`veyra_oauth_${provider}_origin`, origin, { maxAge: 600, secure: secureCookie }));
  return new Response(null, { status: 307, headers });
}

async function handleInterviewsListGet(req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = await sql(
    `SELECT i."id", i."userId", i."title", i."role", i."interviewType", i."difficulty", i."status",
            i."durationMinutes", i."startedAt", i."completedAt", i."createdAt",
            r."id" AS "reportId"
     FROM "Interview" i
     LEFT JOIN "InterviewReport" r ON r."interviewId" = i."id"
     WHERE i."userId" = $1
     ORDER BY i."createdAt" DESC
     LIMIT 50`,
    [session.userId]
  );

  const interviews = rows.map((row: any) => ({
    id: row.id,
    userId: row.userId,
    title: row.title,
    role: row.role,
    interviewType: row.interviewType,
    difficulty: row.difficulty,
    status: row.status,
    durationMinutes: row.durationMinutes,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    report: row.reportId ? { id: row.reportId } : null,
  }));

  return jsonResponse({ interviews }, 200, PRIVATE_NO_STORE_HEADERS);
}

async function handleJobsListGet(url: URL, env: EdgeEnv): Promise<Response | null> {
  const p = url.searchParams;
  // Let Next/Prisma handle complex search/category/location/experience/employmentType semantic aliases
  if (
    p.get("search") ||
    p.get("q") ||
    p.get("category") ||
    p.get("location") ||
    p.get("loc") ||
    p.get("experienceLevel") ||
    p.get("experience") ||
    p.get("exp") ||
    p.get("employmentType") ||
    p.get("type")
  ) {
    return null;
  }

  const sql = getSql(env);
  if (!sql) return null;

  const page = Math.max(1, parseInt(p.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(p.get("limit") || "12", 10) || 12));
  const offset = (page - 1) * limit;

  const rawWorkMode = (p.get("workMode") || "").trim().toUpperCase();
  const workMode =
    rawWorkMode === "REMOTE" || rawWorkMode === "HYBRID" || rawWorkMode === "ONSITE" ? rawWorkMode : null;
  const companySlug = (p.get("companySlug") || p.get("company") || "").trim() || null;
  const hasReferral = p.get("hasReferral") === "true" || p.get("referral") === "true";
  const sortBy = p.get("sortBy") || p.get("sort") || "newest";

  const whereParts = [
    `j."status" = 'PUBLISHED'`,
    `j."deletedAt" IS NULL`,
    `(j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())`,
  ];
  const params: any[] = [];
  if (workMode) {
    params.push(workMode);
    whereParts.push(`j."workMode" = $${params.length}`);
  }
  if (hasReferral) {
    whereParts.push(`j."hasReferral" = true`);
  }
  if (companySlug) {
    params.push(companySlug);
    whereParts.push(`c."slug" = $${params.length}`);
  }

  let orderSql = `j."createdAt" DESC`;
  if (sortBy === "deadline") {
    orderSql = `j."applicationDeadline" ASC NULLS LAST, j."createdAt" DESC`;
  } else if (sortBy === "popular") {
    orderSql = `j."viewCount" DESC, j."applyClickCount" DESC, j."createdAt" DESC`;
  }

  params.push(limit, offset);
  const limitParam = `$${params.length - 1}`;
  const offsetParam = `$${params.length}`;

  const jobsQuery = sql(
    `SELECT
      j.*,
      COUNT(*) OVER()::int AS "__totalCount",
      json_build_object(
        'id', c."id",
        'name', c."name",
        'slug', c."slug",
        'logoUrl', c."logoUrl",
        'verified', c."verified",
        'headquarters', c."headquarters"
      ) AS "company",
      json_build_object(
        'id', cat."id",
        'name', cat."name",
        'slug', cat."slug",
        'icon', cat."icon"
      ) AS "category"
    FROM "Job" j
    INNER JOIN "Company" c ON c."id" = j."companyId"
    INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
    WHERE ${whereParts.join(" AND ")}
    ORDER BY ${orderSql}
    LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const nowMs = Date.now();
  const needFacets = !cachedJobsFacets || cachedJobsFacets.expiresAt <= nowMs;

  if (!needFacets && cachedJobsFacets) {
    const rows = (await jobsQuery) as Array<Record<string, any>>;
    const total = Number(rows[0]?.__totalCount || 0);
    const jobs = rows.map(({ __totalCount, ...rest }) => rest);
    return jsonResponse(
      {
        jobs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        categories: cachedJobsFacets.categories,
        totalCompanies: cachedJobsFacets.totalCompanies,
        activeCompanies: cachedJobsFacets.activeCompanies,
      },
      200,
      NO_STORE_CACHE_HEADERS
    );
  }

  const [rows, catRows, compCountRows, activeCompRows] = await sql.transaction([
    jobsQuery,
    sql(
      `SELECT cat."id", cat."name", cat."slug", cat."icon", cat."order",
        (SELECT COUNT(*)::int FROM "Job" jj
         WHERE jj."status" = 'PUBLISHED' AND jj."deletedAt" IS NULL
           AND (jj."applicationDeadline" IS NULL OR jj."applicationDeadline" >= NOW())
           AND (jj."categoryId" = cat."id" OR jj."categories" ILIKE '%' || cat."slug" || '%')) AS "jobCount"
       FROM "JobCategory" cat
       ORDER BY cat."order" ASC`
    ),
    sql(`SELECT COUNT(*)::int AS cnt FROM "Company" WHERE "verified" = true`),
    sql(
      `SELECT c."id", c."name", c."slug", COUNT(j."id")::int AS "jobCount"
       FROM "Company" c
       INNER JOIN "Job" j ON j."companyId" = c."id"
       WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL
         AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       GROUP BY c."id", c."name", c."slug"
       ORDER BY c."name" ASC
       LIMIT 100`
    ),
  ]);

  const categories = (catRows as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    icon: c.icon,
    order: c.order,
    _count: { jobs: Number(c.jobCount || 0) },
  }));
  const totalCompanies = Number((compCountRows[0] as any)?.cnt || 0);
  const activeCompanies = (activeCompRows as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    jobCount: Number(c.jobCount || 0),
  }));

  cachedJobsFacets = {
    expiresAt: nowMs + JOBS_FACET_TTL_MS,
    categories,
    totalCompanies,
    activeCompanies,
  };

  const total = Number((rows[0] as any)?.__totalCount || 0);
  const jobs = (rows as any[]).map(({ __totalCount, ...rest }) => rest);

  return jsonResponse(
    {
      jobs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      categories,
      totalCompanies,
      activeCompanies,
    },
    200,
    NO_STORE_CACHE_HEADERS
  );
}

async function handleJobDetailGet(slugOrId: string, req: Request, env: EdgeEnv, ctx: EdgeExecutionContext): Promise<Response | null> {
  const identifier = decodeURIComponent(slugOrId || "").trim();
  if (!identifier) return null;

  const sql = getSql(env);
  if (!sql) return null;

  const [deletedRows, jobRows] = await sql.transaction([
    sql(`SELECT "slug" FROM "DeletedJobSlug" WHERE "slug" = $1 LIMIT 1`, [identifier]),
    sql(
      `SELECT j.*, row_to_json(c.*) AS "company", row_to_json(cat.*) AS "category"
       FROM "Job" j
       INNER JOIN "Company" c ON c."id" = j."companyId"
       INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
       WHERE j."slug" = $1 OR j."id" = $1
       LIMIT 1`,
      [identifier]
    ),
  ]);

  if (deletedRows.length > 0 || jobRows.length === 0) {
    return jsonResponse({ error: "Job listing not found" }, 404, NO_STORE_CACHE_HEADERS);
  }

  const job = jobRows[0] as Record<string, any>;
  if (!isJobPublicDetailVisible(job)) {
    return jsonResponse({ error: "Job listing not found" }, 404, NO_STORE_CACHE_HEADERS);
  }

  const availability = getJobAvailabilityState(job);
  const sanitizedJob = availability.canAcceptApplications
    ? job
    : { ...job, applicationUrl: null, applicationEmail: null, referralNote: null };

  const session = await verifyEdgeSession(req, env, ctx);
  const relatedPromise = sql(
    `SELECT j.*,
       json_build_object('name', c."name", 'slug', c."slug", 'logoUrl', c."logoUrl") AS "company",
       json_build_object('name', cat."name", 'slug', cat."slug") AS "category"
     FROM "Job" j
     INNER JOIN "Company" c ON c."id" = j."companyId"
     INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
     WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL AND j."id" <> $1
       AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       AND (j."categoryId" = $2 OR j."companyId" = $3)
     ORDER BY j."createdAt" DESC
     LIMIT 4`,
    [job.id, job.categoryId, job.companyId]
  );

  let isSaved = false;
  let applicationStatus: string | null = null;
  if (session?.userId) {
    const [relatedJobs, savedRows, appRows] = await sql.transaction([
      relatedPromise,
      sql(`SELECT "id" FROM "SavedJob" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`, [session.userId, job.id]),
      sql(`SELECT "status" FROM "JobApplication" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`, [session.userId, job.id]),
    ]);
    isSaved = savedRows.length > 0;
    applicationStatus = (appRows[0] as any)?.status || null;
    return jsonResponse({ job: sanitizedJob, relatedJobs, isSaved, applicationStatus }, 200, NO_STORE_CACHE_HEADERS);
  }

  const relatedJobs = await relatedPromise;
  return jsonResponse({ job: sanitizedJob, relatedJobs, isSaved, applicationStatus }, 200, NO_STORE_CACHE_HEADERS);
}

function matchesCategorySlug(
  job: Record<string, any>,
  jobCategorySlug: string,
  targetSlug: string
): boolean {
  const slug = targetSlug.toLowerCase().trim();
  const cats = String(job.categories || "").toLowerCase();
  const title = String(job.title || "").toLowerCase();
  const empType = String(job.employmentType || "").toUpperCase();
  const expLevel = String(job.experienceLevel || "").toUpperCase();
  const workMode = String(job.workMode || "").toUpperCase();

  if (slug === "software-engineering" || slug === "software-engineering-jobs") {
    return (
      jobCategorySlug === "software-engineering" ||
      jobCategorySlug === "software-engineering-jobs" ||
      cats.includes("software-engineering") ||
      title.includes("software engineer") ||
      title.includes("software development engineer") ||
      title.includes("sde")
    );
  }
  if (slug === "ai-ml-jobs" || slug === "ai-ml") {
    return (
      jobCategorySlug === "ai-ml-jobs" ||
      jobCategorySlug === "ai-ml" ||
      cats.includes("ai-ml") ||
      title.includes("ai/") ||
      title.includes("/ai") ||
      title.includes(" ai ") ||
      title.startsWith("ai ") ||
      title.endsWith(" ai") ||
      title.includes("artificial intelligence") ||
      title.includes("machine learning") ||
      title.includes("deep learning")
    );
  }
  if (slug === "internships" || slug === "internship") {
    return (
      jobCategorySlug === "internships" ||
      jobCategorySlug === "internship" ||
      cats.includes("internship") ||
      empType === "INTERNSHIP" ||
      title.includes("intern")
    );
  }
  if (slug === "fresher-jobs" || slug === "fresher") {
    return (
      jobCategorySlug === "fresher-jobs" ||
      jobCategorySlug === "fresher" ||
      cats.includes("fresher") ||
      (expLevel === "FRESHER" && empType !== "INTERNSHIP" && !title.includes("intern"))
    );
  }
  if (slug === "backend-developer-jobs" || slug === "backend") {
    return (
      jobCategorySlug === "backend-developer-jobs" ||
      jobCategorySlug === "backend" ||
      cats.includes("backend") ||
      title.includes("backend")
    );
  }
  if (slug === "frontend-developer-jobs" || slug === "frontend") {
    return (
      jobCategorySlug === "frontend-developer-jobs" ||
      jobCategorySlug === "frontend" ||
      cats.includes("frontend") ||
      title.includes("frontend") ||
      title.includes("front-end")
    );
  }
  if (slug === "full-stack-developer-jobs" || slug === "full-stack" || slug === "fullstack") {
    return (
      jobCategorySlug === "full-stack-developer-jobs" ||
      jobCategorySlug === "fullstack" ||
      cats.includes("full-stack") ||
      cats.includes("fullstack") ||
      title.includes("fullstack") ||
      title.includes("full stack")
    );
  }
  if (slug === "remote-jobs" || slug === "remote") {
    return (
      jobCategorySlug === "remote-jobs" ||
      jobCategorySlug === "remote" ||
      cats.includes("remote") ||
      workMode === "REMOTE"
    );
  }
  if (slug === "data-science-jobs" || slug === "data-science") {
    return (
      jobCategorySlug === "data-science-jobs" ||
      jobCategorySlug === "data-science" ||
      cats.includes("data-science") ||
      title.includes("data scientist") ||
      title.includes("data science") ||
      title.includes("data analyst")
    );
  }
  return jobCategorySlug === slug || cats.includes(slug);
}

function toValidDate(value: unknown, fallback: Date): Date {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

function xmlResponse(xml: string): Response {
  return new Response(xml, { status: 200, headers: XML_CACHE_HEADERS });
}

async function handleSitemapGet(pathname: string, env: EdgeEnv): Promise<Response | null> {
  const nowMs = Date.now();
  const cached = cachedSitemaps.get(pathname);
  if (cached && cached.expiresAt > nowMs) {
    return xmlResponse(cached.xml);
  }

  const sql = getSql(env);
  if (!sql) return null;

  if (pathname === "/sitemap-jobs.xml") {
    const [jobRows, tombstoneRows] = await sql.transaction([
      sql(
        `SELECT "slug", "updatedAt", "createdAt" FROM "Job"
         WHERE "status" = 'PUBLISHED' AND "deletedAt" IS NULL
           AND ("applicationDeadline" IS NULL OR "applicationDeadline" >= NOW())
         ORDER BY "updatedAt" DESC LIMIT 2000`
      ),
      sql(`SELECT "slug" FROM "DeletedJobSlug"`),
    ]);
    const deletedSet = new Set((tombstoneRows as any[]).map((t) => t.slug));
    const entries: SitemapEntry[] = (jobRows as any[])
      .filter((j) => j.slug && !deletedSet.has(j.slug))
      .map((j) => ({
        url: `${SITE_BASE_URL}/jobs/${j.slug}`,
        lastModified: toValidDate(j.updatedAt || j.createdAt, STATIC_CONTENT_LASTMOD),
        changeFrequency: "daily",
        priority: 0.9,
      }));
    const xml = renderUrlSetXml(entries);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  if (pathname === "/sitemap-companies.xml") {
    const compRows = (await sql(
      `SELECT c."slug", c."updatedAt", MAX(j."updatedAt") AS "latestJobUpdatedAt"
       FROM "Company" c
       INNER JOIN "Job" j ON j."companyId" = c."id"
       WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL
         AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       GROUP BY c."id", c."slug", c."updatedAt"
       ORDER BY "latestJobUpdatedAt" DESC
       LIMIT 500`
    )) as any[];
    const entries: SitemapEntry[] = compRows.map((c) => ({
      url: `${SITE_BASE_URL}/jobs/company/${c.slug}`,
      lastModified: toValidDate(c.latestJobUpdatedAt || c.updatedAt, STATIC_CONTENT_LASTMOD),
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    const xml = renderUrlSetXml(entries);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  // Shared single-roundtrip fetch for /sitemap.xml, /sitemap-index.xml, and /sitemap-categories.xml
  const [catRows, activeJobRows, tombstoneRows, compRows] = await sql.transaction([
    sql(`SELECT "id", "slug", "updatedAt" FROM "JobCategory" ORDER BY "order" ASC`),
    sql(
      `SELECT "slug", "categoryId", "categories", "employmentType", "experienceLevel", "workMode", "title", "updatedAt", "createdAt"
       FROM "Job"
       WHERE "status" = 'PUBLISHED' AND "deletedAt" IS NULL
         AND ("applicationDeadline" IS NULL OR "applicationDeadline" >= NOW())
       ORDER BY "updatedAt" DESC
       LIMIT 2000`
    ),
    sql(`SELECT "slug" FROM "DeletedJobSlug"`),
    sql(
      `SELECT c."slug", c."updatedAt", MAX(j."updatedAt") AS "latestJobUpdatedAt"
       FROM "Company" c
       INNER JOIN "Job" j ON j."companyId" = c."id"
       WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL
         AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       GROUP BY c."id", c."slug", c."updatedAt"
       LIMIT 500`
    ),
  ]);

  const catSlugById = new Map<string, string>();
  for (const cat of catRows as any[]) {
    catSlugById.set(cat.id, String(cat.slug || "").toLowerCase());
  }

  const categoryEntries: SitemapEntry[] = [];
  for (const cat of catRows as any[]) {
    const latest = (activeJobRows as any[]).find((j) =>
      matchesCategorySlug(j, catSlugById.get(j.categoryId) || "", cat.slug)
    );
    if (!latest) continue;
    categoryEntries.push({
      url: `${SITE_BASE_URL}/jobs/category/${cat.slug}`,
      lastModified: toValidDate(latest.updatedAt || cat.updatedAt, STATIC_CONTENT_LASTMOD),
      changeFrequency: "daily",
      priority: 0.9,
    });
  }

  if (pathname === "/sitemap-categories.xml") {
    const xml = renderUrlSetXml(categoryEntries);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  const deletedSet = new Set((tombstoneRows as any[]).map((t) => t.slug));
  const jobEntries: SitemapEntry[] = (activeJobRows as any[])
    .filter((j) => j.slug && !deletedSet.has(j.slug))
    .map((j) => ({
      url: `${SITE_BASE_URL}/jobs/${j.slug}`,
      lastModified: toValidDate(j.updatedAt || j.createdAt, STATIC_CONTENT_LASTMOD),
      changeFrequency: "daily",
      priority: 0.9,
    }));

  const companyEntries: SitemapEntry[] = (compRows as any[]).map((c) => ({
    url: `${SITE_BASE_URL}/jobs/company/${c.slug}`,
    lastModified: toValidDate(c.latestJobUpdatedAt || c.updatedAt, STATIC_CONTENT_LASTMOD),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  if (pathname === "/sitemap-index.xml") {
    const maxDate = (items: SitemapEntry[]) =>
      items.reduce((acc, it) => (it.lastModified > acc ? it.lastModified : acc), STATIC_CONTENT_LASTMOD);
    const xml = renderSitemapIndexXml([
      { url: `${SITE_BASE_URL}/sitemap-pages.xml`, lastModified: STATIC_CONTENT_LASTMOD },
      { url: `${SITE_BASE_URL}/sitemap-resources.xml`, lastModified: STATIC_CONTENT_LASTMOD },
      { url: `${SITE_BASE_URL}/sitemap-jobs.xml`, lastModified: maxDate(jobEntries) },
      { url: `${SITE_BASE_URL}/sitemap-categories.xml`, lastModified: maxDate(categoryEntries) },
      { url: `${SITE_BASE_URL}/sitemap-companies.xml`, lastModified: maxDate(companyEntries) },
    ]);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  // /sitemap.xml
  const toolEntries: SitemapEntry[] = STATIC_TOOL_PAGES.map((t) => ({
    url: `${SITE_BASE_URL}${t.path}`,
    lastModified: STATIC_CONTENT_LASTMOD,
    changeFrequency: t.changeFrequency,
    priority: t.priority,
  }));
  const xml = renderUrlSetXml([
    ...getPageSitemapEntries(),
    ...toolEntries,
    ...jobEntries.slice(0, 1000),
    ...categoryEntries,
    ...companyEntries.slice(0, 200),
    ...getBlogSitemapEntries(),
  ]);
  cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
  return xmlResponse(xml);
}

/**
 * Lightweight Cloudflare Workers edge router executed prior to OpenNext middleware/handler.
 * Returns null to fall through to OpenNext for dynamic SSR pages and non-edge-ported mutations.
 */
export async function handleEdgeApi(
  request: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  const url = new URL(request.url);
  const host = (request.headers.get("host") || url.host || "").toLowerCase();

  if (host === "www.veyrai.world") {
    return Response.redirect(`https://veyrai.world${url.pathname}${url.search}`, 308);
  }

  const method = request.method.toUpperCase();
  const pathname = url.pathname;

  // Invalidate isolate facet/metric caches immediately on job/campaign mutations
  if (method !== "GET" && method !== "HEAD" && (pathname.startsWith("/api/admin/jobs") || pathname === "/api/jobs")) {
    cachedJobsFacets = null;
    cachedPublicMetrics = null;
    cachedFoundingOffer = null;
    cachedSitemaps.clear();
  }

  if (method === "GET") {
    if (
      pathname === "/sitemap.xml" ||
      pathname === "/sitemap-index.xml" ||
      pathname === "/sitemap-jobs.xml" ||
      pathname === "/sitemap-categories.xml" ||
      pathname === "/sitemap-companies.xml"
    ) {
      return handleSitemapGet(pathname, env);
    }
    if (pathname === "/api/system/capabilities") return handleCapabilities(env);
    if (pathname === "/api/system/providers") return handleProviders();
    if (pathname === "/api/health") return handleHealth(env);
    if (pathname === "/api/system/public-metrics") return handlePublicMetrics(env);
    if (pathname === "/api/auth/session") return handleSessionGet(request, env, ctx);
    if (pathname === "/api/founding-access") return handleFoundingAccessGet(request, env, ctx);
    if (pathname === "/api/auth/oauth/google") return handleOAuthInit(request, env, "google");
    if (pathname === "/api/auth/oauth/microsoft") return handleOAuthInit(request, env, "microsoft");
    if (pathname === "/api/interviews/list") return handleInterviewsListGet(request, env, ctx);
    if (pathname === "/api/jobs") return handleJobsListGet(url, env);

    const jobSlugMatch = pathname.match(/^\/api\/jobs\/([^/]+)$/);
    if (jobSlugMatch) {
      return handleJobDetailGet(jobSlugMatch[1], request, env, ctx);
    }

    // Fast-reject unauthenticated workspace requests without waking Next.js
    if ((pathname === "/dashboard" || pathname.startsWith("/dashboard/")) && !getCookie(request, SESSION_COOKIE)) {
      return new Response(null, { status: 307, headers: { Location: "/login", ...PRIVATE_NO_STORE_HEADERS } });
    }
    if (pathname.startsWith("/api/admin/") && !getCookie(request, SESSION_COOKIE)) {
      return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    }
  } else if (method === "POST") {
    if (
      (pathname === "/api/cartesia/tts" ||
        pathname === "/api/cartesia/stt-token" ||
        pathname === "/api/create-order" ||
        pathname.startsWith("/api/admin/")) &&
      !getCookie(request, SESSION_COOKIE)
    ) {
      return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    }
  }

  return null;
}
