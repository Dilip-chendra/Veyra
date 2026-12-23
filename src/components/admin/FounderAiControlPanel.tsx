"use client";

import React, { useEffect, useState } from "react";
import { Cpu, ShieldCheck, AlertTriangle, RefreshCw, DollarSign } from "lucide-react";

const FUTURE_EXTERNAL_PROVIDERS = [
  { id: "groq", label: "Groq LPU (Qwen / Llama)" },
  { id: "gemini", label: "Google Gemini Direct" },
  { id: "openrouter", label: "OpenRouter Free Tiers" },
  { id: "mistral", label: "Mistral AI Direct" },
];

export default function FounderAiControlPanel() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [newRoleTitle, setNewRoleTitle] = useState("");
  const [newRoleReq, setNewRoleReq] = useState("");
  const [newRolePref, setNewRolePref] = useState("");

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
    setSyncNotice(null);
    try {
      const res = await fetch("/api/admin/ai-control", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update policy");
      if (Array.isArray(json.syncedAgents) && json.syncedAgents.length > 0) {
        setSyncNotice(
          `Synced model to ${json.syncedAgents.length} Cartesia Managed Agent(s).`
        );
      }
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
  const models: any[] = data?.verifiedCartesiaModels || [];
  const approvedSet = new Set<string>(policy?.approvedExternalProviders || []);

  const toggleFutureProvider = (providerId: string) => {
    const next = new Set(approvedSet);
    if (next.has(providerId)) next.delete(providerId);
    else next.add(providerId);
    updatePolicy({ approvedExternalProviders: Array.from(next) });
  };

  return (
    <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#FFE57F]" />
            <span>Founder AI Control Centre (Cartesia-First Policy &amp; Multi-Provider Router)</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            All ecosystem brand logos remain preserved in UI while backend execution strictly enforces Cartesia-First routing, budget caps, and full request tracing.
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
      {syncNotice && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-200">
          {syncNotice}
        </div>
      )}

      {policy && (
        <>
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
                Halts Managed Agent session provisioning across live interviews and Voice Resume Advisor.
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

            {/* External Inference Gate & Future Provider Activation */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">External Providers Gate</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    policy.allowExternalInference
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {policy.allowExternalInference ? "MULTI-MODEL ON" : "CARTESIA-ONLY"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                {FUTURE_EXTERNAL_PROVIDERS.map((fp) => (
                  <label
                    key={fp.id}
                    className="flex items-center gap-1.5 text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={approvedSet.has(fp.id)}
                      onChange={() => toggleFutureProvider(fp.id)}
                      className="accent-[#FFE57F]"
                    />
                    <span className="truncate">{fp.label}</span>
                  </label>
                ))}
              </div>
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
                {policy.allowExternalInference ? "Restore Strict Cartesia-Only" : "Unlock Approved External Providers"}
              </button>
            </div>

            {/* Primary / Secondary Model & Budget Limits */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2">
              <div className="font-bold text-white">Primary &amp; Fallback Cartesia Models</div>
              <select
                value={policy.defaultVoiceModel}
                disabled={saving}
                onChange={(e) => updatePolicy({ defaultVoiceModel: e.target.value })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white text-[11px]"
              >
                {models.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    Primary: {m.displayName} ({m.averageLatencyMs ?? "?"}ms)
                  </option>
                ))}
              </select>
              <select
                value={policy.taskRouting?.LOW_LATENCY_FOLLOWUP || "gemini-3.5-flash-lite"}
                disabled={saving}
                onChange={(e) =>
                  updatePolicy({
                    taskRouting: { ...policy.taskRouting, LOW_LATENCY_FOLLOWUP: e.target.value },
                  })
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-300 text-[11px]"
              >
                {models.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    Secondary: {m.displayName} (~${m.estimated30MinTotalUsd.toFixed(2)}/30m)
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between text-[10px] font-mono text-amber-300 pt-1">
                <span className="flex items-center gap-1">
                  <DollarSign className="w-3 h-3" />
                  Cap: ${policy.dailySoftBudgetUsd}/d · ${policy.monthlyHardCapUsd}/mo
                </span>
                <span>
                  {wallet?.status === "LIVE"
                    ? `Bal $${(wallet.agentCentsRemaining / 100).toFixed(2)}`
                    : "Admin Key Needed"}
                </span>
              </div>
            </div>
          </div>

          {/* Task-Specific Routing Matrix */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2">
            <div className="font-bold text-slate-200 text-[11px] uppercase tracking-wider font-mono">
              Task-Specific Cartesia Routing
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: "LIVE_VOICE_TURN", label: "Standard Voice Interviews" },
                { key: "TECHNICAL_DEEP_DIVE", label: "System Design & Architecture" },
                { key: "RESUME_ADVISOR_VOICE", label: "Talk to Your Resume Advisor" },
              ].map((task) => (
                <div key={task.key} className="space-y-1">
                  <label className="block text-[10px] text-slate-400">{task.label}</label>
                  <select
                    value={policy.taskRouting?.[task.key] || policy.defaultVoiceModel}
                    disabled={saving}
                    onChange={(e) =>
                      updatePolicy({
                        taskRouting: { ...policy.taskRouting, [task.key]: e.target.value },
                      })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white text-[11px]"
                  >
                    {models.map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.id} ({m.averageLatencyMs ?? "?"}ms)
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Multi-Model Router Telemetry & Knowledge Bank Status */}
      {(data?.multiModelTelemetry || data?.knowledgeBankStats) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data?.multiModelTelemetry && (
            <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Multi-Model Intelligence Router</span>
                <span className="text-[10px] font-mono text-indigo-300">
                  Groq · Gemini · Mistral · OpenRouter · CF AI ({data.multiModelTelemetry.catalogSize} models)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                {(data.multiModelTelemetry.providers || []).map((p: any) => (
                  <span
                    key={p.providerId}
                    className={`px-2 py-0.5 rounded border ${
                      p.status === "HEALTHY"
                        ? "bg-emerald-950/60 border-emerald-700/60 text-emerald-300"
                        : p.status === "NOT_CONFIGURED"
                          ? "bg-slate-900 border-slate-800 text-slate-500"
                          : "bg-amber-950/60 border-amber-700/60 text-amber-300"
                    }`}
                  >
                    {p.providerId}: {p.status}
                  </span>
                ))}
              </div>
              {Array.isArray(data.multiModelTelemetry.providers) && data.multiModelTelemetry.providers.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-white/5">
                  <table className="w-full text-left text-[10px] font-mono">
                    <thead className="bg-slate-900/70 text-slate-400">
                      <tr>
                        <th className="p-1.5">Provider</th>
                        <th className="p-1.5">Req / Err</th>
                        <th className="p-1.5">Avg / Last ms</th>
                        <th className="p-1.5">Circuit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {data.multiModelTelemetry.providers.map((p: any) => (
                        <tr key={p.providerId}>
                          <td className="p-1.5 text-slate-200">{p.providerId}</td>
                          <td className="p-1.5 text-slate-300">{p.requests} / {p.failures} ({p.errorRatePct}%)</td>
                          <td className="p-1.5 text-slate-300">{p.avgLatencyMs ?? 0}ms / {p.lastLatencyMs ?? 0}ms</td>
                          <td className="p-1.5">
                            <span className={p.circuitOpen ? "text-rose-400" : "text-emerald-400"}>
                              {p.circuitOpen ? "OPEN" : "CLOSED"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {Array.isArray(data.multiModelTelemetry.recentFailovers) &&
                data.multiModelTelemetry.recentFailovers.length > 0 && (
                  <div className="text-[10px] text-amber-300 font-mono">
                    Latest Failover: {data.multiModelTelemetry.recentFailovers[0].fromProvider} -&gt;{" "}
                    {data.multiModelTelemetry.recentFailovers[0].toProvider}:{" "}
                    {data.multiModelTelemetry.recentFailovers[0].reason}
                  </div>
                )}
            </div>
          )}

          {data?.knowledgeBankStats && (
            <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Verified Knowledge Bank &amp; Outage Failover</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                  {data.knowledgeBankStats.totalItems} VERIFIED ITEMS
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <div className="p-2 rounded-lg bg-slate-900 border border-white/5">
                  <div className="text-slate-400 text-[10px]">Roles</div>
                  <div className="text-white font-bold">{data.knowledgeBankStats.totalRoles}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900 border border-white/5">
                  <div className="text-slate-400 text-[10px]">Tech Q&amp;As</div>
                  <div className="text-white font-bold">{data.knowledgeBankStats.totalTechnicalQAs}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900 border border-white/5">
                  <div className="text-slate-400 text-[10px]">Coding</div>
                  <div className="text-white font-bold">{data.knowledgeBankStats.totalCodingProblems}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900 border border-white/5">
                  <div className="text-slate-400 text-[10px]">System Design</div>
                  <div className="text-white font-bold">
                    {data.knowledgeBankStats.totalSystemDesignProblems} ({data.knowledgeBankStats.systemDesignDomainsCount}d)
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Provides topic diversity hints for live LLMs and deterministic failover (with hidden test stripping) when all external providers are unreachable.
              </p>
            </div>
          )}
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

      {/* Custom Resume Role Taxonomy */}
      <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-white">Resume Intelligence Role Taxonomy</div>
            <div className="text-[11px] text-slate-400">
              Add custom target roles dynamically alongside the {data?.defaultRoleCount ?? 19} built-in roles without modifying frontend code.
            </div>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            Custom Roles: {(data?.customResumeRoles || []).length}
          </span>
        </div>

        {(data?.customResumeRoles || []).length > 0 && (
          <div className="flex flex-wrap gap-2">
            {(data.customResumeRoles as any[]).map((role) => (
              <div
                key={role.key}
                className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 text-[11px] text-slate-200"
              >
                <span className="font-medium">{role.title}</span>
                <span className="text-slate-500">({(role.requiredSkills || []).length} req)</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    updatePolicy({
                      customResumeRoles: (data.customResumeRoles as any[]).filter(
                        (r) => r.key !== role.key
                      ),
                    })
                  }
                  className="text-rose-400 hover:text-rose-300 font-mono"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={newRoleTitle}
            onChange={(e) => setNewRoleTitle(e.target.value)}
            placeholder="Role Title (e.g. Robotics AI Engineer)"
            className="bg-slate-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
          />
          <input
            type="text"
            value={newRoleReq}
            onChange={(e) => setNewRoleReq(e.target.value)}
            placeholder="Required Skills (comma-separated: Python, C++, ROS2)"
            className="bg-slate-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newRolePref}
              onChange={(e) => setNewRolePref(e.target.value)}
              placeholder="Preferred Skills (optional)"
              className="flex-1 bg-slate-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
            />
            <button
              type="button"
              disabled={saving || !newRoleTitle.trim() || !newRoleReq.trim()}
              onClick={async () => {
                const key = newRoleTitle
                  .trim()
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "_")
                  .replace(/^_|_$/g, "");
                const nextList = [
                  ...((data?.customResumeRoles as any[]) || []).filter((r) => r.key !== key),
                  {
                    key,
                    title: newRoleTitle.trim(),
                    category: "Custom",
                    requiredSkills: newRoleReq.split(",").map((s) => s.trim()).filter(Boolean),
                    preferredSkills: newRolePref.split(",").map((s) => s.trim()).filter(Boolean),
                    recommendedInterviewType: "TECHNICAL",
                  },
                ];
                await updatePolicy({ customResumeRoles: nextList });
                setNewRoleTitle("");
                setNewRoleReq("");
                setNewRolePref("");
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FFE57F]/15 border border-[#FFE57F]/30 text-[#FFE57F] font-semibold disabled:opacity-40"
            >
              Add Role
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
