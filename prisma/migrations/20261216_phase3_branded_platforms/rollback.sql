-- Phase 3 Rollback (Drops additive Phase 3 Organization branding columns only)
DROP INDEX IF EXISTS "Organization_customDomain_key";
ALTER TABLE "Organization"
  DROP COLUMN IF EXISTS "welcomeMessage",
  DROP COLUMN IF EXISTS "customDomain";
