import { neon } from "@neondatabase/serverless";
import {
  recordLiveAnalyticsEventSql,
  type LiveAnalyticsEventInput,
} from "../lib/analytics/liveAnalyticsLedger.ts";
import {
  getDomainMetricsSnapshot,
  getFailoverCoreSql,
  getIsolatedAnalyticsSql,
  resolveDomainConnectionUrl,
} from "./edgeDbRouter.ts";

export interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface EdgeEnv {
  ASSETS?: AssetsFetcher;
  DATABASE_URL?: string;
  CORE_PRIMARY_DATABASE_URL?: string;
  CORE_SECONDARY_DATABASE_URL?: string;
  ASSESSMENTS_DATABASE_URL?: string;
  ANALYTICS_DATABASE_URL?: string;
  STAGING_DATABASE_URL?: string;
  STAGING_CORE_DATABASE_URL?: string;
  STAGING_ASSESSMENTS_DATABASE_URL?: string;
  STAGING_ANALYTICS_DATABASE_URL?: string;
  ASSESSMENT_PROJECTION_DATABASE_URL?: string;
  ANALYTICS_PROJECTION_DATABASE_URL?: string;
  ENABLE_DATABASE_DOMAIN_SPLIT?: string;
  ALLOW_CORE_SECONDARY_PROMOTION?: string;
  ACTIVE_CORE_DOMAIN?: string;
  CORE_PRIMARY_FENCED?: string;
  ACTIVE_PROMOTION_EPOCH?: string;
  AUTO_FAILOVER_ENABLED?: string;
  ALLOW_DEGRADED_JWT_FALLBACK?: string;
  ENABLE_ANALYTICS_PROJECTION?: string;
  ENABLE_ASSESSMENT_PROJECTION?: string;
  VEYRAI_ENV?: string;
  NEON_API_KEY?: string;
  DR_BACKUP_AT?: string;
  DR_VERIFIED_AT?: string;
  AUTH_SECRET?: string;
  JWT_SECRET?: string;
  FOUNDER_ADMIN_EMAIL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  CARTESIA_API_KEY?: string;
  CARTESIA_MARCUS_VOICE_ID?: string;
  CARTESIA_ELENA_VOICE_ID?: string;
  CARTESIA_WEBHOOK_SECRET?: string;
  CARTESIA_MANAGED_AGENTS_ENABLED?: string;
  CARTESIA_AGENT_RECORDING_REDACT_ON_COMPLETE?: string;
  CARTESIA_ELENA_AGENT_ID?: string;
  CARTESIA_MARCUS_AGENT_ID?: string;
  CARTESIA_AGENT_ID?: string;
  CARTESIA_AGENT_MODEL_ID?: string;
  CARTESIA_ADMIN_API_KEY?: string;
  RESUME_CARTESIA_AGENT?: string;
  CARTESIA_POLICY_ALLOW_EXTERNAL?: string;
  CARTESIA_EMERGENCY_KILL_SWITCH?: string;
  DODO_PAYMENTS_API_KEY?: string;
  DODO_PAYMENTS_WEBHOOK_SECRET?: string;
  DODO_PAYMENTS_TEST_MODE?: string;
  ALLOW_LIVE_DODO_PAYMENTS?: string;
  ENABLE_DODO_SANDBOX_PREVIEW?: string;
  NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW?: string;
  PISTON_API_URL?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_API_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  NEXT_PUBLIC_RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  R2_ACCOUNT_ID?: string;
  NEXT_PUBLIC_CLOUDFLARE_WS_URL?: string;
  NEXT_PUBLIC_APP_URL?: string;
  APP_URL?: string;
  STRICT_FREE_MODE?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  MONGODB_URI?: string;
  MONGODB_DATABASE?: string;
  MONGODB_ENABLED?: string;
  MONGODB_TELEMETRY_ENABLED?: string;
  MONGODB_PROCTORING_ENABLED?: string;
  MONGODB_REPORT_PROJECTIONS_ENABLED?: string;
  MONGODB_TRANSCRIPTS_ENABLED?: string;
  MONGODB_SIMULATION_ENABLED?: string;
  NODE_ENV?: string;
}

export async function getOrgMemberRoleSql(
  sql: (...args: any[]) => Promise<any>,
  orgId: string | null | undefined,
  userId: string
): Promise<string | null> {
  if (!orgId) return null;
  try {
    const rows = (await sql(
      `SELECT "orgRole" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`,
      [orgId, userId]
    )) as any[];
    return rows[0]?.orgRole ? String(rows[0].orgRole).toUpperCase() : null;
  } catch {
    return null;
  }
}

export interface EdgeExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export const SESSION_COOKIE = "veyra_session";

export const PRIVATE_NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
  "CDN-Cache-Control": "no-store",
};

export function getSql(env: EdgeEnv) {
  if (env.VEYRAI_ENV === "staging" || env.APP_URL?.includes("veyra-staging-isolated")) {
    // Dedicated staging may never inherit process or production credentials.
    if (!env.DATABASE_URL) return null;
    const target = new URL(env.DATABASE_URL);
    if (target.hostname.split(".")[0].replace(/-pooler$/, "") !== "ep-fancy-haze-bop64s6i" ||
        !target.hostname.endsWith(".neon.tech") || target.pathname !== "/veyrai_staging_core") {
      throw new Error("STAGING_DATABASE_ISOLATION_VIOLATION");
    }
    return neon(env.DATABASE_URL);
  }
  const failoverSql = getFailoverCoreSql(env);
  if (failoverSql) return failoverSql;
  const url =
    env.DATABASE_URL ||
    (typeof process !== "undefined" ? process.env.DATABASE_URL : undefined);
  if (!url) return null;
  return neon(url);
}

export function getEnvVar(env: EdgeEnv, key: keyof EdgeEnv): string | undefined {
  const fromEnv = env[key];
  if (typeof fromEnv === "string" && fromEnv.length > 0) return fromEnv;
  if (typeof process !== "undefined") {
    const fromProc = process.env[key as string];
    if (typeof fromProc === "string" && fromProc.length > 0) return fromProc;
  }
  return undefined;
}

export function getAuthSecret(env: EdgeEnv): string | null {
  return (
    getEnvVar(env, "AUTH_SECRET") ||
    (typeof process !== "undefined" ? process.env.JWT_SECRET : undefined) ||
    null
  );
}

export function getCookie(req: Request, name: string): string | null {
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

export function formatCookie(
  name: string,
  value: string,
  opts: {
    maxAge: number;
    secure: boolean;
    httpOnly?: boolean;
    sameSite?: "lax" | "strict" | "none";
  }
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

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getClientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.split(",")[0].trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

export function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeJsonForScriptTag(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function generateId(prefix = "edge"): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
}

export async function recordEdgeServerMilestone(
  sql: NonNullable<ReturnType<typeof getSql>>,
  eventName: string,
  ctx?: EdgeExecutionContext,
  env?: EdgeEnv
): Promise<void> {
  const clean = String(eventName || "").trim().toLowerCase();
  if (!clean) return;
  if (env) {
    const snap = getDomainMetricsSnapshot(env, "core_primary");
    if (snap.quotaThreshold >= 90) return;
  }
  const targetSql = (env ? getIsolatedAnalyticsSql(env) : null) || sql;
  const dateKey = new Date().toISOString().slice(0, 10);
  const work = (targetSql as any)(
    `INSERT INTO "SiteAnalyticsDaily" ("id", "dateKey", "metricType", "dimensionKey", "count", "updatedAt")
     VALUES ($1, $2, 'EVENT', $3, 1, NOW())
     ON CONFLICT ("dateKey", "metricType", "dimensionKey")
     DO UPDATE SET "count" = "SiteAnalyticsDaily"."count" + 1, "updatedAt" = NOW()`,
    [generateId("ana"), dateKey, clean]
  ).catch(() => null);
  if (ctx?.waitUntil) {
    ctx.waitUntil(work);
  } else {
    await work;
  }
}

export async function emitEdgeAnalyticsEvents(
  sql: NonNullable<ReturnType<typeof getSql>>,
  events: LiveAnalyticsEventInput[],
  ctx?: EdgeExecutionContext,
  env?: EdgeEnv
): Promise<void> {
  if (env) {
    const snap = getDomainMetricsSnapshot(env, "core_primary");
    if (snap.quotaThreshold >= 90) return;
  }
  const targetSql = (env ? getIsolatedAnalyticsSql(env) : null) || sql;
  const work = (async () => {
    for (const evt of events) {
      await recordLiveAnalyticsEventSql((q, p) => (targetSql as any)(q, p), evt).catch(() => null);
    }
  })();
  if (ctx?.waitUntil) {
    ctx.waitUntil(work);
  } else {
    await work;
  }
}
