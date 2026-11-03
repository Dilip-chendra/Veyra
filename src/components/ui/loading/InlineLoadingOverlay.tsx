"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export interface InlineLoadingOverlayProps {
  isVisible: boolean;
  message?: string;
  subtext?: string;
  className?: string;
  blur?: boolean;
}

export function InlineLoadingOverlay({
  isVisible,
  message = "Updating results...",
  subtext,
  className = "",
  blur = true,
}: InlineLoadingOverlayProps) {
  if (!isVisible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`absolute inset-0 z-30 flex flex-col items-center justify-center p-6 rounded-2xl bg-[#06070d]/75 ${
        blur ? "backdrop-blur-[2px]" : ""
      } border border-white/5 transition-opacity duration-200 animate-in fade-in zoom-in-[0.99] ${className}`}
    >
      <div className="flex flex-col items-center text-center space-y-2.5 max-w-sm px-4 py-3 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl shadow-black/80">
        <div className="relative flex items-center justify-center">
          {/* Subtle violet ambient glow */}
          <div className="absolute w-8 h-8 rounded-full bg-indigo-500/20 blur-md animate-pulse" />
          <Loader2 className="w-5 h-5 text-indigo-400 animate-spin relative z-10" />
        </div>

        <div className="space-y-0.5">
          <p className="text-xs sm:text-sm font-semibold text-white tracking-tight">{message}</p>
          {subtext && <p className="text-[11px] text-slate-400 font-normal">{subtext}</p>}
        </div>
      </div>
    </div>
  );
}
