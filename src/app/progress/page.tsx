"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Award,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Trash2,
  Loader2,
  Sparkles,
  ShieldCheck,
  Target,
  Zap,
} from "lucide-react";

export default function ProgressTrackerPage() {
  const [interviews, setInterviews] = useState<any[]>([]);
  const [intel, setIntel] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteSession = async (id: string, role: string) => {
    if (!window.confirm(`Are you sure you want to delete the "${role}" interview record from your progress history?`)) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/interviews/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete session");
      }
      setInterviews((prev) => prev.filter((i) => i.id !== id));
    } catch (err: any) {
      alert(err.message || "Could not delete session");
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    Promise.all([
      fetch("/api/interviews/list").then((r) => (r.ok ? r.json() : { interviews: [] })),
      fetch("/api/candidate/intelligence").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([intRes, intelRes]) => {
        if (intRes?.interviews) setInterviews(intRes.interviews);
        if (intelRes?.intelligence) setIntel(intelRes.intelligence);
      })
      .finally(() => setLoading(false));
  }, []);

  const completed = interviews.filter((i) => i.status === "COMPLETED");

  const readinessMap: Record<string, { label: string; color: string }> = {
    COMPETITIVE_OFFER: { label: "Competitive Offer Ready", color: "text-emerald-400 bg-emerald-950/80 border-emerald-800" },
    INTERVIEW_READY: { label: "Interview Ready", color: "text-indigo-400 bg-indigo-950/80 border-indigo-800" },
    DEVELOPING: { label: "Developing Competency", color: "text-amber-400 bg-amber-950/80 border-amber-800" },
    NEEDS_FOUNDATION: { label: "Foundational Practice Required", color: "text-rose-400 bg-rose-950/80 border-rose-800" },
  };

  const readinessLevelLabel = (intel?.readinessLevel && readinessMap[intel.readinessLevel]) || {
    label: "Evaluating Baseline",
    color: "text-slate-400 bg-slate-900 border-slate-800",
  };

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950 border border-emerald-800/80 text-xs font-semibold text-emerald-300">
          <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          <span>Longitudinal Intelligence & Mistake Elimination</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Candidate Intelligence & Progress</h1>
        <p className="text-xs text-slate-400">
          Veyrai learns how you interview over time. Track your verified competencies, recurring mistake elimination, and overall hiring readiness.
        </p>
      </div>

      {loading ? (
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
          <p className="text-xs text-slate-400">Loading your candidate intelligence graph...</p>
        </div>
      ) : (
        <>
          {/* Top Readiness Hero */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs text-slate-400 uppercase font-mono">Overall Interview Readiness</span>
                <div className="flex items-baseline gap-3 pt-1">
                  <span className="text-5xl font-black text-white font-mono">{intel?.overallReadiness || 0}</span>
                  <span className="text-sm text-slate-500 font-mono">/ 100</span>
                  <span className={`text-xs px-3 py-1 rounded-full border font-semibold ${completed.length === 0 ? "text-slate-400 bg-slate-900 border-slate-800" : readinessLevelLabel.color}`}>
                    {completed.length === 0 ? "No Sessions Completed" : readinessLevelLabel.label}
                  </span>
                </div>
              </div>

              <Link
                href="/practice"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Enter Interview Gym</span>
              </Link>
            </div>

            {/* 5 Core Competency Gauges */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
              {[
                { label: "Technical Depth", val: intel?.scores?.technicalDepth || 0 },
                { label: "Architecture", val: intel?.scores?.architecture || 0 },
                { label: "Problem Solving", val: intel?.scores?.problemSolving || 0 },
                { label: "Communication", val: intel?.scores?.communication || 0 },
                { label: "Ownership", val: intel?.scores?.ownership || 0 },
              ].map((dim, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-400 truncate">{dim.label}</div>
                  <div className="text-xl font-bold text-white font-mono">{dim.val}%</div>
                  <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        dim.val >= 75 ? "bg-emerald-500" : dim.val >= 50 ? "bg-indigo-500" : "bg-amber-500"
                      }`}
                      style={{ width: `${Math.max(5, dim.val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Strengths & Weaknesses Intelligence Split */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Confirmed Strengths */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Demonstrated Strengths</span>
                </h2>
                <span className="text-[10px] text-slate-500 font-mono">Backed by Transcript Evidence</span>
              </div>

              {intel?.topStrengths && intel.topStrengths.length > 0 ? (
                <div className="space-y-3">
                  {intel.topStrengths.map((st: any, idx: number) => (
                    <div key={idx} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">{st.area}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800/80">
                          {st.level}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 italic line-clamp-2">&ldquo;{st.evidenceQuote}&rdquo;</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-500">
                  Complete your first interview to extract verified technical strengths.
                </div>
              )}
            </div>

            {/* Active Weaknesses & Gap Tracker */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-amber-400" />
                  <span>Active Weaknesses & Gaps</span>
                </h2>
                <span className="text-[10px] text-slate-500 font-mono">Targeted in Gym Drills</span>
              </div>

              {intel?.activeWeaknesses && intel.activeWeaknesses.length > 0 ? (
                <div className="space-y-3">
                  {intel.activeWeaknesses.map((wk: any, idx: number) => (
                    <div key={idx} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">{wk.area}</span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                            wk.frequency >= 2
                              ? "bg-rose-950 text-rose-400 border-rose-800"
                              : "bg-amber-950 text-amber-400 border-amber-800"
                          }`}
                        >
                          {wk.frequency}x Observed
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {wk.isResolved ? "Resolved in practice drill" : "Priority for next practice session"}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-500">
                  {completed.length === 0
                    ? "Complete your first mock interview to track and target active improvement areas."
                    : "No active gaps detected. Great performance across recent sessions!"}
                </div>
              )}
            </div>
          </div>

          {/* Session History Grid */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-indigo-400" />
              <span>Completed Interview Sessions</span>
            </h2>

            {completed.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400 space-y-2">
                <p>You haven&apos;t completed an interview session yet.</p>
                <Link
                  href="/interviews/new"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold"
                >
                  <span>Start Your First Interview</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {completed.map((int: any) => (
                  <div
                    key={int.id}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-700 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-white">{int.role}</div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-3">
                        <span>{new Date(int.createdAt).toLocaleDateString()}</span>
                        <span>•</span>
                        <span>{int.durationMinutes} min session</span>
                        <span>•</span>
                        <span className="text-emerald-400 font-mono">Completed</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/interviews/${int.id}/report`}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors"
                      >
                        Scorecard
                      </Link>
                      <Link
                        href={`/interviews/${int.id}/replay`}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-950 hover:bg-indigo-900 text-xs font-semibold text-indigo-300 border border-indigo-800/60 transition-colors"
                      >
                        Replay
                      </Link>
                      <button
                        onClick={() => handleDeleteSession(int.id, int.role)}
                        disabled={deletingId === int.id}
                        className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors"
                        title="Delete Session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
