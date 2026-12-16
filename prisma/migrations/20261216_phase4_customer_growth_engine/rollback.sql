-- DATA-PRESERVING RECOVERY SCRIPT (Phase 4: Customer Growth Engine)
-- NEVER use destructive DROP TABLE commands after production customer records exist.
-- Standard recovery uses application code rollback (`git revert` + `npx wrangler rollback`)
-- while keeping additive database tables intact so CommercialLead, CustomerDemoPreview,
-- and SiteAnalyticsDaily remain 100% preserved.
--
-- Deduplication guarantee:
-- Uses `(LIKE ... INCLUDING INDEXES)` so Primary Keys and Unique Indexes exist on `_archive_*`,
-- making repeated execution strictly idempotent (`ON CONFLICT ("id") DO NOTHING` never duplicates rows).

CREATE TABLE IF NOT EXISTS "_archive_CommercialLead" (LIKE "CommercialLead" INCLUDING INDEXES);
INSERT INTO "_archive_CommercialLead" SELECT * FROM "CommercialLead"
  ON CONFLICT ("id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "_archive_CustomerDemoPreview" (LIKE "CustomerDemoPreview" INCLUDING INDEXES);
INSERT INTO "_archive_CustomerDemoPreview" SELECT * FROM "CustomerDemoPreview"
  ON CONFLICT ("id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "_archive_SiteAnalyticsDaily" (LIKE "SiteAnalyticsDaily" INCLUDING INDEXES);
INSERT INTO "_archive_SiteAnalyticsDaily" SELECT * FROM "SiteAnalyticsDaily"
  ON CONFLICT ("id") DO NOTHING;
