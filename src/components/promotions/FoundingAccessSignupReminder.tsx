"use client";

import React from "react";
import { Sparkles, CreditCard, ShieldCheck } from "lucide-react";

export function FoundingAccessSignupReminder({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-indigo-950/50 p-3.5 space-y-1.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-300">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>VEYRAI FOUNDING ACCESS — 8 MONTHS FREE</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-300">
          <CreditCard className="w-3 h-3 text-emerald-400" />
          <span>No Card · No Auto-Renew</span>
        </span>
      </div>
      <p className="text-[11px] text-slate-300 leading-relaxed flex items-start gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
        <span>
          8 calendar months free starts when activated after verification. Zero subscription charge and published fair-use limits (12 interviews / 30d).
        </span>
      </p>
    </div>
  );
}
