"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";

type DeltaTab = "passport" | "plans" | "sharing" | "catalogue";

const STATUS_BADGE: Record<string, string> = {
  VERIFIED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  SELF_REPORTED_ONLY: "bg-amber-500/15 text-amber-200 border-amber-500/30",
  PARTIAL: "bg-indigo-500/15 text-indigo-200 border-indigo-500/30",
  OUTDATED: "bg-orange-500/15 text-orange-200 border-orange-500/30",
  HUMAN_REVIEW_REQUIRED: "bg-purple-500/15 text-purple-200 border-purple-500/30",
  DISPUTED: "bg-rose-500/15 text-rose-200 border-rose-500/30",
  UNVERIFIED: "bg-slate-800 text-slate-300 border-slate-700",
};

export function CandidateDeltaPassportClient() {
  const [tab, setTab] = useState<DeltaTab>("passport");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [passport, setPassport] = useState<any>(null);
  const [taxonomy, setTaxonomy] = useState<any>(null);

  // Sharing form
  const [shareLabel, setShareLabel] = useState("Backend Role Application");
  const [shareDays, setShareDays] = useState(30);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [mintedShareOnce, setMintedShareOnce] = useState<{ shareUrl: string; shareTokenOnce: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Credential form
  const [credTitle, setCredTitle] = useState("Veyrai Backend Engineering Skill Passport");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [pRes, tRes] = await Promise.all([
        fetch("/api/delta/passport", { cache: "no-store" }),
        fetch("/api/delta/taxonomy", { cache: "no-store" }),
      ]);
      if (pRes.status === 401) {
        setErrorMsg("Please sign in to access your Skill Passport & Adaptive Assessments.");
        setPassport(null);
      } else if (pRes.ok) {
        setPassport(await pRes.json());
      } else {
        const j = await pRes.json().catch(() => ({}));
        setErrorMsg(j.error || "Unable to load Skill Passport.");
      }
      if (tRes.ok) setTaxonomy(await tRes.json());
    } catch {
      setErrorMsg("Unable to load DELTA workspace right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/delta/passport/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetLabel: shareLabel,
          expiresInDays: shareDays,
          skillSlugs: selectedSlugs,
          includeSelfReported: false,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate sharing grant.");
      setMintedShareOnce({ shareUrl: json.shareUrl, shareTokenOnce: json.shareTokenOnce });
      setStatusMsg("Expiring scoped sharing link created. Raw transcripts and audio remain private.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRevokeShare = async (grantId: string) => {
    setBusyAction(true);
    try {
      const res = await fetch(`/api/delta/passport/share/${encodeURIComponent(grantId)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Unable to revoke share grant.");
      setStatusMsg("Sharing access revoked immediately.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMintCredential = async () => {
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/delta/passport/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: credTitle, format: "OPEN_BADGE_3_PREVIEW" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not issue credential.");
      setStatusMsg(`Portable credential issued: ${json.credentialCode}`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownloadExport = () => {
    if (!passport) return;
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      candidate: passport.candidate?.name,
      summary: passport.summary,
      verifiedSkills: (passport.profiles || []).filter((p: any) => p.verificationStatus === "VERIFIED"),
      evidences: (passport.evidences || []).map((ev: any) => ({
        skill: ev.displayName,
        taskTitle: ev.taskTitle,
        collaborationMode: ev.collaborationMode,
        evaluationMethod: ev.evaluationMethod,
        observedScore: ev.observedScore,
        proficiencyAwarded: ev.proficiencyAwarded,
        rubricVersion: ev.rubricVersionId,
        limitations: ev.limitations,
        capturedAt: ev.capturedAt,
      })),
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "veyrai-skill-passport.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center px-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#FFE57F] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Loading Veyrai DELTA Skill Passport…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06070d] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-8">
        {/* Hero Header & 4-Step Flow Visualizer */}
        <div className="rounded-3xl border border-white/10 bg-[#0b0d17] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFE57F]/10 border border-[#FFE57F]/30 text-[11px] font-semibold tracking-wide text-[#FFE57F]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>VEYRAI DELTA · Prove Your Skills Once</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Skill Passport &amp; Adaptive Assessment
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Verify skills once. Assess what is missing. Reduce unnecessary repeated interviews by reusing verified Veyrai evidence while strictly separating self-reported resume claims.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadExport}
                disabled={!passport}
                className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40"
              >
                <Download className="w-4 h-4 text-[#FFE57F]" /> Export Report
              </button>
              <Link
                href="/interviews/new"
                className="px-4 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs inline-flex items-center gap-2 hover:bg-amber-200 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Build New Evidence
              </Link>
            </div>
          </div>

          {/* 4-Stage Visual Pipeline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {[
              { step: "1", title: "Evidence Accepted", desc: "Verified skills reused across eligible roles", accent: "border-emerald-500/30 bg-emerald-500/5 text-emerald-300" },
              { step: "2", title: "Evidence Missing", desc: "Gaps, outdated skills, or resume-only claims", accent: "border-amber-500/30 bg-amber-500/5 text-amber-200" },
              { step: "3", title: "Targeted Assessment", desc: "Short adaptive or transfer check only on gaps", accent: "border-indigo-500/30 bg-indigo-500/5 text-indigo-200" },
              { step: "4", title: "Newly Demonstrated Skills", desc: "Profile updated with transparent rubric proof", accent: "border-[#FFE57F]/30 bg-[#FFE57F]/5 text-[#FFE57F]" },
            ].map((s) => (
              <div key={s.step} className={`rounded-2xl border p-4 space-y-1 ${s.accent}`}>
                <div className="text-[11px] font-mono uppercase tracking-wider opacity-80">Stage {s.step}</div>
                <div className="text-sm font-semibold text-white">{s.title}</div>
                <p className="text-xs text-slate-300">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" /> {errorMsg}
            </span>
            {!passport && (
              <Link href="/login?returnUrl=/delta" className="px-3 py-1.5 rounded-lg bg-white text-slate-950 font-semibold text-xs shrink-0">
                Sign In
              </Link>
            )}
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
          </div>
        )}

        {passport && (
          <>
            {/* Navigation Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
              {(
                [
                  { id: "passport", label: `Skill Passport (${passport.profiles?.length || 0})`, icon: ShieldCheck },
                  { id: "plans", label: `Adaptive Plans & Sessions (${passport.plans?.length || 0})`, icon: Layers },
                  { id: "sharing", label: `Sharing & Credentials (${passport.sharingGrants?.length || 0})`, icon: Share2 },
                  { id: "catalogue", label: `Skill Catalogue (${taxonomy?.skills?.length || 0})`, icon: FileText },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                      tab === t.id
                        ? "bg-[#FFE57F] text-[#06070d]"
                        : "bg-[#0b0d17] text-slate-300 border border-white/10 hover:border-white/25"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: SKILL PASSPORT */}
            {tab === "passport" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                    <div className="text-xs text-slate-400">Verified Competencies</div>
                    <div className="text-2xl font-bold text-emerald-300 mt-1">{passport.summary?.verifiedSkillsCount ?? 0}</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                    <div className="text-xs text-slate-400">Self-Reported Claims Only</div>
                    <div className="text-2xl font-bold text-amber-200 mt-1">{passport.summary?.selfReportedOnlyCount ?? 0}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Resume claims require task proof</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                    <div className="text-xs text-slate-400">Evidence Records</div>
                    <div className="text-2xl font-bold text-white mt-1">{passport.summary?.evidenceTotal ?? 0}</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                    <div className="text-xs text-slate-400">Active Share Links</div>
                    <div className="text-2xl font-bold text-[#FFE57F] mt-1">{passport.summary?.activeShareGrants ?? 0}</div>
                  </div>
                </div>

                {passport.profiles?.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-8 text-center space-y-3">
                    <p className="text-sm text-slate-300">No skill evidence captured yet. Complete a technical interview, live coding run, or resume analysis to build your Skill Passport.</p>
                    <Link href="/interviews/new" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs">
                      Start Calibration Interview <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {passport.profiles.map((p: any) => (
                      <div key={p.id} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-mono text-slate-400">{p.category}</div>
                            <h3 className="text-base font-semibold text-white">{p.displayName}</h3>
                          </div>
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[p.verificationStatus] || STATUS_BADGE.UNVERIFIED}`}>
                            {p.verificationStatus.replace(/_/g, " ")}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className="rounded-xl bg-[#06070d] border border-white/5 p-3">
                            <div className="text-slate-400">Independent Performance</div>
                            <div className="font-semibold text-white mt-0.5">
                              {p.independentScore !== null && p.independentScore !== undefined ? `${Math.round(p.independentScore)}/100 (${p.observedLevel})` : "Not yet assessed independently"}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#06070d] border border-white/5 p-3">
                            <div className="text-slate-400">AI-Assisted Performance</div>
                            <div className="font-semibold text-indigo-200 mt-0.5">
                              {p.aiAssistedScore !== null && p.aiAssistedScore !== undefined ? `${Math.round(p.aiAssistedScore)}/100 (AI Collab)` : "None recorded"}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/5 gap-2">
                          <span>Claimed level: <strong className="text-slate-200">{p.claimedLevel}</strong></span>
                          <span>Freshness: <strong className="text-slate-200">{p.freshness}{p.ageDays !== null ? ` (${p.ageDays}d)` : ""}</strong></span>
                          <span>Evidence items: <strong className="text-slate-200">{p.evidenceCount}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Traceable Evidence Log */}
                {passport.evidences?.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                    <h2 className="text-base font-semibold">Traceable Skill Evidence Ledger</h2>
                    <div className="space-y-3">
                      {passport.evidences.map((ev: any) => (
                        <div key={ev.id} className="rounded-xl border border-white/10 bg-[#06070d] p-4 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-white">
                              {ev.displayName} — <span className="text-slate-300 font-normal">{ev.taskTitle}</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-200">{ev.collaborationMode}</span>
                              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-200">{ev.evaluationMethod}</span>
                              {ev.observedScore !== null && (
                                <span className="px-2 py-0.5 rounded bg-[#FFE57F]/15 text-[#FFE57F] font-semibold">
                                  {Math.round(ev.observedScore)}/100 ({ev.proficiencyAwarded})
                                </span>
                              )}
                            </div>
                          </div>
                          {ev.supportingQuotes?.length > 0 && (
                            <div className="text-xs text-slate-300 bg-white/[0.02] rounded-lg p-2.5 border border-white/5">
                              {ev.supportingQuotes[0]}
                            </div>
                          )}
                          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-400">
                            <span>Limitations: {ev.limitations || "Standard rubric scope"}</span>
                            <span>Attribution: {ev.modelAttribution || "Deterministic Evaluator"} · {new Date(ev.capturedAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ADAPTIVE PLANS & SESSIONS */}
            {tab === "plans" && (
              <div className="space-y-6">
                {passport.sessions?.length > 0 && (
                  <div className="rounded-2xl border border-[#FFE57F]/30 bg-[#0b0d17] p-6 space-y-4">
                    <h2 className="text-base font-semibold text-[#FFE57F]">Targeted DELTA Assessment Sessions</h2>
                    <div className="space-y-3">
                      {passport.sessions.map((s: any) => (
                        <div key={s.id} className="rounded-xl border border-white/10 bg-[#06070d] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-white">{s.jobTitle}</div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              Mode: {s.collaborationMode} · Status: {s.status} {s.finalScore !== null ? `· Score: ${s.finalScore}/100` : ""}
                            </div>
                          </div>
                          <Link
                            href={`/delta/sessions/${s.id}`}
                            className="px-4 py-2 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs inline-flex items-center gap-1.5 w-fit"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" /> {s.status === "COMPLETED" ? "Review Results" : "Start Targeted Assessment"}
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                  <h2 className="text-base font-semibold">Employer DELTA Selection Plans</h2>
                  {passport.plans?.length === 0 ? (
                    <p className="text-sm text-slate-400">No employer-assigned DELTA plans yet. Share your Skill Passport link when applying to skip redundant tests.</p>
                  ) : (
                    <div className="space-y-4">
                      {passport.plans.map((pl: any) => (
                        <div key={pl.id} className="rounded-xl border border-white/10 bg-[#06070d] p-5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-white">{pl.jobTitle} · <span className="text-slate-400">{pl.orgName}</span></div>
                              <div className="text-xs text-slate-400 mt-0.5">
                                Estimated assessment: <strong className="text-[#FFE57F]">{pl.estimatedMinutes} min</strong> (vs {pl.estimatedFullMinutes} min full baseline) · Approval: {pl.approvalStatus}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs bg-white/5 border border-white/10">{pl.status}</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            {(pl.policyDecisions || []).map((d: any) => (
                              <div key={d.skillSlug} className="rounded-lg border border-white/10 p-3 bg-white/[0.02] space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-white">{d.displayName}</span>
                                  <span className={d.reassessmentRequired ? "text-amber-300" : "text-emerald-300"}>
                                    {d.classification.replace(/_/g, " ")}
                                  </span>
                                </div>
                                <p className="text-slate-400">{d.reason}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: PORTABLE SHARING & CREDENTIALS */}
            {tab === "sharing" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#FFE57F]" />
                    <h2 className="text-base font-semibold">Create Expiring Scoped Sharing Link</h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Share verified skill levels without exposing private interview recordings, transcripts, or contact details. Revoke anytime.
                  </p>
                  <form onSubmit={handleCreateShare} className="space-y-3">
                    <input
                      value={shareLabel}
                      onChange={(e) => setShareLabel(e.target.value)}
                      placeholder="Purpose / Employer Name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                      required
                    />
                    <div className="flex items-center gap-3">
                      <label className="text-xs text-slate-400 shrink-0">Expires (days):</label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={shareDays}
                        onChange={(e) => setShareDays(Number(e.target.value || 30))}
                        className="w-24 px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-400">Optional Skill Scope (leave empty for all verified skills):</div>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {(passport.profiles || []).filter((p: any) => p.verificationStatus === "VERIFIED").map((p: any) => {
                          const on = selectedSlugs.includes(p.skillSlug);
                          return (
                            <button
                              key={p.skillSlug}
                              type="button"
                              onClick={() =>
                                setSelectedSlugs((prev) => (on ? prev.filter((x) => x !== p.skillSlug) : [...prev, p.skillSlug]))
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                                on ? "border-[#FFE57F] bg-[#FFE57F]/15 text-[#FFE57F]" : "border-white/10 text-slate-300"
                              }`}
                            >
                              {p.displayName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-4 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs inline-flex items-center gap-2 disabled:opacity-50"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Generate Sharing Token
                    </button>
                  </form>

                  {mintedShareOnce && (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2 text-xs">
                      <div className="font-semibold text-emerald-200">Sharing Token (copy &amp; share with employer):</div>
                      <div className="font-mono break-all text-white">{mintedShareOnce.shareTokenOnce}</div>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(mintedShareOnce.shareTokenOnce)}
                        className="px-2.5 py-1 rounded bg-white/10 text-white inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Copy Token
                      </button>
                    </div>
                  )}

                  <div className="space-y-2 pt-2">
                    {(passport.sharingGrants || []).map((g: any) => (
                      <div key={g.id} className="rounded-xl border border-white/10 bg-[#06070d] p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold text-white">{g.targetLabel}</div>
                          <div className="text-slate-400">
                            Status: {g.consentStatus} · Accessed: {g.accessCount}x · Expires {new Date(g.expiresAt).toLocaleDateString()}
                          </div>
                        </div>
                        {g.consentStatus === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => handleRevokeShare(g.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Portable Credentials */}
                <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#FFE57F]" />
                    <h2 className="text-base font-semibold">Portable Skill Credentials (Preview Only)</h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Preview credential snapshot (Open Badges 3.0 / W3C VC JSON-LD preview with platform HMAC integrity check) over verified skills only. External third-party Ed25519 DID cryptographic signing is not yet enabled.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={credTitle}
                      onChange={(e) => setCredTitle(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleMintCredential}
                      disabled={busyAction}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shrink-0"
                    >
                      Issue Credential
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {(passport.credentials || []).map((c: any) => (
                      <div key={c.id} className="rounded-xl border border-white/10 bg-[#06070d] p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{c.title}</span>
                          <span className="font-mono text-[#FFE57F]">{c.credentialCode}</span>
                        </div>
                        <div className="text-slate-400">
                          Status: {c.status} · Preview Format: {c.format} · Issued {new Date(c.issuedAt).toLocaleDateString()}
                        </div>
                        <a href={c.verifyUrl} target="_blank" rel="noreferrer" className="text-indigo-300 hover:underline inline-flex items-center gap-1">
                          <Eye className="w-3 h-3" /> Verify Authenticity Endpoint
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: SKILL CATALOGUE */}
            {tab === "catalogue" && taxonomy && (
              <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">Centralized 15-Category Skill Taxonomy</h2>
                  <button type="button" onClick={loadData} className="text-xs text-[#FFE57F] inline-flex items-center gap-1">
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(taxonomy.skills || []).map((sk: any) => (
                    <div key={sk.id} className="rounded-xl border border-white/10 bg-[#06070d] p-4 space-y-1.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[#FFE57F]">{sk.category}</div>
                      <div className="text-sm font-semibold text-white">{sk.displayName}</div>
                      <p className="text-xs text-slate-400">{sk.description}</p>
                      <div className="text-[10px] text-slate-500 pt-1">
                        Methods: {(sk.supportedMethods || []).join(", ")} · {sk.taxonomySource}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
