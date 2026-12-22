-- Rollback script for 20261222_enterprise_white_label_saas
-- Safely removes newly added RLS policies, new tables, and additive columns without deleting existing records.

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM veyrai_tenant_runtime;
REVOKE USAGE ON SCHEMA public FROM veyrai_tenant_runtime;

DROP POLICY IF EXISTS "tenant_isolation_interview" ON "Interview";
ALTER TABLE "Interview" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "Interview" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_review_decision" ON "InterviewReviewDecision";
DROP POLICY IF EXISTS "tenant_isolation_partner_webhook" ON "PartnerWebhookEndpoint";
ALTER TABLE "PartnerWebhookEndpoint" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "PartnerWebhookEndpoint" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_partner_api_key" ON "PartnerApiKey";
ALTER TABLE "PartnerApiKey" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "PartnerApiKey" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_assessment_template" ON "AssessmentTemplate";
ALTER TABLE "AssessmentTemplate" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "AssessmentTemplate" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_partner_session" ON "PartnerAssessmentSession";
ALTER TABLE "PartnerAssessmentSession" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "PartnerAssessmentSession" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_partner_cohort" ON "PartnerCohort";
ALTER TABLE "PartnerCohort" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "PartnerCohort" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_billing_agreement" ON "BillingAgreement";
ALTER TABLE "BillingAgreement" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "BillingAgreement" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_org_usage" ON "OrganizationUsageMonthly";
ALTER TABLE "OrganizationUsageMonthly" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationUsageMonthly" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_org_invitation" ON "OrganizationInvitation";
ALTER TABLE "OrganizationInvitation" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationInvitation" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_org_member" ON "OrganizationMember";
ALTER TABLE "OrganizationMember" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "OrganizationMember" DISABLE ROW LEVEL SECURITY;

DROP TABLE IF EXISTS "InterviewReviewDecision";
DROP TABLE IF EXISTS "OrganizationByokCredential";
DROP TABLE IF EXISTS "OrganizationAuthHandoff";
DROP TABLE IF EXISTS "OrganizationAuditLog";
DROP TABLE IF EXISTS "OrganizationDomain";

ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "lastAlertLevel";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "storageBytesUsed";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "codingExecutionSeconds";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "codingExecutionsCount";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "ttsSeconds";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "sttSeconds";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "aiTokensTotal";
ALTER TABLE "OrganizationUsageMonthly" DROP COLUMN IF EXISTS "aiRequestsCount";

ALTER TABLE "OrganizationMember" DROP COLUMN IF EXISTS "accommodationsJson";
ALTER TABLE "OrganizationMember" DROP COLUMN IF EXISTS "rollNumber";
ALTER TABLE "OrganizationMember" DROP COLUMN IF EXISTS "cohortLabel";
ALTER TABLE "OrganizationMember" DROP COLUMN IF EXISTS "academicYear";
ALTER TABLE "OrganizationMember" DROP COLUMN IF EXISTS "department";

ALTER TABLE "Organization" DROP COLUMN IF EXISTS "lastQuotaAlertPct";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "storageLimitMb";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "concurrencyLimit";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "proctoringPolicyJson";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "aiConfigJson";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "enterprisePlanName";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "hostingMode";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "whiteLabelConfigJson";
