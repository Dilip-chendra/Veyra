import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  hasEnsuredSchema?: boolean;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/**
 * Self-healing schema synchronization for tables like Subscription and OAuthAccount
 * Executes raw idempotent DDL once per application process.
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (globalForPrisma.hasEnsuredSchema) return;
  globalForPrisma.hasEnsuredSchema = true;

  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Subscription" (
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
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_razorpaySubscriptionId_key" ON "Subscription"("razorpaySubscriptionId");
      CREATE INDEX IF NOT EXISTS "Subscription_userId_status_idx" ON "Subscription"("userId", "status");

      CREATE TABLE IF NOT EXISTS "OAuthAccount" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "provider" TEXT NOT NULL,
        "providerAccountId" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "OAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "OAuthAccount_provider_providerAccountId_key" ON "OAuthAccount"("provider", "providerAccountId");
      CREATE INDEX IF NOT EXISTS "OAuthAccount_userId_idx" ON "OAuthAccount"("userId");
      CREATE INDEX IF NOT EXISTS "OAuthAccount_email_idx" ON "OAuthAccount"("email");
    `);
  } catch (err: any) {
    console.warn("[DB Self-Healing Schema Warning]:", err?.message);
    globalForPrisma.hasEnsuredSchema = false;
  }
}

// Fire asynchronously on first import
ensureDatabaseSchema().catch(() => {});
