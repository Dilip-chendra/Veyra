"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, ArrowRight, Gift, ShieldCheck, Zap } from "lucide-react";

export interface FoundersLaunchOfferBannerProps {
  compact?: boolean;
  className?: string;
  ctaText?: string;
  ctaHref?: string;
}

export function FoundersLaunchOfferBanner({
  compact = false,
  className = "",
  ctaText = "Explore Free Referrals",
  ctaHref = "/jobs?referral=true",
}: FoundersLaunchOfferBannerProps) {
  if (compact) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-r from-amber-500/15 via-violet-600/15 to-blue-600/15 border border-amber-400/30 p-4 sm:p-5 shadow-lg backdrop-blur-md ${className}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-violet-500 to-indigo-600 p-[1px] shrink-0">
              <div className="w-full h-full rounded-[11px] bg-slate-950 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
              </div>
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-400/10 border border-amber-400/30 text-[10px] font-black tracking-wider uppercase text-amber-300">
                <span>100% FREE — LAUNCH OFFER</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white mt-1">
                Your Next Opportunity Shouldn&apos;t Come With a Price Tag.
              </h3>
            </div>
          </div>
          <Link
            href={ctaHref}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 transition-all shrink-0"
          >
            <span>{ctaText}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0c0d1e] via-[#100d24] to-[#0a1128] border border-amber-400/30 p-6 sm:p-8 lg:p-10 shadow-2xl shadow-indigo-950/40 ${className}`}
    >
      {/* Background Ambient Glows */}
      <div className="absolute -top-24 -left-24 w-72 h-72 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 -right-24 w-80 h-80 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 left-1/3 w-72 h-72 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />

      {/* Decorative Gradient Border Glow */}
      <div className="absolute inset-0 rounded-3xl border border-white/5 pointer-events-none" />

      <div className="relative z-10 max-w-4xl space-y-5">
        {/* Top Badges */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/20 via-violet-500/20 to-blue-500/20 border border-amber-400/40 text-amber-300 text-xs font-black tracking-wider uppercase shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin duration-3000" />
            <span>100% FREE — LAUNCH OFFER</span>
          </div>

          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/80 border border-white/10 text-[11px] font-semibold text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Founder&apos;s Early Access Benefit</span>
          </div>
        </div>

        {/* Campaign Headline */}
        <div className="space-y-2">
          <div className="text-xs sm:text-sm font-mono tracking-widest text-violet-400 font-bold uppercase">
            VEYRAI FOUNDER&apos;S LAUNCH OFFER
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight">
            Your Next Opportunity Shouldn&apos;t Come With a Price Tag.
          </h2>
          <p className="text-xs sm:text-sm lg:text-base text-slate-300 max-w-2xl leading-relaxed">
            We&apos;re building Veyrai to make career opportunities more accessible. As part of our early launch,
            explore eligible referral opportunities without paying referral access fees.
          </p>
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-sm space-y-1">
            <div className="text-amber-400 font-bold text-xs flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              <span>Zero Referral Fees</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-normal">
              100% free referral access on eligible opportunities during our startup launch window.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-sm space-y-1">
            <div className="text-violet-400 font-bold text-xs flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Verified Tech Openings</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-normal">
              Curated openings at high-growth startups and leading tech companies with active internal networks.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-sm space-y-1">
            <div className="text-blue-400 font-bold text-xs flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5" />
              <span>Direct Senior Review</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-normal">
              Internal referral pass requests reviewed directly by senior engineering champions.
            </p>
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <Link
            href={ctaHref}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm shadow-xl shadow-amber-500/25 transition-all flex items-center gap-2 group cursor-pointer"
          >
            <span>{ctaText}</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
          <span className="text-xs text-slate-400 font-medium">
            No credit card or payment required for eligible launch referrals.
          </span>
        </div>
      </div>
    </div>
  );
}
