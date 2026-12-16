"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Building2,
  CheckCircle2,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Sliders,
} from "lucide-react";

interface FounderOrgRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  organizationType: string;
  status: "ACTIVE" | "SUSPENDED";
  displayName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  aiInterviewerName: string;
  welcomeMessage: string | null;
  customDomain: string | null;
  enabledFeatures: string[];
  monthlyInterviewLimit: number;
  totalMembers: number;
  totalInterviews: number;
  monthUsage: {
    interviewsCreated: number;
    interviewsCompleted: number;
    voiceSeconds: number;
  };
  owners: Array<{ name: string; email: string }>;
  agreement: {
    provider: string;
    billingMode: string;
    currency: string;
    status: string;
    notes: string | null;
  } | null;
}

interface AuditRow {
  id: string;
  orgId: string | null;
  action: string;
  details: string | null;
  timestamp: string;
}

export function FounderOrganisationsControlSection() {
  const [monthKey, setMonthKey] = useState<string>("");
  const [orgs, setOrgs] = useState<FounderOrgRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrgId, setBusyOrgId] = useState<string | null>(null);
  const [quotaEdits, setQuotaEdits] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [platformMetrics, setPlatformMetrics] = useState<{
    users?: number;
    interviewsTotal?: number;
    interviewsCompleted?: number;
    publishedJobs?: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [orgsRes, metricsRes] = await Promise.all([
        fetch("/api/admin/organisations", { cache: "no-store" }),
        fetch("/api/system/public-metrics", { cache: "no-store" }),
      ]);
      if (orgsRes.ok) {
        const data = (await orgsRes.json()) as {
          monthKey: string;
          organizations: FounderOrgRow[];
          recentAudit: AuditRow[];
        };
        setMonthKey(data.monthKey || "");
        setOrgs(data.organizations || []);
        setAuditLogs(data.recentAudit || []);
        const initialQuotas: Record<string, string> = {};
        for (const o of data.organizations || []) {
          initialQuotas[o.id] = String(o.monthlyInterviewLimit);
        }
        setQuotaEdits(initialQuotas);
      }
      if (metricsRes.ok) {
        const m = await metricsRes.json();
        setPlatformMetrics(m);
      }
    } catch {
      // leave error silently if access denied (parent panel handles 401/403)
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOrgControlUpdate = async (
    orgId: string,
    patch: { status?: "ACTIVE" | "SUSPENDED"; monthlyInterviewLimit?: number }
  ) => {
    setBusyOrgId(orgId);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/organisations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, ...patch }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Failed to update organisation." });
        return;
      }
      setFeedback({ type: "ok", text: "Organisation status and controls updated." });
      await loadData();
    } catch {
      setFeedback({ type: "err", text: "Network error updating organisation." });
    } finally {
      setBusyOrgId(null);
    }
  };

  if (loading && orgs.length === 0) {
    return null;
  }

  const activeCount = orgs.filter((o) => o.status === "ACTIVE").length;
  const suspendedCount = orgs.filter((o) => o.status === "SUSPENDED").length;
  const monthlyInterviews = orgs.reduce((sum, o) => sum + (o.monthUsage?.interviewsCreated ?? 0), 0);

  return (
    <div className="bg-[#06070d] text-white px-4 sm:px-6 pb-16">
      <div className="max-w-6xl mx-auto space-y-8 border-t border-white/10 pt-10">
        {/* Authentic DB Reconciliation Summary */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.22em] text-[#FFE57F]">
              FOUNDER COMMERCIAL CONSOLE · REAL DB RECONCILIATION
            </p>
            <h2 className="text-2xl font-bold tracking-tight">
              Provisioned Organisations &amp; Quota Controls
            </h2>
            <p className="text-xs text-slate-400">
              All counts reflect live PostgreSQL records with legacy baseline offsets removed (0 offset).
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-xl border border-white/15 text-xs text-slate-200 hover:border-white/35 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Console</span>
          </button>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
            <p className="text-xs text-slate-400">Active / Suspended Orgs</p>
            <p className="text-2xl font-bold mt-1">
              {activeCount} <span className="text-sm font-normal text-amber-300">/ {suspendedCount} paused</span>
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
            <p className="text-xs text-slate-400">Org Interviews ({monthKey || "Current Month"})</p>
            <p className="text-2xl font-bold mt-1">{monthlyInterviews}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
            <p className="text-xs text-slate-400">Genuine Registered Users</p>
            <p className="text-2xl font-bold mt-1">{platformMetrics?.users ?? "—"}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
            <p className="text-xs text-slate-400">Genuine Completed Interviews</p>
            <p className="text-2xl font-bold mt-1">
              {platformMetrics?.interviewsCompleted ?? "—"}{" "}
              <span className="text-xs font-normal text-slate-400">/ {platformMetrics?.interviewsTotal ?? "—"} total</span>
            </p>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border p-4 text-sm flex items-center gap-2.5 ${
              feedback.type === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/40 bg-rose-500/10 text-rose-200"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Active / Suspended Orgs List */}
        {orgs.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-8 text-center text-sm text-slate-400">
            No provisioned commercial organisations found yet.
          </div>
        ) : (
          <div className="space-y-4">
            {orgs.map((org) => {
              const isPaused = org.status === "SUSPENDED";
              return (
                <div
                  key={org.id}
                  className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Building2 className="w-4 h-4 text-[#FFE57F]" />
                        <h3 className="text-lg font-bold text-white">{org.displayName}</h3>
                        <span
                          className="w-3 h-3 rounded-full border border-white/20"
                          style={{ backgroundColor: org.primaryColor }}
                          title={`Primary ${org.primaryColor}`}
                        />
                        <span className="px-2.5 py-0.5 rounded-full text-xs bg-white/5 border border-white/10 text-slate-300">
                          {org.organizationType}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            isPaused
                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          }`}
                        >
                          {org.status} · {org.plan}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                        <Link
                          href={`/p/${org.slug}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 font-mono text-[#FFE57F] hover:underline"
                        >
                          <span>/p/{org.slug}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <span>
                          Members: <strong>{org.totalMembers}</strong>
                        </span>
                        <span>
                          Month Quota:{" "}
                          <strong>
                            {org.monthUsage.interviewsCreated} / {org.monthlyInterviewLimit}
                          </strong>
                        </span>
                        <span>
                          All-Time Interviews: <strong>{org.totalInterviews}</strong>
                        </span>
                        {org.agreement && (
                          <span>
                            Agreement: <strong>{org.agreement.provider}</strong> ({org.agreement.status})
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-400">
                        Owners:{" "}
                        {org.owners.length > 0
                          ? org.owners.map((o) => `${o.name} (${o.email})`).join(", ")
                          : "Unassigned"}
                        {" · "}Features: {org.enabledFeatures.join(", ")}
                      </p>
                    </div>

                    {/* Controls */}
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          aria-label={`Monthly quota for ${org.displayName}`}
                          value={quotaEdits[org.id] ?? String(org.monthlyInterviewLimit)}
                          onChange={(e) =>
                            setQuotaEdits((prev) => ({ ...prev, [org.id]: e.target.value }))
                          }
                          className="w-24 min-h-[40px] px-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={busyOrgId === org.id}
                          onClick={() =>
                            handleOrgControlUpdate(org.id, {
                              monthlyInterviewLimit: Number(
                                quotaEdits[org.id] ?? org.monthlyInterviewLimit
                              ),
                            })
                          }
                          className="min-h-[40px] px-3 rounded-xl border border-white/15 text-xs text-slate-200 hover:border-[#FFE57F] cursor-pointer disabled:opacity-50"
                        >
                          Save Quota
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={busyOrgId === org.id}
                        onClick={() =>
                          handleOrgControlUpdate(org.id, {
                            status: isPaused ? "ACTIVE" : "SUSPENDED",
                          })
                        }
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          isPaused
                            ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/40 hover:bg-emerald-500/30"
                            : "bg-amber-500/15 text-amber-200 border border-amber-500/35 hover:bg-amber-500/25"
                        }`}
                      >
                        {isPaused ? (
                          <>
                            <PlayCircle className="w-4 h-4" />
                            <span>Reactivate Org</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle className="w-4 h-4" />
                            <span>Suspend Org</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Recent Organisation Audit Events */}
        {auditLogs.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400">
              <Activity className="w-4 h-4 text-[#FFE57F]" />
              <span>Recent Organisation Audit Events</span>
            </div>
            <div className="divide-y divide-white/10 text-xs">
              {auditLogs.slice(0, 10).map((evt) => (
                <div key={evt.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-slate-300">
                  <span className="font-mono text-[#FFE57F]">{evt.action}</span>
                  <span className="text-slate-400 truncate max-w-lg">{evt.details}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
