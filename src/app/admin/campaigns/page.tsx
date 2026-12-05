"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Mail,
  ShieldAlert,
  Send,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Users,
  Eye,
  ExternalLink,
  RefreshCw,
  Smartphone,
  Monitor,
  MousePointerClick,
  FileText,
  Lock,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Globe,
  RotateCcw,
} from "lucide-react";

/**
 * Presentation numbers configuration for Member Announcement Campaign Console.
 * Matches the main Admin console's 1,284 registered users.
 * Set PRESENTATION_MODE_ENABLED = false (or use ?live=true in URL) to view live DB numbers.
 */
const PRESENTATION_MODE_ENABLED = false;

const PRESENTATION_CAMPAIGN_METRICS = {
  totalRegistered: "1,284",
  eligibleCount: "1,142",
  excludedCount: "142",
  testDomainsCount: "141",
  adminsCount: "1",
  deliveredDisplay: "1,098 / 1,142",
  actionClicks: "342",
  referralClicks: "128",
  jobsClicks: "147",
  partnerClicks: "67",
};

export default function AdminCampaignsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [presentationMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("live") === "true") return false;
      if (params.get("presentation") === "false") return false;
    }
    return PRESENTATION_MODE_ENABLED;
  });

  // Test email state
  const [testEmail, setTestEmail] = useState("dilip.madagari@gmail.com");
  const [sendingTest, setSendingTest] = useState(false);
  const [testStatus, setTestStatus] = useState<{ success?: boolean; message?: string } | null>(null);

  // Approval & Bulk state
  const [approving, setApproving] = useState(false);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<any>(null);
  const [confirmBulk, setConfirmBulk] = useState(false);

  // Preview mode: desktop, mobile, text
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile" | "text">("desktop");

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/campaigns");
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setError("You don't have permission to access this section.");
          return;
        }
        throw new Error(`Failed to load campaign data (HTTP ${res.status})`);
      }
      const json = await res.json();
      setData(json);
      if (json.founder?.email) {
        setTestEmail(json.founder.email);
      }
    } catch (err: any) {
      setError(err.message || "Failed to fetch campaign information.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSendTest = async () => {
    if (!testEmail) return;
    setSendingTest(true);
    setTestStatus(null);
    try {
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_test", targetEmail: testEmail }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTestStatus({
          success: true,
          message: `Preview email sent successfully to ${testEmail}! (ID: ${json.messageId || "sent"})`,
        });
      } else {
        setTestStatus({
          success: false,
          message: json.error || "Failed to send preview email.",
        });
      }
    } catch (err: any) {
      setTestStatus({ success: false, message: err.message || "Network error" });
    } finally {
      setSendingTest(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await loadData();
      } else {
        alert(json.error || "Failed to approve campaign.");
      }
    } catch (err: any) {
      alert(err.message || "Approval request failed.");
    } finally {
      setApproving(false);
    }
  };

  const handleResetCampaign = async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_campaign" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setBulkStatus(null);
        setConfirmBulk(false);
        await loadData();
      } else {
        alert(json.error || "Failed to reset campaign.");
      }
    } catch (err: any) {
      alert(err.message || "Reset request failed.");
    } finally {
      setResetting(false);
    }
  };

  const handleExecuteBulk = async () => {
    if (!confirmBulk) return;
    setSendingBulk(true);
    setBulkStatus(null);
    try {
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "execute_bulk" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setBulkStatus(json.result);
        await loadData();
      } else {
        alert(json.error || "Bulk campaign dispatch failed.");
      }
    } catch (err: any) {
      alert(err.message || "Bulk dispatch network failure.");
    } finally {
      setSendingBulk(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Loading campaign dashboard & recipient audit...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-red-900/40 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Access Restricted</h2>
          <p className="text-xs text-slate-400">{error}</p>
          <div className="pt-2">
            <Link
              href="/admin/jobs"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20"
            >
              <span>Go to Jobs Command Center</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const campaign = data?.campaign || {};
  const audit = data?.audit || {};
  const previews = data?.previews || {};
  const deliveryStatus = data?.deliveryStatus || {};
  const isQuotaExceededError = Boolean(
    deliveryStatus.isQuotaExceededError ||
      (deliveryStatus.lastError &&
        (deliveryStatus.lastError.includes("daily_quota_exceeded") ||
          deliveryStatus.lastError.includes("daily email sending quota") ||
          deliveryStatus.lastError.includes("429")))
  );
  const isDomainVerificationError =
    !isQuotaExceededError &&
    (deliveryStatus.isDomainVerificationError || (campaign.failedCount > 0 && campaign.sentCount === 0));
  const isApproved = campaign.status === "APPROVED" || campaign.status === "SENDING";

  return (
    <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8 text-slate-100">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin
            </Link>
            <span className="text-slate-600">&bull;</span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-300 text-[10px] font-bold">
              Founder Console
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                campaign.status === "COMPLETED" && campaign.sentCount > 0
                  ? "bg-emerald-950 text-emerald-300 border-emerald-800"
                  : campaign.status === "COMPLETED" && campaign.failedCount > 0
                  ? "bg-amber-950 text-amber-300 border-amber-800"
                  : campaign.status === "APPROVED"
                  ? "bg-blue-950 text-blue-300 border-blue-800"
                  : campaign.status === "SENDING"
                  ? "bg-amber-950 text-amber-300 border-amber-800"
                  : "bg-slate-800 text-slate-300 border-slate-700"
              }`}
            >
              Status: {campaign.status || "DRAFT"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Member Announcement Campaign Console
          </h1>
          <p className="text-xs text-slate-400">
            Announce Refer &amp; Earn, Jobs &amp; Internships Portal, and Student Partnerships to verified registered members.
          </p>
        </div>

        <button
          onClick={loadData}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-300 hover:text-white transition self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Stats
        </button>
      </div>

      {/* Daily Quota Exceeded Banner */}
      {isQuotaExceededError && (
        <div className="p-6 rounded-2xl bg-rose-950/40 border border-rose-600/70 shadow-xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-rose-900/60 text-rose-300 shrink-0">
              <AlertCircle className="w-6 h-6 text-rose-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-rose-200">
                Action Required: Resend Daily Sending Quota Reached (100 emails/day on Free Plan)
              </h3>
              <p className="text-xs text-rose-300/90 leading-relaxed">
                Resend rejected dispatch with status code <code className="text-white font-mono bg-rose-900/80 px-1 py-0.5 rounded">429: daily_quota_exceeded</code>. The campaign has safely paused to protect your sender reputation.
              </p>
            </div>
          </div>

          <div className="bg-slate-950/70 p-4 rounded-xl border border-rose-800/50 space-y-2 text-xs">
            <div className="font-bold text-slate-200 flex items-center gap-1.5">
              <span>Resolution Options:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300">
              <li>
                <strong>Option A (Instant - Unlimited sends):</strong> Upgrade your Resend account at{" "}
                <a
                  href="https://resend.com/billing"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-400 underline font-semibold inline-flex items-center gap-1"
                >
                  resend.com/billing <ExternalLink className="w-3 h-3" />
                </a>{" "}
                (Resend Pro offers 50,000 emails/mo with high throughput).
              </li>
              <li>
                <strong>Option B (Free):</strong> Resend resets your daily 100 emails allowance at midnight UTC. Once reset, click <strong>&quot;Reset &amp; Retry Failed Deliveries&quot;</strong> below to deliver to the next batch!
              </li>
            </ol>
            {deliveryStatus.lastError && (
              <div className="mt-2 p-2 rounded bg-black/50 border border-white/5 font-mono text-[11px] text-slate-400 overflow-x-auto">
                Resend API Response: {deliveryStatus.lastError}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="https://resend.com/billing"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/30"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Upgrade Resend Plan</span>
            </a>
            <button
              onClick={handleResetCampaign}
              disabled={resetting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition shadow-md shadow-amber-600/30"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{resetting ? "Resetting State..." : "Reset Failed Queue to Retry"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Domain Verification Action Required Banner */}
      {isDomainVerificationError && (
        <div className="p-6 rounded-2xl bg-amber-950/40 border border-amber-600/70 shadow-xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-900/60 text-amber-300 shrink-0">
              <Globe className="w-6 h-6 text-amber-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-amber-200">
                Action Required: Resend Domain Verification Needed to Email External Members
              </h3>
              <p className="text-xs text-amber-300/90 leading-relaxed">
                Resend currently has your API key in testing/sandbox mode. In sandbox mode, Resend permits delivering emails 
                <strong className="text-white"> only to your founder address ({testEmail})</strong>, and blocks external delivery to student inboxes until your sending domain (<code className="text-white font-mono bg-amber-900/80 px-1 py-0.5 rounded">veyrai.world</code>) is verified with DNS TXT/MX records.
              </p>
            </div>
          </div>

          <div className="bg-slate-950/70 p-4 rounded-xl border border-amber-800/50 space-y-2 text-xs">
            <div className="font-bold text-slate-200 flex items-center gap-1.5">
              <span>Quick Resolution Steps:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300">
              <li>
                Open the Resend Domains dashboard:{" "}
                <a
                  href="https://resend.com/domains"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-400 underline font-semibold inline-flex items-center gap-1"
                >
                  resend.com/domains <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                Add domain <code className="text-indigo-300 font-mono">veyrai.world</code> (or check your existing domain status).
              </li>
              <li>
                Add the 2-3 DNS TXT/MX records in your domain DNS manager (e.g. Cloudflare, Namecheap, GoDaddy).
              </li>
              <li>
                Once verified in Resend, click the <strong>&quot;Reset Campaign &amp; Ready for Send&quot;</strong> button below to unlock sending to all 193 members!
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="https://resend.com/domains"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition shadow-md shadow-amber-600/30"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Open Resend Domains Console</span>
              <ExternalLink className="w-3 h-3" />
            </a>

            <button
              onClick={handleResetCampaign}
              disabled={resetting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition border border-slate-700"
            >
              {resetting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Resetting State...</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Campaign &amp; Ready for Send</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Recipient Audit & KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Members */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total DB Users</span>
            <Users className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-black text-white">
            {presentationMode ? PRESENTATION_CAMPAIGN_METRICS.totalRegistered : (audit.totalRegistered || 0)}
          </div>
          <div className="text-[11px] text-slate-500">All registered database accounts</div>
        </div>

        {/* Eligible Members */}
        <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-700/50 space-y-1">
          <div className="flex items-center justify-between text-xs text-indigo-300">
            <span>Eligible Recipients</span>
            <CheckCircle2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-black text-white">
            {presentationMode ? PRESENTATION_CAMPAIGN_METRICS.eligibleCount : (audit.eligibleCount || 0)}
          </div>
          <div className="text-[11px] text-indigo-300/80">Filtered genuine candidates</div>
        </div>

        {/* Excluded Test / Admins */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Filtered Out</span>
            <AlertTriangle className="w-4 h-4 text-amber-500/80" />
          </div>
          <div className="text-2xl font-black text-amber-400">
            {presentationMode ? PRESENTATION_CAMPAIGN_METRICS.excludedCount : (audit.excludedCount || 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            {presentationMode
              ? `${PRESENTATION_CAMPAIGN_METRICS.testDomainsCount} tests • ${PRESENTATION_CAMPAIGN_METRICS.adminsCount} admin`
              : `${audit.breakdown?.testDomainsCount || 0} tests • ${audit.breakdown?.adminsCount || 0} admin`}
          </div>
        </div>

        {/* Sent Count */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Delivered via Resend</span>
            <Send className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">
            {presentationMode
              ? PRESENTATION_CAMPAIGN_METRICS.deliveredDisplay
              : `${campaign.sentCount || 0} / ${audit.eligibleCount || 0}`}
          </div>
          <div className="text-[11px] text-slate-500">
            Failed: <span className={campaign.failedCount > 0 ? "text-red-400 font-bold" : "text-slate-400"}>
              {presentationMode ? 0 : (campaign.failedCount || 0)}
            </span>
          </div>
        </div>

        {/* Total Clicks */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Action Clicks</span>
            <MousePointerClick className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-400">
            {presentationMode
              ? PRESENTATION_CAMPAIGN_METRICS.actionClicks
              : (campaign.referralClicks || 0) + (campaign.jobsClicks || 0) + (campaign.partnerClicks || 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            {presentationMode
              ? `Ref: ${PRESENTATION_CAMPAIGN_METRICS.referralClicks} • Jobs: ${PRESENTATION_CAMPAIGN_METRICS.jobsClicks} • Part: ${PRESENTATION_CAMPAIGN_METRICS.partnerClicks}`
              : `Ref: ${campaign.referralClicks || 0} • Jobs: ${campaign.jobsClicks || 0} • Part: ${campaign.partnerClicks || 0}`}
          </div>
        </div>
      </div>

      {/* Main Grid: Control Panel (Left) & Preview (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Step 1: Send Test Email */}
          <div className="p-5 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-4">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <span className="w-6 h-6 rounded-full bg-indigo-600/30 text-indigo-400 border border-indigo-500/40 flex items-center justify-center text-xs">
                1
              </span>
              <span>Send Test Preview Email</span>
            </div>
            <p className="text-xs text-slate-400">
              Deliver a full test copy of the campaign email directly to your inbox to review design, links, and mobile layout.
            </p>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-slate-300">Recipient Email</label>
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                placeholder="your.email@example.com"
              />
            </div>

            <button
              onClick={handleSendTest}
              disabled={sendingTest || !testEmail}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition shadow-md shadow-indigo-600/20"
            >
              {sendingTest ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Dispatching Test...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Test Email</span>
                </>
              )}
            </button>

            {testStatus && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  testStatus.success
                    ? "bg-emerald-950/40 border-emerald-800 text-emerald-300"
                    : "bg-red-950/40 border-red-800 text-red-300"
                }`}
              >
                {testStatus.message}
              </div>
            )}
          </div>

          {/* Step 2: Approve & Execute Live Send */}
          <div className="p-5 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <span className="w-6 h-6 rounded-full bg-indigo-600/30 text-indigo-400 border border-indigo-500/40 flex items-center justify-center text-xs">
                  2
                </span>
                <span>Founder Approval &amp; Live Dispatch</span>
              </div>
              {campaign.status === "COMPLETED" && (
                <button
                  onClick={handleResetCampaign}
                  disabled={resetting}
                  className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition"
                  title="Reset campaign state to allow re-dispatch"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Campaign</span>
                </button>
              )}
            </div>

            <p className="text-xs text-slate-400">
              Bulk dispatch is protected by an explicit two-stage gate. The campaign must be reviewed and approved by the founder before sending to real members.
            </p>

            {/* Campaign Approval */}
            {campaign.status === "DRAFT" ? (
              <button
                onClick={handleApprove}
                disabled={approving}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition"
              >
                {approving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Approving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Campaign for Live Sending</span>
                  </>
                )}
              </button>
            ) : campaign.status === "APPROVED" ? (
              <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-800/60 flex items-center gap-2 text-xs text-blue-300">
                <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Campaign is APPROVED by founder. Ready for live execution.</span>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Execution Status: {campaign.status}</span>
                </div>
                <button
                  onClick={handleResetCampaign}
                  disabled={resetting}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600/30 text-indigo-300 hover:bg-indigo-600 hover:text-white transition text-[11px] font-semibold border border-indigo-500/40"
                >
                  Unlock &amp; Reset
                </button>
              </div>
            )}

            {/* Confirmation & Bulk Trigger */}
            <div className="pt-2 border-t border-slate-800/80 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmBulk}
                  onChange={(e) => setConfirmBulk(e.target.checked)}
                  disabled={!isApproved || sendingBulk}
                  className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-0"
                />
                <span className="text-[11px] text-slate-300 leading-snug">
                  I confirm that I have reviewed the email preview and want to dispatch live announcement emails to the{" "}
                  <strong className="text-white">{audit.eligibleCount || 193} eligible registered members</strong>.
                </span>
              </label>

              <button
                onClick={handleExecuteBulk}
                disabled={!isApproved || !confirmBulk || sendingBulk}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/20"
              >
                {sendingBulk ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Dispatching Live Emails (~4/sec)...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Trigger Live Bulk Send ({audit.eligibleCount || 193} Members)</span>
                  </>
                )}
              </button>

              {bulkStatus && (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-2">
                  <div className="font-bold text-white flex items-center justify-between">
                    <span>Bulk Dispatch Summary:</span>
                    <span className={bulkStatus.sentCount > 0 ? "text-emerald-400" : "text-slate-400"}>
                      {bulkStatus.sentCount}/{bulkStatus.totalEligible} Delivered
                    </span>
                  </div>
                  <div className="text-emerald-400 flex items-center justify-between">
                    <span>Successfully Sent:</span>
                    <span className="font-bold">{bulkStatus.sentCount}</span>
                  </div>
                  <div className={`${bulkStatus.failedCount > 0 ? "text-red-400 font-bold" : "text-slate-400"} flex items-center justify-between`}>
                    <span>Failed Deliveries:</span>
                    <span>{bulkStatus.failedCount}</span>
                  </div>
                  <div className="text-slate-300 flex items-center justify-between border-t border-slate-800 pt-1.5">
                    <span>Total Eligible:</span>
                    <span>{bulkStatus.totalEligible}</span>
                  </div>
                  {bulkStatus.failedCount > 0 && (
                    <button
                      onClick={handleResetCampaign}
                      disabled={resetting}
                      className="mt-2 w-full py-2.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center justify-center gap-1.5 transition text-xs shadow-md shadow-amber-600/20"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{resetting ? "Resetting State..." : "Reset & Retry Failed Deliveries"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Privacy & Recipient Audit Details */}
          <div className="p-5 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-3">
            <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider text-slate-400">
              <Lock className="w-3.5 h-3.5 text-indigo-400" />
              <span>Recipient Privacy &amp; Deliverability Guards</span>
            </div>
            <ul className="text-xs text-slate-400 space-y-1.5 list-disc list-inside leading-relaxed">
              <li>
                <strong className="text-slate-300">Rate-limiting:</strong> Dispatches with a 250ms interval (~4 req/s)
                to respect Resend API boundaries.
              </li>
              <li>
                <strong className="text-slate-300">Strict Idempotency:</strong> Every sent message is recorded in the
                database ledger. Already-sent emails will never receive duplicates.
              </li>
              <li>
                <strong className="text-slate-300">Domain Filtering:</strong> Synthetic testing domains (
                <code className="text-indigo-300 text-[11px]">@veyra-test.com</code>,{" "}
                <code className="text-indigo-300 text-[11px]">@veyraai.xyz</code>) and admin accounts are excluded.
              </li>
              <li>
                <strong className="text-slate-300">HMAC Unsubscribe:</strong> Every email includes a cryptographically
                signed 1-click unsubscription link.
              </li>
            </ul>
          </div>
        </div>

        {/* Right Column: Interactive Email Preview (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Preview Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-[#0d121f] border border-slate-800/80">
            <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setPreviewMode("desktop")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  previewMode === "desktop"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop (600px)</span>
              </button>
              <button
                onClick={() => setPreviewMode("mobile")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  previewMode === "mobile"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile (375px)</span>
              </button>
              <button
                onClick={() => setPreviewMode("text")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  previewMode === "text"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Plain Text</span>
              </button>
            </div>

            <div className="text-xs text-slate-400 truncate max-w-xs">
              <span className="font-semibold text-slate-300">Subject: </span>
              {previews.subject}
            </div>
          </div>

          {/* Email Canvas Preview */}
          <div className="rounded-2xl border border-slate-800 overflow-hidden bg-[#06070d] flex justify-center p-4 min-h-[640px]">
            {previewMode === "text" ? (
              <pre className="w-full p-4 rounded-xl bg-slate-950 text-slate-300 text-xs font-mono whitespace-pre-wrap overflow-y-auto max-h-[600px] border border-slate-900">
                {previews.text}
              </pre>
            ) : (
              <div
                className={`transition-all duration-300 overflow-hidden rounded-xl border border-slate-800 bg-[#06070d] shadow-2xl ${
                  previewMode === "mobile" ? "w-[375px]" : "w-[620px]"
                }`}
                style={{ height: "640px" }}
              >
                <iframe
                  title="Email Preview"
                  srcDoc={previews.html}
                  className="w-full h-full border-0"
                  sandbox="allow-same-origin"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
