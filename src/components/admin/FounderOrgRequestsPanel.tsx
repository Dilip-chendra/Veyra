"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, Building2, ShieldAlert, ArrowLeft } from "lucide-react";

interface OrgRequestItem {
  id: string;
  requesterName: string;
  requesterEmail: string;
  organizationName: string;
  organizationType: string;
  teamSize: string | null;
  message: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  provisionedOrgId: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export function FounderOrgRequestsPanel() {
  const [requests, setRequests] = useState<OrgRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = statusFilter === "ALL" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
      const res = await fetch(`/api/admin/org-requests${q}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Founder access required to view organisation approvals.");
        setRequests([]);
        return;
      }
      setRequests(data.requests || []);
    } catch {
      setErrorMsg("Unable to load organisation onboarding queue.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleDecision = async (requestId: string, decision: "APPROVE" | "REJECT") => {
    setBusyId(requestId);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/admin/org-requests/${encodeURIComponent(requestId)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          plan: decision === "APPROVE" ? "PRO" : undefined,
          monthlyInterviewLimit: decision === "APPROVE" ? 150 : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to process approval decision.");
        return;
      }
      setActionMsg(
        decision === "APPROVE"
          ? `Approved ${data.organization?.name || "organisation"} (ID: ${data.organization?.id || "ok"})${data.idempotentReplay ? " [idempotent replay]" : ""}.`
          : "Request rejected."
      );
      await loadRequests();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#06070d] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Founder Hub
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Building2 className="w-6 h-6 text-[#FFE57F]" />
              <span>Founder Organisation Approvals</span>
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Idempotent multi-tenant provisioning queue gated exclusively to the Veyrai Founder.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {["PENDING", "APPROVED", "REJECTED", "ALL"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition ${
                  statusFilter === st
                    ? "bg-[#FFE57F] text-[#06070d]"
                    : "bg-[#0b0d17] text-slate-300 border border-white/10"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {actionMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading approval queue…</div>
        ) : requests.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-10 text-center space-y-2">
            <p className="text-base font-medium text-white">No {statusFilter.toLowerCase()} organisation requests</p>
            <p className="text-xs text-slate-400">
              Incoming submissions from Veyrai Studio / Book Demo appear here for manual Founder activation.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-white">{r.organizationName}</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs bg-white/5 border border-white/10 text-slate-300">
                      {r.organizationType}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs bg-[#FFE57F]/15 text-[#FFE57F]">
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Requester: {r.requesterName} ({r.requesterEmail}){r.teamSize ? ` · ${r.teamSize}` : ""}
                  </p>
                  {r.message && <p className="text-xs text-slate-400 max-w-2xl">{r.message}</p>}
                  {r.provisionedOrgId && (
                    <p className="text-xs text-emerald-300">
                      Provisioned Org ID: {r.provisionedOrgId}
                    </p>
                  )}
                </div>

                {r.status === "PENDING" && (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleDecision(r.id, "APPROVE")}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#FFE57F] text-[#06070d] font-semibold text-xs hover:opacity-90 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Approve &amp; Provision
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleDecision(r.id, "REJECT")}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-rose-500/40 text-rose-200 text-xs hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
