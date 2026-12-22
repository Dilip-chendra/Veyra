-- Veyrai Studio — Enterprise Multi-Tenant White-Label SaaS Migration (2026-12-22)
-- Strictly additive & idempotent. Preserves all existing B2C & B2B records.
-- Includes PgBouncer-safe FORCE ROW LEVEL SECURITY scoped cleanly to transaction GUC variables.

ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "whiteLabelConfigJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "hostingMode" TEXT NOT NULL DEFAULT 'SUBPATH';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "enterprisePlanName" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "aiConfigJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "proctoringPolicyJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "concurrencyLimit" INTEGER NOT NULL DEFAULT 25;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "storageLimitMb" INTEGER NOT NULL DEFAULT 512;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "lastQuotaAlertPct" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "OrganizationMember" ADD COLUMN IF NOT EXISTS "department" TEXT;
ALTER TABLE "OrganizationMember" ADD COLUMN IF NOT EXISTS "academicYear" TEXT;
ALTER TABLE "OrganizationMember" ADD COLUMN IF NOT EXISTS "cohortLabel" TEXT;
ALTER TABLE "OrganizationMember" ADD COLUMN IF NOT EXISTS "rollNumber" TEXT;
ALTER TABLE "OrganizationMember" ADD COLUMN IF NOT EXISTS "accommodationsJson" TEXT NOT NULL DEFAULT '{}';

ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "aiRequestsCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "aiTokensTotal" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "sttSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "ttsSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "codingExecutionsCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "codingExecutionSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "storageBytesUsed" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationUsageMonthly" ADD COLUMN IF NOT EXISTS "lastAlertLevel" TEXT NOT NULL DEFAULT 'OK';

CREATE TABLE IF NOT EXISTS "OrganizationDomain" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "hostname" TEXT NOT NULL UNIQUE,
  "domainType" TEXT NOT NULL DEFAULT 'CUSTOM_DOMAIN',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "verificationMethod" TEXT NOT NULL DEFAULT 'DNS_TXT_CNAME',
  "txtRecordName" TEXT NOT NULL,
  "txtRecordValue" TEXT NOT NULL,
  "cnameTarget" TEXT NOT NULL DEFAULT 'customers.veyrai.world',
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "sslStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "cloudflareHostnameId" TEXT,
  "lastCheckedAt" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "metadataJson" TEXT NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "OrganizationDomain_orgId_status_idx" ON "OrganizationDomain"("orgId", "status");
CREATE INDEX IF NOT EXISTS "OrganizationDomain_hostname_status_idx" ON "OrganizationDomain"("hostname", "status");

CREATE TABLE IF NOT EXISTS "OrganizationAuditLog" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "actorUserId" TEXT,
  "actorEmail" TEXT,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL DEFAULT 'ORGANIZATION',
  "targetId" TEXT,
  "summary" TEXT NOT NULL DEFAULT '',
  "detailsJson" TEXT NOT NULL DEFAULT '{}',
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "OrganizationAuditLog_orgId_createdAt_idx" ON "OrganizationAuditLog"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "OrganizationAuditLog_action_idx" ON "OrganizationAuditLog"("action");

CREATE TABLE IF NOT EXISTS "OrganizationAuthHandoff" (
  "id" TEXT PRIMARY KEY,
  "codeHash" TEXT NOT NULL UNIQUE,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "targetOrigin" TEXT NOT NULL,
  "returnPath" TEXT NOT NULL DEFAULT '/dashboard',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "OrganizationAuthHandoff_userId_createdAt_idx" ON "OrganizationAuthHandoff"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "OrganizationAuthHandoff_expiresAt_idx" ON "OrganizationAuthHandoff"("expiresAt");

CREATE TABLE IF NOT EXISTS "OrganizationByokCredential" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL,
  "encryptedKey" TEXT NOT NULL,
  "keyFingerprint" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationByokCredential_orgId_provider_key" ON "OrganizationByokCredential"("orgId", "provider");
CREATE INDEX IF NOT EXISTS "OrganizationByokCredential_orgId_status_idx" ON "OrganizationByokCredential"("orgId", "status");

CREATE TABLE IF NOT EXISTS "InterviewReviewDecision" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT,
  "interviewId" TEXT NOT NULL UNIQUE,
  "candidateUserId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
  "reviewerUserId" TEXT,
  "reviewerEmail" TEXT,
  "notes" TEXT NOT NULL DEFAULT '',
  "consentRecordedAt" TIMESTAMP(3),
  "retentionExpiresAt" TIMESTAMP(3),
  "accommodationApplied" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "InterviewReviewDecision_orgId_status_idx" ON "InterviewReviewDecision"("orgId", "status");
CREATE INDEX IF NOT EXISTS "InterviewReviewDecision_candidateUserId_idx" ON "InterviewReviewDecision"("candidateUserId");

-- PgBouncer-safe PostgreSQL Row Level Security (RLS)
-- Strictly enforced when transaction sets app.rls_enforced = 'true' (via SET LOCAL inside tx).
-- FORCE ROW LEVEL SECURITY + non-BYPASSRLS execution role ensures Neon's default neondb_owner
-- (which has rolbypassrls=true) enforces policies deterministically via SET LOCAL ROLE veyrai_tenant_runtime.

DO $veyrai_rls$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'veyrai_tenant_runtime') THEN
    CREATE ROLE veyrai_tenant_runtime NOLOGIN NOBYPASSRLS NOINHERIT;
  END IF;
  EXECUTE format('GRANT veyrai_tenant_runtime TO %I', current_user);
END
$veyrai_rls$;

GRANT USAGE ON SCHEMA public TO veyrai_tenant_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO veyrai_tenant_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO veyrai_tenant_runtime;

ALTER TABLE "OrganizationDomain" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationDomain" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_org_domain" ON "OrganizationDomain";
CREATE POLICY "tenant_isolation_org_domain" ON "OrganizationDomain"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "OrganizationAuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationAuditLog" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_org_audit" ON "OrganizationAuditLog";
CREATE POLICY "tenant_isolation_org_audit" ON "OrganizationAuditLog"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "OrganizationByokCredential" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationByokCredential" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_org_byok" ON "OrganizationByokCredential";
CREATE POLICY "tenant_isolation_org_byok" ON "OrganizationByokCredential"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "OrganizationMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationMember" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_org_member" ON "OrganizationMember";
CREATE POLICY "tenant_isolation_org_member" ON "OrganizationMember"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "OrganizationInvitation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationInvitation" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_org_invitation" ON "OrganizationInvitation";
CREATE POLICY "tenant_isolation_org_invitation" ON "OrganizationInvitation"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "OrganizationUsageMonthly" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationUsageMonthly" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_org_usage" ON "OrganizationUsageMonthly";
CREATE POLICY "tenant_isolation_org_usage" ON "OrganizationUsageMonthly"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "BillingAgreement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BillingAgreement" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_billing_agreement" ON "BillingAgreement";
CREATE POLICY "tenant_isolation_billing_agreement" ON "BillingAgreement"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "PartnerCohort" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PartnerCohort" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_partner_cohort" ON "PartnerCohort";
CREATE POLICY "tenant_isolation_partner_cohort" ON "PartnerCohort"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "PartnerAssessmentSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PartnerAssessmentSession" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_partner_session" ON "PartnerAssessmentSession";
CREATE POLICY "tenant_isolation_partner_session" ON "PartnerAssessmentSession"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "AssessmentTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssessmentTemplate" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_assessment_template" ON "AssessmentTemplate";
CREATE POLICY "tenant_isolation_assessment_template" ON "AssessmentTemplate"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" IS NULL
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "PartnerApiKey" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PartnerApiKey" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_partner_api_key" ON "PartnerApiKey";
CREATE POLICY "tenant_isolation_partner_api_key" ON "PartnerApiKey"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "PartnerWebhookEndpoint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PartnerWebhookEndpoint" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_partner_webhook" ON "PartnerWebhookEndpoint";
CREATE POLICY "tenant_isolation_partner_webhook" ON "PartnerWebhookEndpoint"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR "orgId" = NULLIF(current_setting('app.current_org_id', true), '')
  );

ALTER TABLE "InterviewReviewDecision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InterviewReviewDecision" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_review_decision" ON "InterviewReviewDecision";
CREATE POLICY "tenant_isolation_review_decision" ON "InterviewReviewDecision"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR ("orgId" IS NOT NULL AND "orgId" = NULLIF(current_setting('app.current_org_id', true), ''))
    OR ("orgId" IS NULL AND "candidateUserId" = NULLIF(current_setting('app.current_user_id', true), ''))
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR ("orgId" IS NOT NULL AND "orgId" = NULLIF(current_setting('app.current_org_id', true), ''))
  );

ALTER TABLE "Interview" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Interview" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_interview" ON "Interview";
CREATE POLICY "tenant_isolation_interview" ON "Interview"
  USING (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR ("orgId" IS NOT NULL AND "orgId" = NULLIF(current_setting('app.current_org_id', true), ''))
    OR ("orgId" IS NULL AND NULLIF(current_setting('app.current_org_id', true), '') IS NULL AND "userId" = NULLIF(current_setting('app.current_user_id', true), ''))
  )
  WITH CHECK (
    COALESCE(NULLIF(current_setting('app.rls_enforced', true), ''), 'false') <> 'true'
    OR COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true'
    OR ("orgId" IS NOT NULL AND "orgId" = NULLIF(current_setting('app.current_org_id', true), ''))
    OR ("orgId" IS NULL AND NULLIF(current_setting('app.current_org_id', true), '') IS NULL AND "userId" = NULLIF(current_setting('app.current_user_id', true), ''))
  );
