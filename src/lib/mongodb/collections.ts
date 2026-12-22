/**
 * Veyrai Phase 7 — Idempotent MongoDB Collections, JSON Schema Validators,
 * Multi-Tenant Compound Indexes, Selective TTL Policies, and Collection Metrics
 */

import { randomUUID } from "node:crypto";
import { getMongoDb, type MongoClientOptionsOverride } from "./client.ts";
import { recordMongoFailure, recordMongoSuccess } from "./healthAndCredits.ts";
import {
  assertBoundedMongoDocumentSize,
  sanitizeOperationalPayload,
} from "./tenantScope.ts";
import {
  MONGO_COLLECTION_SPECS,
  type MongoCollectionName,
  type MongoOperationalDocument,
} from "./workloadOwnership.ts";

export const PHASE7_ACTIVE_MONGO_COLLECTIONS: readonly MongoCollectionName[] = [
  "infrastructure_health",
  "failover_incidents",
  "application_errors",
  "ai_usage_events",
  "performance_metrics",
  "report_projections",
];

export interface MongoIndexSpec {
  name: string;
  key: Record<string, 1 | -1>;
  unique?: boolean;
  expireAfterSeconds?: number;
}

export function getOperationalDocumentValidator(): Record<string, unknown> {
  return {
    $jsonSchema: {
      bsonType: "object",
      required: [
        "eventId",
        "schemaVersion",
        "sourceService",
        "eventType",
        "createdAt",
        "correlationId",
        "retentionClass",
        "idempotencyKey",
        "processingStatus",
        "payload",
      ],
      properties: {
        eventId: { bsonType: "string", minLength: 1, maxLength: 128 },
        schemaVersion: { bsonType: "int", minimum: 1 },
        orgId: { bsonType: ["string", "null"] },
        userId: { bsonType: ["string", "null"] },
        sourceService: { bsonType: "string", minLength: 1, maxLength: 128 },
        eventType: { bsonType: "string", minLength: 1, maxLength: 128 },
        createdAt: { bsonType: "date" },
        correlationId: { bsonType: "string", minLength: 1, maxLength: 128 },
        retentionClass: {
          enum: [
            "EPHEMERAL_14D",
            "OPERATIONAL_30D",
            "AUDIT_90D",
            "PROJECTION_REBUILDABLE",
            "PERMANENT_INCIDENT",
            "EVIDENCE_PROTECTED",
          ],
        },
        idempotencyKey: { bsonType: "string", minLength: 1, maxLength: 200 },
        processingStatus: {
          enum: ["DELIVERED", "RECONCILED", "UNRESOLVED"],
        },
        payload: { bsonType: "object" },
      },
    },
  };
}

export function getMongoCollectionIndexSpecs(name: MongoCollectionName): MongoIndexSpec[] {
  const spec = MONGO_COLLECTION_SPECS[name];
  const indexes: MongoIndexSpec[] = [
    {
      name: "uniq_idempotencyKey",
      key: { idempotencyKey: 1 },
      unique: true,
    },
    {
      name: "idx_org_createdAt",
      key: { orgId: 1, createdAt: -1 },
    },
    {
      name: "idx_eventType_createdAt",
      key: { eventType: 1, createdAt: -1 },
    },
  ];

  if (spec.tenantScoped) {
    indexes.push({
      name: "idx_user_createdAt",
      key: { userId: 1, createdAt: -1 },
    });
  }

  // Selective TTL: NEVER auto-expire incident logs, evidence, or rebuildable projections when ttlSeconds === null
  if (typeof spec.ttlSeconds === "number" && spec.ttlSeconds > 0) {
    indexes.push({
      name: "ttl_createdAt",
      key: { createdAt: 1 },
      expireAfterSeconds: spec.ttlSeconds,
    });
  }

  return indexes;
}

export function inferRetentionClass(name: MongoCollectionName): MongoOperationalDocument["retentionClass"] {
  if (name === "failover_incidents") return "PERMANENT_INCIDENT";
  if (name === "report_projections") return "PROJECTION_REBUILDABLE";
  if (name === "proctoring_events" || name === "interview_transcripts" || name === "assessment_events") {
    return "EVIDENCE_PROTECTED";
  }
  const ttl = MONGO_COLLECTION_SPECS[name].ttlSeconds;
  if (ttl === 14 * 86400) return "EPHEMERAL_14D";
  if (ttl === 90 * 86400) return "AUDIT_90D";
  return "OPERATIONAL_30D";
}

export function buildOperationalDocument(input: {
  collection: MongoCollectionName;
  eventId?: string;
  orgId?: string | null;
  userId?: string | null;
  sourceService: string;
  eventType: string;
  correlationId?: string;
  idempotencyKey?: string;
  processingStatus?: MongoOperationalDocument["processingStatus"];
  createdAt?: Date;
  payload: Record<string, unknown>;
}): MongoOperationalDocument {
  const cleanPayload = sanitizeOperationalPayload(input.payload || {});
  const doc: MongoOperationalDocument = {
    eventId: (input.eventId || randomUUID()).slice(0, 128),
    schemaVersion: 1,
    orgId: input.orgId ? String(input.orgId).slice(0, 128) : null,
    userId: input.userId ? String(input.userId).slice(0, 128) : null,
    sourceService: String(input.sourceService || "veyrai-worker").slice(0, 128),
    eventType: String(input.eventType || "OPERATIONAL_EVENT").slice(0, 128),
    createdAt: input.createdAt instanceof Date ? input.createdAt : new Date(),
    correlationId: String(input.correlationId || randomUUID()).slice(0, 128),
    retentionClass: inferRetentionClass(input.collection),
    idempotencyKey: String(input.idempotencyKey || `${input.collection}:${randomUUID()}`).slice(0, 200),
    processingStatus: input.processingStatus || "DELIVERED",
    payload: cleanPayload,
  };
  assertBoundedMongoDocumentSize(doc);
  return doc;
}

export interface EnsureCollectionsResult {
  ok: boolean;
  ensuredCollections: MongoCollectionName[];
  indexesVerified: number;
  error?: string;
}

/**
 * Idempotently creates or updates operational collections, JSON Schema validators, and indexes.
 * Safe to re-run repeatedly; never drops collections or deletes existing documents.
 */
export async function ensureMongoOperationalCollections(
  opts?: MongoClientOptionsOverride & {
    collections?: readonly MongoCollectionName[];
    bypassDisabledFlag?: boolean;
  }
): Promise<EnsureCollectionsResult> {
  const targets = opts?.collections || PHASE7_ACTIVE_MONGO_COLLECTIONS;
  const conn = await getMongoDb({ ...opts, throwOnFailure: false });
  if (!conn) {
    return { ok: false, ensuredCollections: [], indexesVerified: 0, error: "MONGODB_NOT_ELIGIBLE_OR_DISABLED" };
  }

  const validator = getOperationalDocumentValidator();
  const ensured: MongoCollectionName[] = [];
  let indexesVerified = 0;
  const t0 = Date.now();

  try {
    const existingList = await conn.db.listCollections({}, { nameOnly: true }).toArray();
    const existingNames = new Set(existingList.map((c: any) => String(c.name)));

    for (const colName of targets) {
      if (!existingNames.has(colName)) {
        try {
          await conn.db.createCollection(colName, {
            validator,
            validationLevel: "moderate",
            validationAction: "warn",
          });
        } catch (err: any) {
          // Concurrent creation race is safe to ignore (NamespaceExists = 48)
          if (err?.code !== 48 && !String(err?.message || "").includes("already exists")) {
            throw err;
          }
        }
      } else {
        await conn.db
          .command({
            collMod: colName,
            validator,
            validationLevel: "moderate",
            validationAction: "warn",
          })
          .catch(() => {});
      }

      const collection = conn.db.collection(colName);
      const specs = getMongoCollectionIndexSpecs(colName);
      for (const idx of specs) {
        await collection.createIndex(idx.key, {
          name: idx.name,
          unique: Boolean(idx.unique),
          ...(typeof idx.expireAfterSeconds === "number"
            ? { expireAfterSeconds: idx.expireAfterSeconds }
            : {}),
        });
        indexesVerified += 1;
      }

      ensured.push(colName);
    }

    const stats = await conn.db.command({ dbStats: 1 }).catch(() => null);
    recordMongoSuccess(Date.now() - t0, {
      storageBytesUsed: typeof stats?.storageSize === "number" ? stats.storageSize : undefined,
      totalDocuments: typeof stats?.objects === "number" ? stats.objects : undefined,
      activeCollections: typeof stats?.collections === "number" ? stats.collections : ensured.length,
    });

    return { ok: true, ensuredCollections: ensured, indexesVerified };
  } catch (err: any) {
    recordMongoFailure(err);
    return {
      ok: false,
      ensuredCollections: ensured,
      indexesVerified,
      error: String(err?.message || "Failed to ensure MongoDB collections"),
    };
  }
}

export async function collectMongoCollectionMetrics(
  opts?: MongoClientOptionsOverride & { bypassDisabledFlag?: boolean }
): Promise<{
  ok: boolean;
  collections: Array<{ name: string; estimatedCount: number; ttlSeconds: number | null; activationPhase: string }>;
  storageBytesUsed: number | null;
}> {
  const conn = await getMongoDb({ ...opts, throwOnFailure: false });
  if (!conn) {
    return { ok: false, collections: [], storageBytesUsed: null };
  }

  try {
    const existingList = await conn.db.listCollections({}, { nameOnly: true }).toArray();
    const existingNames = new Set<string>(existingList.map((c: any) => String(c.name)));
    const results: Array<{ name: string; estimatedCount: number; ttlSeconds: number | null; activationPhase: string }> = [];

    for (const colName of PHASE7_ACTIVE_MONGO_COLLECTIONS) {
      const spec = MONGO_COLLECTION_SPECS[colName];
      const estimatedCount = existingNames.has(colName)
        ? await conn.db.collection(colName).estimatedDocumentCount().catch(() => 0)
        : 0;
      results.push({
        name: colName,
        estimatedCount,
        ttlSeconds: spec.ttlSeconds,
        activationPhase: spec.activationPhase,
      });
    }

    const stats = await conn.db.command({ dbStats: 1 }).catch(() => null);
    const storageBytesUsed = typeof stats?.storageSize === "number" ? stats.storageSize : null;
    recordMongoSuccess(1, {
      storageBytesUsed: storageBytesUsed ?? undefined,
      totalDocuments: results.reduce((acc, r) => acc + r.estimatedCount, 0),
      activeCollections: existingNames.size,
    });

    return { ok: true, collections: results, storageBytesUsed };
  } catch (err) {
    recordMongoFailure(err);
    return { ok: false, collections: [], storageBytesUsed: null };
  }
}
