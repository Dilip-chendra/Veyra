import { neon } from "@neondatabase/serverless";
import type { EdgeEnv } from "./edgeShared.ts";
import type { DatabaseDomain } from "../lib/db/tableOwnership.ts";

export const NEON_FREE_MONTHLY_TRANSFER_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB monthly public transfer allowance
export const EGRESS_WARNING_THRESHOLDS = [0.5, 0.75, 0.9, 1.0] as const;

export interface DomainMetricsSnapshot {
  domain: DatabaseDomain;
  configured: boolean;
  host: string | null;
  databaseName: string | null;
  queryCount: number;
  estimatedResponseBytes: number;
  errorCount: number;
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  circuitState: "HEALTHY" | "DEGRADED" | "UNAVAILABLE";
  writable: boolean;
  isolatedEndpoint: boolean;
}

const domainStats = new Map<
  DatabaseDomain,
  {
    queryCount: number;
    totalLatencyMs: number;
    lastLatencyMs: number | null;
    estimatedResponseBytes: number;
    errorCount: number;
    lastSuccessAt: string | null;
    lastErrorAt: string | null;
    lastErrorMessage: string | null;
    consecutiveErrors: number;
  }
>();

function getOrInitStats(domain: DatabaseDomain) {
  let s = domainStats.get(domain);
  if (!s) {
    s = {
      queryCount: 0,
      totalLatencyMs: 0,
      lastLatencyMs: null,
      estimatedResponseBytes: 0,
      errorCount: 0,
      lastSuccessAt: null,
      lastErrorAt: null,
      lastErrorMessage: null,
      consecutiveErrors: 0,
    };
    domainStats.set(domain, s);
  }
  return s;
}

function readEnvVal(env: EdgeEnv, key: string): string | undefined {
  const fromEnv = (env as Record<string, any>)?.[key];
  if (typeof fromEnv === "string" && fromEnv.length > 0) return fromEnv;
  return undefined;
}

export function isStagingRuntimeEnv(env: EdgeEnv): boolean {
  const appUrl = (readEnvVal(env, "APP_URL") || readEnvVal(env, "NEXT_PUBLIC_APP_URL") || "").toLowerCase();
  const mode = (readEnvVal(env, "VEYRAI_ENV") || readEnvVal(env, "ENVIRONMENT") || "").toLowerCase();
  return appUrl.includes("veyra-staging") || mode === "staging";
}

export function assertSafeEnvironmentUrl(env: EdgeEnv, url: string, domain: DatabaseDomain): void {
  const target = new URL(url);
  const endpoint = target.hostname.split(".")[0].replace(/-pooler$/, "");
  const staging = isStagingRuntimeEnv(env);
  if (staging) {
    const expected = domain === "core_primary" ? "core" : domain;
    if (endpoint !== "ep-fancy-haze-bop64s6i" || !target.hostname.endsWith(".neon.tech") ||
        target.pathname !== "/veyrai_staging_" + expected || domain === "core_secondary") {
      throw new Error("STAGING_ISOLATION_VIOLATION");
    }
  } else {
    const expectedEndpoint = {
      core_primary: "ep-green-tree-b50u9l0u",
      core_secondary: "ep-plain-resonance-bnfwnmcw",
      assessments: "ep-delicate-dust-bo9if7hx",
      analytics: "ep-calm-rice-boyozplh",
    }[domain];
    if (endpoint !== expectedEndpoint || !target.hostname.endsWith(".neon.tech") || target.pathname !== "/neondb") {
      throw new Error("PRODUCTION_ISOLATION_VIOLATION");
    }
  }
  if (target.hostname.endsWith(".neon.tech") && target.searchParams.get("sslmode") === "disable") {
    throw new Error("TLS_REQUIRED");
  }
}

export function resolveDomainConnectionUrl(env: EdgeEnv, domain: DatabaseDomain): string | null {
  const staging = isStagingRuntimeEnv(env);
  if (staging && domain === "core_secondary") return null;
  const prefix = staging ? "STAGING_" : "";
  const key = domain === "core_primary" ? (staging ? "STAGING_CORE" : "CORE_PRIMARY") : prefix + domain.toUpperCase();
  // Keep existing transactional workloads colocated until domain migration is verified.
  if ((domain === "assessments" || domain === "analytics") &&
      (!staging || readEnvVal(env, "ENABLE_DATABASE_DOMAIN_SPLIT") !== "true")) {
    return resolveDomainConnectionUrl(env, "core_primary");
  }
  let url = readEnvVal(env, key + "_DATABASE_URL");
  if (domain === "core_primary") {
    url ||= (staging && readEnvVal(env, "STAGING_DATABASE_URL")) || readEnvVal(env, "DATABASE_URL");
  }
  if (!url) return null;
  assertSafeEnvironmentUrl(env, url, domain);
  return url;
}

function estimatePayloadBytes(res: unknown): number {
  if (res === null || res === undefined) return 0;
  try {
    return new TextEncoder().encode(JSON.stringify(res)).byteLength;
  } catch {
    return 256;
  }
}

export type DomainSqlClient = ReturnType<typeof neon<false, false>>;

export class DomainDatabaseUnavailableError extends Error {
  public readonly domain: DatabaseDomain;
  public readonly code: string;
  constructor(domain: DatabaseDomain, message: string) {
    super(message);
    this.domain = domain;
    this.code = `${domain.toUpperCase()}_UNAVAILABLE`;
  }
}

export function getDomainSql(
  env: EdgeEnv,
  domain: DatabaseDomain,
  options?: { allowSecondaryWritePromotion?: boolean }
): DomainSqlClient | null {
  const url = resolveDomainConnectionUrl(env, domain);
  if (!url) return null;

  const baseSql = neon(url);
  const stats = getOrInitStats(domain);

  // Neon query objects must remain lazy until awaited or batched by transaction().
  const wrapped: any = (queryOrStrings: any, ...rest: any[]) => {
    const query = (baseSql as any)(queryOrStrings, ...rest);
    if (domain === "core_secondary") {
      return baseSql.transaction([query], { readOnly: true }).then(rows => rows[0]);
    }
    return new Proxy(query, {
      get(target, prop) {
        if (prop !== "then" && prop !== "catch" && prop !== "finally") return Reflect.get(target, prop);
        return (...args: any[]) => {
          const start = Date.now();
          const tracked = Promise.resolve(target).then(result => {
            stats.queryCount++;
            stats.lastLatencyMs = Date.now() - start;
            stats.totalLatencyMs += stats.lastLatencyMs;
            stats.estimatedResponseBytes += estimatePayloadBytes(result);
            stats.lastSuccessAt = new Date().toISOString();
            stats.consecutiveErrors = 0;
            return result;
          }, error => {
            stats.errorCount++;
            stats.consecutiveErrors++;
            stats.lastErrorAt = new Date().toISOString();
            stats.lastErrorMessage = "Database request failed";
            throw error;
          });
          return (tracked as any)[prop](...args);
        };
      },
    });
  };

  wrapped.transaction = async (queries: any[], opts?: any) => {
    if (domain === "core_secondary") {
      throw new Error(
        "SPLIT_BRAIN_GUARD: Transactions on Core Secondary are blocked unless Founder DR promotion is authorized."
      );
    }
    const t0 = Date.now();
    try {
      const result = await (baseSql as any).transaction(queries, opts);
      const dur = Math.max(0, Date.now() - t0);
      stats.queryCount += Math.max(1, queries.length);
      stats.totalLatencyMs += dur;
      stats.lastLatencyMs = dur;
      stats.estimatedResponseBytes += estimatePayloadBytes(result);
      stats.lastSuccessAt = new Date().toISOString();
      stats.consecutiveErrors = 0;
      return result;
    } catch (err: any) {
      stats.errorCount += 1;
      stats.consecutiveErrors += 1;
      stats.lastErrorAt = new Date().toISOString();
      stats.lastErrorMessage = "Database request failed";
      throw err;
    }
  };

  return wrapped as DomainSqlClient;
}

export function getCoreSql(env: EdgeEnv): DomainSqlClient | null {
  return getDomainSql(env, "core_primary");
}

export function getCoreSecondarySql(
  env: EdgeEnv,
  options?: { allowSecondaryWritePromotion?: boolean }
): DomainSqlClient | null {
  return getDomainSql(env, "core_secondary", options);
}

export function getAssessmentsSql(env: EdgeEnv): DomainSqlClient | null {
  return getDomainSql(env, "assessments");
}

export function getAnalyticsSql(env: EdgeEnv): DomainSqlClient | null {
  return getDomainSql(env, "analytics");
}

/**
 * Runs a non-critical Analytics DB read/write with graceful degradation.
 * Analytics outages must never fail login, interviews, or core user journeys.
 */
export async function executeAnalyticsSafe<T>(
  env: EdgeEnv,
  fn: (sql: DomainSqlClient) => Promise<T>,
  fallback: T
): Promise<{ ok: boolean; stale: boolean; data: T; error?: string }> {
  try {
    const sql = getAnalyticsSql(env);
    if (!sql) {
    return { ok: false, stale: true, data: fallback, error: "Analytics database not configured" };
    }
    const data = await fn(sql);
    return { ok: true, stale: false, data };
  } catch (err: any) {
    const stats = getOrInitStats("analytics");
    stats.errorCount += 1;
    stats.consecutiveErrors += 1;
    stats.lastErrorAt = new Date().toISOString();
    stats.lastErrorMessage = "Database request failed";
    return {
      ok: false,
      stale: true,
      data: fallback,
      error: "Analytics temporarily unavailable",
    };
  }
}

export function getDomainMetricsSnapshot(env: EdgeEnv, domain: DatabaseDomain): DomainMetricsSnapshot {
  let host: string | null = null;
  let databaseName: string | null = null;
  let configured = false;
  try {
    const url = resolveDomainConnectionUrl(env, domain);
    if (url) {
      configured = true;
      const u = new URL(url);
      host = u.hostname;
      databaseName = u.pathname.replace(/^\//, "") || null;
    }
  } catch (err: any) {
    const s = getOrInitStats(domain);
    s.lastErrorMessage = String(err?.message || err);
  }

  const s = getOrInitStats(domain);
  const coreUrl = resolveDomainConnectionUrlSafe(env, "core_primary");
  const domainUrl = resolveDomainConnectionUrlSafe(env, domain);

  let circuitState: DomainMetricsSnapshot["circuitState"] = "HEALTHY";
  if (!configured) circuitState = "UNAVAILABLE";
  else if (s.consecutiveErrors >= 3) circuitState = "UNAVAILABLE";
  else if (s.consecutiveErrors >= 1) circuitState = "DEGRADED";

  return {
    domain,
    configured,
    host,
    databaseName,
    queryCount: s.queryCount,
    estimatedResponseBytes: s.estimatedResponseBytes,
    errorCount: s.errorCount,
    lastLatencyMs: s.lastLatencyMs,
    avgLatencyMs: s.queryCount > 0 ? Math.round(s.totalLatencyMs / s.queryCount) : null,
    lastSuccessAt: s.lastSuccessAt,
    lastErrorAt: s.lastErrorAt,
    lastErrorMessage: s.lastErrorMessage,
    circuitState,
    writable:
      domain === "core_secondary"
        ? false
        : true,
    isolatedEndpoint: Boolean(domainUrl && (!coreUrl || domain === "core_primary" || domainUrl !== coreUrl)),
  };
}

function resolveDomainConnectionUrlSafe(env: EdgeEnv, domain: DatabaseDomain): string | null {
  try {
    return resolveDomainConnectionUrl(env, domain);
  } catch {
    return null;
  }
}

export function resetDomainMetricsForTests(): void {
  domainStats.clear();
}
