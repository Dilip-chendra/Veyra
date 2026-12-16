-- DATA-PRESERVING RECONCILED RECOVERY SCRIPT (Phase 5: Global Monetisation Engine)
-- NEVER use destructive DROP TABLE commands after checkout sessions or webhook receipts exist.
-- Standard recovery disables checkout/sandbox controls via feature flags or Worker rollback
-- (`npx wrangler rollback`), while archiving & reconciling records without duplicates or stale data.

CREATE TABLE IF NOT EXISTS "_archive_GlobalCheckoutSession" (LIKE "GlobalCheckoutSession" INCLUDING INDEXES);
INSERT INTO "_archive_GlobalCheckoutSession" SELECT * FROM "GlobalCheckoutSession"
  ON CONFLICT ("id") DO UPDATE SET
    "mode" = EXCLUDED."mode",
    "planCode" = EXCLUDED."planCode",
    "currency" = EXCLUDED."currency",
    "amountMinor" = EXCLUDED."amountMinor",
    "status" = EXCLUDED."status",
    "externalSessionId" = EXCLUDED."externalSessionId",
    "externalPaymentId" = EXCLUDED."externalPaymentId",
    "checkoutUrl" = EXCLUDED."checkoutUrl",
    "metadataJson" = EXCLUDED."metadataJson",
    "webhookVerifiedAt" = EXCLUDED."webhookVerifiedAt",
    "updatedAt" = EXCLUDED."updatedAt";

CREATE TABLE IF NOT EXISTS "_archive_GlobalWebhookReceipt" (LIKE "GlobalWebhookReceipt" INCLUDING INDEXES);
INSERT INTO "_archive_GlobalWebhookReceipt" SELECT * FROM "GlobalWebhookReceipt"
  ON CONFLICT ("id") DO UPDATE SET
    "eventType" = EXCLUDED."eventType",
    "payloadHash" = EXCLUDED."payloadHash",
    "receivedAt" = EXCLUDED."receivedAt";
