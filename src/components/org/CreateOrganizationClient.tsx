"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import {
  DEFAULT_SELF_SERVICE_FREE_PLAN,
  type SelfServiceFreePlanConfig,
} from "@/lib/partner/partnerBlueprints";

const ORG_CATEGORIES = [
  { value: "UNIVERSITY_COLLEGE", label: "University / College" },
  { value: "TRAINING_INSTITUTE", label: "Coaching & Training Academy" },
  { value: "RECRUITMENT_AGENCY", label: "Recruitment & Staffing Agency" },
  { value: "BUSINESS_COMPANY", label: "Company / Engineering Organization" },
  { value: "EDTECH_API", label: "EdTech / Developer API Platform" },
  { value: "ENTREPRENEUR_RESELLER", label: "Partner / Reseller / Branded Portal" },
] as const;

const LEARNER_TIERS = [
  "1-25 learners / candidates",
  "26-100 learners / candidates",
  "101-500 learners / candidates",
  "501-2,500 learners / candidates",
  "2,500+ scale",
] as const;

const SERVICE_OPTIONS = [
  { id: "VOICE_INTERVIEWS", label: "AI Voice Interviews", desc: "Real-time technical & behavioral probing" },
  { id: "LIVE_CODING", label: "Live Coding IDE", desc: "Multi-language execution & problem solving" },
  { id: "SYSTEM_DESIGN", label: "System Design", desc: "Interactive architecture whiteboard" },
  { id: "SCORE_REPORTS", label: "Evidence Scorecards", desc: "Turn-cited evaluation breakdowns & PDF" },
  { id: "RESUME_INTELLIGENCE", label: "Resume Intelligence", desc: "6-dimension ATS scoring & diagnostics" },
  { id: "CUSTOM_BRANDING", label: "Branded Learner Portal", desc: "Custom logo, colors & hosted portal" },
] as const;

const DRAFT_STORAGE_KEY = "veyrai_self_service_org_draft_v1";

function slugifyOrg(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

export function CreateOrganizationClient() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type") || "";
  const focusParam = searchParams.get("focus") || "";

  const [freePlan, setFreePlan] = useState<SelfServiceFreePlanConfig>(DEFAULT_SELF_SERVICE_FREE_PLAN);
  const [sessionUser, setSessionUser] = useState<{
    userId: string;
    email: string;
    name?: string | null;
    emailVerified?: boolean;
    adminOrg?: { orgId: string; name: string; slug: string; orgRole: string } | null;
  } | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);

  // Registration Form
  const [orgName, setOrgName] = useState("");
  const [requestedSlug, setRequestedSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [orgType, setOrgType] = useState<string>("BUSINESS_COMPANY");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [country, setCountry] = useState("India");
  const [expectedLearners, setExpectedLearners] = useState<string>(LEARNER_TIERS[0]);
  const [requiredServices, setRequiredServices] = useState<string[]>([
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
    "RESUME_INTELLIGENCE",
    ...(focusParam === "brand" ? ["CUSTOM_BRANDING"] : []),
  ]);

  // Inline Email Verification OTP state for unauthenticated visitors
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [provisioned, setProvisioned] = useState<any>(null);

  // Preselect category from URL `?type=` & restore draft after OAuth return
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const d = JSON.parse(saved);
        if (d.orgName) setOrgName(d.orgName);
        if (d.requestedSlug) {
          setRequestedSlug(d.requestedSlug);
          setSlugEdited(true);
        }
        if (d.orgType) setOrgType(d.orgType);
        if (d.adminName) setAdminName(d.adminName);
        if (d.email) setEmail(d.email);
        if (d.websiteUrl) setWebsiteUrl(d.websiteUrl);
        if (d.country) setCountry(d.country);
        if (d.expectedLearners) setExpectedLearners(d.expectedLearners);
        if (Array.isArray(d.requiredServices) && d.requiredServices.length > 0) {
          setRequiredServices(d.requiredServices);
        }
      }
    } catch {}

    if (typeParam) {
      const normalized = typeParam.trim().toUpperCase();
      const match =
        ORG_CATEGORIES.find((c) => c.value === normalized) ||
        (normalized === "COLLEGE_UNIVERSITY"
          ? ORG_CATEGORIES.find((c) => c.value === "UNIVERSITY_COLLEGE")
          : normalized === "RESELLER_PARTNER"
          ? ORG_CATEGORIES.find((c) => c.value === "ENTREPRENEUR_RESELLER")
          : undefined);
      if (match) setOrgType(match.value);
    } else if (focusParam === "api") {
      setOrgType("EDTECH_API");
    } else if (focusParam === "brand") {
      setOrgType("ENTREPRENEUR_RESELLER");
    }
  }, [typeParam, focusParam]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          orgName,
          requestedSlug,
          orgType,
          adminName,
          email,
          websiteUrl,
          country,
          expectedLearners,
          requiredServices,
        })
      );
    } catch {}
  }, [orgName, requestedSlug, orgType, adminName, email, websiteUrl, country, expectedLearners, requiredServices]);

  const refreshContext = async () => {
    setLoadingContext(true);
    try {
      const res = await fetch("/api/org/self-register", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.freePlan) setFreePlan(json.freePlan);
        if (json.userSummary) {
          setSessionUser(json.userSummary);
          if (json.userSummary.email) setEmail((prev) => prev || json.userSummary.email);
          if (json.userSummary.name) setAdminName((prev) => prev || json.userSummary.name);
        } else {
          setSessionUser(null);
        }
      }
    } finally {
      setLoadingContext(false);
    }
  };

  useEffect(() => {
    refreshContext();
  }, []);

  const oauthReturnUrl = useMemo(() => {
    const qp = new URLSearchParams();
    if (orgType) qp.set("type", orgType);
    if (focusParam) qp.set("focus", focusParam);
    return `/create-organization${qp.toString() ? `?${qp.toString()}` : ""}`;
  }, [orgType, focusParam]);

  const toggleService = (svcId: string) => {
    setRequiredServices((prev) =>
      prev.includes(svcId) ? (prev.length > 1 ? prev.filter((s) => s !== svcId) : prev) : [...prev, svcId]
    );
  };

  const handleRequestOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMsg("Enter a valid email address first.");
      return;
    }
    setOtpBusy(true);
    setErrorMsg(null);
    setOtpNotice(null);
    try {
      const res = await fetch("/api/auth/email-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          purpose: "signup",
          name: adminName.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to send verification code.");
        return;
      }
      setOtpSent(true);
      setOtpNotice(`6-digit verification code sent to ${cleanEmail}. Check your inbox.`);
    } catch {
      setErrorMsg("Network error while sending verification code.");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMsg("Enter the 6-digit verification code sent to your email.");
      return;
    }
    setOtpBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          code: otpCode.trim(),
          name: adminName.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Invalid or expired verification code.");
        return;
      }
      if (json.user) {
        try {
          localStorage.setItem("veyra_user", JSON.stringify(json.user));
          window.dispatchEvent(new Event("veyra_auth_change"));
        } catch {}
      }
      setOtpNotice("Email verified. You can now provision your organization immediately.");
      await refreshContext();
    } catch {
      setErrorMsg("Unable to verify email code.");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleProvisionOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!sessionUser?.emailVerified) {
      setErrorMsg("Please verify your email address (6-digit code, Google, or Microsoft) to activate your organization.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/org/self-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: orgName.trim(),
          requestedSlug: requestedSlug.trim() || undefined,
          organizationType: orgType,
          adminName: adminName.trim(),
          websiteUrl: websiteUrl.trim() || undefined,
          country: country.trim(),
          expectedLearners,
          requiredServices,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Could not provision organization.");
        return;
      }
      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        const sessRes = await fetch("/api/auth/session", { cache: "no-store" });
        const sessData = await sessRes.json();
        if (sessData?.user) {
          localStorage.setItem("veyra_user", JSON.stringify(sessData.user));
          window.dispatchEvent(new Event("veyra_auth_change"));
        }
      } catch {}
      setProvisioned(json);
    } catch {
      setErrorMsg("Network error during automatic organization provisioning.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06070d] text-white flex flex-col">
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-20 space-y-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#FFE57F]">
              <Sparkles className="w-3.5 h-3.5" /> Self-Service B2B Provisioning · Zero Wait
            </div>
            <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight">
              Create Your Organization Workspace
            </h1>
            <p className="text-sm sm:text-base text-slate-300 font-light">
              Verify your email and immediately provision an isolated organization workspace, branded learner portal, default assessment template, cohort, and scoped Sandbox API key (`vyk_test_`). No manual approval wait required.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/developers"
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Code2 className="w-3.5 h-3.5 text-[#FFE57F]" /> API &amp; Integration Docs
            </Link>
            <Link
              href="/book-demo"
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium"
            >
              Enterprise Consultation (Optional)
            </Link>
          </div>
        </div>

        {/* Auth-aware existing org admin banner */}
        {!provisioned && sessionUser?.adminOrg && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Active Organization Detected: {sessionUser.adminOrg.name}
              </p>
              <p className="text-xs text-slate-300">
                You already administer `/p/{sessionUser.adminOrg.slug}` ({sessionUser.adminOrg.orgRole}). Open your dashboard directly or provision another workspace below.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                href="/org"
                className="px-4 py-2 rounded-xl bg-white text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                Open Organization Dashboard <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/org?tab=developers"
                className="px-4 py-2 rounded-xl border border-white/20 bg-white/5 text-white font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FFE57F]" /> API &amp; Integration Dashboard
              </Link>
            </div>
          </div>
        )}

        {/* Instant Provisioning Success State */}
        {provisioned ? (
          <div className="rounded-3xl border border-emerald-500/40 bg-[#0b0d17] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" /> Provisioned Automatically · Ready Immediately
                </div>
                <h2 className="text-2xl font-bold mt-1">{provisioned.organization.displayName}</h2>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  Org ID: {provisioned.organization.id} · Portal: /p/{provisioned.organization.slug} · Plan: {provisioned.freePlanApplied?.planName || "Free Starter Sandbox"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href={`/org?tab=${focusParam === "api" ? "developers" : "assessments"}&created=1`}
                  className="px-5 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  Open Organization Dashboard <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={`/p/${provisioned.organization.slug}`}
                  target="_blank"
                  className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  View Portal <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl border border-[#FFE57F]/40 bg-[#06070d] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#FFE57F] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4" /> Scoped Sandbox API Key (Shown Once)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-mono">
                    {provisioned.freePlanApplied?.apiKeyMonthlyQuota || 100} calls/mo
                  </span>
                </div>
                {provisioned.sandboxApiKeyOnce ? (
                  <div className="p-3 rounded-xl bg-black/60 border border-white/10 font-mono text-xs text-amber-200 break-all flex items-center justify-between gap-2">
                    <span>{provisioned.sandboxApiKeyOnce}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(provisioned.sandboxApiKeyOnce)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
                      aria-label="Copy sandbox API key"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">Create keys anytime inside Organization → Developers &amp; API.</p>
                )}
                <p className="text-[11px] text-slate-400">
                  Veyrai stores only the SHA-256 digest of this key. Use it for `Authorization: Bearer vyk_test_...` calls against `/api/partner/v1/*`.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-white/10 bg-[#06070d] space-y-3">
                <div className="text-xs font-mono uppercase tracking-wider text-indigo-300">
                  Auto-Provisioned Resources &amp; Integration Kit
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5">
                  <li>✓ Starter Assessment Template (`{provisioned.assessmentTemplateId}`)</li>
                  <li>✓ Initial Learner Cohort (`{provisioned.cohortId}`)</li>
                  <li>✓ Free Sandbox Allocation: {provisioned.freePlanApplied?.monthlyInterviewLimit} interviews / {provisioned.freePlanApplied?.freeAccessDays} days</li>
                </ul>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={`/api/partner/v1/package?format=zip&orgName=${encodeURIComponent(provisioned.organization.displayName)}&orgSlug=${encodeURIComponent(provisioned.organization.slug)}`}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[#FFE57F]" /> Download Integration ZIP
                  </a>
                  <Link
                    href="/org?tab=developers"
                    className="px-3.5 py-2 rounded-xl border border-white/15 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    Manage Keys &amp; Webhooks
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Form (8 cols) */}
            <form
              onSubmit={handleProvisionOrg}
              className="lg:col-span-8 rounded-3xl border border-white/10 bg-[#0b0d17] p-6 sm:p-8 space-y-6"
            >
              {/* Step 1: Verified Account / Email */}
              <div className="rounded-2xl border border-white/10 bg-[#06070d] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#FFE57F]" />
                      1. Administrator Account &amp; Email Verification
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Free onboarding activates immediately once your email is verified — works with company, campus, or personal founder emails.
                    </p>
                  </div>
                  {sessionUser?.emailVerified && (
                    <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Verified: {sessionUser.email}
                    </span>
                  )}
                </div>

                {!loadingContext && !sessionUser?.emailVerified && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Administrator Name *</label>
                        <input
                          required
                          value={adminName}
                          onChange={(e) => setAdminName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0b0d17] border border-white/15 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Email Address *</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@organization.org"
                            className="w-full sm:flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl bg-[#0b0d17] border border-white/15 text-sm text-white"
                          />
                          <button
                            type="button"
                            disabled={otpBusy}
                            onClick={handleRequestOtp}
                            className="min-h-[42px] px-4 rounded-xl bg-white text-slate-950 text-xs font-bold hover:bg-[#FFE57F] transition shrink-0 cursor-pointer"
                          >
                            {otpBusy ? "Sending…" : otpSent ? "Resend" : "Send Code"}
                          </button>
                        </div>
                      </div>
                    </div>

                    {otpSent && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="Enter 6-digit email verification code"
                          className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0b0d17] border border-[#FFE57F]/40 text-sm font-mono text-white"
                        />
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={handleVerifyOtp}
                          className="px-5 min-h-[42px] rounded-xl bg-[#FFE57F] text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          Verify Email
                        </button>
                      </div>
                    )}

                    {otpNotice && <p className="text-xs text-emerald-300">{otpNotice}</p>}

                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>Or verify instantly with:</span>
                      <a
                        href={`/api/auth/oauth/google?returnUrl=${encodeURIComponent(oauthReturnUrl)}`}
                        className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white font-medium"
                      >
                        Google
                      </a>
                      <a
                        href={`/api/auth/oauth/microsoft?returnUrl=${encodeURIComponent(oauthReturnUrl)}`}
                        className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white font-medium"
                      >
                        Microsoft
                      </a>
                    </div>
                  </div>
                )}

                {sessionUser?.emailVerified && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Administrator Name *</label>
                      <input
                        required
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0b0d17] border border-white/15 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Verified Email Address</label>
                      <input
                        type="email"
                        readOnly
                        value={email || sessionUser.email}
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0b0d17]/60 border border-white/10 text-sm text-slate-300"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Organization Profile */}
              <div className="space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#FFE57F]" />
                  2. Organization Profile &amp; Workspace URL
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="self-org-name" className="block text-xs text-slate-300 mb-1">
                      Organization Name *
                    </label>
                    <input
                      id="self-org-name"
                      required
                      minLength={2}
                      maxLength={100}
                      value={orgName}
                      onChange={(e) => {
                        setOrgName(e.target.value);
                        if (!slugEdited) setRequestedSlug(slugifyOrg(e.target.value));
                      }}
                      placeholder="e.g. Horizon College or Acme Tech"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="self-org-slug" className="block text-xs text-slate-300 mb-1">
                      Workspace Path (`/p/{requestedSlug || "your-org"}`)
                    </label>
                    <input
                      id="self-org-slug"
                      value={requestedSlug}
                      onChange={(e) => {
                        setSlugEdited(true);
                        setRequestedSlug(slugifyOrg(e.target.value));
                      }}
                      placeholder="auto-generated-from-name"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm font-mono text-amber-200"
                    />
                  </div>
                  <div>
                    <label htmlFor="self-org-type" className="block text-xs text-slate-300 mb-1">
                      Organization Type *
                    </label>
                    <select
                      id="self-org-type"
                      value={orgType}
                      onChange={(e) => setOrgType(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    >
                      {ORG_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="self-org-website" className="block text-xs text-slate-300 mb-1">
                      Company Website (Optional)
                    </label>
                    <input
                      id="self-org-website"
                      type="text"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://yourcompany.com (optional for early teams)"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="self-org-country" className="block text-xs text-slate-300 mb-1">
                      Country *
                    </label>
                    <input
                      id="self-org-country"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="e.g. India, United States, UK"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="self-org-learners" className="block text-xs text-slate-300 mb-1">
                      Expected Number of Learners / Candidates
                    </label>
                    <select
                      id="self-org-learners"
                      value={expectedLearners}
                      onChange={(e) => setExpectedLearners(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    >
                      {LEARNER_TIERS.map((tier) => (
                        <option key={tier} value={tier}>
                          {tier}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Step 3: Required Veyrai Services */}
              <div className="space-y-3">
                <label className="block text-sm font-bold">3. Required Veyrai Services</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {SERVICE_OPTIONS.map((svc) => {
                    const active = requiredServices.includes(svc.id);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => toggleService(svc.id)}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                          active
                            ? "border-[#FFE57F] bg-[#FFE57F]/10"
                            : "border-white/10 bg-[#06070d] hover:border-white/25"
                        }`}
                      >
                        <div className="text-xs font-semibold text-white">{svc.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{svc.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200 flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-300" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
                <p className="text-xs text-slate-400">
                  Provisions instantly inside your own isolated organization boundary — zero manual queue.
                </p>
                <button
                  type="submit"
                  disabled={submitting || !sessionUser?.emailVerified}
                  className="min-h-[46px] px-7 py-3 rounded-xl bg-[#FFE57F] text-slate-950 font-black uppercase tracking-wider text-xs inline-flex items-center gap-2 hover:bg-amber-200 disabled:opacity-50 transition cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Provisioning Workspace…</span>
                    </>
                  ) : (
                    <>
                      <span>Create Organization</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Right Free Plan Limits Summary */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-3xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                <div className="text-[11px] font-mono uppercase tracking-widest text-[#FFE57F]">
                  Included Immediately · {freePlan.planName}
                </div>
                <h3 className="text-lg font-bold">Automatic Sandbox Allocation</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every newly registered organization automatically receives a bounded free starter quota — no credit card or Founder wait needed.
                </p>
                <dl className="divide-y divide-white/10 text-xs">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-400">Monthly AI Interviews</dt>
                    <dd className="font-mono font-semibold text-white">{freePlan.monthlyInterviewLimit} / mo</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-400">Sandbox API Quota</dt>
                    <dd className="font-mono font-semibold text-white">{freePlan.apiKeyMonthlyQuota} calls / mo</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-400">Active Cohorts</dt>
                    <dd className="font-mono font-semibold text-white">Up to {freePlan.maxCohorts}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-400">Assessment Templates</dt>
                    <dd className="font-mono font-semibold text-white">Up to {freePlan.maxAssessmentTemplates}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-400">Signed Webhook Endpoints</dt>
                    <dd className="font-mono font-semibold text-white">Up to {freePlan.maxWebhooks}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-400">Free Evaluation Window</dt>
                    <dd className="font-mono font-semibold text-emerald-300">{freePlan.freeAccessDays} days</dd>
                  </div>
                </dl>
                <div className="pt-2 border-t border-white/10 text-[11px] text-slate-400">
                  Live production API keys (`vyk_live_`), custom domains, and high-volume seats unlock cleanly via upgrade or consultation.
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
