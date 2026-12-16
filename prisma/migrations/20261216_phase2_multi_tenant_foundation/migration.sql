-- Phase 2: Multi-Tenant Foundation (Additive & Backwards-Compatible)
-- Zero destructive column drops. Safe to execute on existing Neon PostgreSQL database after founder review.

-- 1. Extend existing Organization table additively
ALTER TABLE "Organization"
  ADD COLUMN IF NOT EXISTS "organizationType" TEXT NOT NULL DEFAULT 'BUSINESS_COMPANY',
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "displayName" TEXT,
  ADD COLUMN IF NOT EXISTS "logoUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "primaryColor" TEXT,
  ADD COLUMN IF NOT EXISTS "secondaryColor" TEXT,
  ADD COLUMN IF NOT EXISTS "aiInterviewerName" TEXT,
  ADD COLUMN IF NOT EXISTS "enabledFeaturesJson" TEXT NOT NULL DEFAULT '["VOICE_INTERVIEWS","LIVE_CODING","SYSTEM_DESIGN","SCORE_REPORTS"]',
  ADD COLUMN IF NOT EXISTS "monthlyInterviewLimit" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS "approvedByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);

-- 2. Multi-organization membership table (allows one user in multiple organizations)
CREATE TABLE IF NOT EXISTS "OrganizationMember" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orgRole" TEXT NOT NULL DEFAULT 'STUDENT_CANDIDATE',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "invitedByUserId" TEXT,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrganizationMember_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OrganizationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationMember_orgId_userId_key" ON "OrganizationMember"("orgId", "userId");
CREATE INDEX IF NOT EXISTS "OrganizationMember_userId_status_idx" ON "OrganizationMember"("userId", "status");
CREATE INDEX IF NOT EXISTS "OrganizationMember_orgId_orgRole_idx" ON "OrganizationMember"("orgId", "orgRole");

-- 3. Secure SHA-256 token-hashed organization invitations
CREATE TABLE IF NOT EXISTS "OrganizationInvitation" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "orgRole" TEXT NOT NULL DEFAULT 'STUDENT_CANDIDATE',
  "tokenHash" TEXT NOT NULL,
  "invitedByUserId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "acceptedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationInvitation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrganizationInvitation_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OrganizationInvitation_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationInvitation_tokenHash_key" ON "OrganizationInvitation"("tokenHash");
CREATE INDEX IF NOT EXISTS "OrganizationInvitation_orgId_email_idx" ON "OrganizationInvitation"("orgId", "email");
CREATE INDEX IF NOT EXISTS "OrganizationInvitation_orgId_expiresAt_idx" ON "OrganizationInvitation"("orgId", "expiresAt");

-- 4. Commercial onboarding & founder approval queue (idempotent provisioning)
CREATE TABLE IF NOT EXISTS "OrganizationRequest" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "applicantUserId" TEXT,
  "requesterName" TEXT NOT NULL,
  "requesterEmail" TEXT NOT NULL,
  "organizationName" TEXT NOT NULL,
  "organizationType" TEXT NOT NULL DEFAULT 'BUSINESS_COMPANY',
  "teamSize" TEXT,
  "message" TEXT,
  "requestedSlug" TEXT,
  "requestedBrandJson" TEXT NOT NULL DEFAULT '{}',
  "requestedFeaturesJson" TEXT NOT NULL DEFAULT '["VOICE_INTERVIEWS","LIVE_CODING","SYSTEM_DESIGN","SCORE_REPORTS"]',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "provisionedOrgId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrganizationRequest_applicantUserId_fkey" FOREIGN KEY ("applicantUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "OrganizationRequest_provisionedOrgId_fkey" FOREIGN KEY ("provisionedOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationRequest_idempotencyKey_key" ON "OrganizationRequest"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationRequest_provisionedOrgId_key" ON "OrganizationRequest"("provisionedOrgId");
CREATE INDEX IF NOT EXISTS "OrganizationRequest_status_createdAt_idx" ON "OrganizationRequest"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "OrganizationRequest_requesterEmail_idx" ON "OrganizationRequest"("requesterEmail");

-- 5. Monthly organization usage & quota counters
CREATE TABLE IF NOT EXISTS "OrganizationUsageMonthly" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "monthKey" TEXT NOT NULL,
  "interviewsCreated" INTEGER NOT NULL DEFAULT 0,
  "interviewsCompleted" INTEGER NOT NULL DEFAULT 0,
  "activeMembersCount" INTEGER NOT NULL DEFAULT 0,
  "voiceSeconds" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationUsageMonthly_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrganizationUsageMonthly_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationUsageMonthly_orgId_monthKey_key" ON "OrganizationUsageMonthly"("orgId", "monthKey");
CREATE INDEX IF NOT EXISTS "OrganizationUsageMonthly_monthKey_idx" ON "OrganizationUsageMonthly"("monthKey");

-- 6. Commercial billing agreements abstraction (Manual, Razorpay INR, Future Dodo Payments placeholder)
CREATE TABLE IF NOT EXISTS "BillingAgreement" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'MANUAL_AGREEMENT',
  "billingMode" TEXT NOT NULL DEFAULT 'MANUAL_INVOICE',
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "contractAmountMinor" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "externalCustomerId" TEXT,
  "notes" TEXT,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingAgreement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BillingAgreement_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "BillingAgreement_orgId_status_idx" ON "BillingAgreement"("orgId", "status");

-- 7. Safe additive backfill of existing single-org Users into OrganizationMember (run manually after approval)
INSERT INTO "OrganizationMember" ("id", "orgId", "userId", "orgRole", "status", "joinedAt", "createdAt", "updatedAt")
SELECT
  CONCAT('mem_', u."id"),
  u."orgId",
  u."id",
  CASE
    WHEN u."role" = 'EMPLOYER' THEN 'ORG_OWNER'
    WHEN u."role" = 'ADMIN' THEN 'ORG_ADMIN'
    ELSE 'STUDENT_CANDIDATE'
  END,
  'ACTIVE',
  u."createdAt",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "User" u
WHERE u."orgId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "OrganizationMember" m WHERE m."orgId" = u."orgId" AND m."userId" = u."id"
  );
