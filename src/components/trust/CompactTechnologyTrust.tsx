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
          <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-center gap-2.5 group hover:border-emerald-500/30 transition-colors">
            <Image
              src="/ecosystem/cartesia.png"
              alt="Cartesia"
              width={200}
              height={200}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shadow-sm border border-emerald-400/30 object-cover shrink-0"
            />
            <div className="min-w-0">
              <span className="text-xs font-bold text-white block truncate">Cartesia</span>
              <span className="text-[10px] font-mono text-emerald-400 block truncate">Voice AI</span>
            </div>
          </div>

          {/* Sarvam AI */}
          <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-center gap-2.5 group hover:border-indigo-500/30 transition-colors">
            <div className="h-7 sm:h-8 px-2 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0">
              <Image
                src="/ecosystem/sarvam-ai.png"
                alt="Sarvam AI"
                width={202}
                height={32}
                className="h-3.5 sm:h-4 w-auto object-contain brightness-100"
              />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-white block truncate">Sarvam AI</span>
              <span className="text-[10px] font-mono text-indigo-400 block truncate">Language AI</span>
            </div>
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
          className="h-8 px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center gap-2 hover:border-emerald-500/30 transition-colors"
          title="Cartesia — Voice AI Infrastructure"
        >
          <Image
            src="/ecosystem/cartesia.png"
            alt="Cartesia"
            width={200}
            height={200}
            className="w-4 h-4 rounded-md border border-emerald-400/30 object-cover"
          />
          <span className="text-xs font-semibold text-slate-200">Cartesia</span>
        </div>

        {/* Sarvam AI Logo Capsule */}
        <div
          className="h-8 px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-center hover:border-indigo-500/30 transition-colors"
          title="Sarvam AI — AI and Language Technologies"
        >
          <Image
            src="/ecosystem/sarvam-ai.png"
            alt="Sarvam AI"
            width={202}
            height={32}
            className="h-3.5 w-auto object-contain brightness-100"
          />
        </div>
      </div>
    </div>
  );
}
