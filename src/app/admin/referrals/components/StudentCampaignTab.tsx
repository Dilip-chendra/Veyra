"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Gift,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Users,
  Award,
  Layers,
  ShieldAlert,
  Percent,
} from "lucide-react";

export function StudentCampaignTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    enabled: true,
    welcomeRewardCredits: 1,
    referrerRewardCredits: 1,
    startDate: "",
    endDate: "",
    maxRewardedReferrals: "",
    attributionWindowDays: 90,
    allowExistingAccountClaim: false,
    requireEmailVerification: false,
    suspiciousRiskThreshold: 70,
  });

  const fetchCampaign = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/referrals/campaign");
      if (!res.ok) {
        throw new Error("Failed to load campaign settings");
      }
      const json = await res.json();
      setData(json);
      if (json.config) {
        setForm({
          enabled: json.config.enabled ?? true,
          welcomeRewardCredits: json.config.welcomeRewardCredits ?? 1,
          referrerRewardCredits: json.config.referrerRewardCredits ?? 1,
          startDate: json.config.startDate ? json.config.startDate.slice(0, 10) : "",
          endDate: json.config.endDate ? json.config.endDate.slice(0, 10) : "",
          maxRewardedReferrals: json.config.maxRewardedReferrals ? String(json.config.maxRewardedReferrals) : "",
          attributionWindowDays: json.config.attributionWindowDays ?? 90,
          allowExistingAccountClaim: Boolean(json.config.allowExistingAccountClaim),
          requireEmailVerification: Boolean(json.config.requireEmailVerification),
          suspiciousRiskThreshold: json.config.suspiciousRiskThreshold ?? 70,
        });
      }
    } catch (err: any) {
      setError(err.message || "Failed to load campaign");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaign();
  }, [fetchCampaign]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaveSuccess(false);

    try {
      const payload = {
        enabled: form.enabled,
        welcomeRewardCredits: Number(form.welcomeRewardCredits) || 1,
        referrerRewardCredits: Number(form.referrerRewardCredits) || 1,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
        maxRewardedReferrals: form.maxRewardedReferrals ? Number(form.maxRewardedReferrals) : null,
        attributionWindowDays: Number(form.attributionWindowDays) || 90,
        allowExistingAccountClaim: form.allowExistingAccountClaim,
        requireEmailVerification: form.requireEmailVerification,
        suspiciousRiskThreshold: Number(form.suspiciousRiskThreshold) || 70,
      };

      const res = await fetch("/api/admin/referrals/campaign", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to update campaign configuration");
      }

      setData((prev: any) => ({ ...prev, config: json.config }));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      setError(err.message || "Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  const metrics = data?.metrics || {};

  return (
    <div className="space-y-8">
      {/* Top Banner & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950/80 border border-indigo-800/60 text-xs font-semibold text-indigo-300 mb-2">
            <Gift className="w-3.5 h-3.5 text-indigo-400" />
            <span>Complimentary Welcome Campaign</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Referral Welcome Campaign Governance
          </h2>
          <p className="text-xs text-slate-400">
            Control free AI mock interview welcome gifts, campaign deadlines, allocations, and anti-abuse limits.
          </p>
        </div>

        <button
          onClick={fetchCampaign}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-medium transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-400" : ""}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* Real Analytics Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Link Visits</span>
            <Users className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">
            {metrics.totalVisits?.toLocaleString() || 0}
          </div>
          <div className="text-[10px] text-slate-400">Unique referral visits</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Verified Signups</span>
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-300 font-mono">
            {metrics.verifiedAccounts?.toLocaleString() || 0}
          </div>
          <div className="text-[10px] text-emerald-400/80">Referred student accounts</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Rewards Issued</span>
            <Award className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-cyan-300 font-mono">
            {metrics.rewardsIssued?.toLocaleString() || 0}
          </div>
          <div className="text-[10px] text-slate-400">Complimentary credits granted</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Remaining Pool</span>
            <Layers className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-300 font-mono">
            {metrics.remainingAllocation === null ? "∞" : metrics.remainingAllocation?.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400">
            {metrics.remainingAllocation === null ? "Unlimited capacity" : "Available claims"}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1 col-span-2 md:col-span-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Conversion Rate</span>
            <Percent className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-purple-300 font-mono">
            {metrics.conversionRate || 0}%
          </div>
          <div className="text-[10px] text-slate-400">Visits to verified signups</div>
        </div>
      </div>

      {/* Configuration Form Card */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Gift className="w-4 h-4 text-indigo-400" />
              <span>Campaign Parameter Configuration</span>
            </h3>
            <p className="text-xs text-slate-400">
              Changes take effect immediately across all referral landing pages and registration endpoints.
            </p>
          </div>

          {/* Master Campaign Toggle */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-300">
              {form.enabled ? (
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Campaign Active
                </span>
              ) : (
                <span className="text-slate-500">Campaign Paused</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setForm({ ...form, enabled: !form.enabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                form.enabled ? "bg-emerald-600" : "bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  form.enabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-950/80 border border-red-800 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saveSuccess && (
          <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Campaign parameters saved successfully.</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Welcome Credits Granted */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Welcome Credits (New Referred Student)</label>
              <input
                type="number"
                min="0"
                max="10"
                value={form.welcomeRewardCredits}
                onChange={(e) => setForm({ ...form, welcomeRewardCredits: parseInt(e.target.value) || 0 })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Credits unlocked immediately upon verified registration.</p>
            </div>

            {/* Referrer Credits Granted */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Referrer Credits (Inviting Student)</label>
              <input
                type="number"
                min="0"
                max="10"
                value={form.referrerRewardCredits}
                onChange={(e) => setForm({ ...form, referrerRewardCredits: parseInt(e.target.value) || 0 })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Credits rewarded to the friend who shared their link.</p>
            </div>

            {/* Attribution Window */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Pre-Signup Attribution Window (Days)</label>
              <input
                type="number"
                min="1"
                max="365"
                value={form.attributionWindowDays}
                onChange={(e) => setForm({ ...form, attributionWindowDays: parseInt(e.target.value) || 90 })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Cookie attribution window (standard: 90 days).</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Campaign Cap */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Max Rewarded Referrals (Campaign Cap)</label>
              <input
                type="number"
                min="1"
                placeholder="Leave blank for unlimited"
                value={form.maxRewardedReferrals}
                onChange={(e) => setForm({ ...form, maxRewardedReferrals: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Optional allocation ceiling for the entire campaign.</p>
            </div>

            {/* Start Date */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Campaign Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Optional start date for offer activation.</p>
            </div>

            {/* End Date */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Campaign End Date (Deadline Countdown)</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Powers authentic FOMO countdown on landing pages.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-800/60">
            {/* Suspicious Risk Threshold */}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Suspicious Risk Threshold Score (0 - 100)</label>
              <input
                type="number"
                min="1"
                max="100"
                value={form.suspiciousRiskThreshold}
                onChange={(e) => setForm({ ...form, suspiciousRiskThreshold: parseInt(e.target.value) || 70 })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-slate-500">Scores above this flag transaction for admin review without hard blocking.</p>
            </div>

            {/* Toggles */}
            <div className="space-y-3 pt-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowExistingAccountClaim}
                  onChange={(e) => setForm({ ...form, allowExistingAccountClaim: e.target.checked })}
                  className="rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-0"
                />
                <span className="text-slate-300 font-medium">Allow Existing Unattributed Accounts to Claim</span>
              </label>
              <p className="text-[10px] text-slate-500 pl-5">Allows existing students without an inviter to claim 1 welcome credit.</p>
            </div>

            <div className="space-y-3 pt-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.requireEmailVerification}
                  onChange={(e) => setForm({ ...form, requireEmailVerification: e.target.checked })}
                  className="rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-0"
                />
                <span className="text-slate-300 font-medium">Require Email Verification Before Granting</span>
              </label>
              <p className="text-[10px] text-slate-500 pl-5">OAuth logins are verified automatically. Password signups await OTP.</p>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-800">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow-lg shadow-indigo-600/25 disabled:opacity-50"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{saving ? "Saving Changes..." : "Save Campaign Settings"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
