"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Award,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  RotateCcw,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  User,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export function StudentRewardsTab() {
  const [rewards, setRewards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [counts, setCounts] = useState({ total: 0, issued: 0, flagged: 0, reversed: 0 });
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });

  // Modal states
  const [selectedRewardForReversal, setSelectedRewardForReversal] = useState<any>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchRewards = useCallback(
    async (s = statusFilter, p = page, q = search) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          status: s,
          page: String(p),
          limit: "25",
          ...(q ? { search: q } : {}),
        });
        const res = await fetch(`/api/admin/referrals/rewards?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setRewards(data.transactions || []);
          if (data.counts) setCounts(data.counts);
          if (data.pagination) setPagination(data.pagination);
        }
      } catch {} finally {
        setLoading(false);
      }
    },
    [statusFilter, page, search]
  );

  useEffect(() => {
    fetchRewards();
  }, [fetchRewards]);

  const handleStatusChange = (newStatus: string) => {
    setStatusFilter(newStatus);
    setPage(1);
    fetchRewards(newStatus, 1, search);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchRewards(statusFilter, 1, search);
  };

  const handleApprove = async (txId: string) => {
    setActionSubmitting(true);
    setActionError(null);
    try {
      const res = await fetch("/api/admin/referrals/rewards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: txId, action: "APPROVE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to approve reward");
      }
      fetchRewards();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleConfirmReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRewardForReversal) return;
    setActionSubmitting(true);
    setActionError(null);

    try {
      const res = await fetch("/api/admin/referrals/rewards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: selectedRewardForReversal.id,
          action: "REVERSE",
          reason: reversalReason || "Administrative reward reversal",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to reverse reward");
      }

      setSelectedRewardForReversal(null);
      setReversalReason("");
      fetchRewards();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setActionSubmitting(false);
    }
  };

  const parseRiskFlags = (flagsString: string): string[] => {
    try {
      const parsed = JSON.parse(flagsString);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-800/60 text-xs font-semibold text-cyan-300 mb-2">
            <Award className="w-3.5 h-3.5 text-cyan-400" />
            <span>Audit Trail & Reward Integrity</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Student Referral Rewards & Fraud Telemetry
          </h2>
          <p className="text-xs text-slate-400">
            Transparent server-authorized log of all student welcome rewards, friend pairing, risk scores, and admin reversals.
          </p>
        </div>

        <button
          onClick={() => fetchRewards()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-medium transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-cyan-400" : ""}`} />
          <span>Refresh Rewards</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-red-950/80 border border-red-800 text-red-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-red-400 hover:text-white">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Status Pills */}
        <div className="flex items-center gap-2 overflow-x-auto w-full min-w-0 max-w-full pb-2 md:pb-0">
          {[
            { id: "ALL", label: `All (${counts.total})` },
            { id: "ISSUED", label: `Issued (${counts.issued})` },
            { id: "FLAGGED", label: `Flagged (${counts.flagged})` },
            { id: "REVERSED", label: `Reversed (${counts.reversed})` },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => handleStatusChange(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                statusFilter === pill.id
                  ? "bg-cyan-600/20 border border-cyan-500/50 text-cyan-300"
                  : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search student, code, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-64"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
          >
            Search
          </button>
        </form>
      </div>

      {/* Rewards Table */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden">
        {rewards.length === 0 ? (
          <div className="text-center py-12 text-slate-400 space-y-3">
            <Award className="w-8 h-8 mx-auto text-slate-600" />
            <p className="text-sm">No referral reward transactions found matching current filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto w-full min-w-0 max-w-full">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold text-[10px] border-b border-slate-800">
                <tr>
                  <th className="p-3.5">Referred Student (Referee)</th>
                  <th className="p-3.5">Inviter (Referrer)</th>
                  <th className="p-3.5">Credits Granted</th>
                  <th className="p-3.5">Risk & Telemetry</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {rewards.map((r) => {
                  const flags = parseRiskFlags(r.riskFlags);
                  const isHighRisk = r.riskScore >= 70;
                  const isMediumRisk = r.riskScore >= 40 && r.riskScore < 70;

                  return (
                    <tr key={r.id} className="hover:bg-slate-800/30 transition">
                      {/* Referred Student */}
                      <td className="p-3.5 space-y-1">
                        <div className="font-semibold text-white text-sm">
                          {r.referred?.name || "Anonymous Student"}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {r.referred?.email || "Unknown"}
                        </div>
                      </td>

                      {/* Referrer */}
                      <td className="p-3.5 space-y-1">
                        <div className="font-semibold text-indigo-300 text-sm">
                          {r.referrer?.name || "System Offer"}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          Code: <span className="text-indigo-400 font-semibold">{r.referralCode}</span>
                        </div>
                      </td>

                      {/* Credits Granted */}
                      <td className="p-3.5 space-y-0.5">
                        <div className="text-white font-mono font-medium">
                          +{r.welcomeCreditsGranted} Free Interview
                        </div>
                        <div className="text-[10px] text-slate-400">
                          +{r.referrerCreditsGranted} to referrer
                        </div>
                      </td>

                      {/* Risk & Telemetry */}
                      <td className="p-3.5 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                              isHighRisk
                                ? "bg-red-950 text-red-300 border border-red-800"
                                : isMediumRisk
                                ? "bg-amber-950 text-amber-300 border border-amber-800"
                                : "bg-emerald-950 text-emerald-300 border border-emerald-800"
                            }`}
                          >
                            Score: {r.riskScore}/100
                          </span>
                        </div>
                        {flags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {flags.slice(0, 2).map((flag, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] text-slate-400"
                              >
                                {flag.replace(/_/g, " ")}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 ${
                            r.status === "ISSUED"
                              ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                              : r.status === "FLAGGED"
                              ? "bg-amber-950 text-amber-300 border border-amber-800"
                              : "bg-red-950 text-red-300 border border-red-800"
                          }`}
                        >
                          {r.status === "ISSUED" && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                          {r.status === "FLAGGED" && <Clock className="w-3 h-3 text-amber-400" />}
                          {r.status === "REVERSED" && <RotateCcw className="w-3 h-3 text-red-400" />}
                          <span>{r.status}</span>
                        </span>
                        {r.reversalReason && (
                          <div className="text-[10px] text-red-400/80 mt-1 truncate max-w-[140px]" title={r.reversalReason}>
                            {r.reversalReason}
                          </div>
                        )}
                      </td>

                      {/* Date */}
                      <td className="p-3.5 text-slate-400 text-[11px] whitespace-nowrap">
                        {new Date(r.createdAt).toLocaleDateString()}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {r.status === "FLAGGED" && (
                            <button
                              onClick={() => handleApprove(r.id)}
                              disabled={actionSubmitting}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-medium transition"
                            >
                              Approve
                            </button>
                          )}
                          {r.status !== "REVERSED" && (
                            <button
                              onClick={() => {
                                setSelectedRewardForReversal(r);
                                setReversalReason("");
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-600/10 hover:bg-red-600/20 border border-red-500/30 text-red-300 text-[11px] font-medium transition"
                            >
                              Reverse
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-800 text-xs text-slate-400">
            <div>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => {
                  const newPage = Math.max(1, page - 1);
                  setPage(newPage);
                  fetchRewards(statusFilter, newPage, search);
                }}
                className="p-1.5 rounded-lg bg-slate-800 disabled:opacity-40 hover:bg-slate-700 text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => {
                  const newPage = page + 1;
                  setPage(newPage);
                  fetchRewards(statusFilter, newPage, search);
                }}
                className="p-1.5 rounded-lg bg-slate-800 disabled:opacity-40 hover:bg-slate-700 text-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: REVERSE REWARD */}
      {selectedRewardForReversal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-red-400" />
                <span>Reverse Referral Reward</span>
              </h3>
              <button
                onClick={() => setSelectedRewardForReversal(null)}
                className="text-slate-400 hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
              <div className="text-slate-400">
                Student:{" "}
                <span className="text-white font-semibold">
                  {selectedRewardForReversal.referred?.name || "Student"} (
                  {selectedRewardForReversal.referred?.email})
                </span>
              </div>
              <div className="text-slate-400">
                Referral Code Used:{" "}
                <span className="font-mono text-indigo-400">
                  {selectedRewardForReversal.referralCode}
                </span>
              </div>
              <div className="text-red-400 text-[11px] pt-1">
                Notice: Reversal will revoke unused granted credits and write an immutable audit log.
              </div>
            </div>

            <form onSubmit={handleConfirmReversal} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Reversal Reason (Required)</label>
                <textarea
                  required
                  rows={3}
                  placeholder="State the audit reason (e.g., duplicate claim, policy breach, test transaction)..."
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRewardForReversal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-medium hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionSubmitting || !reversalReason.trim()}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold transition flex items-center gap-2"
                >
                  {actionSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Confirm Reversal</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
