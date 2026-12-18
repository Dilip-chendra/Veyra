"use client";

import React, { useEffect, useState } from "react";
import { Cpu, ShieldAlert, ShieldCheck, AlertTriangle, RefreshCw } from "lucide-react";

export default function FounderAiControlPanel() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadControlState = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/ai-control", { cache: "no-store" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load Founder AI Control state");
      }
      setData(await res.json());
    } catch (e: any) {
      setError(e?.message || "Failed to load AI Control Centre.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadControlState();
  }, []);

  const updatePolicy = async (patch: Record<string, any>) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/ai-control", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update policy");
      await loadControlState();
    } catch (e: any) {
      setError(e?.message || "Policy update failed.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
        Loading Founder AI Control Centre...
      </div>
    );
  }

  const policy = data?.policy;
  const wallet = data?.walletTelemetry;

  return (
    <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#FFE57F]" />
            <span>Founder AI Control Centre (Cartesia-First Policy &amp; Audit)</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Enforces Cartesia-only live voice execution, blocks silent external Groq/Gemini fallbacks, and audits every trace.
          </p>
        </div>
        <button
          type="button"
          onClick={loadControlState}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Policy</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {policy && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Emergency Kill Switch */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">Emergency AI Kill Switch</span>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                  policy.emergencyKillSwitch
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {policy.emergencyKillSwitch ? "ENGAGED" : "OFF"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Immediately halts Managed Agent session provisioning across interviews and Resume Advisor.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() => updatePolicy({ emergencyKillSwitch: !policy.emergencyKillSwitch })}
              className={`w-full py-1.5 rounded-lg font-bold cursor-pointer ${
                policy.emergencyKillSwitch
                  ? "bg-emerald-600 text-white"
                  : "bg-rose-600 text-white"
              }`}
            >
              {policy.emergencyKillSwitch ? "Disengage Kill Switch" : "Engage Kill Switch"}
            </button>
          </div>

          {/* External Fallback Guard */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">External LLMs (Groq / Gemini)</span>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                  policy.allowExternalInference
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {policy.allowExternalInference ? "OVERRIDE ENABLED" : "BLOCKED BY POLICY"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Strict Cartesia-First keeps external direct API fallbacks disabled (`allowExternalInference = false`).
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                updatePolicy({
                  allowExternalInference: !policy.allowExternalInference,
                  cartesiaOnlyMode: policy.allowExternalInference,
                })
              }
              className="w-full py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white font-semibold cursor-pointer"
            >
              {policy.allowExternalInference ? "Restore Strict Cartesia-Only" : "Temporarily Unlock Override"}
            </button>
          </div>

          {/* Default Voice Model & Honest Billing */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2">
            <div className="font-bold text-white">Default Cartesia Voice Model</div>
            <select
              value={policy.defaultVoiceModel}
              disabled={saving}
              onChange={(e) => updatePolicy({ defaultVoiceModel: e.target.value })}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white text-xs"
            >
              {(data?.verifiedCartesiaModels || []).map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} ({m.averageLatencyMs ?? "?"}ms • ~${m.estimated30MinTotalUsd.toFixed(2)}/30m)
                </option>
              ))}
            </select>
            <div className="text-[10px] font-mono text-amber-300 pt-1">
              Wallet A/B Balance: {wallet?.status === "LIVE" ? `$${(wallet.agentCentsRemaining / 100).toFixed(2)} / ${wallet.speechCreditsRemaining} credits` : "UNAVAILABLE (CARTESIA_ADMIN_API_KEY required)"}
            </div>
          </div>
        </div>
      )}

      {/* Trace Audit Stream */}
      {Array.isArray(data?.recentTraces) && (
        <div className="space-y-2">
          <div className="font-bold text-slate-200 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Recent AIExecutionTrace Audit ({data.recentTraces.length})</span>
          </div>
          {data.recentTraces.length === 0 ? (
            <div className="text-[11px] text-slate-500 p-3 rounded-xl bg-slate-950 border border-white/5">
              No execution traces logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-slate-950">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-white/10 text-slate-400 font-mono">
                  <tr>
                    <th className="p-2.5">Workflow</th>
                    <th className="p-2.5">Requested</th>
                    <th className="p-2.5">Actual Engine / Model</th>
                    <th className="p-2.5">Outcome</th>
                    <th className="p-2.5">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.recentTraces.slice(0, 12).map((tr: any) => (
                    <tr key={tr.traceId}>
                      <td className="p-2.5 font-mono text-slate-200">{tr.workflow}</td>
                      <td className="p-2.5 text-slate-400">{tr.requestedProvider}</td>
                      <td className="p-2.5 text-slate-300">
                        {tr.actualProvider} / {tr.actualModel}
                      </td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                            tr.policyOutcome === "BLOCKED_EXTERNAL"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {tr.policyOutcome}
                        </span>
                      </td>
                      <td className="p-2.5 font-mono text-slate-400">{tr.latencyMs}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
