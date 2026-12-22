-- Veyrai Analytics Sidecar & HA Distributed Coordination Tables (long-dust-58480995)
-- Offloads non-critical SiteAnalyticsDaily / AnalyticsMetricEvent / HA coordination state off Core DB.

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

CREATE TABLE IF NOT EXISTS "SiteAnalyticsDaily" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "metricType" TEXT NOT NULL,
  "dimensionKey" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "SiteAnalyticsDaily_date_metric_dim_key"
  ON "SiteAnalyticsDaily" ("dateKey", "metricType", "dimensionKey");

CREATE TABLE IF NOT EXISTS "AnalyticsMetricEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "eventKey" TEXT NOT NULL UNIQUE,
  "eventType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "userId" TEXT,
  "metricDelta" INTEGER NOT NULL DEFAULT 1,
  "metadataJson" TEXT NOT NULL DEFAULT '{}',
  "occurredAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "AnalyticsLiveRollup" (
  "metricKey" TEXT NOT NULL PRIMARY KEY,
  "value" BIGINT NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
