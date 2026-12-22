"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  Loader2,
  Palette,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

interface Props {
  orgId: string;
  orgSlug: string;
  orgName: string;
  canManageBranding: boolean;
  canManageDomains: boolean;
  canManageByok: boolean;
  canReviewProctoring: boolean;
  canViewAnalytics: boolean;
  canExportReports: boolean;
}

type SubTab = "whitelabel_domains" | "analytics" | "proctoring" | "byok_audit";

export function OrgEnterpriseGovernanceTab({
  orgId,
  orgSlug,
  orgName,
  canManageBranding,
  canManageDomains,
  canManageByok,
  canReviewProctoring,
  canViewAnalytics,
  canExportReports,
}: Props) {
  const [subTab, setSubTab] = useState<SubTab>("whitelabel_domains");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // White-label & Domain state
  const [wlConfig, setWlConfig] = useState<any>(null);
  const [hostingMode, setHostingMode] = useState("SUBPATH");
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [domains, setDomains] = useState<any[]>([]);
  const [cnameTarget, setCnameTarget] = useState("customers.veyrai.world");
  const [newHostname, setNewHostname] = useState("");
  const [dnsCheckOutput, setDnsCheckOutput] = useState<any>(null);

  // Analytics state
  const [analytics, setAnalytics] = useState<any>(null);
  const [deptFilter, setDeptFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");

  // Proctoring review state
  const [reviews, setReviews] = useState<any[]>([]);
  const [reviewDisclaimer, setReviewDisclaimer] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [accommInputs, setAccommInputs] = useState<Record<string, string>>({});

  // BYOK + Audit Log state
  const [byokCreds, setByokCreds] = useState<any[]>([]);
  const [byokProvider, setByokProvider] = useState<"CARTESIA" | "OPENAI" | "ANTHROPIC" | "GOOGLE">("CARTESIA");
  const [byokRawKey, setByokRawKey] = useState("");
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = `orgId=${encodeURIComponent(orgId)}`;
      const [wlRes, domRes] = await Promise.all([
        fetch(`/api/org/white-label?${qs}`, { cache: "no-store" }),
        fetch(`/api/org/domains?${qs}`, { cache: "no-store" }),
      ]);
      if (wlRes.ok) {
        const w = await wlRes.json();
        setWlConfig(w);
        setHostingMode(w.hostingMode || "SUBPATH");
        setDraft(w.whiteLabel?.draftSnapshot || {});
      }
      if (domRes.ok) {
        const d = await domRes.json();
        setDomains(d.domains || []);
        setCnameTarget(d.cnameTarget || "customers.veyrai.world");
      }

      if (canViewAnalytics) {
        const aQs = `${qs}${deptFilter ? `&department=${encodeURIComponent(deptFilter)}` : ""}${
          yearFilter ? `&academicYear=${encodeURIComponent(yearFilter)}` : ""
        }`;
        const [aRes, pRes, audRes] = await Promise.all([
          fetch(`/api/org/analytics?${aQs}`, { cache: "no-store" }),
          fetch(`/api/org/proctoring-reviews?${qs}`, { cache: "no-store" }),
          fetch(`/api/org/audit-logs?${qs}`, { cache: "no-store" }),
        ]);
        if (aRes.ok) setAnalytics(await aRes.json());
        if (pRes.ok) {
          const pr = await pRes.json();
          setReviews(pr.reviews || []);
          setReviewDisclaimer(pr.policyDisclaimer || "");
        }
        if (audRes.ok) {
          const al = await audRes.json();
          setAuditLogs(al.logs || []);
        }
      }

      if (canManageByok) {
        const bRes = await fetch(`/api/org/byok?${qs}`, { cache: "no-store" });
        if (bRes.ok) {
          const b = await bRes.json();
          setByokCreds(b.credentials || []);
        }
      }
    } catch {
      setError("Failed to load enterprise configuration.");
    } finally {
      setLoading(false);
    }
  }, [orgId, canViewAnalytics, canManageByok, deptFilter, yearFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveWhiteLabel = async (publishNow: boolean) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/org/white-label", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          publishNow,
          hostingMode,
          ...draft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not update white-label configuration.");
        return;
      }
      setNotice(
        publishNow
          ? "White-label branding published across /p/" + orgSlug + ", reports, and custom domains."
          : "Draft branding saved for preview before publishing."
      );
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHostname.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/org/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, hostname: newHostname.trim(), hostingMode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not register hostname.");
        return;
      }
      setNewHostname("");
      setNotice(`Registered ${json.domain?.hostname}. Follow DNS instructions below to verify.`);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDomain = async (domainId: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/org/domains/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, domainId }),
      });
      const json = await res.json();
      setDnsCheckOutput(json.dnsCheck || null);
      if (!res.ok) {
        setError(json.error || "DNS check failed.");
        return;
      }
      setNotice(`Domain ${json.domain?.hostname} state: ${json.domain?.status}`);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleDomainStatusChange = async (domainId: string, status: "SUSPENDED" | "REMOVED") => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/domains", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, domainId, status }),
      });
      if (res.ok) {
        setNotice(`Domain status updated to ${status}.`);
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReviewDecision = async (interviewId: string, status: string) => {
    const notes = (reviewNotes[interviewId] || "").trim();
    if (notes.length < 3) {
      setError("Enter a short human review rationale note (minimum 3 characters) before saving.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/proctoring-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          interviewId,
          status,
          notes,
          accommodationApplied: accommInputs[interviewId] || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Review decision update failed.");
        return;
      }
      setNotice(`Saved human review decision (${status}) for assessment ${interviewId}.`);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveByok = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!byokRawKey.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/org/byok", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, provider: byokProvider, apiKey: byokRawKey.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "BYOK save failed.");
        return;
      }
      setByokRawKey("");
      setNotice(`Encrypted ${byokProvider} key stored cleanly (${json.credential?.keyFingerprint}).`);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeByok = async (provider: string) => {
    setBusy(true);
    try {
      await fetch(`/api/org/byok?orgId=${encodeURIComponent(orgId)}&provider=${encodeURIComponent(provider)}`, {
        method: "DELETE",
      });
      setNotice(`Revoked ${provider} BYOK credential.`);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  if (loading && !wlConfig) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-8 flex items-center gap-3 text-xs font-mono text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#FFE57F]" />
        <span>Loading enterprise governance workspace...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: "whitelabel_domains" as const, label: "White-Label & Custom Domains", icon: Globe },
          ...(canViewAnalytics
            ? [
                { id: "analytics" as const, label: "Institutional Analytics & Quotas", icon: Activity },
                { id: "proctoring" as const, label: "Proctoring Human Review", icon: ShieldCheck },
                { id: "byok_audit" as const, label: "BYOK Keys & Audit Log", icon: KeyRound },
              ]
            : []),
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSubTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                active
                  ? "bg-[#635BEE]/20 border border-[#635BEE]/60 text-white"
                  : "border border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. WHITE-LABEL & CUSTOM DOMAINS */}
      {subTab === "whitelabel_domains" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#FFE57F]" />
                <h3 className="text-base font-semibold">Enterprise White-Label Studio (Draft &amp; Publish)</h3>
              </div>
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-full border border-white/15 text-slate-300">
                Mode: {hostingMode}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Brand Display Name</label>
                <input
                  value={draft.displayName || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Hosting Mode</label>
                <select
                  value={hostingMode}
                  disabled={!canManageDomains}
                  onChange={(e) => setHostingMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                >
                  <option value="SUBPATH">Subpath (veyrai.world/p/{orgSlug})</option>
                  <option value="SUBDOMAIN">Subdomain ({orgSlug}.veyrai.world)</option>
                  <option value="CUSTOM_DOMAIN">Custom Partner Domain</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Primary Color</label>
                <input
                  value={draft.primaryColor || "#635BEE"}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Secondary / Accent Color</label>
                <input
                  value={draft.secondaryColor || "#B4A8FF"}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, secondaryColor: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Dark Mode Logo URL (HTTPS / PNG / JPG)</label>
                <input
                  value={draft.logoDarkUrl || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, logoDarkUrl: e.target.value })}
                  placeholder="https://.../logo-dark.png"
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Favicon URL (PNG/ICO)</label>
                <input
                  value={draft.faviconUrl || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, faviconUrl: e.target.value })}
                  placeholder="https://.../favicon.png"
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Portal Hero Headline</label>
                <input
                  value={draft.heroHeadline || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, heroHeadline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Portal Subheadline</label>
                <textarea
                  rows={2}
                  value={draft.heroSubheadline || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, heroSubheadline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Support Contact Email</label>
                <input
                  value={draft.supportEmail || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                  placeholder="support@yourorg.com"
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Footer Text</label>
                <input
                  value={draft.footerText || ""}
                  disabled={!canManageBranding}
                  onChange={(e) => setDraft({ ...draft, footerText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
              </div>
            </div>

            {canManageBranding && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveWhiteLabel(false)}
                  className="px-4 py-2 rounded-xl border border-white/20 text-xs font-medium text-slate-200 hover:text-white disabled:opacity-50"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveWhiteLabel(true)}
                  className="px-4 py-2 rounded-xl bg-[#635BEE] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  Publish Branding Live
                </button>
                <span className="text-[11px] text-slate-400">
                  {wlConfig?.whiteLabel?.whiteLabelContractEnabled
                    ? "Full White-Label Contract Enabled"
                    : "Standard Co-Brand (Powered by Veyrai shown)"}
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Custom Domain Lifecycle</h3>
              <span className="text-[11px] font-mono text-slate-400">CNAME target: {cnameTarget}</span>
            </div>

            {canManageDomains && (
              <form onSubmit={handleAddDomain} className="flex gap-2">
                <input
                  value={newHostname}
                  onChange={(e) => setNewHostname(e.target.value)}
                  placeholder={`e.g. ${orgSlug}.veyrai.world or assessments.partner.com`}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-2 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs shrink-0 disabled:opacity-50"
                >
                  Add Host
                </button>
              </form>
            )}

            <div className="space-y-3">
              {domains.map((dom) => (
                <div key={dom.id} className="rounded-xl border border-white/10 bg-[#06070d] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-white">{dom.hostname}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono border border-[#635BEE]/40 bg-[#635BEE]/15 text-[#B4A8FF]">
                      {dom.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 space-y-1">
                    <div>Type: {dom.domainType} · SSL: {dom.sslStatus}</div>
                    {dom.domainType === "CUSTOM_DOMAIN" && (
                      <div className="p-2 rounded-lg bg-[#0b0d17] border border-white/10 font-mono text-[10px] text-slate-300 space-y-1">
                        <div>TXT Host: {dom.txtRecordName}</div>
                        <div className="break-all">TXT Value: {dom.txtRecordValue}</div>
                        <div>CNAME: {dom.hostname} -&gt; {dom.cnameTarget}</div>
                      </div>
                    )}
                    {dom.failureReason && <div className="text-amber-300">{dom.failureReason}</div>}
                  </div>
                  {canManageDomains && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerifyDomain(dom.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-white/20 text-[11px] text-white hover:border-[#FFE57F] inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Verify DNS
                      </button>
                      {dom.status !== "SUSPENDED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDomainStatusChange(dom.id, "SUSPENDED")}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 text-[11px] text-amber-300"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {domains.length === 0 && (
                <p className="text-xs text-slate-400">
                  No custom hostname bound yet. Your portal is active immediately at /p/{orgSlug}.
                </p>
              )}
              {dnsCheckOutput && (
                <div className="p-3 rounded-xl border border-white/10 bg-[#06070d] text-[11px] font-mono text-slate-300">
                  Latest DNS Probe ({dnsCheckOutput.hostname}): TXT={String(dnsCheckOutput.txtVerified)} · CNAME={String(dnsCheckOutput.cnameVerified)} · Next={dnsCheckOutput.nextStatus}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. INSTITUTIONAL ANALYTICS & QUOTAS */}
      {subTab === "analytics" && analytics && (
        <div className="space-y-5">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            {analytics.readinessDisclaimer}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <input
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                placeholder="Filter Department (e.g. CSE)"
                className="px-3 py-1.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                placeholder="Batch / Year (e.g. 2026)"
                className="px-3 py-1.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
            </div>
            {canExportReports && (
              <a
                href={`/api/org/analytics?orgId=${encodeURIComponent(orgId)}&department=${encodeURIComponent(deptFilter)}&academicYear=${encodeURIComponent(yearFilter)}&format=csv`}
                className="px-3.5 py-2 rounded-xl bg-[#48D6A8] text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Placement CSV
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0b0d17] p-4">
              <div className="text-[11px] text-slate-400">Filtered Members</div>
              <div className="text-2xl font-bold mt-1">{analytics.summary?.totalMembers ?? 0}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b0d17] p-4">
              <div className="text-[11px] text-slate-400">Completion Rate</div>
              <div className="text-2xl font-bold mt-1">{analytics.summary?.completionRatePct ?? 0}%</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b0d17] p-4">
              <div className="text-[11px] text-slate-400">Avg Observed Score</div>
              <div className="text-2xl font-bold mt-1">
                {analytics.summary?.averageReadinessScore !== null ? `${analytics.summary.averageReadinessScore}/100` : "No scores yet"}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b0d17] p-4">
              <div className="text-[11px] text-slate-400">Monthly Quota State</div>
              <div className="text-lg font-bold mt-1">{analytics.metering?.alertLevel} ({analytics.metering?.utilizationPct}%)</div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5 space-y-3">
            <h4 className="text-sm font-semibold">Department Readiness &amp; Completion Breakdown</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2 pr-4">Department</th>
                    <th className="py-2 pr-4">Learners</th>
                    <th className="py-2 pr-4">Assessments</th>
                    <th className="py-2 pr-4">Completed</th>
                    <th className="py-2">Average Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(analytics.departmentBreakdown || []).map((row: any) => (
                    <tr key={row.department}>
                      <td className="py-2 pr-4 font-medium text-white">{row.department}</td>
                      <td className="py-2 pr-4">{row.learners}</td>
                      <td className="py-2 pr-4">{row.assessments}</td>
                      <td className="py-2 pr-4">{row.completed}</td>
                      <td className="py-2">{row.averageScore !== null ? `${row.averageScore}/100` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. PROCTORING & HUMAN REVIEW QUEUE */}
      {subTab === "proctoring" && (
        <div className="space-y-4">
          {reviewDisclaimer && (
            <div className="rounded-xl border border-[#635BEE]/35 bg-[#635BEE]/10 p-3 text-xs text-[#B4A8FF]">
              {reviewDisclaimer}
            </div>
          )}
          {reviews.map((item) => (
            <div key={item.interviewId} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-white">{item.candidateName}</span>
                  <span className="text-slate-400"> · {item.interviewRole} · </span>
                  <span className="font-mono text-[11px] text-slate-400">{item.interviewId}</span>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-mono border border-white/15">
                  Risk: {item.riskTier} · Review: {item.reviewStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#06070d] border border-white/10">
                  <div className="text-[11px] font-mono text-[#48D6A8] mb-1">CONFIRMED BROWSER EVENTS</div>
                  <div className="text-slate-300">
                    Fullscreen exits: {item.confirmedEvents.fullscreenExits} · Tab switches: {item.confirmedEvents.tabSwitches} · Pastes: {item.confirmedEvents.pastesRecorded}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#06070d] border border-white/10">
                  <div className="text-[11px] font-mono text-[#FFE57F] mb-1">PROBABILISTIC OBSERVATIONS (ADVISORY)</div>
                  <div className="text-slate-300">
                    Gaze/camera shifts: {item.probabilisticObservations.cameraAnomalies} · Downward glances: {item.probabilisticObservations.readingGlancesCount} · Multi-face: {item.probabilisticObservations.multiFaceEvents}
                  </div>
                </div>
              </div>

              {canReviewProctoring && (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    value={reviewNotes[item.interviewId] ?? item.reviewNotes ?? ""}
                    onChange={(e) => setReviewNotes({ ...reviewNotes, [item.interviewId]: e.target.value })}
                    placeholder="Human review rationale note (required)"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                  />
                  <input
                    value={accommInputs[item.interviewId] ?? item.accommodationApplied ?? ""}
                    onChange={(e) => setAccommInputs({ ...accommInputs, [item.interviewId]: e.target.value })}
                    placeholder="Accommodation (optional, e.g. Camera Exempt)"
                    className="sm:w-52 px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReviewDecision(item.interviewId, "CLEARED")}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 font-semibold"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReviewDecision(item.interviewId, "ACCOMMODATED")}
                      className="px-3 py-2 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 font-semibold"
                    >
                      Accommodate
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReviewDecision(item.interviewId, "FLAGGED_CONFIRMED")}
                      className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-semibold"
                    >
                      Confirm Flag
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {reviews.length === 0 && (
            <p className="text-xs text-slate-400">No organizational assessment sessions recorded for {orgName} yet.</p>
          )}
        </div>
      )}

      {/* 4. BYOK & AUDIT LOG */}
      {subTab === "byok_audit" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0b0d17] p-5 space-y-4">
            <h4 className="text-sm font-semibold">Encrypted BYOK Credentials</h4>
            <p className="text-xs text-slate-400">
              AES-256-GCM encrypted at rest and bound strictly to this organization ID. Plaintext keys are never returned after saving.
            </p>
            {canManageByok && (
              <form onSubmit={handleSaveByok} className="space-y-3 text-xs">
                <select
                  value={byokProvider}
                  onChange={(e) => setByokProvider(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                >
                  <option value="CARTESIA">Cartesia Voice / Agents</option>
                  <option value="OPENAI">OpenAI</option>
                  <option value="ANTHROPIC">Anthropic</option>
                  <option value="GOOGLE">Google Gemini</option>
                </select>
                <input
                  type="password"
                  value={byokRawKey}
                  onChange={(e) => setByokRawKey(e.target.value)}
                  placeholder="Paste provider API key"
                  className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-[#635BEE] text-white font-semibold"
                >
                  Encrypt &amp; Save Key
                </button>
              </form>
            )}
            <div className="space-y-2">
              {byokCreds.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-mono font-semibold text-white">{c.provider}</div>
                    <div className="text-[11px] text-slate-400">{c.keyFingerprint} · {c.status}</div>
                  </div>
                  {canManageByok && (
                    <button
                      type="button"
                      onClick={() => handleRevokeByok(c.provider)}
                      className="text-rose-300 hover:underline text-[11px]"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0b0d17] p-5 space-y-3">
            <h4 className="text-sm font-semibold">Tenant Governance Audit Ledger</h4>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#FFE57F]">{log.action}</span>
                    <span className="text-[10px] text-slate-500">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}
                    </span>
                  </div>
                  <div className="text-slate-300">{log.summary}</div>
                  <div className="text-[10px] text-slate-500">Actor: {log.actorEmail || "system"}</div>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="text-xs text-slate-400">No enterprise governance events recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
