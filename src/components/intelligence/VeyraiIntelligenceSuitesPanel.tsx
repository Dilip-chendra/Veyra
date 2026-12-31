"use client";

import React, { useEffect, useState } from "react";
import { Brain, Compass, GitBranch, Lock, ShieldCheck, ArrowRight, Loader2, Sparkles } from "lucide-react";

interface ModuleFlagsResponse {
  flags: { integrityV2: boolean; recall: boolean; shift: boolean; fork: boolean };
  privacyNotice?: string;
}

export function VeyraiIntelligenceSuitesPanel({
  contextLabel = "Workspace",
  compact = false,
}: {
  contextLabel?: string;
  compact?: boolean;
}) {
  const [flags, setFlags] = useState<ModuleFlagsResponse["flags"] | null>(null);
  const [activeTab, setActiveTab] = useState<"recall" | "shift" | "fork">("recall");
  const [recallRecords, setRecallRecords] = useState<any[]>([]);
  const [shiftScenarios, setShiftScenarios] = useState<any[]>([]);
  const [forkExperiments, setForkExperiments] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [drillResponse, setDrillResponse] = useState("");
  const [shiftProjectName, setShiftProjectName] = useState("E-Commerce Order Platform");
  const [shiftAnswer, setShiftAnswer] = useState("");
  const [forkHint, setForkHint] = useState("Enforce positive limit guard (limit <= 0 -> false) and inclusive boundary check.");

  useEffect(() => {
    fetch("/api/intelligence/flags")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ModuleFlagsResponse | null) => {
        if (d?.flags) setFlags(d.flags);
      })
      .catch(() => {});
  }, []);

  const loadModuleData = async (mod: "recall" | "shift" | "fork") => {
    if (!flags?.[mod]) return;
    setBusy(true);
    try {
      const endpoint =
        mod === "recall"
          ? "/api/recall/profile"
          : mod === "shift"
          ? "/api/shift/scenarios"
          : "/api/fork/experiments";
      const res = await fetch(endpoint);
      if (res.ok) {
        const json = await res.json();
        if (mod === "recall") setRecallRecords(json.records || []);
        if (mod === "shift") setShiftScenarios(json.scenarios || []);
        if (mod === "fork") setForkExperiments(json.experiments || []);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (flags?.[activeTab]) {
      loadModuleData(activeTab);
    }
  }, [activeTab, flags]);

  const handleSyncRecall = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/recall/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync unavailable");
      setStatusMsg(`Synced ${data.syncedRecordsCount || 0} concept signal(s) into RECALL.`);
      await loadModuleData("recall");
    } catch (e: any) {
      setStatusMsg(e.message || "Unable to sync RECALL right now.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRecallDrill = async (conceptKey: string, subConcept: string) => {
    if (!drillResponse.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/recall/drill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptKey, subConcept, candidateResponse: drillResponse }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Drill evaluation failed");
      setStatusMsg(data.evaluation?.note || "Drill evaluated.");
      setDrillResponse("");
      await loadModuleData("recall");
    } catch (e: any) {
      setStatusMsg(e.message || "Failed to evaluate RECALL drill.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateShiftScenario = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/shift/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: shiftProjectName,
          projectDescription: `${shiftProjectName} with concurrent checkout stock locking and Redis caching`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scenario creation failed");
      setStatusMsg(`Generated SHIFT scenario: ${data.scenario?.transformedTitle || "Created"}`);
      await loadModuleData("shift");
    } catch (e: any) {
      setStatusMsg(e.message || "Failed to create SHIFT scenario.");
    } finally {
      setBusy(false);
    }
  };

  const handleRespondShift = async (scenarioId: string) => {
    if (!shiftAnswer.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/shift/scenarios/${encodeURIComponent(scenarioId)}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateResponse: shiftAnswer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Response evaluation failed");
      setStatusMsg(data.evidence?.summary || "Transfer evaluated.");
      setShiftAnswer("");
      await loadModuleData("shift");
    } catch (e: any) {
      setStatusMsg(e.message || "SHIFT response check failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunFork = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/fork/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: "rate_limiter_sliding_window",
          interventionDescription: forkHint,
          branchBCode: `function allowRequest(requests, nowMs, windowMs, limit) {\n  if (limit <= 0) return false;\n  const recent = (requests || []).filter((ts) => ts <= nowMs && nowMs - ts < windowMs);\n  return recent.length < limit;\n}\n`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "FORK experiment failed");
      setStatusMsg(`FORK outcome: ${data.evaluation?.outcome} — ${data.evaluation?.summary || ""}`);
      await loadModuleData("fork");
    } catch (e: any) {
      setStatusMsg(e.message || "FORK execution failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
            <Sparkles className="w-3.5 h-3.5" />
            Veyrai Capability Intelligence Architecture ({contextLabel})
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Core Capability • Integrity Evidence • RECALL Retention • SHIFT Transfer • FORK Human–AI Contribution
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {(["recall", "shift", "fork"] as const).map((tab) => {
            const enabled = Boolean(flags?.[tab]);
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
                  activeTab === tab
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                }`}
              >
                {tab.toUpperCase()} {!enabled && flags ? "· Gated" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-indigo-800/60 bg-indigo-950/30 px-3 py-2 text-xs text-indigo-200">
          {statusMsg}
        </div>
      )}

      {!flags?.[activeTab] ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-xs text-slate-300 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-white">Veyrai {activeTab.toUpperCase()} module is feature-flag gated</div>
            <p className="text-slate-400">
              {activeTab === "recall"
                ? "Tracks longitudinal sub-concept misunderstandings, forgetting decay, and targeted practical retests privately (never used for automatic rejection)."
                : activeTab === "shift"
                ? "Transforms resume projects and repositories into unfamiliar domain constraints while preserving the evaluated competency."
                : "Evaluates counterfactual Branch A (AI alone) vs Branch B (human + AI intervention) outcomes against identical independent tests."}
            </p>
          </div>
        </div>
      ) : activeTab === "recall" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-300 flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-indigo-400" />
              Private by default — tracks conceptual retention over time without automatic rejection
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={handleSyncRecall}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busy ? "Syncing..." : "Sync Completed Assessments"}
            </button>
          </div>
          {recallRecords.length === 0 ? (
            <div className="text-xs text-slate-400 rounded-xl border border-slate-800 bg-slate-950 p-3">
              No longitudinal RECALL records yet. Click &ldquo;Sync Completed Assessments&rdquo; after completing an interview to diagnose concept retention patterns.
            </div>
          ) : (
            <div className={`grid gap-2.5 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
              {recallRecords.slice(0, compact ? 2 : 4).map((rec) => (
                <div key={rec.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{rec.conceptKey.replace(/_/g, " ")} · {rec.subConcept.replace(/_/g, " ")}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-semibold text-indigo-300">{rec.masteryStatus}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Retention Score: {Math.round((rec.retentionScore || 0) * 100)}% • Failures: {rec.failureCount} • Successes: {rec.successCount}
                  </div>
                  {rec.recommendedDrill && (
                    <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-1.5">
                      <div className="font-semibold text-slate-200">{rec.recommendedDrill.exerciseTitle}</div>
                      <p className="text-[11px] text-slate-400">{rec.recommendedDrill.practicalTask}</p>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={drillResponse}
                          onChange={(e) => setDrillResponse(e.target.value)}
                          placeholder="Explain your fix or mechanism trade-off..."
                          className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          disabled={busy || !drillResponse.trim()}
                          onClick={() => handleSubmitRecallDrill(rec.conceptKey, rec.subConcept)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold text-[11px] disabled:opacity-40 cursor-pointer"
                        >
                          Retest
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "shift" ? (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={shiftProjectName}
              onChange={(e) => setShiftProjectName(e.target.value)}
              placeholder="Project or resume system (e.g. E-Commerce Order Platform)"
              className="flex-1 min-w-[220px] rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleCreateShiftScenario}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              Transform Into New Domain
            </button>
          </div>
          {shiftScenarios[0] && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2">
              <div className="font-bold text-white">{shiftScenarios[0].scenarioSpec?.transformedTitle || shiftScenarios[0].transformedDomain}</div>
              <p className="text-slate-300 text-[11px]">{shiftScenarios[0].scenarioSpec?.scenarioPrompt}</p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={shiftAnswer}
                  onChange={(e) => setShiftAnswer(e.target.value)}
                  placeholder="Adapt your architecture to the shifted constraints..."
                  className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white"
                />
                <button
                  type="button"
                  disabled={busy || !shiftAnswer.trim()}
                  onClick={() => handleRespondShift(shiftScenarios[0].id)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold text-[11px] disabled:opacity-40 cursor-pointer"
                >
                  Verify Transfer
                </button>
              </div>
              {shiftScenarios[0].transferVerdict && shiftScenarios[0].transferVerdict !== "NOT_ASSESSED" && (
                <div className="text-[11px] text-emerald-300">
                  Verdict: {shiftScenarios[0].transferVerdict} ({shiftScenarios[0].transferScore}/100)
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-300 flex items-center gap-1.5">
              <GitBranch className="w-4 h-4 text-emerald-400" />
              Bounded counterfactual validation (Branch A vs Branch B with equal test suite)
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={handleRunFork}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
              Run Paired FORK Check
            </button>
          </div>
          <input
            type="text"
            value={forkHint}
            onChange={(e) => setForkHint(e.target.value)}
            placeholder="Describe human intervention..."
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white text-[11px]"
          />
          {forkExperiments[0] && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1 text-[11px]">
              <div className="font-bold text-white flex items-center justify-between">
                <span>{forkExperiments[0].taskTitle}</span>
                <span className="text-emerald-300">{forkExperiments[0].contributionOutcome}</span>
              </div>
              <p className="text-slate-300">{forkExperiments[0].outcomeDeltaSummary}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
