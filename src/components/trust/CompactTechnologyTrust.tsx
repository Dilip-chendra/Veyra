"use client";

import React from "react";
import Image from "next/image";
import { Cpu, Sparkles } from "lucide-react";

interface CompactTechnologyTrustProps {
  variant?: "horizontal" | "card";
  className?: string;
  showStartupBadge?: boolean;
}

export function CompactTechnologyTrust({
  variant = "horizontal",
  className = "",
  showStartupBadge = false,
}: CompactTechnologyTrustProps) {
  if (variant === "card") {
    return (
      <div
        className={`p-5 sm:p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4 shadow-lg ${className}`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-indigo-400" />
            <h4 className="text-xs sm:text-sm font-bold text-white tracking-wide">
              Technology Ecosystem
            </h4>
          </div>
          <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
            Infrastructure
          </span>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Veyrai integrates advanced AI and voice technologies from leading infrastructure providers.
        </p>

        <div className="grid grid-cols-2 gap-3 pt-1">
          {/* Cartesia */}
          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800/90 flex flex-col items-center justify-center gap-2 text-center group">
            <div className="w-full h-10 bg-white rounded-xl flex items-center justify-center px-3 py-1 shadow-sm">
              <Image
                src="/ecosystem/cartesia.png"
                alt="Cartesia"
                width={1024}
                height={537}
                className="max-h-6 w-auto object-contain"
              />
            </div>
            <span className="text-[10px] font-mono text-slate-400">Voice AI Core</span>
          </div>

          {/* Sarvam AI */}
          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800/90 flex flex-col items-center justify-center gap-2 text-center group">
            <div className="w-full h-10 bg-white rounded-xl flex items-center justify-center px-3 py-1 shadow-sm">
              <Image
                src="/ecosystem/sarvam-ai.png"
                alt="Sarvam AI"
                width={640}
                height={480}
                className="max-h-7 w-auto object-contain"
              />
            </div>
            <span className="text-[10px] font-mono text-slate-400">Language AI</span>
          </div>
        </div>

        {showStartupBadge && (
          <div className="pt-2 border-t border-slate-800/60 flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
            <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>Selected for the Cartesia Startup Program</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-4 py-4 px-5 rounded-2xl bg-slate-900/50 border border-slate-800/70 ${className}`}
    >
      <div className="text-center sm:text-left">
        <p className="text-xs font-medium text-slate-300">
          Veyrai integrates advanced AI and voice technologies from leading infrastructure providers.
        </p>
        {showStartupBadge && (
          <p className="text-[11px] text-emerald-400 flex items-center justify-center sm:justify-start gap-1 mt-0.5 font-medium">
            <Sparkles className="w-3 h-3 text-emerald-400 inline" />
            <span>Selected for the Cartesia Startup Program</span>
          </p>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Cartesia Logo Capsule */}
        <div
          className="h-8 px-3 py-1 bg-white rounded-lg flex items-center justify-center shadow-sm border border-slate-200/90"
          title="Cartesia — Voice AI Infrastructure"
        >
          <Image
            src="/ecosystem/cartesia.png"
            alt="Cartesia"
            width={1024}
            height={537}
            className="max-h-5 w-auto object-contain"
          />
        </div>

        {/* Sarvam AI Logo Capsule */}
        <div
          className="h-8 px-3 py-1 bg-white rounded-lg flex items-center justify-center shadow-sm border border-slate-200/90"
          title="Sarvam AI — AI and Language Technologies"
        >
          <Image
            src="/ecosystem/sarvam-ai.png"
            alt="Sarvam AI"
            width={640}
            height={480}
            className="max-h-6 w-auto object-contain"
          />
        </div>
      </div>
    </div>
  );
}
