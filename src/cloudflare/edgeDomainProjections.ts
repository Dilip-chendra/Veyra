import { neon } from "@neondatabase/serverless";
import {
  assertSafeEnvironmentUrl,
  getDomainMetricsSnapshot,
  getFailoverCoreSql,
  isStagingRuntimeEnv,
} from "./edgeDbRouter.ts";
import type { EdgeEnv } from "./edgeShared.ts";

export type ProjectionDomain = "analytics" | "assessments";
export type ProjectionSql = ReturnType<typeof neon<false, false>>;
const PROJECTION_KEY = "core-summary-v1";
const MAX_TENANTS = 2000;

export function getProjectionSql(env: EdgeEnv, domain: ProjectionDomain): ProjectionSql | null {
  const target = domain === "analytics"
    ? env.ANALYTICS_PROJECTION_DATABASE_URL
    : env.ASSESSMENT_PROJECTION_DATABASE_URL;
  if (!target) return null;
  assertSafeEnvironmentUrl(env, target, domain);
  return neon(target);
}

function projectionEnabled(env: EdgeEnv, domain: ProjectionDomain) {
  return domain === "analytics"
    ? env.ENABLE_ANALYTICS_PROJECTION === "true"
    : env.ENABLE_ASSESSMENT_PROJECTION === "true";
}

export async function readProjectionSource(core: ProjectionSql, domain: ProjectionDomain, staging: boolean) {
  // The reporting snapshot uses one statement at a consistent source timestamp.
  // Only aggregate counts are transferred; no transcripts, account data, payments or scorecard text.
  const query = domain === "analytics"
    ? `SELECT statement_timestamp()::text AS "sourceAt",
        jsonb_build_object(
          'registered', (SELECT COUNT(*)::int FROM "User" u WHERE $1 OR LOWER(u."email") NOT LIKE '%@example.test'),
          'interviews', (SELECT COUNT(*)::int FROM "Interview" i JOIN "User" u ON u."id"=i."userId" WHERE $1 OR LOWER(u."email") NOT LIKE '%@example.test'),
          'completed', (SELECT COUNT(*)::int FROM "Interview" i JOIN "User" u ON u."id"=i."userId" WHERE i."status"='COMPLETED' AND ($1 OR LOWER(u."email") NOT LIKE '%@example.test')),
          'daily', COALESCE((SELECT jsonb_agg(d ORDER BY d."dateKey", d."metricType") FROM
              (SELECT "dateKey", "metricType", SUM("count")::bigint AS count FROM "SiteAnalyticsDaily"
              WHERE "dateKey" >= TO_CHAR(CURRENT_DATE - 30, 'YYYY-MM-DD')
              AND "dateKey" <= TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD')
              AND "metricType" IN ('PAGE_VIEW','EVENT','SOURCE')
              GROUP BY "dateKey","metricType") d), '[]'::jsonb)
        )::text AS "payload"`
    : `WITH groups AS (
        SELECT i."orgId", COUNT(*)::int AS interviews,
          COUNT(*) FILTER (WHERE i."status"='COMPLETED')::int AS completed,
          COUNT(r."id")::int AS scorecards
        FROM "Interview" i JOIN "User" u ON u."id"=i."userId"
        LEFT JOIN "InterviewReport" r ON r."interviewId"=i."id"
        WHERE $1 OR LOWER(u."email") NOT LIKE '%@example.test'
        GROUP BY i."orgId"
      )
      SELECT statement_timestamp()::text AS "sourceAt",
        jsonb_build_object(
          'tenantCount', (SELECT COUNT(*)::int FROM groups),
          'interviews', (SELECT COALESCE(SUM(interviews),0)::int FROM groups),
          'completed', (SELECT COALESCE(SUM(completed),0)::int FROM groups),
          'scorecards', (SELECT COALESCE(SUM(scorecards),0)::int FROM groups),
          'tenants', CASE WHEN (SELECT COUNT(*) FROM groups) <= ${MAX_TENANTS}
            THEN COALESCE((SELECT jsonb_agg(g ORDER BY g."orgId") FROM groups g), '[]'::jsonb)
            ELSE NULL END
        )::text AS "payload"`;
  const [row] = await core(query, [staging]);
  if (!row?.sourceAt || typeof row.payload !== "string") throw new Error("Invalid projection source");
  if (row.payload.length > 512_000) throw new Error("Projection exceeded bounded payload");
  const payload = JSON.parse(row.payload);
  if (domain === "assessments") {
    if (!Array.isArray(payload.tenants) || payload.tenants.length !== payload.tenantCount) {
      throw new Error("Assessment projection exceeded tenant bound");
    }
    for (const field of ["interviews", "completed", "scorecards"]) {
      if (payload.tenants.reduce((sum: number, tenant: Record<string, number>) => sum + tenant[field], 0) !== payload[field]) {
        throw new Error("Assessment aggregate mismatch");
      }
    }
  }
  return { sourceAt: String(row.sourceAt), payload: row.payload };
}

export async function writeProjection(target: ProjectionSql, snapshot: { sourceAt: string; payload: string }) {
  // One transactionally replaced snapshot prevents duplicated increments, stale overwrites,
  // and retained tenant groups after source deletion.
  const rows = await target(
    `INSERT INTO "VeyraiDomainProjection" ("key", "sourceAt", "payload", "refreshedAt")
     VALUES ($1,$2::timestamptz,$3::jsonb,NOW())
     ON CONFLICT ("key") DO UPDATE SET
       "sourceAt"=EXCLUDED."sourceAt", "payload"=EXCLUDED."payload", "refreshedAt"=NOW()
     WHERE "VeyraiDomainProjection"."sourceAt" < EXCLUDED."sourceAt"
     RETURNING "key"`,
    [PROJECTION_KEY, snapshot.sourceAt, snapshot.payload]
  );
  return rows.length === 1;
}

export async function refreshDomainProjection(env: EdgeEnv, domain: ProjectionDomain) {
  if (!projectionEnabled(env, domain)) return { domain, status: "disabled" as const };
  const coreSnap = getDomainMetricsSnapshot(env, "core_primary");
  if (coreSnap.quotaThreshold >= 85 && coreSnap.circuitState === "QUOTA_EXHAUSTED") {
    return { domain, status: "shed-under-quota" as const };
  }
  try {
    const coreSql = getFailoverCoreSql(env);
    if (!coreSql) throw new Error("Core unavailable");
    const target = getProjectionSql(env, domain);
    if (!target) throw new Error("Projection unavailable");
    const snapshot = await readProjectionSource(coreSql as unknown as ProjectionSql, domain, isStagingRuntimeEnv(env));
    // Bounded retry with the same captured snapshot; the next scheduled execution reconciles any failure.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return { domain, status: await writeProjection(target, snapshot) ? "updated" as const : "already-current" as const };
      } catch {
        if (attempt === 1) throw new Error("Projection write failed");
      }
    }
  } catch {
    console.warn("[domain-projection]", domain, "refresh unavailable");
  }
  return { domain, status: "unavailable" as const };
}

export async function getProjectionStatus(env: EdgeEnv, domain: ProjectionDomain) {
  try {
    const target = getProjectionSql(env, domain);
    if (!target) return { status: "unconfigured" };
    const [row] = await target(
      `SELECT "sourceAt"::text, "refreshedAt"::text,
         "payload" - 'tenants' AS "summary"
       FROM "VeyraiDomainProjection" WHERE "key"=$1`, [PROJECTION_KEY]
    );
    if (!row) return { status: "empty" };
    return { status: Date.now() - Date.parse(row.sourceAt) > 8 * 3600_000 ? "stale" : "current", ...row };
  } catch {
    return { status: "unavailable" };
  }
}

export async function runDomainProjectionSchedule(env: EdgeEnv) {
  return Promise.all([refreshDomainProjection(env, "analytics"), refreshDomainProjection(env, "assessments")]);
}
