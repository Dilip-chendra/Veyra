-- DATA-PRESERVING RECOVERY SCRIPT (Phase 5: Global Monetisation Engine)
-- NEVER use destructive DROP TABLE commands after checkout sessions or webhook receipts exist.
-- Standard recovery disables checkout/sandbox controls via feature flags or Worker rollback
-- (`npx wrangler rollback`), while archiving records without duplicates or data loss.

CREATE TABLE IF NOT EXISTS "_archive_GlobalCheckoutSession" (LIKE "GlobalCheckoutSession" INCLUDING INDEXES);
INSERT INTO "_archive_GlobalCheckoutSession" SELECT * FROM "GlobalCheckoutSession"
  ON CONFLICT ("id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "_archive_GlobalWebhookReceipt" (LIKE "GlobalWebhookReceipt" INCLUDING INDEXES);
INSERT INTO "_archive_GlobalWebhookReceipt" SELECT * FROM "GlobalWebhookReceipt"
  ON CONFLICT ("id") DO NOTHING;
