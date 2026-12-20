/**
 * Central Server-Side Multi-Database Domain Router & Repositories
 *
 * Strictly server-side: never expose connection strings or raw credentials to browser bundles.
 * Routes each business workload explicitly to its authoritative domain database:
 *  - CoreRepository        -> CORE_PRIMARY_DATABASE_URL (fallback DATABASE_URL)
 *  - RecoveryRepository    -> CORE_SECONDARY_DATABASE_URL (read-only DR verification unless explicitly promoted)
 *  - AssessmentRepository  -> ASSESSMENTS_DATABASE_URL (strict unavailability when isolated endpoint fails)
 *  - AnalyticsRepository   -> ANALYTICS_DATABASE_URL (non-blocking graceful degradation)
 */

import {
  getAnalyticsSql,
  getAssessmentsSql,
  getCoreSecondarySql,
  getCoreSql,
  getDomainMetricsSnapshot,
  executeAnalyticsSafe,
  type DomainMetricsSnapshot,
} from "../../cloudflare/edgeDbRouter.ts";
import type { EdgeEnv } from "../../cloudflare/edgeShared.ts";
import { NEON_PROJECT_REGISTRY, type DatabaseDomain } from "./tableOwnership.ts";

function buildRuntimeEnv(override?: Partial<EdgeEnv>): EdgeEnv {
  const proc: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {};
  return {
    DATABASE_URL: override?.DATABASE_URL ?? proc.DATABASE_URL,
    CORE_PRIMARY_DATABASE_URL: override?.CORE_PRIMARY_DATABASE_URL ?? proc.CORE_PRIMARY_DATABASE_URL,
    CORE_SECONDARY_DATABASE_URL: override?.CORE_SECONDARY_DATABASE_URL ?? proc.CORE_SECONDARY_DATABASE_URL,
    ASSESSMENTS_DATABASE_URL: override?.ASSESSMENTS_DATABASE_URL ?? proc.ASSESSMENTS_DATABASE_URL,
    ANALYTICS_DATABASE_URL: override?.ANALYTICS_DATABASE_URL ?? proc.ANALYTICS_DATABASE_URL,
    STAGING_DATABASE_URL: override?.STAGING_DATABASE_URL ?? proc.STAGING_DATABASE_URL,
    STAGING_CORE_DATABASE_URL: override?.STAGING_CORE_DATABASE_URL ?? proc.STAGING_CORE_DATABASE_URL,
    STAGING_ASSESSMENTS_DATABASE_URL:
      override?.STAGING_ASSESSMENTS_DATABASE_URL ?? proc.STAGING_ASSESSMENTS_DATABASE_URL,
    STAGING_ANALYTICS_DATABASE_URL:
      override?.STAGING_ANALYTICS_DATABASE_URL ?? proc.STAGING_ANALYTICS_DATABASE_URL,
    APP_URL: override?.APP_URL ?? proc.APP_URL,
    NEXT_PUBLIC_APP_URL: override?.NEXT_PUBLIC_APP_URL ?? proc.NEXT_PUBLIC_APP_URL,
    VEYRAI_ENV: override?.VEYRAI_ENV ?? proc.VEYRAI_ENV,
    ENABLE_DATABASE_DOMAIN_SPLIT: override?.ENABLE_DATABASE_DOMAIN_SPLIT ?? proc.ENABLE_DATABASE_DOMAIN_SPLIT,
    ALLOW_CORE_SECONDARY_PROMOTION:
      override?.ALLOW_CORE_SECONDARY_PROMOTION ?? proc.ALLOW_CORE_SECONDARY_PROMOTION,
  };
}

export const CoreRepository = {
  getClient(env?: Partial<EdgeEnv>) {
    return getCoreSql(buildRuntimeEnv(env));
  },
  async verifyUserAndOrg(userId: string, orgId?: string | null, env?: Partial<EdgeEnv>) {
    const sql = this.getClient(env);
    if (!sql) return { ok: false as const, reason: "CORE_UNAVAILABLE" };
    const uRows = (await sql(
      `SELECT "id", "role", "orgId" FROM "User" WHERE "id" = $1 LIMIT 1`,
      [userId]
    )) as Array<Record<string, any>>;
    if (!uRows[0]) return { ok: false as const, reason: "USER_NOT_FOUND" };
    if (orgId) {
      const mRows = (await sql(
        `SELECT "orgRole" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`,
        [orgId, userId]
      )) as Array<Record<string, any>>;
      if (!mRows[0]) return { ok: false as const, reason: "MEMBERSHIP_REQUIRED" };
      return {
        ok: true as const,
        user: uRows[0],
        orgRole: mRows[0]?.orgRole || null,
      };
    }
    return { ok: true as const, user: uRows[0], orgRole: null };
  },
};

export const AssessmentRepository = {
  getClient(env?: Partial<EdgeEnv>) {
    return getAssessmentsSql(buildRuntimeEnv(env));
  },
  async assertWritable(env?: Partial<EdgeEnv>) {
    const sql = this.getClient(env);
    if (!sql) {
      return { ok: false as const, code: "ASSESSMENTS_UNAVAILABLE" };
    }
    try {
      await sql(`SELECT 1 AS ok`);
      return { ok: true as const, sql };
    } catch (err: any) {
      return {
        ok: false as const,
        code: "ASSESSMENTS_UNAVAILABLE",
        error: String(err?.message || "Assessments database unreachable"),
      };
    }
  },
};

export const AnalyticsRepository = {
  getClient(env?: Partial<EdgeEnv>) {
    return getAnalyticsSql(buildRuntimeEnv(env));
  },
  async runSafe<T>(fn: (sql: NonNullable<ReturnType<typeof getAnalyticsSql>>) => Promise<T>, fallback: T, env?: Partial<EdgeEnv>) {
    return executeAnalyticsSafe(buildRuntimeEnv(env), fn, fallback);
  },
};

export const RecoveryRepository = {
  getReadOnlyClient(env?: Partial<EdgeEnv>) {
    return getCoreSecondarySql(buildRuntimeEnv(env), { allowSecondaryWritePromotion: false });
  },
  async verifyDrSnapshotParity(env?: Partial<EdgeEnv>) {
    const rt = buildRuntimeEnv(env);
    const primary = getCoreSql(rt);
    const secondary = getCoreSecondarySql(rt, { allowSecondaryWritePromotion: false });
    if (!primary || !secondary) {
      return {
        ok: false,
        error: "Both Core Primary and Core Secondary connections are required for parity verification.",
      };
    }
    const [pCounts, sCounts] = await Promise.all([
      primary(
        `SELECT (SELECT COUNT(*)::int FROM "User") AS "users",
                (SELECT COUNT(*)::int FROM "Organization") AS "orgs",
                (SELECT COUNT(*)::int FROM "PaymentOrder") AS "payments",
                (SELECT COUNT(*)::int FROM "Job") AS "jobs"`
      ),
      secondary(
        `SELECT (SELECT COUNT(*)::int FROM "User") AS "users",
                (SELECT COUNT(*)::int FROM "Organization") AS "orgs",
                (SELECT COUNT(*)::int FROM "PaymentOrder") AS "payments",
                (SELECT COUNT(*)::int FROM "Job") AS "jobs"`
      ),
    ]);
    return {
      ok: true,
      primary: pCounts[0] || {},
      secondary: sCounts[0] || {},
      matchingSummaryCounts:
        Number(pCounts[0]?.users) === Number(sCounts[0]?.users) &&
        Number(pCounts[0]?.orgs) === Number(sCounts[0]?.orgs) &&
        Number(pCounts[0]?.payments) === Number(sCounts[0]?.payments) &&
        Number(pCounts[0]?.jobs) === Number(sCounts[0]?.jobs),
      checkedAt: new Date().toISOString(),
    };
  },
};

export function collectAllDomainSnapshots(env?: Partial<EdgeEnv>): Array<
  DomainMetricsSnapshot & {
    projectId: string;
    projectName: string;
    purpose: string;
  }
> {
  const rt = buildRuntimeEnv(env);
  const domains: DatabaseDomain[] = ["core_primary", "core_secondary", "assessments", "analytics"];
  return domains.map((d) => {
    const meta = NEON_PROJECT_REGISTRY.find((p) => p.domain === d)!;
    const snap = getDomainMetricsSnapshot(rt, d);
    return {
      ...snap,
      projectId: meta.projectId,
      projectName: meta.projectName,
      purpose: meta.purpose,
    };
  });
}
