-- Veyrai Phase 7 — Durable PostgreSQL Outbox Table for Non-Authoritative MongoDB Offload
-- Strictly additive & idempotent. Never modifies users, sessions, interviews, reports, jobs, or payments.

CREATE TABLE IF NOT EXISTS "MongoOutboxEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "targetCollection" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "orgId" TEXT,
  "userId" TEXT,
  "sourceService" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "correlationId" TEXT NOT NULL,
  "retentionClass" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "payloadJson" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "lastError" TEXT,
  "nextAttemptAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deliveredAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "MongoOutboxEvent_collection_idempotency_key"
  ON "MongoOutboxEvent" ("targetCollection", "idempotencyKey");

CREATE INDEX IF NOT EXISTS "MongoOutboxEvent_status_nextAttemptAt_idx"
  ON "MongoOutboxEvent" ("status", "nextAttemptAt" ASC);

CREATE INDEX IF NOT EXISTS "MongoOutboxEvent_orgId_createdAt_idx"
  ON "MongoOutboxEvent" ("orgId", "createdAt" DESC);
