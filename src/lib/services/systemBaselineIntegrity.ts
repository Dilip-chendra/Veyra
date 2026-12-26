/**
 * System Baseline Integrity Manager (Class A Reference Data Only)
 *
 * Inspects and safely repairs missing essential system reference data
 * (JobCategory taxonomy, FoundingAccessConfig, AIPolicyConfig, LaunchOfferConfig,
 * ReferralCampaignConfig, ReferralMilestoneConfig, PartnerConfigTemplate)
 * without EVER touching user, organization, interview, or financial transaction rows.
 */

import { CANONICAL_JOB_CATEGORIES, type CanonicalJobCategorySpec } from "../jobs/canonicalCategories.ts";
import { BUILT_IN_PARTNER_TEMPLATES } from "../partner/partnerBlueprints.ts";
import { classifyTableForReset } from "../db/databaseResetPolicy.ts";

export type BaselineSqlRunner = (query: string, params?: any[]) => Promise<any[]>;

export const ALLOWED_BASELINE_REPAIR_TARGETS = [
  "JobCategory",
  "FoundingAccessConfig",
  "AIPolicyConfig",
  "LaunchOfferConfig",
  "ReferralCampaignConfig",
  "ReferralMilestoneConfig",
  "PartnerConfigTemplate",
] as const;

export type BaselineRepairTarget = (typeof ALLOWED_BASELINE_REPAIR_TARGETS)[number];

export interface BaselineTableCheck {
  tableName: string;
  currentCount: number;
  expectedMinimum: number;
  healthy: boolean;
  missingItems: string[];
  notes: string;
}

export interface SystemBaselineIntegrityReport {
  checkedAt: string;
  overallStatus: "HEALTHY" | "ATTENTION_REQUIRED";
  totalMissingReferenceItems: number;
  tables: BaselineTableCheck[];
  knowledgeBank: {
    source: string;
    totalItems: number;
    technicalQaCount: number;
    codingChallengeCount: number;
    systemDesignCount: number;
    available: boolean;
  };
  publishingTelemetry: {
    totalJobs: number;
    publishedJobs: number;
    jobCategoriesCount: number;
    recentValidationFailures7d: number;
  };
}

export interface BaselineRepairResult {
  dryRun: boolean;
  executedAt: string;
  repairedTargets: BaselineRepairTarget[];
  beforeReport: SystemBaselineIntegrityReport;
  afterReport?: SystemBaselineIntegrityReport;
  insertedCounts: Record<string, number>;
  wouldInsertCounts: Record<string, number>;
  auditLogged: boolean;
}

export const DEFAULT_REFERRAL_MILESTONES: ReadonlyArray<{
  id: string;
  milestoneCount: number;
  rewardCredits: number;
  rewardTitle: string;
  description: string;
}> = [
  {
    id: "ref_ms_1",
    milestoneCount: 1,
    rewardCredits: 1,
    rewardTitle: "1st Verified Referral Bonus",
    description: "Earn 1 bonus interview credit when your first friend joins and completes verification.",
  },
  {
    id: "ref_ms_3",
    milestoneCount: 3,
    rewardCredits: 2,
    rewardTitle: "Campus Connector Tier",
    description: "Unlock 2 bonus interview credits after 3 verified referrals.",
  },
  {
    id: "ref_ms_5",
    milestoneCount: 5,
    rewardCredits: 3,
    rewardTitle: "Career Catalyst Tier",
    description: "Unlock 3 bonus interview credits after 5 verified referrals.",
  },
  {
    id: "ref_ms_10",
    milestoneCount: 10,
    rewardCredits: 5,
    rewardTitle: "Veyrai Ambassador Tier",
    description: "Unlock 5 bonus interview credits after 10 verified referrals.",
  },
];

async function safeCount(sql: BaselineSqlRunner, table: string): Promise<number> {
  try {
    const rows = await sql(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
    return Number(rows[0]?.cnt ?? 0);
  } catch {
    return -1;
  }
}

export async function inspectSystemBaselineIntegrity(
  sql: BaselineSqlRunner
): Promise<SystemBaselineIntegrityReport> {
  const [
    existingCatRows,
    foundingRows,
    aiPolicyRows,
    launchOfferRows,
    refCampaignRows,
    refMilestoneRows,
    partnerTplRows,
    skillDefCount,
    skillRelCount,
    rubricCount,
    moduleCount,
    totalJobs,
    publishedJobs,
    recentPublishFailures,
  ] = await Promise.all([
    sql(`SELECT "slug" FROM "JobCategory"`).catch(() => [] as Array<{ slug: string }>),
    sql(`SELECT "id" FROM "FoundingAccessConfig" WHERE "id" = 'FOUNDING_ACCESS_8M' LIMIT 1`).catch(() => []),
    sql(`SELECT "id", "scopeKey" FROM "AIPolicyConfig" WHERE "scopeKey" = 'global' LIMIT 1`).catch(() => []),
    sql(`SELECT "id" FROM "LaunchOfferConfig" WHERE "id" = 'FOUNDER_LAUNCH_OFFER' LIMIT 1`).catch(() => []),
    sql(`SELECT "id" FROM "ReferralCampaignConfig" WHERE "id" = 'DEFAULT' LIMIT 1`).catch(() => []),
    sql(`SELECT "milestoneCount" FROM "ReferralMilestoneConfig" WHERE "isActive" = true`).catch(() => [] as Array<{ milestoneCount: number }>),
    sql(`SELECT "key" FROM "PartnerConfigTemplate"`).catch(() => [] as Array<{ key: string }>),
    safeCount(sql, "SkillDefinition"),
    safeCount(sql, "SkillRelationship"),
    safeCount(sql, "AssessmentRubricVersion"),
    safeCount(sql, "ReviewedAssessmentModule"),
    safeCount(sql, "Job"),
    sql(`SELECT COUNT(*)::int AS cnt FROM "Job" WHERE "status" = 'PUBLISHED' AND "deletedAt" IS NULL`)
      .then((r) => Number(r[0]?.cnt ?? 0))
      .catch(() => 0),
    sql(
      `SELECT COUNT(*)::int AS cnt FROM "AdminAuditLog"
       WHERE "action" IN ('JOB_PUBLISH_FAILED', 'JOB_PUBLISH_VALIDATION_FAILED')
         AND "createdAt" >= NOW() - INTERVAL '7 days'`
    )
      .then((r) => Number(r[0]?.cnt ?? 0))
      .catch(() => 0),
  ]);

  const presentCatSlugs = new Set((existingCatRows as any[]).map((r) => String(r.slug || "").toLowerCase()));
  const missingCatSlugs = CANONICAL_JOB_CATEGORIES.filter((c) => !presentCatSlugs.has(c.slug)).map((c) => c.slug);

  const presentMilestones = new Set((refMilestoneRows as any[]).map((r) => Number(r.milestoneCount)));
  const missingMilestones = DEFAULT_REFERRAL_MILESTONES.filter((m) => !presentMilestones.has(m.milestoneCount)).map(
    (m) => `milestone:${m.milestoneCount}`
  );

  const presentTplKeys = new Set((partnerTplRows as any[]).map((r) => String(r.key || "")));
  const missingTplKeys = BUILT_IN_PARTNER_TEMPLATES.filter((t) => !presentTplKeys.has(t.key)).map((t) => t.key);

  const tables: BaselineTableCheck[] = [
    {
      tableName: "JobCategory",
      currentCount: presentCatSlugs.size,
      expectedMinimum: CANONICAL_JOB_CATEGORIES.length,
      healthy: missingCatSlugs.length === 0,
      missingItems: missingCatSlugs,
      notes: "Canonical public jobs & Smart Paste taxonomy",
    },
    {
      tableName: "FoundingAccessConfig",
      currentCount: foundingRows.length,
      expectedMinimum: 1,
      healthy: foundingRows.length >= 1,
      missingItems: foundingRows.length >= 1 ? [] : ["FOUNDING_ACCESS_8M"],
      notes: "8-Months-Free Founding Access policy configuration",
    },
    {
      tableName: "AIPolicyConfig",
      currentCount: aiPolicyRows.length,
      expectedMinimum: 1,
      healthy: aiPolicyRows.length >= 1,
      missingItems: aiPolicyRows.length >= 1 ? [] : ["global"],
      notes: "Cartesia-First AI execution policy",
    },
    {
      tableName: "LaunchOfferConfig",
      currentCount: launchOfferRows.length,
      expectedMinimum: 1,
      healthy: launchOfferRows.length >= 1,
      missingItems: launchOfferRows.length >= 1 ? [] : ["FOUNDER_LAUNCH_OFFER"],
      notes: "Founder launch referral pass offer",
    },
    {
      tableName: "ReferralCampaignConfig",
      currentCount: refCampaignRows.length,
      expectedMinimum: 1,
      healthy: refCampaignRows.length >= 1,
      missingItems: refCampaignRows.length >= 1 ? [] : ["DEFAULT"],
      notes: "Student referral campaign rules",
    },
    {
      tableName: "ReferralMilestoneConfig",
      currentCount: presentMilestones.size,
      expectedMinimum: DEFAULT_REFERRAL_MILESTONES.length,
      healthy: missingMilestones.length === 0,
      missingItems: missingMilestones,
      notes: "Referral reward milestone tiers (1, 3, 5, 10)",
    },
    {
      tableName: "PartnerConfigTemplate",
      currentCount: presentTplKeys.size,
      expectedMinimum: BUILT_IN_PARTNER_TEMPLATES.length,
      healthy: missingTplKeys.length === 0,
      missingItems: missingTplKeys,
      notes: "Built-in white-label partner blueprint templates",
    },
    {
      tableName: "SkillDefinition",
      currentCount: Math.max(0, skillDefCount),
      expectedMinimum: 19,
      healthy: skillDefCount >= 19,
      missingItems: skillDefCount >= 19 ? [] : [`expected>=19,got=${skillDefCount}`],
      notes: "Veyrai DELTA canonical skill graph nodes",
    },
    {
      tableName: "SkillRelationship",
      currentCount: Math.max(0, skillRelCount),
      expectedMinimum: 57,
      healthy: skillRelCount >= 57,
      missingItems: skillRelCount >= 57 ? [] : [`expected>=57,got=${skillRelCount}`],
      notes: "Veyrai DELTA skill graph edges",
    },
    {
      tableName: "AssessmentRubricVersion",
      currentCount: Math.max(0, rubricCount),
      expectedMinimum: 5,
      healthy: rubricCount >= 5,
      missingItems: rubricCount >= 5 ? [] : [`expected>=5,got=${rubricCount}`],
      notes: "Versioned evaluation rubric policies",
    },
    {
      tableName: "ReviewedAssessmentModule",
      currentCount: Math.max(0, moduleCount),
      expectedMinimum: 5,
      healthy: moduleCount >= 5,
      missingItems: moduleCount >= 5 ? [] : [`expected>=5,got=${moduleCount}`],
      notes: "Reviewed DELTA transfer & coding modules",
    },
  ];

  const totalMissingReferenceItems = tables.reduce((acc, t) => acc + t.missingItems.length, 0);

  return {
    checkedAt: new Date().toISOString(),
    overallStatus: totalMissingReferenceItems === 0 ? "HEALTHY" : "ATTENTION_REQUIRED",
    totalMissingReferenceItems,
    tables,
    knowledgeBank: {
      source: "bundled-knowledge-bank-v1",
      totalItems: 1325,
      technicalQaCount: 1100,
      codingChallengeCount: 135,
      systemDesignCount: 90,
      available: true,
    },
    publishingTelemetry: {
      totalJobs: Math.max(0, totalJobs),
      publishedJobs,
      jobCategoriesCount: presentCatSlugs.size,
      recentValidationFailures7d: recentPublishFailures,
    },
  };
}

function validateAllowlistedTargets(requested?: BaselineRepairTarget[]): BaselineRepairTarget[] {
  const targets = requested && requested.length > 0 ? requested : [...ALLOWED_BASELINE_REPAIR_TARGETS];
  for (const t of targets) {
    if (!ALLOWED_BASELINE_REPAIR_TARGETS.includes(t)) {
      throw new Error(`Disallowed baseline repair target "${t}". Only Class A system reference tables are permitted.`);
    }
    const policy = classifyTableForReset(t);
    if (policy.dataClass !== "CLASS_A_SYSTEM_REFERENCE") {
      throw new Error(`Target "${t}" is classified as ${policy.dataClass}, not CLASS_A_SYSTEM_REFERENCE.`);
    }
  }
  return targets;
}

export async function repairSystemBaselineIntegrity(
  sql: BaselineSqlRunner,
  options: {
    dryRun?: boolean;
    actorUserId?: string | null;
    actorEmail?: string | null;
    targets?: BaselineRepairTarget[];
  } = {}
): Promise<BaselineRepairResult> {
  const dryRun = options.dryRun !== false;
  const targets = validateAllowlistedTargets(options.targets);
  const beforeReport = await inspectSystemBaselineIntegrity(sql);

  const tableMap = new Map(beforeReport.tables.map((t) => [t.tableName, t]));
  const wouldInsertCounts: Record<string, number> = {};
  for (const t of targets) {
    wouldInsertCounts[t] = tableMap.get(t)?.missingItems.length ?? 0;
  }

  if (dryRun) {
    return {
      dryRun: true,
      executedAt: new Date().toISOString(),
      repairedTargets: targets,
      beforeReport,
      insertedCounts: {},
      wouldInsertCounts,
      auditLogged: false,
    };
  }

  const insertedCounts: Record<string, number> = {};

  if (targets.includes("JobCategory")) {
    let inserted = 0;
    for (const cat of CANONICAL_JOB_CATEGORIES as readonly CanonicalJobCategorySpec[]) {
      const res = await sql(
        `INSERT INTO "JobCategory" ("id", "name", "slug", "description", "icon", "order", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
         ON CONFLICT ("slug") DO NOTHING
         RETURNING "id"`,
        [cat.id, cat.name, cat.slug, cat.description, cat.icon, cat.order]
      );
      inserted += res.length;
    }
    insertedCounts.JobCategory = inserted;
  }

  if (targets.includes("FoundingAccessConfig")) {
    const res = await sql(
      `INSERT INTO "FoundingAccessConfig" (
        "id", "offerName", "status", "freeMonthsDuration", "maxFoundingAccounts",
        "eligibleAccountTypes", "candidateFairUseMonthlyCap", "employerPilotCap",
        "requireEmailVerification", "oneGrantPerDevice", "notifyBeforeExpiryDays",
        "createdAt", "updatedAt"
      ) VALUES (
        'FOUNDING_ACCESS_8M',
        'VEYRAI FOUNDING ACCESS — 8 MONTHS FREE',
        'ACTIVE',
        8,
        500,
        'CANDIDATE,EMPLOYER',
        12,
        25,
        true,
        true,
        14,
        NOW(),
        NOW()
      )
      ON CONFLICT ("id") DO NOTHING
      RETURNING "id"`
    );
    insertedCounts.FoundingAccessConfig = res.length;
  }

  if (targets.includes("AIPolicyConfig")) {
    const res = await sql(
      `INSERT INTO "AIPolicyConfig" (
        "id", "scopeKey", "cartesiaOnlyMode", "allowExternalInference",
        "emergencyKillSwitch", "defaultVoiceModel", "taskRoutingJson",
        "approvedExternalProvidersJson", "dailySoftBudgetUsd", "monthlyHardCapUsd", "updatedAt"
      ) VALUES (
        'global', 'global', true, false, false, 'gpt-5.4-mini', '{}', '[]', 10.0, 100.0, NOW()
      )
      ON CONFLICT ("scopeKey") DO NOTHING
      RETURNING "id"`
    );
    insertedCounts.AIPolicyConfig = res.length;
  }

  if (targets.includes("LaunchOfferConfig")) {
    const res = await sql(
      `INSERT INTO "LaunchOfferConfig" (
        "id", "campaignName", "primaryHeadline", "supportingCopy",
        "badgeText", "ctaText", "isEnabled", "excludedJobIds", "excludedCompanyIds", "createdAt", "updatedAt"
      ) VALUES (
        'FOUNDER_LAUNCH_OFFER',
        'VEYRAI FOUNDER''S LAUNCH OFFER',
        'Your Next Opportunity Shouldn''t Come With a Price Tag.',
        'We''re building Veyrai to make career opportunities more accessible. As part of our early launch, explore eligible referral opportunities without paying referral access fees.',
        '100% FREE — LAUNCH OFFER',
        'Unlock Free Access',
        true,
        '[]',
        '[]',
        NOW(),
        NOW()
      )
      ON CONFLICT ("id") DO NOTHING
      RETURNING "id"`
    );
    insertedCounts.LaunchOfferConfig = res.length;
  }

  if (targets.includes("ReferralCampaignConfig")) {
    const res = await sql(
      `INSERT INTO "ReferralCampaignConfig" (
        "id", "enabled", "welcomeRewardCredits", "referrerRewardCredits",
        "attributionWindowDays", "allowExistingAccountClaim", "requireEmailVerification",
        "suspiciousRiskThreshold", "createdAt", "updatedAt"
      ) VALUES (
        'DEFAULT', true, 1, 1, 90, false, false, 70, NOW(), NOW()
      )
      ON CONFLICT ("id") DO NOTHING
      RETURNING "id"`
    );
    insertedCounts.ReferralCampaignConfig = res.length;
  }

  if (targets.includes("ReferralMilestoneConfig")) {
    let inserted = 0;
    for (const ms of DEFAULT_REFERRAL_MILESTONES) {
      const res = await sql(
        `INSERT INTO "ReferralMilestoneConfig" (
          "id", "milestoneCount", "rewardCredits", "rewardTitle", "description", "isActive", "createdAt", "updatedAt"
        ) VALUES ($1, $2, $3, $4, $5, true, NOW(), NOW())
        ON CONFLICT ("milestoneCount") DO NOTHING
        RETURNING "id"`,
        [ms.id, ms.milestoneCount, ms.rewardCredits, ms.rewardTitle, ms.description]
      );
      inserted += res.length;
    }
    insertedCounts.ReferralMilestoneConfig = inserted;
  }

  if (targets.includes("PartnerConfigTemplate")) {
    let inserted = 0;
    for (const tpl of BUILT_IN_PARTNER_TEMPLATES) {
      const res = await sql(
        `INSERT INTO "PartnerConfigTemplate" (
          "id", "key", "name", "category", "version", "isBuiltIn", "description", "configJson", "createdAt", "updatedAt"
        ) VALUES ($1, $2, $3, $4, $5, true, $6, $7, NOW(), NOW())
        ON CONFLICT ("key") DO NOTHING
        RETURNING "id"`,
        [
          `ptpl_${tpl.key.toLowerCase()}`,
          tpl.key,
          tpl.name,
          tpl.category,
          tpl.version,
          tpl.description,
          JSON.stringify(tpl),
        ]
      );
      inserted += res.length;
    }
    insertedCounts.PartnerConfigTemplate = inserted;
  }

  const afterReport = await inspectSystemBaselineIntegrity(sql);

  let auditLogged = false;
  const totalInserted = Object.values(insertedCounts).reduce((a, b) => a + b, 0);
  if (totalInserted > 0) {
    try {
      await sql(
        `INSERT INTO "AdminAuditLog" ("id", "adminUserId", "adminEmail", "action", "targetType", "targetId", "metadata", "createdAt")
         VALUES ($1, $2, $3, 'SYSTEM_BASELINE_REPAIR', 'SYSTEM_REFERENCE', 'CLASS_A_BASELINE', $4, NOW())`,
        [
          `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          options.actorUserId || null,
          options.actorEmail || "system-baseline@veyrai.world",
          JSON.stringify({ insertedCounts, targets }),
        ]
      );
      auditLogged = true;
    } catch {
      auditLogged = false;
    }
  }

  return {
    dryRun: false,
    executedAt: new Date().toISOString(),
    repairedTargets: targets,
    beforeReport,
    afterReport,
    insertedCounts,
    wouldInsertCounts,
    auditLogged,
  };
}
