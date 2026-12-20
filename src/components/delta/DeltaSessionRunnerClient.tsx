"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Code2, Cpu, Play, ShieldAlert, Sparkles } from "lucide-react";

export function DeltaSessionRunnerClient({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<any>(null);
  const [startedAtMs] = useState(() => Date.now());

  const [codes, setCodes] = useState<Record<string, string>>({});
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [aiPrompts, setAiPrompts] = useState<Record<string, string>>({});
  const [defectsFound, setDefectsFound] = useState<Record<string, number>>({});
  const [testsCount, setTestsCount] = useState<Record<string, number>>({});
  const [disputeReason, setDisputeReason] = useState("");
  const [challenging, setChallenging] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/delta/sessions/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load DELTA assessment session.");
      setData(json);
      const initCodes: Record<string, string> = {};
      for (const m of json.modules || []) {
        if (m.spec?.starterCode) initCodes[m.moduleId] = m.spec.starterCode;
      }
      setCodes((prev) => ({ ...initCodes, ...prev }));
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.modules?.length) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const isAiMode = data.session?.collaborationMode === "AI_ASSISTED";
      const moduleSubmissions = data.modules.map((m: any) => ({
        moduleId: m.moduleId,
        code: codes[m.moduleId] || "",
        language: m.spec?.language || "javascript",
        explanation: explanations[m.moduleId] || "",
        runSandbox: true,
        ...(isAiMode || m.spec?.collaborationMode === "AI_ASSISTED"
          ? {
              aiCollabLog: {
                promptContextQuality: 80,
                promptText: aiPrompts[m.moduleId] || "",
                defectsIdentifiedCount: Number(defectsFound[m.moduleId] || 1),
                correctionsAppliedCount: Number(defectsFound[m.moduleId] || 1),
                testsAuthoredCount: Number(testsCount[m.moduleId] || 2),
                verificationNotes: explanations[m.moduleId] || "",
              },
            }
          : {}),
      }));

      const res = await fetch(`/api/delta/sessions/${encodeURIComponent(sessionId)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationSeconds: Math.max(5, Math.round((Date.now() - startedAtMs) / 1000)),
          moduleSubmissions,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Submission failed.");
      setResultMsg(json);
      await loadSession();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChallenge = async () => {
    setChallenging(true);
    try {
      const res = await fetch(`/api/delta/sessions/${encodeURIComponent(sessionId)}/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: disputeReason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to submit human review request.");
      setErrorMsg(null);
      await loadSession();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setChallenging(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#FFE57F] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06070d] text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-6">
        <Link href="/delta" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[#FFE57F]">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Skill Passport
        </Link>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" /> {errorMsg}
          </div>
        )}

        {data?.session && (
          <>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-[#FFE57F] uppercase">
                    {data.session.orgName} · {data.session.collaborationMode === "AI_ASSISTED" ? "AI Collaboration Mode" : "Independent Skill Mode"}
                  </div>
                  <h1 className="text-2xl font-bold mt-1">{data.session.jobTitle} — Targeted Verification</h1>
                </div>
                <span className="px-3 py-1 rounded-full text-xs border border-white/15 bg-white/5">{data.session.status}</span>
              </div>
              <p className="text-xs text-slate-300">
                {data.session.collaborationMode === "AI_ASSISTED"
                  ? "Approved AI assistance allowed: scores reflect problem formulation, prompt context, bug detection, and verification separately from independent skill."
                  : "Independent Skill Mode: demonstrates unassisted reasoning and code implementation with objective test execution."}
              </p>
            </div>

            {resultMsg || data.session.status === "COMPLETED" ? (
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0b0d17] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-5 h-5" /> Assessment Completed &amp; Skill Passport Updated
                  </div>
                  <div className="text-xl font-bold text-[#FFE57F]">
                    Score: {resultMsg?.finalScore ?? data.session.finalScore ?? 0}/100
                  </div>
                </div>
                <div className="space-y-3">
                  {(resultMsg?.evaluations || data.session.executionResults || []).map((ev: any, idx: number) => (
                    <div key={idx} className="rounded-xl border border-white/10 bg-[#06070d] p-4 space-y-2 text-xs">
                      <div className="flex justify-between font-semibold text-white">
                        <span>{ev.skillSlug} · {ev.taskTitle}</span>
                        <span className="text-[#FFE57F]">{ev.score}/100 ({ev.proficiencyAwarded})</span>
                      </div>
                      <p className="text-slate-300">{ev.observedBehavior}</p>
                      <p className="text-slate-400">Method: {ev.evaluationMethod} · Rubric: {ev.rubricVersion}</p>
                      <p className="text-slate-500">Limitations: {ev.limitations}</p>
                    </div>
                  ))}
                </div>
                <div className="border-t border-white/10 pt-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">Dispute or Request Human Review</div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder="Optional context (e.g., accessibility accommodation or sandbox timeout)"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleChallenge}
                      disabled={challenging}
                      className="px-4 py-2 rounded-xl border border-purple-500/40 bg-purple-500/10 text-purple-200 text-xs font-semibold"
                    >
                      Request Human Review
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {(data.modules || []).map((m: any, idx: number) => {
                  const spec = m.spec || {};
                  const showAiFields = data.session.collaborationMode === "AI_ASSISTED" || spec.collaborationMode === "AI_ASSISTED";
                  return (
                    <div key={m.moduleId} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-mono text-[#FFE57F]">Module {idx + 1} · Covers: {(m.coveredOutstandingSkills || []).join(", ")}</span>
                          <h2 className="text-lg font-semibold text-white mt-0.5">{spec.title || m.title}</h2>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs">{spec.difficulty} · ~{spec.estimatedMinutes}m</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{spec.starterPrompt || spec.description}</p>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                          <Code2 className="w-3.5 h-3.5 text-[#FFE57F]" /> Implementation ({spec.language || "javascript"})
                        </label>
                        <textarea
                          rows={10}
                          value={codes[m.moduleId] ?? ""}
                          onChange={(e) => setCodes((p) => ({ ...p, [m.moduleId]: e.target.value }))}
                          className="w-full p-3.5 rounded-xl bg-[#06070d] border border-white/15 font-mono text-xs text-slate-100"
                        />
                      </div>

                      {showAiFields && (
                        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3">
                          <div className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5">
                            <Cpu className="w-3.5 h-3.5" /> AI Collaboration Telemetry (Scored Separately)
                          </div>
                          <textarea
                            rows={2}
                            value={aiPrompts[m.moduleId] || ""}
                            onChange={(e) => setAiPrompts((p) => ({ ...p, [m.moduleId]: e.target.value }))}
                            placeholder="Paste the exact prompt & schema/security constraints you supplied to your AI tool..."
                            className="w-full p-2.5 rounded-lg bg-[#06070d] border border-white/15 text-xs text-white"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <label className="space-y-1 block">
                              <span className="text-slate-400">Defects Caught &amp; Fixed</span>
                              <input
                                type="number"
                                min={0}
                                max={20}
                                value={defectsFound[m.moduleId] ?? 1}
                                onChange={(e) => setDefectsFound((p) => ({ ...p, [m.moduleId]: Number(e.target.value) }))}
                                className="w-full px-3 py-2 rounded-lg bg-[#06070d] border border-white/15 text-white"
                              />
                            </label>
                            <label className="space-y-1 block">
                              <span className="text-slate-400">Verification Tests Authored</span>
                              <input
                                type="number"
                                min={0}
                                max={20}
                                value={testsCount[m.moduleId] ?? 2}
                                onChange={(e) => setTestsCount((p) => ({ ...p, [m.moduleId]: Number(e.target.value) }))}
                                className="w-full px-3 py-2 rounded-lg bg-[#06070d] border border-white/15 text-white"
                              />
                            </label>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#FFE57F]" /> Architecture Trade-offs &amp; Edge-Case Reasoning
                        </label>
                        <textarea
                          rows={3}
                          value={explanations[m.moduleId] || ""}
                          onChange={(e) => setExplanations((p) => ({ ...p, [m.moduleId]: e.target.value }))}
                          placeholder="Explain concurrency safety, failure recovery, and why your tests verify edge cases..."
                          className="w-full p-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                        />
                      </div>
                    </div>
                  );
                })}

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-sm inline-flex items-center gap-2 hover:bg-amber-200 disabled:opacity-50"
                >
                  <Play className="w-4 h-4 fill-current" /> {submitting ? "Executing Sandbox & Scoring..." : "Execute Sandbox & Submit DELTA Assessment"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
