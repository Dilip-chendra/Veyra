"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Video,
  Clock,
  CheckCircle2,
  ArrowRight,
  Plus,
  Filter,
  Calendar,
  BarChart2,
  Trash2,
  Loader2,
} from "lucide-react";

export default function SessionsPage() {
  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED">("ALL");

  const handleDeleteSession = async (id: string, role: string) => {
    if (!window.confirm(`Are you sure you want to remove the "${role}" interview session? This cannot be undone.`)) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/interviews/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to remove session");
      }
      setInterviews((prev) => prev.filter((i) => i.id !== id));
    } catch (err: any) {
      alert(err.message || "Could not delete session");
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    fetch("/api/interviews/list")
      .then((r) => (r.ok ? r.json() : { interviews: [] }))
      .then((res) => {
        if (res?.interviews) setInterviews(res.interviews);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = filter === "ALL" ? interviews : interviews.filter((i) => i.status === filter);

  const statusColors: Record<string, string> = {
    COMPLETED: "bg-emerald-950 text-emerald-400 border-emerald-800",
    IN_PROGRESS: "bg-indigo-950 text-indigo-400 border-indigo-800",
    SCHEDULED: "bg-amber-950 text-amber-400 border-amber-800",
    CANCELLED: "bg-rose-950 text-rose-400 border-rose-800",
    PAUSED: "bg-slate-800 text-slate-400 border-slate-700",
  };

  return (
    <div className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-950 border border-indigo-800/80 text-[11px] font-mono text-indigo-300">
            <Video className="w-3 h-3" />
            <span>Interview Session History</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            My Sessions
          </h1>
          <p className="text-xs text-slate-400">
            {interviews.length} total interview session{interviews.length !== 1 ? "s" : ""} in your history
          </p>
        </div>
        <Link
          href="/interviews/new"
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Interview</span>
        </Link>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total", count: interviews.length, color: "text-white" },
          { label: "Completed", count: interviews.filter((i) => i.status === "COMPLETED").length, color: "text-emerald-400" },
          { label: "In Progress", count: interviews.filter((i) => i.status === "IN_PROGRESS").length, color: "text-indigo-400" },
          { label: "Scheduled", count: interviews.filter((i) => i.status === "SCHEDULED").length, color: "text-amber-400" },
        ].map((stat) => (
          <div key={stat.label} className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{stat.label}</div>
            <div className={`text-2xl font-bold font-mono ${stat.color}`}>{stat.count}</div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter className="w-3.5 h-3.5 text-slate-500" />
        {(["ALL", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors border ${
              filter === f
                ? "bg-indigo-600 border-indigo-500 text-white"
                : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            {f.replace("_", " ")}
          </button>
        ))}
      </div>

      {/* Sessions List */}
      {loading ? (
        <div className="text-center py-16 text-slate-500 text-xs">Loading sessions...</div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-3xl bg-slate-900/40 border border-slate-800 border-dashed text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 mx-auto flex items-center justify-center">
            <Video className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-sm font-bold text-slate-200">
              {filter === "ALL" ? "No Interview Sessions Yet" : `No ${filter.replace("_", " ")} sessions`}
            </h3>
            <p className="text-xs text-slate-400">
              {filter === "ALL"
                ? "Configure your resume, role, and GitHub to begin your first adaptive interview."
                : "Try changing the filter to see other sessions."}
            </p>
          </div>
          {filter === "ALL" && (
            <Link
              href="/interviews/new"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs shadow-md shadow-indigo-600/20"
            >
              <span>Start First Interview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((interview: any) => (
            <div
              key={interview.id}
              className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-100">{interview.role}</span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusColors[interview.status] || statusColors.PAUSED}`}>
                      {interview.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                    <span className="flex items-center gap-1">
                      <Video className="w-3 h-3" />
                      {interview.interviewType}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {interview.durationMinutes} min
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(interview.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span className="flex items-center gap-1">
                      <BarChart2 className="w-3 h-3" />
                      {interview.difficulty}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {interview.status === "COMPLETED" ? (
                    <Link
                      href={`/interviews/${interview.id}/report`}
                      className="px-4 py-2 bg-emerald-900/50 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      View Report
                    </Link>
                  ) : interview.status === "SCHEDULED" || interview.status === "IN_PROGRESS" || interview.status === "PAUSED" ? (
                    <Link
                      href={`/interviews/${interview.id}/live`}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Enter Room
                    </Link>
                  ) : null}

                  <button
                    onClick={() => handleDeleteSession(interview.id, interview.role)}
                    disabled={deletingId === interview.id}
                    className="p-2 bg-slate-800/80 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-700/80 hover:border-rose-800 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                    title="Remove session"
                  >
                    {deletingId === interview.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
