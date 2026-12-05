"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles, ArrowRight, X } from "lucide-react";

export function FoundingAccessAnnouncementBar() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      data-testid="founding-access-announcement-bar"
      className="w-full bg-gradient-to-r from-emerald-950/95 via-indigo-950/95 to-emerald-950/95 border-b border-emerald-500/30 text-white px-3 py-1.5 text-[11px] sm:text-xs backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center justify-center sm:justify-start gap-2 flex-1 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] sm:text-[10px] font-black uppercase tracking-wider shrink-0">
            <Sparkles className="w-2.5 h-2.5 shrink-0" />
            <span>FOUNDING ACCESS</span>
          </span>
          <p className="truncate font-medium text-slate-200">
            <strong className="text-white">8 MONTHS FREE</strong> — AI interviews, live coding &amp; system design. No card · Zero auto-renewal.
          </p>
          <Link
            href="/signup?offer=founding-access"
            className="hidden sm:inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-bold underline underline-offset-2 shrink-0"
          >
            <span>CLAIM YOUR FREE ACCESS</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="p-0.5 rounded text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
