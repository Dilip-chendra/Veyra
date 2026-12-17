"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Copy,
  Link2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ALL_COMMERCIAL_PIPELINE_STAGES,
  COMMERCIAL_STAGE_LABELS,
  CORE_COMMERCIAL_STAGES,
} from "../../lib/services/crmPipelineMeta.ts";

const PIPELINE_STAGES = CORE_COMMERCIAL_STAGES;

export function FounderCommercialPipelineSection() {
  const [leads, setLeads] = useState<any[]>([]);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [summaryViews, setSummaryViews] = useState({
    totalLeads: 0,
    overdueFollowUps: 0,
    activePilots: 0,
    scheduledDemos: 0,
    needsAttention: 0,
  });
  const [viewFilter, setViewFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<string>("");
  const [ownerFilter, setOwnerFilter] = useState<string>("");
  const [demos, setDemos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New Lead Form
  const [leadOrgName, setLeadOrgName] = useState("");
  const [leadOrgType, setLeadOrgType] = useState("TRAINING_INSTITUTE");
  const [leadContactName, setLeadContactName] = useState("");
  const [leadContactEmail, setLeadContactEmail] = useState("");
  const [leadIndustry, setLeadIndustry] = useState("");
  const [leadOwner, setLeadOwner] = useState("Founder");
  const [leadRequirements, setLeadRequirements] = useState("");
  const [leadNotes, setLeadNotes] = useState("");
  const [leadFollowUp, setLeadFollowUp] = useState("");

  // New Personalised Demo Form
  const [demoOrgName, setDemoOrgName] = useState("");
  const [demoOrgType, setDemoOrgType] = useState("TRAINING_INSTITUTE");
  const [demoLogoUrl, setDemoLogoUrl] = useState("");
  const [demoInterviewerName, setDemoInterviewerName] = useState("Elena Rostova");
  const [demoFeatures, setDemoFeatures] = useState<string[]>([
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
  ]);
  const [demoPrimary, setDemoPrimary] = useState("#059669");
  const [demoSecondary, setDemoSecondary] = useState("#FFE57F");
  const [demoWelcome, setDemoWelcome] = useState("");
  const [demoDays, setDemoDays] = useState("14");
  const [lastShareUrl, setLastShareUrl] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, dRes] = await Promise.all([
        fetch("/api/admin/pipeline", { cache: "no-store" }),
        fetch("/api/admin/demos", { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pData = await pRes.json();
        setLeads(pData.leads || []);
        setStageCounts(pData.stageCounts || {});
        if (pData.summaryViews) setSummaryViews(pData.summaryViews);
      }
      if (dRes.ok) {
        const dData = await dRes.json();
        setDemos(dData.demos || []);
      }
    } catch {
      // ignore if forbidden (parent panel displays 403)
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/admin/pipeline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationName: leadOrgName,
        organizationType: leadOrgType,
        contactName: leadContactName || null,
        contactEmail: leadContactEmail || null,
        privateNotes: leadNotes || null,
        industry: leadIndustry || null,
        assignedOwner: leadOwner || null,
        businessRequirements: leadRequirements || null,
        followUpDate: leadFollowUp || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Could not create lead.");
      return;
    }
    setLeadOrgName("");
    setLeadContactName("");
    setLeadContactEmail("");
    setLeadIndustry("");
    setLeadRequirements("");
    setLeadNotes("");
    setLeadFollowUp("");
    setStatusMsg(`Added ${data.lead.organizationName} to commercial pipeline.`);
    await loadAll();
  };

  const handleStageChange = async (id: string, stage: string) => {
    setErrorMsg(null);
    const res = await fetch("/api/admin/pipeline", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, stage }),
    });
    if (res.ok) {
      setStatusMsg(`Updated pipeline stage to ${stage}.`);
      await loadAll();
    }
  };

  const handleCreateDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/admin/demos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationName: demoOrgName,
        organizationType: demoOrgType,
        logoUrl: demoLogoUrl.trim() || null,
        aiInterviewerName: demoInterviewerName.trim() || "Elena Rostova",
        enabledFeatures: demoFeatures.length > 0 ? demoFeatures : ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS"],
        primaryColor: demoPrimary,
        secondaryColor: demoSecondary,
        welcomeMessage: demoWelcome || null,
        expiresInDays: Number(demoDays) || 14,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to generate demonstration link.");
      return;
    }
    setLastShareUrl(data.shareUrl);
    setDemoOrgName("");
    setDemoLogoUrl("");
    setDemoWelcome("");
    setStatusMsg(`Created expiring personalised demo for ${data.demo.organizationName}.`);
    await loadAll();
  };

  const toggleDemoFeature = (key: string) => {
    setDemoFeatures((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleRevokeDemo = async (id: string) => {
    const res = await fetch("/api/admin/demos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "REVOKED" }),
    });
    if (res.ok) {
      setStatusMsg("Demonstration link revoked.");
      await loadAll();
    }
  };

  if (loading && leads.length === 0 && demos.length === 0) return null;

  return (
    <div className="bg-[#06070d] text-white px-4 sm:px-6 pb-20">
      <div className="max-w-6xl mx-auto space-y-10 border-t border-white/10 pt-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.22em] text-indigo-400">
              FOUNDER-ONLY COMMERCIAL WORKSPACE
            </p>
            <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-[#FFE57F]" />
              <span>Sales Pipeline &amp; Personalised Demo Links</span>
            </h2>
            <p className="text-xs text-slate-400">
              Private Founder CRM stages, follow-ups, and shareable noindex demonstration links. Zero access for non-Founder accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-white/15 text-xs text-slate-200 hover:border-[#FFE57F] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh CRM</span>
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {statusMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Operational Focus Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            { key: "all", label: "All Leads", count: summaryViews.totalLeads || leads.length },
            { key: "overdue", label: "Overdue Follow-Ups", count: summaryViews.overdueFollowUps },
            { key: "active_pilots", label: "Active Pilots", count: summaryViews.activePilots },
            { key: "scheduled_demos", label: "Scheduled Demos", count: summaryViews.scheduledDemos },
            { key: "attention", label: "Needs Attention", count: summaryViews.needsAttention },
          ].map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => setViewFilter(v.key)}
              className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                viewFilter === v.key
                  ? "border-[#FFE57F]/60 bg-[#FFE57F]/10"
                  : "border-white/10 bg-[#0b0d17] hover:border-white/25"
              }`}
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{v.label}</div>
              <div className="text-lg font-bold text-[#FFE57F] mt-0.5">{v.count}</div>
            </button>
          ))}
        </div>

        {/* Stage Counts Strip (14 Core Stages) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {PIPELINE_STAGES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter((prev) => (prev === st ? "" : st))}
              className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                stageFilter === st
                  ? "border-[#FFE57F]/60 bg-[#FFE57F]/10"
                  : "border-white/10 bg-[#0b0d17] hover:border-white/20"
              }`}
            >
              <div className="text-[10px] font-mono text-slate-400 truncate">
                {COMMERCIAL_STAGE_LABELS[st] || st.replace(/_/g, " ")}
              </div>
              <div className="text-base font-bold text-[#FFE57F] mt-0.5">{stageCounts[st] ?? 0}</div>
            </button>
          ))}
        </div>

        {/* Two Column Grid: Add Lead & Generate Personalised Demo */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleAddLead} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Plus className="w-4 h-4 text-[#FFE57F]" />
              <span>Add Commercial Prospect</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Organisation Name"
                value={leadOrgName}
                onChange={(e) => setLeadOrgName(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <select
                value={leadOrgType}
                onChange={(e) => setLeadOrgType(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              >
                <option value="TRAINING_INSTITUTE">Training Institute</option>
                <option value="UNIVERSITY_COLLEGE">University / College</option>
                <option value="RECRUITMENT_AGENCY">Recruitment Agency</option>
                <option value="BUSINESS_COMPANY">Business / Company</option>
                <option value="RESELLER_PARTNER">Partner / Reseller</option>
              </select>
              <input
                placeholder="Contact Person"
                value={leadContactName}
                onChange={(e) => setLeadContactName(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                type="email"
                placeholder="Contact Email"
                value={leadContactEmail}
                onChange={(e) => setLeadContactEmail(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="Industry (e.g. EdTech / IT Services)"
                value={leadIndustry}
                onChange={(e) => setLeadIndustry(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                placeholder="Assigned Owner (e.g. Founder)"
                value={leadOwner}
                onChange={(e) => setLeadOwner(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                type="date"
                aria-label="Follow-up date"
                value={leadFollowUp}
                onChange={(e) => setLeadFollowUp(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                placeholder="Business requirements summary"
                value={leadRequirements}
                onChange={(e) => setLeadRequirements(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
            </div>
            <input
              placeholder="Private Founder notes"
              value={leadNotes}
              onChange={(e) => setLeadNotes(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-white text-[#06070d] text-xs font-bold hover:bg-[#FFE57F] cursor-pointer"
            >
              Add Lead to Pipeline
            </button>
          </form>

          {/* Personalised Customer Demo Builder */}
          <form onSubmit={handleCreateDemo} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="w-4 h-4 text-[#FFE57F]" />
              <span>Generate Personalised Customer Demo Link</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Prospect Brand Name"
                value={demoOrgName}
                onChange={(e) => setDemoOrgName(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <select
                value={demoOrgType}
                onChange={(e) => setDemoOrgType(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              >
                <option value="TRAINING_INSTITUTE">Training Institute</option>
                <option value="UNIVERSITY_COLLEGE">University / College</option>
                <option value="RECRUITMENT_AGENCY">Recruitment Agency</option>
                <option value="BUSINESS_COMPANY">Business / Company</option>
              </select>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">Primary</span>
                <input
                  type="color"
                  value={demoPrimary}
                  onChange={(e) => setDemoPrimary(e.target.value)}
                  className="h-8 w-10 bg-transparent cursor-pointer"
                />
                <span className="text-[11px] font-mono text-slate-400">Accent</span>
                <input
                  type="color"
                  value={demoSecondary}
                  onChange={(e) => setDemoSecondary(e.target.value)}
                  className="h-8 w-10 bg-transparent cursor-pointer"
                />
              </div>
              <input
                type="number"
                min={1}
                max={60}
                value={demoDays}
                onChange={(e) => setDemoDays(e.target.value)}
                placeholder="Expiry days"
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                type="url"
                placeholder="Approved Logo URL (HTTPS, optional)"
                value={demoLogoUrl}
                onChange={(e) => setDemoLogoUrl(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
              <input
                placeholder="AI Interviewer Display Name"
                value={demoInterviewerName}
                onChange={(e) => setDemoInterviewerName(e.target.value)}
                maxLength={60}
                className="min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono text-slate-400">Selected Capabilities:</div>
              <div className="flex flex-wrap gap-2">
                {[
                  ["VOICE_INTERVIEWS", "Voice AI"],
                  ["LIVE_CODING", "Live Coding"],
                  ["SYSTEM_DESIGN", "System Design"],
                  ["SCORE_REPORTS", "Scorecards"],
                ].map(([key, label]) => {
                  const active = demoFeatures.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleDemoFeature(key)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono transition-colors cursor-pointer ${
                        active
                          ? "border-[#FFE57F]/60 bg-[#FFE57F]/15 text-[#FFE57F]"
                          : "border-white/15 bg-[#06070d] text-slate-400"
                      }`}
                    >
                      {active ? "✓ " : ""}{label}
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              placeholder="Custom Welcome Message for this prospect (Optional)"
              value={demoWelcome}
              onChange={(e) => setDemoWelcome(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-[#FFE57F] text-[#06070d] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              Create Shareable Demo Link
            </button>

            {lastShareUrl && (
              <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs space-y-1.5">
                <div className="font-semibold text-emerald-200 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Shareable Private Demo URL Created:</span>
                </div>
                <div className="font-mono text-[11px] break-all text-white">{lastShareUrl}</div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(lastShareUrl)}
                  className="inline-flex items-center gap-1 text-[#FFE57F] underline cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy Link
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Active Pipeline List */}
        <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-white">Commercial Pipeline Prospects ({leads.length})</h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                placeholder="Filter by owner..."
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#06070d] border border-white/15 text-xs text-white"
              />
              {(stageFilter || viewFilter !== "all" || ownerFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setStageFilter("");
                    setViewFilter("all");
                    setOwnerFilter("");
                  }}
                  className="text-xs text-[#FFE57F] underline cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
          {leads.length === 0 ? (
            <p className="text-xs text-slate-400">No prospects logged yet. Add prospects above as enquiries arrive.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {leads
                .filter((l) => {
                  if (stageFilter && l.stage !== stageFilter) return false;
                  if (ownerFilter && !String(l.assignedOwner || "").toLowerCase().includes(ownerFilter.trim().toLowerCase())) {
                    return false;
                  }
                  if (viewFilter === "overdue" && !l.isOverdue) return false;
                  if (viewFilter === "active_pilots" && l.stage !== "PILOT_APPROVED" && l.stage !== "PILOT_ACTIVE") return false;
                  if (viewFilter === "scheduled_demos" && l.stage !== "DEMO_SCHEDULED" && l.stage !== "DEMO_PREPARED") {
                    return false;
                  }
                  if (viewFilter === "attention" && !l.needsAttention) return false;
                  return true;
                })
                .map((l) => (
                <div key={l.id} className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">{l.organizationName}</span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300">
                        {l.industry || l.organizationType}
                      </span>
                      {l.assignedOwner && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                          Owner: {l.assignedOwner}
                        </span>
                      )}
                      {l.isOverdue && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">
                          OVERDUE
                        </span>
                      )}
                      {l.followUpDate && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                          <Calendar className="w-3 h-3" />
                          {new Date(l.followUpDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 break-words">
                      {l.contactName || "Contact TBD"} {l.contactEmail ? `(${l.contactEmail})` : ""}
                      {l.businessRequirements ? ` · Req: ${l.businessRequirements}` : ""}
                      {(l.displayNotes || l.privateNotes) && !String(l.displayNotes ?? l.privateNotes).startsWith("<!--VEYRA_CRM:")
                        ? ` · ${l.displayNotes || l.privateNotes}`
                        : ""}
                    </p>
                  </div>
                  <select
                    value={l.stage}
                    onChange={(e) => handleStageChange(l.id, e.target.value)}
                    aria-label={`Pipeline stage for ${l.organizationName}`}
                    className="min-h-[38px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white shrink-0"
                  >
                    {(ALL_COMMERCIAL_PIPELINE_STAGES.includes(l.stage)
                      ? CORE_COMMERCIAL_STAGES.includes(l.stage)
                        ? CORE_COMMERCIAL_STAGES
                        : [...CORE_COMMERCIAL_STAGES, l.stage]
                      : [l.stage, ...CORE_COMMERCIAL_STAGES]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {COMMERCIAL_STAGE_LABELS[st] || st}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Personalised Demos Table */}
        <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Generated Personalised Demo Previews ({demos.length})</h3>
          {demos.length === 0 ? (
            <p className="text-xs text-slate-400">No personalised demo links created yet.</p>
          ) : (
            <div className="divide-y divide-white/10 text-xs">
              {demos.map((d) => (
                <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold text-white">{d.organizationName}</span>{" "}
                    <span className="text-slate-400">
                      · Views: {d.viewCount} · Status: {d.status}
                      {d.isExpired ? " (EXPIRED)" : ""}
                    </span>
                  </div>
                  {d.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => handleRevokeDemo(d.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/35 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
