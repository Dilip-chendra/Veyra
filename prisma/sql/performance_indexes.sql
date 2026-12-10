-- ============================================================================
-- Veyrai Production PostgreSQL (Neon) Non-Destructive Performance Indexes
-- ============================================================================
-- Run these statements manually inside the Neon SQL Editor (outside a
-- transaction block because CONCURRENTLY cannot run inside BEGIN/COMMIT).
-- Zero data modification; safe to run on live production tables.
-- ============================================================================

-- 1. Speed up user interview history, dashboard list, and completion analytics
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Interview_userId_createdAt_idx"
  ON "Interview" ("userId", "createdAt" DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS "Interview_status_createdAt_idx"
  ON "Interview" ("status", "createdAt" DESC);

-- 2. Speed up interview integrity, code-execution lookup, and memory recovery queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS "InterviewEvent_interviewId_eventType_timestamp_idx"
  ON "InterviewEvent" ("interviewId", "eventType", "timestamp" DESC);

-- 3. Speed up Founder Intelligence usage aggregation & Founding Access cycle cost lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS "UsageRecord_timestamp_idx"
  ON "UsageRecord" ("timestamp" DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS "UsageRecord_userId_timestamp_idx"
  ON "UsageRecord" ("userId", "timestamp" DESC);

-- 4. Speed up recent system audit event lookups on /admin
CREATE INDEX CONCURRENTLY IF NOT EXISTS "AuditEvent_timestamp_idx"
  ON "AuditEvent" ("timestamp" DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS "AuditEvent_action_timestamp_idx"
  ON "AuditEvent" ("action", "timestamp" DESC);

-- 5. Speed up active subscription & entitlement checks
CREATE INDEX CONCURRENTLY IF NOT EXISTS "SessionRecord_expiresAt_idx"
  ON "SessionRecord" ("expiresAt");

-- 6. Speed up job listing deadline + status filtering
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Job_status_deletedAt_applicationDeadline_idx"
  ON "Job" ("status", "deletedAt", "applicationDeadline");
