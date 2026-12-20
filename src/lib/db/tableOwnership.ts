/**
 * Veyrai Multi-Database Table Ownership & Project Registry
 *
 * Records the proposed domain projection inventory for every live PostgreSQL table.
 * All existing tables remain authoritatively owned by Core Primary until a
 * transaction-safe migration and reconciliation have been verified.
 *  - core_primary    (Project: misty-glade-00843390 / Veyra AI)
 *  - core_secondary  (Project: green-firefly-25912106 / Veyrai-Core-Secondary — controlled DR mirror)
 *  - assessments     (Project: noisy-lab-09330277 / Veyrai-Assessments)
 *  - analytics       (Project: long-dust-58480995 / Veyrai-Analytics)
 *  - staging         (Project: proud-glitter-19363674 / Veyrai-Staging — 3 isolated domain DBs)
 */

export type DatabaseDomain = "core_primary" | "core_secondary" | "assessments" | "analytics";

export type NeonProjectRegistryEntry = {
  domain: DatabaseDomain | "staging";
  orgId: string;
  projectId: string;
  projectName: string;
  regionId: string;
  branchName: string;
  pgVersion: number;
  purpose: string;
  writableInNormalOperation: boolean;
  envVarName: string;
  directEnvVarName: string;
};

export const NEON_ORG_ID = "org-broad-dream-83217245";

export const NEON_PROJECT_REGISTRY: readonly NeonProjectRegistryEntry[] = [
  {
    domain: "core_primary",
    orgId: NEON_ORG_ID,
    projectId: "misty-glade-00843390",
    projectName: "Veyra AI",
    regionId: "aws-us-east-2",
    branchName: "production",
    pgVersion: 18,
    purpose: "Authoritative Core Primary database: users, auth, sessions, orgs, payments, jobs, referrals, security.",
    writableInNormalOperation: true,
    envVarName: "CORE_PRIMARY_DATABASE_URL",
    directEnvVarName: "CORE_PRIMARY_DIRECT_URL",
  },
  {
    domain: "core_secondary",
    orgId: NEON_ORG_ID,
    projectId: "green-firefly-25912106",
    projectName: "Veyrai-Core-Secondary",
    regionId: "aws-us-east-2",
    branchName: "production",
    pgVersion: 18,
    purpose: "Controlled disaster recovery destination for Core Primary. Never accepts conflicting production writes.",
    writableInNormalOperation: false,
    envVarName: "CORE_SECONDARY_DATABASE_URL",
    directEnvVarName: "CORE_SECONDARY_DIRECT_URL",
  },
  {
    domain: "assessments",
    orgId: NEON_ORG_ID,
    projectId: "noisy-lab-09330277",
    projectName: "Veyrai-Assessments",
    regionId: "aws-us-east-2",
    branchName: "production",
    pgVersion: 18,
    purpose: "Dedicated assessment data domain: interviews, coding, system design, scorecards, Resume Intelligence, DELTA.",
    writableInNormalOperation: true,
    envVarName: "ASSESSMENTS_DATABASE_URL",
    directEnvVarName: "ASSESSMENTS_DIRECT_URL",
  },
  {
    domain: "analytics",
    orgId: NEON_ORG_ID,
    projectId: "long-dust-58480995",
    projectName: "Veyrai-Analytics",
    regionId: "aws-us-east-2",
    branchName: "production",
    pgVersion: 18,
    purpose: "Non-critical reporting & telemetry domain: site analytics, metric events, live rollups, job view counters.",
    writableInNormalOperation: true,
    envVarName: "ANALYTICS_DATABASE_URL",
    directEnvVarName: "ANALYTICS_DIRECT_URL",
  },
  {
    domain: "staging",
    orgId: NEON_ORG_ID,
    projectId: "proud-glitter-19363674",
    projectName: "Veyrai-Staging",
    regionId: "aws-us-east-2",
    branchName: "production",
    pgVersion: 18,
    purpose: "Completely isolated staging cluster hosting veyrai_staging_core, veyrai_staging_assessments, veyrai_staging_analytics.",
    writableInNormalOperation: true,
    envVarName: "STAGING_DATABASE_URL",
    directEnvVarName: "STAGING_DIRECT_URL",
  },
] as const;

export interface TableOwnershipMeta {
  table: string;
  domain: DatabaseDomain;
  sensitivity: "CRITICAL_PII" | "FINANCIAL" | "TENANT_AUTH" | "ASSESSMENT_PRIVATE" | "PUBLIC_CATALOG" | "AGGREGATED_ANALYTICS";
  purpose: string;
  migrationComplexity: "KEEP_IN_CORE" | "EXTRACT_WITH_USER_ORG_REF" | "ASYNC_AGGREGATE_EXPORT";
}

const CORE_TABLES: Array<[string, TableOwnershipMeta["sensitivity"], string]> = [
  ["User", "CRITICAL_PII", "Canonical user accounts and auth identities"],
  ["OAuthAccount", "CRITICAL_PII", "Google & Microsoft linked OAuth identities"],
  ["SessionRecord", "TENANT_AUTH", "Revocable Edge session JWT hash ledger"],
  ["VerifiedPhone", "CRITICAL_PII", "Phone verification records"],
  ["VerificationAttempt", "TENANT_AUTH", "6-digit Email OTP & recovery verification tokens"],
  ["IdentityRiskProfile", "TENANT_AUTH", "Anti-abuse and risk classification profile"],
  ["IdentityCluster", "TENANT_AUTH", "Linked free-trial abuse cluster graph"],
  ["IdentityClusterMember", "TENANT_AUTH", "Cluster membership index"],
  ["SecurityAppeal", "CRITICAL_PII", "Account recovery & appeal workflows"],
  ["BotChallengeRecord", "TENANT_AUTH", "Security challenge records"],
  ["DeviceInstance", "TENANT_AUTH", "Device fingerprint registry"],
  ["DeviceTrialRecord", "TENANT_AUTH", "One-trial-per-device fairness ledger"],
  ["RateLimitBucket", "TENANT_AUTH", "Edge API sliding-window rate limiter"],
  ["AbuseEvent", "TENANT_AUTH", "Security abuse detections"],
  ["PhoneIntelligenceRecord", "CRITICAL_PII", "Phone risk enrichment cache"],
  ["AccountClassificationRecord", "TENANT_AUTH", "Genuine vs synthetic/test classification"],
  ["DatabaseCleanupBatch", "TENANT_AUTH", "Recoverable quarantine snapshot audit log"],
  ["CandidateProfile", "CRITICAL_PII", "User target role & preferences"],
  ["Resume", "CRITICAL_PII", "Legacy uploaded resume metadata/refs"],
  ["Project", "CRITICAL_PII", "Candidate portfolio projects"],
  ["Repository", "CRITICAL_PII", "Connected GitHub repository metadata"],
  ["JobDescription", "TENANT_AUTH", "User/employer target job descriptions"],
  ["Organization", "TENANT_AUTH", "Multi-tenant workspaces & white-label brand config"],
  ["OrganizationMember", "TENANT_AUTH", "Tenant RBAC role bindings"],
  ["OrganizationInvitation", "TENANT_AUTH", "Hashed workspace invitations"],
  ["OrganizationRequest", "TENANT_AUTH", "Partner/org registration & review ledger"],
  ["OrganizationUsageMonthly", "FINANCIAL", "Monthly tenant quota & metering"],
  ["OrganizationProvisioningBlueprint", "TENANT_AUTH", "Partner provisioning blueprint config"],
  ["PartnerApiKey", "TENANT_AUTH", "SHA-256 hashed vyk_test_/vyk_live_ partner keys"],
  ["PartnerConfigTemplate", "TENANT_AUTH", "Commercial model & template registry"],
  ["PartnerEmailDraftTemplate", "TENANT_AUTH", "Partner outreach templates"],
  ["PartnerWebhookEndpoint", "TENANT_AUTH", "Encrypted SSRF-guarded webhook targets"],
  ["PartnerWebhookDelivery", "TENANT_AUTH", "HMAC-signed webhook delivery receipts"],
  ["PartnerOnboardingImport", "TENANT_AUTH", "Idempotent CSV onboarding imports"],
  ["PartnerCohort", "TENANT_AUTH", "Organization assessment cohorts"],
  ["PartnerAssessmentSession", "TENANT_AUTH", "Partner learner launch mapping to interviews"],
  ["BillingAgreement", "FINANCIAL", "Enterprise/institutional billing contracts"],
  ["PaymentOrder", "FINANCIAL", "Razorpay payment order & capture ledger"],
  ["PaymentWebhookEvent", "FINANCIAL", "Razorpay idempotent webhook log"],
  ["GlobalCheckoutSession", "FINANCIAL", "Dodo test-mode checkout ledger"],
  ["GlobalWebhookReceipt", "FINANCIAL", "Dodo webhook verification log"],
  ["Subscription", "FINANCIAL", "User/org active plan entitlements"],
  ["PromoCode", "FINANCIAL", "Promotional & Founding campaign codes"],
  ["PromoRedemption", "FINANCIAL", "Promo code redemption ledger"],
  ["FoundingAccessGrant", "FINANCIAL", "8-month free Founding Access grants"],
  ["FoundingAccessConfig", "FINANCIAL", "Global Founding Access policy configuration"],
  ["LaunchOfferConfig", "FINANCIAL", "Public launch offer configuration"],
  ["InterviewEntitlement", "FINANCIAL", "Per-interview unlock entitlement"],
  ["InterviewEntitlementEvent", "FINANCIAL", "Entitlement grant/consumption events"],
  ["Job", "PUBLIC_CATALOG", "Public verified tech jobs & internships"],
  ["JobCategory", "PUBLIC_CATALOG", "Canonical job categories"],
  ["Company", "PUBLIC_CATALOG", "Hiring company profiles & externalized logo refs"],
  ["SavedJob", "CRITICAL_PII", "Candidate bookmarked job IDs"],
  ["JobApplication", "CRITICAL_PII", "Candidate job application states"],
  ["JobReport", "PUBLIC_CATALOG", "Public job quality/expiry flags"],
  ["JobSubmission", "PUBLIC_CATALOG", "Submitted job intake queue"],
  ["JobSlugRedirect", "PUBLIC_CATALOG", "SEO 301 redirect mappings"],
  ["DeletedJobSlug", "PUBLIC_CATALOG", "Genuine HTTP 404 job tombstones"],
  ["Partner", "FINANCIAL", "Affiliate / campus referral partners"],
  ["ReferralAttribution", "FINANCIAL", "Referral signup attributions"],
  ["ReferralClick", "AGGREGATED_ANALYTICS", "Referral link click receipts"],
  ["ReferralEvent", "FINANCIAL", "Referral milestone trigger events"],
  ["PartnerConversion", "FINANCIAL", "Referral partner conversion ledger"],
  ["PartnerPayout", "FINANCIAL", "Referral partner payout ledger"],
  ["ReferralMilestoneConfig", "FINANCIAL", "Referral reward tier rules"],
  ["ReferralCampaignConfig", "FINANCIAL", "Referral campaign settings"],
  ["ReferralRewardTransaction", "FINANCIAL", "Granted referral rewards"],
  ["ReferralPassRequest", "CRITICAL_PII", "Candidate referral pass requests"],
  ["EmailCampaign", "TENANT_AUTH", "Email campaign definitions"],
  ["EmailCampaignMessage", "CRITICAL_PII", "Queued/sent campaign message log"],
  ["EmailUnsubscribe", "CRITICAL_PII", "Unsubscribe compliance ledger"],
  ["CustomerDemoPreview", "TENANT_AUTH", "Interactive prospect white-label demos"],
  ["CommercialLead", "CRITICAL_PII", "Enterprise/partner CRM pipeline leads"],
  ["ProviderConfig", "TENANT_AUTH", "Encrypted BYOK provider config metadata"],
  ["AssessmentTemplate", "TENANT_AUTH", "Partner/org reusable assessment templates"],
  ["AIExecutionTrace", "TENANT_AUTH", "Cartesia/LLM execution trace ledger"],
  ["AdminAuditLog", "TENANT_AUTH", "Founder governance audit entries"],
  ["AIPolicyConfig", "TENANT_AUTH", "Founder AI Control Centre execution policy"],
  ["AuditEvent", "TENANT_AUTH", "Security & RBAC audit trail"],
  ["_prisma_migrations", "TENANT_AUTH", "Prisma schema migration history"],
];

const ASSESSMENT_TABLES: Array<[string, TableOwnershipMeta["sensitivity"], string]> = [
  ["Interview", "ASSESSMENT_PRIVATE", "AI interview sessions & blueprint state"],
  ["InterviewStage", "ASSESSMENT_PRIVATE", "Interview stage progression tracker"],
  ["InterviewQuestion", "ASSESSMENT_PRIVATE", "Prompts posed during assessment"],
  ["InterviewAnswer", "ASSESSMENT_PRIVATE", "Candidate responses & coding submissions"],
  ["InterviewEvent", "ASSESSMENT_PRIVATE", "Integrity telemetry & interview events"],
  ["ConversationTurn", "ASSESSMENT_PRIVATE", "Adaptive dialogue turns & latency metrics"],
  ["CandidateClaim", "ASSESSMENT_PRIVATE", "Extracted candidate technical claims"],
  ["Evidence", "ASSESSMENT_PRIVATE", "Turn-anchored claim verification evidence"],
  ["Skill", "PUBLIC_CATALOG", "Legacy interview skill taxonomy"],
  ["SkillAssessment", "ASSESSMENT_PRIVATE", "Per-interview skill scores"],
  ["InterviewReport", "ASSESSMENT_PRIVATE", "Evidence-backed assessment scorecards"],
  ["TrainingPlan", "ASSESSMENT_PRIVATE", "Post-interview remediation plans"],
  ["TrainingExercise", "ASSESSMENT_PRIVATE", "Targeted markdown drills"],
  ["CandidateWeakness", "ASSESSMENT_PRIVATE", "Observed skill gaps per interview"],
  ["CandidateStrength", "ASSESSMENT_PRIVATE", "Observed strengths per interview"],
  ["JobTarget", "ASSESSMENT_PRIVATE", "Targeted preparation roadmaps"],
  ["GapAnalysis", "ASSESSMENT_PRIVATE", "Role readiness gap analyses"],
  ["MicroDrill", "ASSESSMENT_PRIVATE", "Targeted skill practice drills"],
  ["DrillAttempt", "ASSESSMENT_PRIVATE", "Candidate micro-drill submissions"],
  ["AIEvaluationAuditLog", "ASSESSMENT_PRIVATE", "Rubric validation & evaluation fallback trace"],
  ["ResumeIntelligenceDocument", "ASSESSMENT_PRIVATE", "Parsed resume intelligence documents"],
  ["ResumeIntelligenceAnalysis", "ASSESSMENT_PRIVATE", "6-dimension ATS & JD analyses"],
  ["ResumeVersionSnapshot", "ASSESSMENT_PRIVATE", "Iterative resume rewrite snapshots"],
  ["ResumeAdvisorSession", "ASSESSMENT_PRIVATE", "Cartesia voice resume coaching sessions"],
  ["SkillDefinition", "PUBLIC_CATALOG", "Veyrai DELTA canonical skill graph nodes"],
  ["SkillRelationship", "PUBLIC_CATALOG", "Veyrai DELTA prerequisite/hierarchy edges"],
  ["AssessmentRubricVersion", "PUBLIC_CATALOG", "Calibrated rubric policy versions"],
  ["CandidateSkillProfile", "ASSESSMENT_PRIVATE", "Veyrai DELTA longitudinal skill passport"],
  ["SkillEvidence", "ASSESSMENT_PRIVATE", "Verified & self-reported skill artifacts"],
  ["EvidenceEvaluation", "ASSESSMENT_PRIVATE", "Rubric evaluations anchored to evidence"],
  ["EvidenceVerification", "ASSESSMENT_PRIVATE", "Human/employer determinations on evidence"],
  ["RoleSkillRequirement", "TENANT_AUTH", "Org role requirements & reuse policy"],
  ["ReviewedAssessmentModule", "PUBLIC_CATALOG", "DELTA reviewed transfer & coding modules"],
  ["DeltaAssessmentPlan", "ASSESSMENT_PRIVATE", "Adaptive skill reuse & delta plans"],
  ["DeltaAssessmentSession", "ASSESSMENT_PRIVATE", "Targeted reassessment execution state"],
  ["SkillCredential", "ASSESSMENT_PRIVATE", "Preview portable signed credentials"],
  ["EvidenceSharingGrant", "ASSESSMENT_PRIVATE", "Candidate-controlled report & DELTA grants"],
];

const ANALYTICS_TABLES: Array<[string, TableOwnershipMeta["sensitivity"], string]> = [
  ["AnalyticsMetricEvent", "AGGREGATED_ANALYTICS", "Non-PII telemetry event stream"],
  ["AnalyticsLiveRollup", "AGGREGATED_ANALYTICS", "Pre-aggregated Founder dashboard counters"],
  ["SiteAnalyticsDaily", "AGGREGATED_ANALYTICS", "Daily page/source/funnel rollups"],
  ["FounderPresentationScenario", "AGGREGATED_ANALYTICS", "Founder presentation & cohort configuration"],
  ["JobView", "AGGREGATED_ANALYTICS", "Anonymized job page view telemetry"],
  ["UsageRecord", "AGGREGATED_ANALYTICS", "Per-feature AI/execution metering records"],
];

export const TABLE_OWNERSHIP_REGISTRY: ReadonlyMap<string, TableOwnershipMeta> = new Map(
  [
    ...CORE_TABLES.map(([table, sensitivity, purpose]): [string, TableOwnershipMeta] => [
      table,
      { table, domain: "core_primary", sensitivity, purpose, migrationComplexity: "KEEP_IN_CORE" },
    ]),
    ...ASSESSMENT_TABLES.map(([table, sensitivity, purpose]): [string, TableOwnershipMeta] => [
      table,
      { table, domain: "assessments", sensitivity, purpose, migrationComplexity: "EXTRACT_WITH_USER_ORG_REF" },
    ]),
    ...ANALYTICS_TABLES.map(([table, sensitivity, purpose]): [string, TableOwnershipMeta] => [
      table,
      { table, domain: "analytics", sensitivity, purpose, migrationComplexity: "ASYNC_AGGREGATE_EXPORT" },
    ]),
  ]
);

/** Proposed projection ownership; this must never select a production write target. */
export function getTableOwnerDomain(tableName: string): DatabaseDomain {
  return TABLE_OWNERSHIP_REGISTRY.get(tableName)?.domain || "core_primary";
}

export function getTablesByDomain(domain: DatabaseDomain): TableOwnershipMeta[] {
  const out: TableOwnershipMeta[] = [];
  for (const meta of TABLE_OWNERSHIP_REGISTRY.values()) {
    if (meta.domain === domain) out.push(meta);
  }
  return out;
}
