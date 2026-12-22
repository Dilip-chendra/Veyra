/**
 * Veyrai Phase 7 — Lightweight Edge-Safe Outbox & Health Helper
 *
 * Strictly NEVER imports the `mongodb` Node.js driver (which would fail Cloudflare
 * Workers browser-target bundling and violate 10ms Edge CPU limits).
 * Instead:
 * - Reads `MONGODB_*` flags (all default `"false"`).
 * - Enqueues sanitized diagnostics into PostgreSQL `"MongoOutboxEvent"` ONLY when enabled.
 * - Reads outbox backlog/DLQ stats via parameterized `@neondatabase/serverless` HTTP SQL.
 */

import {
  FOUNDER_VERIFIED_ATLAS_CREDITS,
  getMongoFeatureFlags,
  type MongoCreditBaseline,
  type MongoFeatureFlags,
} from "../lib/mongodb/healthAndCredits.ts";
import { redactMongoSecretStrings, sanitizeOperationalPayload } from "../lib/mongodb/tenantScope.ts";
import type { MongoCollectionName } from "../lib/mongodb/workloadOwnership.ts";
import { type EdgeEnv, generateId, getEnvVar } from "./edgeShared.ts";

export interface EdgeMongoStatusSummary {
  resourceId: "mongodb_atlas";
  provider: "MongoDB Atlas";
  clusterName: string;
  databaseName: string;
  configured: boolean;
  flags: MongoFeatureFlags;
  state: "DISABLED" | "DEGRADED";
  queueStats: {
    pendingCount: number;
    failedRetryCount: number;
    deliveredCount: number;
    deadLetterCount: number;
  };
  credits: MongoCreditBaseline;
  connectivityNote: string;
}

export function getEdgeMongoStatusSummary(
  env: EdgeEnv,
  queueStats?: { pendingCount: number; failedRetryCount: number; deliveredCount: number; deadLetterCount: number }
): EdgeMongoStatusSummary {
  const flags = getMongoFeatureFlags(env as Record<string, any>);
  const uri = getEnvVar(env, "MONGODB_URI");
  const configured = Boolean(uri && uri.startsWith("mongodb"));
  const databaseName = getEnvVar(env, "MONGODB_DATABASE") || "veyrai_operational";

  return {
    resourceId: "mongodb_atlas",
    provider: "MongoDB Atlas",
    clusterName: FOUNDER_VERIFIED_ATLAS_CREDITS.clusterName,
    databaseName,
    configured,
    flags,
    state: flags.enabled && configured ? "DEGRADED" : "DISABLED",
    queueStats: queueStats || {
      pendingCount: 0,
      failedRetryCount: 0,
      deliveredCount: 0,
      deadLetterCount: 0,
    },
    credits: { ...FOUNDER_VERIFIED_ATLAS_CREDITS },
    connectivityNote: flags.enabled
      ? "Run Live MongoDB Probe to execute Node runtime TLS/SCRAM ping, dbStats, and outbox drain."
      : "Feature-flagged OFF (MONGODB_ENABLED=false). Zero runtime impact on Edge auth, interviews, or SQL HA.",
  };
}

export async function readEdgeMongoOutboxCounts(
  sql: ((...args: any[]) => Promise<any>) | null
): Promise<{ pendingCount: number; failedRetryCount: number; deliveredCount: number; deadLetterCount: number }> {
  const empty = { pendingCount: 0, failedRetryCount: 0, deliveredCount: 0, deadLetterCount: 0 };
  if (!sql) return empty;
  try {
    const rows = (await sql(
      `SELECT "status", COUNT(*)::int AS cnt FROM "MongoOutboxEvent" GROUP BY "status"`
    )) as Array<Record<string, any>>;
    for (const r of rows) {
      const st = String(r.status || "");
      const cnt = Number(r.cnt || 0);
      if (st === "PENDING") empty.pendingCount = cnt;
      else if (st === "FAILED") empty.failedRetryCount = cnt;
      else if (st === "DELIVERED") empty.deliveredCount = cnt;
      else if (st === "DEAD_LETTER") empty.deadLetterCount = cnt;
    }
  } catch {
    // Fail-safe when migration has not been applied on a given environment
  }
  return empty;
}

export async function enqueueEdgeMongoOutboxSql(
  env: EdgeEnv,
  sql: ((...args: any[]) => Promise<any>) | null,
  input: {
    targetCollection: MongoCollectionName;
    orgId?: string | null;
    userId?: string | null;
    sourceService: string;
    eventType: string;
    correlationId?: string;
    idempotencyKey?: string;
    payload: Record<string, unknown>;
  }
): Promise<boolean> {
  if (!sql) return false;
  const flags = getMongoFeatureFlags(env as Record<string, any>);
  if (!flags.enabled || !flags.telemetryEnabled) return false;

  const eventId = generateId("mo");
  const correlationId = (input.correlationId || generateId("corr")).slice(0, 128);
  const idempotencyKey = (input.idempotencyKey || `${input.targetCollection}:${eventId}`).slice(0, 200);
  const retentionClass =
    input.targetCollection === "failover_incidents"
      ? "PERMANENT_INCIDENT"
      : input.targetCollection === "application_errors"
      ? "EPHEMERAL_14D"
      : "OPERATIONAL_30D";

  const doc = {
    eventId,
    schemaVersion: 1,
    orgId: input.orgId || null,
    userId: input.userId || null,
    sourceService: input.sourceService.slice(0, 128),
    eventType: input.eventType.slice(0, 128),
    createdAt: new Date().toISOString(),
    correlationId,
    retentionClass,
    idempotencyKey,
    processingStatus: "DELIVERED",
    payload: sanitizeOperationalPayload(input.payload),
  };

  try {
    await sql(
      `INSERT INTO "MongoOutboxEvent" (
        "id", "targetCollection", "eventId", "orgId", "userId",
        "sourceService", "eventType", "correlationId", "retentionClass",
        "idempotencyKey", "payloadJson", "status", "attemptCount", "maxAttempts"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'PENDING',0,5)
      ON CONFLICT ("targetCollection", "idempotencyKey") DO NOTHING`,
      [
        eventId,
        input.targetCollection,
        doc.eventId,
        doc.orgId,
        doc.userId,
        doc.sourceService,
        doc.eventType,
        doc.correlationId,
        doc.retentionClass,
        doc.idempotencyKey,
        redactMongoSecretStrings(JSON.stringify(doc)),
      ]
    );
    return true;
  } catch {
    return false;
  }
}
