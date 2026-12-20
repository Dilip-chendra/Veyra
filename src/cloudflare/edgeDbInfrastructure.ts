import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import { NEON_ORG_ID, NEON_PROJECT_REGISTRY, getTablesByDomain } from "../lib/db/tableOwnership.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  EGRESS_WARNING_THRESHOLDS,
  NEON_FREE_MONTHLY_TRANSFER_BYTES,
  getCoreSecondarySql,
  getCoreSql,
  getDomainMetricsSnapshot,
  isStagingRuntimeEnv,
} from "./edgeDbRouter.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  getEnvVar,
  jsonResponse,
} from "./edgeShared.ts";

import { getProjectionSql, getProjectionStatus, runDomainProjectionSchedule } from "./edgeDomainProjections.ts";

async function probeDbLatency(
  sql: ReturnType<typeof getCoreSql>,
  domain: string
): Promise<{
  connected: boolean;
  latencyMs: number | null;
  dbSizeBytes: number | null;
  tableCount: number | null;
  error: string | null;
}> {
  if (!sql) {
    return { connected: false, latencyMs: null, dbSizeBytes: null, tableCount: null, error: "Not configured" };
  }
  const t0 = Date.now();
  try {
    const rows = (await sql(
      `SELECT pg_database_size(current_database())::bigint AS bytes,
              (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS tbls`
    )) as Array<Record<string, any>>;
    return {
      connected: true,
      latencyMs: Date.now() - t0,
      dbSizeBytes: rows[0]?.bytes ? Number(rows[0].bytes) : null,
      tableCount: rows[0]?.tbls ? Number(rows[0].tbls) : null,
      error: null,
    };
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: Date.now() - t0,
      dbSizeBytes: null,
      tableCount: null,
      error: "Database probe failed",
    };
  }
}

async function fetchNeonOfficialMetrics(
  apiKey: string | undefined,
  projectId: string
): Promise<{
  source: "NEON_API_OFFICIAL" | "ISOLATE_ESTIMATE";
  dataTransferBytes: number | null;
  computeTimeSeconds: number | null;
  activeTimeSeconds: number | null;
  quotaRatioPct: number | null;
  alertLevel: "OK" | "50%" | "75%" | "90%" | "100%_EXHAUSTED";
} | null> {
  if (!apiKey) return null;
  try {
    const res = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(projectId)}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { project?: Record<string, any> };
    const p = json.project;
    if (!p) return null;
    const bytes = typeof p.data_transfer_bytes === "number" ? p.data_transfer_bytes : null;
    const ratio = bytes !== null ? bytes / NEON_FREE_MONTHLY_TRANSFER_BYTES : null;
    let alertLevel: "OK" | "50%" | "75%" | "90%" | "100%_EXHAUSTED" = "OK";
    if (ratio !== null) {
      if (ratio >= 1.0) alertLevel = "100%_EXHAUSTED";
      else if (ratio >= 0.9) alertLevel = "90%";
      else if (ratio >= 0.75) alertLevel = "75%";
      else if (ratio >= 0.5) alertLevel = "50%";
    }
    return {
      source: "NEON_API_OFFICIAL",
      dataTransferBytes: bytes,
      computeTimeSeconds: typeof p.compute_time_seconds === "number" ? p.compute_time_seconds : null,
      activeTimeSeconds: typeof p.active_time_seconds === "number" ? p.active_time_seconds : null,
      quotaRatioPct: ratio !== null ? Number((ratio * 100).toFixed(2)) : null,
      alertLevel,
    };
  } catch {
    return null;
  }
}

export async function handleAdminInfrastructureGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const url = new URL(req.url);
  const activeProbe = url.searchParams.get("probe") === "1";
  const isStaging = isStagingRuntimeEnv(env);
  const neonApiKey = getEnvVar(env, "NEON_API_KEY");

  const coreSql = getCoreSql(env);
  const secSql = getCoreSecondarySql(env);
  const safeProjectionSql = (domain: "analytics" | "assessments") => {
    try { return getProjectionSql(env, domain); } catch { return null; }
  };
  const assSql = safeProjectionSql("assessments");
  const anaSql = safeProjectionSql("analytics");

  const [coreProbe, secProbe, assProbe, anaProbe, migRow, analyticsProjection, assessmentProjection] = await Promise.all([
    activeProbe ? probeDbLatency(coreSql, "core_primary") : Promise.resolve(null),
    activeProbe ? probeDbLatency(secSql, "core_secondary") : Promise.resolve(null),
    activeProbe ? probeDbLatency(assSql, "assessments") : Promise.resolve(null),
    activeProbe ? probeDbLatency(anaSql, "analytics") : Promise.resolve(null),
    coreSql
      ? (coreSql(
          `SELECT "migration_name", "finished_at" FROM "_prisma_migrations" ORDER BY "started_at" DESC LIMIT 1`
        ).catch(() => []) as Promise<Array<Record<string, any>>>)
      : Promise.resolve([]),
    getProjectionStatus(env, "analytics"),
    getProjectionStatus(env, "assessments"),
  ]);

  const officialMetricsByProject = new Map<string, Awaited<ReturnType<typeof fetchNeonOfficialMetrics>>>();
  const observations = anaSql ? await anaSql(
    `SELECT "projectId", "observedAt"::text, "metrics" FROM "VeyraiInfrastructureObservation"`
  ).catch(() => []) : [];
  const observed = new Map(observations.map(row => [String(row.projectId), row]));
  const previous = anaSql ? await anaSql(
    `SELECT DISTINCT ON ("projectId") "projectId", "observedAt"::text, "metrics"
     FROM "VeyraiInfrastructureDaily" WHERE "day" < (NOW() AT TIME ZONE 'UTC')::date
     ORDER BY "projectId","day" DESC`
  ).catch(() => []) : [];
  const previousByProject = new Map(previous.map(row => [String(row.projectId), row]));
  const transferChange = (projectId: string) => {
    const current = observed.get(projectId)?.metrics?.official;
    const earlier = previousByProject.get(projectId)?.metrics?.official;
    if (!current || !earlier || current.consumptionPeriodStart !== earlier.consumptionPeriodStart ||
        typeof current.dataTransferBytes !== "number" || typeof earlier.dataTransferBytes !== "number" ||
        current.dataTransferBytes < earlier.dataTransferBytes) return null;
    return { bytes: current.dataTransferBytes - earlier.dataTransferBytes, since: previousByProject.get(projectId)?.observedAt };
  };
  if (neonApiKey && activeProbe) {
    await Promise.all(
      NEON_PROJECT_REGISTRY.filter((p) => isStaging ? p.domain === "staging" : true).map(async (p) => {
        const m = await fetchNeonOfficialMetrics(neonApiKey, p.projectId);
        officialMetricsByProject.set(p.projectId, m);
      })
    );
  }

  const probeMap: Record<string, any> = {
    core_primary: coreProbe,
    core_secondary: secProbe,
    assessments: assProbe,
    analytics: anaProbe,
  };

  const domains = NEON_PROJECT_REGISTRY.map((entry) => {
    if (entry.domain === "staging") {
      const observation = observed.get(entry.projectId);
      return {
        domain: "staging",
        projectId: entry.projectId,
        projectName: entry.projectName,
        purpose: entry.purpose,
        environment: isStaging ? "ACTIVE_STAGING" : "ISOLATED_STAGING",
        stagingIsolatedFromProduction: null,
        officialMetrics: officialMetricsByProject.get(entry.projectId) || observation?.metrics?.official || null,
        observationAt: observation?.observedAt || null,
        transferChange: transferChange(entry.projectId),
        connectivityStatus: observation?.metrics?.connectivityStatus || "UNPROBED",
        storageBytes: observation?.metrics?.storageBytes ?? null,
        tableCount: observation?.metrics?.tableCount ?? null,
        writableInNormalOperation: entry.writableInNormalOperation,
        assignedTableCount: 123,
      };
    }

    const snap = getDomainMetricsSnapshot(env, entry.domain);
    const projection = entry.domain === "analytics" ? analyticsProjection : entry.domain === "assessments" ? assessmentProjection : undefined;
    const probe = probeMap[entry.domain];
    const observation = observed.get(isStaging ? "proud-glitter-19363674" : entry.projectId);
    const official = officialMetricsByProject.get(isStaging ? "proud-glitter-19363674" : entry.projectId) || observation?.metrics?.official || null;
    const assignedTables = getTablesByDomain(entry.domain);

    return {
      domain: entry.domain,
      projectId: isStaging ? NEON_PROJECT_REGISTRY.find(p => p.domain === "staging")!.projectId : entry.projectId,
      projectName: isStaging ? "Veyrai-Staging" : entry.projectName,
      regionId: entry.regionId,
      branchName: entry.branchName,
      purpose: entry.purpose,
      configured: projection ? Boolean(entry.domain === "analytics" ? anaSql : assSql) : snap.configured,
      projection,
      observationAt: observation?.observedAt || null,
      transferChange: transferChange(isStaging ? "proud-glitter-19363674" : entry.projectId),
      isolatedEndpoint: projection ? Boolean(entry.domain === "analytics" ? anaSql : assSql) : snap.isolatedEndpoint,
      writable: entry.domain !== "core_secondary",
      circuitState: probe ? (probe.connected ? "HEALTHY" : "UNAVAILABLE") : snap.circuitState,
      connectivityStatus: probe?.connected
        ? "CONNECTED"
        : probe && probe.error !== "Not configured"
        ? "DISCONNECTED"
        : observation?.metrics?.connectivityStatus || "UNPROBED",
      queryLatencyMs: probe?.latencyMs ?? snap.lastLatencyMs,
      avgLatencyMs: snap.avgLatencyMs,
      isolateQueryCount: snap.queryCount,
      isolateEstimatedBytes: snap.estimatedResponseBytes,
      isolateErrorCount: snap.errorCount,
      lastSuccessAt: snap.lastSuccessAt,
      lastErrorAt: snap.lastErrorAt,
      lastErrorMessage: probe?.error ?? snap.lastErrorMessage,
      storageBytes: probe?.dbSizeBytes ?? observation?.metrics?.storageBytes ?? null,
      tableCount: probe?.tableCount ?? observation?.metrics?.tableCount ?? null,
      proposedTableCount: assignedTables.length,
      authoritativeTableCount: entry.domain === "core_primary" ? 123 : 0,
      officialMetrics: official,
      metricsAttribution: official
        ? "Official Neon API consumption + per-isolate Worker telemetry"
        : "Estimated per-isolate Worker query telemetry (set NEON_API_KEY for live provider quota sync)",
    };
  });

  const latestMigration = migRow[0]?.migration_name || null;

  return jsonResponse(
    {
      organizationId: NEON_ORG_ID,
      environmentMode: isStaging ? "staging" : "production",
      stagingProductionIsolationVerified: null,
      latestMigrationVersion: latestMigration,
      transferAllowanceBytes: NEON_FREE_MONTHLY_TRANSFER_BYTES,
      warningThresholdsPct: EGRESS_WARNING_THRESHOLDS.map((t) => t * 100),
      domains,
      backupStatus: observed.get("green-firefly-25912106")?.metrics?.backupStatus || { status: env.DR_VERIFIED_AT ? "VERIFIED_POINT_IN_TIME" : "UNVERIFIED_IN_RUNTIME", backupAt: env.DR_BACKUP_AT || null, verifiedAt: env.DR_VERIFIED_AT || null },
      domainSplitEnabled: isStaging && env.ENABLE_DATABASE_DOMAIN_SPLIT === "true",
      checkedAt: new Date().toISOString(),
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleAdminInfrastructurePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === "REFRESH_PROJECTIONS") {
    const projections = await runDomainProjectionSchedule(env);
    return jsonResponse({ projections }, 200, PRIVATE_NO_STORE_HEADERS);
  }
  if (body.action === "VERIFY_DR_PARITY") {
    const primary = getCoreSql(env);
    const secondary = getCoreSecondarySql(env);
    if (!primary || !secondary) {
      return jsonResponse(
        { error: "Core Primary and Core Secondary connections must both be configured." },
        503,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    const [pCounts, sCounts] = await Promise.all([
      primary(
        `SELECT (SELECT COUNT(*)::int FROM "User") AS users,
                (SELECT COUNT(*)::int FROM "Organization") AS orgs,
                (SELECT COUNT(*)::int FROM "Job") AS jobs`
      ),
      secondary(
        `SELECT (SELECT COUNT(*)::int FROM "User") AS users,
                (SELECT COUNT(*)::int FROM "Organization") AS orgs,
                (SELECT COUNT(*)::int FROM "Job") AS jobs`
      ),
    ]);
    return jsonResponse(
      {
        action: "VERIFY_DR_PARITY",
        primary: pCounts[0],
        secondary: sCounts[0],
        matchingSummaryCounts:
          Number(pCounts[0]?.users) === Number(sCounts[0]?.users) &&
          Number(pCounts[0]?.orgs) === Number(sCounts[0]?.orgs) &&
          Number(pCounts[0]?.jobs) === Number(sCounts[0]?.jobs),
        verifiedAt: new Date().toISOString(),
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  return jsonResponse({ error: "Unsupported infrastructure action." }, 400, PRIVATE_NO_STORE_HEADERS);
}
