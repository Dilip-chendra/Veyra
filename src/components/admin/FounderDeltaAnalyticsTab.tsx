"use client";

import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, RefreshCw } from "lucide-react";

export function FounderDeltaAnalyticsTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [savingRollout, setSavingRollout] = useState(false);
  const [rolloutMsg, setRolloutMsg] = useState<string | null>(null);
  const [rolloutMode, setRolloutMode] = useState("PILOT_CONTROLLED");
  const [enablePassport, setEnablePassport] = useState(true);
  const [enableOrg, setEnableOrg] = useState(true);
  const [enablePartnerApi, setEnablePartnerApi] = useState(true);
  const [allowlistText, setAllowlistText] = useState("");

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/delta-analytics", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to fetch DELTA analytics.");
      setData(json);
      if (json.rolloutConfig) {
        setRolloutMode(json.rolloutConfig.rolloutMode || "PILOT_CONTROLLED");
        setEnablePassport(json.rolloutConfig.enableCandidatePassport !== false);
        setEnableOrg(json.rolloutConfig.enableOrgDelta !== false);
        setEnablePartnerApi(json.rolloutConfig.enablePartnerDeltaApi !== false);
        setAllowlistText((json.rolloutConfig.allowlistedOrgIds || []).join(", "));
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRollout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRollout(true);
    setRolloutMsg(null);
    try {
      const res = await fetch("/api/admin/delta-analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rolloutMode,
          enableCandidatePassport: enablePassport,
          enableOrgDelta: enableOrg,
          enablePartnerDeltaApi: enablePartnerApi,
          allowlistedOrgIdsText: allowlistText,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update rollout controls.");
      setRolloutMsg(`Rollout updated: ${json.rolloutConfig.rolloutMode}`);
      await load();
    } catch (e: any) {
      setRolloutMsg(e.message);
    } finally {
      setSavingRollout(false);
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
  const ro = m.reviewOutcomes || {};
  return (
    <div className="space-y-6">
      {/* Founder-Controlled DELTA Rollout Gate */}
      <form onSubmit={handleSaveRollout} className="rounded-2xl border border-[#FFE57F]/30 bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Founder-Controlled DELTA Rollout Policy</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Expand or restrict production DELTA access without redeployment. Initial rollout defaults to Pilot Controlled.
            </p>
          </div>
          {rolloutMsg && <span className="text-xs text-emerald-300 font-semibold">{rolloutMsg}</span>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium block">Rollout Mode</label>
            <select
              value={rolloutMode}
              onChange={(e) => setRolloutMode(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white"
            >
              <option value="DISABLED">DISABLED — Paused globally (Founder bypass active)</option>
              <option value="FOUNDER_ONLY">FOUNDER_ONLY — Restricted to Founder accounts</option>
              <option value="PILOT_CONTROLLED">PILOT_CONTROLLED — Candidate Passport + Pilot/Allowlisted Orgs + Sandbox Keys</option>
              <option value="GENERAL_AVAILABILITY">GENERAL_AVAILABILITY — Open across all active organizations & partners</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium block">Allowlisted Org IDs (comma-separated)</label>
            <input
              value={allowlistText}
              onChange={(e) => setAllowlistText(e.target.value)}
              placeholder="org_123, org_456"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={enablePassport} onChange={(e) => setEnablePassport(e.target.checked)} />
            Enable Candidate Skill Passport (/delta)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={enableOrg} onChange={(e) => setEnableOrg(e.target.checked)} />
            Enable Employer / Institutional Workspace DELTA
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={enablePartnerApi} onChange={(e) => setEnablePartnerApi(e.target.checked)} />
            Enable Partner API v1 DELTA Endpoints
          </label>
        </div>
        <button
          type="submit"
          disabled={savingRollout}
          className="px-4 py-2 rounded-xl bg-[#FFE57F] text-slate-950 font-bold text-xs hover:bg-amber-200 disabled:opacity-50"
        >
          {savingRollout ? "Saving Policy..." : "Save DELTA Rollout Policy"}
        </button>
      </form>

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
            { label: "Skills Reused Across Plans", val: m.skillsReusedTotal ?? 0 },
            { label: "Additional Skills Targeted", val: m.additionalSkillsAssessedTotal ?? 0 },
            { label: "Distinct Skills Proven", val: m.distinctSkillsDemonstrated ?? 0 },
            { label: "Evidence Share Grants", val: m.totalShareGrants ?? 0 },
            { label: "Evidence Reuse Accessed", val: m.reuseAccessedCount ?? 0 },
            { label: "Adopting Orgs", val: m.adoptingOrgs ?? 0 },
            { label: "Approved Role Policies", val: `${m.approvedRoleRequirements ?? 0} / ${m.totalRoleRequirements ?? 0}` },
            { label: "Avg Est vs Measured Duration", val: `${Number(m.avgEstimatedMinutes || 0).toFixed(1)}m / ${Math.round(Number(m.avgMeasuredDurationSeconds || 0))}s` },
            { label: "Employer Reviews (V / C / R)", val: `${ro.verifiedCount ?? 0} / ${ro.challengedCount ?? 0} / ${ro.rejectedCount ?? 0}` },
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
