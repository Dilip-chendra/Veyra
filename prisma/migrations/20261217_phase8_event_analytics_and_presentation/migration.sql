-- Phase 8 Non-Destructive Migration: Event-Driven Analytics Ledger & Isolated Founder Presentation State
-- Preserves all existing production tables, users, interviews, organizations, and payment records.

CREATE TABLE IF NOT EXISTS "AnalyticsMetricEvent" (
  "id" TEXT PRIMARY KEY,
  "eventKey" TEXT NOT NULL UNIQUE,
  "eventType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "userId" TEXT,
  "metricDelta" INTEGER NOT NULL DEFAULT 1,
  "metadataJson" TEXT NOT NULL DEFAULT '{}',
  "occurredAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "AnalyticsMetricEvent_type_occurred_idx"
  ON "AnalyticsMetricEvent"("eventType", "occurredAt");

CREATE INDEX IF NOT EXISTS "AnalyticsMetricEvent_user_occurred_idx"
  ON "AnalyticsMetricEvent"("userId", "occurredAt");

CREATE TABLE IF NOT EXISTS "AnalyticsLiveRollup" (
  "metricKey" TEXT PRIMARY KEY,
  "value" BIGINT NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "FounderPresentationScenario" (
  "id" TEXT PRIMARY KEY,
  "stateJson" TEXT NOT NULL,
  "updatedByUserId" TEXT,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent historical baseline backfill from genuine records (safe to re-run, never double-counts)
INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_reg_' || u."id",
  'reg:' || u."id",
  'NEW_REGISTRATION',
  u."id",
  u."id",
  u."createdAt"
FROM "User" u
WHERE LOWER(u."email") NOT LIKE '%@example.test'
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_verify_' || u."id",
  'verify_contact:' || u."id",
  'ACCOUNT_VERIFICATION',
  u."id",
  u."id",
  COALESCE(u."emailVerified", u."phoneVerified", u."createdAt")
FROM "User" u
WHERE LOWER(u."email") NOT LIKE '%@example.test'
  AND (u."emailVerified" IS NOT NULL OR u."phoneVerified" IS NOT NULL)
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_emp_' || u."id",
  'emp_reg:' || u."id",
  'EMPLOYER_REGISTRATION',
  u."id",
  u."id",
  u."createdAt"
FROM "User" u
WHERE LOWER(u."email") NOT LIKE '%@example.test'
  AND UPPER(COALESCE(u."role", '')) = 'EMPLOYER'
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_org_' || o."id",
  'org_active:' || o."id",
  'ORGANIZATION_ACTIVATION',
  o."id",
  o."approvedByUserId",
  COALESCE(o."approvedAt", o."createdAt")
FROM "Organization" o
WHERE UPPER(COALESCE(o."status", '')) = 'ACTIVE'
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_iv_' || i."id",
  'iv_create:' || i."id",
  'NEW_INTERVIEW',
  i."id",
  i."userId",
  i."createdAt"
FROM "Interview" i
JOIN "User" u ON u."id" = i."userId"
WHERE LOWER(u."email") NOT LIKE '%@example.test'
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_ivc_' || i."id",
  'iv_complete:' || i."id",
  'INTERVIEW_COMPLETION',
  i."id",
  i."userId",
  COALESCE(i."completedAt", i."createdAt")
FROM "Interview" i
JOIN "User" u ON u."id" = i."userId"
WHERE LOWER(u."email") NOT LIKE '%@example.test'
  AND i."status" = 'COMPLETED'
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_ivfirst_' || f."userId",
  'iv_first:' || f."userId",
  'FIRST_QUALIFYING_INTERVIEW',
  f."userId",
  f."userId",
  f."firstAt"
FROM (
  SELECT i."userId", MIN(i."createdAt") AS "firstAt"
  FROM "Interview" i
  JOIN "User" u ON u."id" = i."userId"
  WHERE LOWER(u."email") NOT LIKE '%@example.test'
  GROUP BY i."userId"
) f
ON CONFLICT ("eventKey") DO NOTHING;

INSERT INTO "AnalyticsMetricEvent" ("id", "eventKey", "eventType", "entityId", "userId", "occurredAt")
SELECT
  'backfill_founding_' || fg."id",
  'founding_active:' || fg."id",
  'FOUNDING_ACCESS_ACTIVATION',
  fg."id",
  fg."userId",
  fg."activatedAt"
FROM "FoundingAccessGrant" fg
JOIN "User" u ON u."id" = fg."userId"
WHERE LOWER(u."email") NOT LIKE '%@example.test'
  AND fg."status" = 'ACTIVE'
ON CONFLICT ("eventKey") DO NOTHING;

-- Materialize initial idempotent rollups from backfilled ledger
INSERT INTO "AnalyticsLiveRollup" ("metricKey", "value", "updatedAt")
SELECT m."metricKey", GREATEST(COALESCE(e.cnt, 0), COALESCE(r."value", 0)), NOW()
FROM (
  VALUES
    ('registered_users', 'NEW_REGISTRATION'),
    ('total_interviews', 'NEW_INTERVIEW'),
    ('verified_contacts', 'ACCOUNT_VERIFICATION'),
    ('unique_candidates_interviewed', 'FIRST_QUALIFYING_INTERVIEW'),
    ('completed_interviews', 'INTERVIEW_COMPLETION'),
    ('genuine_employers', 'EMPLOYER_REGISTRATION'),
    ('active_organizations', 'ORGANIZATION_ACTIVATION'),
    ('founding_8m_active', 'FOUNDING_ACCESS_ACTIVATION')
) AS m("metricKey", "eventType")
LEFT JOIN (
  SELECT "eventType", COUNT(*)::bigint AS cnt
  FROM "AnalyticsMetricEvent"
  GROUP BY "eventType"
) e ON e."eventType" = m."eventType"
LEFT JOIN "AnalyticsLiveRollup" r ON r."metricKey" = m."metricKey"
ON CONFLICT ("metricKey")
DO UPDATE SET "value" = GREATEST("AnalyticsLiveRollup"."value", EXCLUDED."value"), "updatedAt" = NOW();
