-- Rollback Phase 4: Customer Growth Engine
DROP TABLE IF EXISTS "CommercialLead";
DROP TABLE IF EXISTS "CustomerDemoPreview";
DROP TABLE IF EXISTS "SiteAnalyticsDaily";

ALTER TABLE "OrganizationInvitation"
  DROP COLUMN IF EXISTS "lastSentAt",
  DROP COLUMN IF EXISTS "resentCount",
  DROP COLUMN IF EXISTS "cohortGroup";

ALTER TABLE "Organization"
  DROP COLUMN IF EXISTS "setupSkippedStepsJson";
