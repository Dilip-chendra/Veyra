import { neon } from "@neondatabase/serverless";
import type { EdgeEnv } from "./edgeShared.ts";
import type { DatabaseDomain } from "../lib/db/tableOwnership.ts";

export const NEON_FREE_MONTHLY_TRANSFER_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB monthly public transfer allowance
export const EGRESS_WARNING_THRESHOLDS = [0.5, 0.75, 0.85, 0.9, 0.95, 1.0] as const;

export type DbHealthState =
  | "HEALTHY"
  | "DEGRADED"
  | "HIGH_LATENCY"
  | "QUOTA_WARNING"
  | "QUOTA_CRITICAL"
  | "QUOTA_EXHAUSTED"
  | "READ_ONLY"
  | "UNAVAILABLE"
  | "RECOVERING"
  | "MAINTENANCE"
  | "UNSAFE_FOR_PROMOTION";

export type QuotaThresholdLevel = 0 | 50 | 75 | 85 | 90 | 95 | 100;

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
  circuitState: DbHealthState;
  errorRatePct: number;
  quotaRatioPct: number | null;
  quotaThreshold: QuotaThresholdLevel;
  writable: boolean;
  fenced: boolean;
  isolatedEndpoint: boolean;
}

export interface AuthorityState {
  activeWriter: "core_primary" | "core_secondary";
  epoch: number;
  fencedDomains: DatabaseDomain[];
  maintenanceDomains: DatabaseDomain[];
  unsafeDomains: DatabaseDomain[];
  failoverReason: string | null;
  failbackStableChecks: number;
  reconciliationVerified: boolean;
  lastPromotionAt: string | null;
  lastVerifiedAt: string | null;
  updatedBy: string;
}

export interface ClassifiedDbError {
  category: "QUOTA_EXHAUSTED" | "POOL_EXHAUSTED" | "CONNECTION_TIMEOUT" | "UNAVAILABLE" | "QUERY_ERROR";
  healthState: DbHealthState;
  retryableOnFailover: boolean;
  tripBreaker: boolean;
  code: string;
}

export interface HaIncidentEntry {
  id: string;
  epoch: number;
  severity: "INFO" | "WARNING" | "HIGH" | "CRITICAL";
  triggerType: string;
  fromDomain: DatabaseDomain | null;
  toDomain: DatabaseDomain | null;
  errorCode: string;
  reason: string;
  outcome: string;
  correlationId: string | null;
  createdAt: string;
}

interface DomainInternalStats {
  queryCount: number;
  totalLatencyMs: number;
  lastLatencyMs: number | null;
  estimatedResponseBytes: number;
  errorCount: number;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  consecutiveErrors: number;
  circuitOpenUntilMs: number;
  lastQuotaRatioPct: number | null;
  quotaExhausted: boolean;
}

const HIGH_LATENCY_MS = 1800;
const TRANSIENT_CIRCUIT_COOLDOWN_MS = 30_000;
const QUOTA_CIRCUIT_COOLDOWN_MS = 300_000;
const AUTHORITY_CACHE_TTL_MS = 15_000;
const FAILBACK_HYSTERESIS_MS = 600_000;
const FAILBACK_REQUIRED_HEALTH_CHECKS = 5;
const INCIDENT_DEDUPE_WINDOW_MS = 300_000;

const domainStats = new Map<DatabaseDomain, DomainInternalStats>();
let cachedAuthority: { expiresAtMs: number; state: AuthorityState } | null = null;
let inFlightFailover: Promise<FailoverOutcome> | null = null;
const recentIncidentDedupe = new Map<string, number>();
const inMemoryIncidents: HaIncidentEntry[] = [];

function getOrInitStats(domain: DatabaseDomain): DomainInternalStats {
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
      circuitOpenUntilMs: 0,
      lastQuotaRatioPct: null,
      quotaExhausted: false,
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

export function getQuotaThresholdLevel(ratioPct: number | null): QuotaThresholdLevel {
  if (ratioPct === null || !Number.isFinite(ratioPct)) return 0;
  if (ratioPct >= 100) return 100;
  if (ratioPct >= 95) return 95;
  if (ratioPct >= 90) return 90;
  if (ratioPct >= 85) return 85;
  if (ratioPct >= 75) return 75;
  if (ratioPct >= 50) return 50;
  return 0;
}

export function updateDomainOfficialQuota(domain: DatabaseDomain, quotaRatioPct: number | null): void {
  const stats = getOrInitStats(domain);
  stats.lastQuotaRatioPct = quotaRatioPct;
  if (quotaRatioPct !== null && quotaRatioPct >= 100) {
    stats.quotaExhausted = true;
    stats.circuitOpenUntilMs = Math.max(stats.circuitOpenUntilMs, Date.now() + QUOTA_CIRCUIT_COOLDOWN_MS);
  } else if (quotaRatioPct !== null && quotaRatioPct < 95) {
    stats.quotaExhausted = false;
  }
}

export function classifyDatabaseError(err: unknown): ClassifiedDbError {
  const msg = String((err as any)?.message || err || "").toLowerCase();
  const code = String((err as any)?.code || "");
  if (
    msg.includes("402") ||
    msg.includes("exceeded the quota") ||
    msg.includes("quota exceeded") ||
    msg.includes("data transfer quota") ||
    msg.includes("transfer allowance")
  ) {
    return {
      category: "QUOTA_EXHAUSTED",
      healthState: "QUOTA_EXHAUSTED",
      retryableOnFailover: true,
      tripBreaker: true,
      code: "NEON_HTTP_402_QUOTA_EXHAUSTED",
    };
  }
  if (code === "53300" || msg.includes("too many clients") || msg.includes("connection pool") || msg.includes("remaining connection slots")) {
    return {
      category: "POOL_EXHAUSTED",
      healthState: "DEGRADED",
      retryableOnFailover: true,
      tripBreaker: true,
      code: code || "PG_POOL_EXHAUSTED",
    };
  }
  if (msg.includes("timeout") || msg.includes("timed out") || code === "ETIMEDOUT") {
    return {
      category: "CONNECTION_TIMEOUT",
      healthState: "HIGH_LATENCY",
      retryableOnFailover: true,
      tripBreaker: true,
      code: code || "DB_TIMEOUT",
    };
  }
  if (
    msg.includes("fetch failed") ||
    msg.includes("econnrefused") ||
    msg.includes("econnreset") ||
    msg.includes("enotfound") ||
    msg.includes("network") ||
    msg.includes("connection terminated") ||
    code === "57P01" ||
    code === "08006" ||
    code === "08001"
  ) {
    return {
      category: "UNAVAILABLE",
      healthState: "UNAVAILABLE",
      retryableOnFailover: true,
      tripBreaker: true,
      code: code || "DB_UNAVAILABLE",
    };
  }
  return {
    category: "QUERY_ERROR",
    healthState: "HEALTHY",
    retryableOnFailover: false,
    tripBreaker: false,
    code: code || "SQL_QUERY_ERROR",
  };
}

export function assertSafeEnvironmentUrl(env: EdgeEnv, url: string, domain: DatabaseDomain): void {
  const target = new URL(url);
  const endpoint = target.hostname.split(".")[0].replace(/-pooler$/, "");
  const staging = isStagingRuntimeEnv(env);
  if (staging) {
    const expected = domain === "core_primary" ? "core" : domain;
    if (
      endpoint !== "ep-fancy-haze-bop64s6i" ||
      !target.hostname.endsWith(".neon.tech") ||
      target.pathname !== "/veyrai_staging_" + expected ||
      domain === "core_secondary"
    ) {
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

function getEnvAuthorityBaseline(env: EdgeEnv): AuthorityState {
  const activeDomain = readEnvVal(env, "ACTIVE_CORE_DOMAIN") === "core_secondary" ? "core_secondary" : "core_primary";
  const primaryFenced = readEnvVal(env, "CORE_PRIMARY_FENCED") === "true" || activeDomain === "core_secondary";
  const parsedEpoch = Number(readEnvVal(env, "ACTIVE_PROMOTION_EPOCH") || (activeDomain === "core_secondary" ? 2 : 1));
  const fencedDomains: DatabaseDomain[] = primaryFenced ? ["core_primary"] : [];
  return {
    activeWriter: activeDomain,
    epoch: Number.isFinite(parsedEpoch) && parsedEpoch >= 1 ? Math.floor(parsedEpoch) : 1,
    fencedDomains,
    maintenanceDomains: [],
    unsafeDomains: [],
    failoverReason: activeDomain === "core_secondary" ? "Configured authoritative core_secondary promotion" : null,
    failbackStableChecks: 0,
    reconciliationVerified: false,
    lastPromotionAt: null,
    lastVerifiedAt: readEnvVal(env, "DR_VERIFIED_AT") || null,
    updatedBy: "env-baseline",
  };
}

export function getAuthoritySnapshotSync(env: EdgeEnv): AuthorityState {
  const nowMs = Date.now();
  if (cachedAuthority && cachedAuthority.expiresAtMs > nowMs) {
    return cachedAuthority.state;
  }
  const baseline = getEnvAuthorityBaseline(env);
  cachedAuthority = { expiresAtMs: nowMs + AUTHORITY_CACHE_TTL_MS, state: baseline };
  return baseline;
}

export function invalidateAuthorityCache(): void {
  cachedAuthority = null;
}

function resolveCoordUrl(env: EdgeEnv): string | null {
  if (isStagingRuntimeEnv(env)) return null;
  const raw = readEnvVal(env, "ANALYTICS_PROJECTION_DATABASE_URL") || readEnvVal(env, "ANALYTICS_DATABASE_URL");
  if (!raw) return null;
  try {
    assertSafeEnvironmentUrl(env, raw, "analytics");
    return raw;
  } catch {
    return null;
  }
}

export function resolveIsolatedAnalyticsUrl(env: EdgeEnv): string | null {
  if (isStagingRuntimeEnv(env)) {
    const raw = readEnvVal(env, "STAGING_ANALYTICS_DATABASE_URL") || readEnvVal(env, "ANALYTICS_PROJECTION_DATABASE_URL");
    if (!raw) return null;
    try {
      assertSafeEnvironmentUrl(env, raw, "analytics");
      return raw;
    } catch {
      return null;
    }
  }
  return resolveCoordUrl(env);
}

export function resolveIsolatedAssessmentsUrl(env: EdgeEnv): string | null {
  if (isStagingRuntimeEnv(env)) {
    const raw = readEnvVal(env, "STAGING_ASSESSMENTS_DATABASE_URL") || readEnvVal(env, "ASSESSMENT_PROJECTION_DATABASE_URL");
    if (!raw) return null;
    try {
      assertSafeEnvironmentUrl(env, raw, "assessments");
      return raw;
    } catch {
      return null;
    }
  }
  const raw = readEnvVal(env, "ASSESSMENT_PROJECTION_DATABASE_URL") || readEnvVal(env, "ASSESSMENTS_DATABASE_URL");
  if (!raw) return null;
  try {
    assertSafeEnvironmentUrl(env, raw, "assessments");
    return raw;
  } catch {
    return null;
  }
}

export function resolveDomainConnectionUrl(env: EdgeEnv, domain: DatabaseDomain): string | null {
  const staging = isStagingRuntimeEnv(env);
  if (staging && domain === "core_secondary") return null;
  const prefix = staging ? "STAGING_" : "";
  const key = domain === "core_primary" ? (staging ? "STAGING_CORE" : "CORE_PRIMARY") : prefix + domain.toUpperCase();
  // Keep existing transactional workloads colocated until domain migration is verified.
  if (
    (domain === "assessments" || domain === "analytics") &&
    (!staging || readEnvVal(env, "ENABLE_DATABASE_DOMAIN_SPLIT") !== "true")
  ) {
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

export function resolveSafeCoreUrlForDomain(env: EdgeEnv, domain: "core_primary" | "core_secondary"): string | null {
  if (isStagingRuntimeEnv(env)) {
    return domain === "core_primary" ? resolveDomainConnectionUrl(env, "core_primary") : null;
  }
  if (domain === "core_primary") {
    const raw = readEnvVal(env, "CORE_PRIMARY_DATABASE_URL") || readEnvVal(env, "DATABASE_URL");
    if (!raw) return null;
    try {
      assertSafeEnvironmentUrl(env, raw, "core_primary");
      return raw;
    } catch {
      return null;
    }
  }
  const sec = readEnvVal(env, "CORE_SECONDARY_DATABASE_URL");
  if (sec) {
    try {
      assertSafeEnvironmentUrl(env, sec, "core_secondary");
      return sec;
    } catch {
      return null;
    }
  }
  const dbUrl = readEnvVal(env, "DATABASE_URL");
  if (dbUrl) {
    try {
      assertSafeEnvironmentUrl(env, dbUrl, "core_secondary");
      return dbUrl;
    } catch {
      return null;
    }
  }
  return null;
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
  public readonly retryable: boolean;
  constructor(domain: DatabaseDomain, message: string, code?: string, retryable = true) {
    super(message);
    this.domain = domain;
    this.code = code || `${domain.toUpperCase()}_UNAVAILABLE`;
    this.retryable = retryable;
  }
}

function recordIncidentInMemory(entry: HaIncidentEntry): void {
  const dedupeKey = `${entry.triggerType}:${entry.fromDomain || ""}:${entry.toDomain || ""}:${entry.errorCode}`;
  const now = Date.now();
  const prev = recentIncidentDedupe.get(dedupeKey) || 0;
  if (now - prev < INCIDENT_DEDUPE_WINDOW_MS) return;
  recentIncidentDedupe.set(dedupeKey, now);
  inMemoryIncidents.unshift(entry);
  if (inMemoryIncidents.length > 50) inMemoryIncidents.length = 50;
}

export function getRecentHaIncidents(): HaIncidentEntry[] {
  return [...inMemoryIncidents];
}

async function persistDistributedIncident(env: EdgeEnv, entry: HaIncidentEntry, coordSqlOverride?: any): Promise<void> {
  recordIncidentInMemory(entry);
  const coordUrl = coordSqlOverride ? "override" : resolveCoordUrl(env);
  if (!coordUrl) return;
  try {
    const cSql = coordSqlOverride || neon(coordUrl);
    await cSql(
      `INSERT INTO "VeyraiHaIncidentLog"
       ("id", "epoch", "severity", "triggerType", "fromDomain", "toDomain", "errorCode", "reason", "outcome", "correlationId", "createdAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())`,
      [
        entry.id,
        entry.epoch,
        entry.severity,
        entry.triggerType,
        entry.fromDomain,
        entry.toDomain,
        entry.errorCode,
        entry.reason.slice(0, 300),
        entry.outcome.slice(0, 200),
        entry.correlationId,
      ]
    );
  } catch {
    // Non-blocking incident logging
  }
}

export async function syncDistributedAuthority(
  env: EdgeEnv,
  coordSqlOverride?: any
): Promise<AuthorityState> {
  const baseline = getEnvAuthorityBaseline(env);
  const coordUrl = coordSqlOverride ? "override" : resolveCoordUrl(env);
  if (!coordUrl) {
    return getAuthoritySnapshotSync(env);
  }
  try {
    const cSql = coordSqlOverride || neon(coordUrl);
    const rows = (await cSql(
      `SELECT "activeWriter", "epoch", "fencedDomainsJson", "maintenanceDomainsJson",
              "failoverReason", "failbackStableChecks", "reconciliationVerified",
              "lastPromotionAt"::text, "lastVerifiedAt"::text, "updatedBy"
       FROM "VeyraiHaAuthorityState"
       WHERE "id" = 'GLOBAL_CORE'
       LIMIT 1`
    )) as Array<Record<string, any>>;
    if (!rows[0]) return baseline;
    const row = rows[0];
    const rowEpoch = Number(row.epoch || 1);
    if (baseline.epoch > rowEpoch && baseline.activeWriter === "core_secondary") {
      // Explicit deployment promotion supersedes lower persisted epoch
      return baseline;
    }
    const parsedFenced: DatabaseDomain[] = (() => {
      try {
        const arr = JSON.parse(String(row.fencedDomainsJson || "[]"));
        return Array.isArray(arr) ? arr : [];
      } catch {
        return [];
      }
    })();
    const parsedMaint: DatabaseDomain[] = (() => {
      try {
        const arr = JSON.parse(String(row.maintenanceDomainsJson || "[]"));
        return Array.isArray(arr) ? arr : [];
      } catch {
        return [];
      }
    })();
    const merged: AuthorityState = {
      activeWriter: row.activeWriter === "core_secondary" ? "core_secondary" : "core_primary",
      epoch: Math.max(1, rowEpoch),
      fencedDomains: Array.from(new Set([...baseline.fencedDomains, ...parsedFenced])),
      maintenanceDomains: parsedMaint,
      unsafeDomains: [],
      failoverReason: row.failoverReason || baseline.failoverReason,
      failbackStableChecks: Number(row.failbackStableChecks || 0),
      reconciliationVerified: Boolean(row.reconciliationVerified),
      lastPromotionAt: row.lastPromotionAt || null,
      lastVerifiedAt: row.lastVerifiedAt || baseline.lastVerifiedAt,
      updatedBy: String(row.updatedBy || "distributed-authority"),
    };
    cachedAuthority = { expiresAtMs: Date.now() + AUTHORITY_CACHE_TTL_MS, state: merged };
    return merged;
  } catch {
    return getAuthoritySnapshotSync(env);
  }
}

export interface PromotionSafetyCheck {
  eligible: boolean;
  reason: string;
  userCount: number | null;
  migrationsCount: number | null;
  latencyMs: number | null;
}

export async function verifyCoreSecondaryPromotionSafety(
  env: EdgeEnv,
  secondarySqlOverride?: any
): Promise<PromotionSafetyCheck> {
  if (isStagingRuntimeEnv(env)) {
    return { eligible: false, reason: "STAGING_CANNOT_PROMOTE_PRODUCTION_SECONDARY", userCount: null, migrationsCount: null, latencyMs: null };
  }
  const state = getAuthoritySnapshotSync(env);
  if (state.unsafeDomains.includes("core_secondary") || state.maintenanceDomains.includes("core_secondary")) {
    return { eligible: false, reason: "CORE_SECONDARY_MARKED_UNSAFE_OR_MAINTENANCE", userCount: null, migrationsCount: null, latencyMs: null };
  }
  const secUrl = secondarySqlOverride ? "override" : resolveSafeCoreUrlForDomain(env, "core_secondary");
  if (!secUrl) {
    return { eligible: false, reason: "CORE_SECONDARY_NOT_CONFIGURED", userCount: null, migrationsCount: null, latencyMs: null };
  }
  const t0 = Date.now();
  try {
    const sSql = secondarySqlOverride || neon(secUrl);
    const rows = (await sSql(
      `SELECT
         (SELECT COUNT(*)::int FROM "User") AS users,
         (SELECT COUNT(*)::int FROM "_prisma_migrations") AS migrations`
    )) as Array<Record<string, any>>;
    const userCount = Number(rows[0]?.users || 0);
    const migrationsCount = Number(rows[0]?.migrations || 0);
    const latencyMs = Date.now() - t0;
    if (userCount <= 0) {
      return {
        eligible: false,
        reason: "UNSAFE_FOR_PROMOTION_EMPTY_USER_STORE",
        userCount,
        migrationsCount,
        latencyMs,
      };
    }
    return {
      eligible: true,
      reason: "VERIFIED_AUTHORITATIVE_SECONDARY_READY",
      userCount,
      migrationsCount,
      latencyMs,
    };
  } catch (err: any) {
    const classified = classifyDatabaseError(err);
    return {
      eligible: false,
      reason: `CORE_SECONDARY_PROBE_FAILED:${classified.code}`,
      userCount: null,
      migrationsCount: null,
      latencyMs: Date.now() - t0,
    };
  }
}

export interface FailoverOutcome {
  promoted: boolean;
  activeWriter: "core_primary" | "core_secondary";
  epoch: number;
  reason: string;
  incidentId: string | null;
  errorCode: string;
  degradedFallbackActive: boolean;
}

export async function attemptAutomaticCoreFailover(
  env: EdgeEnv,
  triggerErr: unknown,
  opts?: {
    coordSqlOverride?: any;
    secondarySqlOverride?: any;
    actorEmail?: string;
    manualOverride?: boolean;
    correlationId?: string;
  }
): Promise<FailoverOutcome> {
  if (inFlightFailover && !opts?.manualOverride) {
    return inFlightFailover;
  }

  const run = async (): Promise<FailoverOutcome> => {
    const classified = classifyDatabaseError(triggerErr);
    const autoEnabled = readEnvVal(env, "AUTO_FAILOVER_ENABLED") !== "false";
    const promotionAllowed = readEnvVal(env, "ALLOW_CORE_SECONDARY_PROMOTION") !== "false";
    const current = await syncDistributedAuthority(env, opts?.coordSqlOverride);

    if (current.activeWriter === "core_secondary") {
      return {
        promoted: true,
        activeWriter: "core_secondary",
        epoch: current.epoch,
        reason: "ALREADY_ACTIVE_CORE_SECONDARY",
        incidentId: null,
        errorCode: classified.code,
        degradedFallbackActive: false,
      };
    }

    if (!opts?.manualOverride && (!autoEnabled || !promotionAllowed)) {
      const incidentId = `inc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await persistDistributedIncident(
        env,
        {
          id: incidentId,
          epoch: current.epoch,
          severity: "CRITICAL",
          triggerType: "FAILOVER_DISABLED_OR_DISALLOWED",
          fromDomain: "core_primary",
          toDomain: null,
          errorCode: classified.code,
          reason: `Automatic failover blocked (autoEnabled=${autoEnabled}, promotionAllowed=${promotionAllowed})`,
          outcome: "CONTROLLED_DEGRADED_MODE",
          correlationId: opts?.correlationId || null,
          createdAt: new Date().toISOString(),
        },
        opts?.coordSqlOverride
      );
      return {
        promoted: false,
        activeWriter: current.activeWriter,
        epoch: current.epoch,
        reason: "FAILOVER_NOT_AUTHORIZED",
        incidentId,
        errorCode: classified.code,
        degradedFallbackActive: true,
      };
    }

    // 1. Verify safety & freshness of Core Secondary before promoting
    const safety = await verifyCoreSecondaryPromotionSafety(env, opts?.secondarySqlOverride);
    if (!safety.eligible) {
      const incidentId = `inc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const secStats = getOrInitStats("core_secondary");
      if (safety.reason.includes("UNSAFE_FOR_PROMOTION")) {
        current.unsafeDomains = Array.from(new Set([...current.unsafeDomains, "core_secondary"]));
      }
      secStats.lastErrorMessage = safety.reason;
      await persistDistributedIncident(
        env,
        {
          id: incidentId,
          epoch: current.epoch,
          severity: "CRITICAL",
          triggerType: "PROMOTION_SAFETY_REJECTED",
          fromDomain: "core_primary",
          toDomain: "core_secondary",
          errorCode: classified.code,
          reason: safety.reason,
          outcome: "CONTROLLED_DEGRADED_MODE",
          correlationId: opts?.correlationId || null,
          createdAt: new Date().toISOString(),
        },
        opts?.coordSqlOverride
      );
      return {
        promoted: false,
        activeWriter: current.activeWriter,
        epoch: current.epoch,
        reason: safety.reason,
        incidentId,
        errorCode: classified.code,
        degradedFallbackActive: true,
      };
    }

    // 2. CAS fence Core Primary & promote Core Secondary atomically in coordination store
    const nextEpoch = current.epoch + 1;
    const fencedDomains = Array.from(new Set<DatabaseDomain>([...current.fencedDomains, "core_primary"]));
    const reasonText = opts?.manualOverride
      ? `Manual Founder failover triggered (${classified.code})`
      : `Automatic failover after ${classified.code} (verified secondary: ${safety.userCount} users)`;

    const coordUrl = opts?.coordSqlOverride ? "override" : resolveCoordUrl(env);
    let committedEpoch = nextEpoch;
    let committedWriter: "core_primary" | "core_secondary" = "core_secondary";

    if (coordUrl) {
      try {
        const cSql = opts?.coordSqlOverride || neon(coordUrl);
        await cSql(
          `INSERT INTO "VeyraiHaAuthorityState"
           ("id", "activeWriter", "epoch", "fencedDomainsJson", "maintenanceDomainsJson", "failoverReason", "failbackStableChecks", "reconciliationVerified", "lastPromotionAt", "updatedBy", "updatedAt")
           VALUES ('GLOBAL_CORE', 'core_primary', $1, '[]', '[]', NULL, 0, false, NULL, 'ha-init', NOW())
           ON CONFLICT ("id") DO NOTHING`,
          [current.epoch]
        );
        const casRows = (await cSql(
          `UPDATE "VeyraiHaAuthorityState"
           SET "activeWriter" = 'core_secondary',
               "epoch" = "epoch" + 1,
               "fencedDomainsJson" = $2,
               "failoverReason" = $3,
               "failbackStableChecks" = 0,
               "reconciliationVerified" = false,
               "lastPromotionAt" = NOW(),
               "updatedBy" = $4,
               "updatedAt" = NOW()
           WHERE "id" = 'GLOBAL_CORE' AND "epoch" = $1 AND "activeWriter" = 'core_primary'
           RETURNING "activeWriter", "epoch"`,
          [
            current.epoch,
            JSON.stringify(fencedDomains),
            reasonText.slice(0, 280),
            opts?.actorEmail || "auto-ha-failover",
          ]
        )) as Array<Record<string, any>>;

        if (casRows[0]) {
          committedEpoch = Number(casRows[0].epoch || nextEpoch);
          committedWriter = "core_secondary";
        } else {
          // Another Worker isolate won the CAS promotion race — read committed state without double-promoting
          const latestRows = (await cSql(
            `SELECT "activeWriter", "epoch" FROM "VeyraiHaAuthorityState" WHERE "id" = 'GLOBAL_CORE' LIMIT 1`
          )) as Array<Record<string, any>>;
          if (latestRows[0]) {
            committedEpoch = Number(latestRows[0].epoch || nextEpoch);
            committedWriter = latestRows[0].activeWriter === "core_secondary" ? "core_secondary" : "core_primary";
          }
        }
      } catch {
        // If coordination DB is temporarily unreachable, proceed with deterministic isolate epoch promotion
        // using verified secondary eligibility (single-writer fencing applies locally).
      }
    }

    const updatedState: AuthorityState = {
      activeWriter: committedWriter,
      epoch: committedEpoch,
      fencedDomains,
      maintenanceDomains: current.maintenanceDomains,
      unsafeDomains: current.unsafeDomains,
      failoverReason: reasonText,
      failbackStableChecks: 0,
      reconciliationVerified: false,
      lastPromotionAt: new Date().toISOString(),
      lastVerifiedAt: current.lastVerifiedAt,
      updatedBy: opts?.actorEmail || "auto-ha-failover",
    };
    cachedAuthority = { expiresAtMs: Date.now() + AUTHORITY_CACHE_TTL_MS, state: updatedState };

    const pStats = getOrInitStats("core_primary");
    pStats.quotaExhausted = classified.category === "QUOTA_EXHAUSTED";
    pStats.circuitOpenUntilMs =
      Date.now() + (classified.category === "QUOTA_EXHAUSTED" ? QUOTA_CIRCUIT_COOLDOWN_MS : TRANSIENT_CIRCUIT_COOLDOWN_MS);

    const incidentId = `inc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await persistDistributedIncident(
      env,
      {
        id: incidentId,
        epoch: committedEpoch,
        severity: "HIGH",
        triggerType: opts?.manualOverride ? "MANUAL_FAILOVER" : "AUTO_FAILOVER",
        fromDomain: "core_primary",
        toDomain: "core_secondary",
        errorCode: classified.code,
        reason: reasonText,
        outcome: "PROMOTED_CORE_SECONDARY",
        correlationId: opts?.correlationId || null,
        createdAt: new Date().toISOString(),
      },
      opts?.coordSqlOverride
    );

    return {
      promoted: true,
      activeWriter: committedWriter,
      epoch: committedEpoch,
      reason: reasonText,
      incidentId,
      errorCode: classified.code,
      degradedFallbackActive: false,
    };
  };

  if (opts?.manualOverride) return run();
  inFlightFailover = run().finally(() => {
    inFlightFailover = null;
  });
  return inFlightFailover;
}

export async function evaluateOrExecuteFailback(
  env: EdgeEnv,
  opts?: {
    manualApproval?: boolean;
    reconciliationVerified?: boolean;
    actorEmail?: string;
    primarySqlOverride?: any;
    coordSqlOverride?: any;
  }
): Promise<{
  status: "NOT_NEEDED" | "STABILIZING" | "BLOCKED_HYSTERESIS" | "BLOCKED_RECONCILIATION" | "READY_FOR_APPROVAL" | "FAILED_BACK";
  stableChecks: number;
  requiredChecks: number;
  activeWriter: "core_primary" | "core_secondary";
  epoch: number;
  reason: string;
}> {
  const current = await syncDistributedAuthority(env, opts?.coordSqlOverride);
  if (current.activeWriter === "core_primary") {
    return {
      status: "NOT_NEEDED",
      stableChecks: current.failbackStableChecks,
      requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
      activeWriter: "core_primary",
      epoch: current.epoch,
      reason: "Core Primary is already the authoritative active writer.",
    };
  }

  // Hysteresis guard prevents oscillation immediately after a failover
  if (current.lastPromotionAt && !opts?.manualApproval) {
    const elapsedMs = Date.now() - Date.parse(current.lastPromotionAt);
    if (Number.isFinite(elapsedMs) && elapsedMs < FAILBACK_HYSTERESIS_MS) {
      return {
        status: "BLOCKED_HYSTERESIS",
        stableChecks: current.failbackStableChecks,
        requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
        activeWriter: current.activeWriter,
        epoch: current.epoch,
        reason: "Failback blocked during post-promotion stability hysteresis window.",
      };
    }
  }

  const pUrl = opts?.primarySqlOverride ? "override" : resolveSafeCoreUrlForDomain(env, "core_primary");
  if (!pUrl) {
    return {
      status: "STABILIZING",
      stableChecks: 0,
      requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
      activeWriter: current.activeWriter,
      epoch: current.epoch,
      reason: "Core Primary URL unavailable.",
    };
  }

  try {
    const pSql = opts?.primarySqlOverride || neon(pUrl);
    await pSql(`SELECT COUNT(*)::int AS users FROM "User" LIMIT 1`);
  } catch (err: any) {
    const classified = classifyDatabaseError(err);
    const resetState: AuthorityState = { ...current, failbackStableChecks: 0 };
    cachedAuthority = { expiresAtMs: Date.now() + AUTHORITY_CACHE_TTL_MS, state: resetState };
    return {
      status: "STABILIZING",
      stableChecks: 0,
      requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
      activeWriter: current.activeWriter,
      epoch: current.epoch,
      reason: `Core Primary health probe failed (${classified.code}); failback counter reset.`,
    };
  }

  const nextChecks = current.failbackStableChecks + 1;
  const reconciled = Boolean(opts?.reconciliationVerified ?? current.reconciliationVerified);

  if (nextChecks < FAILBACK_REQUIRED_HEALTH_CHECKS) {
    const stabilizingState: AuthorityState = { ...current, failbackStableChecks: nextChecks, reconciliationVerified: reconciled };
    cachedAuthority = { expiresAtMs: Date.now() + AUTHORITY_CACHE_TTL_MS, state: stabilizingState };
    return {
      status: "STABILIZING",
      stableChecks: nextChecks,
      requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
      activeWriter: current.activeWriter,
      epoch: current.epoch,
      reason: `Core Primary passed probe ${nextChecks}/${FAILBACK_REQUIRED_HEALTH_CHECKS}. Remaining checks required before failback.`,
    };
  }

  if (!reconciled) {
    return {
      status: "BLOCKED_RECONCILIATION",
      stableChecks: nextChecks,
      requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
      activeWriter: current.activeWriter,
      epoch: current.epoch,
      reason: "Core Primary is healthy, but missing delta reconciliation between Core Secondary and Core Primary must be verified before failback.",
    };
  }

  if (!opts?.manualApproval) {
    return {
      status: "READY_FOR_APPROVAL",
      stableChecks: nextChecks,
      requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
      activeWriter: current.activeWriter,
      epoch: current.epoch,
      reason: "Core Primary stabilized and reconciled; awaiting Founder failback authorization.",
    };
  }

  const nextEpoch = current.epoch + 1;
  const updated: AuthorityState = {
    activeWriter: "core_primary",
    epoch: nextEpoch,
    fencedDomains: ["core_secondary"],
    maintenanceDomains: current.maintenanceDomains.filter((d) => d !== "core_primary"),
    unsafeDomains: current.unsafeDomains,
    failoverReason: "Controlled failback executed after stability & reconciliation verification",
    failbackStableChecks: nextChecks,
    reconciliationVerified: true,
    lastPromotionAt: new Date().toISOString(),
    lastVerifiedAt: new Date().toISOString(),
    updatedBy: opts?.actorEmail || "founder-failback",
  };
  cachedAuthority = { expiresAtMs: Date.now() + AUTHORITY_CACHE_TTL_MS, state: updated };

  const coordUrl = opts?.coordSqlOverride ? "override" : resolveCoordUrl(env);
  if (coordUrl) {
    try {
      const cSql = opts?.coordSqlOverride || neon(coordUrl);
      await cSql(
        `UPDATE "VeyraiHaAuthorityState"
         SET "activeWriter" = 'core_primary', "epoch" = $1, "fencedDomainsJson" = '["core_secondary"]',
             "failbackStableChecks" = $2, "reconciliationVerified" = true, "lastPromotionAt" = NOW(),
             "updatedBy" = $3, "updatedAt" = NOW()
         WHERE "id" = 'GLOBAL_CORE'`,
        [nextEpoch, nextChecks, opts?.actorEmail || "founder-failback"]
      );
    } catch {}
  }

  await persistDistributedIncident(
    env,
    {
      id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      epoch: nextEpoch,
      severity: "INFO",
      triggerType: "CONTROLLED_FAILBACK",
      fromDomain: "core_secondary",
      toDomain: "core_primary",
      errorCode: "NONE",
      reason: updated.failoverReason || "Controlled failback complete",
      outcome: "RESTORED_CORE_PRIMARY",
      correlationId: null,
      createdAt: new Date().toISOString(),
    },
    opts?.coordSqlOverride
  );

  return {
    status: "FAILED_BACK",
    stableChecks: nextChecks,
    requiredChecks: FAILBACK_REQUIRED_HEALTH_CHECKS,
    activeWriter: "core_primary",
    epoch: nextEpoch,
    reason: updated.failoverReason || "Controlled failback complete",
  };
}

export function getDomainSql(
  env: EdgeEnv,
  domain: DatabaseDomain,
  options?: { allowSecondaryWritePromotion?: boolean }
): DomainSqlClient | null {
  const url =
    domain === "core_secondary" || domain === "core_primary"
      ? resolveSafeCoreUrlForDomain(env, domain) || resolveDomainConnectionUrl(env, domain)
      : resolveDomainConnectionUrl(env, domain);
  if (!url) return null;

  const auth = getAuthoritySnapshotSync(env);
  const secondaryPromoted =
    Boolean(options?.allowSecondaryWritePromotion) ||
    auth.activeWriter === "core_secondary" ||
    readEnvVal(env, "ALLOW_CORE_SECONDARY_PROMOTION") === "true" && readEnvVal(env, "ACTIVE_CORE_DOMAIN") === "core_secondary";
  const isFenced =
    auth.fencedDomains.includes(domain) ||
    (domain === "core_secondary" && !secondaryPromoted) ||
    (domain === "core_primary" && readEnvVal(env, "CORE_PRIMARY_FENCED") === "true");

  const baseSql = neon(url);
  const stats = getOrInitStats(domain);

  const wrapped: any = (queryOrStrings: any, ...rest: any[]) => {
    const query = (baseSql as any)(queryOrStrings, ...rest);
    if (domain === "core_secondary" && !secondaryPromoted) {
      return baseSql.transaction([query], { readOnly: true }).then((rows) => rows[0]);
    }
    if (domain === "core_primary" && isFenced && !options?.allowSecondaryWritePromotion) {
      const qStr = Array.isArray(queryOrStrings) ? queryOrStrings.join("") : String(queryOrStrings || "");
      if (!/^\s*(SELECT|WITH)\b/i.test(qStr)) {
        return Promise.reject(
          new DomainDatabaseUnavailableError(
            "core_primary",
            "FENCED_WRITE_BLOCKED: Core Primary is fenced during active Core Secondary promotion.",
            "FENCED_WRITE_BLOCKED",
            true
          )
        );
      }
    }
    return new Proxy(query, {
      get(target, prop) {
        if (prop !== "then" && prop !== "catch" && prop !== "finally") return Reflect.get(target, prop);
        return (...args: any[]) => {
          const start = Date.now();
          const tracked = Promise.resolve(target).then(
            (result) => {
              const dur = Date.now() - start;
              stats.queryCount++;
              stats.lastLatencyMs = dur;
              stats.totalLatencyMs += dur;
              stats.estimatedResponseBytes += estimatePayloadBytes(result);
              stats.lastSuccessAt = new Date().toISOString();
              stats.consecutiveErrors = 0;
              stats.quotaExhausted = false;
              stats.circuitOpenUntilMs = 0;
              return result;
            },
            (error) => {
              const classified = classifyDatabaseError(error);
              stats.errorCount++;
              if (classified.tripBreaker) {
                stats.consecutiveErrors++;
                if (classified.category === "QUOTA_EXHAUSTED") {
                  stats.quotaExhausted = true;
                  stats.circuitOpenUntilMs = Date.now() + QUOTA_CIRCUIT_COOLDOWN_MS;
                } else if (stats.consecutiveErrors >= 3) {
                  stats.circuitOpenUntilMs = Date.now() + TRANSIENT_CIRCUIT_COOLDOWN_MS;
                }
              }
              stats.lastErrorAt = new Date().toISOString();
              stats.lastErrorMessage = classified.code;
              throw error;
            }
          );
          return (tracked as any)[prop](...args);
        };
      },
    });
  };

  wrapped.transaction = async (queries: any[], opts?: any) => {
    if (domain === "core_secondary" && !secondaryPromoted) {
      throw new Error(
        "SPLIT_BRAIN_GUARD: Transactions on Core Secondary are blocked unless Founder DR promotion is authorized."
      );
    }
    if (domain === "core_primary" && isFenced) {
      throw new DomainDatabaseUnavailableError(
        "core_primary",
        "FENCED_WRITE_BLOCKED: Core Primary is fenced.",
        "FENCED_WRITE_BLOCKED",
        true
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
      stats.quotaExhausted = false;
      stats.circuitOpenUntilMs = 0;
      return result;
    } catch (err: any) {
      const classified = classifyDatabaseError(err);
      stats.errorCount += 1;
      if (classified.tripBreaker) {
        stats.consecutiveErrors += 1;
        if (classified.category === "QUOTA_EXHAUSTED") {
          stats.quotaExhausted = true;
          stats.circuitOpenUntilMs = Date.now() + QUOTA_CIRCUIT_COOLDOWN_MS;
        } else if (stats.consecutiveErrors >= 3) {
          stats.circuitOpenUntilMs = Date.now() + TRANSIENT_CIRCUIT_COOLDOWN_MS;
        }
      }
      stats.lastErrorAt = new Date().toISOString();
      stats.lastErrorMessage = classified.code;
      throw err;
    }
  };

  return wrapped as DomainSqlClient;
}

/**
 * Unified Failover-Capable Authoritative Core Client.
 * Used by all Edge handlers via getSql(env) — prevents direct single-DB crashes,
 * skips exhausted/open circuit primary, and executes atomic single-retry failover
 * onto verified Core Secondary on HTTP 402 or connection failure.
 */
export function getFailoverCoreSql(
  env: EdgeEnv,
  opts?: {
    primarySqlOverride?: any;
    secondarySqlOverride?: any;
    coordSqlOverride?: any;
  }
): DomainSqlClient | null {
  if (isStagingRuntimeEnv(env)) {
    const raw = readEnvVal(env, "DATABASE_URL");
    if (!raw) return null;
    assertSafeEnvironmentUrl(env, raw, "core_primary");
    return neon(raw);
  }

  const pickActiveDomain = (): "core_primary" | "core_secondary" => {
    const auth = getAuthoritySnapshotSync(env);
    if (auth.activeWriter === "core_secondary") return "core_secondary";
    const pStats = getOrInitStats("core_primary");
    const hasSecondary = Boolean(opts?.secondarySqlOverride || resolveSafeCoreUrlForDomain(env, "core_secondary"));
    if (
      hasSecondary &&
      readEnvVal(env, "AUTO_FAILOVER_ENABLED") !== "false" &&
      (pStats.quotaExhausted || pStats.circuitOpenUntilMs > Date.now())
    ) {
      return "core_secondary";
    }
    return "core_primary";
  };

  const makeClientFor = (dom: "core_primary" | "core_secondary"): any => {
    if (dom === "core_primary" && opts?.primarySqlOverride) return opts.primarySqlOverride;
    if (dom === "core_secondary" && opts?.secondarySqlOverride) return opts.secondarySqlOverride;
    const url = resolveSafeCoreUrlForDomain(env, dom);
    return url ? neon(url) : null;
  };

  const initialDomain = pickActiveDomain();
  if (!makeClientFor(initialDomain) && !makeClientFor(initialDomain === "core_primary" ? "core_secondary" : "core_primary")) {
    return null;
  }

  const runWithFailover = async (
    queryOrStrings: any,
    rest: any[],
    clientDomain: "core_primary" | "core_secondary"
  ): Promise<any> => {
    const c = makeClientFor(clientDomain);
    if (!c) {
      throw new DomainDatabaseUnavailableError(clientDomain, "Database not configured");
    }
    const stats = getOrInitStats(clientDomain);
    const t0 = Date.now();
    try {
      const res = await c(queryOrStrings, ...rest);
      const dur = Date.now() - t0;
      stats.queryCount += 1;
      stats.totalLatencyMs += dur;
      stats.lastLatencyMs = dur;
      stats.estimatedResponseBytes += estimatePayloadBytes(res);
      stats.lastSuccessAt = new Date().toISOString();
      stats.consecutiveErrors = 0;
      stats.quotaExhausted = false;
      return res;
    } catch (err: any) {
      const classified = classifyDatabaseError(err);
      stats.errorCount += 1;
      stats.lastErrorAt = new Date().toISOString();
      stats.lastErrorMessage = classified.code;
      if (classified.tripBreaker) {
        stats.consecutiveErrors += 1;
        if (classified.category === "QUOTA_EXHAUSTED") {
          stats.quotaExhausted = true;
          stats.circuitOpenUntilMs = Date.now() + QUOTA_CIRCUIT_COOLDOWN_MS;
        } else if (stats.consecutiveErrors >= 3) {
          stats.circuitOpenUntilMs = Date.now() + TRANSIENT_CIRCUIT_COOLDOWN_MS;
        }
      }
      if (clientDomain === "core_primary" && classified.retryableOnFailover) {
        const outcome = await attemptAutomaticCoreFailover(env, err, {
          coordSqlOverride: opts?.coordSqlOverride,
          secondarySqlOverride: opts?.secondarySqlOverride,
        });
        if (outcome.promoted && outcome.activeWriter === "core_secondary") {
          const secClient = makeClientFor("core_secondary");
          if (secClient) {
            const secStats = getOrInitStats("core_secondary");
            const s0 = Date.now();
            const secRes = await secClient(queryOrStrings, ...rest);
            const sDur = Date.now() - s0;
            secStats.queryCount += 1;
            secStats.totalLatencyMs += sDur;
            secStats.lastLatencyMs = sDur;
            secStats.estimatedResponseBytes += estimatePayloadBytes(secRes);
            secStats.lastSuccessAt = new Date().toISOString();
            return secRes;
          }
        }
      }
      throw err;
    }
  };

  // Preserve lazy query objects cleanly for batch .transaction([sql(...), sql(...)]) calls!
  const wrapped: any = (queryOrStrings: any, ...rest: any[]) => {
    const queryDescriptor = { __veyraQuery: true as const, queryOrStrings, rest };
    const promiseWrapper = {
      __veyraQuery: true as const,
      queryOrStrings,
      rest,
      then(onFulfilled: any, onRejected: any) {
        const activeDom = pickActiveDomain();
        return runWithFailover(queryOrStrings, rest, activeDom).then(onFulfilled, onRejected);
      },
      catch(onRejected: any) {
        const activeDom = pickActiveDomain();
        return runWithFailover(queryOrStrings, rest, activeDom).catch(onRejected);
      },
      finally(onFinally: any) {
        const activeDom = pickActiveDomain();
        return runWithFailover(queryOrStrings, rest, activeDom).finally(onFinally);
      },
    };
    return Object.assign(promiseWrapper, queryDescriptor);
  };

  wrapped.transaction = async (queries: any[], txOpts?: any) => {
    const executeOn = async (dom: "core_primary" | "core_secondary") => {
      const c = makeClientFor(dom);
      if (!c) throw new DomainDatabaseUnavailableError(dom, "Database unavailable");
      const concreteQueries = queries.map((q) =>
        q && q.__veyraQuery ? c(q.queryOrStrings, ...(q.rest || [])) : q
      );
      const t0 = Date.now();
      const res = await c.transaction(concreteQueries, txOpts);
      const stats = getOrInitStats(dom);
      const dur = Date.now() - t0;
      stats.queryCount += Math.max(1, concreteQueries.length);
      stats.totalLatencyMs += dur;
      stats.lastLatencyMs = dur;
      stats.estimatedResponseBytes += estimatePayloadBytes(res);
      stats.lastSuccessAt = new Date().toISOString();
      stats.consecutiveErrors = 0;
      return res;
    };

    const dom = pickActiveDomain();
    try {
      return await executeOn(dom);
    } catch (err: any) {
      const classified = classifyDatabaseError(err);
      const stats = getOrInitStats(dom);
      stats.errorCount += 1;
      stats.lastErrorAt = new Date().toISOString();
      stats.lastErrorMessage = classified.code;
      if (dom === "core_primary" && classified.retryableOnFailover) {
        const outcome = await attemptAutomaticCoreFailover(env, err, {
          coordSqlOverride: opts?.coordSqlOverride,
          secondarySqlOverride: opts?.secondarySqlOverride,
        });
        if (outcome.promoted && outcome.activeWriter === "core_secondary") {
          return await executeOn("core_secondary");
        }
      }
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

export function getIsolatedAnalyticsSql(env: EdgeEnv): DomainSqlClient | null {
  const url = resolveIsolatedAnalyticsUrl(env);
  if (!url) return null;
  return neon(url);
}

export function getIsolatedAssessmentsSql(env: EdgeEnv): DomainSqlClient | null {
  const url = resolveIsolatedAssessmentsUrl(env);
  if (!url) return null;
  return neon(url);
}

/**
 * Runs a non-critical Analytics DB read/write with graceful degradation.
 * Prefers the isolated Analytics DB when available in production unless an explicit strict domain check blocks it.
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
  } catch {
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
    const url =
      domain === "core_secondary" || domain === "core_primary"
        ? resolveSafeCoreUrlForDomain(env, domain) || resolveDomainConnectionUrl(env, domain)
        : resolveDomainConnectionUrl(env, domain);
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
  const auth = getAuthoritySnapshotSync(env);
  const coreUrl = resolveDomainConnectionUrlSafe(env, "core_primary");
  const domainUrl = resolveDomainConnectionUrlSafe(env, domain);

  let circuitState: DbHealthState = "HEALTHY";
  if (!configured) {
    circuitState = "UNAVAILABLE";
  } else if (auth.unsafeDomains.includes(domain)) {
    circuitState = "UNSAFE_FOR_PROMOTION";
  } else if (auth.maintenanceDomains.includes(domain)) {
    circuitState = "MAINTENANCE";
  } else if (s.quotaExhausted || (s.lastQuotaRatioPct !== null && s.lastQuotaRatioPct >= 100)) {
    circuitState = "QUOTA_EXHAUSTED";
  } else if (s.lastQuotaRatioPct !== null && s.lastQuotaRatioPct >= 90) {
    circuitState = "QUOTA_CRITICAL";
  } else if (s.lastQuotaRatioPct !== null && s.lastQuotaRatioPct >= 75) {
    circuitState = "QUOTA_WARNING";
  } else if (s.consecutiveErrors >= 3 || s.circuitOpenUntilMs > Date.now()) {
    circuitState = "UNAVAILABLE";
  } else if (s.consecutiveErrors >= 1) {
    circuitState = "DEGRADED";
  } else if (s.lastLatencyMs !== null && s.lastLatencyMs >= HIGH_LATENCY_MS) {
    circuitState = "HIGH_LATENCY";
  } else if (domain === "core_secondary" && auth.activeWriter !== "core_secondary") {
    circuitState = "READ_ONLY";
  }

  const fenced =
    auth.fencedDomains.includes(domain) ||
    (domain === "core_primary" && (auth.activeWriter === "core_secondary" || readEnvVal(env, "CORE_PRIMARY_FENCED") === "true"));
  const writable =
    (domain === "core_secondary" ? auth.activeWriter === "core_secondary" : !fenced) &&
    circuitState !== "QUOTA_EXHAUSTED" &&
    circuitState !== "MAINTENANCE" &&
    circuitState !== "UNSAFE_FOR_PROMOTION";

  const totalOps = s.queryCount + s.errorCount;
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
    errorRatePct: totalOps > 0 ? Number(((s.errorCount / totalOps) * 100).toFixed(2)) : 0,
    quotaRatioPct: s.lastQuotaRatioPct,
    quotaThreshold: getQuotaThresholdLevel(s.lastQuotaRatioPct),
    writable,
    fenced,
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
  cachedAuthority = null;
  inFlightFailover = null;
  recentIncidentDedupe.clear();
  inMemoryIncidents.length = 0;
}
