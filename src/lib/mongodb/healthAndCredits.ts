/**
 * Veyrai Phase 7 — MongoDB Health Classification, Feature Flags, Circuit Breaker & Credit Protection
 *
 * Independent of PostgreSQL HA authority: MongoDB failures NEVER alter PostgreSQL epochs,
 * trigger SQL failover, or block authentication/assessments/payments.
 */

export type MongoHealthState =
  | "DISABLED"
  | "HEALTHY"
  | "DEGRADED"
  | "HIGH_LATENCY"
  | "CONNECTION_LIMIT"
  | "STORAGE_WARNING"
  | "QUOTA_WARNING"
  | "AUTH_FAILURE"
  | "NETWORK_FAILURE"
  | "CIRCUIT_OPEN"
  | "UNAVAILABLE"
  | "RECOVERING";

export interface MongoFeatureFlags {
  enabled: boolean;
  telemetryEnabled: boolean;
  proctoringEnabled: boolean;
  reportProjectionsEnabled: boolean;
  transcriptsEnabled: boolean;
  simulationEnabled: boolean;
}

export interface MongoCreditBaseline {
  organization: string;
  project: string;
  clusterName: string;
  clusterTier: string;
  cloudProvider: string;
  mongoVersion: string;
  freeStorageLimitBytes: number;
  promotionalCreditsTotalUsd: number;
  creditsConsumedUsd: number;
  creditsRemainingUsd: number;
  monthlyPlanningBudgetUsd: number;
  estimatedMonthlySpendUsd: number;
  creditsActivatedAt: string;
  creditsExpireAt: string;
  paymentMethodAttached: boolean;
  backupsEnabled: boolean;
  autoScalingEnabled: boolean;
  sourceAttribution: "MANUALLY_VERIFIED_FOUNDER_CREDIT_BASELINE";
  alertNotice: string;
}

export interface MongoHealthSnapshot {
  resourceId: "mongodb_atlas";
  provider: "MongoDB Atlas";
  clusterName: string;
  databaseName: string;
  configured: boolean;
  flags: MongoFeatureFlags;
  state: MongoHealthState;
  readEligible: boolean;
  writeEligible: boolean;
  circuitOpenUntilMs: number;
  consecutiveErrors: number;
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorCode: string | null;
  storageBytesUsed: number | null;
  storageLimitBytes: number;
  storageRatioPct: number | null;
  totalDocuments: number | null;
  activeCollections: number | null;
  connectionPoolSize: number;
  operationsCount: number;
  errorCount: number;
  credits: MongoCreditBaseline;
}

export const M0_STORAGE_LIMIT_BYTES = 512 * 1024 * 1024; // 512 MiB Free M0 tier
export const MONGO_STORAGE_WARN_PCT = 70;
export const MONGO_STORAGE_CRITICAL_PCT = 85;
const MONGO_HIGH_LATENCY_MS = 1200;
const MONGO_CIRCUIT_COOLDOWN_MS = 60_000;

export const FOUNDER_VERIFIED_ATLAS_CREDITS: MongoCreditBaseline = {
  organization: "Dilip's Org - 2026-12-20",
  project: "Veyrai Infrastructure",
  clusterName: "Cluster0",
  clusterTier: "M0 Free (512 MB)",
  cloudProvider: "AWS",
  mongoVersion: "8.0.40",
  freeStorageLimitBytes: M0_STORAGE_LIMIT_BYTES,
  promotionalCreditsTotalUsd: 500,
  creditsConsumedUsd: 0,
  creditsRemainingUsd: 500,
  monthlyPlanningBudgetUsd: 41.67,
  estimatedMonthlySpendUsd: 0,
  creditsActivatedAt: "2026-12-20",
  creditsExpireAt: "2027-12-20",
  paymentMethodAttached: false,
  backupsEnabled: false,
  autoScalingEnabled: false,
  sourceAttribution: "MANUALLY_VERIFIED_FOUNDER_CREDIT_BASELINE",
  alertNotice:
    "Credit balances reflect founder-verified Atlas account baseline; budget thresholds are advisory only and M0 free tier stays capped without paid upgrades.",
};

const internalState = {
  consecutiveErrors: 0,
  circuitOpenUntilMs: 0,
  lastLatencyMs: null as number | null,
  totalLatencyMs: 0,
  operationsCount: 0,
  errorCount: 0,
  lastSuccessAt: null as string | null,
  lastErrorAt: null as string | null,
  lastErrorCode: null as string | null,
  lastStateBeforeCircuit: "DISABLED" as MongoHealthState,
  storageBytesUsed: null as number | null,
  totalDocuments: null as number | null,
  activeCollections: null as number | null,
  connectionPoolSize: 0,
};

function readBoolFlag(envObj: Record<string, any> | undefined, key: string): boolean {
  const fromObj = envObj?.[key];
  if (typeof fromObj === "string") return fromObj.trim().toLowerCase() === "true";
  if (typeof process !== "undefined" && typeof process.env?.[key] === "string") {
    return process.env[key]!.trim().toLowerCase() === "true";
  }
  return false;
}

export function getMongoFeatureFlags(envObj?: Record<string, any>): MongoFeatureFlags {
  const enabled = readBoolFlag(envObj, "MONGODB_ENABLED");
  return {
    enabled,
    telemetryEnabled: enabled && readBoolFlag(envObj, "MONGODB_TELEMETRY_ENABLED"),
    proctoringEnabled: enabled && readBoolFlag(envObj, "MONGODB_PROCTORING_ENABLED"),
    reportProjectionsEnabled: enabled && readBoolFlag(envObj, "MONGODB_REPORT_PROJECTIONS_ENABLED"),
    transcriptsEnabled: enabled && readBoolFlag(envObj, "MONGODB_TRANSCRIPTS_ENABLED"),
    simulationEnabled: enabled && readBoolFlag(envObj, "MONGODB_SIMULATION_ENABLED"),
  };
}

export function classifyMongoError(err: unknown): {
  state: MongoHealthState;
  code: string;
  tripCircuit: boolean;
  retryable: boolean;
} {
  const msg = String((err as any)?.message || err || "").toLowerCase();
  const code = String((err as any)?.codeName || (err as any)?.code || "");
  if (msg.includes("authentication failed") || msg.includes("auth") || code === "AtlasError" || (err as any)?.code === 18) {
    return { state: "AUTH_FAILURE", code: code || "MONGO_AUTH_FAILURE", tripCircuit: true, retryable: false };
  }
  if (msg.includes("quota") || msg.includes("over quota") || msg.includes("space quota") || msg.includes("disk full")) {
    return { state: "QUOTA_WARNING", code: code || "MONGO_STORAGE_QUOTA", tripCircuit: true, retryable: false };
  }
  if (msg.includes("pool") || msg.includes("maxpoolsize") || msg.includes("wait queue")) {
    return { state: "CONNECTION_LIMIT", code: code || "MONGO_CONNECTION_LIMIT", tripCircuit: true, retryable: true };
  }
  if (
    msg.includes("querysrv") ||
    msg.includes("enotfound") ||
    msg.includes("econnrefused") ||
    msg.includes("etimedout") ||
    msg.includes("etimeout") ||
    msg.includes("network")
  ) {
    return { state: "NETWORK_FAILURE", code: code || "MONGO_NETWORK_FAILURE", tripCircuit: true, retryable: true };
  }
  if (msg.includes("timed out") || msg.includes("timeout") || msg.includes("server selection")) {
    return { state: "HIGH_LATENCY", code: code || "MONGO_TIMEOUT", tripCircuit: true, retryable: true };
  }
  return { state: "UNAVAILABLE", code: code || "MONGO_UNAVAILABLE", tripCircuit: true, retryable: true };
}

export function recordMongoSuccess(latencyMs: number, opts?: { storageBytesUsed?: number; totalDocuments?: number; activeCollections?: number; poolSize?: number }): void {
  const wasRecovering = internalState.consecutiveErrors > 0 || internalState.circuitOpenUntilMs > 0;
  internalState.consecutiveErrors = 0;
  internalState.circuitOpenUntilMs = 0;
  internalState.lastLatencyMs = latencyMs;
  internalState.totalLatencyMs += Math.max(0, latencyMs);
  internalState.operationsCount += 1;
  internalState.lastSuccessAt = new Date().toISOString();
  internalState.lastErrorCode = null;
  internalState.lastStateBeforeCircuit = wasRecovering ? "RECOVERING" : "HEALTHY";
  if (typeof opts?.storageBytesUsed === "number") internalState.storageBytesUsed = opts.storageBytesUsed;
  if (typeof opts?.totalDocuments === "number") internalState.totalDocuments = opts.totalDocuments;
  if (typeof opts?.activeCollections === "number") internalState.activeCollections = opts.activeCollections;
  if (typeof opts?.poolSize === "number") internalState.connectionPoolSize = opts.poolSize;
}

export function recordMongoFailure(err: unknown): { state: MongoHealthState; code: string; retryable: boolean } {
  const classified = classifyMongoError(err);
  internalState.consecutiveErrors += 1;
  internalState.errorCount += 1;
  internalState.lastErrorAt = new Date().toISOString();
  internalState.lastErrorCode = classified.code;
  internalState.lastStateBeforeCircuit = classified.state;
  if (classified.tripCircuit && (internalState.consecutiveErrors >= 2 || classified.state === "AUTH_FAILURE")) {
    internalState.circuitOpenUntilMs = Date.now() + MONGO_CIRCUIT_COOLDOWN_MS;
  }
  return { state: classified.state, code: classified.code, retryable: classified.retryable };
}

export function isMongoCircuitOpen(nowMs = Date.now()): boolean {
  return internalState.circuitOpenUntilMs > nowMs;
}

export function computeMongoHealthState(
  configured: boolean,
  flags: MongoFeatureFlags,
  nowMs = Date.now()
): MongoHealthState {
  if (!flags.enabled || !configured) return "DISABLED";
  if (internalState.circuitOpenUntilMs > nowMs) return "CIRCUIT_OPEN";
  if (internalState.storageBytesUsed !== null) {
    const pct = (internalState.storageBytesUsed / M0_STORAGE_LIMIT_BYTES) * 100;
    if (pct >= MONGO_STORAGE_CRITICAL_PCT) return "QUOTA_WARNING";
    if (pct >= MONGO_STORAGE_WARN_PCT) return "STORAGE_WARNING";
  }
  if (internalState.consecutiveErrors >= 1) {
    return internalState.lastStateBeforeCircuit === "HEALTHY" ? "DEGRADED" : internalState.lastStateBeforeCircuit;
  }
  if (internalState.lastLatencyMs !== null && internalState.lastLatencyMs >= MONGO_HIGH_LATENCY_MS) {
    return "HIGH_LATENCY";
  }
  if (internalState.lastStateBeforeCircuit === "RECOVERING") return "RECOVERING";
  return internalState.operationsCount > 0 ? "HEALTHY" : "DEGRADED";
}

export function getMongoHealthSnapshot(envObj?: Record<string, any>): MongoHealthSnapshot {
  const flags = getMongoFeatureFlags(envObj);
  const uri = envObj?.MONGODB_URI || (typeof process !== "undefined" ? process.env?.MONGODB_URI : undefined);
  const databaseName =
    String(envObj?.MONGODB_DATABASE || (typeof process !== "undefined" ? process.env?.MONGODB_DATABASE : "") || "veyrai_operational");
  const configured = Boolean(uri && String(uri).startsWith("mongodb"));
  const state = computeMongoHealthState(configured, flags);
  const storagePct =
    internalState.storageBytesUsed !== null
      ? Number(((internalState.storageBytesUsed / M0_STORAGE_LIMIT_BYTES) * 100).toFixed(2))
      : null;

  return {
    resourceId: "mongodb_atlas",
    provider: "MongoDB Atlas",
    clusterName: FOUNDER_VERIFIED_ATLAS_CREDITS.clusterName,
    databaseName,
    configured,
    flags,
    state,
    readEligible: flags.enabled && configured && state !== "CIRCUIT_OPEN" && state !== "AUTH_FAILURE",
    writeEligible:
      flags.enabled &&
      configured &&
      state !== "CIRCUIT_OPEN" &&
      state !== "AUTH_FAILURE" &&
      state !== "QUOTA_WARNING",
    circuitOpenUntilMs: internalState.circuitOpenUntilMs,
    consecutiveErrors: internalState.consecutiveErrors,
    lastLatencyMs: internalState.lastLatencyMs,
    avgLatencyMs:
      internalState.operationsCount > 0 ? Math.round(internalState.totalLatencyMs / internalState.operationsCount) : null,
    lastSuccessAt: internalState.lastSuccessAt,
    lastErrorAt: internalState.lastErrorAt,
    lastErrorCode: internalState.lastErrorCode,
    storageBytesUsed: internalState.storageBytesUsed,
    storageLimitBytes: M0_STORAGE_LIMIT_BYTES,
    storageRatioPct: storagePct,
    totalDocuments: internalState.totalDocuments,
    activeCollections: internalState.activeCollections,
    connectionPoolSize: internalState.connectionPoolSize,
    operationsCount: internalState.operationsCount,
    errorCount: internalState.errorCount,
    credits: { ...FOUNDER_VERIFIED_ATLAS_CREDITS },
  };
}

export function resetMongoHealthForTests(): void {
  internalState.consecutiveErrors = 0;
  internalState.circuitOpenUntilMs = 0;
  internalState.lastLatencyMs = null;
  internalState.totalLatencyMs = 0;
  internalState.operationsCount = 0;
  internalState.errorCount = 0;
  internalState.lastSuccessAt = null;
  internalState.lastErrorAt = null;
  internalState.lastErrorCode = null;
  internalState.lastStateBeforeCircuit = "DISABLED";
  internalState.storageBytesUsed = null;
  internalState.totalDocuments = null;
  internalState.activeCollections = null;
  internalState.connectionPoolSize = 0;
}
