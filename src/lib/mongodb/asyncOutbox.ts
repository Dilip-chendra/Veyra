/**
 * Veyrai Phase 7 — Durable Asynchronous Outbox, Retry Backoff, Dead-Letter Queue (DLQ),
 * Deduplication & Backpressure Manager for MongoDB Offload
 *
 * Guarantees:
 * - Zero synchronous blocking on login, OAuth, interview start/turns, or SQL writes.
 * - Zero extra database overhead when `MONGODB_ENABLED` or collection feature flags are false.
 * - PostgreSQL `"MongoOutboxEvent"` durable staging + bounded in-memory fast buffer (`MAX_MEMORY_BUFFER = 500`).
 * - Idempotency key deduplication, partial batch failure handling, and DLQ promotion.
 */

import { randomUUID } from "node:crypto";
import { buildOperationalDocument } from "./collections.ts";
import { getMongoDb } from "./client.ts";
import {
  classifyMongoError,
  getMongoFeatureFlags,
  isMongoCircuitOpen,
  recordMongoFailure,
  recordMongoSuccess,
} from "./healthAndCredits.ts";
import { redactMongoSecretStrings } from "./tenantScope.ts";
import {
  MONGO_COLLECTION_SPECS,
  type MongoCollectionName,
  type MongoOperationalDocument,
} from "./workloadOwnership.ts";

export const MAX_MEMORY_OUTBOX_BUFFER = 500;
export const DEFAULT_MAX_OUTBOX_ATTEMPTS = 5;

export interface OutboxEnqueueInput {
  targetCollection: MongoCollectionName;
  orgId?: string | null;
  userId?: string | null;
  sourceService: string;
  eventType: string;
  correlationId?: string;
  idempotencyKey?: string;
  payload: Record<string, unknown>;
}

export interface QueuedMongoOutboxRecord {
  id: string;
  targetCollection: MongoCollectionName;
  document: MongoOperationalDocument;
  status: "PENDING" | "FAILED" | "DELIVERED" | "DEAD_LETTER";
  attemptCount: number;
  maxAttempts: number;
  lastError: string | null;
  nextAttemptAtMs: number;
  createdAtMs: number;
}

export type SqlOutboxQueryFn = (sqlText: string, params?: unknown[]) => Promise<Array<Record<string, any>>>;

const g = globalThis as unknown as {
  __veyraiMongoMemQueue?: QueuedMongoOutboxRecord[];
  __veyraiMongoMemIdem?: Set<string>;
  __veyraiMongoOutboxStats?: {
    deliveredTotal: number;
    deadLetterTotal: number;
    droppedBackpressureTotal: number;
    deduplicatedTotal: number;
  };
};

function getMemQueue(): QueuedMongoOutboxRecord[] {
  if (!g.__veyraiMongoMemQueue) g.__veyraiMongoMemQueue = [];
  return g.__veyraiMongoMemQueue;
}

function getMemIdemSet(): Set<string> {
  if (!g.__veyraiMongoMemIdem) g.__veyraiMongoMemIdem = new Set<string>();
  return g.__veyraiMongoMemIdem;
}

function getOutboxCounters() {
  if (!g.__veyraiMongoOutboxStats) {
    g.__veyraiMongoOutboxStats = {
      deliveredTotal: 0,
      deadLetterTotal: 0,
      droppedBackpressureTotal: 0,
      deduplicatedTotal: 0,
    };
  }
  return g.__veyraiMongoOutboxStats;
}

export function isCollectionFeatureEnabled(
  collection: MongoCollectionName,
  envObj?: Record<string, any>
): boolean {
  const flags = getMongoFeatureFlags(envObj);
  if (!flags.enabled) return false;
  const spec = MONGO_COLLECTION_SPECS[collection];
  switch (spec.featureFlag) {
    case "MONGODB_TELEMETRY_ENABLED":
      return flags.telemetryEnabled;
    case "MONGODB_PROCTORING_ENABLED":
      return flags.proctoringEnabled;
    case "MONGODB_REPORT_PROJECTIONS_ENABLED":
      return flags.reportProjectionsEnabled;
    case "MONGODB_TRANSCRIPTS_ENABLED":
      return flags.transcriptsEnabled;
    case "MONGODB_SIMULATION_ENABLED":
      return flags.simulationEnabled;
    default:
      return false;
  }
}

export function computeBackoffMs(attemptCount: number): number {
  const clamped = Math.min(Math.max(attemptCount, 1), 8);
  const expMs = Math.min(500 * Math.pow(2, clamped - 1), 5 * 60_000);
  const jitter = Math.floor(Math.random() * 250);
  return expMs + jitter;
}

export async function enqueueMongoOutboxEvent(
  input: OutboxEnqueueInput,
  opts?: {
    env?: Record<string, any>;
    sqlQuery?: SqlOutboxQueryFn | null;
    bypassFeatureFlag?: boolean;
  }
): Promise<{ accepted: boolean; reason: string; id?: string }> {
  if (!opts?.bypassFeatureFlag && !isCollectionFeatureEnabled(input.targetCollection, opts?.env)) {
    return { accepted: false, reason: "FLAG_DISABLED" };
  }

  let doc: MongoOperationalDocument;
  try {
    doc = buildOperationalDocument({
      collection: input.targetCollection,
      orgId: input.orgId,
      userId: input.userId,
      sourceService: input.sourceService,
      eventType: input.eventType,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      payload: input.payload,
    });
  } catch (err: any) {
    return { accepted: false, reason: redactMongoSecretStrings(err?.message || "INVALID_DOCUMENT") };
  }

  const idemComposite = `${input.targetCollection}::${doc.idempotencyKey}`;
  const counters = getOutboxCounters();
  const idemSet = getMemIdemSet();

  if (idemSet.has(idemComposite)) {
    counters.deduplicatedTotal += 1;
    return { accepted: false, reason: "DUPLICATE_IDEMPOTENCY_KEY" };
  }

  const recordId = `mo_${randomUUID().replace(/-/g, "")}`;

  // Prefer PostgreSQL durable outbox table when SQL executor is supplied (non-blocking fail-soft fallback to memory)
  if (opts?.sqlQuery) {
    try {
      await opts.sqlQuery(
        `INSERT INTO "MongoOutboxEvent" (
          "id", "targetCollection", "eventId", "orgId", "userId",
          "sourceService", "eventType", "correlationId", "retentionClass",
          "idempotencyKey", "payloadJson", "status", "attemptCount", "maxAttempts"
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'PENDING',0,$12)
        ON CONFLICT ("targetCollection", "idempotencyKey") DO NOTHING`,
        [
          recordId,
          input.targetCollection,
          doc.eventId,
          doc.orgId,
          doc.userId,
          doc.sourceService,
          doc.eventType,
          doc.correlationId,
          doc.retentionClass,
          doc.idempotencyKey,
          JSON.stringify(doc),
          DEFAULT_MAX_OUTBOX_ATTEMPTS,
        ]
      );
      idemSet.add(idemComposite);
      if (idemSet.size > 2000) {
        const first = idemSet.values().next().value;
        if (first) idemSet.delete(first);
      }
      return { accepted: true, reason: "SQL_OUTBOX_QUEUED", id: recordId };
    } catch {
      // Fall through cleanly to bounded memory buffer so caller workflow is NEVER interrupted
    }
  }

  const queue = getMemQueue();
  if (queue.length >= MAX_MEMORY_OUTBOX_BUFFER) {
    counters.droppedBackpressureTotal += 1;
    return { accepted: false, reason: "BACKPRESSURE_BUFFER_FULL" };
  }

  idemSet.add(idemComposite);
  if (idemSet.size > 2000) {
    const first = idemSet.values().next().value;
    if (first) idemSet.delete(first);
  }

  queue.push({
    id: recordId,
    targetCollection: input.targetCollection,
    document: doc,
    status: "PENDING",
    attemptCount: 0,
    maxAttempts: DEFAULT_MAX_OUTBOX_ATTEMPTS,
    lastError: null,
    nextAttemptAtMs: Date.now(),
    createdAtMs: Date.now(),
  });

  return { accepted: true, reason: "MEMORY_BUFFER_QUEUED", id: recordId };
}

export interface DrainBatchResult {
  attempted: number;
  delivered: number;
  deduplicated: number;
  retried: number;
  deadLettered: number;
  skippedCircuitOpen: boolean;
  errors: string[];
}

export type MockMongoInsertFn = (
  collection: MongoCollectionName,
  document: MongoOperationalDocument
) => Promise<void>;

function isDuplicateKeyError(err: unknown): boolean {
  const code = (err as any)?.code;
  const msg = String((err as any)?.message || err || "");
  return code === 11000 || msg.includes("E11000");
}

export async function drainMongoOutboxBatch(opts?: {
  env?: Record<string, any>;
  sqlQuery?: SqlOutboxQueryFn | null;
  limit?: number;
  bypassDisabledFlag?: boolean;
  mockInsert?: MockMongoInsertFn;
  nowMs?: number;
}): Promise<DrainBatchResult> {
  const limit = Math.min(Math.max(opts?.limit ?? 25, 1), 100);
  const nowMs = opts?.nowMs ?? Date.now();
  const counters = getOutboxCounters();
  const res: DrainBatchResult = {
    attempted: 0,
    delivered: 0,
    deduplicated: 0,
    retried: 0,
    deadLettered: 0,
    skippedCircuitOpen: false,
    errors: [],
  };

  if (isMongoCircuitOpen(nowMs)) {
    res.skippedCircuitOpen = true;
    return res;
  }

  let insertImpl: MockMongoInsertFn | null = opts?.mockInsert || null;
  if (!insertImpl) {
    const conn = await getMongoDb({ env: opts?.env, bypassDisabledFlag: opts?.bypassDisabledFlag });
    if (!conn) return res;
    insertImpl = async (colName, doc) => {
      await conn.db.collection(colName).insertOne(doc);
    };
  }

  // 1. Drain SQL outbox rows if SQL query fn is provided
  if (opts?.sqlQuery) {
    try {
      const rows = await opts.sqlQuery(
        `SELECT "id", "targetCollection", "payloadJson", "attemptCount", "maxAttempts"
         FROM "MongoOutboxEvent"
         WHERE "status" IN ('PENDING', 'FAILED')
           AND "nextAttemptAt" <= NOW()
         ORDER BY "createdAt" ASC
         LIMIT $1`,
        [limit]
      );

      for (const row of rows) {
        res.attempted += 1;
        const rowId = String(row.id);
        const colName = String(row.targetCollection) as MongoCollectionName;
        const nextAttemptCount = Number(row.attemptCount || 0) + 1;
        const maxAttempts = Number(row.maxAttempts || DEFAULT_MAX_OUTBOX_ATTEMPTS);

        try {
          const parsed = JSON.parse(String(row.payloadJson || "{}"));
          if (parsed.createdAt && typeof parsed.createdAt === "string") {
            parsed.createdAt = new Date(parsed.createdAt);
          }
          const t0 = Date.now();
          await insertImpl(colName, parsed);
          recordMongoSuccess(Date.now() - t0);
          res.delivered += 1;
          counters.deliveredTotal += 1;
          await opts.sqlQuery(
            `UPDATE "MongoOutboxEvent"
             SET "status" = 'DELIVERED', "attemptCount" = $2, "deliveredAt" = NOW(), "lastError" = NULL, "updatedAt" = NOW()
             WHERE "id" = $1`,
            [rowId, nextAttemptCount]
          );
        } catch (err: any) {
          if (isDuplicateKeyError(err)) {
            res.deduplicated += 1;
            counters.deduplicatedTotal += 1;
            await opts.sqlQuery(
              `UPDATE "MongoOutboxEvent"
               SET "status" = 'DELIVERED', "attemptCount" = $2, "deliveredAt" = NOW(), "lastError" = 'DUPLICATE_IDEMPOTENCY_KEY', "updatedAt" = NOW()
               WHERE "id" = $1`,
              [rowId, nextAttemptCount]
            );
            continue;
          }

          const classified = recordMongoFailure(err);
          const safeMsg = redactMongoSecretStrings(err?.message || classified.code);
          res.errors.push(safeMsg);
          const moveToDlq = !classified.retryable || nextAttemptCount >= maxAttempts;

          if (moveToDlq) {
            res.deadLettered += 1;
            counters.deadLetterTotal += 1;
            await opts.sqlQuery(
              `UPDATE "MongoOutboxEvent"
               SET "status" = 'DEAD_LETTER', "attemptCount" = $2, "lastError" = $3, "updatedAt" = NOW()
               WHERE "id" = $1`,
              [rowId, nextAttemptCount, safeMsg.slice(0, 500)]
            );
          } else {
            res.retried += 1;
            const retryAtIso = new Date(nowMs + computeBackoffMs(nextAttemptCount)).toISOString();
            await opts.sqlQuery(
              `UPDATE "MongoOutboxEvent"
               SET "status" = 'FAILED', "attemptCount" = $2, "lastError" = $3, "nextAttemptAt" = $4::timestamptz, "updatedAt" = NOW()
               WHERE "id" = $1`,
              [rowId, nextAttemptCount, safeMsg.slice(0, 500), retryAtIso]
            );
          }
        }
      }
    } catch (sqlErr: any) {
      res.errors.push(`SQL_OUTBOX_READ_WARN:${redactMongoSecretStrings(sqlErr?.message || "")}`);
    }
  }

  // 2. Drain eligible in-memory outbox items cleanly
  const queue = getMemQueue();
  const remaining: QueuedMongoOutboxRecord[] = [];
  for (const item of queue) {
    if (res.attempted >= limit || (item.status !== "PENDING" && item.status !== "FAILED") || item.nextAttemptAtMs > nowMs) {
      if (item.status === "PENDING" || item.status === "FAILED" || item.status === "DEAD_LETTER") {
        remaining.push(item);
      }
      continue;
    }

    res.attempted += 1;
    item.attemptCount += 1;
    try {
      const t0 = Date.now();
      await insertImpl(item.targetCollection, item.document);
      recordMongoSuccess(Date.now() - t0);
      item.status = "DELIVERED";
      item.lastError = null;
      res.delivered += 1;
      counters.deliveredTotal += 1;
    } catch (err: any) {
      if (isDuplicateKeyError(err)) {
        item.status = "DELIVERED";
        item.lastError = "DUPLICATE_IDEMPOTENCY_KEY";
        res.deduplicated += 1;
        counters.deduplicatedTotal += 1;
        continue;
      }

      const classified = classifyMongoError(err);
      recordMongoFailure(err);
      const safeMsg = redactMongoSecretStrings(err?.message || classified.code);
      item.lastError = safeMsg;
      res.errors.push(safeMsg);

      if (!classified.retryable || item.attemptCount >= item.maxAttempts) {
        item.status = "DEAD_LETTER";
        res.deadLettered += 1;
        counters.deadLetterTotal += 1;
      } else {
        item.status = "FAILED";
        item.nextAttemptAtMs = nowMs + computeBackoffMs(item.attemptCount);
        res.retried += 1;
      }
      remaining.push(item);
    }
  }

  g.__veyraiMongoMemQueue = remaining;
  return res;
}

export async function getMongoOutboxQueueStats(sqlQuery?: SqlOutboxQueryFn | null): Promise<{
  pendingCount: number;
  failedRetryCount: number;
  deliveredCount: number;
  deadLetterCount: number;
  memoryBufferedCount: number;
  memoryDeadLetterCount: number;
  backpressureDroppedCount: number;
  deduplicatedCount: number;
}> {
  const queue = getMemQueue();
  const counters = getOutboxCounters();
  const memPending = queue.filter((i) => i.status === "PENDING").length;
  const memFailed = queue.filter((i) => i.status === "FAILED").length;
  const memDlq = queue.filter((i) => i.status === "DEAD_LETTER").length;

  let sqlPending = 0;
  let sqlFailed = 0;
  let sqlDelivered = 0;
  let sqlDlq = 0;

  if (sqlQuery) {
    try {
      const rows = await sqlQuery(
        `SELECT "status", COUNT(*)::int AS cnt FROM "MongoOutboxEvent" GROUP BY "status"`
      );
      for (const r of rows) {
        const st = String(r.status || "");
        const cnt = Number(r.cnt || 0);
        if (st === "PENDING") sqlPending = cnt;
        else if (st === "FAILED") sqlFailed = cnt;
        else if (st === "DELIVERED") sqlDelivered = cnt;
        else if (st === "DEAD_LETTER") sqlDlq = cnt;
      }
    } catch {
      // Table may not exist yet in un-migrated environments; remain fail-safe at 0
    }
  }

  return {
    pendingCount: sqlPending + memPending,
    failedRetryCount: sqlFailed + memFailed,
    deliveredCount: sqlDelivered + counters.deliveredTotal,
    deadLetterCount: sqlDlq + memDlq,
    memoryBufferedCount: memPending + memFailed,
    memoryDeadLetterCount: memDlq,
    backpressureDroppedCount: counters.droppedBackpressureTotal,
    deduplicatedCount: counters.deduplicatedTotal,
  };
}

export function resetMongoOutboxForTests(): void {
  g.__veyraiMongoMemQueue = [];
  g.__veyraiMongoMemIdem = new Set<string>();
  g.__veyraiMongoOutboxStats = {
    deliveredTotal: 0,
    deadLetterTotal: 0,
    droppedBackpressureTotal: 0,
    deduplicatedTotal: 0,
  };
}
