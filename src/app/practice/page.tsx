"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Zap,
  Code,
  Layers,
  ArrowRight,
  Send,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Trophy,
  ArrowUpRight,
} from "lucide-react";

export default function PracticeHubPage() {
  const [drills, setDrills] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeDrillIndex, setActiveDrillIndex] = useState(0);
  const [userResponse, setUserResponse] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [evalResult, setEvalResult] = useState<any | null>(null);

  useEffect(() => {
    fetch("/api/gym/drills")
      .then((r) => (r.ok ? r.json() : { drills: [] }))
      .then((data) => {
        if (data?.drills && data.drills.length > 0) {
          setDrills(data.drills);
        }
      })
      .catch((err) => console.error("Failed to load drills:", err))
      .finally(() => setLoading(false));
  }, []);

  const currentDrill = drills[activeDrillIndex];

  const handleSubmitDrill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDrill || !userResponse.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setEvalResult(null);

    try {
      const res = await fetch("/api/gym/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drillId: currentDrill.id,
          responseText: userResponse,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to submit drill answer");
      }

      const data = await res.json();
      setEvalResult(data);

      // Refresh drills in background to update bestScore and attempt counts
      fetch("/api/gym/drills")
        .then((r) => (r.ok ? r.json() : null))
        .then((fresh) => {
          if (fresh?.drills) setDrills(fresh.drills);
        });
    } catch (err: any) {
      alert(err.message || "Could not evaluate drill response");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNextDrill = () => {
    setEvalResult(null);
    setUserResponse("");
    setActiveDrillIndex((prev) => (prev + 1) % drills.length);
  };

  const handleRetryDrill = () => {
    setEvalResult(null);
    setUserResponse("");
  };

  let idealCriteria: string[] = [];
  if (currentDrill?.idealCriteria) {
    try {
      idealCriteria = JSON.parse(currentDrill.idealCriteria);
    } catch {}
  }

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
          <Zap className="w-3.5 h-3.5 text-indigo-400" />
          <span>Veyrai Interview Gym • 5-Minute Micro-Drills</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Verbal & Technical Drill Arena</h1>
        <p className="text-xs text-slate-400">
          Targeted micro-drills generated from your actual interview gaps. Sharpen architectural conciseness, trade-off defense, and execute Answer Repair loops.
        </p>
      </div>

      {loading ? (
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-400">Loading your targeted gym drills...</p>
        </div>
      ) : currentDrill ? (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
          {/* Header Bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-950 border border-indigo-800 text-[11px] font-bold text-indigo-300 uppercase tracking-wider font-mono">
                {currentDrill.drillType.replace(/_/g, " ")}
              </span>
              {currentDrill.bestScore > 0 && (
                <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60">
                  <Trophy className="w-3 h-3" />
                  <span>Best: {currentDrill.bestScore}/100</span>
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Drill {activeDrillIndex + 1} of {drills.length}
            </span>
          </div>

          {/* Drill Prompt Card */}
          <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
            <h2 className="text-base font-bold text-slate-100">{currentDrill.title}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">&ldquo;{currentDrill.prompt}&rdquo;</p>
            {idealCriteria.length > 0 && (
              <div className="pt-2 border-t border-slate-900 space-y-1">
                <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Evaluation Focus:</div>
                <div className="flex flex-wrap gap-2">
                  {idealCriteria.map((crit, idx) => (
                    <span key={idx} className="text-[11px] text-slate-400 bg-slate-900 px-2.5 py-1 rounded-md border border-slate-800">
                      • {crit}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Input & Evaluation State */}
          {!evalResult ? (
            <form onSubmit={handleSubmitDrill} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Your Spoken or Written Response:</span>
                  <span className="text-[11px] text-slate-500">Practice STAR or Premise $\rightarrow$ Trade-off $\rightarrow$ Metric structure</span>
                </label>
                <textarea
                  value={userResponse}
                  onChange={(e) => setUserResponse(e.target.value)}
                  placeholder="Explain your architectural decision, specific latency/availability trade-offs, and personal ownership boundary..."
                  rows={4}
                  disabled={isSubmitting}
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleNextDrill}
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Skip to Next Drill
                </button>

                <button
                  type="submit"
                  disabled={!userResponse.trim() || isSubmitting}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Bar Raiser Evaluating...</span>
                    </>
                  ) : (
                    <>
                      <span>Submit for Evaluation</span>
                      <Send className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Answer Repair & Score Breakdown View */
            <div className="space-y-6 pt-2 animate-in fade-in duration-300">
              {/* Score Banner */}
              <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-400">Drill Rubric Score</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold text-white font-mono">{evalResult.score}</span>
                    <span className="text-xs text-slate-500">/ 100</span>
                    {evalResult.deltaImprovement > 0 && (
                      <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                        +{evalResult.deltaImprovement} pts over previous
                      </span>
                    )}
                  </div>
                </div>

                {evalResult.resolvedWeaknessArea && (
                  <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-700 text-xs text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      <strong>Weakness Resolved:</strong> High performance on this drill cleared your active gap in &ldquo;{evalResult.resolvedWeaknessArea}&rdquo;!
                    </span>
                  </div>
                )}
              </div>

              {/* Strengths & Weaknesses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-900/60 space-y-2">
                  <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Demonstrated Strengths</span>
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1">
                    {(evalResult.strengths || []).map((s: string, idx: number) => (
                      <li key={idx}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-900/60 space-y-2">
                  <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Omissions & Blindspots</span>
                  </div>
                  <ul className="text-xs text-slate-300 space-y-1">
                    {(evalResult.weaknesses || []).map((w: string, idx: number) => (
                      <li key={idx}>• {w}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Answer Repair Loop (Before vs After) */}
              <div className="p-5 rounded-2xl bg-indigo-950/30 border border-indigo-800/60 space-y-4">
                <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  <span>Answer Repair Loop (Gold-Standard Model Response)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="text-[10px] font-mono text-slate-500 uppercase">Your Original Response:</div>
                    <p className="text-xs text-slate-300 italic leading-relaxed">&ldquo;{userResponse}&rdquo;</p>
                  </div>

                  <div className="p-4 rounded-xl bg-indigo-950/60 border border-indigo-700/60 space-y-1.5">
                    <div className="text-[10px] font-mono text-indigo-400 uppercase">Veyrai Gold-Standard Upgrade:</div>
                    <p className="text-xs text-slate-100 font-medium leading-relaxed">&ldquo;{evalResult.revisedAnswer}&rdquo;</p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleRetryDrill}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry This Drill</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleNextDrill}
                    className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold"
                  >
                    Next Drill ({activeDrillIndex + 2 <= drills.length ? activeDrillIndex + 2 : 1} of {drills.length})
                  </button>

                  <Link
                    href="/interviews/new"
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
                  >
                    <span>Test in Full Interview</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
          <p className="text-xs text-slate-400">No active drills found. Complete an interview to generate your personalized 7-day gym plan.</p>
          <Link
            href="/interviews/new"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold"
          >
            <span>Start Practice Interview</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Secondary Practice Arenas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          href="/coding"
          className="p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors space-y-2 group"
        >
          <Code className="w-5 h-5 text-emerald-400" />
          <h3 className="text-sm font-bold text-white flex items-center justify-between">
            <span>Live Coding Sandbox</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Execute algorithms in Python, TypeScript, and Go with real execution output and sandbox tests.
          </p>
        </Link>

        <Link
          href="/system-design"
          className="p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors space-y-2 group"
        >
          <Layers className="w-5 h-5 text-purple-400" />
          <h3 className="text-sm font-bold text-white flex items-center justify-between">
            <span>System Design Canvas</span>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-purple-400 transition-colors" />
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Architect distributed systems with simulated 10x traffic bursts and failover resilience.
          </p>
        </Link>
      </div>
    </div>
  );
}
