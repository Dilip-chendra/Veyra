"use client";

import React from "react";
import Image from "next/image";
import type { AIProviderSpec } from "@/lib/ai/providerRegistry";

interface AIProviderLogoProps {
  provider: AIProviderSpec;
  size?: "xs" | "sm" | "md" | "lg";
  shape?: "circle" | "rounded";
  className?: string;
  priority?: boolean;
}

const SIZE_MAP = {
  xs: { box: "w-6 h-6 p-1", wide: "h-6 px-1.5 py-1" },
  sm: { box: "w-8 h-8 p-1.5", wide: "h-8 px-2 py-1" },
  md: { box: "w-11 h-11 p-2", wide: "h-11 px-3 py-1.5" },
  lg: { box: "w-14 h-14 sm:w-16 sm:h-16 p-2.5 sm:p-3", wide: "h-14 px-4 py-2" },
};

export function AIProviderLogo({
  provider,
  size = "md",
  shape = "circle",
  className = "",
  priority = false,
}: AIProviderLogoProps) {
  const isWideWordmark = provider.providerId === "sarvam";
  const dims = SIZE_MAP[size];

  const surfaceStyle =
    provider.logoSurface === "light_frosted"
      ? "bg-white/95 border-white/60 shadow-[0_2px_12px_rgba(255,255,255,0.12)]"
      : provider.logoSurface === "dark_obsidian"
      ? "bg-[#0c101d]/95 border-white/15 shadow-[0_4px_20px_rgba(0,0,0,0.45)]"
      : "bg-slate-900/90 border-white/15";

  if (isWideWordmark && shape === "rounded") {
    return (
      <div
        className={`relative inline-flex items-center justify-center shrink-0 rounded-xl border ${dims.wide} bg-[#0c101d]/95 border-white/15 overflow-hidden select-none ${className}`}
      >
        <Image
          src={provider.logoAsset}
          alt={provider.displayName}
          width={provider.logoWidth}
          height={provider.logoHeight}
          priority={priority}
          loading="eager"
          unoptimized
          className="h-3.5 sm:h-4 w-auto object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 border backdrop-blur-md transition-transform duration-300 select-none overflow-hidden ${
        shape === "circle" ? "rounded-full" : "rounded-xl"
      } ${dims.box} ${surfaceStyle} ${className}`}
      style={{
        boxShadow: `0 0 22px -4px ${provider.brandColors.glow}`,
      }}
    >
      <Image
        src={provider.logoAsset}
        alt={provider.displayName}
        width={provider.logoWidth}
        height={provider.logoHeight}
        priority={priority}
        loading="eager"
        unoptimized
        className={`w-full h-full object-contain ${
          provider.providerId === "cartesia" || provider.providerId === "moonshot"
            ? "rounded-full"
            : ""
        }`}
      />
    </div>
  );
}
