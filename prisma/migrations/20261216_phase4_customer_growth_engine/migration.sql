-- Phase 4: Customer Growth Engine (Additive & Non-Destructive)

ALTER TABLE "Organization"
  ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "setupSkippedStepsJson" TEXT NOT NULL DEFAULT '[]';

ALTER TABLE "OrganizationInvitation"
  ADD COLUMN IF NOT EXISTS "cohortGroup" TEXT,
  ADD COLUMN IF NOT EXISTS "resentCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastSentAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "SiteAnalyticsDaily" (
  "id" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "metricType" TEXT NOT NULL,
  "dimensionKey" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SiteAnalyticsDaily_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SiteAnalyticsDaily_dateKey_metricType_dimensionKey_key"
  ON "SiteAnalyticsDaily"("dateKey", "metricType", "dimensionKey");
CREATE INDEX IF NOT EXISTS "SiteAnalyticsDaily_dateKey_idx"
  ON "SiteAnalyticsDaily"("dateKey");

CREATE TABLE IF NOT EXISTS "CustomerDemoPreview" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "organizationName" TEXT NOT NULL,
  "organizationType" TEXT NOT NULL DEFAULT 'TRAINING_INSTITUTE',
  "logoUrl" TEXT,
  "primaryColor" TEXT NOT NULL DEFAULT '#4F46E5',
  "secondaryColor" TEXT NOT NULL DEFAULT '#FFE57F',
  "aiInterviewerName" TEXT NOT NULL DEFAULT 'Elena Rostova',
  "welcomeMessage" TEXT,
  "enabledFeaturesJson" TEXT NOT NULL DEFAULT '["VOICE_INTERVIEWS","LIVE_CODING","SCORE_REPORTS"]',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "viewCount" INTEGER NOT NULL DEFAULT 0,
  "lastViewedAt" TIMESTAMP(3),
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerDemoPreview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerDemoPreview_tokenHash_key"
  ON "CustomerDemoPreview"("tokenHash");
CREATE INDEX IF NOT EXISTS "CustomerDemoPreview_status_expiresAt_idx"
  ON "CustomerDemoPreview"("status", "expiresAt");

CREATE TABLE IF NOT EXISTS "CommercialLead" (
  "id" TEXT NOT NULL,
  "organizationName" TEXT NOT NULL,
  "organizationType" TEXT NOT NULL DEFAULT 'BUSINESS_COMPANY',
  "contactName" TEXT,
  "contactEmail" TEXT,
  "stage" TEXT NOT NULL DEFAULT 'NEW_ENQUIRY',
  "privateNotes" TEXT,
  "followUpDate" TIMESTAMP(3),
  "sourceRequestId" TEXT,
  "demoPreviewId" TEXT,
  "linkedOrgId" TEXT,
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommercialLead_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommercialLead_stage_followUpDate_idx"
  ON "CommercialLead"("stage", "followUpDate");
