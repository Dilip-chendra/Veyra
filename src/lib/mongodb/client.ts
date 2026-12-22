/**
 * Veyrai Phase 7 — Official MongoDB Node.js Driver Connection Manager
 *
 * Strictly lazy-initialized, never imported into lightweight edge-api.mjs,
 * never runs during login or app startup when MONGODB_ENABLED=false,
 * enforces TLS + SCRAM + bounded pooling + timeouts + exponential jitter backoff + circuit breaker.
 */

import dns from "node:dns";
import {
  getMongoFeatureFlags,
  getMongoHealthSnapshot,
  isMongoCircuitOpen,
  recordMongoFailure,
  recordMongoSuccess,
} from "./healthAndCredits.ts";
import { redactMongoSecretStrings } from "./tenantScope.ts";

export interface MongoClientOptionsOverride {
  env?: Record<string, any>;
  connectTimeoutMS?: number;
  serverSelectionTimeoutMS?: number;
  maxPoolSize?: number;
}

const g = globalThis as unknown as {
  __veyraiMongoClient?: any;
  __veyraiMongoConnectPromise?: Promise<any> | null;
  __veyraiMongoUriHash?: string;
};

function sleepWithJitter(attempt: number, baseMs = 150): Promise<void> {
  const exp = baseMs * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 120);
  return new Promise((resolve) => setTimeout(resolve, exp + jitter));
}

function resolveMongoUriAndDb(envObj?: Record<string, any>): { uri: string | null; dbName: string } {
  const uri = envObj?.MONGODB_URI || (typeof process !== "undefined" ? process.env?.MONGODB_URI : undefined) || null;
  const dbName = String(
    envObj?.MONGODB_DATABASE || (typeof process !== "undefined" ? process.env?.MONGODB_DATABASE : "") || "veyrai_operational"
  );
  return { uri: uri ? String(uri).trim() : null, dbName };
}

function ensureTlsEnabledOnUri(uri: string): string {
  const parsed = new URL(uri);
  if (parsed.searchParams.get("tls") === "false" || parsed.searchParams.get("ssl") === "false") {
    throw new Error("MONGODB_TLS_REQUIRED: TLS verification cannot be disabled.");
  }
  return uri;
}

async function ensureSrvResolvableFast(uri: string): Promise<void> {
  if (!uri.startsWith("mongodb+srv://") || typeof dns?.promises?.resolveSrv !== "function") return;
  try {
    const parsed = new URL(uri);
    const srvName = `_mongodb._tcp.${parsed.hostname}`;
    await Promise.race([
      dns.promises.resolveSrv(srvName),
      new Promise((_, reject) => setTimeout(() => reject(new Error("SRV_FAST_TIMEOUT")), 450)),
    ]);
  } catch {
    try {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    } catch {}
  }
}

async function createAndConnectMongoClient(uri: string, opts?: MongoClientOptionsOverride): Promise<any> {
  const safeUri = ensureTlsEnabledOnUri(uri);
  await ensureSrvResolvableFast(safeUri);
  const { MongoClient, ServerApiVersion } = await import("mongodb");

  const clientOpts = {
    serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
    maxPoolSize: opts?.maxPoolSize ?? 5,
    minPoolSize: 0,
    maxIdleTimeMS: 30_000,
    connectTimeoutMS: opts?.connectTimeoutMS ?? 5000,
    serverSelectionTimeoutMS: opts?.serverSelectionTimeoutMS ?? 5000,
    socketTimeoutMS: 8000,
    tls: true,
    retryWrites: true,
  };

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const candidate = new MongoClient(safeUri, clientOpts);
    const t0 = Date.now();
    try {
      await candidate.connect();
      recordMongoSuccess(Date.now() - t0, { poolSize: clientOpts.maxPoolSize });
      return candidate;
    } catch (err: any) {
      await candidate.close(true).catch(() => {});
      lastErr = err;
      const msg = String(err?.message || "").toLowerCase();
      // Auto-recover local/workstation DNS resolvers that fail _mongodb._tcp SRV queries
      if ((msg.includes("querysrv") || msg.includes("etimedout")) && attempt === 0) {
        try {
          dns.setServers(["8.8.8.8", "1.1.1.1"]);
        } catch {}
      }
      const failInfo = recordMongoFailure(err);
      if (!failInfo.retryable || attempt === 1) break;
      await sleepWithJitter(attempt);
    }
  }
  throw lastErr;
}

/**
 * Returns connected `{ client, db, dbName }` or `null` when disabled / unconfigured / circuit open.
 * Never throws during normal request paths unless `opts.throwOnFailure` is true.
 */
export async function getMongoDb(
  opts?: MongoClientOptionsOverride & { throwOnFailure?: boolean; bypassDisabledFlag?: boolean }
): Promise<{ client: any; db: any; dbName: string } | null> {
  const flags = getMongoFeatureFlags(opts?.env);
  if (!flags.enabled && !opts?.bypassDisabledFlag) return null;

  const { uri, dbName } = resolveMongoUriAndDb(opts?.env);
  if (!uri) return null;

  if (isMongoCircuitOpen()) {
    if (opts?.throwOnFailure) throw new Error("MONGO_CIRCUIT_OPEN");
    return null;
  }

  try {
    if (g.__veyraiMongoClient && g.__veyraiMongoUriHash === `${uri}::${dbName}`) {
      return { client: g.__veyraiMongoClient, db: g.__veyraiMongoClient.db(dbName), dbName };
    }
    if (g.__veyraiMongoClient && g.__veyraiMongoUriHash !== `${uri}::${dbName}`) {
      await g.__veyraiMongoClient.close(true).catch(() => {});
      g.__veyraiMongoClient = undefined;
    }
    if (!g.__veyraiMongoConnectPromise) {
      g.__veyraiMongoConnectPromise = createAndConnectMongoClient(uri, opts)
        .then((client) => {
          g.__veyraiMongoClient = client;
          g.__veyraiMongoUriHash = `${uri}::${dbName}`;
          return client;
        })
        .finally(() => {
          g.__veyraiMongoConnectPromise = null;
        });
    }
    const client = await g.__veyraiMongoConnectPromise;
    return { client, db: client.db(dbName), dbName };
  } catch (err: any) {
    if (opts?.throwOnFailure) {
      throw new Error(redactMongoSecretStrings(err?.message || "MongoDB connection failed"));
    }
    return null;
  }
}

export async function probeMongoHealth(opts?: MongoClientOptionsOverride & { bypassDisabledFlag?: boolean }) {
  const t0 = Date.now();
  const flags = getMongoFeatureFlags(opts?.env);
  if (!flags.enabled && !opts?.bypassDisabledFlag) {
    return {
      ok: false,
      disabled: true,
      snapshot: getMongoHealthSnapshot(opts?.env),
    };
  }
  try {
    const conn = await getMongoDb({ ...opts, throwOnFailure: true });
    if (!conn) {
      return { ok: false, disabled: true, snapshot: getMongoHealthSnapshot(opts?.env) };
    }
    const pingStart = Date.now();
    await conn.db.command({ ping: 1 });
    const pingLatencyMs = Date.now() - pingStart;
    const stats = await conn.db.command({ dbStats: 1 }).catch(() => null);
    recordMongoSuccess(pingLatencyMs, {
      storageBytesUsed: typeof stats?.storageSize === "number" ? stats.storageSize : undefined,
      totalDocuments: typeof stats?.objects === "number" ? stats.objects : undefined,
      activeCollections: typeof stats?.collections === "number" ? stats.collections : undefined,
    });
    return {
      ok: true,
      disabled: false,
      latencyMs: pingLatencyMs,
      snapshot: getMongoHealthSnapshot(opts?.env),
    };
  } catch (err: any) {
    recordMongoFailure(err);
    return {
      ok: false,
      disabled: false,
      latencyMs: Date.now() - t0,
      error: redactMongoSecretStrings(err?.message || "Mongo probe failed"),
      snapshot: getMongoHealthSnapshot(opts?.env),
    };
  }
}

export async function closeMongoClient(): Promise<void> {
  if (g.__veyraiMongoClient) {
    await g.__veyraiMongoClient.close(true).catch(() => {});
    g.__veyraiMongoClient = undefined;
  }
  g.__veyraiMongoUriHash = undefined;
  g.__veyraiMongoConnectPromise = null;
}
