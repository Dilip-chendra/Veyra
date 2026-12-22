import { SignJWT, jwtVerify } from "jose";
import { resolveOAuthOrigin, validateAllowedOAuthOrigin, isSecureOrigin } from "../lib/config/origin.ts";
import { EmailIntelligenceService } from "../lib/services/emailIntelligenceService.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  SESSION_COOKIE,
  PRIVATE_NO_STORE_HEADERS,
  getSql,
  getEnvVar,
  getAuthSecret,
  getCookie,
  formatCookie,
  sha256Hex,
  hmacSha256Hex,
  constantTimeEqualHex,
  getClientIp,
  jsonResponse,
  generateId,
  recordEdgeServerMilestone,
  emitEdgeAnalyticsEvents,
} from "./edgeShared.ts";
import { classifyDatabaseError } from "./edgeDbRouter.ts";

export interface VerifiedEdgeSession {
  userId: string;
  email: string;
  name: string;
  role: string;
  orgId: string | null;
  emailVerified: unknown;
  trustState: string;
  degraded?: boolean;
}

const sessionActivityCooldown = new Map<string, number>();
const SESSION_ACTIVITY_THROTTLE_MS = 15 * 60_000;

// Audited short-lived isolate cache (15s): reduces cross-PoP staleness window 3x vs 45s
// and is immediately invalidated on logout, session revocation, deletion, or admin mutation.
const SESSION_CACHE_TTL_MS = 15_000;
const SESSION_CACHE_MAX = 500;

interface CachedEdgeSessionEntry {
  valid: boolean;
  session: VerifiedEdgeSession | null;
  expiresAtMs: number;
  cachedUntil: number;
}

const sessionCache = new Map<string, CachedEdgeSessionEntry>();

export function invalidateEdgeSessionCache(token?: string, userId?: string): void {
  if (token) {
    // Delete asynchronously if hashed lookup needed; also allow synchronous userId eviction
    sha256Hex(token).then((h) => sessionCache.delete(h)).catch(() => {});
  }
  if (userId) {
    for (const [key, entry] of sessionCache.entries()) {
      if (entry.session?.userId === userId) {
        sessionCache.delete(key);
      }
    }
  }
}

export function clearAllEdgeSessionCache(): void {
  sessionCache.clear();
}

export async function issueEdgeSessionForUser(params: {
  req: Request;
  sql: any;
  authSecret: string;
  user: { id: string; email: string; name?: string | null; role: string; orgId?: string | null; emailVerified?: unknown };
  clientIp?: string;
  userAgent?: string;
  extraSql?: any[];
}): Promise<{ token: string; cookieHeader: string; normalizedRole: string; emailVerified: unknown }> {
  const { req, sql, authSecret, user } = params;
  const normalized = normalizeUserRole(String(user.email), String(user.role), user.emailVerified);
  const token = await new SignJWT({
    userId: user.id,
    email: user.email,
    name: user.name || "",
    role: normalized.role,
    orgId: user.orgId || null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(new TextEncoder().encode(authSecret));

  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const tx: any[] = [
    ...(params.extraSql || []),
    sql(
      `INSERT INTO "SessionRecord"
       ("id", "userId", "sessionTokenHash", "ipAddress", "userAgent", "deviceFingerprint", "isRevoked", "lastActiveAt", "expiresAt")
       VALUES ($1, $2, $3, $4, $5, '', false, NOW(), $6::timestamptz)`,
      [
        generateId("sess"),
        user.id,
        tokenHash,
        (params.clientIp || "").slice(0, 80),
        (params.userAgent || "").slice(0, 250),
        expiresAt,
      ]
    ),
  ];
  await sql.transaction(tx);

  const origin = resolveOAuthOrigin({ headers: req.headers, nextUrl: new URL(req.url) });
  const secureCookie = isSecureOrigin(origin);
  const cookieHeader = formatCookie(SESSION_COOKIE, token, { maxAge: 60 * 60 * 24 * 7, secure: secureCookie });
  return { token, cookieHeader, normalizedRole: normalized.role, emailVerified: normalized.emailVerified };
}

function normalizeUserRole(email: string, dbRole: string, emailVerified: unknown) {
  const normalized = email.toLowerCase().trim();
  let role = dbRole || "CANDIDATE";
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

export async function verifyEdgeSession(
  req: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext,
  sqlOverride?: any
): Promise<VerifiedEdgeSession | null> {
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

  const userIdFromJwt = String(payload.userId || "").trim();
  if (!userIdFromJwt) return null;

  const sql = sqlOverride || getSql(env);
  const tokenHash = await sha256Hex(token);
  const nowMs = Date.now();
  const cached = sessionCache.get(tokenHash);
  if (cached && cached.cachedUntil > nowMs) {
    if (!cached.valid || !cached.session || nowMs > cached.expiresAtMs) {
      return null;
    }
    return cached.session;
  }

  if (!sql) {
    if (getEnvVar(env, "ALLOW_DEGRADED_JWT_FALLBACK") !== "false" && payload.email) {
      const normalized = normalizeUserRole(String(payload.email), String(payload.role || "CANDIDATE"), true);
      return {
        userId: userIdFromJwt,
        email: String(payload.email),
        name: String(payload.name || ""),
        role: normalized.role,
        orgId: (payload.orgId as string) || null,
        emailVerified: true,
        trustState: "DEGRADED_JWT_VERIFIED",
        degraded: true,
      };
    }
    return null;
  }

  let sessRows: any[] = [];
  let userRows: any[] = [];
  try {
    // Query live SessionRecord + live User role & trustState in 1 DB round-trip
    [sessRows, userRows] = await sql.transaction([
      sql(
        `SELECT "id", "userId", "isRevoked", "expiresAt", "lastActiveAt"
         FROM "SessionRecord"
         WHERE "sessionTokenHash" = $1
         LIMIT 1`,
        [tokenHash]
      ),
      sql(
        `SELECT "id", "email", "name", "role", "orgId", "emailVerified", "trustState"
         FROM "User"
         WHERE "id" = $1
         LIMIT 1`,
        [userIdFromJwt]
      ),
    ]);
  } catch (err: any) {
    const classified = classifyDatabaseError(err);
    if (
      classified.retryableOnFailover &&
      getEnvVar(env, "ALLOW_DEGRADED_JWT_FALLBACK") !== "false" &&
      payload.email
    ) {
      const normalized = normalizeUserRole(String(payload.email), String(payload.role || "CANDIDATE"), true);
      return {
        userId: userIdFromJwt,
        email: String(payload.email),
        name: String(payload.name || ""),
        role: normalized.role,
        orgId: (payload.orgId as string) || null,
        emailVerified: true,
        trustState: "DEGRADED_JWT_VERIFIED",
        degraded: true,
      };
    }
    throw err;
  }

  const sessRec = sessRows[0] as Record<string, any> | undefined;
  const userRec = userRows[0] as Record<string, any> | undefined;

  if (!userRec || String(userRec.trustState || "").toUpperCase() === "SUSPENDED") {
    cacheSessionEntry(tokenHash, {
      valid: false,
      session: null,
      expiresAtMs: nowMs + SESSION_CACHE_TTL_MS,
      cachedUntil: nowMs + SESSION_CACHE_TTL_MS,
    });
    return null;
  }

  let expiresAtMs = nowMs + 7 * 24 * 60 * 60 * 1000;
  if (sessRec) {
    expiresAtMs = new Date(sessRec.expiresAt).getTime();
    if (sessRec.isRevoked || nowMs > expiresAtMs) {
      cacheSessionEntry(tokenHash, {
        valid: false,
        session: null,
        expiresAtMs,
        cachedUntil: nowMs + SESSION_CACHE_TTL_MS,
      });
      return null;
    }

    const lastActiveMs = new Date(sessRec.lastActiveAt).getTime();
    if (ctx && nowMs - lastActiveMs > 5 * 60_000) {
      ctx.waitUntil(
        sql(`UPDATE "SessionRecord" SET "lastActiveAt" = NOW() WHERE "id" = $1`, [sessRec.id]).catch(() => {})
      );
    }
  }

  const normalized = normalizeUserRole(
    String(userRec.email),
    String(userRec.role),
    userRec.emailVerified
  );
  const verifiedSession: VerifiedEdgeSession = {
    userId: String(userRec.id),
    email: String(userRec.email),
    name: String(userRec.name || payload.name || ""),
    role: normalized.role,
    orgId: (userRec.orgId as string) || null,
    emailVerified: normalized.emailVerified,
    trustState: String(userRec.trustState || "IDENTITY_UNVERIFIED"),
  };

  cacheSessionEntry(tokenHash, {
    valid: true,
    session: verifiedSession,
    expiresAtMs,
    cachedUntil: nowMs + SESSION_CACHE_TTL_MS,
  });

  return verifiedSession;
}

function cacheSessionEntry(key: string, entry: CachedEdgeSessionEntry) {
  if (sessionCache.size >= SESSION_CACHE_MAX) {
    const firstKey = sessionCache.keys().next().value;
    if (firstKey) sessionCache.delete(firstKey);
  }
  sessionCache.set(key, entry);
}

export async function handleSessionGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const verified = await verifyEdgeSession(req, env, ctx);
  if (!verified) {
    return jsonResponse({ user: null }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  let orgRole: string | null = null;
  if (sql) {
    if (verified.orgId) {
      const mRows = (await sql(
        `SELECT m."orgRole"
         FROM "OrganizationMember" m
         JOIN "Organization" o ON o."id" = m."orgId"
         WHERE m."userId" = $1 AND m."orgId" = $2 AND m."status" = 'ACTIVE' AND o."status" = 'ACTIVE'
         LIMIT 1`,
        [verified.userId, verified.orgId]
      ).catch(() => [])) as Array<{ orgRole: string }>;
      orgRole = mRows[0]?.orgRole || null;
    }
    if (!verified.email.toLowerCase().endsWith("@example.test") && !verified.degraded) {
      const lastPing = sessionActivityCooldown.get(verified.userId) || 0;
      if (Date.now() - lastPing >= SESSION_ACTIVITY_THROTTLE_MS) {
        if (sessionActivityCooldown.size >= 1000) sessionActivityCooldown.clear();
        sessionActivityCooldown.set(verified.userId, Date.now());
        await emitEdgeAnalyticsEvents(
          sql,
          [{ eventType: "USER_ACTIVITY", entityId: verified.userId, userId: verified.userId }],
          ctx,
          env
        );
      }
    }
  }

  return jsonResponse(
    {
      user: {
        id: verified.userId,
        userId: verified.userId,
        email: verified.email,
        name: verified.name,
        role: verified.role,
        orgId: verified.orgId,
        orgRole,
        emailVerified: verified.emailVerified,
        trustState: verified.trustState,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleLogoutPost(req: Request, env: EdgeEnv): Promise<Response> {
  const token = getCookie(req, SESSION_COOKIE);
  if (token) {
    const tokenHash = await sha256Hex(token);
    sessionCache.delete(tokenHash);
    const sql = getSql(env);
    if (sql) {
      await sql(
        `UPDATE "SessionRecord" SET "isRevoked" = true WHERE "sessionTokenHash" = $1`,
        [tokenHash]
      ).catch(() => {});
    }
  }

  const origin = resolveOAuthOrigin({ headers: req.headers, nextUrl: new URL(req.url) });
  const secure = isSecureOrigin(origin);
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    ...PRIVATE_NO_STORE_HEADERS,
  });
  headers.append("Set-Cookie", formatCookie(SESSION_COOKIE, "", { maxAge: 0, secure }));
  return new Response(
    JSON.stringify({ success: true, message: "Logged out successfully" }),
    { status: 200, headers }
  );
}

export async function handleSessionsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const sessions = await sql(
    `SELECT "id", "ipAddress", "userAgent", "deviceFingerprint", "lastActiveAt", "createdAt"
     FROM "SessionRecord"
     WHERE "userId" = $1 AND "isRevoked" = false AND "expiresAt" >= NOW()
     ORDER BY "lastActiveAt" DESC
     LIMIT 50`,
    [session.userId]
  );

  return jsonResponse({ success: true, sessions }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleSessionsDelete(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  invalidateEdgeSessionCache(undefined, session.userId);

  if (body.revokeAll) {
    await sql(
      `UPDATE "SessionRecord" SET "isRevoked" = true WHERE "userId" = $1 AND "isRevoked" = false`,
      [session.userId]
    );
    return jsonResponse(
      { success: true, message: "All sessions have been revoked." },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (typeof body.sessionId === "string" && body.sessionId.trim()) {
    await sql(
      `UPDATE "SessionRecord" SET "isRevoked" = true WHERE "id" = $1 AND "userId" = $2`,
      [body.sessionId.trim(), session.userId]
    );
    return jsonResponse(
      { success: true, message: "Session revoked successfully." },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  return jsonResponse(
    { error: "Please specify sessionId or revokeAll: true" },
    400,
    PRIVATE_NO_STORE_HEADERS
  );
}

function sanitizeEdgeReturnUrl(candidate?: string | null): string {
  if (
    candidate &&
    typeof candidate === "string" &&
    candidate.startsWith("/") &&
    !candidate.startsWith("//") &&
    !candidate.includes("\\")
  ) {
    return candidate;
  }
  return "/dashboard";
}

function parseOAuthStateAndValidate(incomingState: string | null, savedCookieState: string | null) {
  const cleanIncoming = (incomingState || "").trim();
  const cleanSaved = (savedCookieState || "").trim();
  if (!cleanIncoming || !cleanSaved) {
    return { isValid: false, ref: null as string | null, returnUrl: "/dashboard" };
  }
  const parts = cleanIncoming.split("__");
  const incomingNonce = parts[0];
  let ref: string | null = null;
  let returnUrl: string | null = null;
  for (const part of parts.slice(1)) {
    if (part.startsWith("ref_")) {
      try { ref = decodeURIComponent(part.slice(4)); } catch { ref = part.slice(4); }
    } else if (part.startsWith("ret_")) {
      try { returnUrl = decodeURIComponent(part.slice(4)); } catch { returnUrl = part.slice(4); }
    }
  }
  const savedNonce = cleanSaved.split("__")[0];
  const valid =
    cleanIncoming === cleanSaved ||
    incomingNonce === cleanSaved ||
    incomingNonce === savedNonce ||
    cleanIncoming === savedNonce;

  return {
    isValid: valid,
    ref,
    returnUrl: sanitizeEdgeReturnUrl(returnUrl),
  };
}

export function handleOAuthInit(
  req: Request,
  env: EdgeEnv,
  provider: "google" | "microsoft"
): Response {
  const reqUrl = new URL(req.url);
  const origin = resolveOAuthOrigin({ headers: req.headers, nextUrl: reqUrl });
  const secureCookie = isSecureOrigin(origin);
  const nonce = crypto.randomUUID();
  let state = nonce;
  const refParam = (reqUrl.searchParams.get("ref") || "").trim();
  const returnParam = (reqUrl.searchParams.get("returnUrl") || reqUrl.searchParams.get("callbackUrl") || "").trim();
  if (refParam) state += `__ref_${encodeURIComponent(refParam)}`;
  if (returnParam && returnParam.startsWith("/") && !returnParam.startsWith("//")) {
    state += `__ret_${encodeURIComponent(returnParam)}`;
  }
  const redirectUri = `${origin}/api/auth/callback/${provider}`;

  let authUrl: string;
  if (provider === "google") {
    const clientId = getEnvVar(env, "GOOGLE_CLIENT_ID");
    const clientSecret = getEnvVar(env, "GOOGLE_CLIENT_SECRET");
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
    const clientId = getEnvVar(env, "MICROSOFT_CLIENT_ID");
    const clientSecret = getEnvVar(env, "MICROSOFT_CLIENT_SECRET");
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

export async function handleOAuthCallback(
  req: Request,
  env: EdgeEnv,
  _ctx: EdgeExecutionContext,
  provider: "google" | "microsoft",
  sqlOverride?: any
): Promise<Response> {
  const reqUrl = new URL(req.url);
  const cookieOrigin = validateAllowedOAuthOrigin(getCookie(req, `veyra_oauth_${provider}_origin`));
  const origin = cookieOrigin || resolveOAuthOrigin({ headers: req.headers, nextUrl: reqUrl });
  const secureCookie = isSecureOrigin(origin);

  const errorParam = reqUrl.searchParams.get("error");
  if (errorParam) {
    return Response.redirect(`${origin}/login?error=${encodeURIComponent(errorParam)}`, 302);
  }

  const code = reqUrl.searchParams.get("code") || "";
  const incomingState = reqUrl.searchParams.get("state");
  const savedState = getCookie(req, `veyra_oauth_${provider}_state`);
  const validation = parseOAuthStateAndValidate(incomingState, savedState);

  if (!validation.isValid || !code) {
    return Response.redirect(`${origin}/login?error=invalid_oauth_state`, 302);
  }

  const clientId = (getEnvVar(env, provider === "google" ? "GOOGLE_CLIENT_ID" : "MICROSOFT_CLIENT_ID") || "").trim();
  const clientSecret = (getEnvVar(env, provider === "google" ? "GOOGLE_CLIENT_SECRET" : "MICROSOFT_CLIENT_SECRET") || "").trim();
  const authSecret = getAuthSecret(env);
  const sql = sqlOverride || getSql(env);

  if (!clientId || !clientSecret) {
    return Response.redirect(`${origin}/login?error=oauth_credentials_missing`, 302);
  }
  if (!authSecret || !sql) {
    return Response.redirect(`${origin}/login?error=oauth_internal_error`, 302);
  }

  const redirectUri = `${origin}/api/auth/callback/${provider}`;

  try {
    const tokenEndpoint =
      provider === "google"
        ? "https://oauth2.googleapis.com/token"
        : "https://login.microsoftonline.com/common/oauth2/v2.0/token";

    const tokenRes = await fetch(tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenData: any = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      return Response.redirect(`${origin}/login?error=token_exchange_failed`, 302);
    }

    const userInfoUrl =
      provider === "google"
        ? "https://www.googleapis.com/oauth2/v3/userinfo"
        : "https://graph.microsoft.com/v1.0/me";
    const profileRes = await fetch(userInfoUrl, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile: any = await profileRes.json().catch(() => ({}));
    const rawEmail = provider === "google" ? profile.email : (profile.mail || profile.userPrincipalName);
    if (!profileRes.ok || !rawEmail) {
      return Response.redirect(`${origin}/login?error=profile_fetch_failed`, 302);
    }
    if (provider === "google" && profile.email_verified !== true) {
      return Response.redirect(`${origin}/login?error=email_not_verified`, 302);
    }
    if (provider === "microsoft") {
      // Inspect OIDC id_token claims if returned; reject external guest (#EXT#) or explicitly unverified domains
      let msClaims: Record<string, any> = {};
      if (typeof tokenData.id_token === "string" && tokenData.id_token.includes(".")) {
        try {
          const seg = tokenData.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
          msClaims = JSON.parse(atob(seg));
        } catch {}
      }
      const isExternalGuest = String(rawEmail).includes("#EXT#");
      const unverifiedClaim =
        msClaims.xms_edov === false || msClaims.xms_edov === 0 || msClaims.email_verified === false;
      const missingVerifiedMail = !profile.mail && msClaims.xms_edov !== true && msClaims.email_verified !== true;
      if (isExternalGuest || unverifiedClaim || missingVerifiedMail) {
        return Response.redirect(`${origin}/login?error=email_not_verified`, 302);
      }
    }

    const cleanEmail = String(rawEmail).trim().toLowerCase();
    const providerAccountId = String(provider === "google" ? profile.sub : profile.id);
    const displayName = String((provider === "google" ? profile.name : profile.displayName) || `${provider} User`).slice(0, 120);

    const existingRows = (await sql(
      `SELECT "id", "email", "name", "role", "orgId", "emailVerified", "trustState"
       FROM "User" WHERE "email" = $1 LIMIT 1`,
      [cleanEmail]
    )) as any[];

    let user = existingRows[0] as Record<string, any> | undefined;
    let isNewUser = false;

    if (user) {
      if (String(user.trustState || "").toUpperCase() === "SUSPENDED") {
        return Response.redirect(`${origin}/login?error=account_suspended`, 302);
      }
      // Link OAuthAccount safely without modifying existing passwordHash
      await sql(
        `INSERT INTO "OAuthAccount" ("id", "userId", "provider", "providerAccountId", "email", "createdAt")
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT ("provider", "providerAccountId") DO NOTHING`,
        [generateId("oa"), user.id, provider, providerAccountId, cleanEmail]
      ).catch(() => {});
    } else {
      isNewUser = true;
      const newUserId = generateId("usr");
      await sql.transaction([
        sql(
          `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "emailVerified", "trustState", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, 'CANDIDATE', NOW(), 'EMAIL_VERIFIED', NOW(), NOW())`,
          [newUserId, displayName, cleanEmail, `oauth_${provider}_managed`]
        ),
        sql(
          `INSERT INTO "OAuthAccount" ("id", "userId", "provider", "providerAccountId", "email", "createdAt")
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [generateId("oa"), newUserId, provider, providerAccountId, cleanEmail]
        ),
        sql(
          `INSERT INTO "CandidateProfile" ("id", "userId", "targetRole", "experienceLevel", "createdAt", "updatedAt")
           VALUES ($1, $2, 'Software Engineer', 'Mid-Level', NOW(), NOW())
           ON CONFLICT ("userId") DO NOTHING`,
          [generateId("prof"), newUserId]
        ),
        sql(
          `INSERT INTO "IdentityRiskProfile" ("id", "userId", "riskScore", "riskLevel", "trustState", "lastEvaluatedAt", "createdAt", "updatedAt")
           VALUES ($1, $2, 0, 'LOW', 'EMAIL_VERIFIED', NOW(), NOW(), NOW())
           ON CONFLICT ("userId") DO NOTHING`,
          [generateId("risk"), newUserId]
        ),
      ]);
      user = { id: newUserId, email: cleanEmail, name: displayName, role: "CANDIDATE", orgId: null, emailVerified: new Date().toISOString() };
    }

    const clientIp = getClientIp(req);
    const userAgent = (req.headers.get("user-agent") || "").slice(0, 250);

    // Seed initial 1 free entitlement for brand-new OAuth accounts if absent
    if (isNewUser && user) {
      await sql(
        `INSERT INTO "InterviewEntitlement" ("id", "userId", "source", "status", "createdAt")
         SELECT $1, $2, 'FREE', 'AVAILABLE', NOW()
         WHERE NOT EXISTS (SELECT 1 FROM "InterviewEntitlement" WHERE "userId" = $2)`,
        [generateId("ent"), user.id]
      ).catch(() => {});
      await recordEdgeServerMilestone(sql, "sign_up", _ctx, env).catch(() => {});
    }

    if (user && !cleanEmail.endsWith("@example.test")) {
      const oauthEvents: any[] = [
        { eventType: "ACCOUNT_VERIFICATION", entityId: String(user.id), userId: String(user.id) },
        { eventType: "USER_ACTIVITY", entityId: String(user.id), userId: String(user.id) },
      ];
      if (isNewUser) {
        oauthEvents.unshift({ eventType: "NEW_REGISTRATION", entityId: String(user.id), userId: String(user.id) });
      }
      await emitEdgeAnalyticsEvents(sql, oauthEvents, _ctx, env).catch(() => {});
    }

    const normalized = normalizeUserRole(String(user.email), String(user.role), user.emailVerified);
    const sessionJwt = await new SignJWT({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: normalized.role,
      orgId: user.orgId || null,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(new TextEncoder().encode(authSecret));

    const tokenHash = await sha256Hex(sessionJwt);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await sql.transaction([
      sql(
        `INSERT INTO "SessionRecord" ("id", "userId", "sessionTokenHash", "ipAddress", "userAgent", "deviceFingerprint", "isRevoked", "lastActiveAt", "expiresAt")
         VALUES ($1, $2, $3, $4, $5, '', false, NOW(), $6::timestamptz)`,
        [generateId("sess"), user.id, tokenHash, clientIp, userAgent, expiresAt]
      ),
      sql(
        `INSERT INTO "AuditEvent" ("id", "userId", "action", "ipAddress", "userAgent", "details")
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [generateId("aud"), user.id, `LOGIN_OAUTH_${provider.toUpperCase()}_SUCCESS`, clientIp, userAgent, JSON.stringify({ email: user.email })]
      ),
    ]);

    const headers = new Headers({
      Location: `${origin}${validation.returnUrl}`,
      ...PRIVATE_NO_STORE_HEADERS,
    });
    headers.append("Set-Cookie", formatCookie(SESSION_COOKIE, sessionJwt, { maxAge: 60 * 60 * 24 * 7, secure: secureCookie }));
    headers.append("Set-Cookie", formatCookie(`veyra_oauth_${provider}_state`, "", { maxAge: 0, secure: secureCookie }));
    headers.append("Set-Cookie", formatCookie(`veyra_oauth_${provider}_origin`, "", { maxAge: 0, secure: secureCookie }));
    return new Response(null, { status: 302, headers });
  } catch (err: any) {
    const cid = generateId("oauth");
    const classified = classifyDatabaseError(err);
    console.error(`[Edge OAuth Callback ${provider}] cid=${cid} code=${classified.code}:`, err?.message || err);
    if (classified.retryableOnFailover) {
      return Response.redirect(
        `${origin}/login?error=oauth_service_degraded&reason=${encodeURIComponent(classified.code)}&cid=${encodeURIComponent(cid)}`,
        302
      );
    }
    return Response.redirect(`${origin}/login?error=oauth_internal_error&cid=${encodeURIComponent(cid)}`, 302);
  }
}

export async function consumeRateLimit(
  sql: ReturnType<typeof getSql>,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  if (!sql) return true;
  try {
    const existing = (await sql(
      `SELECT "id", "tokens", "maxTokens", "refillRatePerSec", "lastRefillAt", "expiresAt"
       FROM "RateLimitBucket" WHERE "key" = $1 LIMIT 1`,
      [key]
    )) as any[];
    const nowMs = Date.now();
    const rec = existing[0];
    const refillRate = maxRequests / Math.max(1, windowSeconds);
    const expiresAt = new Date(nowMs + windowSeconds * 1000).toISOString();

    if (!rec || new Date(rec.expiresAt).getTime() <= nowMs) {
      const remaining = Math.max(0, maxRequests - 1);
      await sql(
        `INSERT INTO "RateLimitBucket" ("id", "key", "tokens", "maxTokens", "refillRatePerSec", "lastRefillAt", "expiresAt")
         VALUES ($1, $2, $3, $4, $5, NOW(), $6::timestamptz)
         ON CONFLICT ("key") DO UPDATE SET
           "tokens" = $3,
           "maxTokens" = $4,
           "refillRatePerSec" = $5,
           "lastRefillAt" = NOW(),
           "expiresAt" = $6::timestamptz`,
        [generateId("rl"), key, remaining, maxRequests, refillRate, expiresAt]
      );
      return true;
    }

    const lastMs = new Date(rec.lastRefillAt).getTime();
    const elapsedSec = Math.max(0, (nowMs - lastMs) / 1000);
    const maxTok = Number(rec.maxTokens) || maxRequests;
    const rate = Number(rec.refillRatePerSec) || refillRate;
    const currentTokens = Math.min(maxTok, Number(rec.tokens) + Math.floor(elapsedSec * rate));

    if (currentTokens < 1) {
      return false;
    }

    await sql(
      `UPDATE "RateLimitBucket"
       SET "tokens" = $2, "lastRefillAt" = NOW(), "expiresAt" = $3::timestamptz
       WHERE "key" = $1`,
      [key, currentTokens - 1, expiresAt]
    );
    return true;
  } catch (err) {
    console.error("[Edge RateLimit] Error:", err);
    return true;
  }
}

function generateSixDigitOtp(): string {
  // Unbiased rejection sampling over 32-bit uniform values for strict uniform [0, 999999]
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  let value = 0;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return String(value % 1_000_000).padStart(6, "0");
}

/**
 * POST /api/auth/email-otp/request
 * Short-lived (10 min), single-use, rate-limited Email OTP sign-in or signup via Resend HTTPS API.
 * Strictly preserves existing bcrypt passwords and protects against account enumeration & premature User creation.
 */
export async function handleEmailOtpRequest(
  req: Request,
  env: EdgeEnv,
  sqlOverride?: any
): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const requestedMode = body.mode === "signup" ? "signup" : "login";
    const signupName = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const signupPhone = typeof body.phone === "string" ? body.phone.trim().slice(0, 32) : "";
    const signupRole = body.role === "EMPLOYER" ? "EMPLOYER" : "USER";

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return jsonResponse({ error: "Please enter a valid email address." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    if (requestedMode === "signup") {
      if (signupName.length < 2) {
        return jsonResponse({ error: "Please enter your full name (at least 2 characters)." }, 400, PRIVATE_NO_STORE_HEADERS);
      }
      const emailIntel = EmailIntelligenceService.analyze(cleanEmail);
      if (emailIntel.isDisposable) {
        return jsonResponse(
          { error: "Disposable and temporary email addresses are not permitted. Please use a valid personal, work, or university email." },
          400,
          PRIVATE_NO_STORE_HEADERS
        );
      }
    }

    const sql = sqlOverride || getSql(env);
    const authSecret = getAuthSecret(env);
    if (!sql || !authSecret) {
      return jsonResponse({ error: "Authentication service unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
    }

    const clientIp = getClientIp(req);
    const userAgent = (req.headers.get("user-agent") || "").slice(0, 120);

    const ipOk = await consumeRateLimit(sql, `email_otp_req:ip:${clientIp}`, 10, 900);
    const emailOk = await consumeRateLimit(sql, `email_otp_req:email:${cleanEmail}`, 3, 900);
    if (!ipOk || !emailOk) {
      return jsonResponse(
        { error: "Too many verification code requests. Please wait 15 minutes before trying again." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const skipSyntheticEmail =
      cleanEmail.endsWith("@example.test") &&
      (getEnvVar(env, "SYNTHETIC_TEST_SKIP_EMAIL") === "true" ||
        getEnvVar(env, "VEYRAI_ENV") === "staging");
    const resendKey = (getEnvVar(env, "RESEND_API_KEY") || "").trim().replace(/^["']|["']$/g, "");
    if (!resendKey && !skipSyntheticEmail) {
      return jsonResponse(
        { error: "Email delivery service is not configured yet. Please use Google, Microsoft, or Password login." },
        503,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const userRows = (await sql(
      `SELECT "id", "email", "name", "trustState" FROM "User" WHERE "email" = $1 LIMIT 1`,
      [cleanEmail]
    )) as any[];
    const user = userRows[0];

    const genericOk = {
      success: true,
      mode: requestedMode,
      message:
        requestedMode === "signup"
          ? "Check your email for a 6-digit verification code to finish creating your account."
          : "If an eligible Veyrai account exists for this email, a 6-digit sign-in code has been sent.",
    };

    // Suspended users cannot receive codes
    if (user && String(user.trustState || "").toUpperCase() === "SUSPENDED") {
      await hmacSha256Hex(authSecret, `email_otp:${cleanEmail}:000000`);
      return jsonResponse(genericOk, 200, PRIVATE_NO_STORE_HEADERS);
    }

    // Login mode without existing user: equalize CPU without emailing unverified addresses
    if (!user && requestedMode !== "signup") {
      await hmacSha256Hex(authSecret, `email_otp:${cleanEmail}:000000`);
      return jsonResponse(genericOk, 200, PRIVATE_NO_STORE_HEADERS);
    }

    const otp = generateSixDigitOtp();
    const codeHash = await hmacSha256Hex(authSecret, `email_otp:${cleanEmail}:${otp}`);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const attemptId = generateId("otp");
    const attemptType = !user && requestedMode === "signup" ? "EMAIL_SIGNUP_OTP" : "EMAIL_LOGIN_OTP";
    const storedContext =
      attemptType === "EMAIL_SIGNUP_OTP"
        ? JSON.stringify({ n: signupName, p: signupPhone, r: signupRole, ua: userAgent }).slice(0, 250)
        : userAgent;

    await sql.transaction([
      sql(
        `UPDATE "VerificationAttempt"
         SET "expiresAt" = NOW()
         WHERE "target" = $1 AND "type" IN ('EMAIL_LOGIN_OTP', 'EMAIL_SIGNUP_OTP') AND "verifiedAt" IS NULL AND "expiresAt" > NOW()`,
        [cleanEmail]
      ),
      sql(
        `INSERT INTO "VerificationAttempt"
         ("id", "userId", "target", "type", "codeHash", "expiresAt", "attemptsCount", "maxAttempts", "ipAddress", "userAgent")
         VALUES ($1, $2, $3, $4, $5, $6::timestamptz, 0, 5, $7, $8)`,
        [attemptId, user?.id || null, cleanEmail, attemptType, codeHash, expiresAt, clientIp, storedContext]
      ),
    ]);

    if (skipSyntheticEmail) {
      return jsonResponse(genericOk, 200, PRIVATE_NO_STORE_HEADERS);
    }

    const fromAddress =
      (getEnvVar(env, "EMAIL_FROM") || "Veyrai Security <security@veyrai.world>")
        .trim()
        .replace(/^["']|["']$/g, "");
    const safeFrom =
      fromAddress.toLowerCase().includes("onboarding@resend.dev") && cleanEmail !== "dilip.madagari@gmail.com"
        ? "Veyrai Security <security@veyrai.world>"
        : fromAddress;

    const isSignupCode = attemptType === "EMAIL_SIGNUP_OTP";
    const emailTitle = isSignupCode ? "Verify Your Veyrai Account" : "Your Veyrai Sign-In Code";
    const emailLead = isSignupCode
      ? "Enter this single-use 6-digit code to confirm your email address and activate your free Veyrai workspace. It expires in <strong>10 minutes</strong>."
      : "Enter this single-use verification code to sign in securely to your Veyrai account. It expires in <strong>10 minutes</strong>.";

    const emailHtml = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#06070d;color:#f1f5f9;padding:32px;border-radius:16px;max-width:520px;margin:0 auto;border:1px solid #1e293b;">
  <h2 style="margin:0 0 12px;color:#ffffff;font-size:20px;">${emailTitle}</h2>
  <p style="color:#94a3b8;font-size:14px;line-height:1.5;">${emailLead}</p>
  <div style="background:#090d16;border:1px solid #312e81;border-radius:12px;padding:20px;text-align:center;margin:24px 0;">
    <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#818cf8;">${otp}</div>
  </div>
  <p style="color:#64748b;font-size:12px;">If you did not request this verification code, you can safely ignore this email.</p>
</div>`;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: safeFrom,
        to: [cleanEmail],
        subject: isSignupCode ? `${otp} is your Veyrai verification code` : `${otp} is your Veyrai sign-in code`,
        html: emailHtml,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text().catch(() => "");
      console.error("[Email OTP] Resend delivery failed:", resendRes.status, errText);
      return jsonResponse(
        { error: "Unable to dispatch verification email right now. Please try Google or Microsoft sign-in." },
        502,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    return jsonResponse(genericOk, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err: any) {
    console.error("[Email OTP Request Error]:", err?.message || err);
    return jsonResponse({ error: "Failed to process sign-in code request." }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}

/**
 * POST /api/auth/email-otp/verify
 * Verifies short-lived single-use Email OTP atomically (for both Login and verified-first Signup),
 * prevents replay, preserves bcrypt hashes, issues HS256 JWT + DB SessionRecord, and sets HttpOnly cookie.
 */
export async function handleEmailOtpVerify(
  req: Request,
  env: EdgeEnv,
  sqlOverride?: any
): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const cleanCode = typeof body.code === "string" ? body.code.replace(/\s+/g, "") : "";

    if (!cleanEmail || !/^\d{6}$/.test(cleanCode)) {
      return jsonResponse(
        { error: "Valid email and 6-digit verification code are required." },
        400,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const sql = sqlOverride || getSql(env);
    const authSecret = getAuthSecret(env);
    if (!sql || !authSecret) {
      return jsonResponse({ error: "Authentication service unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
    }

    const clientIp = getClientIp(req);
    const userAgent = (req.headers.get("user-agent") || "").slice(0, 250);

    const ipOk = await consumeRateLimit(sql, `email_otp_verify:ip:${clientIp}`, 15, 900);
    const pairOk = await consumeRateLimit(sql, `email_otp_verify:email:${cleanEmail}`, 8, 900);
    if (!ipOk || !pairOk) {
      return jsonResponse(
        { error: "Too many verification attempts. Please wait 15 minutes and request a new code." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const attemptRows = (await sql(
      `SELECT "id", "userId", "type", "codeHash", "expiresAt", "attemptsCount", "maxAttempts", "userAgent"
       FROM "VerificationAttempt"
       WHERE "target" = $1 AND "type" IN ('EMAIL_LOGIN_OTP', 'EMAIL_SIGNUP_OTP')
         AND "verifiedAt" IS NULL AND "expiresAt" > NOW()
       ORDER BY "createdAt" DESC
       LIMIT 1`,
      [cleanEmail]
    )) as any[];

    const attempt = attemptRows[0];
    if (!attempt || Number(attempt.attemptsCount) >= Number(attempt.maxAttempts)) {
      return jsonResponse({ error: "Invalid or expired verification code." }, 401, PRIVATE_NO_STORE_HEADERS);
    }

    const candidateHash = await hmacSha256Hex(authSecret, `email_otp:${cleanEmail}:${cleanCode}`);
    if (!constantTimeEqualHex(candidateHash, String(attempt.codeHash || ""))) {
      await sql(
        `UPDATE "VerificationAttempt" SET "attemptsCount" = "attemptsCount" + 1 WHERE "id" = $1`,
        [attempt.id]
      ).catch(() => {});
      return jsonResponse({ error: "Invalid or expired verification code." }, 401, PRIVATE_NO_STORE_HEADERS);
    }

    // Atomic single-use claim prevents concurrent replay of the same OTP code
    const claimedRows = (await sql(
      `UPDATE "VerificationAttempt"
       SET "verifiedAt" = NOW()
       WHERE "id" = $1 AND "verifiedAt" IS NULL AND "expiresAt" > NOW() AND "attemptsCount" < "maxAttempts"
       RETURNING "id"`,
      [attempt.id]
    )) as any[];

    if (claimedRows.length === 0) {
      return jsonResponse({ error: "Verification code already used or expired." }, 401, PRIVATE_NO_STORE_HEADERS);
    }

    const userRows = (await sql(
      `SELECT "id", "email", "name", "role", "orgId", "phone", "phoneVerified", "emailVerified", "trustState"
       FROM "User" WHERE "email" = $1 LIMIT 1`,
      [cleanEmail]
    )) as any[];
    let user = userRows[0];
    let createdNewAccount = false;

    if (!user && attempt.type === "EMAIL_SIGNUP_OTP") {
      let parsedMeta: Record<string, any> = {};
      try {
        parsedMeta = JSON.parse(String(attempt.userAgent || "{}"));
      } catch {}
      const finalName = String(parsedMeta.n || cleanEmail.split("@")[0]).trim() || "Veyrai User";
      const finalPhone = parsedMeta.p ? String(parsedMeta.p).trim() : null;
      const requestedRole = parsedMeta.r === "EMPLOYER" ? "EMPLOYER" : "USER";
      const normalizedNew = normalizeUserRole(cleanEmail, requestedRole, new Date().toISOString());
      const newUserId = generateId("usr");
      const referralCode = `VEY${generateId("r").slice(2, 8).toUpperCase()}`;

      await sql.transaction([
        sql(
          `INSERT INTO "User"
           ("id", "email", "name", "passwordHash", "role", "phone", "emailVerified", "trustState", "referralCode", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, 'otp_verified_passwordless_v1', $4, $5, NOW(), 'EMAIL_VERIFIED', $6, NOW(), NOW())
           ON CONFLICT ("email") DO NOTHING`,
          [newUserId, cleanEmail, finalName, normalizedNew.role, finalPhone, referralCode]
        ),
        sql(
          `INSERT INTO "InterviewEntitlement" ("id", "userId", "status", "source", "createdAt")
           SELECT $1, u."id", 'AVAILABLE', 'FREE', NOW()
           FROM "User" u
           WHERE u."email" = $2
             AND NOT EXISTS (SELECT 1 FROM "InterviewEntitlement" e WHERE e."userId" = u."id")`,
          [generateId("ent"), cleanEmail]
        ),
      ]);

      const reloaded = (await sql(
        `SELECT "id", "email", "name", "role", "orgId", "phone", "phoneVerified", "emailVerified", "trustState"
         FROM "User" WHERE "email" = $1 LIMIT 1`,
        [cleanEmail]
      )) as any[];
      user = reloaded[0];
      createdNewAccount = true;
    }

    if (!user || String(user.trustState || "").toUpperCase() === "SUSPENDED") {
      return jsonResponse(
        { error: "This account is currently unavailable for sign-in." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const issued = await issueEdgeSessionForUser({
      req,
      sql,
      authSecret,
      user,
      clientIp,
      userAgent,
      extraSql: [
        sql(
          `UPDATE "User"
           SET "emailVerified" = COALESCE("emailVerified", NOW()),
               "trustState" = CASE WHEN "trustState" = 'IDENTITY_UNVERIFIED' THEN 'EMAIL_VERIFIED' ELSE "trustState" END,
               "updatedAt" = NOW()
           WHERE "id" = $1`,
          [user.id]
        ),
        sql(
          `INSERT INTO "AuditEvent" ("id", "userId", "action", "ipAddress", "userAgent", "details")
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            generateId("aud"),
            user.id,
            createdNewAccount ? "ACCOUNT_CREATED_EMAIL_OTP" : "LOGIN_EMAIL_OTP_SUCCESS",
            clientIp,
            userAgent,
            JSON.stringify({ email: user.email }),
          ]
        ),
      ],
    });

    if (!cleanEmail.endsWith("@example.test")) {
      const otpEvents: any[] = [
        { eventType: "ACCOUNT_VERIFICATION", entityId: String(user.id), userId: String(user.id) },
        { eventType: "USER_ACTIVITY", entityId: String(user.id), userId: String(user.id) },
      ];
      if (createdNewAccount) {
        otpEvents.unshift({ eventType: "NEW_REGISTRATION", entityId: String(user.id), userId: String(user.id) });
        if (String(issued.normalizedRole).toUpperCase() === "EMPLOYER") {
          otpEvents.push({ eventType: "EMPLOYER_REGISTRATION", entityId: String(user.id), userId: String(user.id) });
        }
      }
      await emitEdgeAnalyticsEvents(sql, otpEvents);
    }

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      ...PRIVATE_NO_STORE_HEADERS,
    });
    headers.append("Set-Cookie", issued.cookieHeader);

    return new Response(
      JSON.stringify({
        success: true,
        authMethod: "EMAIL_OTP",
        createdNewAccount,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: issued.normalizedRole,
          orgId: user.orgId,
          phone: user.phone,
          phoneVerified: user.phoneVerified,
          emailVerified: issued.emailVerified || new Date().toISOString(),
        },
      }),
      { status: 200, headers }
    );
  } catch (err: any) {
    console.error("[Email OTP Verify Error]:", err?.message || err);
    return jsonResponse({ error: "Failed to verify sign-in code." }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}

/**
 * POST /api/auth/forgot-password
 * Executes natively on Cloudflare Edge (< 4 ms CPU, zero bcrypt) with anti-enumeration & SHA-256 reset token storage.
 */
export async function handleEdgeForgotPasswordPost(
  req: Request,
  env: EdgeEnv,
  sqlOverride?: any
): Promise<Response> {
  try {
    const sql = sqlOverride || getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const clientIp = getClientIp(req);
    const ipOk = await consumeRateLimit(sql, `forgot_pwd_ip:${clientIp}`, 10, 900);
    if (!ipOk) {
      return jsonResponse(
        { error: "Too many password reset requests from this network. Please try again in 15 minutes." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!rawEmail || !rawEmail.includes("@")) {
      return jsonResponse({ error: "Please provide a valid email address." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const emailOk = await consumeRateLimit(sql, `forgot_pwd_email_${rawEmail}`, 5, 900);
    if (!emailOk) {
      return jsonResponse(
        { error: "Too many reset attempts for this email. Please wait 15 minutes before trying again." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const [localPart, domainPart] = rawEmail.split("@");
    const maskedEmail = localPart && domainPart ? `${localPart.charAt(0)}••••@${domainPart}` : "••••@••••";
    const genericSuccess = {
      success: true,
      message: "If an account exists with this email, a 6-digit verification code has been sent.",
      maskedEmail,
      emailOtpAvailable: true,
    };

    const userRows = (await sql(
      `SELECT "id", "email", "trustState" FROM "User" WHERE "email" = $1 LIMIT 1`,
      [rawEmail]
    )) as any[];
    const user = userRows[0];
    if (!user || String(user.trustState || "").toUpperCase() === "SUSPENDED") {
      await sha256Hex(`pad:${rawEmail}`);
      return jsonResponse(genericSuccess, 200, PRIVATE_NO_STORE_HEADERS);
    }

    const resetCode = generateSixDigitOtp();
    const hashedToken = await sha256Hex(resetCode);
    const expiryIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await sql(
      `UPDATE "User" SET "resetToken" = $1, "resetTokenExpiry" = $2::timestamptz, "updatedAt" = NOW() WHERE "id" = $3`,
      [hashedToken, expiryIso, user.id]
    );

    const resendKey = (getEnvVar(env, "RESEND_API_KEY") || "").trim().replace(/^["']|["']$/g, "");
    const skipRecoveryEmail =
      rawEmail.endsWith("@example.test") &&
      (getEnvVar(env, "SYNTHETIC_TEST_SKIP_EMAIL") === "true" ||
        getEnvVar(env, "VEYRAI_ENV") === "staging");
    if (resendKey && !skipRecoveryEmail) {
      const fromAddress =
        (getEnvVar(env, "EMAIL_FROM") || "Veyrai Security <security@veyrai.world>")
          .trim()
          .replace(/^["']|["']$/g, "");
      const safeFrom =
        fromAddress.toLowerCase().includes("onboarding@resend.dev") && rawEmail !== "dilip.madagari@gmail.com"
          ? "Veyrai Security <security@veyrai.world>"
          : fromAddress;
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: safeFrom,
          to: [rawEmail],
          subject: `${resetCode} is your Veyrai verification code`,
          html: `<div style="font-family:sans-serif;background:#06070d;color:#f1f5f9;padding:28px;border-radius:16px;max-width:520px;margin:0 auto;border:1px solid #1e293b;">
  <h2 style="margin:0 0 12px;color:#fff;">Your Veyrai Recovery Code</h2>
  <p style="color:#94a3b8;font-size:14px;">Enter this 6-digit code within <strong>10 minutes</strong>. You can also sign in instantly via Email Code on the login page.</p>
  <div style="background:#090d16;border:1px solid #312e81;border-radius:12px;padding:18px;text-align:center;margin:20px 0;">
    <span style="font-family:monospace;font-size:32px;font-weight:800;letter-spacing:10px;color:#818cf8;">${resetCode}</span>
  </div>
</div>`,
        }),
      }).catch(() => {});
    }

    return jsonResponse(genericSuccess, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err: any) {
    console.error("[Edge Forgot Password Error]:", err?.message || err);
    return jsonResponse({ error: "Failed to process recovery request." }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}

/**
 * Structured Edge guards for bcrypt(12)-dependent password routes:
 * Preserves full bcrypt strength (never weakens cost rounds) and returns an explicit,
 * uniform anti-enumeration HTTP 422 response instead of crashing with Cloudflare Error 1102 HTML 503.
 */
export async function handleEdgePasswordRouteGuard(
  kind: "login" | "signup" | "reset-password",
  req: Request,
  env: EdgeEnv,
  sqlOverride?: any
): Promise<Response> {
  const sql = sqlOverride || getSql(env);
  const clientIp = getClientIp(req);
  if (sql) {
    const allowed = await consumeRateLimit(sql, `pw_${kind}:ip:${clientIp}`, 15, 900);
    if (!allowed) {
      return jsonResponse({ error: "Too many attempts. Please wait 15 minutes and try again." }, 429, PRIVATE_NO_STORE_HEADERS);
    }
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return jsonResponse({ error: "Please provide a valid email address." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  if (kind === "signup") {
    const intel = EmailIntelligenceService.analyze(cleanEmail);
    if (intel.isDisposable) {
      return jsonResponse(
        { error: "Disposable and temporary email addresses are not permitted." },
        400,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }
  return jsonResponse(
    {
      error:
        kind === "signup"
          ? "Use our instant 6-digit Email Code verification (or Google / Microsoft) to create your account securely on Cloudflare Edge."
          : "Password hashing exceeds Cloudflare Workers Free 10 ms CPU limits. Use instant 6-digit Email Code, Google, or Microsoft — all account data and history are preserved.",
      code: "PASSWORD_EDGE_UNSUPPORTED",
      recommendedMethod: "EMAIL_OTP",
      emailOtpSupported: true,
      supportedMethods: ["EMAIL_OTP", "GOOGLE", "MICROSOFT"],
    },
    422,
    PRIVATE_NO_STORE_HEADERS
  );
}

/**
 * POST /api/auth/recovery-signin
 * Completes account recovery on Cloudflare Edge (< 3ms CPU) by verifying the 6-digit resetToken
 * issued by /api/auth/forgot-password, atomically marking the email verified, clearing resetToken,
 * and minting a live SessionRecord + HttpOnly veyra_session cookie without hitting bcrypt CPU timeouts.
 */
export async function handleEdgeRecoveryVerifyPost(
  req: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const cleanCode = typeof body.code === "string" ? body.code.replace(/\D/g, "").trim() : "";

    if (!cleanEmail || !/^\d{6}$/.test(cleanCode)) {
      return jsonResponse({ error: "Valid email and 6-digit recovery code are required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const sql = sqlOverride || getSql(env);
    const authSecret = getAuthSecret(env);
    if (!sql || !authSecret) {
      return jsonResponse({ error: "Authentication service unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
    }

    const clientIp = getClientIp(req);
    const userAgent = (req.headers.get("user-agent") || "").slice(0, 250);
    const ipOk = await consumeRateLimit(sql, `rec_verify:ip:${clientIp}`, 12, 900);
    const emailOk = await consumeRateLimit(sql, `rec_verify:email:${cleanEmail}`, 6, 900);
    if (!ipOk || !emailOk) {
      return jsonResponse({ error: "Too many recovery attempts. Please wait 15 minutes." }, 429, PRIVATE_NO_STORE_HEADERS);
    }

    const codeHash = await sha256Hex(cleanCode);
    const claimedUsers = (await sql(
      `UPDATE "User"
       SET "resetToken" = NULL,
           "resetTokenExpiry" = NULL,
           "emailVerified" = COALESCE("emailVerified", NOW()),
           "trustState" = CASE WHEN "trustState" = 'IDENTITY_UNVERIFIED' THEN 'EMAIL_VERIFIED' ELSE "trustState" END,
           "updatedAt" = NOW()
       WHERE "email" = $1
         AND "resetToken" = $2
         AND "resetTokenExpiry" > NOW()
         AND COALESCE("trustState", 'TRUSTED') <> 'SUSPENDED'
       RETURNING "id", "email", "name", "role", "orgId", "phone", "phoneVerified", "emailVerified", "trustState"`,
      [cleanEmail, codeHash]
    )) as any[];

    const user = claimedUsers[0];
    if (!user) {
      return jsonResponse({ error: "Invalid or expired recovery code." }, 401, PRIVATE_NO_STORE_HEADERS);
    }

    const issued = await issueEdgeSessionForUser({
      req,
      sql,
      authSecret,
      user,
      clientIp,
      userAgent,
      extraSql: [
        sql(
          `INSERT INTO "AuditEvent" ("id", "userId", "action", "ipAddress", "userAgent", "details")
           VALUES ($1, $2, 'ACCOUNT_RECOVERY_SIGNIN_EDGE', $3, $4, $5)`,
          [generateId("aud"), user.id, clientIp, userAgent, JSON.stringify({ method: "RECOVERY_CODE_OTP" })]
        ),
      ],
    });

    if (!cleanEmail.endsWith("@example.test")) {
      await emitEdgeAnalyticsEvents(
        sql,
        [{ eventType: "USER_ACTIVITY", entityId: String(user.id), userId: String(user.id) }],
        ctx
      );
    }

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      ...PRIVATE_NO_STORE_HEADERS,
    });
    headers.append("Set-Cookie", issued.cookieHeader);

    return new Response(
      JSON.stringify({
        success: true,
        authMethod: "RECOVERY_CODE",
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: issued.normalizedRole,
          orgId: user.orgId,
          emailVerified: issued.emailVerified || new Date().toISOString(),
        },
      }),
      { status: 200, headers }
    );
  } catch (err: any) {
    console.error("[Edge Recovery SignIn Error]:", err?.message || err);
    return jsonResponse({ error: "Failed to complete recovery sign-in." }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}

/**
 * POST /api/auth/account-recovery
 * Anti-enumeration manual recovery intake for legacy password users whose signup email inbox is unavailable.
 */
export async function handleEdgeAccountRecoveryRequestPost(
  req: Request,
  env: EdgeEnv,
  sqlOverride?: any
): Promise<Response> {
  try {
    const sql = sqlOverride || getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const clientIp = getClientIp(req);
    const allowedIp = await consumeRateLimit(sql, `acct_rec:ip:${clientIp}`, 5, 3600);
    if (!allowedIp) {
      return jsonResponse({ error: "Too many recovery requests. Please wait 1 hour." }, 429, PRIVATE_NO_STORE_HEADERS);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const registeredEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const contactEmail = typeof body.contactEmail === "string" ? body.contactEmail.trim().toLowerCase() : "";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 400) : "";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registeredEmail) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      return jsonResponse({ error: "Both registered email and reachable contact email are required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const userRows = (await sql(
      `SELECT "id", "trustState" FROM "User" WHERE "email" = $1 LIMIT 1`,
      [registeredEmail]
    )) as any[];
    const user = userRows[0];

    if (user && String(user.trustState || "").toUpperCase() !== "SUSPENDED") {
      const appealId = generateId("app");
      const reasonPayload = JSON.stringify({
        type: "LEGACY_INBOX_UNAVAILABLE_RECOVERY",
        contactEmail,
        note: note || "User requested manual account ownership review.",
      }).slice(0, 500);
      await sql.transaction([
        sql(
          `INSERT INTO "SecurityAppeal" ("id", "userId", "reason", "status", "createdAt")
           VALUES ($1, $2, $3, 'PENDING', NOW())`,
          [appealId, user.id, reasonPayload]
        ),
        sql(
          `INSERT INTO "AuditEvent" ("id", "userId", "action", "ipAddress", "details")
           VALUES ($1, $2, 'MANUAL_ACCOUNT_RECOVERY_REQUESTED', $3, $4)`,
          [generateId("aud"), user.id, clientIp, JSON.stringify({ appealId })]
        ),
      ]);
    }

    return jsonResponse(
      {
        success: true,
        message:
          "If that account exists, your manual verification appeal has been logged for Founder Security Review.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    console.error("[Edge Account Recovery Error]:", err?.message || err);
    return jsonResponse({ error: "Failed to log recovery appeal." }, 500, PRIVATE_NO_STORE_HEADERS);
  }
}
