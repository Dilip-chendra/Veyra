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
];

/**
 * Self-healing schema synchronization for tables like Subscription and OAuthAccount
 * Executes raw idempotent DDL once per application process.
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (globalForPrisma.hasEnsuredSchema || process.env.SKIP_DB_ENSURE_SCHEMA === "true") return;
  globalForPrisma.hasEnsuredSchema = true;

  try {
    for (const statement of DDL_STATEMENTS) {
      await db.$executeRawUnsafe(statement);
    }
  } catch (err: any) {
    console.warn("[DB Self-Healing Schema Warning]:", err?.message);
  }
}

// Fire asynchronously on first import unless explicitly skipped
if (process.env.SKIP_DB_ENSURE_SCHEMA !== "true") {
  ensureDatabaseSchema().catch(() => {});
}
