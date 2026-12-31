"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Activity,
  Server,
  Cpu,
  CheckCircle2,
  Share2,
  ArrowRight,
  Mail,
  Briefcase,
  Users,
  Database,
  TrendingUp,
  CreditCard,
  Sparkles,
  Download,
  RotateCcw,
  AlertTriangle,
  Loader2,
  UserCheck,
  Mic,
} from "lucide-react";

import {
  buildPresentationIntelligenceView,
  createInitialPresentationScenario,
  formatDurationMmSs,
  type PresentationScenarioState,
  type PresentationSimulationEvent,
} from "@/lib/analytics/presentationScenario";
import FounderAiControlPanel from "@/components/admin/FounderAiControlPanel";
import { FounderInfrastructureTab } from "@/components/admin/FounderInfrastructureTab";
import { FounderDeltaAnalyticsTab } from "@/components/admin/FounderDeltaAnalyticsTab";
import { VeyraiIntelligenceSuitesPanel } from "@/components/intelligence/VeyraiIntelligenceSuitesPanel";

type DashboardTab = "overview" | "customers" | "interviews" | "ai_revenue" | "founding" | "delta" | "integrity" | "infrastructure";

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [intelligence, setIntelligence] = useState<any>(null);
  const [cartesiaStatus, setCartesiaStatus] = useState<any>(null);
  const [integrityData, setIntegrityData] = useState<any>(null);
  const [foundingConfig, setFoundingConfig] = useState<any>(null);
  const [presentationMode, setPresentationMode] = useState(false);
  const [presentationScenario, setPresentationScenario] = useState<PresentationScenarioState>(() =>
    createInitialPresentationScenario()
  );
  const [simBusy, setSimBusy] = useState(false);
  const [timeframe, setTimeframe] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadAll = useCallback(async (tf: "7d" | "30d" | "90d" | "all") => {
    setLoading(true);
    try {
      const [mRes, iRes, cRes, dbRes, fRes, pRes] = await Promise.all([
        fetch("/api/admin/metrics"),
        fetch(`/api/admin/intelligence?timeframe=${tf}`),
        fetch("/api/admin/cartesia/status"),
        fetch("/api/admin/database-integrity"),
        fetch("/api/admin/founding-access"),
        fetch("/api/admin/intelligence/presentation"),
      ]);

      if (!mRes.ok) {
        setErrorStatus(mRes.status);
        return;
      }

      const [mJson, iJson, cJson, dbJson, fJson, pJson] = await Promise.all([
        mRes.json().catch(() => null),
        iRes.ok ? iRes.json().catch(() => null) : null,
        cRes.ok ? cRes.json().catch(() => null) : null,
        dbRes.ok ? dbRes.json().catch(() => null) : null,
        fRes.ok ? fRes.json().catch(() => null) : null,
        pRes.ok ? pRes.json().catch(() => null) : null,
      ]);

      if (mJson) setMetrics(mJson);
      if (iJson?.intelligence) setIntelligence(iJson.intelligence);
      if (cJson) setCartesiaStatus(cJson);
      if (dbJson) setIntegrityData(dbJson);
      if (fJson?.config) setFoundingConfig(fJson.config);
      if (pJson?.scenario) setPresentationScenario(pJson.scenario);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSimulatePresentationEvent = async (event: PresentationSimulationEvent) => {
    setSimBusy(true);
    try {
      const eventId = `sim_${event}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await fetch("/api/admin/intelligence/presentation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event, eventId }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.scenario) {
        setPresentationScenario(json.scenario);
      } else if (json?.error) {
        setActionBanner({ type: "error", text: json.error });
      }
    } finally {
      setSimBusy(false);
    }
  };

  useEffect(() => {
    loadAll(timeframe);
  }, [loadAll, timeframe]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      loadAll(timeframe);
    }, 60_000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadAll, timeframe]);

  const handleQuarantineBatch = async (includeLikelyTest = false) => {
    setActionBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch("/api/admin/database-integrity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "QUARANTINE_CONFIRMED", includeLikelyTest }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionBanner({ type: "error", text: json.error || "Quarantine failed" });
      } else {
        setActionBanner({
          type: "success",
          text: `Batch ${json.batchId}: safely quarantined ${json.quarantinedCount} test/internal records from analytics with recoverable JSON snapshot.`,
        });
        await loadAll(timeframe);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleReviewAccount = async (userId: string, classification: "GENUINE" | "CONFIRMED_TEST", excludedFromAnalytics: boolean) => {
    setActionBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch("/api/admin/database-integrity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REVIEW_ACCOUNT",
          userId,
          classification,
          excludedFromAnalytics,
        }),
      });
      if (res.ok) {
        setActionBanner({ type: "success", text: `Updated account classification to ${classification}.` });
        await loadAll(timeframe);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleRollbackBatch = async (batchId: string) => {
    setActionBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch("/api/admin/database-integrity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ROLLBACK_BATCH", batchId }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActionBanner({ type: "success", text: `Rolled back batch ${batchId} (${json.restoredCount} accounts restored).` });
        await loadAll(timeframe);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportIntegrityJson = () => {
    if (!integrityData?.scan) return;
    const blob = new Blob([JSON.stringify(integrityData.scan, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veyrai-db-integrity-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleToggleFoundingOffer = async () => {
    if (!foundingConfig) return;
    setActionBusy(true);
    try {
      const nextStatus = foundingConfig.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
      const res = await fetch("/api/admin/founding-access", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (res.ok && json.config) {
        setFoundingConfig(json.config);
        setActionBanner({ type: "success", text: `Founding Access offer status updated to ${nextStatus}.` });
      }
    } finally {
      setActionBusy(false);
    }
  };

  if (errorStatus === 401) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Authentication Required</h2>
          <p className="text-xs text-slate-400">Please sign in with an authorized Founder/Admin account.</p>
          <Link href="/login?callbackUrl=/admin" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (errorStatus === 403) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Access Restricted</h2>
          <p className="text-xs text-slate-400">Founder Intelligence analytics are strictly protected by server-side RBAC.</p>
          <Link href="/dashboard" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const activeIntelligence = presentationMode
    ? buildPresentationIntelligenceView(presentationScenario, intelligence, timeframe)
    : intelligence;

  const overview = metrics?.overview || {};
  const intelOverview = activeIntelligence?.overview || {};
  const userMetrics = activeIntelligence?.userMetrics || {};
  const ivMetrics = activeIntelligence?.interviewMetrics || {};
  const bizMetrics = intelligence?.businessMetrics || {};
  const finMetrics = intelligence?.financialMetrics || {};
  const foundingMetrics = activeIntelligence?.foundingAccessMetrics || {};
  const dbIntegrity = intelligence?.databaseIntegrity || {};
  const providerHealth = metrics?.providerHealth || [];
  const auditEvents = metrics?.recentAuditEvents || [];

  const displayAvgDuration = formatDurationMmSs(ivMetrics.avgDurationSeconds);

  return (
    <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
      {/* Executive Header & Timeframe Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider ${
                presentationMode
                  ? "bg-amber-950/70 border-amber-500/40 text-amber-300"
                  : "bg-emerald-950/80 border-emerald-800/70 text-emerald-300"
              }`}
            >
              <ShieldAlert
                className={`w-3.5 h-3.5 ${presentationMode ? "text-amber-300" : "text-emerald-400"}`}
              />
              <span>
                {presentationMode
                  ? "Presentation Mode • Illustrative Demo Scenario"
                  : "Live Analytics • Authoritative Founder Intelligence"}
              </span>
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Veyrai Executive Operations &amp; Analytics
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">
            {activeIntelligence?.definitionsNote ||
              "Verified database metrics excluding test, scripted QA, and synthetic 0-answer records."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {/* Founder-only Mode Toggle */}
          <div
            role="group"
            aria-label="Founder Analytics Mode Switch"
            data-testid="founder-mode-toggle"
            className="flex items-center gap-1 bg-slate-900 border border-slate-700 p-1 rounded-2xl"
          >
            <button
              type="button"
              onClick={() => setPresentationMode(false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                !presentationMode
                  ? "bg-emerald-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Live Analytics
            </button>
            <button
              type="button"
              onClick={() => setPresentationMode(true)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                presentationMode
                  ? "bg-amber-500 text-slate-950 shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Presentation Mode
            </button>
          </div>
          <a
            href={`/api/admin/intelligence?timeframe=${timeframe}&export=csv`}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-500 hover:text-white transition"
          >
            Export Aggregated CSV
          </a>
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              autoRefresh
                ? "bg-emerald-950/70 border-emerald-700 text-emerald-300"
                : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            {autoRefresh ? "Auto-Refresh On (60s)" : "Auto-Refresh Off"}
          </button>
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-2xl">
            {(["7d", "30d", "90d", "all"] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase transition cursor-pointer ${
                  timeframe === tf
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            actionBanner.type === "success"
              ? "bg-emerald-950/60 border-emerald-800 text-emerald-200"
              : "bg-rose-950/60 border-rose-800 text-rose-200"
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        {[
          { id: "overview", label: "Executive Overview", icon: TrendingUp },
          { id: "customers", label: "Growth & Customers", icon: Users },
          { id: "interviews", label: "Interview Intelligence", icon: Mic },
          { id: "ai_revenue", label: "Revenue & Cartesia AI", icon: Cpu },
          { id: "founding", label: "Founding 8M Offer", icon: Sparkles },
          { id: "delta", label: "DELTA Analytics", icon: TrendingUp },
          { id: "integrity", label: "Database Integrity", icon: Database },
          { id: "infrastructure", label: "Infrastructure", icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as DashboardTab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                  : "bg-slate-900/80 border border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <Link
          href="/admin/partner-studio"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition bg-[#FFE57F]/15 border border-[#FFE57F]/40 text-[#FFE57F] hover:bg-[#FFE57F]/25"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Partner Studio</span>
        </Link>
      </div>

      {loading && !intelligence ? (
        <div className="py-20 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
          <span>Auditing genuine PostgreSQL telemetry &amp; Cartesia infrastructure...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: EXECUTIVE OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {presentationMode ? (
                <div className="space-y-5" data-testid="presentation-overview-panel">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                        Executive Overview
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 border border-amber-400/35 text-amber-300">
                        Illustrative demo
                      </span>
                    </div>

                    {/* Isolated Presentation Event Simulator */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { event: "NEW_REGISTRATION", label: "+1 Registration" },
                          { event: "NEW_INTERVIEW", label: "+1 Interview" },
                          { event: "INTERVIEW_COMPLETION", label: "+1 Completion" },
                          { event: "ACCOUNT_VERIFICATION", label: "+1 Verified Contact" },
                          { event: "FIRST_QUALIFYING_INTERVIEW", label: "+1 Unique Candidate" },
                          { event: "USER_ACTIVITY", label: "+1 Active User" },
                          { event: "EMPLOYER_REGISTRATION", label: "+1 Employer" },
                          { event: "ORGANIZATION_ACTIVATION", label: "+1 Company" },
                          { event: "FOUNDING_ACCESS_ACTIVATION", label: "+1 Founding 8M" },
                        ] as const
                      ).map((btn) => (
                        <button
                          key={btn.event}
                          type="button"
                          disabled={simBusy}
                          onClick={() => handleSimulatePresentationEvent(btn.event)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400/60 text-[11px] font-mono text-slate-200 hover:text-amber-200 disabled:opacity-50 transition cursor-pointer"
                        >
                          {btn.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={simBusy}
                        onClick={() => handleSimulatePresentationEvent("RESET")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 hover:bg-amber-500/25 text-[11px] font-semibold text-amber-200 disabled:opacity-50 transition cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Scenario</span>
                      </button>
                    </div>
                  </div>

                  {/* Strict 9-Card Grid (Desktop: 3x3, Tablet: 2 cols, Mobile: 1/2 cols) */}
                  <div
                    data-testid="presentation-kpi-grid"
                    className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 gap-4"
                  >
                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        REGISTERED USERS
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono">
                        {Number(intelOverview.reportedRegisteredUsers ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        ACTIVE USERS ({timeframe.toUpperCase()})
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-indigo-400 font-mono">
                        {Number(intelOverview.reportedActiveUsers ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        VERIFIED CONTACTS
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono">
                        {Number(intelOverview.reportedVerifiedEmailUsers ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        TOTAL INTERVIEWS
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-purple-400 font-mono">
                        {Number(intelOverview.reportedInterviewsCount ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        UNIQUE CANDIDATES
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono">
                        {Number(intelOverview.reportedUniqueCandidatesInterviewed ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        EMPLOYERS / COMPANIES
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-sky-400 font-mono">
                        {intelOverview.genuineEmployers ?? 0} / {intelOverview.activeCompanies ?? 0}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        FOUNDING 8M ACTIVE
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-emerald-300 font-mono">
                        {Number(intelOverview.foundingAccessUsersActive ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        TEST / INTERNAL
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-rose-400 font-mono">
                        {Number(userMetrics.confirmedTestAccounts ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        AVG INTERVIEW DURATION
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono">
                        {displayAvgDuration}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs font-mono text-amber-300/90 border border-amber-500/25 bg-amber-950/20 rounded-xl px-4 py-2.5">
                    Illustrative growth scenario — not actual business results.
                  </p>
                </div>
              ) : (
                /* Live Analytics: All 12 Verified Executive KPI Cards */
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" data-testid="live-kpi-grid">
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Registered Users</div>
                    <div className="text-2xl font-extrabold text-white font-mono">
                      {(intelOverview.reportedRegisteredUsers ?? overview.rawTotalUsers ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Event-driven persisted ledger (+1 per registration)
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Active Users ({timeframe})</div>
                    <div className="text-2xl font-extrabold text-indigo-400 font-mono">
                      {(intelOverview.reportedActiveUsers ?? intelOverview.genuineActiveUsers ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">Rolling active users in period</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Verified Contacts</div>
                    <div className="text-2xl font-extrabold text-emerald-400 font-mono">
                      {(intelOverview.reportedVerifiedEmailUsers ?? intelOverview.verifiedEmailUsers ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Phone verified: {intelOverview.reportedVerifiedPhoneUsers ?? intelOverview.verifiedPhoneUsers ?? 0} • Both: {intelOverview.reportedBothVerifiedUsers ?? intelOverview.bothVerifiedUsers ?? 0}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Total Interviews</div>
                    <div className="text-2xl font-extrabold text-purple-400 font-mono">
                      {(intelOverview.reportedInterviewsCount ?? overview.rawTotalInterviews ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Completed: {intelOverview.reportedCompletedInterviews ?? 0} • In progress/other: {intelOverview.reportedIncompleteInterviews ?? 0}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Unique Candidates Interviewed</div>
                    <div className="text-2xl font-extrabold text-white font-mono">
                      {(intelOverview.reportedUniqueCandidatesInterviewed ?? intelOverview.uniqueGenuineCandidatesInterviewed ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {intelOverview.reportedRegisteredUsers
                        ? `${Math.round(((intelOverview.reportedUniqueCandidatesInterviewed ?? 0) / intelOverview.reportedRegisteredUsers) * 100)}% of registered candidates`
                        : "Distinct interviewed candidates"}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Genuine Employers &amp; Cos.</div>
                    <div className="text-2xl font-extrabold text-sky-400 font-mono">
                      {intelOverview.genuineEmployers ?? 0} / {intelOverview.activeCompanies ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Employers / Active hiring companies</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Published Jobs / Apps</div>
                    <div className="text-2xl font-extrabold text-white font-mono">
                      {intelOverview.publishedJobs ?? 0} / {intelOverview.genuineApplications ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Live job listings / Genuine applications</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Confirmed Revenue</div>
                    <div className="text-2xl font-extrabold text-emerald-400 font-mono">
                      ₹{intelOverview.confirmedRevenueInr ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Settled PAID Razorpay ({finMetrics.abandonedCreatedCheckoutsCount ?? 0} unpaid CREATED)
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">AI Expenditure</div>
                    <div className="text-xl font-extrabold text-amber-300 font-mono">
                      {intelOverview.aiOperatingExpenditureUsd !== null && intelOverview.aiOperatingExpenditureUsd !== undefined
                        ? `$${intelOverview.aiOperatingExpenditureUsd}`
                        : "NOT AVAILABLE"}
                    </div>
                    <div className="text-[10px] text-slate-500">{intelOverview.aiExpenditureStatus || "NOT_AVAILABLE"}</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Founding 8M Active</div>
                    <div className="text-2xl font-extrabold text-emerald-300 font-mono">
                      {(intelOverview.foundingAccessUsersActive ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">VEYRAI FOUNDING ACCESS — 8 MONTHS FREE</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Test / Internal Quarantined</div>
                    <div className="text-2xl font-extrabold text-rose-400 font-mono">
                      {(userMetrics.confirmedTestAccounts ?? 0) + (userMetrics.internalAccounts ?? 0)}
                    </div>
                    <div className="text-[10px] text-slate-500">Excluded cleanly from metrics</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Avg Interview Duration</div>
                    <div className="text-2xl font-extrabold text-white font-mono">
                      {displayAvgDuration}
                    </div>
                    <div className="text-[10px] text-slate-500">Completion rate: {ivMetrics.completionRatePct ?? 0}%</div>
                  </div>
                </div>
              )}

              {/* Website Traffic & Growth Funnel (Privacy-First Aggregate + Presentation Consistent) */}
              {activeIntelligence?.websiteAnalytics && (
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#FFE57F]" />
                      <span>
                        Website Traffic &amp; Commercial Growth Funnel ({timeframe})
                        {presentationMode ? " — Illustrative" : ""}
                      </span>
                    </h2>
                    <span className="text-[11px] font-mono text-slate-400">
                      Distinct labels: Page Views vs Estimated Site Visits vs Verified DB Accounts
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Page Views</div>
                      <div className="text-xl font-extrabold text-white font-mono mt-0.5">
                        {activeIntelligence.websiteAnalytics.totalPageViews ?? 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Estimated Visits</div>
                      <div className="text-xl font-extrabold text-indigo-300 font-mono mt-0.5">
                        {activeIntelligence.websiteAnalytics.estimatedVisits ?? 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Studio Views</div>
                      <div className="text-xl font-extrabold text-[#FFE57F] font-mono mt-0.5">
                        {activeIntelligence.websiteAnalytics.funnelEvents?.studio_viewed ?? 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Demo / Requests</div>
                      <div className="text-xl font-extrabold text-sky-300 font-mono mt-0.5">
                        {(activeIntelligence.websiteAnalytics.funnelEvents?.demo_requested ?? 0) +
                          (activeIntelligence.websiteAnalytics.funnelEvents?.platform_request_submitted ?? 0)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Orgs Active / Created</div>
                      <div className="text-xl font-extrabold text-emerald-300 font-mono mt-0.5">
                        {activeIntelligence.websiteAnalytics.commercialOverview?.organizationsActivated ?? 0} /{" "}
                        {activeIntelligence.websiteAnalytics.commercialOverview?.organizationsCreated ?? 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">Commercial Leads</div>
                      <div className="text-xl font-extrabold text-white font-mono mt-0.5">
                        {activeIntelligence.websiteAnalytics.commercialOverview?.commercialLeadsCount ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-400">Popular Public Pages</div>
                      {(activeIntelligence.websiteAnalytics.popularPages || []).length === 0 ? (
                        <div className="text-slate-500">No aggregate page views recorded in this window yet.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {(activeIntelligence.websiteAnalytics.popularPages || []).slice(0, 6).map((p: any) => (
                            <div key={p.path} className="flex items-center justify-between font-mono">
                              <span className="text-slate-300 truncate">{p.path}</span>
                              <span className="text-[#FFE57F] font-bold">{p.views}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-400">Aggregate Traffic Sources</div>
                      {(activeIntelligence.websiteAnalytics.trafficSources || []).length === 0 ? (
                        <div className="text-slate-500">Direct / organic sources accumulate here automatically.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {(activeIntelligence.websiteAnalytics.trafficSources || []).slice(0, 6).map((s: any) => (
                            <div key={s.source} className="flex items-center justify-between font-mono">
                              <span className="text-slate-300 truncate">{s.source}</span>
                              <span className="text-indigo-300 font-bold">{s.visits}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Grounded / Illustrative Founder Insights */}
              <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <span>{presentationMode ? "Illustrative Scenario Insights" : "Verified Founder Business Insights"}</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(activeIntelligence?.insights || []).map((ins: any) => (
                    <div key={ins.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase font-bold text-indigo-400">{ins.category}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {ins.reportingPeriod} • n={ins.sampleSize}
                          {ins.preliminary ? (presentationMode ? " • Illustrative" : " • Preliminary") : ""}
                        </span>
                      </div>
                      <p className="text-slate-200 leading-relaxed">{ins.statement}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Legacy Admin Consoles Quick Links */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Link href="/admin/campaigns" className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-800/60 flex items-center justify-between text-xs hover:border-indigo-500 transition">
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-indigo-400" />
                    <div>
                      <div className="font-bold text-white">Campaign Console</div>
                      <div className="text-[11px] text-slate-400">Live member announcement telemetry</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-indigo-400" />
                </Link>
                <Link href="/admin/referrals" className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs hover:border-slate-700 transition">
                  <div className="flex items-center gap-3">
                    <Share2 className="w-5 h-5 text-indigo-400" />
                    <div>
                      <div className="font-bold text-white">Referral Console</div>
                      <div className="text-[11px] text-slate-400">Partner commissions &amp; attributions</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </Link>
                <Link href="/admin/jobs" className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs hover:border-slate-700 transition">
                  <div className="flex items-center gap-3">
                    <Briefcase className="w-5 h-5 text-emerald-400" />
                    <div>
                      <div className="font-bold text-white">Jobs Command Center</div>
                      <div className="text-[11px] text-slate-400">{bizMetrics.publishedJobs ?? 0} published • {bizMetrics.trashOrArchivedJobs ?? 0} trashed</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-emerald-400" />
                </Link>
              </div>
            </div>
          )}

          {/* TAB 2: GROWTH & CUSTOMERS */}
          {activeTab === "customers" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1">
                  <div className="text-slate-400">Active 7d / 30d / 90d</div>
                  <div className="text-lg font-bold text-white font-mono">
                    {userMetrics.activeUsers7d ?? 0} / {userMetrics.activeUsers30d ?? 0} / {userMetrics.activeUsers90d ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1">
                  <div className="text-slate-400">Returning Users (2+ Interviews)</div>
                  <div className="text-lg font-bold text-emerald-400 font-mono">{userMetrics.returningUsers ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1">
                  <div className="text-slate-400">1 Session &amp; Never Returned</div>
                  <div className="text-lg font-bold text-amber-300 font-mono">
                    {activeIntelligence?.customerSegments?.singleSessionNeverReturnedCount ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1">
                  <div className="text-slate-400">Registered Never Interviewed</div>
                  <div className="text-lg font-bold text-slate-300 font-mono">
                    {activeIntelligence?.customerSegments?.registeredNeverInterviewedCount ?? 0}
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>Most Active Genuine Users (PII Masked)</span>
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 pr-4">Candidate</th>
                        <th className="py-2 pr-4">Masked Email</th>
                        <th className="py-2 pr-4">Attempts</th>
                        <th className="py-2 pr-4">Completed</th>
                        <th className="py-2">Last Activity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(intelligence?.customerSegments?.topActiveGenuineUsers || []).map((u: any) => (
                        <tr key={u.userId} className="text-slate-300">
                          <td className="py-2.5 pr-4 font-semibold text-white">{u.name}</td>
                          <td className="py-2.5 pr-4 font-mono text-slate-400">{u.maskedEmail}</td>
                          <td className="py-2.5 pr-4 font-mono">{u.totalInterviews}</td>
                          <td className="py-2.5 pr-4 font-mono text-emerald-400">{u.completedInterviews}</td>
                          <td className="py-2.5 font-mono text-[11px] text-slate-400">
                            {new Date(u.lastActivityAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: INTERVIEWS */}
          {activeTab === "interviews" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Total Interview Attempts</div>
                  <div className="text-2xl font-bold text-white font-mono">{ivMetrics.genuineInterviewAttempts ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Completed / Incomplete</div>
                  <div className="text-2xl font-bold text-emerald-400 font-mono">
                    {ivMetrics.completedInterviews ?? 0} / {ivMetrics.abandonedOrIncomplete ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Synthetic Excluded</div>
                  <div className="text-2xl font-bold text-rose-400 font-mono">{ivMetrics.syntheticExcludedInterviews ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Interviews / Registered User</div>
                  <div className="text-2xl font-bold text-indigo-400 font-mono">{ivMetrics.interviewsPerGenuineUser ?? 0}</div>
                </div>
              </div>

              <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">Interview Modes Distribution ({timeframe})</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(ivMetrics.byType || {}).map(([mode, count]) => (
                    <div key={mode} className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-300">{mode}</span>
                      <span className="font-bold text-white font-mono">{String(count)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Provider Health */}
              <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Runtime Pipeline Health</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {providerHealth.map((p: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-200">{p.provider}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{p.type} • {p.latencyMs}ms</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-800 text-[10px] font-bold text-emerald-400">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Zero-Cost Route Telemetry (In-Memory Ring Stats) */}
              {metrics?.infraTelemetry?.topRoutesByHits?.length > 0 && (
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Server className="w-4 h-4 text-indigo-400" />
                      <span>Zero-Cost Route Latency &amp; Hit Telemetry (Current Worker)</span>
                    </h3>
                    <span className="text-[10px] font-mono text-slate-400">
                      Uptime: {metrics.infraTelemetry.processUptimeSeconds}s
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {metrics.infraTelemetry.topRoutesByHits.slice(0, 8).map((r: any) => (
                      <div key={r.route} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-slate-200 truncate">{r.route}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {r.count} hits • 4xx: {r.status4xx} • 5xx: {r.status5xx}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-indigo-300 shrink-0">
                          {r.avgMs}ms avg / {r.maxMs}ms max
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: REVENUE & CARTESIA AI (Strictly Genuine Live Financial & Infrastructure Records) */}
          {activeTab === "ai_revenue" && (
            <div className="space-y-6">
              {presentationMode && (
                <div className="p-3.5 rounded-2xl border border-amber-500/30 bg-amber-950/25 text-xs text-amber-200">
                  Financial reporting, Confirmed Revenue, and AI Expenditure strictly reflect genuine production records and are never altered by Presentation Mode.
                </div>
              )}
              {/* Financial Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400 flex items-center gap-1"><CreditCard className="w-3.5 h-3.5 text-emerald-400" /> Confirmed Revenue</div>
                  <div className="text-2xl font-bold text-emerald-400 font-mono">₹{finMetrics.confirmedRevenueInr ?? 0}</div>
                  <div className="text-[10px] text-slate-500">Settled orders: {finMetrics.successfulPaymentsCount ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Abandoned / Created Checkouts</div>
                  <div className="text-2xl font-bold text-amber-300 font-mono">{finMetrics.abandonedCreatedCheckoutsCount ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">AI Output Quality Failures</div>
                  <div className="text-2xl font-bold text-rose-400 font-mono">
                    {intelligence?.aiInfrastructureMetrics?.aiOutputValidationFailures ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Cost / Completed Interview</div>
                  <div className="text-2xl font-bold text-white font-mono">
                    {intelligence?.aiInfrastructureMetrics?.costPerCompletedInterviewUsd !== null &&
                    intelligence?.aiInfrastructureMetrics?.costPerCompletedInterviewUsd !== undefined
                      ? `$${intelligence.aiInfrastructureMetrics.costPerCompletedInterviewUsd}`
                      : "NOT AVAILABLE"}
                  </div>
                </div>
              </div>

              {/* Cartesia Two-Wallet Telemetry */}
              {cartesiaStatus && (
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Cpu className="w-4 h-4 text-emerald-400" />
                        <span>Cartesia Startup Grant — Two-Wallet Telemetry</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Wallet A (Sonic &amp; Ink Model Credits) is strictly separated from Wallet B (Managed Agent Dollars).
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border border-indigo-500/30 bg-indigo-500/10 text-indigo-300">
                      Managed Agents: {cartesiaStatus.snapshot?.managedAgentsEnabled ? "ENABLED" : "STANDBY (STANDALONE)"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-indigo-300">Wallet A — Sonic &amp; Ink Model Credits</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                          {cartesiaStatus.snapshot?.speechCreditsWallet?.status}
                        </span>
                      </div>
                      <div className="text-lg font-mono font-bold text-white">
                        {cartesiaStatus.snapshot?.speechCreditsWallet?.remainingCredits !== null
                          ? `${cartesiaStatus.snapshot.speechCreditsWallet.remainingCredits.toLocaleString()} credits`
                          : "NOT AVAILABLE (Requires CARTESIA_ADMIN_API_KEY)"}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Tracked TTS Chars: {cartesiaStatus.snapshot?.speechCreditsWallet?.internalTtsCharsTracked?.toLocaleString() ?? 0}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-300">Wallet B — Managed Voice Agent Dollars</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                          {cartesiaStatus.snapshot?.managedAgentWallet?.status}
                        </span>
                      </div>
                      <div className="text-lg font-mono font-bold text-white">
                        {cartesiaStatus.snapshot?.managedAgentWallet?.remainingAgentUsd !== null
                          ? `$${cartesiaStatus.snapshot.managedAgentWallet.remainingAgentUsd} USD`
                          : "NOT AVAILABLE (Requires CARTESIA_ADMIN_API_KEY)"}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Tracked Minutes: {cartesiaStatus.snapshot?.managedAgentWallet?.internalAgentMinutesTracked ?? 0}m •
                        Tracked USD: ${cartesiaStatus.snapshot?.managedAgentWallet?.internalEstimatedUsdTracked ?? 0}
                      </div>
                    </div>
                  </div>

                  {Array.isArray(cartesiaStatus.catalogue?.models) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {cartesiaStatus.catalogue.models.map((m: any) => (
                        <div key={m.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 text-[11px] flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-200 truncate">{m.display_name}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {m.provider} • {m.average_latency_ms ?? "?"}ms avg
                            </div>
                          </div>
                          <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                            ~${m.estimate30Min?.totalUsd?.toFixed(2)}/30m
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <FounderAiControlPanel />

              <VeyraiIntelligenceSuitesPanel contextLabel="Founder Capability Hub" />

              {/* Founder Evaluation Quality & Repeated Score Anomaly Analytics (Part 11) */}
              {intelligence?.evaluationAnalytics && (
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-indigo-400" />
                        <span>Evaluation Quality, Evidence Coverage &amp; Score Integrity</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Tracks AI-evaluated vs fallback scorecards, insufficient-evidence suppression, and repeated score anomalies.
                      </p>
                    </div>
                    <span className="text-[10px] font-mono px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-indigo-300">
                      Complete Evidence: {intelligence.evaluationAnalytics.completeEvidencePct}%
                    </span>
                  </div>

                  {intelligence.evaluationAnalytics.repeatedScoreAlerts?.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-amber-950/50 border border-amber-500/40 space-y-1.5 text-amber-200">
                      <div className="font-bold flex items-center gap-1.5 text-amber-300">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Repeated Score Distribution Alert</span>
                      </div>
                      {intelligence.evaluationAnalytics.repeatedScoreAlerts.map((al: any, i: number) => (
                        <div key={i} className="text-[11px]">• {al.message}</div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-slate-400 text-[10px] uppercase">Total Evaluated</div>
                      <div className="text-xl font-bold text-white font-mono">{intelligence.evaluationAnalytics.totalEvaluated}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-slate-400 text-[10px] uppercase">AI / Fallback</div>
                      <div className="text-xl font-bold text-emerald-400 font-mono">
                        {intelligence.evaluationAnalytics.aiEvaluatedCount} / {intelligence.evaluationAnalytics.fallbackEvaluatedCount}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-slate-400 text-[10px] uppercase">Insufficient Suppress</div>
                      <div className="text-xl font-bold text-amber-300 font-mono">{intelligence.evaluationAnalytics.insufficientEvidenceCount}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-slate-400 text-[10px] uppercase">Avg Coverage</div>
                      <div className="text-xl font-bold text-indigo-300 font-mono">{intelligence.evaluationAnalytics.avgEvidenceCoveragePct}%</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="text-slate-400 text-[10px] uppercase">Validation / Model Err</div>
                      <div className="text-xl font-bold text-rose-400 font-mono">
                        {intelligence.evaluationAnalytics.validationFailuresCount} / {intelligence.evaluationAnalytics.modelErrorsCount}
                      </div>
                    </div>
                  </div>

                  {intelligence.evaluationAnalytics.scoreDistribution && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-slate-300">Historical &amp; Current Score Distribution</div>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(intelligence.evaluationAnalytics.scoreDistribution).map(([scoreVal, count]: [string, any]) => (
                          <span
                            key={scoreVal}
                            className="px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-200"
                          >
                            {scoreVal === "NOT_AVAILABLE" ? "Not Available" : `${scoreVal}/100`}: <strong className="text-indigo-300">{count}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: FOUNDING 8-MONTH ACCESS */}
          {activeTab === "founding" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Activated Genuine Grants</div>
                  <div className="text-2xl font-bold text-white font-mono">{foundingMetrics.totalActivated ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Active / Expired / Upgraded</div>
                  <div className="text-lg font-bold text-emerald-400 font-mono">
                    {foundingMetrics.activeCount ?? 0} / {foundingMetrics.expiredCount ?? 0} / {foundingMetrics.upgradedCount ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Remaining Seat Capacity</div>
                  <div className="text-2xl font-bold text-indigo-300 font-mono">
                    {foundingMetrics.remainingSeatCapacity ?? 500} / {foundingMetrics.maxCapacity ?? 500}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Campaign AI Cost</div>
                  <div className="text-2xl font-bold text-amber-300 font-mono">
                    ${foundingMetrics.estimatedCampaignAiCostUsd ?? 0}
                  </div>
                </div>
              </div>

              {foundingConfig && (
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-white">{foundingConfig.offerName}</div>
                    <div className="text-slate-400">
                      Status: <strong className="text-emerald-300">{foundingConfig.status}</strong> • Duration:{" "}
                      <strong>{foundingConfig.freeMonthsDuration} months</strong> • Candidate Fair-Use Cap:{" "}
                      <strong>{foundingConfig.candidateFairUseMonthlyCap}/30d</strong> • Employer Pilot Cap:{" "}
                      <strong>{foundingConfig.employerPilotCap}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleToggleFoundingOffer}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition cursor-pointer shrink-0"
                  >
                    {foundingConfig.status === "ACTIVE" ? "Pause Offer Enrollment" : "Resume Offer Enrollment"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: DATABASE INTEGRITY */}
          {activeTab === "delta" && <FounderDeltaAnalyticsTab />}
          {activeTab === "infrastructure" && <FounderInfrastructureTab />}

          {activeTab === "integrity" && (
            <div className="space-y-6">
              {presentationMode && (
                <div className="p-3.5 rounded-2xl border border-amber-500/30 bg-amber-950/25 text-xs text-amber-200">
                  Database Integrity &amp; Quarantine always displays genuine production records and audit actions untouched by Presentation Mode.
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-rose-400" />
                    <span>DATABASE INTEGRITY &amp; SAFE QUARANTINE CONSOLE</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Multi-signal detection with recoverable JSON snapshots. Financial records are never auto-deleted.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportIntegrityJson}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Scan JSON</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleQuarantineBatch(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Quarantine Confirmed Test &amp; Internal (Reversible)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Confirmed Test Accounts</div>
                  <div className="text-2xl font-bold text-rose-400 font-mono">{dbIntegrity.confirmedTestAccounts ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Likely Test / Review Queue</div>
                  <div className="text-2xl font-bold text-amber-300 font-mono">
                    {dbIntegrity.likelyTestAccounts ?? 0} / {dbIntegrity.accountsAwaitingReview ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Excluded Synthetic Interviews</div>
                  <div className="text-2xl font-bold text-purple-400 font-mono">{dbIntegrity.testInterviewRecords ?? 0}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
                  <div className="text-slate-400">Duplicate / Invalid Contact</div>
                  <div className="text-2xl font-bold text-slate-200 font-mono">
                    {dbIntegrity.duplicateClusters ?? 0} / {dbIntegrity.invalidPhoneRecords ?? 0}
                  </div>
                </div>
              </div>

              {/* Cleanup Batches with Rollback */}
              {Array.isArray(integrityData?.batches) && integrityData.batches.length > 0 && (
                <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3 text-xs">
                  <h3 className="font-bold text-white">Cleanup Audit Batches (Reversible)</h3>
                  <div className="space-y-2">
                    {integrityData.batches.map((b: any) => (
                      <div key={b.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-indigo-300 font-bold">{b.id} • {b.status}</div>
                          <div className="text-slate-400">{b.notes}</div>
                        </div>
                        {b.status === "APPLIED" && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleRollbackBatch(b.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Rollback</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Account Review Table */}
              <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">Flagged / Non-Genuine Account Classification Review</h3>
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800 sticky top-0 bg-slate-900">
                      <tr>
                        <th className="py-2 pr-3">Masked Email</th>
                        <th className="py-2 pr-3">Classification</th>
                        <th className="py-2 pr-3">Conf.</th>
                        <th className="py-2 pr-3">Signals</th>
                        <th className="py-2">Founder Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(dbIntegrity.quarantinedRecordsSample || []).map((r: any) => (
                        <tr key={r.userId} className="text-slate-300">
                          <td className="py-2 pr-3 font-mono">{r.maskedEmail}</td>
                          <td className="py-2 pr-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-950 border border-slate-700">
                              {r.classification}
                            </span>
                          </td>
                          <td className="py-2 pr-3 font-mono">{Math.round((r.confidenceScore || 0) * 100)}%</td>
                          <td className="py-2 pr-3 text-[11px] text-slate-400 max-w-xs truncate">
                            {(r.reasons || []).join("; ")}
                          </td>
                          <td className="py-2 flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => handleReviewAccount(r.userId, "GENUINE", false)}
                              className="px-2 py-1 rounded bg-emerald-950 border border-emerald-800 text-[10px] font-bold text-emerald-300 cursor-pointer"
                            >
                              Mark Genuine
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => handleReviewAccount(r.userId, "CONFIRMED_TEST", true)}
                              className="px-2 py-1 rounded bg-rose-950 border border-rose-800 text-[10px] font-bold text-rose-300 cursor-pointer"
                            >
                              Exclude
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Audit Events Footer */}
          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-400" />
              <span>Recent System Audit Events</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {auditEvents.slice(0, 6).map((evt: any) => (
                <div key={evt.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="font-mono text-indigo-400 font-bold truncate">{evt.action}</div>
                    <div className="text-slate-500 font-mono truncate">{evt.details}</div>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
