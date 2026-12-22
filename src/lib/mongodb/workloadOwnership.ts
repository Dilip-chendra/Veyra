/**
 * Veyrai Phase 7 — Six-Database Workload Ownership & MongoDB Collection Registry
 *
 * PostgreSQL remains strictly authoritative for users, OAuth, sessions, credentials,
 * organizations, payments, subscriptions, founding grants, interview lifecycle, scorecards,
 * tenant ownership, and HA authority epoch state.
 * MongoDB serves strictly non-authoritative operational telemetry, infra history,
 * sanitized errors, AI usage metrics, performance telemetry, and rebuildable projections.
 */

export type SixDatabaseResourceId =
  | "neon_core_primary"
  | "neon_core_secondary"
  | "neon_assessments"
  | "neon_analytics"
  | "neon_staging"
  | "mongodb_atlas";

export const MONGO_COLLECTIONS = [
  "infrastructure_health",
  "failover_incidents",
  "application_errors",
  "ai_usage_events",
  "performance_metrics",
  "proctoring_events",
  "interview_transcripts",
  "assessment_events",
  "tenant_usage_events",
  "report_projections",
  "simulation_events",
] as const;

export type MongoCollectionName = (typeof MONGO_COLLECTIONS)[number];

export type MongoCollectionActivationPhase = "PHASE_7_OPERATIONAL" | "DEFERRED_CANDIDATE";

export interface MongoCollectionSpec {
  name: MongoCollectionName;
  activationPhase: MongoCollectionActivationPhase;
  featureFlag:
    | "MONGODB_TELEMETRY_ENABLED"
    | "MONGODB_PROCTORING_ENABLED"
    | "MONGODB_REPORT_PROJECTIONS_ENABLED"
    | "MONGODB_TRANSCRIPTS_ENABLED"
    | "MONGODB_SIMULATION_ENABLED";
  ttlSeconds: number | null; // null = NEVER auto-expire
  tenantScoped: boolean;
  purpose: string;
}

export const MONGO_COLLECTION_SPECS: Readonly<Record<MongoCollectionName, MongoCollectionSpec>> = {
  infrastructure_health: {
    name: "infrastructure_health",
    activationPhase: "PHASE_7_OPERATIONAL",
    featureFlag: "MONGODB_TELEMETRY_ENABLED",
    ttlSeconds: 30 * 86400, // 30 days
    tenantScoped: false,
    purpose: "Time-series DB latency, circuit state, and probe snapshots across all 6 databases.",
  },
  failover_incidents: {
    name: "failover_incidents",
    activationPhase: "PHASE_7_OPERATIONAL",
    featureFlag: "MONGODB_TELEMETRY_ENABLED",
    ttlSeconds: null, // Unresolved & compliance incident records must never auto-expire
    tenantScoped: false,
    purpose: "Immutable non-authoritative mirror of PostgreSQL HA failover/failback incidents.",
  },
  application_errors: {
    name: "application_errors",
    activationPhase: "PHASE_7_OPERATIONAL",
    featureFlag: "MONGODB_TELEMETRY_ENABLED",
    ttlSeconds: 14 * 86400, // 14 days
    tenantScoped: true,
    purpose: "Sanitized runtime exception & OAuth diagnostic logs (PII & tokens strictly redacted).",
  },
  ai_usage_events: {
    name: "ai_usage_events",
    activationPhase: "PHASE_7_OPERATIONAL",
    featureFlag: "MONGODB_TELEMETRY_ENABLED",
    ttlSeconds: 90 * 86400, // 90 days
    tenantScoped: true,
    purpose: "Token, latency, and voice-minute telemetry per provider/org without prompt answers.",
  },
  performance_metrics: {
    name: "performance_metrics",
    activationPhase: "PHASE_7_OPERATIONAL",
    featureFlag: "MONGODB_TELEMETRY_ENABLED",
    ttlSeconds: 30 * 86400, // 30 days
    tenantScoped: false,
    purpose: "Route latency histograms, cache hit ratios, and Worker CPU telemetry.",
  },
  report_projections: {
    name: "report_projections",
    activationPhase: "PHASE_7_OPERATIONAL",
    featureFlag: "MONGODB_REPORT_PROJECTIONS_ENABLED",
    ttlSeconds: null, // Rebuildable projection invalidated cleanly on scorecard update
    tenantScoped: true,
    purpose: "Non-authoritative rebuildable scorecard view projection keyed by interviewId & orgId.",
  },
  proctoring_events: {
    name: "proctoring_events",
    activationPhase: "DEFERRED_CANDIDATE",
    featureFlag: "MONGODB_PROCTORING_ENABLED",
    ttlSeconds: null, // Evidence retention policy governed by organization agreement
    tenantScoped: true,
    purpose: "Evaluated future offload for high-volume integrity & gaze signal timelines.",
  },
  interview_transcripts: {
    name: "interview_transcripts",
    activationPhase: "DEFERRED_CANDIDATE",
    featureFlag: "MONGODB_TRANSCRIPTS_ENABLED",
    ttlSeconds: null, // Evidence must never expire automatically
    tenantScoped: true,
    purpose: "Evaluated future offload for large dialogue turn archives (PostgreSQL remains primary).",
  },
  assessment_events: {
    name: "assessment_events",
    activationPhase: "DEFERRED_CANDIDATE",
    featureFlag: "MONGODB_PROCTORING_ENABLED",
    ttlSeconds: null,
    tenantScoped: true,
    purpose: "Evaluated future append-only activity log for granular coding & whiteboard actions.",
  },
  tenant_usage_events: {
    name: "tenant_usage_events",
    activationPhase: "DEFERRED_CANDIDATE",
    featureFlag: "MONGODB_TELEMETRY_ENABLED",
    ttlSeconds: 90 * 86400,
    tenantScoped: true,
    purpose: "High-granularity institutional billing/quota event stream.",
  },
  simulation_events: {
    name: "simulation_events",
    activationPhase: "DEFERRED_CANDIDATE",
    featureFlag: "MONGODB_SIMULATION_ENABLED",
    ttlSeconds: 60 * 86400,
    tenantScoped: true,
    purpose: "Future workplace & engineering incident simulation telemetry.",
  },
};

export interface MongoOperationalDocument {
  eventId: string;
  schemaVersion: number;
  orgId: string | null;
  userId: string | null;
  sourceService: string;
  eventType: string;
  createdAt: Date;
  correlationId: string;
  retentionClass: "EPHEMERAL_14D" | "OPERATIONAL_30D" | "AUDIT_90D" | "PROJECTION_REBUILDABLE" | "PERMANENT_INCIDENT" | "EVIDENCE_PROTECTED";
  idempotencyKey: string;
  processingStatus: "DELIVERED" | "RECONCILED" | "UNRESOLVED";
  payload: Record<string, unknown>;
}

export interface SixDatabaseOwnershipSummary {
  resourceId: SixDatabaseResourceId;
  provider: string;
  name: string;
  authoritativeOwnerOf: string[];
  failoverAuthority: boolean;
  pgRequired: boolean;
}

export const SIX_DATABASE_OWNERSHIP_MATRIX: readonly SixDatabaseOwnershipSummary[] = [
  {
    resourceId: "neon_core_secondary",
    provider: "Neon PostgreSQL",
    name: "Veyrai-Core-Secondary",
    authoritativeOwnerOf: [
      "Users, OAuthAccount, SessionRecord, PasswordHashes, VerificationAttempt",
      "Organizations, OrganizationMember, Invitations, Billing, Subscriptions, PaymentOrders",
      "FoundingAccessGrant, Interview, InterviewReport, Job, Active Authoritative Writes (Epoch #2)",
    ],
    failoverAuthority: true,
    pgRequired: true,
  },
  {
    resourceId: "neon_core_primary",
    provider: "Neon PostgreSQL",
    name: "Veyra AI (Fenced Primary)",
    authoritativeOwnerOf: [
      "Former authoritative primary currently fenced after HTTP 402 quota exhaustion",
      "Holds 27h unreachable pre-lockout delta for post-2027-01-01 controlled reconciliation",
    ],
    failoverAuthority: true,
    pgRequired: true,
  },
  {
    resourceId: "neon_assessments",
    provider: "Neon PostgreSQL",
    name: "Veyrai-Assessments",
    authoritativeOwnerOf: ["VeyraiDomainProjection (assessments summary sidecar)"],
    failoverAuthority: false,
    pgRequired: true,
  },
  {
    resourceId: "neon_analytics",
    provider: "Neon PostgreSQL",
    name: "Veyrai-Analytics",
    authoritativeOwnerOf: [
      "VeyraiHaAuthorityState (CAS fencing epoch), VeyraiHaIncidentLog, SiteAnalyticsDaily",
      "AnalyticsMetricEvent, AnalyticsLiveRollup, MongoOutboxEvent",
    ],
    failoverAuthority: false,
    pgRequired: true,
  },
  {
    resourceId: "neon_staging",
    provider: "Neon PostgreSQL",
    name: "Veyrai-Staging",
    authoritativeOwnerOf: ["Strictly isolated staging core, staging assessments, staging analytics, synthetic tenants"],
    failoverAuthority: false,
    pgRequired: true,
  },
  {
    resourceId: "mongodb_atlas",
    provider: "MongoDB Atlas (Cluster0 M0)",
    name: "veyrai_operational",
    authoritativeOwnerOf: [
      "Non-authoritative operational telemetry: infrastructure_health, failover_incidents mirror",
      "Sanitized application_errors, ai_usage_events, performance_metrics, rebuildable report_projections",
    ],
    failoverAuthority: false,
    pgRequired: false,
  },
];

export function isValidMongoCollection(name: string): name is MongoCollectionName {
  return Object.prototype.hasOwnProperty.call(MONGO_COLLECTION_SPECS, name);
}
