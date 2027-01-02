"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Video,
  Code,
  Layers,
  FileText,
  Plus,
  ArrowRight,
  TrendingUp,
  Award,
  History,
  Zap,
  Target,
  BookOpen,
  CreditCard,
  Sparkles,
  ShieldCheck,
  Play,
  Crown,
  ShieldAlert,
  Share2,
  Briefcase,
  Bookmark,
  Gift,
  ExternalLink,
  CheckCircle2,
  Cpu,
} from "lucide-react";
import { GithubIcon } from "@/components/ui/GithubIcon";
import { InterviewPaywallModal } from "@/components/billing/InterviewPaywallModal";
import { WidgetErrorBoundary } from "@/components/ui/ErrorRecovery";
import { DashboardWidgetsSkeleton } from "@/components/ui/loading";
import { FoundersLaunchOfferBanner } from "@/components/promotions/FoundersLaunchOfferBanner";
import { FoundingAccessBanner } from "@/components/promotions/FoundingAccessBanner";
import { FoundingAccessDashboardBadge } from "@/components/promotions/FoundingAccessDashboardBadge";
import { CompactTechnologyTrust } from "@/components/trust/CompactTechnologyTrust";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";
import { AIProviderStack } from "@/components/ai/AIProviderStack";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import { AIProviderInformationPanel } from "@/components/ai/AIProviderInformationPanel";
import { VeyraiIntelligenceSuitesPanel } from "@/components/intelligence/VeyraiIntelligenceSuitesPanel";

export default function DashboardPage() {
  const [profileData, setProfileData] = useState<any>(null);
  const [session, setSession] = useState<any>(null);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [entitlements, setEntitlements] = useState<any>(null);
  const [paymentOrders, setPaymentOrders] = useState<any[]>([]);
  const [careerData, setCareerData] = useState<{
    savedJobs: any[];
    applications: any[];
    recommendedJobs: any[];
  } | null>(null);
  const [referralInfo, setReferralInfo] = useState<any>(null);
  const [workforceEnabled, setWorkforceEnabled] = useState(false);
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadEntitlements = () => {
    fetch("/api/billing/entitlements")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setEntitlements(data);
      })
      .catch(() => {});

    fetch("/api/payments/history")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.orders) setPaymentOrders(data.orders);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadEntitlements();

    let cachedSession: any = null;
    try {
      const saved = localStorage.getItem("veyra_user");
      if (saved) cachedSession = JSON.parse(saved);
    } catch {}
    if (cachedSession) setSession(cachedSession);

    Promise.all([
      cachedSession ? Promise.resolve({ user: cachedSession }) : fetch("/api/auth/session").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/profile").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/interviews/list").then((r) => (r.ok ? r.json() : { interviews: [] })),
      fetch("/api/student/jobs").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/referrals/student").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/workforce/studio").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([sessionRes, profileRes, intRes, careerRes, refRes, wfRes]) => {
        if (sessionRes?.user) setSession(sessionRes.user);
        if (profileRes) setProfileData(profileRes);
        if (intRes?.interviews) setInterviews(intRes.interviews);
        if (careerRes) setCareerData(careerRes);
        if (refRes) setReferralInfo(refRes);
        if (wfRes?.flags?.aiWorkforceStudio) setWorkforceEnabled(true);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const profile = profileData?.profile || {};
  const claims = Array.isArray(profileData?.claims) ? profileData.claims : [];
  const resumes = Array.isArray(profileData?.resumes) ? profileData.resumes : [];
  const projects = Array.isArray(profileData?.projects) ? profileData.projects : [];
  const interviewsList = Array.isArray(interviews) ? interviews : [];
  const verifiedClaimsCount = claims.filter((c: any) => c?.status === "VERIFIED").length;
  const completedInterviews = interviewsList.filter((i: any) => i?.status === "COMPLETED").length;
  const activeInterviews = interviewsList.filter((i: any) => i?.status === "IN_PROGRESS" || i?.status === "SCHEDULED").length;
  const recentSession = interviewsList[0];
  const emailLower = typeof session?.email === "string" ? session.email.toLowerCase().trim() : "";
  const isFounder = emailLower === "dilip.madagari@gmail.com";
  const isFounderOrAdmin = session?.role === "ADMIN" || isFounder;

  if (loading) {
    return (
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12">
        <DashboardWidgetsSkeleton />
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      {/* Referral Welcome Celebration Banner */}
      {referralInfo?.receivedReward?.hasReceived && (entitlements?.freeRemaining ?? 1) > 0 && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-950 via-purple-950/60 to-slate-900 border border-indigo-500/40 p-6 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/30 border border-indigo-400/50 flex items-center justify-center text-indigo-300 shrink-0 shadow-lg shadow-indigo-600/30">
              <Gift className="w-6 h-6 animate-pulse" />
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-800 text-[11px] font-semibold text-emerald-300">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>Complimentary Welcome Offer Active</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Your first AI mock interview is FREE! (Invited by {referralInfo.receivedReward.referrerName})
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Your invitation reward has been credited. Master live coding, system design, and behavioral questions with sub-200ms voice dialogue.
              </p>
            </div>
          </div>
          <Link
            href="/interviews/new"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs transition shadow-xl shadow-emerald-500/25 whitespace-nowrap self-start md:self-auto"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start My Free Interview</span>
          </Link>
        </div>
      )}

      {/* Top Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-950 border border-indigo-800/80 text-[11px] font-mono text-indigo-300">
            <span>Candidate Knowledge Model Active</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {profile.targetRole || "Software Engineering"} Workspace
          </h1>
          <p className="text-xs text-slate-400">
            Seniority: <strong className="text-slate-200">{profile.experienceLevel || "Mid-Level"}</strong>{" "}
            • Persona: <strong className="text-slate-200">{profile.interviewerStyle || "PROFESSIONAL"}</strong>
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <AIProviderStack
              label="Veyrai AI Ecosystem"
              size="xs"
            />
            <FoundingAccessDashboardBadge />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/interviews/new"
            className={`flex items-center gap-2 px-5 py-2.5 text-white font-bold rounded-xl text-xs shadow-lg transition-all ${
              !entitlements
                ? "bg-indigo-600/80 hover:bg-indigo-600"
                : entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-600/25"
                : entitlements.canStartInterview && entitlements.freeRemaining > 0
                ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20"
                : entitlements.canStartInterview
                ? "bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/20"
                : "bg-amber-600 hover:bg-amber-500 shadow-amber-600/20"
            }`}
          >
            {entitlements?.statusCode === "FOUNDER_UNLIMITED" || entitlements?.accessType === "FOUNDER_UNLIMITED" ? (
              <Sparkles className="w-4 h-4 text-purple-200" />
            ) : entitlements?.canStartInterview && entitlements?.freeRemaining > 0 ? (
              <Play className="w-4 h-4 fill-white" />
            ) : !entitlements?.canStartInterview && entitlements ? (
              <Sparkles className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>
              {!entitlements
                ? "Start Interview"
                : entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                ? "Start Founder Demo Interview (Unlimited)"
                : entitlements.isDemoAccount && (entitlements.demoRemaining ?? entitlements.paidRemaining) > 0
                ? `Start Demo Interview (${entitlements.demoRemaining ?? entitlements.paidRemaining} Left)`
                : entitlements.isDemoAccount && (entitlements.demoRemaining ?? entitlements.paidRemaining) === 0
                ? "Demo Allowance Used (Unlock More)"
                : entitlements.activeSubscription && entitlements.activeSubscription.interviewsRemaining > 0
                ? `Start Interview (${entitlements.activeSubscription.interviewsRemaining} Left)`
                : entitlements.paidRemaining > 0
                ? `Start Interview (${entitlements.paidRemaining} Credit${entitlements.paidRemaining > 1 ? "s" : ""} Available)`
                : entitlements.canStartInterview && (entitlements.referralRemaining > 0 || entitlements.freeRemaining > 0)
                ? (entitlements.referralRemaining > 0 ? `Start AI Interview (${entitlements.referralRemaining} Free Credit${entitlements.referralRemaining > 1 ? "s" : ""})` : "Start 1 Free Interview")
                : "Unlock Interview"}
            </span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <WidgetErrorBoundary compact fallbackTitle="Metrics summary currently unavailable">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Completed</div>
            <div className="text-2xl font-bold text-white font-mono">{completedInterviews}</div>
            <div className="text-[10px] text-slate-500">Interviews finished</div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active</div>
            <div className="text-2xl font-bold text-indigo-400 font-mono">{activeInterviews}</div>
            <div className="text-[10px] text-slate-500">In progress or scheduled</div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Verified Skills</div>
            <div className="text-2xl font-bold text-emerald-400 font-mono">{verifiedClaimsCount}</div>
            <div className="text-[10px] text-slate-500">Evidence-backed abilities</div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Projects</div>
            <div className="text-2xl font-bold text-purple-400 font-mono">{projects.length}</div>
            <div className="text-[10px] text-slate-500">GitHub & project defenses</div>
          </div>
        </div>
      </WidgetErrorBoundary>

      {/* VEYRAI FOUNDING ACCESS — 8 MONTHS FREE + Founder's Launch Offer Spotlight */}
      <FoundingAccessBanner compact />
      <FoundersLaunchOfferBanner compact />

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Quick Actions + Recent Activity */}
        <div className="lg:col-span-2 space-y-6">
          {/* Founder & Admin Control Center */}
          {isFounderOrAdmin && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Founder & Admin Control Center</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-800 text-[10px] font-bold text-emerald-300">
                    Founder Authorized
                  </span>
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Link
                  href="/admin/jobs"
                  className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/90 to-slate-900 border border-emerald-850 hover:border-emerald-600 transition-all space-y-2 group shadow-xl shadow-emerald-950/40"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-emerald-900/80 text-emerald-300">
                        <Briefcase className="w-5 h-5 text-emerald-400" />
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                        Job Ecosystem
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-1 transition-transform" />
                  </div>
                  <div className="text-sm font-bold text-white">Veyrai Jobs Command Console</div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Publish jobs, moderate recruiter submissions, monitor outbound CTR, and resolve reported links.
                  </p>
                </Link>

                <Link
                  href="/admin/referrals"
                  className="p-5 rounded-2xl bg-gradient-to-br from-indigo-950/90 to-purple-950/70 border border-indigo-700 hover:border-indigo-500 transition-all space-y-2 group shadow-xl shadow-indigo-950/50"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-indigo-900/80 text-indigo-300">
                        <Share2 className="w-5 h-5 text-indigo-400" />
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">
                        Affiliates & Partners
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-indigo-400 group-hover:translate-x-1 transition-transform" />
                  </div>
                  <div className="text-sm font-bold text-white">Referral & Affiliate Tracking</div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Onboard creators, manage referral links, lifetime attribution, commissions, and payouts.
                  </p>
                </Link>

                <Link
                  href="/admin"
                  className="p-5 rounded-2xl bg-gradient-to-br from-purple-950/90 to-slate-900 border border-purple-800 hover:border-purple-600 transition-all space-y-2 group shadow-xl shadow-purple-950/50"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-purple-900/80 text-purple-300">
                        <ShieldAlert className="w-5 h-5 text-purple-400" />
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-400">
                        System Health
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-purple-400 group-hover:translate-x-1 transition-transform" />
                  </div>
                  <div className="text-sm font-bold text-white">System Observability & Metrics</div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Monitor provider latency, runtime execution, fraud appeals, and infrastructure health.
                  </p>
                </Link>
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Quick Actions</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/interviews/new"
                className="p-5 rounded-2xl bg-indigo-950/40 border border-indigo-800/60 hover:border-indigo-600 transition-colors space-y-2 group"
              >
                <div className="flex items-center justify-between">
                  <Video className="w-5 h-5 text-indigo-400" />
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                </div>
                <div className="text-xs font-bold text-slate-100">Start New Interview</div>
                <p className="text-[11px] text-slate-400">
                  Configure role, resume, and GitHub. Launch an adaptive AI interview session.
                </p>
              </Link>

              <Link
                href="/sessions"
                className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors space-y-2 group"
              >
                <div className="flex items-center justify-between">
                  <History className="w-5 h-5 text-slate-400" />
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                </div>
                <div className="text-xs font-bold text-slate-200">View All Sessions</div>
                <p className="text-[11px] text-slate-400">
                  Browse your complete interview history, review transcripts, and view scorecards.
                </p>
              </Link>
            </div>
          </div>

          {/* Practice Arenas */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Target className="w-4 h-4 text-purple-400" />
              <span>Practice Arenas</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/coding"
                className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors space-y-2 group"
              >
                <div className="flex items-center justify-between">
                  <Code className="w-5 h-5 text-indigo-400" />
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                </div>
                <div className="text-xs font-bold text-slate-200">Live Coding Sandbox</div>
                <p className="text-[11px] text-slate-400">
                  Python, JS, TypeScript, Go — real code execution with Piston runtime.
                </p>
              </Link>

              <Link
                href="/system-design"
                className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors space-y-2 group"
              >
                <div className="flex items-center justify-between">
                  <Layers className="w-5 h-5 text-purple-400" />
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                </div>
                <div className="text-xs font-bold text-slate-200">System Design Whiteboard</div>
                <p className="text-[11px] text-slate-400">
                  Draw multi-tier microservices and test resilience under 10x traffic bursts.
                </p>
              </Link>

              <Link
                href="/resume-intelligence"
                className="p-5 rounded-2xl sm:col-span-2 bg-slate-900/60 border border-amber-500/25 hover:border-[#FFE57F]/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-[#FFE57F]" />
                    <span className="text-xs font-bold text-white">Resume Intelligence</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    ATS analysis, role matching &amp; AI career guidance — upload PDF/DOCX, compare JDs, and practice with the Voice Advisor.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFE57F]/15 text-[#FFE57F] text-xs font-bold shrink-0 group-hover:bg-[#FFE57F] group-hover:text-slate-950 transition-colors">
                  <span>Analyze Your Resume</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>

              {workforceEnabled && (
                <Link
                  href="/workforce-studio"
                  className="p-5 rounded-2xl sm:col-span-2 bg-[#080C18] border border-[#635BEE]/35 hover:border-[#48D6A8]/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-5 h-5 text-[#48D6A8]" />
                      <span className="text-xs font-bold text-white">AI Workforce Studio</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#635BEE]/20 text-[#B4A8FF] text-[10px] font-bold uppercase tracking-wider">
                        FORK 2.0 + BOUNDARY
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Build multi-agent AI workflows, run synthetic workplace simulations, test governance boundaries, and audit Branch A vs B interventions.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#635BEE]/20 text-[#B4A8FF] text-xs font-bold shrink-0 group-hover:bg-[#635BEE] group-hover:text-white transition-colors">
                    <span>Open Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              )}

              <Link
                href="/delta"
                className="p-5 rounded-2xl sm:col-span-2 bg-slate-900/60 border border-indigo-500/25 hover:border-indigo-400/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-indigo-400" />
                    <span className="text-xs font-bold text-white">Skill Passport &amp; DELTA</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-[10px] font-semibold text-indigo-200">NEW</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Verify skills once. Assess what is missing. Reduce unnecessary repeated interviews with your portable Skill Passport.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/15 text-indigo-200 text-xs font-bold shrink-0 group-hover:bg-indigo-500 group-hover:text-white transition-colors">
                  <span>Open Skill Passport</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </div>

          {/* Recent Session Peek */}
          {recentSession && (
            <WidgetErrorBoundary fallbackTitle="Recent session details unavailable">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-400" />
                  <span>Most Recent Session</span>
                </h2>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-100 truncate">{recentSession.role}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        recentSession.status === "COMPLETED" ? "bg-emerald-950 text-emerald-400" :
                        recentSession.status === "IN_PROGRESS" ? "bg-indigo-950 text-indigo-400" :
                        "bg-amber-950 text-amber-400"
                      }`}>
                        {recentSession.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {recentSession.interviewType} • {recentSession.durationMinutes} min •{" "}
                      {new Date(recentSession.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {recentSession.status === "COMPLETED" ? (
                      <Link
                        href={`/interviews/${recentSession.id}/report`}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold"
                      >
                        View Report
                      </Link>
                    ) : (
                      <Link
                        href={`/interviews/${recentSession.id}/live`}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold"
                      >
                        Resume
                      </Link>
                    )}
                  </div>
                </div>
                <Link href="/sessions" className="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1">
                  <span>View all {interviews.length} sessions</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </WidgetErrorBoundary>
          )}

          {/* Student Career Ecosystem: Job Tracker & Saved Jobs */}
          <WidgetErrorBoundary fallbackTitle="Career & job applications unavailable">
            <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                <span>My Career & Job Applications</span>
              </h2>
              <Link
                href="/jobs"
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition"
              >
                <span>Browse Jobs</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {/* Applications Tracker Card */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Application Tracker</h3>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
                    {careerData?.applications?.length ?? 0}
                  </span>
                </div>
                <Link href="/jobs" className="text-[11px] text-indigo-400 hover:underline">
                  Find Opportunities
                </Link>
              </div>

              {!careerData?.applications || careerData.applications.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 text-center space-y-2">
                  <p className="text-xs text-slate-400">
                    You haven&apos;t tracked any applications yet. Browse verified fresher and internship openings to get started.
                  </p>
                  <Link
                    href="/jobs"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600/20 text-indigo-300 hover:bg-indigo-600/30 text-xs font-semibold transition"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Explore Verified Tech Jobs</span>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {careerData.applications.map((app: any) => {
                    const job = app.job || app;
                    const jobTitle = job?.title || "Job Application";
                    const companyName = job?.company?.name || "Company";
                    const jobSlug = job?.slug || "";

                    return (
                      <div
                        key={app.id}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-white truncate">{jobTitle}</div>
                          <div className="text-[11px] text-indigo-400 flex items-center gap-1.5">
                            <span>{companyName}</span>
                            <span>•</span>
                            <span className="text-slate-500 font-mono">
                              Applied {new Date(app.appliedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              app.status === "OFFER"
                                ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                : app.status === "INTERVIEW_SCHEDULED"
                                ? "bg-indigo-950 text-indigo-300 border border-indigo-700"
                                : app.status === "REJECTED"
                                ? "bg-rose-950 text-rose-400 border border-rose-800"
                                : "bg-amber-950/80 text-amber-300 border border-amber-800/80"
                            }`}
                          >
                            {app.status?.replace(/_/g, " ") || "APPLIED"}
                          </span>
                          {jobSlug && (
                            <Link
                              href={`/jobs/${jobSlug}`}
                              className="p-1.5 rounded-lg bg-slate-850 hover:bg-slate-700 text-slate-300 transition"
                              title="View Job"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Saved Jobs Card */}
            {careerData?.savedJobs && careerData.savedJobs.length > 0 && (
              <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">Bookmarked Jobs</h3>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
                      {careerData.savedJobs.length}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {careerData.savedJobs.map((saved: any) => {
                    const job = saved.job || saved;
                    const jobTitle = job?.title || "Bookmarked Opportunity";
                    const companyName = job?.company?.name || "Company";
                    const location = job?.location || "India";
                    const workMode = job?.workMode || "ONSITE";
                    const jobSlug = job?.slug || "";

                    return (
                      <div
                        key={saved.id || job?.id || Math.random().toString()}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-white truncate">{jobTitle}</div>
                          <div className="text-[11px] text-slate-400">
                            {companyName} • {location} ({workMode})
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Link
                            href={`/interviews/new?role=${encodeURIComponent(jobTitle)}&company=${encodeURIComponent(companyName)}&jobSlug=${encodeURIComponent(jobSlug)}`}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition"
                          >
                            Prepare with AI
                          </Link>
                          {jobSlug && (
                            <Link
                              href={`/jobs/${jobSlug}`}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition"
                            >
                              View
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Refer & Earn Student Program Banner */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-indigo-950/70 via-slate-900 to-purple-950/60 border border-indigo-800/80 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-indigo-900/80 text-indigo-300">
                    <Gift className="w-4 h-4 text-indigo-400" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">
                    Student Referral Program
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-800 text-[10px] font-bold text-emerald-300">
                  Free Interviews
                </span>
              </div>

              <div className="text-sm font-bold text-white">Invite a Friend. Both Get a Free AI Interview!</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Share your personal referral link with classmates. When they sign up, both of you unlock 1 complete adaptive technical mock interview instantly.
              </p>

              <div className="pt-1">
                <Link
                  href="/refer-and-earn"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/20"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>Get My Referral Link</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
            </div>
          </WidgetErrorBoundary>
        </div>

        {/* Right Col: Knowledge Model & Entitlements */}
        <div className="space-y-6">
          <WidgetErrorBoundary fallbackTitle="Account status & perks unavailable">
          {/* Interview Access & Credits Card */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-400" />
                <span>Interview Access & Credits</span>
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1.5 ${
                  !entitlements
                    ? "bg-slate-800/80 text-slate-400 border-slate-700"
                    : entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                    ? "bg-purple-950/70 text-purple-200 border-purple-700"
                    : entitlements.canStartInterview && entitlements.freeRemaining > 0
                    ? "bg-emerald-950/60 text-emerald-300 border-emerald-800"
                    : entitlements.activeSubscription && entitlements.activeSubscription.interviewsRemaining > 0
                    ? "bg-indigo-950/60 text-indigo-300 border-indigo-800"
                    : entitlements.paidRemaining > 0
                    ? "bg-indigo-950/60 text-indigo-300 border-indigo-800"
                    : "bg-amber-950/60 text-amber-300 border-amber-800"
                }`}
              >
                {!entitlements ? (
                  <span>Checking Access...</span>
                ) : entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED" ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
                    <span>Founder Demo Access</span>
                  </>
                ) : entitlements.isDemoAccount ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    <span>Lifetime Demo Account</span>
                  </>
                ) : entitlements.canStartInterview && entitlements.freeRemaining > 0 ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Free Trial Active</span>
                  </>
                ) : entitlements.activeSubscription && entitlements.activeSubscription.interviewsRemaining > 0 ? (
                  <span>Subscription Active</span>
                ) : entitlements.paidRemaining > 0 ? (
                  <span>Paid Credits Ready</span>
                ) : entitlements.isDeviceLimit || entitlements.deviceTrialAlreadyUsed || entitlements.statusCode === "DEVICE_TRIAL_ALREADY_USED" ? (
                  <span>Device Trial Limit Reached</span>
                ) : (
                  <span>Free Trial Limit Reached</span>
                )}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                  {entitlements?.statusCode === "FOUNDER_UNLIMITED" || entitlements?.accessType === "FOUNDER_UNLIMITED" ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      <span>Founder Demonstration Allowance</span>
                    </>
                  ) : entitlements?.isDemoAccount ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Lifetime Demo Allowance</span>
                    </>
                  ) : entitlements?.activeSubscription ? (
                    <>
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      <span>Subscription Allowance</span>
                    </>
                  ) : entitlements?.paidRemaining > 0 ? (
                    <>
                      <Zap className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Purchased Credits</span>
                    </>
                  ) : entitlements?.freeRemaining > 0 ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Available Free Session</span>
                    </>
                  ) : (
                    <span>Available Sessions</span>
                  )}
                </span>
                <span className="text-2xl font-mono font-bold text-white">
                  {!entitlements ? (
                    <span className="text-slate-500 text-sm font-sans animate-pulse">Loading...</span>
                  ) : entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED" ? (
                    <span className="text-purple-400">
                      Unlimited{" "}
                      <span className="text-xs font-sans text-slate-400 font-normal">
                        (Creator Access)
                      </span>
                    </span>
                  ) : entitlements.isDemoAccount ? (
                    <span className="text-cyan-400">
                      {entitlements.demoRemaining ?? entitlements.paidRemaining}{" "}
                      <span className="text-xs font-sans text-slate-400 font-normal">
                        / 3 Lifetime
                      </span>
                    </span>
                  ) : entitlements.activeSubscription ? (
                    <span className="text-indigo-400">
                      {entitlements.activeSubscription.interviewsRemaining}{" "}
                      <span className="text-xs font-sans text-slate-400 font-normal">
                        / {entitlements.activeSubscription.interviewsIncluded} {entitlements.activeSubscription.plan}
                      </span>
                    </span>
                  ) : entitlements.paidRemaining > 0 ? (
                    <span className="text-indigo-400">
                      {entitlements.paidRemaining}{" "}
                      <span className="text-xs font-sans text-slate-400 font-normal">
                        credit{entitlements.paidRemaining > 1 ? "s" : ""}
                      </span>
                    </span>
                  ) : entitlements.freeRemaining > 0 ? (
                    <span className="text-emerald-400">
                      {entitlements.freeRemaining}{" "}
                      <span className="text-xs font-sans text-slate-400 font-normal">/ 1 free</span>
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      0 <span className="text-xs font-sans text-slate-500 font-normal">available</span>
                    </span>
                  )}
                </span>
              </div>

              <div className="space-y-1.5 text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                {entitlements?.activeSubscription ? (
                  <>
                    <div className="flex justify-between items-center">
                      <span>Active Plan:</span>
                      <span className="font-semibold text-indigo-300">
                        {entitlements.activeSubscription.plan} ({entitlements.activeSubscription.interval})
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span>Allowance:</span>
                      <span className="font-mono font-semibold text-emerald-300">
                        {entitlements.activeSubscription.interviewsRemaining} of {entitlements.activeSubscription.interviewsIncluded} left
                      </span>
                    </div>
                    {entitlements.paidRemaining > 0 && (
                      <div className="flex justify-between items-center pt-1 border-t border-slate-800/50">
                        <span>Purchased One-Time Credits:</span>
                        <span className="font-mono font-semibold text-indigo-300">
                          {entitlements.paidRemaining} available
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-center">
                      <span>Purchased Credits:</span>
                      <span className={`font-mono font-semibold ${entitlements?.paidRemaining > 0 ? "text-indigo-300" : "text-slate-400"}`}>
                        {entitlements ? `${entitlements.paidRemaining} available` : "..."}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span>Free Calibration:</span>
                      <span className={`font-mono font-semibold ${entitlements?.freeRemaining > 0 ? "text-emerald-300" : "text-slate-400"}`}>
                        {entitlements ? `${entitlements.freeRemaining} / 1 remaining` : "..."}
                      </span>
                    </div>
                    {entitlements?.referralRemaining > 0 && (
                      <div className="flex justify-between items-center text-indigo-300">
                        <span>Referral Credits:</span>
                        <span className="font-mono font-semibold text-emerald-400">
                          {entitlements.referralRemaining} Free Available
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span>Tier Status:</span>
                      <span className={`${entitlements?.paidRemaining > 0 ? "text-indigo-400" : entitlements?.referralRemaining > 0 ? "text-emerald-400" : entitlements?.freeRemaining > 0 ? "text-emerald-400" : "text-amber-400"} font-semibold`}>
                        {entitlements?.paidRemaining > 0
                          ? "Paid Credits Active"
                          : entitlements?.referralRemaining > 0
                          ? `${entitlements.referralRemaining} Referral Free Active`
                          : entitlements?.freeRemaining > 0
                          ? "1 Free Session Active"
                          : "Free Trial Tier"}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* ACTION BUTTON: High-Trust Priority Flow */}
            {!entitlements ? (
              <div className="space-y-2">
                <div className="w-full py-2.5 px-3 rounded-xl bg-slate-800 text-slate-400 text-xs font-bold flex items-center justify-center gap-2 animate-pulse">
                  <span>Checking Interview Access...</span>
                </div>
              </div>
            ) : entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED" ? (
              // CASE 0: Founder & Co-Founder Demonstration Access
              <div className="space-y-2">
                <Link
                  href="/interviews/new"
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-purple-600/25 transition-all hover:scale-[1.02]"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Start Founder Demo Interview (Unlimited)</span>
                </Link>
                <p className="text-[10px] text-center text-purple-300/80">
                  Founder Privileges Active • Zero Credit Consumption • Unlimited Live Demos
                </p>
              </div>
            ) : entitlements.activeSubscription && entitlements.activeSubscription.interviewsRemaining > 0 ? (
              // CASE 1: Active Subscription with allowance
              <div className="space-y-2">
                <Link
                  href="/interviews/new"
                  className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 transition-all hover:scale-[1.02]"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Start Interview ({entitlements.activeSubscription.interviewsRemaining} Left)</span>
                </Link>
                <p className="text-[10px] text-center text-slate-400">
                  {entitlements.activeSubscription.plan} Plan Active • Full Diagnostic Evaluation
                </p>
              </div>
            ) : entitlements.paidRemaining > 0 ? (
              // CASE 2: Purchased credits available
              <div className="space-y-2">
                <Link
                  href="/interviews/new"
                  className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 transition-all hover:scale-[1.02]"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Start Interview ({entitlements.paidRemaining} Credit{entitlements.paidRemaining > 1 ? "s" : ""} Available)</span>
                </Link>
                <p className="text-[10px] text-center text-slate-400">
                  Purchased One-Time Credits • Full Sandbox & Evaluation
                </p>
              </div>
            ) : entitlements.canStartInterview && (entitlements.referralRemaining > 0 || entitlements.freeRemaining > 0) ? (
              // CASE 3: Free calibration or Earned Referral Credit active
              <div className="space-y-2">
                <Link
                  href="/interviews/new"
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition-all hover:scale-[1.02]"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>
                    {entitlements.referralRemaining > 0
                      ? `Start AI Interview (${entitlements.referralRemaining} Free Credit${entitlements.referralRemaining > 1 ? "s" : ""})`
                      : "Start Free Interview"}
                  </span>
                </Link>
                <p className="text-[10px] text-center text-slate-400 flex items-center justify-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {entitlements.referralRemaining > 0
                      ? "Refer & Earn Complimentary Credit Available"
                      : "100% Free Lifetime Calibration • No Card Needed"}
                  </span>
                </p>
              </div>
            ) : (
              // CASE 4: Quota exhausted or Device trial used -> Unlock Interview
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setIsPaywallOpen(true)}
                  className="w-full py-2.5 px-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer hover:scale-[1.02] bg-amber-600 hover:bg-amber-500 shadow-amber-600/25"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Unlock Interview</span>
                </button>
                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                  <span>
                    {entitlements.isDeviceLimit || entitlements.deviceTrialAlreadyUsed || entitlements.statusCode === "DEVICE_TRIAL_ALREADY_USED"
                      ? "Device trial limit reached"
                      : "Free interview limit reached"}
                  </span>
                  <Link href="/pricing" className="text-indigo-400 hover:underline">View All Plans</Link>
                </div>
              </div>
            )}
          </div>

          {/* Recent Orders / Purchase History Card */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-400" />
                <span>Purchase History</span>
              </h3>
              {entitlements?.statusCode === "FOUNDER_UNLIMITED" || entitlements?.accessType === "FOUNDER_UNLIMITED" ? (
                <span className="text-[10px] text-purple-400 font-semibold px-2 py-0.5 rounded bg-purple-950/60 border border-purple-800/60">
                  Founder Account
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPaywallOpen(true)}
                  className="text-[11px] text-indigo-400 hover:underline cursor-pointer"
                >
                  Buy Credits
                </button>
              )}
            </div>

            {entitlements?.statusCode === "FOUNDER_UNLIMITED" || entitlements?.accessType === "FOUNDER_UNLIMITED" ? (
              <div className="p-3.5 rounded-2xl bg-purple-950/20 border border-purple-900/40 text-center space-y-1.5">
                <p className="text-xs text-purple-300 font-medium">
                  Demonstration Account Exemption Active
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Your founder account has unrestricted access to all interview modes with zero credit consumption.
                </p>
              </div>
            ) : paymentOrders.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-850 text-center space-y-2">
                <p className="text-xs text-slate-400">
                  No purchases yet. Start with your 1 free interview or purchase one-time credit packs.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsPaywallOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600/20 text-indigo-300 hover:bg-indigo-600/30 text-xs font-semibold transition cursor-pointer"
                  >
                    View One-Time Packs (From ₹100)
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {paymentOrders.slice(0, 5).map((order) => {
                  const isPaid = order.status === "PAID";
                  const productName =
                    order.productId === "pack" || order.amount === 30000
                      ? "Interview Pack (4 credits)"
                      : order.productId === "single" || order.amount === 10000
                      ? "Single Interview (1 credit)"
                      : order.purpose.startsWith("SUBSCRIPTION")
                      ? order.purpose.replace("SUBSCRIPTION_", "")
                      : "Interview Credit";

                  return (
                    <div
                      key={order.id}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-850 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-white">{productName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {new Date(order.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </div>
                      <div className="text-right space-y-0.5">
                        <div className="font-mono font-bold text-slate-200">
                          ₹{(order.amount / 100).toLocaleString()}
                        </div>
                        <span
                          className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                            isPaid
                              ? "bg-emerald-500/20 text-emerald-400"
                              : order.status === "REFUNDED"
                              ? "bg-amber-500/20 text-amber-400"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-400" />
                <span>Candidate Knowledge Model</span>
              </h3>
              <Link href="/profile" className="text-[11px] text-indigo-400 hover:underline">Manage</Link>
            </div>

            {claims.length === 0 ? (
              <div className="text-xs text-slate-400 italic py-2">
                Upload a resume or connect a GitHub repository to populate your skills model.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {claims.slice(0, 6).map((c: any) => (
                  <div key={c.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 text-[11px] space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="uppercase font-mono">{c.source}</span>
                      <span className={c.status === "VERIFIED" ? "text-emerald-400 font-bold" : "text-amber-400"}>
                        {c.status}
                      </span>
                    </div>
                    <div className="text-slate-200 line-clamp-2">{c.claimText}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
              <Link href="/resumes" className="text-slate-400 hover:text-slate-200 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                <span>{resumes.length} Resumes</span>
              </Link>
              <Link href="/projects" className="text-slate-400 hover:text-slate-200 flex items-center gap-1">
                <GithubIcon className="w-3.5 h-3.5 text-purple-400" />
                <span>{projects.length} Repos</span>
              </Link>
            </div>
          </div>

          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-400" />
              <span>Interview Goals</span>
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {profile.interviewGoals ||
                "Practice architectural trade-offs, code execution, and quantitative benchmarking."}
            </p>
            <Link href="/profile" className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
              <BookOpen className="w-3 h-3" />
              <span>Update Goals & Profile</span>
            </Link>
          </div>
            <AIModelToolbar
              context="dashboard"
              title="AI Technology Ecosystem"
              brandingOnly
              showCaption={false}
            />
            <AIProviderInformationPanel
              expandable={true}
              defaultExpanded={false}
              includePlanned={true}
              title="AI Technology Ecosystem"
            />
            <CompactTechnologyTrust variant="card" showStartupBadge={false} />
            <StartupProgramSupporters variant="card" theme="dark" />
          </WidgetErrorBoundary>
        </div>
      </div>

      <div className="mt-6">
        <VeyraiIntelligenceSuitesPanel contextLabel="Student Capability Studio" compact />
      </div>

      <InterviewPaywallModal
        isOpen={isPaywallOpen && !(isFounder || entitlements?.statusCode === "FOUNDER_UNLIMITED" || entitlements?.accessType === "FOUNDER_UNLIMITED")}
        onClose={() => setIsPaywallOpen(false)}
        isDeviceLimit={!isFounder && Boolean(entitlements?.deviceTrialAlreadyUsed || entitlements?.isDeviceLimit || entitlements?.statusCode === "DEVICE_TRIAL_ALREADY_USED")}
        onSuccess={() => {
          setIsPaywallOpen(false);
          loadEntitlements();
        }}
      />
    </div>
  );
}
