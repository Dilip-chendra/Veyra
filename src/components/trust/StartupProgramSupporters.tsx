"use client";

import React from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

export interface StartupProgramSupporter {
  id: "cartesia" | "backblaze";
  name: string;
  program: string;
  href: string;
  logoSrc: string;
  logoAlt: string;
  logoWidth: number;
  logoHeight: number;
  needsLightTile: boolean;
}

export const STARTUP_PROGRAM_SUPPORTERS: readonly StartupProgramSupporter[] = [
  {
    id: "cartesia",
    name: "Cartesia",
    program: "Startup Program",
    href: "https://cartesia.ai",
    logoSrc: "/ecosystem/cartesia.png",
    logoAlt: "Cartesia logo",
    logoWidth: 200,
    logoHeight: 200,
    needsLightTile: false,
  },
  {
    id: "backblaze",
    name: "Backblaze",
    program: "Flamethrower Startup Program",
    href: "https://www.backblaze.com",
    logoSrc: "/ecosystem/backblaze.png",
    logoAlt: "Backblaze logo",
    logoWidth: 512,
    logoHeight: 512,
    needsLightTile: true,
  },
] as const;

export interface StartupProgramSupportersProps {
  variant?: "horizontal" | "card" | "compact";
  theme?: "dark" | "light" | "auto";
  showHeading?: boolean;
  linkable?: boolean;
  className?: string;
}

function getThemeClasses(theme: "dark" | "light" | "auto") {
  if (theme === "light") {
    return {
      container: "bg-slate-50/90 border-slate-200/90 text-slate-900",
      heading: "text-slate-600",
      item: "bg-white border-slate-200/90 hover:border-slate-300 text-slate-900 shadow-xs",
      title: "text-slate-900",
      subtitle: "text-slate-600",
      divider: "text-slate-300",
      icon: "text-slate-400 group-hover:text-slate-600",
      compactPill: "bg-slate-100/90 border-slate-200 text-slate-800",
    };
  }

  if (theme === "auto") {
    return {
      container:
        "bg-slate-50/90 dark:bg-slate-900/75 border-slate-200 dark:border-slate-800/80 text-slate-900 dark:text-slate-100",
      heading: "text-slate-600 dark:text-slate-400",
      item: "bg-white dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 text-slate-900 dark:text-white",
      title: "text-slate-900 dark:text-white",
      subtitle: "text-slate-600 dark:text-slate-400",
      divider: "text-slate-300 dark:text-slate-600",
      icon: "text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300",
      compactPill:
        "bg-slate-100 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200",
    };
  }

  return {
    container: "bg-slate-900/70 border-slate-800/80 text-slate-100",
    heading: "text-slate-400",
    item: "bg-white/[0.02] border-white/[0.08] hover:border-white/20 text-white",
    title: "text-white",
    subtitle: "text-slate-400",
    divider: "text-slate-600",
    icon: "text-slate-500 group-hover:text-slate-300",
    compactPill: "bg-white/[0.03] border-white/10 text-slate-200",
  };
}

function LogoFrame({
  supporter,
  sizeClass,
}: {
  supporter: StartupProgramSupporter;
  sizeClass: string;
}) {
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 rounded-xl overflow-hidden select-none ${sizeClass} ${
        supporter.needsLightTile
          ? "bg-white/95 border border-slate-200/80 p-1.5"
          : "border border-white/10 p-0"
      }`}
    >
      <Image
        src={supporter.logoSrc}
        alt={supporter.logoAlt}
        width={supporter.logoWidth}
        height={supporter.logoHeight}
        unoptimized
        className="w-full h-full object-contain pointer-events-none"
      />
    </span>
  );
}

export function StartupProgramSupporters({
  variant = "horizontal",
  theme = "dark",
  showHeading = true,
  linkable = true,
  className = "",
}: StartupProgramSupportersProps) {
  const t = getThemeClasses(theme);

  if (variant === "compact") {
    return (
      <div
        data-testid="startup-program-supporters"
        data-variant="compact"
        className={`inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-3.5 py-2 rounded-2xl border ${t.compactPill} ${className}`}
      >
        {showHeading && (
          <span className={`text-[10px] sm:text-[11px] font-semibold tracking-wide uppercase ${t.heading}`}>
            Supported Through Global Startup Programs
          </span>
        )}

        <div className="inline-flex items-center gap-2.5 flex-wrap justify-center">
          {STARTUP_PROGRAM_SUPPORTERS.map((supporter, idx) => {
            const inner = (
              <span className="inline-flex items-center gap-1.5">
                <LogoFrame supporter={supporter} sizeClass="w-5 h-5 rounded-md" />
                <span className={`text-xs font-semibold tracking-tight ${t.title}`}>
                  {supporter.name}
                </span>
              </span>
            );

            return (
              <React.Fragment key={supporter.id}>
                {idx > 0 && (
                  <span aria-hidden="true" className={`text-xs font-light select-none ${t.divider}`}>
                    |
                  </span>
                )}
                {linkable ? (
                  <a
                    href={supporter.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${supporter.name} — ${supporter.program} (opens in a new tab)`}
                    className="group inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                  >
                    {inner}
                  </a>
                ) : (
                  inner
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  if (variant === "card") {
    return (
      <section
        aria-label="Supported Through Global Startup Programs"
        data-testid="startup-program-supporters"
        data-variant="card"
        className={`p-5 sm:p-6 rounded-3xl border shadow-lg space-y-4 ${t.container} ${className}`}
      >
        {showHeading && (
          <div className="flex items-center justify-between gap-2">
            <h3 className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] ${t.heading}`}>
              Supported Through Global Startup Programs
            </h3>
          </div>
        )}

        <div className="grid grid-cols-2 max-[380px]:grid-cols-1 gap-3 sm:gap-4">
          {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => {
            const cardContent = (
              <div className="flex items-center gap-3 min-w-0 w-full">
                <LogoFrame supporter={supporter} sizeClass="w-10 h-10 sm:w-11 sm:h-11" />
                <div className="min-w-0 flex-1 space-y-0.5 text-left">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-sm sm:text-[15px] font-bold tracking-tight truncate ${t.title}`}>
                      {supporter.name}
                    </span>
                    {linkable && (
                      <ArrowUpRight className={`w-3.5 h-3.5 shrink-0 transition-colors ${t.icon}`} />
                    )}
                  </div>
                  <p className={`text-[11px] sm:text-xs font-medium leading-snug ${t.subtitle}`}>
                    {supporter.program}
                  </p>
                </div>
              </div>
            );

            if (linkable) {
              return (
                <a
                  key={supporter.id}
                  href={supporter.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${supporter.name} — ${supporter.program} (opens in a new tab)`}
                  className={`group flex items-center p-3.5 sm:p-4 rounded-2xl border transition-colors ${t.item}`}
                >
                  {cardContent}
                </a>
              );
            }

            return (
              <div
                key={supporter.id}
                className={`flex items-center p-3.5 sm:p-4 rounded-2xl border ${t.item}`}
              >
                {cardContent}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // variant === "horizontal"
  return (
    <div
      data-testid="startup-program-supporters"
      data-variant="horizontal"
      className={`w-full rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3.5 ${t.container} ${className}`}
    >
      {showHeading && (
        <p className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.15em] text-center md:text-left ${t.heading}`}>
          Supported Through Global Startup Programs
        </p>
      )}

      <div className="grid grid-cols-2 max-[360px]:grid-cols-1 sm:flex sm:flex-wrap items-center justify-center md:justify-end gap-2.5 sm:gap-3">
        {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => {
          const badgeBody = (
            <div className="flex items-center gap-2.5 min-w-0">
              <LogoFrame supporter={supporter} sizeClass="w-8 h-8 sm:w-9 sm:h-9" />
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1">
                  <span className={`text-xs sm:text-sm font-bold tracking-tight truncate ${t.title}`}>
                    {supporter.name}
                  </span>
                  {linkable && (
                    <ArrowUpRight className={`w-3 h-3 shrink-0 transition-colors ${t.icon}`} />
                  )}
                </div>
                <p className={`text-[10px] sm:text-[11px] font-medium leading-tight ${t.subtitle}`}>
                  {supporter.program}
                </p>
              </div>
            </div>
          );

          if (linkable) {
            return (
              <a
                key={supporter.id}
                href={supporter.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${supporter.name} — ${supporter.program} (opens in a new tab)`}
                className={`group flex items-center px-3 py-2 rounded-xl border transition-colors ${t.item}`}
              >
                {badgeBody}
              </a>
            );
          }

          return (
            <div key={supporter.id} className={`flex items-center px-3 py-2 rounded-xl border ${t.item}`}>
              {badgeBody}
            </div>
          );
        })}
      </div>
    </div>
  );
}
