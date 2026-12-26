/**
 * Classified Database Reset & Hygiene Policy
 *
 * Prevents blanket deletions from wiping system reference taxonomies (Class A),
 * security/governance ledgers (Class B), or Founder records (Class C).
 */

export type DatabaseDataClass =
  | "CLASS_A_SYSTEM_REFERENCE"
  | "CLASS_B_SECURITY_GOVERNANCE"
  | "CLASS_C_FOUNDER_OWNER"
  | "CLASS_D_OPERATIONAL_CUSTOMER"
  | "CLASS_E_TRANSIENT_TELEMETRY";

export interface TableResetPolicy {
  tableName: string;
  dataClass: DatabaseDataClass;
  allowInSyntheticCleanup: boolean;
  allowInTenantReset: boolean;
  notes: string;
}

const CLASS_A_TABLES = new Set([
  "JobCategory",
  "SkillDefinition",
  "SkillRelationship",
  "AssessmentRubricVersion",
  "ReviewedAssessmentModule",
  "PartnerConfigTemplate",
  "FoundingAccessConfig",
  "AIPolicyConfig",
  "LaunchOfferConfig",
  "ReferralCampaignConfig",
  "ReferralMilestoneConfig",
  "ProviderConfig",
  "Skill",
  "_prisma_migrations",
  "VeyraiHaAuthorityState",
  "VeyraiDomainProjection",
]);

const CLASS_B_TABLES = new Set([
  "AdminAuditLog",
  "AuditEvent",
  "AccountClassificationRecord",
  "DatabaseCleanupBatch",
  "VeyraiHaIncidentLog",
  "VeyraiInfrastructureDaily",
  "VeyraiInfrastructureObservation",
  "FoundingAccessGrant",
  "PaymentOrder",
  "PaymentWebhookEvent",
  "BillingAgreement",
]);

const CLASS_C_FOUNDER_SCOPED = new Set([
  "User",
  "OAuthAccount",
  "SessionRecord",
  "InterviewEntitlement",
]);

const CLASS_E_TELEMETRY = new Set([
  "AnalyticsMetricEvent",
  "AnalyticsLiveRollup",
  "SiteAnalyticsDaily",
  "RateLimitBucket",
  "ConversationTurn",
  "AIExecutionTrace",
  "InterviewEvent",
  "JobView",
  "ReferralClick",
  "MongoOutboxEvent",
  "AIEvaluationAuditLog",
]);

export function classifyTableForReset(tableName: string): TableResetPolicy {
  if (CLASS_A_TABLES.has(tableName)) {
    return {
      tableName,
      dataClass: "CLASS_A_SYSTEM_REFERENCE",
      allowInSyntheticCleanup: false,
      allowInTenantReset: false,
      notes: "Global system taxonomy/configuration — MUST NEVER be wiped by user or environment resets.",
    };
  }
  if (CLASS_B_TABLES.has(tableName)) {
    return {
      tableName,
      dataClass: "CLASS_B_SECURITY_GOVERNANCE",
      allowInSyntheticCleanup: false,
      allowInTenantReset: false,
      notes: "Audit, HA governance, or financial ledger — preserve unless legal export/archival completed.",
    };
  }
  if (CLASS_C_FOUNDER_SCOPED.has(tableName)) {
    return {
      tableName,
      dataClass: "CLASS_C_FOUNDER_OWNER",
      allowInSyntheticCleanup: true,
      allowInTenantReset: true,
      notes: "Protected for Founder/Owner accounts — deletes must explicitly exclude verified founder email/id.",
    };
  }
  if (CLASS_E_TELEMETRY.has(tableName)) {
    return {
      tableName,
      dataClass: "CLASS_E_TRANSIENT_TELEMETRY",
      allowInSyntheticCleanup: true,
      allowInTenantReset: true,
      notes: "Disposable operational logs/rate-limits/telemetry safe for TTL pruning.",
    };
  }
  return {
    tableName,
    dataClass: "CLASS_D_OPERATIONAL_CUSTOMER",
    allowInSyntheticCleanup: true,
    allowInTenantReset: true,
    notes: "Operational customer/org/job/assessment records — only synthetic/non-genuine records may be cleaned unless Founder approved.",
  };
}

export function assertResetTargetAllowed(
  tableName: string,
  options?: { mode?: "SYNTHETIC_CLEANUP" | "TENANT_RESET"; explicitFounderOverride?: boolean }
): TableResetPolicy {
  const policy = classifyTableForReset(tableName);
  const mode = options?.mode || "SYNTHETIC_CLEANUP";
  if (policy.dataClass === "CLASS_A_SYSTEM_REFERENCE") {
    throw new Error(
      `[DatabaseResetPolicy] BLOCKED: Refusing to delete Class A System Reference table "${tableName}". ${policy.notes}`
    );
  }
  if (policy.dataClass === "CLASS_B_SECURITY_GOVERNANCE" && !options?.explicitFounderOverride) {
    throw new Error(
      `[DatabaseResetPolicy] BLOCKED: Table "${tableName}" (${policy.dataClass}) requires explicitFounderOverride.`
    );
  }
  if (mode === "SYNTHETIC_CLEANUP" && !policy.allowInSyntheticCleanup) {
    throw new Error(`[DatabaseResetPolicy] BLOCKED: "${tableName}" is not eligible for ${mode}.`);
  }
  return policy;
}

export function getProtectedClassATableNames(): string[] {
  return Array.from(CLASS_A_TABLES);
}
