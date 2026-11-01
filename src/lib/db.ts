import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  hasEnsuredSchema?: boolean;
};

function getDatabaseUrl(): string | undefined {
  const original = process.env.DATABASE_URL;
  if (!original) return undefined;
  if (process.platform === "win32" && original.includes("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech")) {
    return original
      .replace("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech", "3.141.122.14")
      + (original.includes("options=") ? "" : "&options=endpoint%3Dep-green-tree-b50u9l0u-pooler");
  }
  return original;
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: getDatabaseUrl() ? { db: { url: getDatabaseUrl() } } : undefined,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "Subscription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "interval" TEXT NOT NULL DEFAULT 'monthly',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "interviewsIncluded" INTEGER NOT NULL DEFAULT 8,
    "interviewsUsed" INTEGER NOT NULL DEFAULT 0,
    "currentPeriodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL,
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "razorpaySubscriptionId" TEXT,
    "razorpayPaymentId" TEXT,
    "razorpayOrderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_razorpaySubscriptionId_key" ON "Subscription"("razorpaySubscriptionId")`,
  `CREATE INDEX IF NOT EXISTS "Subscription_userId_status_idx" ON "Subscription"("userId", "status")`,
  `CREATE TABLE IF NOT EXISTS "OAuthAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "OAuthAccount_provider_providerAccountId_key" ON "OAuthAccount"("provider", "providerAccountId")`,
  `CREATE INDEX IF NOT EXISTS "OAuthAccount_userId_idx" ON "OAuthAccount"("userId")`,
  `CREATE INDEX IF NOT EXISTS "OAuthAccount_email_idx" ON "OAuthAccount"("email")`,
  `ALTER TABLE "DeviceInstance" ADD COLUMN IF NOT EXISTS "hasConsumedTrial" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "DeviceInstance" ADD COLUMN IF NOT EXISTS "trialConsumedAt" TIMESTAMP(3)`,
  `ALTER TABLE "DeviceInstance" ADD COLUMN IF NOT EXISTS "trialConsumedUserId" TEXT`,
  `ALTER TABLE "DeviceInstance" ADD COLUMN IF NOT EXISTS "trialConsumedCount" INTEGER NOT NULL DEFAULT 0`,
  `CREATE INDEX IF NOT EXISTS "DeviceInstance_hasConsumedTrial_idx" ON "DeviceInstance"("hasConsumedTrial")`,
  `CREATE TABLE IF NOT EXISTS "DeviceTrialRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "deviceInstanceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONSUMED',
    "grantType" TEXT NOT NULL DEFAULT 'FREE_TRIAL',
    "ipHash" TEXT NOT NULL DEFAULT '',
    "userAgentHash" TEXT NOT NULL DEFAULT '',
    "browser" TEXT NOT NULL DEFAULT '',
    "platform" TEXT NOT NULL DEFAULT '',
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumedAt" TIMESTAMP(3),
    "interviewSessionId" TEXT,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceTrialRecord_deviceInstanceId_fkey" FOREIGN KEY ("deviceInstanceId") REFERENCES "DeviceInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DeviceTrialRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "DeviceTrialRecord_deviceInstanceId_idx" ON "DeviceTrialRecord"("deviceInstanceId")`,
  `CREATE INDEX IF NOT EXISTS "DeviceTrialRecord_userId_idx" ON "DeviceTrialRecord"("userId")`,
  `CREATE INDEX IF NOT EXISTS "DeviceTrialRecord_status_idx" ON "DeviceTrialRecord"("status")`,
  `ALTER TABLE "PaymentOrder" ADD COLUMN IF NOT EXISTS "productId" TEXT NOT NULL DEFAULT 'single'`,
  `ALTER TABLE "PaymentOrder" ADD COLUMN IF NOT EXISTS "credits" INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE "ReferralAttribution" ALTER COLUMN "referrerUserId" DROP NOT NULL`,
  `ALTER TABLE "ReferralAttribution" ADD COLUMN IF NOT EXISTS "partnerId" TEXT`,
  `ALTER TABLE "ReferralAttribution" ADD COLUMN IF NOT EXISTS "anonymousVisitorId" TEXT`,
  `ALTER TABLE "ReferralAttribution" ADD COLUMN IF NOT EXISTS "attributedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`,
  `ALTER TABLE "ReferralAttribution" ADD COLUMN IF NOT EXISTS "attributionSource" TEXT NOT NULL DEFAULT 'LINK'`,
  `ALTER TABLE "ReferralAttribution" ADD COLUMN IF NOT EXISTS "attributionStatus" TEXT NOT NULL DEFAULT 'ACTIVE'`,
  `CREATE INDEX IF NOT EXISTS "ReferralAttribution_partnerId_idx" ON "ReferralAttribution"("partnerId")`,
  `CREATE TABLE IF NOT EXISTS "Partner" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "referralCode" TEXT NOT NULL,
    "promoCode" TEXT,
    "commissionType" TEXT NOT NULL DEFAULT 'PERCENTAGE',
    "commissionRate" DECIMAL(65,30) NOT NULL DEFAULT 20.0,
    "commissionDuration" TEXT NOT NULL DEFAULT 'LIFETIME',
    "attributionModel" TEXT NOT NULL DEFAULT 'LAST_TOUCH',
    "attributionWindowDays" INTEGER NOT NULL DEFAULT 90,
    "agreementStartDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agreementEndDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Partner_referralCode_key" ON "Partner"("referralCode")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Partner_promoCode_key" ON "Partner"("promoCode")`,
  `CREATE INDEX IF NOT EXISTS "Partner_status_idx" ON "Partner"("status")`,
  `CREATE INDEX IF NOT EXISTS "Partner_email_idx" ON "Partner"("email")`,
  `CREATE TABLE IF NOT EXISTS "ReferralClick" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "partnerId" TEXT NOT NULL,
    "referralCode" TEXT NOT NULL,
    "anonymousVisitorId" TEXT NOT NULL,
    "landingPage" TEXT NOT NULL DEFAULT '/',
    "referrerUrl" TEXT,
    "campaign" TEXT,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "clickedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReferralClick_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ReferralClick_partnerId_clickedAt_idx" ON "ReferralClick"("partnerId", "clickedAt")`,
  `CREATE INDEX IF NOT EXISTS "ReferralClick_anonymousVisitorId_idx" ON "ReferralClick"("anonymousVisitorId")`,
  `CREATE INDEX IF NOT EXISTS "ReferralClick_referralCode_idx" ON "ReferralClick"("referralCode")`,
  `CREATE TABLE IF NOT EXISTS "ReferralEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "partnerId" TEXT NOT NULL,
    "userId" TEXT,
    "eventType" TEXT NOT NULL,
    "eventReference" TEXT,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReferralEvent_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReferralEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ReferralEvent_partnerId_eventType_idx" ON "ReferralEvent"("partnerId", "eventType")`,
  `CREATE INDEX IF NOT EXISTS "ReferralEvent_userId_idx" ON "ReferralEvent"("userId")`,
  `CREATE INDEX IF NOT EXISTS "ReferralEvent_occurredAt_idx" ON "ReferralEvent"("occurredAt")`,
  `CREATE TABLE IF NOT EXISTS "PartnerConversion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "partnerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "orderId" TEXT,
    "grossAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "eligibleRevenue" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "commissionRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "commissionAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "commissionDuration" TEXT NOT NULL DEFAULT 'LIFETIME',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reversalReason" TEXT,
    "convertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PartnerConversion_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PartnerConversion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PartnerConversion_paymentId_key" ON "PartnerConversion"("paymentId")`,
  `CREATE INDEX IF NOT EXISTS "PartnerConversion_partnerId_status_idx" ON "PartnerConversion"("partnerId", "status")`,
  `CREATE INDEX IF NOT EXISTS "PartnerConversion_userId_idx" ON "PartnerConversion"("userId")`,
  `CREATE INDEX IF NOT EXISTS "PartnerConversion_convertedAt_idx" ON "PartnerConversion"("convertedAt")`,
  `CREATE TABLE IF NOT EXISTS "PartnerPayout" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "partnerId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "payoutStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "payoutReference" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PartnerPayout_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "PartnerPayout_partnerId_payoutStatus_idx" ON "PartnerPayout"("partnerId", "payoutStatus")`,
  `CREATE INDEX IF NOT EXISTS "PartnerPayout_periodStart_periodEnd_idx" ON "PartnerPayout"("periodStart", "periodEnd")`,
  `CREATE TABLE IF NOT EXISTS "AdminAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT,
    "adminEmail" TEXT NOT NULL DEFAULT 'dilip.madagari@gmail.com',
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "AdminAuditLog_action_createdAt_idx" ON "AdminAuditLog"("action", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "AdminAuditLog_targetType_targetId_idx" ON "AdminAuditLog"("targetType", "targetId")`,
];

/**
 * Self-healing schema synchronization for tables like Subscription and OAuthAccount
 * Executes raw idempotent DDL once per application process.
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (
    globalForPrisma.hasEnsuredSchema ||
    process.env.SKIP_DB_ENSURE_SCHEMA === "true" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build"
  ) return;
  globalForPrisma.hasEnsuredSchema = true;

  try {
    for (const statement of DDL_STATEMENTS) {
      await db.$executeRawUnsafe(statement);
    }

    // Guarantee founder privileges for dilip.madagari@gmail.com
    await db.user.updateMany({
      where: { email: "dilip.madagari@gmail.com" },
      data: { role: "ADMIN", trustState: "EMAIL_VERIFIED" },
    }).catch(() => {});
  } catch (err: any) {
    console.warn("[DB Self-Healing Schema Warning]:", err?.message);
  }
}

// Fire asynchronously on first import unless explicitly skipped or during build
if (
  process.env.SKIP_DB_ENSURE_SCHEMA !== "true" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  process.env.npm_lifecycle_event !== "build"
) {
  ensureDatabaseSchema().catch(() => {});
}
