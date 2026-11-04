"use client";

import React, { useState, useEffect } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Save,
  Loader2,
  Calendar,
  Layers,
  ShieldCheck,
  TrendingUp,
  RotateCcw,
  ExternalLink,
} from "lucide-react";

export function FoundersLaunchOfferAdminTab() {
  const [config, setConfig] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>({
    claimsCount: 0,
    totalOfferPasses: 0,
    totalApprovedOfferPasses: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form states
  const [enabled, setEnabled] = useState(true);
  const [campaignName, setCampaignName] = useState("VEYRAI FOUNDER'S LAUNCH OFFER");
  const [primaryHeadline, setPrimaryHeadline] = useState("Your Next Opportunity Shouldn't Come With a Price Tag.");
  const [supportingMessage, setSupportingMessage] = useState(
    "We're building Veyrai to make career opportunities more accessible. As part of our early launch, explore eligible referral opportunities without paying referral access fees."
  );
  const [badgeText, setBadgeText] = useState("100% FREE — LAUNCH OFFER");
  const [applyToAll, setApplyToAll] = useState(true);
  const [excludedJobIdsText, setExcludedJobIdsText] = useState("");
  const [startDateText, setStartDateText] = useState("");
  const [endDateText, setEndDateText] = useState("");

  const loadData = async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/launch-offer");
      if (!res.ok) throw new Error("Failed to load campaign settings");
      const data = await res.json();
      if (data.config) {
        setConfig(data.config);
        setEnabled(Boolean(data.config.enabled));
        setCampaignName(data.config.campaignName || "VEYRAI FOUNDER'S LAUNCH OFFER");
        setPrimaryHeadline(data.config.primaryHeadline || "Your Next Opportunity Shouldn't Come With a Price Tag.");
        setSupportingMessage(data.config.supportingMessage || "");
        setBadgeText(data.config.badgeText || "100% FREE — LAUNCH OFFER");
        setApplyToAll(Boolean(data.config.applyToAll));
        setExcludedJobIdsText(Array.isArray(data.config.excludedJobIds) ? data.config.excludedJobIds.join(", ") : "");
        setStartDateText(data.config.startDate ? data.config.startDate.substring(0, 10) : "");
        setEndDateText(data.config.endDate ? data.config.endDate.substring(0, 10) : "");
      }
      if (data.metrics) {
        setMetrics(data.metrics);
      }
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to load launch offer data" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);

    try {
      const excludedArray = excludedJobIdsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/launch-offer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          campaignName,
          primaryHeadline,
          supportingMessage,
          badgeText,
          applyToAll,
          excludedJobIds: excludedArray,
          startDate: startDateText ? new Date(startDateText).toISOString() : null,
          endDate: endDateText ? new Date(endDateText).toISOString() : null,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Failed to update configuration");
      }

      setStatusMessage({ type: "success", text: "Campaign configuration saved successfully!" });
      loadData();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to save configuration" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
        <span>Loading Founder&apos;s Launch Offer settings...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Traction Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 to-slate-900 border border-amber-400/30 space-y-1">
          <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Campaign Claims / Clicks</span>
          </div>
          <div className="text-3xl font-extrabold text-white font-mono">{metrics.claimsCount}</div>
          <div className="text-[11px] text-slate-400">Total free launch passes initiated</div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1">
          <div className="text-[11px] font-bold text-violet-300 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-violet-400" />
            <span>Referral Applications</span>
          </div>
          <div className="text-3xl font-extrabold text-white font-mono">{metrics.totalOfferPasses}</div>
          <div className="text-[11px] text-slate-400">Submissions under free launch offer</div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1">
          <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Approved Passes</span>
          </div>
          <div className="text-3xl font-extrabold text-emerald-400 font-mono">
            {metrics.totalApprovedOfferPasses}
          </div>
          <div className="text-[11px] text-slate-400">Successfully placed into review</div>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
            statusMessage.type === "success"
              ? "bg-emerald-950/40 border-emerald-500/30 text-emerald-300"
              : "bg-rose-950/40 border-rose-500/30 text-rose-300"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Campaign Configuration Form */}
      <form onSubmit={handleSave} className="p-6 sm:p-8 rounded-3xl bg-[#090b14] border border-white/10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
              <Sparkles className="w-4 h-4" />
              <span>Promotional Identity &amp; Rules</span>
            </div>
            <h3 className="text-lg font-bold text-white mt-1">Founder&apos;s Launch Offer Settings</h3>
          </div>

          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
              <span className="ml-3 text-xs font-bold text-white">
                {enabled ? "Campaign Active" : "Campaign Paused"}
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-300">Campaign Name</label>
            <input
              type="text"
              required
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-300">Promotional Badge Text</label>
            <input
              type="text"
              required
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <label className="font-semibold text-slate-300">Primary Headline</label>
          <input
            type="text"
            required
            value={primaryHeadline}
            onChange={(e) => setPrimaryHeadline(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="space-y-1.5 text-xs">
          <label className="font-semibold text-slate-300">Supporting Message</label>
          <textarea
            rows={2}
            required
            value={supportingMessage}
            onChange={(e) => setSupportingMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:outline-none focus:border-amber-400 resize-none"
          />
        </div>

        {/* Schedule & Exclusions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Start Date (Optional)</span>
            </label>
            <input
              type="date"
              value={startDateText}
              onChange={(e) => setStartDateText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>End Date (Optional)</span>
            </label>
            <input
              type="date"
              value={endDateText}
              onChange={(e) => setEndDateText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <label className="font-semibold text-slate-300">
            Excluded Job IDs / Slugs (Comma separated, to exempt specific jobs from free access)
          </label>
          <input
            type="text"
            value={excludedJobIdsText}
            onChange={(e) => setExcludedJobIdsText(e.target.value)}
            placeholder="e.g. job_123, senior-staff-engineer-google"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-amber-400"
          />
          <p className="text-[11px] text-slate-500">
            Leave blank to apply the free launch offer to all referral opportunities.
          </p>
        </div>

        <div className="pt-4 flex items-center justify-between border-t border-white/10">
          <a
            href="/jobs?referral=true"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1.5 font-semibold"
          >
            <span>Preview in Candidate Discovery</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-amber-500/25 flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Campaign Settings</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
