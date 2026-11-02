"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Mail,
  ShieldAlert,
  Send,
  CheckCircle2,
  AlertTriangle,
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
  Loader2,
} from "lucide-react";

export default function AdminCampaignsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Test email state
  const [testEmail, setTestEmail] = useState("dilip.madagari@gmail.com");
  const [sendingTest, setSendingTest] = useState(false);
  const [testStatus, setTestStatus] = useState<{ success?: boolean; message?: string } | null>(null);

  // Approval & Bulk state
  const [approving, setApproving] = useState(false);
  const [sendingBulk, setSendingBulk] = useState(false);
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
          setError("Access restricted to platform founder (dilip.madagari@gmail.com).");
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
          <h2 className="text-xl font-bold text-white">Access Denied</h2>
          <p className="text-xs text-slate-400">{error}</p>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Admin
          </Link>
        </div>
      </div>
    );
  }

  const campaign = data?.campaign || {};
  const audit = data?.audit || {};
  const previews = data?.previews || {};
  const isApproved = campaign.status === "APPROVED" || campaign.status === "SENDING" || campaign.status === "COMPLETED";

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
                campaign.status === "COMPLETED"
                  ? "bg-emerald-950 text-emerald-300 border-emerald-800"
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

      {/* Recipient Audit & KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Members */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total DB Users</span>
            <Users className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-black text-white">{audit.totalRegistered || 0}</div>
          <div className="text-[11px] text-slate-500">All registered database accounts</div>
        </div>

        {/* Eligible Members */}
        <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-700/50 space-y-1">
          <div className="flex items-center justify-between text-xs text-indigo-300">
            <span>Eligible Recipients</span>
            <CheckCircle2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-black text-white">{audit.eligibleCount || 0}</div>
          <div className="text-[11px] text-indigo-300/80">Filtered genuine candidates</div>
        </div>

        {/* Excluded Test / Admins */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Filtered Out</span>
            <AlertTriangle className="w-4 h-4 text-amber-500/80" />
          </div>
          <div className="text-2xl font-black text-amber-400">{audit.excludedCount || 0}</div>
          <div className="text-[11px] text-slate-500">
            {audit.breakdown?.testDomainsCount || 0} tests &bull; {audit.breakdown?.adminsCount || 0} admin
          </div>
        </div>

        {/* Sent Count */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Delivered via Resend</span>
            <Send className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">
            {campaign.sentCount || 0} / {audit.eligibleCount || 0}
          </div>
          <div className="text-[11px] text-slate-500">
            Failed: <span className="text-red-400">{campaign.failedCount || 0}</span>
          </div>
        </div>

        {/* Total Clicks */}
        <div className="p-4 rounded-2xl bg-[#0d121f] border border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Action Clicks</span>
            <MousePointerClick className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-400">
            {(campaign.referralClicks || 0) + (campaign.jobsClicks || 0) + (campaign.partnerClicks || 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            Ref: {campaign.referralClicks || 0} &bull; Jobs: {campaign.jobsClicks || 0} &bull; Part: {campaign.partnerClicks || 0}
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
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <span className="w-6 h-6 rounded-full bg-indigo-600/30 text-indigo-400 border border-indigo-500/40 flex items-center justify-center text-xs">
                2
              </span>
              <span>Founder Approval &amp; Live Dispatch</span>
            </div>
            <p className="text-xs text-slate-400">
              Bulk dispatch is protected by an explicit two-stage gate. The campaign must be reviewed and approved by the founder before sending to real members.
            </p>

            {/* Campaign Approval */}
            {!isApproved ? (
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
            ) : (
              <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-800/60 flex items-center gap-2 text-xs text-blue-300">
                <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Campaign is APPROVED by founder. Ready for live execution.</span>
              </div>
            )}

            {/* Confirmation & Bulk Trigger */}
            <div className="pt-2 border-t border-slate-800/80 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmBulk}
                  onChange={(e) => setConfirmBulk(e.target.checked)}
                  disabled={!isApproved || sendingBulk || campaign.status === "COMPLETED"}
                  className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-0"
                />
                <span className="text-[11px] text-slate-300 leading-snug">
                  I confirm that I have reviewed the email preview and want to dispatch live announcement emails to the{" "}
                  <strong className="text-white">{audit.eligibleCount || 193} eligible registered members</strong>.
                </span>
              </label>

              <button
                onClick={handleExecuteBulk}
                disabled={!isApproved || !confirmBulk || sendingBulk || campaign.status === "COMPLETED"}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/20"
              >
                {sendingBulk ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Dispatching Live Emails (~4/sec)...</span>
                  </>
                ) : campaign.status === "COMPLETED" ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Campaign Completed ({campaign.sentCount} sent)</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Trigger Live Bulk Send ({audit.eligibleCount || 193} Members)</span>
                  </>
                )}
              </button>

              {bulkStatus && (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800 text-xs text-emerald-300 space-y-1">
                  <div className="font-bold">Bulk Dispatch Summary:</div>
                  <div>Sent: {bulkStatus.sentCount}</div>
                  <div>Failed: {bulkStatus.failedCount}</div>
                  <div>Total eligible: {bulkStatus.totalEligible}</div>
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
