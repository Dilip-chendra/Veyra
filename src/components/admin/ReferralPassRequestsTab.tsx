"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Bell,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Clock,
  ExternalLink,
  ShieldCheck,
  Search,
  RefreshCw,
  User,
  Mail,
  Briefcase,
  FileText,
  Send,
  Loader2,
  ChevronRight,
  Sparkles,
} from "lucide-react";

interface ReferralPassRequestItem {
  id: string;
  userId: string;
  jobId: string;
  fullName: string;
  email: string;
  experienceLevel: string;
  resumeUrl: string;
  portfolioUrl?: string | null;
  skills: string;
  candidateNote?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "MORE_INFO_REQUIRED";
  adminNotes?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
  job: {
    id: string;
    title: string;
    slug: string;
    location: string;
    company: {
      name: string;
      logoUrl?: string | null;
    };
  };
  user: {
    name?: string | null;
    email: string;
    phone?: string | null;
  };
}

interface Metrics {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  moreInfo: number;
}

export function ReferralPassRequestsTab() {
  const [requests, setRequests] = useState<ReferralPassRequestItem[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    moreInfo: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<ReferralPassRequestItem | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const res = await fetch(`/api/admin/referral-passes?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load referral pass requests");

      const data = await res.json();
      setRequests(data.requests || []);
      if (data.metrics) setMetrics(data.metrics);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleUpdateStatus = async (
    targetId: string,
    newStatus: "APPROVED" | "REJECTED" | "MORE_INFO_REQUIRED"
  ) => {
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch(`/api/admin/referral-passes/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: newStatus,
          adminNotes: adminNotes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");

      setActionSuccess(`Request marked as ${newStatus}`);
      setSelectedRequest(null);
      setAdminNotes("");
      fetchRequests();
    } catch (err: any) {
      setActionError(err.message || "Failed to update status");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-sm">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Total Requests</span>
          <div className="text-xl sm:text-2xl font-black text-white mt-1">{metrics.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-800/40 shadow-sm">
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Pending Review
          </span>
          <div className="text-xl sm:text-2xl font-black text-amber-300 mt-1">{metrics.pending}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-800/40 shadow-sm">
          <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Approved
          </span>
          <div className="text-xl sm:text-2xl font-black text-emerald-300 mt-1">{metrics.approved}</div>
        </div>
        <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-800/40 shadow-sm">
          <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Info Needed
          </span>
          <div className="text-xl sm:text-2xl font-black text-cyan-300 mt-1">{metrics.moreInfo}</div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-800/40 shadow-sm">
          <span className="text-[10px] font-mono uppercase tracking-wider text-rose-400 flex items-center gap-1">
            <XCircle className="w-3 h-3" /> Rejected
          </span>
          <div className="text-xl sm:text-2xl font-black text-rose-300 mt-1">{metrics.rejected}</div>
        </div>
      </div>

      {/* 2. Controls & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/60 border border-slate-800 p-3 rounded-2xl">
        {/* Status Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(["ALL", "PENDING", "APPROVED", "MORE_INFO_REQUIRED", "REJECTED"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                statusFilter === s
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              {s === "ALL" ? "All Requests" : s.replace(/_/g, " ")}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search candidate, job, email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            onClick={() => fetchRequests()}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white transition"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800 text-emerald-300 text-xs flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-400 hover:text-white">&times;</button>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-rose-400 hover:text-white">&times;</button>
        </div>
      )}

      {/* 3. Requests Feed */}
      {loading ? (
        <div className="p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Loading referral pass applications...</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-3">
          <Bell className="w-8 h-8 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">No Referral Pass Requests Found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {statusFilter !== "ALL"
              ? `There are currently no requests with status "${statusFilter}".`
              : "No candidate referral pass requests have been submitted yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {requests.map((req) => (
            <div
              key={req.id}
              className="p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition shadow-md space-y-4"
            >
              {/* Row 1: Applicant info & Badges */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold font-mono text-sm shrink-0">
                    {req.fullName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-white">{req.fullName}</h4>
                      {/* Entitlement Badge */}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        <ShieldCheck className="w-3 h-3 text-emerald-400" />
                        <span>Paid Credit Verified</span>
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                      <span>{req.email}</span>
                      <span>&bull;</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {new Date(req.createdAt).toLocaleDateString()} at {new Date(req.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status Pill */}
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${
                      req.status === "APPROVED"
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                        : req.status === "MORE_INFO_REQUIRED"
                        ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                        : req.status === "REJECTED"
                        ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                        : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    }`}
                  >
                    {req.status.replace(/_/g, " ")}
                  </span>
                </div>
              </div>

              {/* Row 2: Target Opportunity */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">Target Role</span>
                  <span className="font-bold text-white">{req.job.title}</span>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">Company</span>
                  <span className="font-bold text-slate-300">{req.job.company.name}</span>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">Applicant Experience</span>
                  <span className="font-bold text-indigo-300">{req.experienceLevel}</span>
                </div>
              </div>

              {/* Row 3: Skills & Candidate Pitch */}
              <div className="space-y-2 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold">Skills & Tech Stack:</span>{" "}
                  <span className="text-slate-200 font-mono text-[11px] bg-slate-950 px-2 py-0.5 rounded border border-white/5">
                    {req.skills}
                  </span>
                </div>

                {req.candidateNote && (
                  <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/60 text-slate-300 italic">
                    &ldquo;{req.candidateNote}&rdquo;
                  </div>
                )}
              </div>

              {/* Row 4: Links & Review Action */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-xs">
                <div className="flex items-center gap-3">
                  <a
                    href={req.resumeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 hover:text-white hover:border-slate-500 font-semibold transition"
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-400" />
                    <span>View Resume / CV</span>
                    <ExternalLink className="w-3 h-3 text-slate-500" />
                  </a>

                  {req.portfolioUrl && (
                    <a
                      href={req.portfolioUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 hover:text-white hover:border-slate-500 font-semibold transition"
                    >
                      <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Portfolio / GitHub</span>
                      <ExternalLink className="w-3 h-3 text-slate-500" />
                    </a>
                  )}
                </div>

                {/* Status action toggle */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedRequest(req);
                      setAdminNotes(req.adminNotes || "");
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition flex items-center gap-1.5 text-xs shadow-md shadow-indigo-600/20"
                  >
                    <span>Review Application</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* If existing admin notes */}
              {req.adminNotes && (
                <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-800/40 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase font-bold text-indigo-400">Founder Feedback / Instructions:</span>
                  <p className="text-slate-300">{req.adminNotes}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 4. Action / Review Modal */}
      {selectedRequest && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Review Referral Pass Request</h3>
                  <p className="text-xs text-slate-400">Applicant: {selectedRequest.fullName} ({selectedRequest.email})</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedRequest(null)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white"
              >
                &times;
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-white">Target Position:</div>
              <div className="text-slate-300">{selectedRequest.job.title} at {selectedRequest.job.company.name}</div>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="text-slate-300 font-semibold block">
                Founder Feedback / Next Steps Instructions:
              </label>
              <textarea
                rows={4}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="e.g. Referral submitted to senior engineering director. Look out for an email from careers@company.com within 3-5 business days."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-xs"
              />
              <span className="text-[11px] text-slate-500 block">
                This note will be displayed in real time on the candidate&apos;s job page under their referral pass card.
              </span>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleUpdateStatus(selectedRequest.id, "MORE_INFO_REQUIRED")}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-cyan-600/20"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Request More Info</span>
              </button>

              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleUpdateStatus(selectedRequest.id, "REJECTED")}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-rose-600/20"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Reject</span>
              </button>

              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleUpdateStatus(selectedRequest.id, "APPROVED")}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-emerald-600/20"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Approve Referral Pass</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
