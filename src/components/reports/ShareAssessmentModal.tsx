"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Link2, Loader2, ShieldCheck, Trash2, X } from "lucide-react";
import type { AssessmentReportViewModel } from "@/lib/reports/assessmentReportViewModel";
import { QrCodeSvg } from "@/components/reports/QrCodeSvg";

export interface ReportShareGrantSummary {
  id: string;
  targetLabel: string;
  consentStatus: "ACTIVE" | "REVOKED" | "EXPIRED";
  publicReportRef: string;
  discloseName: boolean;
  discloseScores: boolean;
  discloseCompetencies: boolean;
  discloseSummary: boolean;
  expiresAt: string;
  revokedAt?: string | null;
  accessCount: number;
  createdAt: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  interviewId: string;
  viewModel: AssessmentReportViewModel;
  onActiveShareUrlChange?: (url: string | null) => void;
}

export function ShareAssessmentModal({
  open,
  onClose,
  interviewId,
  viewModel,
  onActiveShareUrlChange,
}: Props) {
  const [grants, setGrants] = useState<ReportShareGrantSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestCreatedUrl, setLatestCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [targetLabel, setTargetLabel] = useState("Recruiter / Hiring Team");
  const [expiresInDays, setExpiresInDays] = useState(30);
  const [discloseName, setDiscloseName] = useState(true);
  const [discloseScores, setDiscloseScores] = useState(true);
  const [discloseCompetencies, setDiscloseCompetencies] = useState(true);
  const [discloseSummary, setDiscloseSummary] = useState(true);

  const loadGrants = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/interviews/${encodeURIComponent(interviewId)}/share`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (res.ok) {
        setGrants(Array.isArray(data.grants) ? data.grants : []);
      } else {
        setErrorMsg(data.error || "Unable to load share links.");
      }
    } catch {
      setErrorMsg("Network error while loading verification links.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadGrants();
  }, [open, interviewId]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/interviews/${encodeURIComponent(interviewId)}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetLabel,
          expiresInDays,
          discloseName,
          discloseScores,
          discloseCompetencies,
          discloseSummary,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to generate verification link.");
      } else if (data.shareUrl) {
        setLatestCreatedUrl(data.shareUrl);
        onActiveShareUrlChange?.(data.shareUrl);
        await loadGrants();
      }
    } catch {
      setErrorMsg("Network error while creating share link.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (grantId: string) => {
    setRevokingId(grantId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/interviews/${encodeURIComponent(interviewId)}/share/${encodeURIComponent(grantId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setLatestCreatedUrl(null);
        onActiveShareUrlChange?.(null);
        await loadGrants();
      } else {
        const data = (await res.json().catch(() => ({}))) as any;
        setErrorMsg(data.error || "Failed to revoke sharing link.");
      }
    } finally {
      setRevokingId(null);
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-assessment-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0B1020] text-[#F8FAFC] shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10 bg-[#080C18]">
          <div className="min-w-0">
            <h2 id="share-assessment-title" className="text-base sm:text-lg font-bold tracking-tight">
              Share Assessment Verification
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Ref {viewModel.publicReportRef} · Revocable consent-controlled link (`noindex`).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share assessment modal"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {latestCreatedUrl && (
            <div className="rounded-xl border border-[#48D6A8]/35 bg-[#48D6A8]/10 p-4 flex flex-col sm:flex-row items-center gap-4">
              <QrCodeSvg value={latestCreatedUrl} size={96} />
              <div className="flex-1 min-w-0 space-y-2 w-full">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#48D6A8]">
                  <ShieldCheck className="w-4 h-4" />
                  Verification Link Active
                </div>
                <div className="text-[11px] font-mono bg-[#080C18] border border-white/10 rounded-lg px-2.5 py-2 break-all text-[#F8FAFC]">
                  {latestCreatedUrl}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyLink(latestCreatedUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#635BEE] text-white text-xs font-semibold hover:bg-[#534BE0] transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy Link"}
                  </button>
                  <a
                    href={latestCreatedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-[#111827] text-xs font-semibold hover:bg-white/10 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Preview Verification Page
                  </a>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4 rounded-xl border border-white/10 bg-[#111827]/70 p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
                  Recipient Label
                </label>
                <input
                  type="text"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  maxLength={100}
                  className="w-full rounded-lg border border-white/15 bg-[#080C18] px-3 py-2 text-xs text-white focus:border-[#635BEE] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
                  Link Expiration
                </label>
                <select
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080C18] px-3 py-2 text-xs text-white focus:border-[#635BEE] outline-none"
                >
                  <option value={7}>7 Days</option>
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days</option>
                  <option value={180}>180 Days</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080C18] px-3 py-2 cursor-pointer">
                <span className="text-xs">Include Display Name</span>
                <input
                  type="checkbox"
                  checked={discloseName}
                  onChange={(e) => setDiscloseName(e.target.checked)}
                  className="accent-[#635BEE]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080C18] px-3 py-2 cursor-pointer">
                <span className="text-xs">Include Score & Coverage</span>
                <input
                  type="checkbox"
                  checked={discloseScores}
                  onChange={(e) => setDiscloseScores(e.target.checked)}
                  className="accent-[#635BEE]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080C18] px-3 py-2 cursor-pointer">
                <span className="text-xs">Include Competencies</span>
                <input
                  type="checkbox"
                  checked={discloseCompetencies}
                  onChange={(e) => setDiscloseCompetencies(e.target.checked)}
                  className="accent-[#635BEE]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080C18] px-3 py-2 cursor-pointer">
                <span className="text-xs">Include Summary</span>
                <input
                  type="checkbox"
                  checked={discloseSummary}
                  onChange={(e) => setDiscloseSummary(e.target.checked)}
                  className="accent-[#635BEE]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-[#94A3B8]">
                Private emails, transcripts, audio recordings, and internal IDs are never shared.
              </span>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#635BEE] hover:bg-[#534BE0] text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                {creating ? "Generating..." : "Create Shareable Link"}
              </button>
            </div>
          </form>

          {/* Existing Grants */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              Existing Verification Links ({grants.length})
            </h3>
            {loading ? (
              <div className="text-xs text-[#94A3B8] py-4 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading active share history...
              </div>
            ) : grants.length === 0 ? (
              <div className="text-xs text-[#94A3B8] rounded-xl border border-white/10 bg-[#111827]/40 px-4 py-4">
                No verification links created yet.
              </div>
            ) : (
              <div className="space-y-2">
                {grants.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-white/10 bg-[#111827]/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-white truncate">{g.targetLabel}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            g.consentStatus === "ACTIVE"
                              ? "border-[#48D6A8]/35 bg-[#48D6A8]/10 text-[#48D6A8]"
                              : g.consentStatus === "REVOKED"
                              ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                              : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          {g.consentStatus}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#94A3B8] mt-0.5">
                        Views: {g.accessCount} · Expires {new Date(g.expiresAt).toLocaleDateString()}
                      </div>
                    </div>
                    {g.consentStatus === "ACTIVE" && (
                      <button
                        type="button"
                        disabled={revokingId === g.id}
                        onClick={() => handleRevoke(g.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-xs font-semibold hover:bg-rose-500/20 transition-colors disabled:opacity-50"
                      >
                        {revokingId === g.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                        Revoke Immediately
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
