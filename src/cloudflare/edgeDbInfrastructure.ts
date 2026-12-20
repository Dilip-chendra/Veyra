import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import { NEON_ORG_ID, NEON_PROJECT_REGISTRY, getTablesByDomain } from "../lib/db/tableOwnership.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  EGRESS_WARNING_THRESHOLDS,
  NEON_FREE_MONTHLY_TRANSFER_BYTES,
  getAnalyticsSql,
  getAssessmentsSql,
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

// Isolate cache for decoded company logos to avoid repeated Neon DB egress
const companyLogoCache = new Map<
  string,
  { expiresAt: number; contentType: string; bytes: Uint8Array; redirectUrl?: string }
>();
const LOGO_CACHE_TTL_MS = 3_600_000; // 1 hour in-isolate cache

const PUBLIC_LOGO_HEADERS: Record<string, string> = {
  "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
};

function decodeBase64DataUrl(dataUrl: string): { contentType: string; bytes: Uint8Array } | null {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  const contentType = m[1];
  const binStr = atob(m[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { contentType, bytes };
}

export async function handleCompanyLogoGet(slug: string, env: EdgeEnv): Promise<Response> {
  const cleanSlug = decodeURIComponent(slug || "").trim().toLowerCase();
  if (!cleanSlug || cleanSlug.length > 120) {
    return new Response("Not Found", { status: 404 });
  }

  const nowMs = Date.now();
  const cached = companyLogoCache.get(cleanSlug);
  if (cached && cached.expiresAt > nowMs) {
    if (cached.redirectUrl) {
      return Response.redirect(cached.redirectUrl, 302);
    }
    return new Response(cached.bytes as unknown as BodyInit, {
      status: 200,
      headers: { "Content-Type": cached.contentType, ...PUBLIC_LOGO_HEADERS },
    });
  }

  const sql = getCoreSql(env);
  if (!sql) return new Response("Database unavailable", { status: 503 });

  const rows = (await sql(
    `SELECT "logoUrl" FROM "Company" WHERE LOWER("slug") = $1 LIMIT 1`,
    [cleanSlug]
  )) as Array<{ logoUrl?: string | null }>;

  const raw = rows[0]?.logoUrl ? String(rows[0].logoUrl).trim() : "";
  if (!raw) {
    return new Response("Not Found", { status: 404 });
  }

  if (raw.startsWith("https://") || (raw.startsWith("/") && !raw.startsWith("//"))) {
    if (companyLogoCache.size > 200) companyLogoCache.clear();
    companyLogoCache.set(cleanSlug, {
      expiresAt: nowMs + LOGO_CACHE_TTL_MS,
      contentType: "text/plain",
      bytes: new Uint8Array(0),
      redirectUrl: raw,
    });
    return Response.redirect(raw, 302);
  }

  const decoded = decodeBase64DataUrl(raw);
  if (!decoded) {
    return new Response("Unsupported logo format", { status: 404 });
  }

  if (companyLogoCache.size > 200) companyLogoCache.clear();
  companyLogoCache.set(cleanSlug, {
    expiresAt: nowMs + LOGO_CACHE_TTL_MS,
    contentType: decoded.contentType,
    bytes: decoded.bytes,
  });

  return new Response(decoded.bytes as unknown as BodyInit, {
    status: 200,
    headers: { "Content-Type": decoded.contentType, ...PUBLIC_LOGO_HEADERS },
  });
}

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
  const assSql = getAssessmentsSql(env);
  const anaSql = getAnalyticsSql(env);

  const [coreProbe, secProbe, assProbe, anaProbe, migRow] = await Promise.all([
    activeProbe ? probeDbLatency(coreSql, "core_primary") : Promise.resolve(null),
    activeProbe ? probeDbLatency(secSql, "core_secondary") : Promise.resolve(null),
    activeProbe ? probeDbLatency(assSql, "assessments") : Promise.resolve(null),
    activeProbe ? probeDbLatency(anaSql, "analytics") : Promise.resolve(null),
    coreSql
      ? (coreSql(
          `SELECT "migration_name", "finished_at" FROM "_prisma_migrations" ORDER BY "started_at" DESC LIMIT 1`
        ).catch(() => []) as Promise<Array<Record<string, any>>>)
      : Promise.resolve([]),
  ]);

  const officialMetricsByProject = new Map<string, Awaited<ReturnType<typeof fetchNeonOfficialMetrics>>>();
  if (neonApiKey && activeProbe) {
    await Promise.all(
      NEON_PROJECT_REGISTRY.filter((p) => isStaging ? p.domain === "staging" : p.domain !== "staging").map(async (p) => {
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
      return {
        domain: "staging",
        projectId: entry.projectId,
        projectName: entry.projectName,
        purpose: entry.purpose,
        environment: isStaging ? "ACTIVE_STAGING" : "ISOLATED_STAGING",
        stagingIsolatedFromProduction: null,
        writableInNormalOperation: entry.writableInNormalOperation,
        assignedTableCount: 123,
      };
    }

    const snap = getDomainMetricsSnapshot(env, entry.domain);
    const probe = probeMap[entry.domain];
    const official = officialMetricsByProject.get(isStaging ? NEON_PROJECT_REGISTRY.find(p => p.domain === "staging")!.projectId : entry.projectId) || null;
    const assignedTables = getTablesByDomain(entry.domain);

    return {
      domain: entry.domain,
      projectId: isStaging ? NEON_PROJECT_REGISTRY.find(p => p.domain === "staging")!.projectId : entry.projectId,
      projectName: isStaging ? "Veyrai-Staging" : entry.projectName,
      regionId: entry.regionId,
      branchName: entry.branchName,
      purpose: entry.purpose,
      configured: snap.configured,
      host: snap.host,
      databaseName: snap.databaseName,
      isolatedEndpoint: snap.isolatedEndpoint,
      writable: snap.writable,
      circuitState: probe ? (probe.connected ? "HEALTHY" : "UNAVAILABLE") : snap.circuitState,
      connectivityStatus: probe ? (probe.connected ? "CONNECTED" : "DISCONNECTED") : snap.configured ? "CONFIGURED" : "UNCONFIGURED",
      queryLatencyMs: probe?.latencyMs ?? snap.lastLatencyMs,
      avgLatencyMs: snap.avgLatencyMs,
      isolateQueryCount: snap.queryCount,
      isolateEstimatedBytes: snap.estimatedResponseBytes,
      isolateErrorCount: snap.errorCount,
      lastSuccessAt: snap.lastSuccessAt,
      lastErrorAt: snap.lastErrorAt,
      lastErrorMessage: probe?.error ?? snap.lastErrorMessage,
      storageBytes: probe?.dbSizeBytes ?? null,
      tableCount: probe?.tableCount ?? null,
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
      backupStatus: { status: "UNVERIFIED_IN_RUNTIME" },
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
