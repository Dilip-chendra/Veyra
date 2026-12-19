-- Veyrai Universal Partner Studio Additive Migration (2026-12-19)
-- Strictly additive & non-destructive: preserves all existing users, passwords, interviews, jobs, payments, and organizations.

ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "partnerTier" TEXT NOT NULL DEFAULT 'STANDARD';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "commercialModel" TEXT NOT NULL DEFAULT 'MODEL_C_SEAT_SUBSCRIPTION';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "pilotStatus" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "pilotEndsAt" TIMESTAMPTZ;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "lifecycleReason" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "privacyRetentionDays" INTEGER NOT NULL DEFAULT 365;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "configTemplateKey" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "partnerConfigJson" TEXT NOT NULL DEFAULT '{}';

ALTER TABLE "PartnerApiKey" ADD COLUMN IF NOT EXISTS "environment" TEXT NOT NULL DEFAULT 'LIVE';

CREATE TABLE IF NOT EXISTS "PartnerConfigTemplate" (
  "id" TEXT PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "isBuiltIn" BOOLEAN NOT NULL DEFAULT FALSE,
  "description" TEXT NOT NULL DEFAULT '',
  "configJson" TEXT NOT NULL DEFAULT '{}',
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "AssessmentTemplate" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "roleTitle" TEXT NOT NULL DEFAULT 'Software Engineer',
  "category" TEXT NOT NULL DEFAULT 'TECHNICAL_INTERVIEW',
  "mode" TEXT NOT NULL DEFAULT 'MIXED',
  "difficulty" TEXT NOT NULL DEFAULT 'MID_LEVEL',
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "passingThreshold" INTEGER NOT NULL DEFAULT 65,
  "rubricJson" TEXT NOT NULL DEFAULT '{}',
  "questionsJson" TEXT NOT NULL DEFAULT '[]',
  "codingChallengesJson" TEXT NOT NULL DEFAULT '[]',
  "systemDesignPromptJson" TEXT NOT NULL DEFAULT '{}',
  "proctoringMode" TEXT NOT NULL DEFAULT 'STANDARD',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "isPublicPortalListed" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("orgId", "slug")
);

CREATE INDEX IF NOT EXISTS "AssessmentTemplate_org_status_idx"
  ON "AssessmentTemplate"("orgId", "status");

CREATE TABLE IF NOT EXISTS "PartnerCohort" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "description" TEXT,
  "assessmentTemplateId" TEXT REFERENCES "AssessmentTemplate"("id") ON DELETE SET NULL,
  "startsAt" TIMESTAMPTZ,
  "endsAt" TIMESTAMPTZ,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "learnerCount" INTEGER NOT NULL DEFAULT 0,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("orgId", "code")
);

CREATE INDEX IF NOT EXISTS "PartnerCohort_org_status_idx"
  ON "PartnerCohort"("orgId", "status");

CREATE TABLE IF NOT EXISTS "PartnerAssessmentSession" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "assessmentTemplateId" TEXT REFERENCES "AssessmentTemplate"("id") ON DELETE SET NULL,
  "cohortId" TEXT REFERENCES "PartnerCohort"("id") ON DELETE SET NULL,
  "learnerEmail" TEXT NOT NULL,
  "learnerName" TEXT,
  "userId" TEXT,
  "interviewId" TEXT,
  "externalLearnerId" TEXT,
  "externalReferenceId" TEXT,
  "callbackUrl" TEXT,
  "launchTokenHash" TEXT UNIQUE,
  "launchExpiresAt" TIMESTAMPTZ,
  "launchConsumedAt" TIMESTAMPTZ,
  "status" TEXT NOT NULL DEFAULT 'INVITED',
  "score" DOUBLE PRECISION,
  "gradeLabel" TEXT,
  "metadataJson" TEXT NOT NULL DEFAULT '{}',
  "completedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "PartnerAssessmentSession_org_created_idx"
  ON "PartnerAssessmentSession"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "PartnerAssessmentSession_org_extref_idx"
  ON "PartnerAssessmentSession"("orgId", "externalReferenceId");
CREATE INDEX IF NOT EXISTS "PartnerAssessmentSession_org_learner_idx"
  ON "PartnerAssessmentSession"("orgId", "learnerEmail");

CREATE TABLE IF NOT EXISTS "PartnerWebhookEndpoint" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "environment" TEXT NOT NULL DEFAULT 'LIVE',
  "url" TEXT NOT NULL,
  "eventsJson" TEXT NOT NULL DEFAULT '["assessment.completed","assessment.launched","learner.onboarded"]',
  "secretHash" TEXT NOT NULL,
  "encryptedSecret" TEXT,
  "secretHint" TEXT NOT NULL DEFAULT 'whsec_****',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "failureCount" INTEGER NOT NULL DEFAULT 0,
  "lastDeliveredAt" TIMESTAMPTZ,
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "PartnerWebhookEndpoint_org_status_idx"
  ON "PartnerWebhookEndpoint"("orgId", "status");

CREATE TABLE IF NOT EXISTS "PartnerWebhookDelivery" (
  "id" TEXT PRIMARY KEY,
  "endpointId" TEXT NOT NULL REFERENCES "PartnerWebhookEndpoint"("id") ON DELETE CASCADE,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "eventType" TEXT NOT NULL,
  "eventId" TEXT NOT NULL UNIQUE,
  "payloadJson" TEXT NOT NULL,
  "signatureHeader" TEXT NOT NULL,
  "httpStatus" INTEGER,
  "attemptCount" INTEGER NOT NULL DEFAULT 1,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "responseSnippet" TEXT,
  "nextRetryAt" TIMESTAMPTZ,
  "deliveredAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "PartnerWebhookDelivery_org_created_idx"
  ON "PartnerWebhookDelivery"("orgId", "createdAt");

CREATE TABLE IF NOT EXISTS "PartnerOnboardingImport" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "cohortId" TEXT REFERENCES "PartnerCohort"("id") ON DELETE SET NULL,
  "idempotencyKey" TEXT,
  "filename" TEXT NOT NULL DEFAULT 'learners.csv',
  "totalRows" INTEGER NOT NULL DEFAULT 0,
  "validRows" INTEGER NOT NULL DEFAULT 0,
  "duplicateRows" INTEGER NOT NULL DEFAULT 0,
  "invalidRows" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "summaryJson" TEXT NOT NULL DEFAULT '{}',
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("orgId", "idempotencyKey")
);

CREATE TABLE IF NOT EXISTS "OrganizationProvisioningBlueprint" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL UNIQUE REFERENCES "Organization"("id") ON DELETE CASCADE,
  "requestId" TEXT,
  "templateKey" TEXT,
  "wizardStateJson" TEXT NOT NULL DEFAULT '{}',
  "commercialAgreementJson" TEXT NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'PROVISIONED',
  "provisionedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PartnerEmailDraftTemplate" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT REFERENCES "Organization"("id") ON DELETE CASCADE,
  "leadId" TEXT,
  "templateKey" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "bodyMarkdown" TEXT NOT NULL,
  "stage" TEXT NOT NULL DEFAULT 'ONBOARDING',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "PartnerEmailDraftTemplate_org_stage_idx"
  ON "PartnerEmailDraftTemplate"("orgId", "stage");

ALTER TABLE "PartnerWebhookEndpoint" ADD COLUMN IF NOT EXISTS "encryptedSecret" TEXT;
