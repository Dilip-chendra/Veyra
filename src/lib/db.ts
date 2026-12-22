import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import { cache } from "react";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  hasEnsuredSchema?: boolean;
};

function isCloudflareWorkersRuntime(): boolean {
  return (
    typeof (globalThis as Record<string, unknown>).WebSocketPair !== "undefined" ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers")
  );
}

if (isCloudflareWorkersRuntime()) {
  // Route non-transactional queries via stateless HTTP fetch() in Cloudflare Workers
  // to avoid per-query WebSocket handshake latency/CPU while keeping interactive
  // $transaction() calls on Neon's WebSocket Pool automatically.
  neonConfig.poolQueryViaFetch = true;
}

function getDatabaseUrl(): string | undefined {
  const isStaging =
    process.env.VEYRAI_ENV === "staging" ||
    (process.env.APP_URL || "").toLowerCase().includes("veyra-staging");
  const secondaryPromoted =
    !isStaging &&
    (process.env.ACTIVE_CORE_DOMAIN === "core_secondary" || process.env.CORE_PRIMARY_FENCED === "true") &&
    Boolean(process.env.CORE_SECONDARY_DATABASE_URL);
  const original = secondaryPromoted
    ? process.env.CORE_SECONDARY_DATABASE_URL
    : process.env.DATABASE_URL;
  if (!original) return undefined;
  let resolved = original;
  if (
    !isCloudflareWorkersRuntime() &&
    typeof process !== "undefined" &&
    process.platform === "win32" &&
    resolved.includes("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech")
  ) {
    resolved =
      resolved.replace("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech", "3.141.122.14") +
      (resolved.includes("options=") ? "" : "&options=endpoint%3Dep-green-tree-b50u9l0u-pooler");
  }
  // Ensure serverless/Fluid/Worker instances reuse Neon's PgBouncer pooler with bounded 1-connection pool
  if (resolved.includes("-pooler.") || resolved.includes("neon.tech")) {
    const sep = resolved.includes("?") ? "&" : "?";
    if (!resolved.includes("pgbouncer=")) {
      resolved += `${sep}pgbouncer=true`;
    }
    if (!resolved.includes("connection_limit=")) {
      const limit = process.env.VERCEL || isCloudflareWorkersRuntime() ? "1" : "5";
      resolved += `&connection_limit=${limit}`;
    }
    if (!resolved.includes("connect_timeout=")) {
      resolved += "&connect_timeout=10";
    }
  }
  return resolved;
}

function createWorkerPrismaClient(): PrismaClient {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    return new PrismaClient({
      log: ["error"],
    });
  }
  const adapter = new PrismaNeon({ connectionString });
  return new PrismaClient({
    adapter,
    log: ["error"],
  });
}

const getRequestScopedWorkerPrismaClient = cache(() => createWorkerPrismaClient());

function createNodePrismaClient(): PrismaClient {
  const dbUrl = process.env.DATABASE_URL || "";
  if (
    process.env.VEYRA_TEST_NEON_FETCH === "1" &&
    !process.env.VERCEL &&
    !dbUrl.includes("ep-green-tree-b50u9l0u")
  ) {
    neonConfig.poolQueryViaFetch = true;
    return createWorkerPrismaClient();
  }
  const url = getDatabaseUrl();
  return new PrismaClient({
    datasources: url ? { db: { url } } : undefined,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const nodePrismaClient: PrismaClient | undefined = isCloudflareWorkersRuntime()
  ? undefined
  : globalForPrisma.prisma ?? createNodePrismaClient();

if (!isCloudflareWorkersRuntime() && process.env.NODE_ENV !== "production" && nodePrismaClient) {
  globalForPrisma.prisma = nodePrismaClient;
}

/**
 * Runtime-adaptive Prisma Client:
 * - In Cloudflare Workers (`workerd`), reuses one request-scoped instance across RSC/Server queries
 *   with `neonConfig.poolQueryViaFetch = true` (zero per-query WebSocket setup for reads/writes)
 *   without holding WebSockets across isolated Worker requests.
 * - In Node.js / Vercel / local tests, reuses standard PostgreSQL connection pooling.
 */
export const db: PrismaClient = isCloudflareWorkersRuntime()
  ? (new Proxy({} as PrismaClient, {
      get(_target, prop) {
        const client = getRequestScopedWorkerPrismaClient();
        const value = Reflect.get(client, prop);
        return typeof value === "function" ? value.bind(client) : value;
      },
    }) as PrismaClient)
  : (nodePrismaClient as PrismaClient);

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

  // Veyrai Jobs & Career Ecosystem Tables
  `CREATE TABLE IF NOT EXISTS "Company" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logoUrl" TEXT,
    "websiteUrl" TEXT,
    "careersUrl" TEXT,
    "description" TEXT,
    "headquarters" TEXT,
    "industry" TEXT DEFAULT 'Technology',
    "size" TEXT DEFAULT '1,000+ employees',
    "verified" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Company_slug_key" ON "Company"("slug")`,
  `CREATE INDEX IF NOT EXISTS "Company_name_idx" ON "Company"("name")`,
  `CREATE TABLE IF NOT EXISTS "JobCategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "JobCategory_slug_key" ON "JobCategory"("slug")`,
  `CREATE TABLE IF NOT EXISTS "Job" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "location" TEXT NOT NULL DEFAULT 'Bengaluru, India',
    "workMode" TEXT NOT NULL DEFAULT 'ONSITE',
    "employmentType" TEXT NOT NULL DEFAULT 'FULL_TIME',
    "experienceLevel" TEXT NOT NULL DEFAULT 'FRESHER',
    "experienceRequirement" TEXT,
    "educationRequirement" TEXT,
    "graduationYear" TEXT,
    "salaryRange" TEXT,
    "salaryCurrency" TEXT NOT NULL DEFAULT 'INR',
    "openingsCount" INTEGER,
    "aboutRole" TEXT NOT NULL,
    "aboutCompany" TEXT,
    "responsibilities" TEXT NOT NULL DEFAULT '[]',
    "requiredQualifications" TEXT NOT NULL DEFAULT '[]',
    "preferredQualifications" TEXT NOT NULL DEFAULT '[]',
    "requiredSkills" TEXT NOT NULL DEFAULT '[]',
    "toolsAndTechnologies" TEXT NOT NULL DEFAULT '[]',
    "benefits" TEXT NOT NULL DEFAULT '[]',
    "applicationType" TEXT NOT NULL DEFAULT 'EXTERNAL',
    "applicationUrl" TEXT,
    "applicationInstructions" TEXT,
    "applicationDeadline" TIMESTAMP(3),
    "originalSource" TEXT NOT NULL DEFAULT 'Official Company Career Portal',
    "lastVerifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "applyClickCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Job_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Job_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "JobCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Job_slug_key" ON "Job"("slug")`,
  `CREATE INDEX IF NOT EXISTS "Job_status_createdAt_idx" ON "Job"("status", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "Job_categoryId_idx" ON "Job"("categoryId")`,
  `CREATE INDEX IF NOT EXISTS "Job_companyId_idx" ON "Job"("companyId")`,
  `CREATE INDEX IF NOT EXISTS "Job_workMode_idx" ON "Job"("workMode")`,
  `CREATE INDEX IF NOT EXISTS "Job_employmentType_idx" ON "Job"("employmentType")`,
  `CREATE INDEX IF NOT EXISTS "Job_experienceLevel_idx" ON "Job"("experienceLevel")`,
  `CREATE INDEX IF NOT EXISTS "Job_featured_idx" ON "Job"("featured")`,
  `CREATE TABLE IF NOT EXISTS "SavedJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SavedJob_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SavedJob_userId_jobId_key" ON "SavedJob"("userId", "jobId")`,
  `CREATE INDEX IF NOT EXISTS "SavedJob_userId_idx" ON "SavedJob"("userId")`,
  `CREATE INDEX IF NOT EXISTS "SavedJob_jobId_idx" ON "SavedJob"("jobId")`,
  `CREATE TABLE IF NOT EXISTS "JobApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'EXTERNAL_TRACKED',
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "notes" TEXT,
    "resumeUrl" TEXT,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobApplication_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "JobApplication_userId_jobId_key" ON "JobApplication"("userId", "jobId")`,
  `CREATE INDEX IF NOT EXISTS "JobApplication_userId_status_idx" ON "JobApplication"("userId", "status")`,
  `CREATE INDEX IF NOT EXISTS "JobApplication_jobId_idx" ON "JobApplication"("jobId")`,
  `CREATE TABLE IF NOT EXISTS "JobView" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "userId" TEXT,
    "anonymousVisitorId" TEXT,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobView_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "JobView_jobId_viewedAt_idx" ON "JobView"("jobId", "viewedAt")`,
  `CREATE INDEX IF NOT EXISTS "JobView_anonymousVisitorId_idx" ON "JobView"("anonymousVisitorId")`,
  `CREATE TABLE IF NOT EXISTS "JobReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "userId" TEXT,
    "reporterEmail" TEXT,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobReport_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "JobReport_jobId_status_idx" ON "JobReport"("jobId", "status")`,
  `CREATE TABLE IF NOT EXISTS "JobSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "submitterName" TEXT NOT NULL,
    "submitterEmail" TEXT NOT NULL,
    "submitterRole" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "jobCategory" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "workMode" TEXT NOT NULL DEFAULT 'ONSITE',
    "employmentType" TEXT NOT NULL DEFAULT 'FULL_TIME',
    "experience" TEXT NOT NULL DEFAULT 'Fresher',
    "salary" TEXT,
    "applicationUrl" TEXT NOT NULL,
    "jobDescription" TEXT NOT NULL,
    "skills" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "JobSubmission_status_createdAt_idx" ON "JobSubmission"("status", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "JobSubmission_submitterEmail_idx" ON "JobSubmission"("submitterEmail")`,
  `CREATE TABLE IF NOT EXISTS "ReferralMilestoneConfig" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "milestoneCount" INTEGER NOT NULL,
    "rewardCredits" INTEGER NOT NULL,
    "rewardTitle" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ReferralMilestoneConfig_milestoneCount_key" ON "ReferralMilestoneConfig"("milestoneCount")`,

  // Referral Welcome Campaign & Reward Transaction Audit Tables
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "referralCode" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "User_referralCode_key" ON "User"("referralCode")`,
  `CREATE TABLE IF NOT EXISTS "ReferralCampaignConfig" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'DEFAULT',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "welcomeRewardCredits" INTEGER NOT NULL DEFAULT 1,
    "referrerRewardCredits" INTEGER NOT NULL DEFAULT 1,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "maxRewardedReferrals" INTEGER,
    "attributionWindowDays" INTEGER NOT NULL DEFAULT 90,
    "allowExistingAccountClaim" BOOLEAN NOT NULL DEFAULT false,
    "requireEmailVerification" BOOLEAN NOT NULL DEFAULT false,
    "suspiciousRiskThreshold" INTEGER NOT NULL DEFAULT 70,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "ReferralRewardTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referrerUserId" TEXT,
    "referredUserId" TEXT NOT NULL,
    "referralCode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "welcomeCreditsGranted" INTEGER NOT NULL DEFAULT 1,
    "referrerCreditsGranted" INTEGER NOT NULL DEFAULT 1,
    "referredEntitlementId" TEXT,
    "referrerEntitlementId" TEXT,
    "riskScore" INTEGER NOT NULL DEFAULT 0,
    "riskFlags" TEXT NOT NULL DEFAULT '[]',
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),
    "reversalReason" TEXT,
    "reversedByAdmin" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReferralRewardTransaction_referrerUserId_fkey" FOREIGN KEY ("referrerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReferralRewardTransaction_referredUserId_fkey" FOREIGN KEY ("referredUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ReferralRewardTransaction_referredUserId_key" ON "ReferralRewardTransaction"("referredUserId")`,
  `CREATE INDEX IF NOT EXISTS "ReferralRewardTransaction_referrerUserId_idx" ON "ReferralRewardTransaction"("referrerUserId")`,
  `CREATE INDEX IF NOT EXISTS "ReferralRewardTransaction_status_idx" ON "ReferralRewardTransaction"("status")`,
  `CREATE INDEX IF NOT EXISTS "ReferralRewardTransaction_referralCode_idx" ON "ReferralRewardTransaction"("referralCode")`,
  `CREATE INDEX IF NOT EXISTS "ReferralRewardTransaction_createdAt_idx" ON "ReferralRewardTransaction"("createdAt")`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "hasReferral" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "referralNote" TEXT`,
  `CREATE INDEX IF NOT EXISTS "Job_hasReferral_idx" ON "Job"("hasReferral")`,
  `ALTER TABLE "JobSubmission" ADD COLUMN IF NOT EXISTS "hasReferral" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "JobSubmission" ADD COLUMN IF NOT EXISTS "referralNote" TEXT`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoSourceUrl" TEXT`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoSourceType" TEXT`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "domain" TEXT`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoStatus" TEXT DEFAULT 'DISCOVERED'`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoLastFetchedAt" TIMESTAMP(3)`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoVerifiedAt" TIMESTAMP(3)`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoIsManuallyManaged" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "linkedinUrl" TEXT`,
  `CREATE INDEX IF NOT EXISTS "Company_domain_idx" ON "Company"("domain")`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "categories" TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "applicationEmail" TEXT`,
  `CREATE TABLE IF NOT EXISTS "EmailCampaign" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "campaignKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "totalMembers" INTEGER NOT NULL DEFAULT 0,
    "eligibleCount" INTEGER NOT NULL DEFAULT 0,
    "suppressedCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "openedCount" INTEGER NOT NULL DEFAULT 0,
    "referralClicks" INTEGER NOT NULL DEFAULT 0,
    "jobsClicks" INTEGER NOT NULL DEFAULT 0,
    "partnerClicks" INTEGER NOT NULL DEFAULT 0,
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EmailCampaign_campaignKey_key" ON "EmailCampaign"("campaignKey")`,
  `CREATE INDEX IF NOT EXISTS "EmailCampaign_status_idx" ON "EmailCampaign"("status")`,
  `CREATE TABLE IF NOT EXISTS "EmailCampaignMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "campaignId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "recipientName" TEXT,
    "resendMessageId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmailCampaignMessage_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmailCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EmailCampaignMessage_campaignId_userId_key" ON "EmailCampaignMessage"("campaignId", "userId")`,
  `CREATE INDEX IF NOT EXISTS "EmailCampaignMessage_campaignId_status_idx" ON "EmailCampaignMessage"("campaignId", "status")`,
  `CREATE INDEX IF NOT EXISTS "EmailCampaignMessage_recipientEmail_idx" ON "EmailCampaignMessage"("recipientEmail")`,
  `CREATE TABLE IF NOT EXISTS "EmailUnsubscribe" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "reason" TEXT,
    "campaign" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "EmailUnsubscribe_email_key" ON "EmailUnsubscribe"("email")`,

  // Job Redirects & 410 Tombstones
  `CREATE TABLE IF NOT EXISTS "JobSlugRedirect" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fromSlug" TEXT NOT NULL,
    "toSlug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "JobSlugRedirect_fromSlug_key" ON "JobSlugRedirect"("fromSlug")`,
  `CREATE INDEX IF NOT EXISTS "JobSlugRedirect_fromSlug_idx" ON "JobSlugRedirect"("fromSlug")`,
  `CREATE TABLE IF NOT EXISTS "DeletedJobSlug" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT 'PERMANENTLY_REMOVED',
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "DeletedJobSlug_slug_key" ON "DeletedJobSlug"("slug")`,
  `CREATE INDEX IF NOT EXISTS "DeletedJobSlug_slug_idx" ON "DeletedJobSlug"("slug")`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3)`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "deletedBy" TEXT`,
  `CREATE INDEX IF NOT EXISTS "Job_deletedAt_idx" ON "Job"("deletedAt")`,
  `CREATE INDEX IF NOT EXISTS "Job_status_deletedAt_idx" ON "Job"("status", "deletedAt")`,

  // Premium Internal Employee Referral Pass Requests
  `CREATE TABLE IF NOT EXISTS "ReferralPassRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "jobId" TEXT,
    "companyName" TEXT NOT NULL,
    "targetRole" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "experienceLevel" TEXT NOT NULL,
    "resumeUrl" TEXT NOT NULL,
    "portfolioUrl" TEXT,
    "skills" TEXT NOT NULL DEFAULT '[]',
    "additionalNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "adminNotes" TEXT,
    "qualifyingOrderId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReferralPassRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReferralPassRequest_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ReferralPassRequest_userId_status_idx" ON "ReferralPassRequest"("userId", "status")`,
  `CREATE INDEX IF NOT EXISTS "ReferralPassRequest_status_idx" ON "ReferralPassRequest"("status")`,
  `CREATE INDEX IF NOT EXISTS "ReferralPassRequest_jobId_idx" ON "ReferralPassRequest"("jobId")`,
  `ALTER TABLE "ReferralPassRequest" ADD COLUMN IF NOT EXISTS "grantedViaOffer" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "ReferralPassRequest" ADD COLUMN IF NOT EXISTS "campaignName" TEXT`,
  `ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "logoBackground" TEXT NOT NULL DEFAULT 'LIGHT'`,
  `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoBackground" TEXT DEFAULT 'LIGHT'`,

  // Founder's Launch Offer Configuration
  `CREATE TABLE IF NOT EXISTS "LaunchOfferConfig" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'FOUNDER_LAUNCH_OFFER',
    "campaignName" TEXT NOT NULL DEFAULT 'VEYRAI FOUNDER''S LAUNCH OFFER',
    "primaryHeadline" TEXT NOT NULL DEFAULT 'Your Next Opportunity Shouldn''t Come With a Price Tag.',
    "supportingMessage" TEXT NOT NULL DEFAULT 'We''re building Veyrai to make career opportunities more accessible. As part of our early launch, explore eligible referral opportunities without paying referral access fees.',
    "badgeText" TEXT NOT NULL DEFAULT '100% FREE — LAUNCH OFFER',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "applyToAll" BOOLEAN NOT NULL DEFAULT true,
    "excludedJobIds" TEXT NOT NULL DEFAULT '[]',
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "claimsCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,

  // VEYRAI FOUNDING ACCESS — 8 MONTHS FREE Configuration & Grants
  `CREATE TABLE IF NOT EXISTS "FoundingAccessConfig" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'FOUNDING_ACCESS_8M',
    "offerName" TEXT NOT NULL DEFAULT 'VEYRAI FOUNDING ACCESS — 8 MONTHS FREE',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "freeMonthsDuration" INTEGER NOT NULL DEFAULT 8,
    "maxFoundingAccounts" INTEGER NOT NULL DEFAULT 500,
    "eligibleAccountTypes" TEXT NOT NULL DEFAULT 'CANDIDATE,EMPLOYER',
    "candidateFairUseMonthlyCap" INTEGER NOT NULL DEFAULT 12,
    "employerPilotCap" INTEGER NOT NULL DEFAULT 25,
    "requireEmailVerification" BOOLEAN NOT NULL DEFAULT true,
    "oneGrantPerDevice" BOOLEAN NOT NULL DEFAULT true,
    "notifyBeforeExpiryDays" INTEGER NOT NULL DEFAULT 14,
    "offerStartsAt" TIMESTAMP(3),
    "offerClosesAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "FoundingAccessGrant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL UNIQUE,
    "accountType" TEXT NOT NULL DEFAULT 'CANDIDATE',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "paymentCardRequired" BOOLEAN NOT NULL DEFAULT false,
    "explicitRenewalConsent" BOOLEAN NOT NULL DEFAULT false,
    "monthlyFairUseCap" INTEGER NOT NULL DEFAULT 12,
    "totalInterviewsUsed" INTEGER NOT NULL DEFAULT 0,
    "expiryNotificationSentAt" TIMESTAMP(3),
    "upgradedPlan" TEXT,
    "upgradedAt" TIMESTAMP(3),
    "deviceInstallationId" TEXT,
    "subscriptionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FoundingAccessGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "FoundingAccessGrant_status_idx" ON "FoundingAccessGrant"("status")`,
  `CREATE INDEX IF NOT EXISTS "FoundingAccessGrant_expiresAt_idx" ON "FoundingAccessGrant"("expiresAt")`,

  // Database Integrity & Test Account Quarantine Registry
  `CREATE TABLE IF NOT EXISTS "AccountClassificationRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL UNIQUE,
    "classification" TEXT NOT NULL DEFAULT 'NEEDS_MANUAL_REVIEW',
    "confidenceScore" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "reasons" TEXT NOT NULL DEFAULT '[]',
    "excludedFromAnalytics" BOOLEAN NOT NULL DEFAULT false,
    "quarantined" BOOLEAN NOT NULL DEFAULT false,
    "reviewedByAdminEmail" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "cleanupBatchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountClassificationRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "AccountClassificationRecord_classification_idx" ON "AccountClassificationRecord"("classification")`,
  `CREATE INDEX IF NOT EXISTS "AccountClassificationRecord_excluded_idx" ON "AccountClassificationRecord"("excludedFromAnalytics")`,

  // Auditable Recoverable Cleanup & Rollback Batches
  `CREATE TABLE IF NOT EXISTS "DatabaseCleanupBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "initiatedByEmail" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "affectedUserIds" TEXT NOT NULL DEFAULT '[]',
    "backupSnapshot" TEXT NOT NULL DEFAULT '{}',
    "notes" TEXT NOT NULL DEFAULT '',
    "rolledBackAt" TIMESTAMP(3),
    "rolledBackByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,

  // AI Evaluation Audit & Founder Evaluation Quality Telemetry (Part 11)
  `CREATE TABLE IF NOT EXISTS "AIEvaluationAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "interviewId" TEXT NOT NULL,
    "evaluationVersion" TEXT NOT NULL,
    "evaluationSource" TEXT NOT NULL,
    "evaluationStatus" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "overallScore" DOUBLE PRECISION,
    "evidenceCoveragePct" INTEGER NOT NULL DEFAULT 0,
    "scoreConfidence" TEXT NOT NULL DEFAULT 'LOW',
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "validationPassed" BOOLEAN NOT NULL DEFAULT true,
    "validationIssues" TEXT NOT NULL DEFAULT '[]',
    "secondPassRun" BOOLEAN NOT NULL DEFAULT false,
    "fallbackReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "AIEvaluationAuditLog_interviewId_idx" ON "AIEvaluationAuditLog"("interviewId")`,
  `CREATE INDEX IF NOT EXISTS "AIEvaluationAuditLog_createdAt_idx" ON "AIEvaluationAuditLog"("createdAt")`,
];

/**
 * Schema synchronization for database extensions
 * Runs only when explicitly requested (e.g. during migrations) to avoid
 * saturating connection pools during normal runtime and serverless requests.
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (
    process.env.SKIP_DB_ENSURE_SCHEMA === "true" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build"
  ) return;

  const g = globalForPrisma as typeof globalForPrisma & {
    ensureSchemaPromise?: Promise<void>;
  };

  if (g.hasEnsuredSchema) return;
  if (g.ensureSchemaPromise) return g.ensureSchemaPromise;

  g.ensureSchemaPromise = (async () => {
    try {
      await db.$connect();
      for (const statement of DDL_STATEMENTS) {
        try {
          await db.$executeRawUnsafe(statement);
        } catch (stmtErr: any) {
          if (!stmtErr?.message?.includes("already exists")) {
            // Benign notice
          }
        }
      }

      // Guarantee founder privileges for dilip.madagari@gmail.com
      await db.user.updateMany({
        where: { email: "dilip.madagari@gmail.com" },
        data: { role: "ADMIN", trustState: "EMAIL_VERIFIED" },
      }).catch(() => {});

      // Guarantee co-founder privileges for sudhavalli.ommurali@gmail.com
      await db.user.updateMany({
        where: { email: "sudhavalli.ommurali@gmail.com" },
        data: { role: "COFOUNDER", trustState: "EMAIL_VERIFIED" },
      }).catch(() => {});

      g.hasEnsuredSchema = true;
    } catch (err: any) {
      g.ensureSchemaPromise = undefined;
      console.warn("[DB Schema Sync]:", err?.message);
    }
  })();

  return g.ensureSchemaPromise;
}

// Only auto-run runtime DDL sync when explicitly enabled via ENABLE_RUNTIME_DB_SYNC=true.
// Running ~35 DDL statements on every serverless cold start saturates Neon and burns Vercel Fluid CPU.
if (
  process.env.ENABLE_RUNTIME_DB_SYNC === "true" &&
  process.env.SKIP_DB_ENSURE_SCHEMA !== "true" &&
  process.env.NEXT_PHASE !== "phase-production-build"
) {
  ensureDatabaseSchema().catch(() => {});
}
