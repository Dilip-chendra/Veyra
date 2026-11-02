"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Gift,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Flame,
  Users,
  Video,
  Code,
  Layers,
  Copy,
  Check,
  Zap,
  ExternalLink,
  Crown,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface WelcomeOfferData {
  codeInfo: {
    isValid: boolean;
    code: string;
    referrerName: string;
    referrerUserId?: string;
    isPartner: boolean;
    message?: string;
  };
  campaign: {
    isActive: boolean;
    welcomeCredits: number;
    referrerCredits: number;
    startDate?: string | null;
    endDate?: string | null;
    remainingRewards?: number | null;
    allowExistingAccountClaim: boolean;
  };
  socialProof: {
    registeredMembers: number;
    interviewsCompleted: number;
  };
  existingUser: {
    userId: string;
    name: string;
    email: string;
    availableCredits: number;
    alreadyHasReferral: boolean;
    userReferralCode: string;
  } | null;
}

export default function ReferralLandingPage(props: { params: Promise<{ code: string }> }) {
  const { code } = use(props.params);
  const [data, setData] = useState<WelcomeOfferData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<string | null>(null);

  useEffect(() => {
    // Preserve referral code in localStorage & sessionStorage for resilient autofill
    if (typeof window !== "undefined" && code) {
      try {
        localStorage.setItem("veyra_pending_ref", code.trim());
        sessionStorage.setItem("veyra_pending_ref", code.trim());
      } catch (e) {}
    }

    fetch(`/api/referrals/welcome?code=${encodeURIComponent(code)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Could not verify referral code.");
        return res.json();
      })
      .then((offerData) => {
        setData(offerData);
      })
      .catch((err) => {
        setError(err.message || "Invalid or expired referral link.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [code]);

  // Real campaign countdown timer (only if an authentic deadline exists)
  useEffect(() => {
    if (!data?.campaign?.endDate) return;

    const target = new Date(data.campaign.endDate).getTime();
    const updateCountdown = () => {
      const now = Date.now();
      const diff = target - now;

      if (diff <= 0) {
        setTimeRemaining("Campaign concluded");
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeRemaining(`${days}d ${hours}h ${minutes}m ${seconds}s`);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [data?.campaign?.endDate]);

  const handleCopyCode = () => {
    if (!data?.codeInfo?.code) return;
    navigator.clipboard.writeText(data.codeInfo.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClaimExisting = async () => {
    setClaiming(true);
    setError(null);
    try {
      const res = await fetch("/api/referrals/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Could not claim referral offer");
      setClaimSuccess("🎉 You're in! Your free AI mock interview credit has been unlocked.");
      setTimeout(() => {
        window.location.href = "/interviews/new";
      }, 2500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 min-h-[70vh]">
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4 max-w-sm w-full shadow-2xl">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center animate-pulse">
            <Gift className="w-6 h-6 text-indigo-400" />
          </div>
          <div className="text-sm font-semibold text-white">Validating Your Referral Invitation...</div>
          <p className="text-xs text-slate-400">Loading your complimentary AI mock interview offer.</p>
        </div>
      </div>
    );
  }

  const referrerName = data?.codeInfo?.referrerName || "Your Friend";
  const welcomeCredits = data?.campaign?.welcomeCredits || 1;
  const isExistingUser = Boolean(data?.existingUser);

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-10">
      {/* Top Notification / Banner */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-950/90 border border-indigo-700/80 text-xs font-semibold text-indigo-300 shadow-lg shadow-indigo-950/40">
          <Sparkles className="w-4 h-4 text-indigo-400" />
          <span>Exclusive Student Referral Invitation</span>
          {data?.codeInfo?.isValid && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </div>

        {/* Main Headline */}
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight leading-tight max-w-3xl mx-auto">
          {referrerName} Invited You. <br />
          <span className="bg-gradient-to-r from-emerald-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Your First AI Interview Is FREE!
          </span>
        </h1>

        <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl mx-auto">
          Join Veyrai and practice technical interviews with AI. Create your account through this invitation and unlock a complimentary mock interview. Your friend gets rewarded too!
        </p>

        {/* Social Proof Strip */}
        <div className="flex items-center justify-center gap-6 pt-2 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-400" />
            <strong className="text-white font-mono">
              {(data?.socialProof?.registeredMembers || 1000).toLocaleString()}+
            </strong>{" "}
            Students Preparing
          </span>
          <span>•</span>
          <span className="flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-emerald-400" />
            <strong className="text-white font-mono">
              {(data?.socialProof?.interviewsCompleted || 800).toLocaleString()}+
            </strong>{" "}
            Interviews Completed
          </span>
        </div>
      </div>

      {/* Claim Success Celebration Toast */}
      {claimSuccess && (
        <div className="p-5 rounded-2xl bg-emerald-950/90 border border-emerald-600 text-emerald-200 text-center space-y-2 shadow-2xl animate-bounce">
          <div className="text-base font-bold">{claimSuccess}</div>
          <p className="text-xs text-emerald-300">Redirecting to your interview studio...</p>
        </div>
      )}

      {/* Campaign Urgency / Genuine Deadline Strip */}
      {(timeRemaining || (data?.campaign?.remainingRewards !== null && data?.campaign?.remainingRewards !== undefined)) && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/60 via-slate-900 to-purple-950/60 border border-amber-800/80 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xl">
          {data?.campaign?.remainingRewards !== null && data?.campaign?.remainingRewards !== undefined && (
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400 animate-pulse" />
              <span className="text-slate-300">
                Only <strong className="text-amber-300 font-mono text-sm">{data.campaign.remainingRewards}</strong>{" "}
                welcome interview rewards remaining in this campaign cohort.
              </span>
            </div>
          )}

          {timeRemaining && (
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" />
              <span className="text-slate-300">
                Offer ends in: <strong className="text-white font-mono">{timeRemaining}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Dual Value Cards: Both Win */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: For the Invited Student */}
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-emerald-800/80 space-y-5 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl group-hover:bg-emerald-500/20 transition-all pointer-events-none" />

          <div className="flex items-center justify-between">
            <div className="p-3 rounded-2xl bg-emerald-950 border border-emerald-700/80 text-emerald-400">
              <Gift className="w-6 h-6" />
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-300 text-xs font-bold font-mono">
              YOU RECEIVE
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-white">
              {welcomeCredits} Complimentary AI Mock Interview
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Full-length technical interview with an autonomous engineering director. Sub-200ms latency voice dialogue, live code execution, and rubric evaluation.
            </p>
          </div>

          <ul className="space-y-2.5 text-xs text-slate-300 pt-2 border-t border-slate-800">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Full real-time conversational technical sparring</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Live in-browser code editor with active scrutiny</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>100% Free • No Credit Card Required</span>
            </li>
          </ul>
        </div>

        {/* Card 2: For the Referring Friend */}
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-indigo-800/80 space-y-5 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl group-hover:bg-indigo-500/20 transition-all pointer-events-none" />

          <div className="flex items-center justify-between">
            <div className="p-3 rounded-2xl bg-indigo-950 border border-indigo-700/80 text-indigo-400">
              <Crown className="w-6 h-6 text-indigo-300" />
            </div>
            <span className="px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-300 text-xs font-bold font-mono">
              YOUR FRIEND RECEIVES
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-white">
              {data?.campaign?.referrerCredits || 1} Free AI Mock Interview Credit
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              As soon as you create your account and verify your email, {referrerName} automatically unlocks a complimentary interview credit too!
            </p>
          </div>

          <ul className="space-y-2.5 text-xs text-slate-300 pt-2 border-t border-slate-800">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Immediate credit grant upon verified signup</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Progress toward milestone rewards & leaderboard</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Peer-to-peer technical preparation community</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Verified Referral Code Badge */}
      <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <div className="font-semibold text-white">
              Invitation Code Applied: <span className="font-mono text-indigo-300">{data?.codeInfo?.code || code}</span>
            </div>
            <div className="text-[11px] text-slate-400">
              Attributed to {referrerName}. Valid for 90 days.
            </div>
          </div>
        </div>

        <button
          onClick={handleCopyCode}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? "Copied" : "Copy Code"}</span>
        </button>
      </div>

      {/* Main Action Area */}
      <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 text-center space-y-6 shadow-2xl">
        {isExistingUser ? (
          /* Existing User State */
          <div className="space-y-4 max-w-lg mx-auto">
            <div className="inline-flex p-3 rounded-2xl bg-indigo-950 border border-indigo-800 text-indigo-300">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-white">
              Welcome back, {data?.existingUser?.name}!
            </h3>
            <p className="text-xs text-slate-300">
              You are signed in as <strong className="text-slate-100">{data?.existingUser?.email}</strong> with{" "}
              <strong className="text-emerald-400 font-mono">
                {data?.existingUser?.availableCredits} interview credit{data?.existingUser?.availableCredits === 1 ? "" : "s"}
              </strong>{" "}
              available.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/refer-and-earn"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2"
              >
                <Gift className="w-4 h-4" />
                <span>Go to My Refer & Earn Dashboard</span>
              </Link>

              {data?.campaign?.allowExistingAccountClaim && !data?.existingUser?.alreadyHasReferral && (
                <button
                  onClick={handleClaimExisting}
                  disabled={claiming}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20 transition disabled:opacity-50"
                >
                  {claiming ? "Claiming..." : "Claim Welcome Offer"}
                </button>
              )}

              <Link
                href="/dashboard"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Workspace Dashboard
              </Link>
            </div>
          </div>
        ) : (
          /* New User Claim Flow */
          <div className="space-y-5 max-w-lg mx-auto">
            <div className="space-y-2">
              <h3 className="text-2xl font-black text-white tracking-tight">
                Ready to Experience Your Free AI Mock Interview?
              </h3>
              <p className="text-xs text-slate-400">
                Create your isolated candidate account in 30 seconds. No credit card or payment required.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={`/signup?ref=${encodeURIComponent(data?.codeInfo?.code || code)}`}
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-xl shadow-indigo-600/30 transition-all hover:scale-[1.02] flex items-center justify-center gap-2"
              >
                <Gift className="w-4 h-4" />
                <span>Claim My FREE Interview</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                href={`/login?ref=${encodeURIComponent(data?.codeInfo?.code || code)}`}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition"
              >
                Already have an account? Sign in
              </Link>
            </div>

            <div className="pt-2 text-[11px] text-slate-500">
              Shared devices, university labs, and mobile devices are welcome. Instant account activation.
            </div>
          </div>
        )}
      </div>

      {/* How it Works 3 Steps */}
      <div className="space-y-6 pt-4">
        <h3 className="text-center text-sm font-bold uppercase tracking-wider text-slate-400">
          How the Veyrai Referral Program Works
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-center">
            <div className="w-8 h-8 mx-auto rounded-full bg-indigo-950 border border-indigo-800 flex items-center justify-center font-bold font-mono text-indigo-400">
              1
            </div>
            <div className="font-bold text-white">Open Invitation</div>
            <p className="text-slate-400">
              Click through your friend&apos;s referral link on any computer, tablet, or phone.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-center">
            <div className="w-8 h-8 mx-auto rounded-full bg-emerald-950 border border-emerald-800 flex items-center justify-center font-bold font-mono text-emerald-400">
              2
            </div>
            <div className="font-bold text-white">Create Account</div>
            <p className="text-slate-400">
              Sign up with email or Google. Your referral welcome offer is automatically applied.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-center">
            <div className="w-8 h-8 mx-auto rounded-full bg-purple-950 border border-purple-800 flex items-center justify-center font-bold font-mono text-purple-400">
              3
            </div>
            <div className="font-bold text-white">Both Get Rewarded</div>
            <p className="text-slate-400">
              You get 1 free AI mock interview. Your referring friend receives 1 complimentary interview too!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
