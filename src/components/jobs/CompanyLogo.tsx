"use client";

import React, { useState } from "react";
import Image from "next/image";

export function getCompanyInitials(name: string): string {
  if (!name || !name.trim()) return "CO";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    const single = words[0];
    return single.slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

export interface CompanyLogoProps {
  company: {
    name: string;
    logoUrl?: string | null;
    slug?: string;
    logoBackground?: string | null;
  };
  background?: "LIGHT" | "DARK" | "TRANSPARENT" | "white" | "black" | "dark" | string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  priority?: boolean;
}

const SIZE_CONFIGS = {
  xs: { box: "w-7 h-7 rounded-lg text-[10px]", img: 24 },
  sm: { box: "w-9 h-9 rounded-xl text-xs", img: 32 },
  md: { box: "w-12 h-12 rounded-xl text-sm", img: 44 },
  lg: { box: "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl text-lg sm:text-xl", img: 68 },
  xl: { box: "w-24 h-24 rounded-3xl text-2xl", img: 88 },
};

export function CompanyLogo({
  company,
  background,
  size = "md",
  className = "",
  priority = false,
}: CompanyLogoProps) {
  const [imgError, setImgError] = useState(false);
  const config = SIZE_CONFIGS[size] || SIZE_CONFIGS.md;
  const initials = getCompanyInitials(company?.name || "Company");

  const hasValidLogo = Boolean(company?.logoUrl && !imgError);

  const bgTheme = (
    background ||
    company?.logoBackground ||
    "LIGHT"
  ).toUpperCase();

  let containerBg = "bg-white border-slate-200/90 shadow-sm";
  if (bgTheme === "DARK" || bgTheme === "BLACK") {
    containerBg = "bg-[#090d16] border-white/10 shadow-sm";
  } else if (bgTheme === "TRANSPARENT") {
    containerBg = "bg-slate-900/40 border-white/5";
  }

  return (
    <div
      className={`relative flex items-center justify-center ${
        hasValidLogo ? containerBg : "bg-slate-900 border-white/10"
      } border overflow-hidden shrink-0 select-none ${config.box} ${className}`}
    >
      {hasValidLogo ? (
        <Image
          src={company.logoUrl!}
          alt={`${company.name || "Company"} logo`}
          width={config.img}
          height={config.img}
          priority={priority}
          unoptimized
          onError={() => setImgError(true)}
          className="w-full h-full object-contain p-1.5 transition-transform duration-300"
        />
      ) : (
        <span
          className="font-mono font-black text-slate-300 tracking-wider flex items-center justify-center w-full h-full bg-gradient-to-br from-slate-800 to-slate-950"
          title={company?.name || "Company"}
        >
          {initials}
        </span>
      )}
    </div>
  );
}
