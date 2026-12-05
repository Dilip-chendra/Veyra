"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, CheckCircle2, ShieldCheck, Calendar, CreditCard, ArrowRight, Info } from "lucide-react";

export function FoundingAccessLandingSection() {
  return (
    <section
      id="founding-access"
      aria-labelledby="founding-access-heading"
      className="relative z-20 w-full py-14 sm:py-20 bg-transparent"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-[#071516]/90 via-[#0a0e1c]/95 to-[#110c22]/90 backdrop-blur-xl p-6 sm:p-10 shadow-2xl space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-widest">
                <Sparkles className="w-3.5 h-3.5" />
                <span>VEYRAI FOUNDING ACCESS — 8 MONTHS FREE</span>
              </div>
              <h2
                id="founding-access-heading"
                className="text-2xl sm:text-4xl font-black text-white tracking-tight"
              >
                8 MONTHS FREE. YOUR NEXT CHAPTER STARTS HERE.
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Get access to Veyrai&apos;s AI-powered interview preparation, live coding, system design practice, career development and opportunity discovery for eight months without a subscription fee. Your 8-calendar-month window starts strictly on your individual account activation date.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/signup?offer=founding-access"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl font-black text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 shadow-lg shadow-emerald-500/20 transition-all"
              >
                <span>CLAIM YOUR FREE ACCESS</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl font-bold text-xs text-slate-200 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/15 transition-colors"
              >
                <span>View Offer Policy</span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                <Calendar className="w-4 h-4" />
                <span>Exact 8-Month Duration</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Starts cleanly when your verified Founding Access account activates your benefit and remains active for 8 exact calendar months — zero artificial timers or fake scarcity.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                <CreditCard className="w-4 h-4" />
                <span>Zero Auto-Renewal Guarantee</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                No payment card is collected at signup, ₹0 / \$0 subscription billing applies during Founding Access, and expired grants never auto-convert into paid subscriptions without explicit opt-in.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-2">
              <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs">
                <ShieldCheck className="w-4 h-4" />
                <span>Transparent Fair-Use &amp; BYOK</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Eligible accounts receive 12 adaptive interviews per rolling 30-day cycle (25 employer pilot evaluations). Optional third-party Bring-Your-Own-Key (BYOK) providers bill directly to your external key if configured.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Backed directly by server-enforced FoundingAccessService entitlements</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-indigo-400" />
              <span>Subject to email verification &amp; one Founding grant per device/household fair-use policy</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
