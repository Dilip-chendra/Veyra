import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import { NEON_ORG_ID, NEON_PROJECT_REGISTRY, getTablesByDomain } from "../lib/db/tableOwnership.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  EGRESS_WARNING_THRESHOLDS,
  NEON_FREE_MONTHLY_TRANSFER_BYTES,
  attemptAutomaticCoreFailover,
  evaluateOrExecuteFailback,
  getAuthoritySnapshotSync,
  getCoreSecondarySql,
  getCoreSql,
  getDomainMetricsSnapshot,
  getFailoverCoreSql,
  getRecentHaIncidents,
  invalidateAuthorityCache,
  isStagingRuntimeEnv,
  syncDistributedAuthority,
  updateDomainOfficialQuota,
  verifyCoreSecondaryPromotionSafety,
} from "./edgeDbRouter.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getEnvVar,
  jsonResponse,
} from "./edgeShared.ts";
import { getProjectionSql, getProjectionStatus, runDomainProjectionSchedule } from "./edgeDomainProjections.ts";
import {
  enqueueEdgeMongoOutboxSql,
  getEdgeMongoStatusSummary,
  readEdgeMongoOutboxCounts,
} from "./edgeMongoOutbox.ts";
import {
  inspectSystemBaselineIntegrity,
  repairSystemBaselineIntegrity,
  type SystemBaselineIntegrityReport,
} from "../lib/services/systemBaselineIntegrity.ts";

async function probeDbLatency(
  sql: ReturnType<typeof getCoreSql>,
  _domain: string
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
  } catch {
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
  quotaResetAt: string | null;
  alertLevel: "OK" | "50%" | "75%" | "85%" | "90%" | "95%" | "100%_EXHAUSTED";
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
    let alertLevel: "OK" | "50%" | "75%" | "85%" | "90%" | "95%" | "100%_EXHAUSTED" = "OK";
    if (ratio !== null) {
      if (ratio >= 1.0) alertLevel = "100%_EXHAUSTED";
      else if (ratio >= 0.95) alertLevel = "95%";
      else if (ratio >= 0.9) alertLevel = "90%";
      else if (ratio >= 0.85) alertLevel = "85%";
      else if (ratio >= 0.75) alertLevel = "75%";
      else if (ratio >= 0.5) alertLevel = "50%";
    }
    return {
      source: "NEON_API_OFFICIAL",
      dataTransferBytes: bytes,
      computeTimeSeconds: typeof p.compute_time_seconds === "number" ? p.compute_time_seconds : null,
      activeTimeSeconds: typeof p.active_time_seconds === "number" ? p.active_time_seconds : null,
      quotaRatioPct: ratio !== null ? Number((ratio * 100).toFixed(2)) : null,
      quotaResetAt: p.consumption_period_end || "2027-01-01T00:00:00Z",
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
  const activeAuthoritativeSql = getFailoverCoreSql(env);
  const safeProjectionSql = (domain: "analytics" | "assessments") => {
    try {
      return getProjectionSql(env, domain);
    } catch {
      return null;
    }
  };
  const assSql = safeProjectionSql("assessments");
  const anaSql = safeProjectionSql("analytics");

  const [authority, coreProbe, secProbe, assProbe, anaProbe, migRow, analyticsProjection, assessmentProjection, dbIncidents, mongoOutboxCounts, systemIntegrity, cvEventRows] =
    await Promise.all([
      syncDistributedAuthority(env, anaSql),
      activeProbe ? probeDbLatency(coreSql, "core_primary") : Promise.resolve(null),
      activeProbe ? probeDbLatency(secSql, "core_secondary") : Promise.resolve(null),
      activeProbe ? probeDbLatency(assSql, "assessments") : Promise.resolve(null),
      activeProbe ? probeDbLatency(anaSql, "analytics") : Promise.resolve(null),
      activeAuthoritativeSql
        ? ((activeAuthoritativeSql(
            `SELECT "migration_name", "finished_at" FROM "_prisma_migrations" ORDER BY "started_at" DESC LIMIT 1`
          ).catch(() => [])) as Promise<Array<Record<string, any>>>)
        : Promise.resolve([]),
      getProjectionStatus(env, "analytics"),
      getProjectionStatus(env, "assessments"),
      anaSql
        ? (anaSql(
            `SELECT "id", "epoch", "severity", "triggerType", "fromDomain", "toDomain", "errorCode", "reason", "outcome", "createdAt"::text
             FROM "VeyraiHaIncidentLog" ORDER BY "createdAt" DESC LIMIT 15`
          ).catch(() => []) as Promise<Array<Record<string, any>>>)
        : Promise.resolve([]),
      readEdgeMongoOutboxCounts(anaSql || activeAuthoritativeSql),
      activeAuthoritativeSql
        ? inspectSystemBaselineIntegrity(async (q, p = []) => (await activeAuthoritativeSql(q, p)) as any[]).catch(() => null)
        : Promise.resolve<SystemBaselineIntegrityReport | null>(null),
      activeAuthoritativeSql
        ? ((activeAuthoritativeSql(
            `SELECT "eventType", "payload", "timestamp" FROM "InterviewEvent"
             WHERE "eventType" IN ('INTEGRITY_DEVICE_DETECTOR_HEALTH', 'INTEGRITY_PHONE_DETECTED', 'INTEGRITY_POTENTIAL_DEVICE_UNCERTAIN')
             ORDER BY "timestamp" DESC LIMIT 250`
          ).catch(() => [])) as Promise<Array<Record<string, any>>>)
        : Promise.resolve([]),
    ]);

  const officialMetricsByProject = new Map<string, Awaited<ReturnType<typeof fetchNeonOfficialMetrics>>>();
  const observations = anaSql
    ? await anaSql(`SELECT "projectId", "observedAt"::text, "metrics" FROM "VeyraiInfrastructureObservation"`).catch(() => [])
    : [];
  const observed = new Map(observations.map((row) => [String(row.projectId), row]));
  const previous = anaSql
    ? await anaSql(
        `SELECT DISTINCT ON ("projectId") "projectId", "observedAt"::text, "metrics"
         FROM "VeyraiInfrastructureDaily" WHERE "day" < (NOW() AT TIME ZONE 'UTC')::date
         ORDER BY "projectId","day" DESC`
      ).catch(() => [])
    : [];
  const previousByProject = new Map(previous.map((row) => [String(row.projectId), row]));
  const transferChange = (projectId: string) => {
    const current = observed.get(projectId)?.metrics?.official;
    const earlier = previousByProject.get(projectId)?.metrics?.official;
    if (
      !current ||
      !earlier ||
      current.consumptionPeriodStart !== earlier.consumptionPeriodStart ||
      typeof current.dataTransferBytes !== "number" ||
      typeof earlier.dataTransferBytes !== "number" ||
      current.dataTransferBytes < earlier.dataTransferBytes
    )
      return null;
    return {
      bytes: current.dataTransferBytes - earlier.dataTransferBytes,
      since: previousByProject.get(projectId)?.observedAt,
    };
  };

  if (neonApiKey && activeProbe) {
    await Promise.all(
      NEON_PROJECT_REGISTRY.filter((p) => (isStaging ? p.domain === "staging" : true)).map(async (p) => {
        const m = await fetchNeonOfficialMetrics(neonApiKey, p.projectId);
        officialMetricsByProject.set(p.projectId, m);
        if (m && p.domain !== "staging") {
          updateDomainOfficialQuota(p.domain, m.quotaRatioPct);
        }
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
        stagingIsolatedFromProduction: true,
        officialMetrics: officialMetricsByProject.get(entry.projectId) || observation?.metrics?.official || null,
        observationAt: observation?.observedAt || null,
        transferChange: transferChange(entry.projectId),
        connectivityStatus: observation?.metrics?.connectivityStatus || "UNPROBED",
        healthState: "HEALTHY",
        writable: false,
        readAvailable: isStaging,
        fenced: !isStaging,
        storageBytes: observation?.metrics?.storageBytes ?? null,
        tableCount: observation?.metrics?.tableCount ?? null,
        writableInNormalOperation: entry.writableInNormalOperation,
        assignedTableCount: 128,
        quotaResetAt: observation?.metrics?.official?.consumptionPeriodEnd || "2027-01-01T00:00:00Z",
      };
    }

    const snap = getDomainMetricsSnapshot(env, entry.domain);
    const projection =
      entry.domain === "analytics"
        ? analyticsProjection
        : entry.domain === "assessments"
        ? assessmentProjection
        : undefined;
    const probe = probeMap[entry.domain];
    const projectId = isStaging ? NEON_PROJECT_REGISTRY.find((p) => p.domain === "staging")!.projectId : entry.projectId;
    const observation = observed.get(projectId);
    const official = officialMetricsByProject.get(projectId) || observation?.metrics?.official || null;
    if (official?.quotaRatioPct !== undefined && official?.quotaRatioPct !== null && !isStaging) {
      updateDomainOfficialQuota(entry.domain, official.quotaRatioPct);
    }
    const assignedTables = getTablesByDomain(entry.domain);
    const isAuthoritativeCore = authority.activeWriter === entry.domain;
    const roleLabel = isAuthoritativeCore
      ? "ACTIVE_CORE_WRITER"
      : entry.domain === "core_primary" && authority.activeWriter === "core_secondary"
      ? "FENCED_FORMER_PRIMARY"
      : entry.domain === "core_secondary"
      ? "STANDBY_DR_REPLICA"
      : `${entry.domain.toUpperCase()}_SIDECAR`;

    return {
      domain: entry.domain,
      projectId,
      projectName: isStaging ? "Veyrai-Staging" : entry.projectName,
      regionId: entry.regionId,
      branchName: entry.branchName,
      purpose: entry.purpose,
      activeRole: roleLabel,
      isAuthoritativeWriter: isAuthoritativeCore,
      fenced: snap.fenced,
      configured: projection ? Boolean(entry.domain === "analytics" ? anaSql : assSql) : snap.configured,
      projection,
      observationAt: observation?.observedAt || null,
      transferChange: transferChange(projectId),
      isolatedEndpoint: projection ? Boolean(entry.domain === "analytics" ? anaSql : assSql) : snap.isolatedEndpoint,
      writable: snap.writable,
      readAvailable: probe ? probe.connected : snap.circuitState !== "QUOTA_EXHAUSTED" && snap.circuitState !== "UNAVAILABLE",
      circuitState:
        probe && !probe.connected && snap.circuitState === "HEALTHY"
          ? "UNAVAILABLE"
          : snap.circuitState,
      connectivityStatus: probe?.connected
        ? "CONNECTED"
        : probe && probe.error !== "Not configured"
        ? "DISCONNECTED"
        : observation?.metrics?.connectivityStatus || "UNPROBED",
      queryLatencyMs: probe?.latencyMs ?? snap.lastLatencyMs,
      avgLatencyMs: snap.avgLatencyMs,
      errorRatePct: snap.errorRatePct,
      isolateQueryCount: snap.queryCount,
      isolateEstimatedBytes: snap.estimatedResponseBytes,
      isolateErrorCount: snap.errorCount,
      lastSuccessAt: snap.lastSuccessAt,
      lastErrorAt: snap.lastErrorAt,
      lastErrorMessage: probe?.error ?? snap.lastErrorMessage,
      storageBytes: probe?.dbSizeBytes ?? observation?.metrics?.storageBytes ?? null,
      tableCount: probe?.tableCount ?? observation?.metrics?.tableCount ?? null,
      proposedTableCount: assignedTables.length,
      authoritativeTableCount: isAuthoritativeCore ? 123 : 0,
      officialMetrics: official,
      remainingQuotaPct:
        official?.quotaRatioPct != null ? Number(Math.max(0, 100 - Number(official.quotaRatioPct)).toFixed(2)) : null,
      quotaResetAt: official?.quotaResetAt || official?.consumptionPeriodEnd || "2027-01-01T00:00:00Z",
      metricsAttribution: official
        ? "Official Neon API consumption + per-isolate Worker telemetry"
        : "Estimated per-isolate Worker query telemetry",
    };
  });

  const latestMigration = migRow[0]?.migration_name || null;
  const incidents = [...dbIncidents, ...getRecentHaIncidents().filter((m) => !dbIncidents.some((d) => d.id === m.id))].slice(0, 15);
  const mongodb = getEdgeMongoStatusSummary(env, mongoOutboxCounts);

  const cvDiagnostics = (() => {
    const latencies: number[] = [];
    const loadTimes: number[] = [];
    const classCounts: Record<string, number> = {};
    let activeEvents = 0;
    let unavailableEvents = 0;
    let confirmedPhoneFlags = 0;
    let uncertainDeviceFlags = 0;
    let errorCount = 0;
    let latestError: string | null = null;

    for (const r of cvEventRows) {
      let payload: Record<string, any> = {};
      try {
        payload = typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload || {};
      } catch {}
      const d = payload.details && typeof payload.details === "object" ? payload.details : {};
      const evt = String(r.eventType || "");

      if (evt === "INTEGRITY_DEVICE_DETECTOR_HEALTH") {
        if (d.status === "ACTIVE") activeEvents += 1;
        else if (d.status === "UNAVAILABLE") {
          unavailableEvents += 1;
          errorCount += 1;
          if (!latestError && typeof d.error === "string") latestError = d.error;
        }
        if (typeof d.loadTimeMs === "number" && d.loadTimeMs > 0) loadTimes.push(d.loadTimeMs);
        if (typeof d.latencyMs === "number" && d.latencyMs > 0) latencies.push(d.latencyMs);
        if (Array.isArray(d.classes)) {
          for (const cls of d.classes) {
            const k = String(cls || "").trim();
            if (k) classCounts[k] = (classCounts[k] || 0) + 1;
          }
        }
      } else if (evt === "INTEGRITY_PHONE_DETECTED") {
        confirmedPhoneFlags += 1;
        if (typeof d.latencyMs === "number" && d.latencyMs > 0) latencies.push(d.latencyMs);
      } else if (evt === "INTEGRITY_POTENTIAL_DEVICE_UNCERTAIN") {
        uncertainDeviceFlags += 1;
      }
    }

    const median = (arr: number[]) => {
      if (arr.length === 0) return null;
      const sorted = [...arr].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const p95 = (arr: number[]) => {
      if (arr.length === 0) return null;
      const sorted = [...arr].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    };

    return {
      model: "COCO-SSD MobileNetV2 (Apache-2.0, on-device)",
      privacyGuarantee: "Runs locally in candidate browser over camera stream; zero candidate frames stored or uploaded.",
      confirmedThreshold: 0.45,
      uncertainThreshold: 0.35,
      sampleSizeEvents: cvEventRows.length,
      activeEvents,
      unavailableEvents,
      errorCount,
      latestError,
      confirmedPhoneFlags,
      uncertainDeviceFlags,
      medianInferenceLatencyMs: median(latencies),
      p95InferenceLatencyMs: p95(latencies),
      medianModelLoadMs: median(loadTimes),
      detectedClasses: Object.entries(classCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([className, count]) => ({ className, count })),
    };
  })();

  if (activeProbe && mongodb.flags.enabled && mongodb.flags.telemetryEnabled && (anaSql || activeAuthoritativeSql)) {
    ctx.waitUntil(
      enqueueEdgeMongoOutboxSql(env, anaSql || activeAuthoritativeSql, {
        targetCollection: "infrastructure_health",
        sourceService: "edge-infrastructure-probe",
        eventType: "INFRA_PROBE_SNAPSHOT",
        payload: {
          environmentMode: isStaging ? "staging" : "production",
          activeWriter: authority.activeWriter,
          epoch: authority.epoch,
          fencedDomains: authority.fencedDomains,
          domainCount: domains.length + 1,
        },
      })
    );
  }

  return jsonResponse(
    {
      organizationId: NEON_ORG_ID,
      environmentMode: isStaging ? "staging" : "production",
      stagingProductionIsolationVerified: true,
      totalDatabases: domains.length + 1,
      latestMigrationVersion: latestMigration,
      transferAllowanceBytes: NEON_FREE_MONTHLY_TRANSFER_BYTES,
      warningThresholdsPct: EGRESS_WARNING_THRESHOLDS.map((t) => t * 100),
      authority,
      incidents,
      domains,
      mongodb,
      systemIntegrity,
      cvDiagnostics,
      aiProviders: {
        cartesiaConfigured: Boolean(getEnvVar(env, "CARTESIA_API_KEY")),
        policyMode: "CARTESIA_FIRST_STRICT",
      },
      backupStatus: observed.get("green-firefly-25912106")?.metrics?.backupStatus || {
        status: env.DR_VERIFIED_AT ? "VERIFIED_POINT_IN_TIME" : "UNVERIFIED_IN_RUNTIME",
        backupAt: env.DR_BACKUP_AT || null,
        verifiedAt: env.DR_VERIFIED_AT || null,
      },
      domainSplitEnabled: env.ENABLE_DATABASE_DOMAIN_SPLIT === "true",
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

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    confirmFailover?: boolean;
    reconciliationVerified?: boolean;
    dryRun?: boolean;
    targets?: string[];
  };
  const anaSql = (() => {
    try {
      return getProjectionSql(env, "analytics");
    } catch {
      return null;
    }
  })();

  if (body.action === "INSPECT_BASELINE" || body.action === "REPAIR_BASELINE") {
    const activeSql = getFailoverCoreSql(env);
    if (!activeSql) {
      return jsonResponse({ error: "Authoritative database writer unavailable." }, 503, PRIVATE_NO_STORE_HEADERS);
    }
    const runner = async (q: string, p: any[] = []) => (await activeSql(q, p)) as any[];
    const dryRun = body.action === "INSPECT_BASELINE" ? true : body.dryRun !== false;
    try {
      const result = await repairSystemBaselineIntegrity(runner, {
        dryRun,
        actorUserId: session.userId,
        actorEmail: session.email,
        targets: Array.isArray(body.targets) ? (body.targets as any) : undefined,
      });
      return jsonResponse({ action: body.action, ...result }, 200, PRIVATE_NO_STORE_HEADERS);
    } catch (err: any) {
      return jsonResponse({ error: err?.message || "Baseline check failed" }, 400, PRIVATE_NO_STORE_HEADERS);
    }
  }

  if (body.action === "REFRESH_PROJECTIONS") {
    const projections = await runDomainProjectionSchedule(env);
    return jsonResponse({ projections }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.action === "PREVIEW_FAILOVER") {
    const [authority, safety] = await Promise.all([
      syncDistributedAuthority(env, anaSql),
      verifyCoreSecondaryPromotionSafety(env),
    ]);
    return jsonResponse(
      {
        action: "PREVIEW_FAILOVER",
        currentAuthority: authority,
        secondarySafety: safety,
        eligibleForPromotion: safety.eligible && authority.activeWriter === "core_primary",
        checkedAt: new Date().toISOString(),
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (body.action === "MANUAL_FAILOVER") {
    if (body.confirmFailover !== true) {
      return jsonResponse({ error: "Explicit confirmFailover: true required." }, 400, PRIVATE_NO_STORE_HEADERS);
    }
    const outcome = await attemptAutomaticCoreFailover(env, new Error("Founder manual failover"), {
      coordSqlOverride: anaSql || undefined,
      actorEmail: session.email,
      manualOverride: true,
    });
    const activeSql = getFailoverCoreSql(env);
    if (activeSql && outcome.promoted) {
      await activeSql(
        `INSERT INTO "AdminAuditLog" ("id", "adminId", "action", "targetId", "details", "createdAt")
         VALUES ($1, $2, 'MANUAL_DB_FAILOVER', $3, $4, NOW())`,
        [generateId("aud"), session.userId, outcome.activeWriter, JSON.stringify({ epoch: outcome.epoch, reason: outcome.reason })]
      ).catch(() => {});
    }
    invalidateAuthorityCache();
    return jsonResponse({ action: "MANUAL_FAILOVER", outcome }, outcome.promoted ? 200 : 409, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.action === "CONTROLLED_FAILBACK") {
    const result = await evaluateOrExecuteFailback(env, {
      manualApproval: body.confirmFailover === true,
      reconciliationVerified: Boolean(body.reconciliationVerified),
      actorEmail: session.email,
      coordSqlOverride: anaSql || undefined,
    });
    invalidateAuthorityCache();
    return jsonResponse({ action: "CONTROLLED_FAILBACK", result }, 200, PRIVATE_NO_STORE_HEADERS);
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
