-- DATA-PRESERVING RECONCILED RECOVERY SCRIPT (Phase 4: Customer Growth Engine)
-- NEVER use destructive DROP TABLE commands after production customer records exist.
-- Standard recovery uses application code rollback (`git revert` + `npx wrangler rollback`)
-- while keeping additive database tables intact so CommercialLead, CustomerDemoPreview,
-- and SiteAnalyticsDaily remain 100% preserved.
--
-- Reconciled Upsert Guarantee (Zero Duplicates & Zero Stale Rows):
-- Uses `(LIKE ... INCLUDING INDEXES)` so Primary Keys and Unique Indexes exist on `_archive_*`,
-- and executes `ON CONFLICT ("id") DO UPDATE SET ...` so existing archive rows are always reconciled
-- to the latest live state without duplicating records across repeated recovery runs.

CREATE TABLE IF NOT EXISTS "_archive_CommercialLead" (LIKE "CommercialLead" INCLUDING INDEXES);
INSERT INTO "_archive_CommercialLead" SELECT * FROM "CommercialLead"
  ON CONFLICT ("id") DO UPDATE SET
    "organizationName" = EXCLUDED."organizationName",
    "organizationType" = EXCLUDED."organizationType",
    "contactName" = EXCLUDED."contactName",
    "contactEmail" = EXCLUDED."contactEmail",
    "stage" = EXCLUDED."stage",
    "privateNotes" = EXCLUDED."privateNotes",
    "followUpDate" = EXCLUDED."followUpDate",
    "sourceRequestId" = EXCLUDED."sourceRequestId",
    "demoPreviewId" = EXCLUDED."demoPreviewId",
    "linkedOrgId" = EXCLUDED."linkedOrgId",
    "updatedAt" = EXCLUDED."updatedAt";

CREATE TABLE IF NOT EXISTS "_archive_CustomerDemoPreview" (LIKE "CustomerDemoPreview" INCLUDING INDEXES);
INSERT INTO "_archive_CustomerDemoPreview" SELECT * FROM "CustomerDemoPreview"
  ON CONFLICT ("id") DO UPDATE SET
    "organizationName" = EXCLUDED."organizationName",
    "organizationType" = EXCLUDED."organizationType",
    "logoUrl" = EXCLUDED."logoUrl",
    "primaryColor" = EXCLUDED."primaryColor",
    "secondaryColor" = EXCLUDED."secondaryColor",
    "aiInterviewerName" = EXCLUDED."aiInterviewerName",
    "welcomeMessage" = EXCLUDED."welcomeMessage",
    "enabledFeaturesJson" = EXCLUDED."enabledFeaturesJson",
    "status" = EXCLUDED."status",
    "expiresAt" = EXCLUDED."expiresAt",
    "viewCount" = EXCLUDED."viewCount",
    "lastViewedAt" = EXCLUDED."lastViewedAt",
    "updatedAt" = EXCLUDED."updatedAt";

CREATE TABLE IF NOT EXISTS "_archive_SiteAnalyticsDaily" (LIKE "SiteAnalyticsDaily" INCLUDING INDEXES);
INSERT INTO "_archive_SiteAnalyticsDaily" SELECT * FROM "SiteAnalyticsDaily"
  ON CONFLICT ("id") DO UPDATE SET
    "count" = EXCLUDED."count",
    "updatedAt" = EXCLUDED."updatedAt";
