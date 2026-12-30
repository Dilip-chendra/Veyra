"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
  Users,
  Copy,
  Check,
  Share2,
  Gift,
  Award,
  ArrowRight,
  Video,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { FoundersLaunchOfferBanner } from "@/components/promotions/FoundersLaunchOfferBanner";

export interface ReferAndEarnClientProps {
  session?: { userId: string; name: string; email: string } | null;
}

export function ReferAndEarnClient({ session: initialSession = null }: ReferAndEarnClientProps) {
  const [session, setSession] = useState<{ userId: string; name: string; email: string } | null>(initialSession);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(Boolean(initialSession));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialSession) return;
    try {
      const saved = localStorage.getItem("veyra_user");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.userId) {
          setSession(parsed);
          setLoading(true);
        }
      }
    } catch {}
  }, [initialSession]);

  useEffect(() => {
    if (!session) return;
    fetch("/api/referrals/student")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d) setData(d);
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, [session]);

  const copyLink = () => {
    if (!data?.referralLink) return;
    navigator.clipboard.writeText(data.referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const defaultReferralLink = session ? `https://veyrai.world/signup?ref=${session.userId}` : "https://veyrai.world/signup";

  return (
    <div className="min-h-screen pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-12">
      {/* 1. Hero Header */}
      <section className="text-center space-y-4 max-w-3xl mx-auto pt-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300 border border-amber-500/30 bg-amber-500/10 shadow-[0_0_24px_rgba(245,158,11,0.2)]">
          <Gift className="w-3.5 h-3.5 text-amber-400" />
          <span>Student Refer & Earn Program</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-tight">
          Invite a Friend.{" "}
          <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
            Both Get a Free
          </span>{" "}
          AI Interview.
        </h1>

        <p className="text-slate-300 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
          Level up your technical preparation together. For every friend who signs up and starts preparing on Veyrai, you both unlock 1 free full-length voice AI mock interview.
        </p>
      </section>

      {/* Founder's Launch Offer Promotional Spotlight */}
      <div className="space-y-2">
        <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-center">
          How Veyrai Referral Credits Work
        </h2>
      </div>
      <FoundersLaunchOfferBanner />

      {/* 2. Referral Action Box */}
      <section className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
        {session ? (
          loading ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              Loading your referral credentials and reward tracker...
            </div>
          ) : (
            <div className="space-y-6">
              {/* Unique Link Box */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block mb-2">
                  Your Unique Referral Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={data?.referralLink || defaultReferralLink}
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs sm:text-sm focus:outline-none"
                  />
                  <button
                    onClick={copyLink}
                    className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/30 transition-all flex items-center gap-2 shrink-0"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? "Copied!" : "Copy Link"}</span>
                  </button>
                </div>
              </div>

              {/* Social Share Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/5">
                <span className="text-xs text-slate-400 font-medium">Share Instantly:</span>
                <a
                  href={data?.whatsappUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>WhatsApp</span>
                </a>
                <a
                  href={data?.linkedinUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 border border-blue-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>LinkedIn</span>
                </a>
                <a
                  href={data?.twitterUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600/10 hover:bg-sky-600/20 text-sky-400 border border-sky-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>X (Twitter)</span>
                </a>
              </div>

              {/* Stat Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4 border-t border-white/10">
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <span className="text-xl font-black text-white font-mono block">
                    {data?.stats?.totalVisits || 0}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Link Visits</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <span className="text-xl font-black text-white font-mono block">
                    {data?.stats?.totalInvited || 0}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Invited</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <span className="text-xl font-black text-emerald-400 font-mono block">
                    {data?.stats?.successfulReferrals || 0}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Verified Signups</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <span className="text-xl font-black text-amber-400 font-mono block">
                    {data?.stats?.pendingReferrals || 0}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Pending</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <span className="text-xl font-black text-indigo-400 font-mono block">
                    {data?.stats?.earnedInterviewCredits || 0}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Credits Earned</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <span className="text-xl font-black text-purple-400 font-mono block">
                    {data?.stats?.usedInterviewCredits || 0}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Credits Used</span>
                </div>
              </div>

              {/* Referral Activity History */}
              {data?.history && data.history.length > 0 && (
                <div className="pt-4 border-t border-white/10 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Recent Referral Activity
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {data.history.map((item: any) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-slate-900/80 border border-white/5 flex items-center justify-between text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-white">{item.referredName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Joined {new Date(item.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-emerald-400 font-bold text-[11px]">
                            +{item.creditsGranted || 1} Credit
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                              item.status === "ISSUED" || item.status === "QUALIFIED"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                : "bg-amber-950 text-amber-300 border border-amber-800"
                            }`}
                          >
                            {item.status === "ISSUED" || item.status === "QUALIFIED" ? "Rewarded" : item.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : (
          /* Logged out state */
          <div className="text-center py-8 space-y-4 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mx-auto">
              <Sparkles className="w-6 h-6 text-amber-400" />
            </div>
            <h3 className="text-lg font-bold text-white">Get Your Referral Link</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in or create your free account to generate your personal referral link and start earning free interview sessions.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/signup?returnUrl=/refer-and-earn"
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition-all flex items-center gap-2"
              >
                <span>Create Free Account</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/login?returnUrl=/refer-and-earn"
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-white/10 text-xs font-semibold transition-colors"
              >
                Sign In
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 3. Milestone Rewards Progression */}
      <section className="space-y-4">
        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-white flex items-center justify-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <span>Referral Milestones & Bonus Rewards</span>
          </h2>
          <p className="text-xs text-slate-400">
            Invite more peers to unlock bonus AI mock interviews and priority access.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(data?.milestones || [
            { milestoneCount: 1, rewardCredits: 1, rewardTitle: "First Connection Reward", description: "Earn 1 free AI mock interview for your first friend's verified signup." },
            { milestoneCount: 3, rewardCredits: 2, rewardTitle: "Network Builder Bonus", description: "Earn 2 bonus AI mock interviews when 3 friends join." },
            { milestoneCount: 5, rewardCredits: 3, rewardTitle: "Career Catalyst Reward", description: "Earn 3 bonus AI mock interviews and priority features." },
            { milestoneCount: 10, rewardCredits: 5, rewardTitle: "Campus Ambassador Honor", description: "Earn 5 bonus AI mock interviews and ambassador recognition." },
          ]).map((m: any) => (
            <div
              key={m.milestoneCount}
              className={`p-5 rounded-3xl border transition-all ${
                m.achieved
                  ? "bg-indigo-950/40 border-indigo-500/40 shadow-lg shadow-indigo-500/10"
                  : "bg-[#090b14]/90 border-white/10"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-white/10 text-slate-300">
                  {m.milestoneCount} {m.milestoneCount === 1 ? "Referral" : "Referrals"}
                </span>
                {m.achieved ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <span className="text-[10px] text-slate-500 font-mono">
                    {m.progress !== undefined ? `${m.progress}%` : "Pending"}
                  </span>
                )}
              </div>

              <h4 className="font-bold text-white text-sm mb-1">{m.rewardTitle}</h4>
              <p className="text-xs text-slate-400 leading-relaxed mb-3">{m.description}</p>

              <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                <span className="text-amber-400 font-bold">+{m.rewardCredits} Credits</span>
                <span className="text-slate-500 text-[11px]">Automatic</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. How It Works Steps */}
      <section className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-8 space-y-6">
        <h3 className="text-lg font-bold text-white text-center">How the Referral Program Works</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-300">
          <div className="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 font-bold flex items-center justify-center">
              1
            </div>
            <h4 className="font-bold text-white text-sm">Share Your Referral Link</h4>
            <p className="text-slate-400 leading-relaxed">
              Send your link to classmates, engineering friends, or college groups via WhatsApp or LinkedIn.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 font-bold flex items-center justify-center">
              2
            </div>
            <h4 className="font-bold text-white text-sm">Friend Joins Veyrai</h4>
            <p className="text-slate-400 leading-relaxed">
              Your friend signs up, browses jobs, and practices their technical rounds using Veyrai AI.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 font-bold flex items-center justify-center">
              3
            </div>
            <h4 className="font-bold text-white text-sm">Both Get Free Interviews</h4>
            <p className="text-slate-400 leading-relaxed">
              Both accounts automatically receive 1 free full-length interview session credited to your balances.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
