-- DATA-PRESERVING RECOVERY SCRIPT (Phase 5: Global Monetisation Engine)
-- NEVER use destructive DROP TABLE commands after checkout sessions or webhook receipts exist.
-- Standard recovery disables new checkouts via feature/mode flags or Worker rollback
-- (`npx wrangler rollback`), while archiving test-mode records cleanly without data loss.

CREATE TABLE IF NOT EXISTS "_archive_GlobalCheckoutSession" AS SELECT * FROM "GlobalCheckoutSession" WHERE 1=0;
INSERT INTO "_archive_GlobalCheckoutSession" SELECT * FROM "GlobalCheckoutSession"
  ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS "_archive_GlobalWebhookReceipt" AS SELECT * FROM "GlobalWebhookReceipt" WHERE 1=0;
INSERT INTO "_archive_GlobalWebhookReceipt" SELECT * FROM "GlobalWebhookReceipt"
  ON CONFLICT DO NOTHING;
