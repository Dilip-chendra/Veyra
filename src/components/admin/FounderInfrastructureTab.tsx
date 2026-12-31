"use client";

import { useEffect, useState } from "react";

interface InfrastructureDomain {
  domain: string;
  projectName: string;
  purpose: string;
  activeRole?: string;
  isAuthoritativeWriter?: boolean;
  fenced?: boolean;
  writable?: boolean;
  readAvailable?: boolean;
  circuitState?: string;
  connectivityStatus?: string;
  queryLatencyMs?: number | null;
  errorRatePct?: number;
  tableCount?: number | null;
  isolateEstimatedBytes?: number;
  isolateQueryCount?: number;
  isolateErrorCount?: number;
  lastSuccessAt?: string | null;
  storageBytes?: number | null;
  observationAt?: string | null;
  remainingQuotaPct?: number | null;
  quotaResetAt?: string | null;
  transferChange?: { bytes: number; since: string } | null;
  projection?: {
    status: string;
    sourceAt?: string;
    summary?: Record<string, number>;
  };
  officialMetrics?: {
    dataTransferBytes: number | null;
    quotaRatioPct: number | null;
    alertLevel: string;
    computeTimeSeconds?: number | null;
  } | null;
}

interface MongoOperationalSummary {
  resourceId: "mongodb_atlas";
  provider: string;
  clusterName: string;
  databaseName: string;
  configured: boolean;
  state: string;
  flags: {
    enabled: boolean;
    telemetryEnabled: boolean;
    proctoringEnabled: boolean;
    reportProjectionsEnabled: boolean;
    transcriptsEnabled: boolean;
    simulationEnabled: boolean;
  };
  queueStats: {
    pendingCount: number;
    failedRetryCount: number;
    deliveredCount: number;
    deadLetterCount: number;
  };
  storageBytesUsed?: number | null;
  storageLimitBytes?: number;
  storageRatioPct?: number | null;
  totalDocuments?: number | null;
  activeCollections?: number | null;
  lastLatencyMs?: number | null;
  credits: {
    clusterTier: string;
    cloudProvider: string;
    mongoVersion: string;
    promotionalCreditsTotalUsd: number;
    creditsConsumedUsd: number;
    creditsRemainingUsd: number;
    monthlyPlanningBudgetUsd: number;
    creditsActivatedAt: string;
    creditsExpireAt: string;
    paymentMethodAttached: boolean;
    backupsEnabled: boolean;
    autoScalingEnabled: boolean;
    sourceAttribution: string;
  };
  connectivityNote?: string;
}

interface InfrastructureSnapshot {
  environmentMode: string;
  checkedAt: string;
  totalDatabases?: number;
  domainSplitEnabled: boolean;
  latestMigrationVersion: string | null;
  authority?: {
    activeWriter: string;
    epoch: number;
    fencedDomains: string[];
    failoverReason?: string | null;
    failbackStableChecks?: number;
    reconciliationVerified?: boolean;
  };
  incidents?: Array<{
    id: string;
    epoch: number;
    severity: string;
    triggerType: string;
    fromDomain?: string | null;
    toDomain?: string | null;
    errorCode?: string;
    reason: string;
    outcome: string;
    createdAt: string;
  }>;
  backupStatus?: {
    status: string;
    backupAt?: string;
    verifiedAt?: string;
    verifiedRows?: number;
    latestArchiveAt?: string;
    archiveFreshness?: string;
    backupResult?: string;
  };
  domains: InfrastructureDomain[];
  mongodb?: MongoOperationalSummary;
  systemIntegrity?: {
    checkedAt: string;
    overallStatus: "HEALTHY" | "ATTENTION_REQUIRED";
    totalMissingReferenceItems: number;
    tables: Array<{
      tableName: string;
      currentCount: number;
      expectedMinimum: number;
      healthy: boolean;
      missingItems: string[];
      notes: string;
    }>;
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
  } | null;
  aiProviders?: {
    cartesiaConfigured: boolean;
    policyMode: string;
  };
  cvDiagnostics?: {
    model: string;
    privacyGuarantee: string;
    confirmedThreshold: number;
    uncertainThreshold: number;
    sampleSizeEvents: number;
    activeEvents: number;
    unavailableEvents: number;
    errorCount: number;
    latestError?: string | null;
    confirmedPhoneFlags: number;
    uncertainDeviceFlags: number;
    medianInferenceLatencyMs: number | null;
    p95InferenceLatencyMs: number | null;
    medianModelLoadMs: number | null;
    detectedClasses: Array<{ className: string; count: number }>;
  };
}

export function FounderInfrastructureTab() {
  const [snapshot, setSnapshot] = useState<InfrastructureSnapshot | null>(null);
  const [mongoLive, setMongoLive] = useState<any>(null);
  const [actionMsg, setActionMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadSnapshot(probe = false) {
    try {
      const response = await fetch(
        probe ? "/api/admin/infrastructure?probe=1" : "/api/admin/infrastructure",
        { cache: "no-store" }
      );
      if (!response.ok) throw new Error("Infrastructure status unavailable.");
      setSnapshot(await response.json());
    } catch {
      if (probe) {
        setError("Infrastructure check failed. Any previously displayed results are stale.");
      }
    }
  }

  useEffect(() => {
    loadSnapshot(false).catch(() => {});
  }, []);

  async function probeMongoRuntime(action?: "ENSURE_SCHEMA" | "DRAIN_OUTBOX") {
    setBusy(true);
    setError("");
    setActionMsg("");
    try {
      const response = await fetch("/api/admin/infrastructure/mongo-probe", {
        method: action ? "POST" : "GET",
        headers: action ? { "Content-Type": "application/json" } : undefined,
        body: action ? JSON.stringify({ action }) : undefined,
        cache: "no-store",
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.error || "MongoDB probe unavailable.");
      setMongoLive(json);
      setActionMsg(action ? `MongoDB ${action} completed cleanly.` : "MongoDB live probe refreshed.");
    } catch (e: any) {
      setError(e?.message || "MongoDB probe failed.");
    } finally {
      setBusy(false);
    }
  }

  async function checkInfrastructure() {
    setBusy(true);
    setError("");
    setActionMsg("");
    try {
      await loadSnapshot(true);
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: string, extra?: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setActionMsg("");
    try {
      const res = await fetch("/api/admin/infrastructure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...(extra || {}) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Action failed");
      setActionMsg(`${action}: ${JSON.stringify(json.outcome || json.result || json.secondarySafety || json.projections || "OK")}`);
      await checkInfrastructure();
    } catch (e: any) {
      setError(e?.message || "Infrastructure operation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">High-Availability Database Control Center</h2>
          <p className="text-sm text-slate-400">
            Live multi-database routing, promotion epochs, quota guard thresholds, and controlled failover controls.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={checkInfrastructure}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? "Checking…" : "Probe All 6 Databases"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => probeMongoRuntime()}
            className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/40 disabled:opacity-50"
          >
            Probe MongoDB Runtime
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction("PREVIEW_FAILOVER")}
            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            Preview Failover Safety
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction("REPAIR_BASELINE", { dryRun: true })}
            className="rounded-xl border border-indigo-500/40 bg-indigo-950/30 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-900/40 disabled:opacity-50"
          >
            Dry-Run Baseline Check
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction("REPAIR_BASELINE", { dryRun: false })}
            className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50"
          >
            Repair Missing Reference Data
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction("CONTROLLED_FAILBACK", { confirmFailover: false })}
            className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/40 disabled:opacity-50"
          >
            Check Failback Readiness
          </button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-sm text-rose-300">{error}</p>}
      {actionMsg && <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-200 break-all">{actionMsg}</p>}

      {snapshot && (
        <>
          <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-xs text-slate-300 md:grid-cols-3">
            <div>
              <span className="text-slate-400">Authoritative Writer:</span>{" "}
              <strong className="text-emerald-300">{snapshot.authority?.activeWriter ?? "core_primary"}</strong>{" "}
              (Epoch #{snapshot.authority?.epoch ?? 1})
            </div>
            <div>
              <span className="text-slate-400">Fenced Domains:</span>{" "}
              <strong className="text-amber-300">{snapshot.authority?.fencedDomains?.join(", ") || "None"}</strong>
            </div>
            <div>
              <span className="text-slate-400">Environment / Checked:</span> {snapshot.environmentMode} ·{" "}
              {new Date(snapshot.checkedAt).toLocaleString()}
            </div>
            <div className="md:col-span-3 text-slate-400">
              Recovery baseline: {snapshot.backupStatus?.status ?? "Unverified"} · Verified{" "}
              {snapshot.backupStatus?.verifiedAt ?? "Unknown"} · Migration {snapshot.latestMigrationVersion ?? "Latest"}
            </div>
          </div>

          {snapshot.systemIntegrity && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white text-sm">
                    System Baseline Reference Data &amp; Job Publishing Integrity (Class A Only)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Knowledge Bank: {snapshot.systemIntegrity.knowledgeBank.totalItems} verified items (
                    {snapshot.systemIntegrity.knowledgeBank.technicalQaCount} Q&amp;A ·{" "}
                    {snapshot.systemIntegrity.knowledgeBank.codingChallengeCount} Coding ·{" "}
                    {snapshot.systemIntegrity.knowledgeBank.systemDesignCount} System Design) · Published Jobs:{" "}
                    {snapshot.systemIntegrity.publishingTelemetry.publishedJobs} · 7d Validation Failures:{" "}
                    {snapshot.systemIntegrity.publishingTelemetry.recentValidationFailures7d}
                    {snapshot.aiProviders ? ` · Voice AI: ${snapshot.aiProviders.cartesiaConfigured ? "Cartesia Ready" : "Unconfigured"}` : ""}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    snapshot.systemIntegrity.overallStatus === "HEALTHY"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {snapshot.systemIntegrity.overallStatus} ({snapshot.systemIntegrity.totalMissingReferenceItems} missing)
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {snapshot.systemIntegrity.tables.map((tbl) => (
                  <div
                    key={tbl.tableName}
                    className={`rounded-lg border p-2.5 ${
                      tbl.healthy
                        ? "border-slate-800 bg-slate-950/60"
                        : "border-amber-500/40 bg-amber-950/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-white">{tbl.tableName}</span>
                      <span className={tbl.healthy ? "text-emerald-300 font-mono" : "text-amber-300 font-mono"}>
                        {tbl.currentCount} / {tbl.expectedMinimum}+
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{tbl.notes}</p>
                    {tbl.missingItems.length > 0 && (
                      <p className="text-[10px] text-amber-300 mt-1 truncate">
                        Missing: {tbl.missingItems.slice(0, 4).join(", ")}
                        {tbl.missingItems.length > 4 ? ` (+${tbl.missingItems.length - 4})` : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {snapshot.domains.map((domain) => (
              <article key={domain.domain} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-white">
                      {domain.projectName} · {domain.domain.replaceAll("_", " ")}
                    </h3>
                    <p className="text-[11px] font-mono text-indigo-300">
                      {domain.activeRole ?? domain.domain.toUpperCase()} {domain.fenced ? "· FENCED" : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      domain.circuitState === "HEALTHY"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : domain.circuitState === "READ_ONLY"
                        ? "bg-sky-500/15 text-sky-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {domain.circuitState ?? domain.connectivityStatus ?? "UNPROBED"}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{domain.purpose}</p>
                <p className="text-sm text-slate-200">
                  {domain.connectivityStatus ?? "Unprobed"} · Read: {domain.readAvailable ? "Yes" : "No"} · Write:{" "}
                  {domain.writable ? "Yes" : "Blocked"} · {domain.queryLatencyMs ?? "—"} ms · {domain.tableCount ?? "—"} tables
                </p>
                <p className="text-xs text-slate-400">
                  Storage: {domain.storageBytes?.toLocaleString() ?? "—"} B · Error rate: {domain.errorRatePct ?? 0}% · Isolate:{" "}
                  {domain.isolateQueryCount ?? 0} q / {domain.isolateErrorCount ?? 0} err
                </p>
                {domain.officialMetrics ? (
                  <p className="text-xs text-slate-200">
                    Transfer: {domain.officialMetrics.dataTransferBytes?.toLocaleString() ?? "—"} B ({domain.officialMetrics.quotaRatioPct ?? "—"}% used ·{" "}
                    {domain.remainingQuotaPct ?? "—"}% free · {domain.officialMetrics.alertLevel}) · Reset:{" "}
                    {domain.quotaResetAt ? new Date(domain.quotaResetAt).toLocaleDateString() : "2027-01-01"}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">Remaining quota synced when NEON_API_KEY is attached.</p>
                )}
                {domain.projection && (
                  <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
                    Projection: {domain.projection.status} · {domain.projection.sourceAt ?? "—"}
                  </div>
                )}
              </article>
            ))}

            {snapshot.mongodb && (
              <article className="rounded-xl border border-emerald-500/30 bg-slate-900/70 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-white">
                      {snapshot.mongodb.clusterName} ({snapshot.mongodb.databaseName}) · mongodb atlas (#6)
                    </h3>
                    <p className="text-[11px] font-mono text-emerald-300">
                      NON-AUTHORITATIVE OPERATIONAL TIER · INDEPENDENT OF SQL HA EPOCH
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      (mongoLive?.snapshot?.state ?? snapshot.mongodb.state) === "HEALTHY"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : (mongoLive?.snapshot?.state ?? snapshot.mongodb.state) === "DISABLED"
                        ? "bg-slate-700/60 text-slate-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {mongoLive?.snapshot?.state ?? snapshot.mongodb.state}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {snapshot.mongodb.credits.clusterTier} · {snapshot.mongodb.credits.cloudProvider} · MongoDB v{snapshot.mongodb.credits.mongoVersion}
                </p>
                <p className="text-sm text-slate-200">
                  Configured: {snapshot.mongodb.configured ? "Yes" : "No"} · Enabled:{" "}
                  {snapshot.mongodb.flags.enabled ? "ON" : "OFF (Safe Default)"} · Telemetry:{" "}
                  {snapshot.mongodb.flags.telemetryEnabled ? "ON" : "OFF"} · Latency:{" "}
                  {mongoLive?.snapshot?.lastLatencyMs ?? snapshot.mongodb.lastLatencyMs ?? "—"} ms
                </p>
                <p className="text-xs text-slate-400">
                  Storage: {mongoLive?.snapshot?.storageBytesUsed ?? "—"} B / 512 MiB ({mongoLive?.snapshot?.storageRatioPct ?? "—"}%) · Outbox Backlog:{" "}
                  {mongoLive?.queueStats?.pendingCount ?? snapshot.mongodb.queueStats.pendingCount} pending ·{" "}
                  {mongoLive?.queueStats?.deadLetterCount ?? snapshot.mongodb.queueStats.deadLetterCount} DLQ
                </p>
                <p className="text-xs text-emerald-200/90">
                  Credits ({snapshot.mongodb.credits.sourceAttribution}): ${snapshot.mongodb.credits.creditsRemainingUsd} remaining / ${snapshot.mongodb.credits.promotionalCreditsTotalUsd} total (exp. {snapshot.mongodb.credits.creditsExpireAt}) · Card: {snapshot.mongodb.credits.paymentMethodAttached ? "Yes" : "Not attached"}
                </p>
                {snapshot.mongodb.connectivityNote && (
                  <p className="text-[11px] text-slate-400 border-t border-slate-800 pt-1.5">
                    {snapshot.mongodb.connectivityNote}
                  </p>
                )}
              </article>
            )}
          </div>

          {snapshot.cvDiagnostics && (
            <div className="rounded-xl border border-indigo-500/30 bg-slate-900/70 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Secondary Device Detector &amp; CV Health ({snapshot.cvDiagnostics.model})
                  </h3>
                  <p className="text-xs text-slate-400">{snapshot.cvDiagnostics.privacyGuarantee}</p>
                </div>
                <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-300">
                  Thresholds: {snapshot.cvDiagnostics.uncertainThreshold}–{snapshot.cvDiagnostics.confirmedThreshold}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <span className="text-slate-400 block">Active Scans</span>
                  <strong className="text-emerald-300 font-mono">{snapshot.cvDiagnostics.activeEvents}</strong>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <span className="text-slate-400 block">Unavailable / Err</span>
                  <strong className="text-amber-300 font-mono">
                    {snapshot.cvDiagnostics.unavailableEvents} ({snapshot.cvDiagnostics.errorCount})
                  </strong>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <span className="text-slate-400 block">Median Inference</span>
                  <strong className="text-white font-mono">
                    {snapshot.cvDiagnostics.medianInferenceLatencyMs ?? "—"} ms
                  </strong>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <span className="text-slate-400 block">p95 Inference</span>
                  <strong className="text-white font-mono">
                    {snapshot.cvDiagnostics.p95InferenceLatencyMs ?? "—"} ms
                  </strong>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <span className="text-slate-400 block">Confirmed Phones</span>
                  <strong className="text-sky-300 font-mono">{snapshot.cvDiagnostics.confirmedPhoneFlags}</strong>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <span className="text-slate-400 block">Uncertain Cues</span>
                  <strong className="text-slate-200 font-mono">{snapshot.cvDiagnostics.uncertainDeviceFlags}</strong>
                </div>
              </div>
              {snapshot.cvDiagnostics.detectedClasses.length > 0 && (
                <p className="text-[11px] text-slate-300">
                  Observed COCO classes (last {snapshot.cvDiagnostics.sampleSizeEvents} events):{" "}
                  {snapshot.cvDiagnostics.detectedClasses.map((c) => `${c.className} (${c.count})`).join(" · ")}
                </p>
              )}
              {snapshot.cvDiagnostics.latestError && (
                <p className="text-[11px] text-amber-300">Latest loader issue: {snapshot.cvDiagnostics.latestError}</p>
              )}
            </div>
          )}

          {Array.isArray(snapshot.incidents) && snapshot.incidents.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
              <h3 className="text-sm font-bold text-white">Recent HA Incidents & Failover History</h3>
              <ul className="space-y-1 text-xs text-slate-300">
                {snapshot.incidents.map((inc) => (
                  <li key={inc.id} className="border-b border-slate-800/80 pb-1">
                    <span className="font-mono text-amber-300">[{inc.severity}]</span> {inc.triggerType} ({inc.fromDomain || "—"} →{" "}
                    {inc.toDomain || "—"}, Epoch #{inc.epoch}) — {inc.reason} [{inc.outcome}]
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
