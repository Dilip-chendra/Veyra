"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, ArrowRight, ShieldCheck, CreditCard } from "lucide-react";

interface FoundingAccessHeroProps {
  className?: string;
}

export function FoundingAccessHero({ className = "" }: FoundingAccessHeroProps) {
  return (
    <div
      data-testid="founding-access-hero-card"
      className={`relative w-full rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-emerald-950/55 via-[#090d1c]/95 to-indigo-950/60 backdrop-blur-xl p-5 sm:p-6 shadow-[0_14px_45px_rgba(16,185,129,0.14)] overflow-hidden ${className}`}
    >
      {/* Subtle Ambient Violet & Gold Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-12 w-56 h-56 rounded-full blur-3xl opacity-35"
        style={{ background: "radial-gradient(circle, rgba(52,211,153,0.4), transparent 70%)" }}
      />

      <div className="relative z-10 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.16em] text-emerald-300">
            <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>VEYRAI FOUNDING ACCESS</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-mono text-amber-200/90">
            <CreditCard className="w-3 h-3 text-emerald-400" />
            <span>No Card Required · Zero Auto-Renewal</span>
          </span>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            8 MONTHS FREE. YOUR NEXT CHAPTER STARTS HERE.
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Get access to Veyrai&apos;s AI-powered interview preparation, live coding, system design practice, career development and opportunity discovery for eight months without a subscription fee.
          </p>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-200">
          <li className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>8 calendar months from activation date</span>
          </li>
          <li className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>No payment card &amp; no subscription bill</span>
          </li>
          <li className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Zero automatic paid renewal at expiry</span>
          </li>
          <li className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Published fair-use limits (12 interviews / 30d)</span>
          </li>
        </ul>

        <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <Link
            href="/signup?offer=founding-access"
            className="group relative inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-black text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-emerald-400 via-emerald-300 to-teal-300 hover:from-emerald-300 hover:to-teal-200 shadow-[0_0_24px_rgba(52,211,153,0.35)] transition-all cursor-pointer"
          >
            <span>CLAIM YOUR FREE ACCESS</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </Link>

          <Link
            href="#architecture"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-xs text-slate-200 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/15 transition-colors"
          >
            <span>EXPLORE THE PLATFORM</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
