"use client";

import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, RefreshCw } from "lucide-react";

export function FounderDeltaAnalyticsTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/delta-analytics", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to fetch DELTA analytics.");
      setData(json);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <div className="p-6 text-xs text-slate-400">Loading DELTA Founder Telemetry…</div>;
  if (err) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-xs text-rose-200 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" /> {err}
      </div>
    );
  }

  const m = data?.metrics || {};
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-indigo-500/30 bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#FFE57F]" /> VEYRAI DELTA Operational Telemetry (Live DB Only)
            </h2>
            <p className="text-xs text-slate-400 mt-1">{data?.reportingNotice}</p>
          </div>
          <button type="button" onClick={load} className="text-xs text-[#FFE57F] inline-flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { label: "DELTA Plans Created", val: m.totalPlans ?? 0 },
            { label: "Plans Completed", val: m.completedPlans ?? 0 },
            { label: "Sessions Completed", val: m.completedSessions ?? 0 },
            { label: "Verified Evidences", val: m.verifiedEvidenceCount ?? 0 },
            { label: "Distinct Skills Proven", val: m.distinctSkillsDemonstrated ?? 0 },
            { label: "Evidence Share Grants", val: m.totalShareGrants ?? 0 },
            { label: "Evidence Reuse Accessed", val: m.reuseAccessedCount ?? 0 },
            { label: "Adopting Orgs", val: m.adoptingOrgs ?? 0 },
            { label: "Approved Role Policies", val: `${m.approvedRoleRequirements ?? 0} / ${m.totalRoleRequirements ?? 0}` },
            { label: "Avg Estimated Duration", val: `${Number(m.avgEstimatedMinutes || 0).toFixed(1)} min` },
            { label: "Avg Measured Duration", val: `${Math.round(Number(m.avgMeasuredDurationSeconds || 0))} s` },
            { label: "Human Reviews / Disputes", val: `${m.humanReviewCount ?? 0} / ${m.reportedIssues ?? 0}` },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-white/10 bg-slate-950 p-3.5">
              <div className="text-slate-400 text-[11px]">{c.label}</div>
              <div className="text-lg font-bold text-white mt-1">{c.val}</div>
            </div>
          ))}
        </div>

        {/* Controlled Backend Pilot Group A vs Group B */}
        <div className="rounded-xl border border-white/10 bg-slate-950 p-4 space-y-2">
          <div className="text-xs font-semibold text-[#FFE57F] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Exploratory Backend Pilot Comparison (Group A Control vs Group B DELTA)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {(data?.pilotComparison || []).map((row: any) => (
              <div key={row.pilotGroup} className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <div className="font-mono text-slate-300">{row.pilotGroup}</div>
                <div className="text-white font-semibold mt-1">
                  Plans: {row.plans} · Completed: {row.completed}
                </div>
                <div className="text-slate-400">
                  Est: {Number(row.avgEstMinutes || 0).toFixed(1)}m · Measured: {Math.round(Number(row.avgMeasuredSeconds || 0))}s
                </div>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Strictly isolated from Presentation Mode and financial revenue ledgers.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
