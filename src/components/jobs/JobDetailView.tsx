"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Building2,
  MapPin,
  Briefcase,
  Clock,
  Calendar,
  Bookmark,
  ExternalLink,
  Sparkles,
  Share2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Check,
  Award,
  Layers,
  GraduationCap,
  Users,
  Bell,
  Info,
  Lock,
  ShieldCheck,
  XCircle,
  Mail,
  Copy,
} from "lucide-react";
import { AiJobPrepModal } from "./AiJobPrepModal";
import { AuthActionModal } from "./AuthActionModal";
import { ReportJobModal } from "./ReportJobModal";
import { CompanyLogo } from "./CompanyLogo";
import { RequestReferralPassModal } from "./RequestReferralPassModal";
import { useToast } from "@/components/ui/loading";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  formatJobDate,
  formatJobExperience,
  formatJobEmploymentType,
  formatJobWorkMode,
  isValidExternalUrl,
} from "@/lib/data/jobFormatters";
import {
  parseJobSections,
  getJobSectionIcon,
  JobSectionConfig,
} from "@/lib/data/jobSections";

export interface JobDetailViewProps {
  initialData: {
    job: any;
    relatedJobs: any[];
    isSaved: boolean;
    applicationStatus: string | null;
  };
  isAuthenticated?: boolean;
}

export function JobDetailView({ initialData, isAuthenticated = false }: JobDetailViewProps) {
  const router = useRouter();
  const { job, relatedJobs } = initialData;
  const { success: toastSuccess, info: toastInfo } = useToast();
  const [liveUnavailable, setLiveUnavailable] = useState(false);
  const [isSaved, setIsSaved] = useState(initialData.isSaved);
  const [appStatus, setAppStatus] = useState<string | null>(initialData.applicationStatus);
  const [isPrepOpen, setIsPrepOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; title?: string; desc?: string; returnUrl?: string }>({
    open: false,
  });
  const [copied, setCopied] = useState(false);
  const [markingApplied, setMarkingApplied] = useState(false);
  const [isPassModalOpen, setIsPassModalOpen] = useState(false);
  const [passData, setPassData] = useState<{
    loaded: boolean;
    isEligible: boolean;
    isLaunchOffer?: boolean;
    campaignName?: string;
    badgeText?: string;
    reason: string;
    userMessage: string;
    existingRequest: any | null;
    referralNote: string | null;
  }>({
    loaded: false,
    isEligible: true,
    isLaunchOffer: true,
    campaignName: "VEYRAI FOUNDER'S LAUNCH OFFER",
    badgeText: "100% FREE — LAUNCH OFFER",
    reason: "LAUNCH_OFFER_ACTIVE",
    userMessage: "Special launch benefit: Access this eligible referral opportunity without paying a referral access fee.",
    existingRequest: null,
    referralNote: null,
  });

  React.useEffect(() => {
    trackAnalyticsEvent("job_viewed", { job_slug: job.slug }, job.slug);
  }, [job.slug]);

  React.useEffect(() => {
    // Only query personal referral eligibility/notes when authenticated; guests already have default launch-offer state
    if (!job.hasReferral || !isAuthenticated) return;
    let isMounted = true;
    fetch(`/api/jobs/${job.slug}/referral-pass`)
      .then((r) => r.json())
      .then((data) => {
        if (!isMounted) return;
        setPassData({
          loaded: true,
          isEligible: Boolean(data.isEligible),
          isLaunchOffer: Boolean(data.isLaunchOffer ?? (data.reason === "LAUNCH_OFFER_ACTIVE")),
          campaignName: data.campaignName || "VEYRAI FOUNDER'S LAUNCH OFFER",
          badgeText: data.badgeText || "100% FREE — LAUNCH OFFER",
          reason: data.reason || "NO_PAID_PURCHASE",
          userMessage: data.userMessage || "",
          existingRequest: data.existingRequest || null,
          referralNote: data.referralNote || null,
        });
      })
      .catch(() => {
        if (!isMounted) return;
        setPassData((prev) => ({ ...prev, loaded: true }));
      });

    return () => {
      isMounted = false;
    };
  }, [job.hasReferral, job.slug, isAuthenticated]);

  // Qualified human view tracking: page visible >= 2 seconds, deduplicated
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: NodeJS.Timeout | null = null;
    let dispatched = false;

    const getOrCreateVisitorId = () => {
      try {
        let vid = localStorage.getItem("veyra_vid");
        if (!vid) {
          vid = "vid_" + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
          localStorage.setItem("veyra_vid", vid);
        }
        return vid;
      } catch (e) {
        return null;
      }
    };

    const recordQualifiedView = () => {
      if (dispatched) return;
      dispatched = true;
      try {
        const visitorId = getOrCreateVisitorId();
        fetch(`/api/jobs/${job.slug}/view`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId, durationMs: 2000 }),
          keepalive: true,
        }).catch(() => {});
      } catch (e) {}
    };

    if (document.visibilityState === "visible") {
      timer = setTimeout(recordQualifiedView, 2000);
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !dispatched) {
        if (!timer) {
          timer = setTimeout(recordQualifiedView, 2000);
        }
      } else if (document.visibilityState === "hidden") {
        if (timer && !dispatched) {
          clearTimeout(timer);
          timer = null;
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [job.slug]);

  const sections = parseJobSections(job);

  const handleSaveToggle = async () => {
    if (!isAuthenticated) {
      setAuthModal({
        open: true,
        title: "Save Job to Your Career Dashboard",
        desc: "Create or log in to your Veyrai account to bookmark this opportunity and track it alongside your interview prep.",
        returnUrl: `/jobs/${job.slug}`,
      });
      return;
    }

    try {
      const res = await fetch(`/api/jobs/${job.slug}/save`, { method: "POST" });
      if (res.status === 404) {
        setLiveUnavailable(true);
        router.refresh();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setIsSaved(data.saved);
        toastSuccess(
          data.saved ? "Opportunity saved to your dashboard!" : "Opportunity removed from saved list."
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  const isPaused = String(job.status || "").toUpperCase() === "PAUSED";
  const isClosed =
    ["CLOSED", "ARCHIVED", "EXPIRED"].includes(String(job.status || "").toUpperCase()) ||
    Boolean(job.applicationDeadline && new Date(job.applicationDeadline) < new Date());
  const isAcceptingApplications = !isPaused && !isClosed && !liveUnavailable;

  const hasValidApplyUrl = isAcceptingApplications && isValidExternalUrl(job.applicationUrl);
  const isReferralOnly = isAcceptingApplications && (job.applicationType === "REFERRAL_ONLY" || (!hasValidApplyUrl && !job.applicationEmail && job.hasReferral));
  const isEmailApply = isAcceptingApplications && (job.applicationType === "EMAIL" || Boolean(job.applicationEmail && !hasValidApplyUrl));
  const employmentInfo = formatJobEmploymentType(job.employmentType);
  const formattedExperience = formatJobExperience(job);

  const parsedCategories: Array<{ id: string; name: string; slug: string }> = React.useMemo(() => {
    if (job.categories) {
      try {
        const parsed = typeof job.categories === "string" ? JSON.parse(job.categories) : job.categories;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return job.category ? [job.category] : [];
  }, [job.categories, job.category]);

  const handleApplyClick = () => {
    toastInfo("Redirecting to employer career portal...");
    // Record outbound click metric
    try {
      fetch(`/api/jobs/${job.slug}/click`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  };

  const handleExternalApply = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!isAuthenticated) {
      setAuthModal({
        open: true,
        title: "Your Next Opportunity Starts Here.",
        desc: "Sign in to Veyrai to apply for this opportunity, access exclusive referrals, and take the next step in your career.",
        returnUrl: `/jobs/${job.slug}?autoAction=apply_external`,
      });
      return;
    }
    handleApplyClick();
    if (job.applicationUrl && isValidExternalUrl(job.applicationUrl)) {
      window.open(job.applicationUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleEmailApply = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!isAuthenticated) {
      setAuthModal({
        open: true,
        title: "Your Next Opportunity Starts Here.",
        desc: "Sign in to Veyrai to apply for this opportunity, access exclusive referrals, and take the next step in your career.",
        returnUrl: `/jobs/${job.slug}?autoAction=apply_email`,
      });
      return;
    }
    handleApplyClick();
    if (job.applicationEmail) {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(job.applicationEmail).catch(() => {});
      }
      toastSuccess("Application email opened & copied to clipboard!");
      window.location.href = `mailto:${job.applicationEmail}?subject=${encodeURIComponent(
        `Application for ${job.title} - [Veyrai Candidate]`
      )}`;
    }
  };

  const handleReferralPassClick = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!isAuthenticated) {
      setAuthModal({
        open: true,
        title: "Your Next Opportunity Starts Here.",
        desc: "Sign in to Veyrai to apply for this opportunity, access exclusive referrals, and take the next step in your career.",
        returnUrl: `/jobs/${job.slug}?autoAction=request_referral`,
      });
      return;
    }
    setIsPassModalOpen(true);
  };

  // Resume Action Post-Login automatically without requiring candidate to click again
  React.useEffect(() => {
    if (!isAuthenticated || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const autoAction = params.get("autoAction");
    if (!autoAction) return;

    // Clean URL query parameter so subsequent page refreshes do not re-trigger
    const newUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, "", newUrl);

    if (autoAction === "apply_external") {
      toastSuccess("Welcome back! Resuming your application.");
      handleApplyClick();
      if (job.applicationUrl && isValidExternalUrl(job.applicationUrl)) {
        window.open(job.applicationUrl, "_blank", "noopener,noreferrer");
      }
    } else if (autoAction === "apply_email") {
      toastSuccess("Welcome back! Resuming your email application.");
      handleApplyClick();
      if (job.applicationEmail) {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(job.applicationEmail).catch(() => {});
        }
        window.location.href = `mailto:${job.applicationEmail}?subject=${encodeURIComponent(
          `Application for ${job.title} - [Veyrai Candidate]`
        )}`;
      }
    } else if (autoAction === "request_referral") {
      toastSuccess("Welcome back! Opening your referral pass request.");
      setIsPassModalOpen(true);
    }
  }, [isAuthenticated, job]);

  const handleMarkAsApplied = async () => {
    if (!isAuthenticated) {
      setAuthModal({
        open: true,
        title: "Track Application Status",
        desc: "Sign in to track this job application in your personal student dashboard from Applied through to Interview Scheduled.",
        returnUrl: `/jobs/${job.slug}`,
      });
      return;
    }

    setMarkingApplied(true);
    try {
      const res = await fetch(`/api/jobs/${job.slug}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "APPLIED" }),
      });
      if (res.status === 404) {
        setLiveUnavailable(true);
        router.refresh();
        return;
      }
      if (res.ok) {
        setAppStatus("APPLIED");
        toastSuccess("Application status recorded in student tracker.");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setMarkingApplied(false);
    }
  };

  const handleShare = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopied(true);
      toastSuccess("Link copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-16 space-y-8">
      {/* Back Link Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/jobs" className="hover:text-white flex items-center gap-1 transition-colors">
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>All Jobs</span>
        </Link>
        <span>/</span>
        <Link href={`/jobs/category/${job.category?.slug}`} className="hover:text-white transition-colors">
          {job.category?.name || "Category"}
        </Link>
        <span>/</span>
        <span className="text-slate-300 truncate max-w-xs">{job.title}</span>
      </div>

      {/* Main Job Hero Header */}
      <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          {/* Company & Role Info */}
          <div className="flex items-start gap-4 sm:gap-5">
            <Link
              href={`/jobs/company/${job.company.slug}`}
              className="shrink-0 hover:opacity-90 transition-opacity"
            >
              <CompanyLogo company={job.company} background={job.logoBackground} size="lg" priority />
            </Link>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Link
                  href={`/jobs/company/${job.company.slug}`}
                  className="text-sm font-bold text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
                >
                  <span>{job.company.name}</span>
                  {job.company.verified && (
                    <span title="Verified Employer" className="inline-flex items-center">
                      <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                    </span>
                  )}
                </Link>
                {job.featured && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold uppercase tracking-wider">
                    Featured
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-tight break-words">
                {job.title}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-1">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{job.location}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Posted {formatJobDate(job.createdAt)}</span>
                </span>
                {job.applicationDeadline && (
                  <span className="flex items-center gap-1 text-amber-400">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Deadline: {formatJobDate(job.applicationDeadline)}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Top Quick Actions (Save & Share) */}
          <div className="flex items-center gap-2 self-start">
            <button
              onClick={handleShare}
              className="px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{copied ? "Copied Link!" : "Share"}</span>
            </button>
            <button
              onClick={handleSaveToggle}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isSaved
                  ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                  : "bg-slate-900 text-slate-300 border-white/10 hover:text-white"
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-amber-400 text-amber-400" : ""}`} />
              <span>{isSaved ? "Saved" : "Save Job"}</span>
            </button>
          </div>
        </div>

        {/* Badges Strip */}
        <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-white/10 text-xs">
          {job.hasReferral && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold flex items-center gap-1.5 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
              <Bell className="w-3.5 h-3.5 text-emerald-400 animate-bounce" />
              <span>{isReferralOnly ? "Exclusive Referral Opportunity" : "Referral Available"}</span>
            </div>
          )}
          {parsedCategories.map((cat) => (
            <Link
              key={cat.slug || cat.id}
              href={`/jobs/category/${cat.slug}`}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 hover:text-white hover:bg-indigo-500/20 font-semibold transition-colors"
            >
              {cat.name}
            </Link>
          ))}
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
            Work Mode: <strong className="text-white font-semibold">{formatJobWorkMode(job.workMode)}</strong>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
            Position: <strong className={`font-semibold ${employmentInfo.isInternship ? "text-emerald-300" : "text-white"}`}>{employmentInfo.positionType}</strong>
          </div>
          {employmentInfo.scheduleBadge && (
            <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
              Schedule: <strong className="text-white font-semibold">{employmentInfo.scheduleBadge}</strong>
            </div>
          )}
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
            Experience: <strong className="text-white font-semibold">{formattedExperience}</strong>
          </div>
          {job.salaryRange && (
            <div className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-bold">
              {job.salaryRange}
            </div>
          )}
          {job.openingsCount && (
            <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
              Openings: <strong className="text-white font-semibold">{job.openingsCount}</strong>
            </div>
          )}
        </div>

        {/* Status Banner for Paused / Closed / Deleted */}
        {(isPaused || isClosed || liveUnavailable) && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {liveUnavailable
                ? "This job posting is no longer available."
                : isPaused
                ? "Applications for this role are temporarily paused by the employer."
                : "Applications for this role have closed."}
            </span>
          </div>
        )}

        {/* Primary Action Row: Apply Now + Prepare with AI */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/60 via-purple-950/40 to-slate-900 border border-indigo-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-0.5 text-center sm:text-left">
            <div className="text-xs font-bold text-white flex items-center justify-center sm:justify-start gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Veyrai AI Preparation Recommendation</span>
            </div>
            <p className="text-[11px] text-slate-400">
              {isReferralOnly
                ? `Exclusive internal referral opportunity for ${job.company.name}. Complete prep to submit your referral pass.`
                : `Generate a role-specific roadmap and practice voice technical interviews calibrated to ${job.company.name}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-center">
            <button
              onClick={() => setIsPrepOpen(true)}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Prepare for this Job</span>
            </button>

            {!isAcceptingApplications ? (
              <div className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>{isPaused ? "Applications Paused" : "Applications Closed"}</span>
              </div>
            ) : isReferralOnly ? (
              <button
                onClick={handleReferralPassClick}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:brightness-110 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2 group cursor-pointer"
              >
                <Sparkles className="w-4 h-4 fill-current animate-pulse" />
                <span>Request Referral Pass</span>
              </button>
            ) : isEmailApply && job.applicationEmail ? (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleEmailApply}
                  className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 group"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Apply via Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(job.applicationEmail || "");
                    toastSuccess("Application email copied to clipboard!");
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Copy application email"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>Copy</span>
                </button>
              </div>
            ) : hasValidApplyUrl ? (
              <button
                type="button"
                onClick={handleExternalApply}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2 group"
              >
                <span>Apply on Company Website</span>
                <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            ) : job.hasReferral ? (
              <button
                onClick={handleReferralPassClick}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:brightness-110 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2 group cursor-pointer"
              >
                <Sparkles className="w-4 h-4 fill-current animate-pulse" />
                <span>Request Referral Pass</span>
              </button>
            ) : (
              <div
                title="Direct external application link is currently unavailable. Please check the employer's official careers site."
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-400 text-xs font-medium flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                <span>Official Careers Portal</span>
              </div>
            )}
          </div>
        </div>

        {/* Application Tracker Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1">
          <span className="flex items-center gap-1.5">
            <span>Original Source: </span>
            <strong className="text-slate-300">{job.originalSource}</strong>
          </span>

          <div className="flex items-center gap-2">
            {appStatus ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold text-[11px]">
                <Check className="w-3.5 h-3.5" />
                <span>Marked as: {appStatus}</span>
              </span>
            ) : (
              <button
                onClick={handleMarkAsApplied}
                disabled={markingApplied}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-medium underline underline-offset-4 transition-colors"
              >
                Mark as submitted in my tracker
              </button>
            )}

            <button
              onClick={() => setIsReportOpen(true)}
              className="text-xs text-slate-500 hover:text-rose-400 flex items-center gap-1 ml-2 transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Report Expired</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout: Job Details + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column (8 cols): Job Details */}
        <div className="lg:col-span-8 space-y-8">
          {/* Employee Referral Spotlight */}
          {job.hasReferral && (
            <section
              id="referral"
              className={`rounded-3xl border p-6 sm:p-8 space-y-5 shadow-2xl relative overflow-hidden transition-all duration-300 ${
                passData.existingRequest
                  ? "bg-gradient-to-br from-indigo-950/40 via-slate-900/50 to-[#090b14] border-indigo-500/30"
                  : "bg-gradient-to-br from-amber-500/10 via-violet-600/10 to-[#090b14] border-amber-400/30"
              }`}
            >
              <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

              {/* User has already requested access */}
              {passData.existingRequest ? (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        passData.existingRequest.status === "APPROVED"
                          ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-400"
                          : passData.existingRequest.status === "MORE_INFO_REQUIRED"
                          ? "bg-cyan-500/20 border border-cyan-500/40 text-cyan-400"
                          : passData.existingRequest.status === "REJECTED"
                          ? "bg-rose-500/20 border border-rose-500/40 text-rose-400"
                          : "bg-amber-500/20 border border-amber-500/40 text-amber-400"
                      }`}>
                        {passData.existingRequest.status === "APPROVED" && <CheckCircle2 className="w-6 h-6" />}
                        {passData.existingRequest.status === "MORE_INFO_REQUIRED" && <AlertCircle className="w-6 h-6" />}
                        {passData.existingRequest.status === "REJECTED" && <XCircle className="w-6 h-6" />}
                        {passData.existingRequest.status === "PENDING" && <Clock className="w-6 h-6 animate-pulse" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase font-black tracking-widest text-slate-400">
                            Internal Referral Status
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                            passData.existingRequest.status === "APPROVED"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : passData.existingRequest.status === "MORE_INFO_REQUIRED"
                              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                              : passData.existingRequest.status === "REJECTED"
                              ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                              : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          }`}>
                            {passData.existingRequest.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight mt-0.5">
                          {passData.existingRequest.status === "APPROVED" && "Referral Pass Approved! ✓"}
                          {passData.existingRequest.status === "MORE_INFO_REQUIRED" && "Additional Information Required"}
                          {passData.existingRequest.status === "REJECTED" && "Referral Request Concluded"}
                          {passData.existingRequest.status === "PENDING" && "Referral Request Under Review"}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900/90 border border-white/10 text-xs sm:text-sm text-slate-300 leading-relaxed space-y-2">
                    {passData.existingRequest.status === "PENDING" && (
                      <p>
                        Your referral request for <strong className="text-white">{job.company.name}</strong> was submitted on {formatJobDate(passData.existingRequest.createdAt)}. The engineering referral team is evaluating your profile and interview signals. You will receive an update here once reviewed.
                      </p>
                    )}
                    {passData.existingRequest.status === "APPROVED" && (
                      <div className="space-y-2">
                        <p className="text-emerald-300 font-semibold">
                          Congratulations! Your internal employee referral request has been verified and approved.
                        </p>
                        {passData.referralNote && (
                          <div className="pt-2 border-t border-white/5">
                            <span className="font-semibold text-white block mb-1">Referral Instructions &amp; Note:</span>
                            <span className="text-slate-300">{passData.referralNote}</span>
                          </div>
                        )}
                        {passData.existingRequest.adminNotes && (
                          <div className="pt-1 text-slate-300 text-xs">
                            <strong className="text-white">Reviewer Note:</strong> {passData.existingRequest.adminNotes}
                          </div>
                        )}
                      </div>
                    )}
                    {passData.existingRequest.status === "MORE_INFO_REQUIRED" && (
                      <div className="space-y-1.5">
                        <p>The engineering reviewer requested additional details:</p>
                        <blockquote className="p-2.5 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-cyan-200 font-mono text-xs">
                          {passData.existingRequest.adminNotes || "Please ensure your resume link is publicly accessible."}
                        </blockquote>
                      </div>
                    )}
                    {passData.existingRequest.status === "REJECTED" && (
                      <p>
                        This specific referral request was not approved at this time. We encourage you to continue calibrating your algorithms, system design, and AI interview readiness scores.
                      </p>
                    )}
                  </div>
                </div>
              ) : passData.isLaunchOffer !== false ? (
                /* Free Founder's Launch Offer - 100% Free for all referral jobs */
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 via-violet-500/20 to-blue-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.25)]">
                        <Sparkles className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase font-black tracking-widest text-amber-400">
                            {passData.campaignName || "VEYRAI FOUNDER'S LAUNCH OFFER"}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500/20 via-violet-500/20 to-blue-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black tracking-wider uppercase">
                            {passData.badgeText || "100% FREE — LAUNCH OFFER"}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight mt-0.5">
                          Your Next Opportunity Shouldn&apos;t Come With a Price Tag.
                        </h3>
                      </div>
                    </div>

                    <button
                      onClick={handleReferralPassClick}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:brightness-110 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2 shrink-0 self-start sm:self-auto cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 fill-current" />
                      <span>Request Free Referral Pass</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Special launch benefit: Access this eligible referral opportunity with {job.company.name} without paying any referral access fees.
                  </p>

                  {passData.referralNote && (
                    <div className="p-4 rounded-2xl bg-slate-900/90 border border-amber-500/20 text-xs sm:text-sm text-slate-200 leading-relaxed flex items-start gap-3">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-amber-300 block mb-1">Referral Instructions &amp; Note:</span>
                        <span className="text-slate-300">{passData.referralNote}</span>
                      </div>
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400">
                    * Referral pass eligibility grants access to request an internal referral review. Approval does not constitute a guaranteed job interview or employment offer.
                  </div>
                </div>
              ) : !passData.isEligible ? (
                /* STATE A: User has not purchased an interview credit (when launch offer is inactive) */
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                        <Lock className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase font-black tracking-widest text-amber-400">
                            PREMIUM CAREER OPPORTUNITY
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-black tracking-wider uppercase">
                            VERIFIED CANDIDATE ACCESS
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight mt-0.5">
                          Internal Employee Referral Opportunities
                        </h3>
                      </div>
                    </div>

                    <Link
                      href="/pricing"
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 shrink-0 self-start sm:self-auto"
                    >
                      <Sparkles className="w-4 h-4 fill-current" />
                      <span>Explore Interview Credits</span>
                    </Link>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Verified candidate access to selected internal employee referral opportunities with {job.company.name}.
                  </p>

                  <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>Free credits received through Refer &amp; Earn, promotional campaigns or rewards do not qualify for Referral Pass access.</span>
                  </div>
                </div>
              ) : (
                /* STATE B: Eligible (when launch offer is inactive but candidate purchased credit) */
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase font-black tracking-widest text-emerald-400">
                            CANDIDATE PRIVILEGE
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-black tracking-wider uppercase">
                            Eligible for the Internal Referral Pass
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight mt-0.5">
                          Request Referral Review
                        </h3>
                      </div>
                    </div>

                    <button
                      onClick={handleReferralPassClick}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 shrink-0 self-start sm:self-auto cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 fill-current" />
                      <span>Request Referral Pass</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Perks Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs text-slate-400 border-t border-white/5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Direct internal queue pass</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Higher resume review rate</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Benchmarked AI score attached</span>
                </div>
              </div>
            </section>
          )}

          {/* About The Role */}
          <section className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-4 shadow-xl">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-indigo-400" />
              <span>About the Role</span>
            </h2>
            <div className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line space-y-3">
              {job.aboutRole}
            </div>
          </section>

          {/* Dynamic Job Sections in Saved Order */}
          {sections.map((sec: JobSectionConfig) => {
            const IconComp = getJobSectionIcon(sec.icon);
            const isQualSection = sec.id === "requiredQualifications";

            return (
              <section
                key={sec.id}
                className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-4 shadow-xl"
              >
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <IconComp className="w-5 h-5 text-indigo-400" />
                  <span>{sec.title}</span>
                </h2>

                {isQualSection && job.educationRequirement && (
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-white/5 text-xs text-slate-300">
                    <span className="font-semibold text-white block mb-0.5">Education:</span>
                    <span>{job.educationRequirement}</span>
                  </div>
                )}

                {isQualSection && job.graduationYear && (
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-white/5 text-xs text-slate-300">
                    <span className="font-semibold text-white block mb-0.5">Target Graduation Batches:</span>
                    <span className="text-amber-400 font-semibold">{job.graduationYear}</span>
                  </div>
                )}

                {/* List type items */}
                {sec.contentType === "list" && sec.items.length > 0 && (
                  <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
                    {sec.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2 shrink-0" />
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Tags type items (Skills / Tools) */}
                {sec.contentType === "tags" && sec.items.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {sec.items.map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Text type content */}
                {sec.contentType === "text" && sec.content && (
                  <div className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line space-y-2">
                    {sec.content}
                  </div>
                )}
              </section>
            );
          })}

          {/* Standalone Education & Graduation Batch Card if not covered in a qualifications section */}
          {!sections.some((s) => s.id === "requiredQualifications") &&
            (job.educationRequirement || job.graduationYear) && (
              <section className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-4 shadow-xl">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-400" />
                  <span>Eligibility & Education Requirements</span>
                </h2>
                {job.educationRequirement && (
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-white/5 text-xs text-slate-300">
                    <span className="font-semibold text-white block mb-0.5">Education:</span>
                    <span>{job.educationRequirement}</span>
                  </div>
                )}
                {job.graduationYear && (
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-white/5 text-xs text-slate-300">
                    <span className="font-semibold text-white block mb-0.5">Target Graduation Batches:</span>
                    <span className="text-amber-400 font-semibold">{job.graduationYear}</span>
                  </div>
                )}
              </section>
            )}
        </div>

        {/* Right Column (4 cols): Company Info & Related Jobs */}
        <div className="lg:col-span-4 space-y-6">
          {/* Company Profile Card */}
          <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3 pb-3 border-b border-white/10">
              <CompanyLogo company={job.company} background={job.logoBackground} size="md" />
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-1.5">
                  <span>{job.company.name}</span>
                  {job.company.verified && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                  )}
                </h3>
                <span className="text-xs text-slate-400">{job.company.industry || "Technology"}</span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {job.company.description || `${job.company.name} is a leading technology organization.`}
            </p>

            <div className="space-y-2 pt-2 border-t border-white/5 text-xs text-slate-400">
              {job.company.headquarters && (
                <div className="flex justify-between">
                  <span>Headquarters:</span>
                  <span className="text-slate-200 font-medium text-right">{job.company.headquarters}</span>
                </div>
              )}
              {job.company.size && (
                <div className="flex justify-between">
                  <span>Company Size:</span>
                  <span className="text-slate-200 font-medium">{job.company.size}</span>
                </div>
              )}
            </div>

            {job.company.careersUrl && (
              <a
                href={job.company.careersUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Official Careers Page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {/* AI Prep Promotional Card */}
          <div className="rounded-3xl bg-gradient-to-br from-indigo-950/70 via-purple-950/40 to-slate-900 border border-indigo-500/30 p-6 space-y-4 shadow-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Interview Readiness</span>
            </div>
            <h3 className="text-base font-bold text-white">
              Practice for {job.company.name} with Sub-200ms Voice AI
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Experience the actual verbal pressure of high-bar engineering interviews. Veyrai listens to your code explanations and interrogates system edge cases.
            </p>
            <button
              onClick={() => setIsPrepOpen(true)}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5"
            >
              <span>Explore Preparation Roadmap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Related Job Opportunities */}
          {relatedJobs?.length > 0 && (
            <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 space-y-4 shadow-xl">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Related Opportunities
              </h3>
              <div className="space-y-3">
                {relatedJobs.map((rj) => (
                  <Link
                    key={rj.id}
                    href={`/jobs/${rj.slug}`}
                    className="block p-3 rounded-2xl bg-slate-900/60 border border-white/5 hover:border-indigo-500/30 hover:bg-slate-900 transition-all group"
                  >
                    <span className="text-[11px] font-semibold text-slate-400 group-hover:text-indigo-400 transition-colors">
                      {rj.company.name}
                    </span>
                    <h4 className="text-xs font-bold text-white group-hover:text-slate-200 line-clamp-1">
                      {rj.title}
                    </h4>
                    <span className="text-[10px] text-slate-500 mt-1 block">
                      {rj.location}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <AiJobPrepModal
        slug={job.slug}
        isOpen={isPrepOpen}
        onClose={() => setIsPrepOpen(false)}
        onAuthRequired={(action, returnUrl) => {
          setIsPrepOpen(false);
          setAuthModal({
            open: true,
            title: action,
            desc: "Create your free Veyrai account to launch full-length AI mock interviews with sub-200ms voice dialogue and live code execution.",
            returnUrl,
          });
        }}
        isAuthenticated={isAuthenticated}
      />

      <AuthActionModal
        isOpen={authModal.open}
        onClose={() => setAuthModal({ open: false })}
        actionTitle={authModal.title}
        actionDescription={authModal.desc}
        returnUrl={authModal.returnUrl}
      />

      <ReportJobModal
        slug={job.slug}
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />

      <RequestReferralPassModal
        isOpen={isPassModalOpen}
        onClose={() => setIsPassModalOpen(false)}
        job={{
          id: job.id,
          title: job.title,
          slug: job.slug,
          location: job.location,
          experienceLevel: job.experienceLevel,
          company: { name: job.company?.name || "Company" },
        }}
        onRequestSubmitted={(newRequest) => {
          setPassData((prev) => ({
            ...prev,
            existingRequest: newRequest,
          }));
        }}
      />
    </div>
  );
}
