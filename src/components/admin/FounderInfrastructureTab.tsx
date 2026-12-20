"use client";

import { useState } from "react";

interface InfrastructureDomain {
  domain: string;
  projectName: string;
  purpose: string;
  connectivityStatus?: string;
  queryLatencyMs?: number | null;
  tableCount?: number | null;
  isolateEstimatedBytes?: number;
  isolateQueryCount?: number;
  isolateErrorCount?: number;
  lastSuccessAt?: string | null;
  storageBytes?: number | null;
  observationAt?: string | null;
  transferChange?: { bytes: number; since: string } | null;
  projection?: {
    status: string;
    sourceAt?: string;
    summary?: {
      registered?: number;
      interviews?: number;
      completed?: number;
      scorecards?: number;
      tenantCount?: number;
    };
  };
  officialMetrics?: {
    dataTransferBytes: number | null;
    quotaRatioPct: number | null;
    alertLevel: string;
    computeTimeSeconds?: number | null;
  } | null;
}

interface InfrastructureSnapshot {
  environmentMode: string;
  checkedAt: string;
  domainSplitEnabled: boolean;
  latestMigrationVersion: string | null;
  backupStatus?: { status: string; backupAt?: string; verifiedAt?: string; verifiedRows?: number; latestArchiveAt?: string; archiveFreshness?: string; backupResult?: string };
  domains: InfrastructureDomain[];
}

export function FounderInfrastructureTab() {
  const [snapshot, setSnapshot] = useState<InfrastructureSnapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function checkInfrastructure() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/infrastructure?probe=1", { cache: "no-store" });
      if (!response.ok) throw new Error("Infrastructure status unavailable.");
      setSnapshot(await response.json());
    } catch {
      setError("Infrastructure check failed. Any previously displayed results are stale.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Database Infrastructure</h2>
          <p className="text-sm text-slate-400">Run an on-demand connectivity and usage check.</p>
        </div>
        <button type="button" disabled={busy} onClick={checkInfrastructure}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "Checking…" : "Check infrastructure"}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      {snapshot && (
        <>
          <p className="text-xs text-slate-400">
            {snapshot.environmentMode} · {snapshot.domainSplitEnabled ? "Domain split enabled" : "Core compatibility mode"} · Checked {new Date(snapshot.checkedAt).toLocaleString()}
          </p>
          <p className="text-xs text-slate-400">Migration: {snapshot.latestMigrationVersion ?? "Unverified"}</p>
          <p className="text-sm text-slate-200">Recovery: {snapshot.backupStatus?.status ?? "Unverified"} · Restored snapshot {snapshot.backupStatus?.backupAt ?? "Unknown"} · Verified {snapshot.backupStatus?.verifiedAt ?? "Unknown"}</p>
          <p className="text-xs text-slate-400">Latest encrypted archive: {snapshot.backupStatus?.latestArchiveAt ?? "Unknown"} · Core Secondary is a point-in-time recovery database.</p>
          <p className="text-xs text-slate-400">Archive freshness: {snapshot.backupStatus?.archiveFreshness ?? "Unknown"} · Backup maintenance: {snapshot.backupStatus?.backupResult ?? "Unknown"}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {snapshot.domains.map(domain => (
              <article key={domain.domain} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
                <h3 className="font-bold text-white">{domain.projectName} · {domain.domain.replaceAll("_", " ")}</h3>
                <p className="text-xs text-slate-400">{domain.purpose}</p>
                <p className="text-sm text-slate-200">{domain.connectivityStatus ?? "Unprobed"} · {domain.queryLatencyMs ?? "—"} ms · {domain.tableCount ?? "—"} tables</p>
                <p className="text-xs text-slate-400">Storage: {domain.storageBytes?.toLocaleString() ?? "Unavailable"} bytes · Observation: {domain.observationAt ? new Date(domain.observationAt).toLocaleString() : "Unavailable"}</p>
                <p className="text-xs text-slate-400">Worker isolate: {domain.isolateQueryCount ?? 0} queries · {domain.isolateEstimatedBytes ?? 0} estimated response bytes · {domain.isolateErrorCount ?? 0} errors</p>
                <p className="text-xs text-slate-400">Last successful query: {domain.lastSuccessAt ? new Date(domain.lastSuccessAt).toLocaleString() : "Unrecorded"}</p>
                {domain.officialMetrics ? (
                  <p className="text-sm text-slate-200">Neon reported transfer: {domain.officialMetrics.dataTransferBytes?.toLocaleString() ?? "Unavailable"} bytes · {domain.officialMetrics.quotaRatioPct ?? "—"}% · {domain.officialMetrics.alertLevel}</p>
                ) : <p className="text-xs text-slate-400">Official provider usage unavailable.</p>}
                {domain.officialMetrics?.computeTimeSeconds != null && <p className="text-xs text-slate-400">Reported compute: {(domain.officialMetrics.computeTimeSeconds / 3600).toFixed(2)} hours</p>}
                {domain.transferChange && <p className="text-xs text-slate-300">Additional transfer since {new Date(domain.transferChange.since).toLocaleString()}: {domain.transferChange.bytes.toLocaleString()} bytes</p>}
                {domain.projection && (
                  <div className="border-t border-slate-700 pt-2 text-xs text-slate-300 space-y-1">
                    <p>Aggregate projection: {domain.projection.status} · As of {domain.projection.sourceAt ?? "Unavailable"}</p>
                    {domain.projection.summary && (
                      <p>{Object.entries(domain.projection.summary).filter(([, value]) => typeof value === "number").map(([label, value]) => `${label}: ${value.toLocaleString()}`).join(" · ")}</p>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
