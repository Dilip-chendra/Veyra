-- Rollback script for Phase 2 Multi-Tenant Foundation
-- Warning: Drops newly created Phase 2 tables and additive Organization columns only.
-- Preserves all User, Interview, JobDescription, PaymentOrder, and InterviewEntitlement data.

DROP TABLE IF EXISTS "BillingAgreement";
DROP TABLE IF EXISTS "OrganizationUsageMonthly";
DROP TABLE IF EXISTS "OrganizationRequest";
DROP TABLE IF EXISTS "OrganizationInvitation";
DROP TABLE IF EXISTS "OrganizationMember";

ALTER TABLE "Organization"
  DROP COLUMN IF EXISTS "approvedAt",
  DROP COLUMN IF EXISTS "approvedByUserId",
  DROP COLUMN IF EXISTS "monthlyInterviewLimit",
  DROP COLUMN IF EXISTS "enabledFeaturesJson",
  DROP COLUMN IF EXISTS "aiInterviewerName",
  DROP COLUMN IF EXISTS "secondaryColor",
  DROP COLUMN IF EXISTS "primaryColor",
  DROP COLUMN IF EXISTS "logoUrl",
  DROP COLUMN IF EXISTS "displayName",
  DROP COLUMN IF EXISTS "status",
  DROP COLUMN IF EXISTS "organizationType";
