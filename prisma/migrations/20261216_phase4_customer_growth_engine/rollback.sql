-- DATA-PRESERVING RECOVERY SCRIPT (Phase 4 & 5)
-- NEVER use destructive DROP TABLE commands after production customer records exist.
-- Standard recovery uses application code rollback (`git revert` + `wrangler rollback`)
-- while keeping additive database tables intact so CommercialLead, CustomerDemoPreview,
-- SiteAnalyticsDaily, and GlobalCheckoutSession data remain 100% preserved.

-- Optional read-safe archival snapshot (copies commercial records to timestamped archive tables without deleting live rows):
CREATE TABLE IF NOT EXISTS "_archive_CommercialLead" AS SELECT * FROM "CommercialLead" WHERE 1=0;
INSERT INTO "_archive_CommercialLead" SELECT * FROM "CommercialLead"
  ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS "_archive_CustomerDemoPreview" AS SELECT * FROM "CustomerDemoPreview" WHERE 1=0;
INSERT INTO "_archive_CustomerDemoPreview" SELECT * FROM "CustomerDemoPreview"
  ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS "_archive_SiteAnalyticsDaily" AS SELECT * FROM "SiteAnalyticsDaily" WHERE 1=0;
INSERT INTO "_archive_SiteAnalyticsDaily" SELECT * FROM "SiteAnalyticsDaily"
  ON CONFLICT DO NOTHING;
