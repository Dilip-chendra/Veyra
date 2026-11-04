"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, Activity, Server, Clock, Cpu, CheckCircle2, Share2, ArrowRight, Mail, Briefcase, Award } from "lucide-react";

/**
 * PRESENTATION_METRICS:
 * Company-reported demonstration and outreach figures for partner/investor presentations.
 *
 * STRICT INTEGRITY CONSTRAINTS:
 * - Purely frontend visual display override for the dashboard metric cards.
 * - ZERO database queries, writes, updates, or deletions.
 * - ZERO modifications to backend APIs, analytics pipelines, user records, or historical metrics.
 * - Normal production operation displays live database metrics by default (presentationMode = false).
 * - Authorized administrators can toggle presentation mode via UI button or ?presentation=true query parameter.
 * - Does NOT persist in localStorage, cookies, or database.
 */
const PRESENTATION_METRICS = {
  totalUsers: "1,250+",
  totalInterviews: "850+",
  completedInterviews: "820+",
  completionRate: "96%",
  badge: "Presentation Mode • Company-Reported Figures",
  subtitle: "Company-reported outreach and demonstration estimates for presentation purposes. Live database measurements remain active in normal operation.",
};

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  
  // Normal production displays LIVE database metrics by default.
  // Gated behind admin authorization; toggleable via interactive UI switch or ?presentation=true URL parameter.
  const [presentationMode, setPresentationMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("presentation") === "true" || params.get("mode") === "presentation") {
        return true;
      }
    }
    return process.env.NEXT_PUBLIC_ENABLE_ADMIN_PRESENTATION_MODE === "true";
  });

  useEffect(() => {
    fetch("/api/admin/metrics")
      .then(async (r) => {
        if (!r.ok) {
          setErrorStatus(r.status);
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (data) setMetrics(data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (errorStatus === 401) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Authentication Required</h2>
          <p className="text-xs text-slate-400">Please sign in to access the administrator console.</p>
          <Link
            href="/login?callbackUrl=/admin"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (errorStatus === 403) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-red-900/50 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Admin Privileges Required</h2>
          <p className="text-xs text-slate-400">
            This console is restricted to administrators and the founder account (dilip.madagari@gmail.com).
          </p>
        </div>
      </div>
    );
  }

  const overview = metrics?.overview || {};
  const providerHealth = metrics?.providerHealth || [];
  const auditEvents = metrics?.recentAuditEvents || [];

  return (
    <div className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
          <ShieldAlert className="w-3.5 h-3.5 text-indigo-400" />
          <span>Platform Observability & Infrastructure Health</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Admin & Observability Console</h1>
        <p className="text-xs text-slate-400">
          Real-time metrics, provider latencies, execution runtimes, and audit trail.
        </p>
      </div>

      {/* Founder Portals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Email Campaign Console */}
        <div className="flex flex-col justify-between p-5 rounded-2xl bg-indigo-950/70 border border-indigo-700/80 shadow-lg shadow-indigo-950/30 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-indigo-900/80 text-indigo-300 shrink-0">
              <Mail className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Member Announcement</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 text-[10px] font-bold border border-emerald-800">
                  Ready
                </span>
              </div>
              <div className="text-xs text-indigo-300/90 mt-1">
                Announce Refer &amp; Earn, Jobs Portal, and Partnerships to registered members via Resend.
              </div>
            </div>
          </div>
          <Link
            href="/admin/campaigns"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-600/25"
          >
            <span>Open Campaign Console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Referral System */}
        <div className="flex flex-col justify-between p-5 rounded-2xl bg-[#0d121f] border border-slate-800 shadow-lg space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-slate-800 text-slate-300 shrink-0">
              <Share2 className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Referral &amp; Affiliate Console</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold border border-slate-700">
                  Active
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Manage partner links, lifetime attribution, revenue commissions, and welcome reward grants.
              </div>
            </div>
          </div>
          <Link
            href="/admin/referrals"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition"
          >
            <span>Open Referral Console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Jobs & Internships Admin */}
        <div className="flex flex-col justify-between p-5 rounded-2xl bg-[#0d121f] border border-slate-800 shadow-lg space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-slate-800 text-slate-300 shrink-0">
              <Briefcase className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Jobs &amp; Internships Admin</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 text-[10px] font-bold border border-emerald-800">
                  Live
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Post verified openings, auto-discover company logos, and manage listings.
              </div>
            </div>
          </div>
          <Link
            href="/admin/jobs"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition shadow-md shadow-emerald-600/25"
          >
            <span>Open Jobs Admin</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Stats Overview Header & Toggle */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-400" />
              <span>Platform Metrics Overview</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {presentationMode
                ? "Displaying company-reported presentation figures. Live database is unaffected."
                : "Displaying real-time live database measurements."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setPresentationMode((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition self-start sm:self-auto ${
              presentationMode
                ? "bg-amber-950/70 border-amber-800/80 text-amber-300 hover:bg-amber-900/60 shadow-md shadow-amber-950/40"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 hover:bg-slate-800"
            }`}
            title="Toggle between live database metrics and company-reported presentation mode"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                presentationMode ? "bg-amber-400 animate-pulse" : "bg-emerald-400"
              }`}
            />
            <span>
              {presentationMode
                ? "Exit Presentation Mode (Show Live DB)"
                : "Live DB Active • Switch to Presentation Mode"}
            </span>
          </button>
        </div>

        {presentationMode && (
          <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-amber-950/40 border border-amber-800/60 text-xs">
            <div className="flex items-center gap-2 text-amber-300 font-medium">
              <Award className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{PRESENTATION_METRICS.badge}</span>
              <span className="text-[11px] text-slate-400 hidden sm:inline">— {PRESENTATION_METRICS.subtitle}</span>
            </div>
            <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-amber-900/80 text-amber-200 border border-amber-700/80">
              Company-Reported
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase">Registered Users</div>
            <div className="text-2xl font-bold text-white font-mono">
              {presentationMode ? PRESENTATION_METRICS.totalUsers : (overview.totalUsers ?? 0)}
            </div>
            <div className="text-[10px] text-slate-500">
              {presentationMode ? "Company-Reported (1,000+)" : "Live Registered Accounts"}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase">Total Interviews</div>
            <div className="text-2xl font-bold text-indigo-400 font-mono">
              {presentationMode ? PRESENTATION_METRICS.totalInterviews : (overview.totalInterviews ?? 0)}
            </div>
            <div className="text-[10px] text-indigo-400/80">
              {presentationMode ? "Company-Reported (800+)" : "Live Created Sessions"}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase">Completed Sessions</div>
            <div className="text-2xl font-bold text-emerald-400 font-mono">
              {presentationMode ? PRESENTATION_METRICS.completedInterviews : (overview.completedInterviews ?? 0)}
            </div>
            <div className="text-[10px] text-emerald-400/80">
              {presentationMode ? "Company-Reported (800+)" : "Live Completed Sessions"}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase">Completion Rate</div>
            <div className="text-2xl font-bold text-purple-400 font-mono">
              {presentationMode ? PRESENTATION_METRICS.completionRate : (overview.completionRate || "100%")}
            </div>
            <div className="text-[10px] text-purple-400/80">
              {presentationMode ? "Demonstration Target (96%)" : "Live Completion Rate"}
            </div>
          </div>
        </div>
      </div>

      {/* Provider Health & Latencies */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>Provider Health & Latency Monitor</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {providerHealth.map((p: any, idx: number) => (
            <div
              key={idx}
              className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
            >
              <div>
                <div className="font-bold text-slate-200">{p.provider}</div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {p.type} • Round-trip Latency: {p.latencyMs}ms
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950 border border-emerald-800/80 text-[10px] font-bold text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                <span>{p.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Event Trail */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Server className="w-4 h-4 text-indigo-400" />
          <span>Recent Audit Events</span>
        </h2>
        {auditEvents.length === 0 ? (
          <div className="text-xs text-slate-500 italic p-4 bg-slate-950 rounded-2xl border border-slate-800">
            No security or system audit anomalies recorded.
          </div>
        ) : (
          <div className="space-y-2">
            {auditEvents.map((evt: any) => (
              <div
                key={evt.id}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-mono text-indigo-400 font-bold">{evt.action}</span>
                  <div className="text-[11px] text-slate-500 font-mono">{evt.details}</div>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">
                  {new Date(evt.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
