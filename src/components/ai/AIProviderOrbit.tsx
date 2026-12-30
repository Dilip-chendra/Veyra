"use client";

import React, { useState } from "react";
import { AIProviderRegistry, type AIProviderSpec } from "@/lib/ai/providerRegistry";
import { AIProviderLogo } from "./AIProviderLogo";

interface AIProviderOrbitProps {
  providers?: AIProviderSpec[];
  label?: string;
  showProviderNames?: boolean;
  className?: string;
  compact?: boolean;
}

export function AIProviderOrbit({
  providers = AIProviderRegistry.getOrbitShowcaseProviders(),
  label = "Explore the AI technologies powering Veyrai",
  showProviderNames = true,
  className = "",
  compact = false,
}: AIProviderOrbitProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeHover = providers.find((p) => p.providerId === hoveredId);

  return (
    <div
      className={`relative w-full rounded-2xl border border-white/10 bg-gradient-to-br from-[#0b0f1e]/95 via-[#070913]/95 to-[#120e24]/90 backdrop-blur-xl px-4 py-4 sm:px-5 sm:py-5 overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.5)] ${className}`}
    >
      {/* Subtle Ambient Violet, Blue & Warm Gold Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-10 w-52 h-52 rounded-full blur-3xl opacity-35"
        style={{ background: "radial-gradient(circle, rgba(99,102,241,0.45), transparent 70%)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 right-8 w-56 h-56 rounded-full blur-3xl opacity-30"
        style={{ background: "radial-gradient(circle, rgba(245,158,11,0.28), transparent 70%)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-32 rounded-full blur-3xl opacity-25"
        style={{ background: "radial-gradient(ellipse, rgba(168,85,247,0.4), transparent 70%)" }}
      />

      {/* Thin Diagonal Connecting Lines Passing Behind the Overlapping Circular Containers */}
      <svg
        aria-hidden="true"
        viewBox="0 0 640 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
      >
        <defs>
          <linearGradient id="veyraOrbitLineA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(56,189,248,0)" />
            <stop offset="35%" stopColor="rgba(99,102,241,0.55)" />
            <stop offset="70%" stopColor="rgba(245,158,11,0.42)" />
            <stop offset="100%" stopColor="rgba(168,85,247,0)" />
          </linearGradient>
          <linearGradient id="veyraOrbitLineB" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(139,92,246,0)" />
            <stop offset="50%" stopColor="rgba(56,189,248,0.45)" />
            <stop offset="100%" stopColor="rgba(251,191,36,0)" />
          </linearGradient>
        </defs>
        <line
          x1="-20"
          y1="95"
          x2="660"
          y2="18"
          stroke="url(#veyraOrbitLineA)"
          strokeWidth="1.2"
          className="animate-ai-line-flow"
        />
        <line
          x1="-10"
          y1="26"
          x2="650"
          y2="104"
          stroke="url(#veyraOrbitLineB)"
          strokeWidth="1"
          className="animate-ai-line-flow"
        />
        <line
          x1="40"
          y1="114"
          x2="580"
          y2="6"
          stroke="url(#veyraOrbitLineA)"
          strokeWidth="0.75"
          opacity="0.65"
        />
      </svg>

      {/* Top Caption */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <span className="text-[11px] sm:text-xs font-mono uppercase tracking-[0.16em] text-indigo-300 font-bold flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          <span>{label}</span>
        </span>
        <span className="text-[10px] font-mono text-slate-400">
          {providers.length} AI Technologies
        </span>
      </div>

      {/* Horizontal Overlapping Circular Glass Ecosystem Cluster (~25% horizontal overlap) */}
      <div
        data-nosnippet
        className="relative z-10 flex items-center justify-start sm:justify-start py-1.5 overflow-x-auto no-scrollbar"
      >
        <div className="flex items-center pl-1 pr-3">
          {providers.map((provider, idx) => {
            const isHovered = hoveredId === provider.providerId;
            return (
              <button
                key={provider.providerId}
                type="button"
                onMouseEnter={() => setHoveredId(provider.providerId)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(provider.providerId)}
                onBlur={() => setHoveredId(null)}
                aria-label={`${provider.displayName} — ${provider.publicDisplayStatus === "PLANNED" ? "Planned integration" : provider.roleTag}`}
                style={{
                  zIndex: isHovered ? 40 : providers.length - idx,
                  animationDelay: `${idx * 0.45}s`,
                }}
                className={`group relative -ml-3 sm:-ml-3.5 first:ml-0 rounded-full p-[3px] transition-all duration-300 focus:outline-none cursor-pointer ${
                  compact ? "" : "animate-ai-float"
                } ${isHovered ? "scale-110 -translate-y-1" : "hover:scale-110"}`}
              >
                {/* Outer Glass Ring with Ambient Gradient Accent */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-white/25 bg-gradient-to-br from-white/15 via-indigo-500/10 to-amber-400/15 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.6)] group-hover:border-indigo-300/70 transition-colors"
                />
                <AIProviderLogo
                  provider={provider}
                  size={compact ? "md" : "lg"}
                  shape="circle"
                  className="relative"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tooltip / Provider Names Legend */}
      <div className="relative z-10 mt-3 pt-2.5 border-t border-white/10 min-h-[26px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        {activeHover ? (
          <div className="text-[11px] sm:text-xs text-slate-200 flex flex-wrap items-center gap-2">
            <span className="font-bold text-white">{activeHover.displayName}</span>
            <span className="text-indigo-300 font-mono text-[10px]">· {activeHover.publicDisplayStatus === "PLANNED" ? "Planned integration" : activeHover.roleTag}</span>
            <span className="text-slate-400 hidden sm:inline">— {activeHover.enabledModels.slice(0, 3).join(", ")}</span>
          </div>
        ) : showProviderNames ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
            {providers.map((p) => (
              <span
                key={p.providerId}
                className="inline-flex items-center gap-1.5 font-medium text-slate-300 hover:text-white transition-colors"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: p.brandColors.primary }}
                />
                <span>{p.shortName}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
