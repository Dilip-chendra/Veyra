-- Phase 5: Global Monetisation Engine — Test-Mode Foundation (Additive & Backwards-Compatible)
-- Preserves all Razorpay INR tables (PaymentOrder, InterviewEntitlement, Subscription).
-- Dodo Payments sessions remain strictly TEST-MODE ONLY until merchant live approval.

CREATE TABLE IF NOT EXISTS "GlobalCheckoutSession" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'DODO_PAYMENTS',
  "mode" TEXT NOT NULL DEFAULT 'TEST',
  "userId" TEXT,
  "orgId" TEXT,
  "planCode" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "amountMinor" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "externalSessionId" TEXT,
  "externalPaymentId" TEXT,
  "checkoutUrl" TEXT,
  "metadataJson" TEXT NOT NULL DEFAULT '{}',
  "webhookVerifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GlobalCheckoutSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GlobalCheckoutSession_externalSessionId_key"
  ON "GlobalCheckoutSession"("externalSessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "GlobalCheckoutSession_externalPaymentId_key"
  ON "GlobalCheckoutSession"("externalPaymentId");
CREATE INDEX IF NOT EXISTS "GlobalCheckoutSession_userId_status_idx"
  ON "GlobalCheckoutSession"("userId", "status");
CREATE INDEX IF NOT EXISTS "GlobalCheckoutSession_orgId_status_idx"
  ON "GlobalCheckoutSession"("orgId", "status");

CREATE TABLE IF NOT EXISTS "GlobalWebhookReceipt" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "externalEventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GlobalWebhookReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GlobalWebhookReceipt_externalEventId_key"
  ON "GlobalWebhookReceipt"("externalEventId");
