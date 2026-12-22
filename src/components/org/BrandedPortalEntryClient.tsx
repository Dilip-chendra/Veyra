"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Code2,
  Layers,
  Loader2,
  Lock,
  Mail,
  Mic,
  PauseCircle,
  ShieldCheck,
} from "lucide-react";
import type { PublicOrganizationPortalPayload } from "@/lib/services/organizationProvisioningService";
import { trackAnalyticsEvent } from "@/lib/analytics";

interface Props {
  organization: PublicOrganizationPortalPayload;
}

const AUDIENCE_COPY: Record<
  string,
  {
    eyebrow: string;
    audienceNoun: string;
    subtitle: string;
    ctaLabel: string;
  }
> = {
  TRAINING_INSTITUTE: {
    eyebrow: "TRAINING & PLACEMENT PORTAL",
    audienceNoun: "Learners & Trainees",
    subtitle:
      "Structured voice interviews, practical coding rounds, and coach-reviewed scorecards prepared for your batch progression.",
    ctaLabel: "Enter Learning Hub",
  },
  COLLEGE_UNIVERSITY: {
    eyebrow: "CAMPUS CAREER PORTAL",
    audienceNoun: "Students & Placement Candidates",
    subtitle:
      "Consistent interview readiness, coding evaluation, and detailed skill scorecards under your institution's banner.",
    ctaLabel: "Enter Placement Portal",
  },
  RECRUITMENT_AGENCY: {
    eyebrow: "CANDIDATE ASSESSMENT PORTAL",
    audienceNoun: "Shortlisted Candidates",
    subtitle:
      "Complete your role-specific technical conversation and verified assessment steps at a time that suits your schedule.",
    ctaLabel: "Enter Screening Portal",
  },
  ENTREPRENEUR_RESELLER: {
    eyebrow: "PARTNER INTERVIEW PLATFORM",
    audienceNoun: "Clients & Candidates",
    subtitle:
      "Adaptive AI interviews and clear, evidence-backed competency evaluations delivered directly inside this workspace.",
    ctaLabel: "Open Platform Workspace",
  },
  BUSINESS_COMPANY: {
    eyebrow: "TALENT EVALUATION PORTAL",
    audienceNoun: "Candidates & Team Members",
    subtitle:
      "Focused technical interviews, practical problem-solving checks, and clear competency scorecards.",
    ctaLabel: "Enter Organisation Portal",
  },
};

const FEATURE_DISPLAY: Record<
  string,
  { label: string; desc: string; icon: React.ComponentType<{ className?: string }> }
> = {
  VOICE_INTERVIEWS: {
    label: "Adaptive AI Voice Interviews",
    desc: "Natural, turn-based technical and behavioural interviews tailored to your role.",
    icon: Mic,
  },
  LIVE_CODING: {
    label: "Live Coding Verification",
    desc: "Multi-language code editor with execution checks and clear complexity explanations.",
    icon: Code2,
  },
  SYSTEM_DESIGN: {
    label: "System Design Scenarios",
    desc: "Structured architecture discussions with follow-up trade-off questions.",
    icon: Layers,
  },
  SCORE_REPORTS: {
    label: "Evidence-Backed Scorecards",
    desc: "Verified competency breakdowns backed directly by your responses and PDF export.",
    icon: Award,
  },
};

function getOrgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || "VY";
}

export const BrandedPortalEntryClient: React.FC<Props> = ({ organization }) => {
  const [sessionUser, setSessionUser] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);
  const [memberRole, setMemberRole] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [acceptingInvite, setAcceptingInvite] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

  // Email OTP state
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const isSuspended = organization.status === "SUSPENDED";
  const orgAny = organization as Record<string, any>;
  const copy = AUDIENCE_COPY[organization.organizationType] || AUDIENCE_COPY.BUSINESS_COMPANY;
  const visibleFeatures = organization.enabledFeatures.filter((f) => f in FEATURE_DISPLAY);
  const removePoweredBy = Boolean(orgAny.removePoweredBy && orgAny.whiteLabelContractEnabled);
  const displayHeadline = orgAny.heroHeadline || `Welcome to ${organization.displayName}`;
  const displaySubtitle = orgAny.heroSubheadline || organization.welcomeMessage || copy.subtitle;

  const loadAuthAndMembership = async () => {
    setCheckingSession(true);
    try {
      const sRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sData = sRes.ok ? ((await sRes.json()) as { user?: { id: string; name: string; email: string } }) : {};
      if (!sData.user) {
        setSessionUser(null);
        setMemberRole(null);
        return;
      }
      setSessionUser(sData.user);

      const wsRes = await fetch(
        `/api/org/workspace?orgId=${encodeURIComponent(organization.id)}`,
        { cache: "no-store" }
      );
      if (wsRes.ok) {
        const ws = (await wsRes.json()) as { hasOrganization?: boolean; orgRole?: string | null };
        if (ws.hasOrganization && ws.orgRole) {
          setMemberRole(ws.orgRole);
        }
      }
    } catch {
      // ignore initial session check failure
    } finally {
      setCheckingSession(false);
    }
  };

  useEffect(() => {
    trackAnalyticsEvent("org_portal_viewed", {
      org_type: organization.organizationType,
    });

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const token = params.get("inviteToken");
      if (token && token.trim().length > 0) {
        setInviteToken(token.trim());
      }
    }
    loadAuthAndMembership();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization.id]);

  const handleAcceptInvite = async (token: string) => {
    setAcceptingInvite(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/org/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as { error?: string; orgRole?: string };
      if (!res.ok) {
        setAuthError(data.error || "Could not accept invitation. Please check your signed-in email.");
        return;
      }
      setInviteStatus(`Invitation accepted (${data.orgRole || "MEMBER"}).`);
      setInviteToken(null);
      await loadAuthAndMembership();
    } catch {
      setAuthError("Network error while accepting invitation.");
    } finally {
      setAcceptingInvite(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMessage(null);
    if (!email.includes("@")) {
      setAuthError("Please enter a valid email address.");
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch("/api/auth/email-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setAuthError(data.error || "Unable to send verification code right now.");
        return;
      }
      setOtpSent(true);
      setAuthMessage(data.message || "Enter the 6-digit verification code sent to your inbox.");
    } catch {
      setAuthError("Network error while sending sign-in code.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: otpCode.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(data.error || "Invalid or expired verification code.");
        return;
      }
      trackAnalyticsEvent("login", { method: "email_otp" });
      if (inviteToken) {
        await handleAcceptInvite(inviteToken);
      } else {
        await loadAuthAndMembership();
      }
    } catch {
      setAuthError("Network error while verifying sign-in code.");
    } finally {
      setAuthBusy(false);
    }
  };

  const returnPath = `/p/${organization.slug}${inviteToken ? `?inviteToken=${encodeURIComponent(inviteToken)}` : ""}`;
  const loginHref = `/login?returnUrl=${encodeURIComponent(returnPath)}`;

  return (
    <div className="min-h-screen bg-[#06070d] text-white flex flex-col justify-between relative overflow-hidden">
      {/* Subtle Org Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 right-0 w-[34rem] h-[34rem] rounded-full blur-[160px] opacity-20"
        style={{ backgroundColor: organization.primaryColor }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-[26rem] h-[26rem] rounded-full blur-[150px] opacity-10"
        style={{ backgroundColor: organization.secondaryColor }}
      />

      {/* Branded Top Bar */}
      <header className="relative z-10 border-b border-white/10 bg-[#06070d]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {organization.logoUrl ? (
              <img
                src={organization.logoUrl}
                alt={`${organization.displayName} logo`}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-contain bg-white/10 p-1 shrink-0"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-lg font-black text-xs text-white flex items-center justify-center shrink-0 shadow-md"
                style={{
                  background: `linear-gradient(135deg, ${organization.primaryColor}, ${organization.secondaryColor})`,
                  textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                }}
              >
                {getOrgInitials(organization.displayName)}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black uppercase tracking-tight text-white truncate">
                {organization.displayName}
              </div>
              <div className="text-[11px] font-mono text-slate-400 truncate">
                /p/{organization.slug} · {copy.eyebrow}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {sessionUser ? (
              <Link
                href={`/org?orgId=${encodeURIComponent(organization.id)}`}
                className="px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-white transition-colors"
                style={{ backgroundColor: organization.primaryColor, textShadow: "0 1px 2px rgba(0,0,0,0.45)" }}
              >
                Workspace
              </Link>
            ) : (
              <Link
                href={loginHref}
                className="px-3.5 py-2 rounded-lg text-xs font-mono uppercase tracking-wider border border-white/20 text-slate-200 hover:text-white"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16">
        {isSuspended ? (
          <div className="max-w-2xl mx-auto rounded-2xl border border-amber-500/35 bg-amber-500/10 p-8 sm:p-10 space-y-5 text-center">
            <div className="w-12 h-12 rounded-full bg-amber-500/20 border border-amber-400/30 flex items-center justify-center mx-auto text-amber-300">
              <PauseCircle className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
              {organization.displayName} Portal Is Currently Paused
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              This organisation&apos;s workspace has been temporarily paused by its administrator or platform team. Historical assessment records and scorecards remain safely preserved. Please contact your organisation coordinator for assistance.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/dashboard"
                className="px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-white text-[#06070d] hover:bg-[#FFE57F]"
              >
                Go to Personal Veyrai Dashboard
              </Link>
              <Link
                href="/"
                className="px-5 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider border border-white/20 text-slate-200 hover:text-white"
              >
                veyrai.world
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left Portal Story & Strictly Enabled Modules (7 cols) */}
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-4">
                <div
                  className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.2em] border"
                  style={{
                    borderColor: `${organization.primaryColor}55`,
                    color: organization.secondaryColor,
                    backgroundColor: `${organization.primaryColor}15`,
                  }}
                >
                  <span>{copy.eyebrow}</span>
                </div>

                <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-[1.0] text-white">
                  {orgAny.heroHeadline ? (
                    displayHeadline
                  ) : (
                    <>
                      Welcome to{" "}
                      <span style={{ color: organization.secondaryColor }}>
                        {organization.displayName}
                      </span>
                    </>
                  )}
                </h1>

                <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl font-light">
                  {displaySubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400">
                  <span>For: {copy.audienceNoun}</span>
                  <span>•</span>
                  <span>AI Evaluator Persona: {organization.aiInterviewerName}</span>
                </div>
              </div>

              {/* Strictly Advertised Enabled Features Only */}
              <div className="pt-6 border-t border-white/10 space-y-4">
                <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-slate-400">
                  ENABLED MODULES IN THIS PORTAL
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {visibleFeatures.map((featKey) => {
                    const meta = FEATURE_DISPLAY[featKey];
                    const Icon = meta.icon;
                    return (
                      <div
                        key={featKey}
                        className="rounded-xl border border-white/10 bg-[#0b101b]/70 p-4 space-y-1.5"
                      >
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{meta.label}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{meta.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Branded Entry / Auth / Workspace Card (5 cols) */}
            <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#0b101b]/90 p-6 sm:p-8 shadow-2xl space-y-6">
              {checkingSession ? (
                <div className="py-12 flex flex-col items-center gap-3 text-slate-400 text-xs font-mono">
                  <Loader2 className="w-6 h-6 animate-spin text-[#FFE57F]" />
                  <span>Verifying portal session...</span>
                </div>
              ) : sessionUser ? (
                <div className="space-y-5">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white"
                      style={{ backgroundColor: organization.primaryColor }}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-mono uppercase tracking-wider text-slate-400">
                        Signed In As
                      </div>
                      <div className="text-sm font-bold text-white truncate">
                        {sessionUser.name} ({sessionUser.email})
                      </div>
                    </div>
                  </div>

                  {inviteStatus && (
                    <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200">
                      {inviteStatus}
                    </div>
                  )}

                  {authError && (
                    <div role="alert" className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
                      {authError}
                    </div>
                  )}

                  {inviteToken && !memberRole && (
                    <button
                      type="button"
                      disabled={acceptingInvite}
                      onClick={() => handleAcceptInvite(inviteToken)}
                      className="w-full py-3.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                      style={{
                        background: `linear-gradient(135deg, ${organization.primaryColor}, ${organization.secondaryColor})`,
                        textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                      }}
                    >
                      {acceptingInvite ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <span>Accept Invitation &amp; Join {organization.displayName}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  )}

                  {memberRole ? (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 flex items-center justify-between">
                        <span>Portal Role</span>
                        <span className="font-mono font-bold text-[#FFE57F]">{memberRole}</span>
                      </div>
                      <Link
                        href={`/org?orgId=${encodeURIComponent(organization.id)}`}
                        className="w-full py-3.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider text-white flex items-center justify-center gap-2 shadow-lg"
                        style={{
                          background: `linear-gradient(135deg, ${organization.primaryColor}, ${organization.secondaryColor})`,
                          textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                        }}
                      >
                        <span>{copy.ctaLabel}</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      {organization.enabledFeatures.includes("VOICE_INTERVIEWS") && (
                        <Link
                          href={`/interviews/new?orgId=${encodeURIComponent(organization.id)}`}
                          className="w-full py-3 px-4 rounded-xl text-xs font-mono uppercase tracking-wider border border-white/20 text-slate-200 hover:text-white flex items-center justify-center gap-2"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Start Assessment With {organization.aiInterviewerName}</span>
                        </Link>
                      )}
                    </div>
                  ) : (
                    !inviteToken && (
                      <div className="space-y-3">
                        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-100 leading-relaxed">
                          Your current account is not yet enrolled in <strong>{organization.displayName}</strong>. Ask your organisation administrator for an invitation link, or open your personal Veyrai workspace below.
                        </div>
                        <Link
                          href="/dashboard"
                          className="w-full py-3 px-4 rounded-xl text-xs font-mono uppercase tracking-wider border border-white/20 text-slate-200 hover:text-white flex items-center justify-center gap-2"
                        >
                          <span>Return to Personal Veyrai Dashboard</span>
                        </Link>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
                      SIGN IN TO PORTAL
                    </div>
                    <h2 className="text-xl font-black uppercase tracking-tight text-white">
                      Access {organization.displayName}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {inviteToken
                        ? "Sign in with your invited email address to automatically join this portal."
                        : "Enter your invited email to receive a one-time verification code, or use Google / Microsoft sign-in."}
                    </p>
                  </div>

                  {!otpSent ? (
                    <form onSubmit={handleRequestOtp} className="space-y-3.5">
                      <div>
                        <label htmlFor="portal-otp-email" className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                          <input
                            id="portal-otp-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={`name@${organization.slug}.org`}
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#06070d] border border-white/15 focus:border-[#FFE57F] text-sm text-white placeholder-slate-500 focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-3.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                        style={{
                          background: `linear-gradient(135deg, ${organization.primaryColor}, ${organization.secondaryColor})`,
                          textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                        }}
                      >
                        {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Send Sign-In Code</span>}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                      <div>
                        <label htmlFor="portal-otp-code" className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                          6-Digit Code Sent To {email}
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                          <input
                            id="portal-otp-code"
                            type="text"
                            required
                            maxLength={8}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="123456"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#06070d] border border-white/15 focus:border-[#FFE57F] text-sm font-mono tracking-widest text-white focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-3.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                        style={{
                          background: `linear-gradient(135deg, ${organization.primaryColor}, ${organization.secondaryColor})`,
                          textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                        }}
                      >
                        {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Verify &amp; Enter Portal</span>}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode("");
                        }}
                        className="w-full text-xs font-mono text-slate-400 hover:text-white cursor-pointer"
                      >
                        Use a different email
                      </button>
                    </form>
                  )}

                  {authMessage && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200">
                      {authMessage}
                    </div>
                  )}
                  {authError && (
                    <div role="alert" className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
                      {authError}
                    </div>
                  )}

                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    <Link
                      href={loginHref}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-mono uppercase tracking-wider border border-white/15 hover:border-white/35 text-slate-200 hover:text-white flex items-center justify-center gap-2"
                    >
                      <span>Continue With Google, Microsoft or Password</span>
                    </Link>
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-slate-500">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#FFE57F]" />
                      <span>
                        {removePoweredBy
                          ? `${organization.displayName} Isolated Workspace`
                          : "Strict Tenant Isolation · Powered by Veyrai"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Honest Platform Attribution & Legal Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#06070d]/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>{orgAny.footerText || organization.displayName}</span>
            {orgAny.supportEmail && (
              <a href={`mailto:${orgAny.supportEmail}`} className="text-slate-400 hover:text-white underline underline-offset-4">
                {orgAny.supportEmail}
              </a>
            )}
            {orgAny.privacyUrl && (
              <a href={orgAny.privacyUrl} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-white underline underline-offset-4">
                Privacy
              </a>
            )}
            {orgAny.termsUrl && (
              <a href={orgAny.termsUrl} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-white underline underline-offset-4">
                Terms
              </a>
            )}
          </div>
          {!removePoweredBy && (
            <span className="font-mono text-[11px] text-slate-500">
              Powered by{" "}
              <Link href="/white-label" className="text-slate-300 hover:text-[#FFE57F] underline underline-offset-4">
                Veyrai AI Technology Platform
              </Link>
            </span>
          )}
        </div>
      </footer>
    </div>
  );
};
