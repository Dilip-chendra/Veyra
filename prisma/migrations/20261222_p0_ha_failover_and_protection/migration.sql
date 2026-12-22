-- Veyrai P0 High Availability, Multi-DB Fencing Epoch, Incident Ledger, and Assessment Checkpoint Migration
-- Additive and idempotent only: preserves all existing users, OAuth identities, interviews, reports, jobs, orgs, and payments.

CREATE TABLE IF NOT EXISTS "VeyraiHaAuthorityState" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "activeWriter" TEXT NOT NULL DEFAULT 'core_primary',
  "epoch" INTEGER NOT NULL DEFAULT 1,
  "fencedDomainsJson" TEXT NOT NULL DEFAULT '[]',
  "maintenanceDomainsJson" TEXT NOT NULL DEFAULT '[]',
  "failoverReason" TEXT,
  "failbackStableChecks" INTEGER NOT NULL DEFAULT 0,
  "reconciliationVerified" BOOLEAN NOT NULL DEFAULT false,
  "lastPromotionAt" TIMESTAMPTZ,
  "lastVerifiedAt" TIMESTAMPTZ,
  "updatedBy" TEXT NOT NULL DEFAULT 'system',
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "VeyraiHaIncidentLog" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "epoch" INTEGER NOT NULL DEFAULT 1,
  "severity" TEXT NOT NULL DEFAULT 'HIGH',
  "triggerType" TEXT NOT NULL,
  "fromDomain" TEXT,
  "toDomain" TEXT,
  "errorCode" TEXT,
  "reason" TEXT NOT NULL,
  "outcome" TEXT NOT NULL,
  "correlationId" TEXT,
  "resolvedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "VeyraiHaIncidentLog_createdAt_idx"
  ON "VeyraiHaIncidentLog" ("createdAt" DESC);

CREATE TABLE IF NOT EXISTS "AssessmentCheckpoint" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "interviewId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "stageIndex" INTEGER NOT NULL DEFAULT 0,
  "transcriptJson" TEXT NOT NULL DEFAULT '[]',
  "codeSubmitted" TEXT NOT NULL DEFAULT '',
  "systemDesignJson" TEXT NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'SAVED',
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "AssessmentCheckpoint_interview_idempotency_key"
  ON "AssessmentCheckpoint" ("interviewId", "idempotencyKey");

CREATE INDEX IF NOT EXISTS "AssessmentCheckpoint_userId_updatedAt_idx"
  ON "AssessmentCheckpoint" ("userId", "updatedAt" DESC);
