"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  TrendingUp,
  DollarSign,
  Share2,
  ShieldCheck,
  ShieldAlert,
  PlusCircle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Download,
  AlertCircle,
  ArrowRight,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  Gift,
  Award,
} from "lucide-react";
import { StudentCampaignTab } from "./components/StudentCampaignTab";
import { StudentRewardsTab } from "./components/StudentRewardsTab";

interface Partner {
  id: string;
  name: string;
  email: string;
  referralCode: string;
  promoCode?: string | null;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionRate: number;
  commissionDuration: "LIFETIME" | "FIRST_PURCHASE" | "FIXED_DURATION";
  attributionWindowDays: number;
  status: "ACTIVE" | "INACTIVE";
  referralLink: string;
  createdAt: string;
  metrics: {
    clicks: number;
    signups: number;
    conversions: number;
    totalGross: number;
    totalEarnedCommission: number;
    totalPaidPayouts: number;
    pendingPayoutBalance: number;
  };
}

interface Conversion {
  id: string;
  partnerId: string;
  partner?: { name: string; referralCode: string; email: string };
  user?: { name?: string; email: string };
  paymentId: string;
  grossAmount: number;
  commissionAmount: number;
  commissionDuration: string;
  currency: string;
  status: "PENDING" | "APPROVED" | "PAID" | "REVERSED";
  reversalReason?: string;
  convertedAt: string;
}

interface Payout {
  id: string;
  partnerId: string;
  partner?: { name: string; referralCode: string };
  amount: number;
  currency: string;
  payoutStatus: string;
  payoutReference?: string;
  periodStart: string;
  periodEnd: string;
  paidAt?: string;
  notes?: string;
  createdAt: string;
}

export default function FounderReferralsDashboard() {
  const [tab, setTab] = useState<
    "overview" | "campaign" | "studentRewards" | "partners" | "commissions" | "payouts" | "reports"
  >("overview");
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<{ status: number; message: string } | null>(null);
  const [overview, setOverview] = useState<any>(null);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [commissions, setCommissions] = useState<Conversion[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);

  // Modals
  const [showCreatePartnerModal, setShowCreatePartnerModal] = useState(false);
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [selectedPartnerForPayout, setSelectedPartnerForPayout] = useState<Partner | null>(null);

  // Form states
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    referralCode: "",
    promoCode: "",
    commissionType: "PERCENTAGE",
    commissionRate: "20.0",
    commissionDuration: "LIFETIME",
    attributionWindowDays: 90,
    notes: "",
  });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Payout Form
  const [payoutForm, setPayoutForm] = useState({
    amount: "",
    payoutReference: "",
    notes: "",
  });

  // Copy feedback state
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch("/api/admin/referrals/overview", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setOverview(data.metrics);
          setAuthError(null);
          return;
        }
        const body = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          setAuthError({ status: res.status, message: body.error || "Access Denied" });
          return;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        setAuthError({ status: res.status, message: body.error || `Temporary server error (HTTP ${res.status})` });
        return;
      } catch (e: any) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        setAuthError({ status: 503, message: e.message || "Failed to load overview" });
      }
    }
  }, []);

  const fetchPartners = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/partners");
      if (res.ok) {
        const data = await res.json();
        setPartners(data.partners || []);
      }
    } catch {}
  }, []);

  const fetchCommissions = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/referrals/commissions?limit=50");
      if (res.ok) {
        const data = await res.json();
        setCommissions(data.conversions || []);
      }
    } catch {}
  }, []);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchOverview(), fetchPartners(), fetchCommissions()]);
    setLoading(false);
  }, [fetchOverview, fetchPartners, fetchCommissions]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch("/api/admin/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createForm,
          commissionRate: parseFloat(createForm.commissionRate) || 20,
          attributionWindowDays: parseInt(String(createForm.attributionWindowDays)) || 90,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.error || "Failed to create partner");
        setFormSubmitting(false);
        return;
      }

      setShowCreatePartnerModal(false);
      setCreateForm({
        name: "",
        email: "",
        referralCode: "",
        promoCode: "",
        commissionType: "PERCENTAGE",
        commissionRate: "20.0",
        commissionDuration: "LIFETIME",
        attributionWindowDays: 90,
        notes: "",
      });
      await fetchPartners();
      await fetchOverview();
    } catch (err: any) {
      setFormError(err.message || "Failed to submit");
    } finally {
      setFormSubmitting(false);
    }
  };

  const togglePartnerStatus = async (partner: Partner) => {
    const newStatus = partner.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`/api/admin/partners/${partner.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        fetchPartners();
        fetchOverview();
      }
    } catch {}
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartnerForPayout) return;
    setFormSubmitting(true);

    try {
      const res = await fetch(`/api/admin/partners/${selectedPartnerForPayout.id}/payouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(payoutForm.amount),
          payoutReference: payoutForm.payoutReference,
          notes: payoutForm.notes,
        }),
      });

      if (res.ok) {
        setShowPayoutModal(false);
        setPayoutForm({ amount: "", payoutReference: "", notes: "" });
        setSelectedPartnerForPayout(null);
        fetchPartners();
        fetchOverview();
      }
    } catch {} finally {
      setFormSubmitting(false);
    }
  };

  const handleUpdateCommissionStatus = async (conversionId: string, newStatus: string) => {
    try {
      const res = await fetch("/api/admin/referrals/commissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversionId, status: newStatus }),
      });
      if (res.ok) {
        fetchCommissions();
        fetchOverview();
      }
    } catch {}
  };

  // Auth Error State
  if (authError) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-red-900/40 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-950/80 border border-red-800/80 flex items-center justify-center mx-auto text-red-400">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-white">
              {authError.status === 401
                ? "Authentication Required"
                : authError.status === 403
                ? "Access Restricted"
                : "Temporary Connection Issue"}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {authError.status === 401
                ? "You must be signed in to access this console."
                : authError.status === 403
                ? "You don't have permission to access this section."
                : `${authError.message}. Click below or refresh to retry loading the console.`}
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/admin/jobs"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition shadow-lg shadow-indigo-600/25"
            >
              <span>Go to Jobs Command Center</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/60 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Founder-Authoritative Admin Console</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Referral & Affiliate Tracking
          </h1>
          <p className="text-xs text-slate-400">
            End-to-end partner onboarding, lifetime attribution, commission calculation, and payout governance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchAllData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-medium transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-400" : ""}`} />
            <span>Refresh Metrics</span>
          </button>
          <button
            onClick={() => setShowCreatePartnerModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-lg shadow-indigo-600/20"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Onboard Partner</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3 overflow-x-auto w-full min-w-0 max-w-full">
        {[
          { id: "overview", label: "Overview & Funnel", icon: TrendingUp },
          { id: "campaign", label: "Student Welcome Campaign", icon: Gift },
          { id: "studentRewards", label: "Student Rewards & Audit", icon: Award },
          { id: "partners", label: `Partners (${partners.length})`, icon: Users },
          { id: "commissions", label: `Commissions (${commissions.length})`, icon: DollarSign },
          { id: "payouts", label: "Payout Governance", icon: Layers },
          { id: "reports", label: "Export & Compliance", icon: Download },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                active
                  ? "bg-indigo-600/10 border border-indigo-500/40 text-indigo-300"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & FUNNEL */}
      {tab === "overview" && (
        <div className="space-y-8">
          {/* High-Level Financial Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>Gross Referral Revenue</span>
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white font-mono">
                ₹{overview?.financials?.totalRevenue?.toLocaleString("en-IN") || 0}
              </div>
              <div className="text-[11px] text-emerald-400">Attributed Paid Transactions</div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>Earned Commissions</span>
                <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
              </div>
              <div className="text-2xl font-bold text-indigo-300 font-mono">
                ₹{overview?.financials?.totalCommissions?.toLocaleString("en-IN") || 0}
              </div>
              <div className="text-[11px] text-slate-400">Total Partner Accruals</div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>Pending Commission</span>
                <Clock className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-amber-300 font-mono">
                ₹{overview?.financials?.pendingCommissions?.toLocaleString("en-IN") || 0}
              </div>
              <div className="text-[11px] text-amber-400">Awaiting founder approval</div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>Paid Payouts</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-cyan-300 font-mono">
                ₹{overview?.financials?.totalPaidPayouts?.toLocaleString("en-IN") || 0}
              </div>
              <div className="text-[11px] text-cyan-400">Disbursed to partners</div>
            </div>
          </div>

          {/* End-to-End Referral Conversion Funnel */}
          <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-400" />
                  <span>End-to-End Referral Conversion Funnel</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Real-time PostgreSQL tracking: Referral Click → Signups → Interviews → Paid Conversions
                </p>
              </div>
              <div className="text-xs font-mono text-slate-400 bg-slate-800/80 px-3 py-1 rounded-lg">
                Click-to-Signup: <span className="text-indigo-300 font-semibold">{overview?.traffic?.clickToSignupRate || "0%"}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 relative overflow-hidden">
                <div className="text-[11px] font-medium text-slate-400">Step 1: Unique Clicks</div>
                <div className="text-2xl font-bold text-white font-mono mt-1">
                  {overview?.traffic?.clicks ?? 0}
                </div>
                <div className="text-[10px] text-slate-500 mt-2">Deduplicated visitor visits</div>
                <div className="absolute right-2 bottom-2 text-indigo-500/10 font-bold text-4xl select-none">1</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 relative overflow-hidden">
                <div className="text-[11px] font-medium text-slate-400">Step 2: Attributed Signups</div>
                <div className="text-2xl font-bold text-indigo-400 font-mono mt-1">
                  {overview?.traffic?.attributions ?? 0}
                </div>
                <div className="text-[10px] text-slate-500 mt-2">Lifetime account lock in DB</div>
                <div className="absolute right-2 bottom-2 text-indigo-500/10 font-bold text-4xl select-none">2</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 relative overflow-hidden">
                <div className="text-[11px] font-medium text-slate-400">Step 3: Interview Activity</div>
                <div className="text-2xl font-bold text-purple-400 font-mono mt-1">
                  {overview?.activity?.totalInterviewsReferred ?? 0}
                </div>
                <div className="text-[10px] text-slate-500 mt-2">Completed mock sessions</div>
                <div className="absolute right-2 bottom-2 text-indigo-500/10 font-bold text-4xl select-none">3</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 relative overflow-hidden">
                <div className="text-[11px] font-medium text-slate-400">Step 4: Paid Conversions</div>
                <div className="text-2xl font-bold text-emerald-400 font-mono mt-1">
                  {overview?.activity?.totalConversions ?? 0}
                </div>
                <div className="text-[10px] text-slate-500 mt-2">Monetized payments/subscriptions</div>
                <div className="absolute right-2 bottom-2 text-indigo-500/10 font-bold text-4xl select-none">4</div>
              </div>
            </div>
          </div>

          {/* Quick Partner Performance Table in Overview */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Top Active Partners</h3>
              <button
                onClick={() => setTab("partners")}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1"
              >
                <span>View All Partners</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {partners.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs">
                No partners created yet. Click "Onboard Partner" above to register your first partner.
              </div>
            ) : (
              <div className="overflow-x-auto w-full min-w-0 max-w-full">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 uppercase font-semibold text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-3">Partner</th>
                      <th className="p-3">Code</th>
                      <th className="p-3">Duration Policy</th>
                      <th className="p-3">Commission</th>
                      <th className="p-3">Clicks</th>
                      <th className="p-3">Signups</th>
                      <th className="p-3">Paid Rev</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {partners.slice(0, 5).map((p) => (
                      <tr key={p.id} className="hover:bg-slate-800/30 transition">
                        <td className="p-3 font-medium text-white">{p.name}</td>
                        <td className="p-3 font-mono text-indigo-300 font-semibold">{p.referralCode}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] text-slate-300">
                            {p.commissionDuration}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-emerald-400 font-medium">
                          {p.commissionRate}%
                        </td>
                        <td className="p-3 font-mono">{p.metrics.clicks}</td>
                        <td className="p-3 font-mono text-indigo-300">{p.metrics.signups}</td>
                        <td className="p-3 font-mono text-emerald-300">₹{p.metrics.totalGross}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              p.status === "ACTIVE"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT CAMPAIGN SETTINGS */}
      {tab === "campaign" && <StudentCampaignTab />}

      {/* TAB 3: STUDENT REWARDS & AUDIT */}
      {tab === "studentRewards" && <StudentRewardsTab />}

      {/* TAB 4: PARTNERS MANAGEMENT */}
      {tab === "partners" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Partner Directory & Referral Links</h2>
              <p className="text-xs text-slate-400">
                Configure partner agreements, custom rates, lifetime vs first-purchase rules, and links.
              </p>
            </div>
            <button
              onClick={() => setShowCreatePartnerModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create New Partner</span>
            </button>
          </div>

          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden">
            {partners.length === 0 ? (
              <div className="text-center py-12 text-slate-400 space-y-3">
                <Users className="w-8 h-8 mx-auto text-slate-600" />
                <p className="text-sm">No partners registered yet.</p>
                <button
                  onClick={() => setShowCreatePartnerModal(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Onboard Your First Partner
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto w-full min-w-0 max-w-full">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-3.5">Partner Details</th>
                      <th className="p-3.5">Referral Code & Link</th>
                      <th className="p-3.5">Commission Terms</th>
                      <th className="p-3.5">Performance</th>
                      <th className="p-3.5">Financials</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {partners.map((p) => {
                      const isCopied = copiedCode === p.id;
                      return (
                        <tr key={p.id} className="hover:bg-slate-800/30 transition">
                          <td className="p-3.5 space-y-1">
                            <div className="font-semibold text-white text-sm">{p.name}</div>
                            <div className="text-[11px] text-slate-400">{p.email}</div>
                            <div className="text-[10px] text-slate-500">
                              Joined {new Date(p.createdAt).toLocaleDateString()}
                            </div>
                          </td>

                          <td className="p-3.5 space-y-1.5">
                            <div className="font-mono font-bold text-indigo-300 text-xs">
                              {p.referralCode}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                readOnly
                                value={p.referralLink}
                                className="w-48 bg-slate-950 border border-slate-800 text-slate-300 text-[10px] rounded px-2 py-1 font-mono truncate"
                              />
                              <button
                                onClick={() => copyToClipboard(p.referralLink, p.id)}
                                title="Copy link"
                                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="p-3.5 space-y-1">
                            <div className="font-semibold text-emerald-400">
                              {p.commissionRate}% {p.commissionType}
                            </div>
                            <div className="inline-block px-2 py-0.5 rounded-full bg-slate-800 text-[10px] text-slate-300 font-medium">
                              {p.commissionDuration}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Window: {p.attributionWindowDays} days
                            </div>
                          </td>

                          <td className="p-3.5 space-y-0.5 font-mono text-[11px]">
                            <div>Clicks: <span className="text-white">{p.metrics.clicks}</span></div>
                            <div>Signups: <span className="text-indigo-400">{p.metrics.signups}</span></div>
                            <div>Paid: <span className="text-emerald-400">{p.metrics.conversions}</span></div>
                          </td>

                          <td className="p-3.5 space-y-0.5 font-mono text-[11px]">
                            <div>Gross: <span className="text-white">₹{p.metrics.totalGross}</span></div>
                            <div>Earned: <span className="text-indigo-300">₹{p.metrics.totalEarnedCommission}</span></div>
                            <div>Pending: <span className="text-amber-400 font-semibold">₹{p.metrics.pendingPayoutBalance}</span></div>
                          </td>

                          <td className="p-3.5">
                            <button
                              onClick={() => togglePartnerStatus(p)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition ${
                                p.status === "ACTIVE"
                                  ? "bg-emerald-950/80 border-emerald-800 text-emerald-300 hover:bg-emerald-900"
                                  : "bg-red-950/80 border-red-800 text-red-300 hover:bg-red-900"
                              }`}
                            >
                              {p.status}
                            </button>
                          </td>

                          <td className="p-3.5 text-right space-y-2">
                            <button
                              onClick={() => {
                                setSelectedPartnerForPayout(p);
                                setPayoutForm({
                                  amount: String(p.metrics.pendingPayoutBalance || ""),
                                  payoutReference: "",
                                  notes: "",
                                });
                                setShowPayoutModal(true);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-[11px] font-semibold transition"
                            >
                              Record Payout
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COMMISSIONS & CONVERSIONS */}
      {tab === "commissions" && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold text-white">Conversion & Commission Ledger</h2>
            <p className="text-xs text-slate-400">
              Auditable records of all referred purchases, commission accruals, and refund reversals.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden">
            {commissions.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No conversions recorded yet. When a referred user completes a checkout, it will be listed here.
              </div>
            ) : (
              <div className="overflow-x-auto w-full min-w-0 max-w-full">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-3.5">Payment Reference</th>
                      <th className="p-3.5">Partner</th>
                      <th className="p-3.5">Referred User</th>
                      <th className="p-3.5">Gross Amount</th>
                      <th className="p-3.5">Commission</th>
                      <th className="p-3.5">Date</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {commissions.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-800/30 transition">
                        <td className="p-3.5 font-mono text-[11px] text-white">
                          <div>{c.paymentId}</div>
                          <div className="text-[10px] text-slate-500">ID: {c.id.slice(0, 10)}...</div>
                        </td>

                        <td className="p-3.5 space-y-0.5">
                          <div className="font-semibold text-white">{c.partner?.name || "Partner"}</div>
                          <div className="text-[10px] font-mono text-indigo-400">{c.partner?.referralCode}</div>
                        </td>

                        <td className="p-3.5 text-slate-300">
                          {c.user?.email || "Candidate"}
                        </td>

                        <td className="p-3.5 font-mono text-white font-medium">
                          ₹{c.grossAmount}
                        </td>

                        <td className="p-3.5 font-mono text-emerald-400 font-bold">
                          ₹{c.commissionAmount}
                        </td>

                        <td className="p-3.5 text-slate-400 text-[11px]">
                          {new Date(c.convertedAt).toLocaleDateString()}
                        </td>

                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              c.status === "APPROVED"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                : c.status === "PENDING"
                                ? "bg-amber-950 text-amber-300 border border-amber-800"
                                : c.status === "PAID"
                                ? "bg-cyan-950 text-cyan-300 border border-cyan-800"
                                : "bg-red-950 text-red-300 border border-red-800"
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>

                        <td className="p-3.5 text-right space-x-2">
                          {c.status === "PENDING" && (
                            <button
                              onClick={() => handleUpdateCommissionStatus(c.id, "APPROVED")}
                              className="px-2.5 py-1 rounded bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 text-[10px] font-semibold transition"
                            >
                              Approve
                            </button>
                          )}
                          {c.status !== "REVERSED" && (
                            <button
                              onClick={() => handleUpdateCommissionStatus(c.id, "REVERSED")}
                              className="px-2.5 py-1 rounded bg-red-600/20 hover:bg-red-600/40 text-red-300 text-[10px] font-semibold transition"
                            >
                              Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PAYOUTS GOVERNANCE */}
      {tab === "payouts" && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold text-white">Partner Payout Governance</h2>
            <p className="text-xs text-slate-400">
              Record bank transfers, track disbursed partner earnings, and maintain financial compliance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {partners.map((p) => (
              <div
                key={p.id}
                className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-white text-sm">{p.name}</div>
                  <span className="font-mono text-xs text-indigo-400">{p.referralCode}</span>
                </div>
                <div className="space-y-1 font-mono text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Total Accrued:</span>
                    <span className="text-white">₹{p.metrics.totalEarnedCommission}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Total Paid Out:</span>
                    <span className="text-cyan-400">₹{p.metrics.totalPaidPayouts}</span>
                  </div>
                  <div className="flex justify-between font-bold text-amber-300 pt-1 border-t border-slate-800">
                    <span>Pending Balance:</span>
                    <span>₹{p.metrics.pendingPayoutBalance}</span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setSelectedPartnerForPayout(p);
                    setPayoutForm({
                      amount: String(p.metrics.pendingPayoutBalance || ""),
                      payoutReference: "",
                      notes: "",
                    });
                    setShowPayoutModal(true);
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600/30 text-emerald-300 text-xs font-semibold transition"
                >
                  Record Disbursal
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: REPORTS & COMPLIANCE */}
      {tab === "reports" && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold text-white">Data Export & Compliance</h2>
            <p className="text-xs text-slate-400">
              Download complete raw CSV logs for accounting, tax compliance, and partnership audits.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-950 border border-indigo-800 flex items-center justify-center text-indigo-400">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">Partner Directory</h3>
              <p className="text-xs text-slate-400">
                Export all partners, referral codes, commission terms, and active dates.
              </p>
              <a
                href="/api/admin/referrals/export?type=partners"
                download
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Partners (CSV)</span>
              </a>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-800 flex items-center justify-center text-emerald-400">
                <DollarSign className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">Commissions & Revenue</h3>
              <p className="text-xs text-slate-400">
                Export all attributed transactions, payment IDs, customer emails, and commissions.
              </p>
              <a
                href="/api/admin/referrals/export?type=commissions"
                download
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Commissions (CSV)</span>
              </a>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-800 flex items-center justify-center text-cyan-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">Payout Disbursals</h3>
              <p className="text-xs text-slate-400">
                Export verified payout records, bank UTR references, amounts, and dates.
              </p>
              <a
                href="/api/admin/referrals/export?type=payouts"
                download
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Payouts (CSV)</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE PARTNER */}
      {showCreatePartnerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-indigo-400" />
                <span>Onboard Strategic Partner</span>
              </h3>
              <button
                onClick={() => setShowCreatePartnerModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-950/80 border border-red-800 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreatePartner} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Partner Name / Entity</label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Sukanya Verma or TechInterview Community"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Partner Email Address</label>
                <input
                  required
                  type="email"
                  placeholder="partner@example.com"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-medium">Referral Code (Unique)</label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. SUKANYA"
                    value={createForm.referralCode}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, referralCode: e.target.value.toUpperCase() })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-medium">Promo Code (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. SUKANYA20"
                    value={createForm.promoCode}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, promoCode: e.target.value.toUpperCase() })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-medium">Commission Duration Policy</label>
                  <select
                    value={createForm.commissionDuration}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, commissionDuration: e.target.value as any })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="LIFETIME">Lifetime (All Purchases)</option>
                    <option value="FIRST_PURCHASE">First Purchase Only</option>
                    <option value="FIXED_DURATION">Fixed Duration (1 Year)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-medium">Commission Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="100"
                    value={createForm.commissionRate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, commissionRate: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Attribution Window (Pre-signup days)</label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={createForm.attributionWindowDays}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, attributionWindowDays: parseInt(e.target.value) || 90 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Agreement Notes & Bank Details</label>
                <textarea
                  rows={2}
                  placeholder="Optional notes or payout settlement details..."
                  value={createForm.notes}
                  onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreatePartnerModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-medium hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition flex items-center gap-2"
                >
                  {formSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Create Partner Link</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD PAYOUT */}
      {showPayoutModal && selectedPartnerForPayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span>Record Partner Disbursal</span>
              </h3>
              <button
                onClick={() => setShowPayoutModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
              <div className="text-slate-400">Partner: <span className="text-white font-semibold">{selectedPartnerForPayout.name}</span></div>
              <div className="text-slate-400">Referral Code: <span className="font-mono text-indigo-400">{selectedPartnerForPayout.referralCode}</span></div>
            </div>

            <form onSubmit={handleRecordPayout} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Disbursed Amount (₹)</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Bank / UPI / UTR Reference Code</label>
                <input
                  type="text"
                  placeholder="e.g. UTR1289471923"
                  value={payoutForm.payoutReference}
                  onChange={(e) => setPayoutForm({ ...payoutForm, payoutReference: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional transaction notes..."
                  value={payoutForm.notes}
                  onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowPayoutModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-medium hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
                >
                  Confirm Disbursal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
