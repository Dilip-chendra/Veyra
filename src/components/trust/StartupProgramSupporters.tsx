"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

export interface StartupProgramSupporter {
  id: "livekit" | "mongodb" | "yandex-cloud" | "cartesia" | "backblaze";
  name: string;
  program: string;
  href: string;
  logoSrc: string;
  darkLogoSrc?: string;
  logoAlt: string;
  logoWidth: number;
  logoHeight: number;
  surfaceMode?: "default" | "light_tile" | "dark_tile" | "wide_wordmark";
}

export const STARTUP_PROGRAM_SUPPORTERS: readonly StartupProgramSupporter[] = [
  {
    id: "livekit",
    name: "LiveKit",
    program: "Startup Support",
    href: "https://livekit.io",
    logoSrc: "/ecosystem/livekit.png",
    logoAlt: "LiveKit logo",
    logoWidth: 180,
    logoHeight: 180,
    surfaceMode: "dark_tile",
  },
  {
    id: "mongodb",
    name: "MongoDB",
    program: "Startup Support",
    href: "https://www.mongodb.com",
    logoSrc: "/ecosystem/mongodb.png",
    darkLogoSrc: "/ecosystem/mongodb-dark.png",
    logoAlt: "MongoDB logo",
    logoWidth: 1014,
    logoHeight: 268,
    surfaceMode: "wide_wordmark",
  },
  {
    id: "yandex-cloud",
    name: "Yandex Cloud",
    program: "Cloud Support",
    href: "https://yandex.cloud",
    logoSrc: "/ecosystem/yandex-cloud.png",
    logoAlt: "Yandex Cloud logo",
    logoWidth: 918,
    logoHeight: 918,
    surfaceMode: "default",
  },
  {
    id: "cartesia",
    name: "Cartesia",
    program: "Startup Program",
    href: "https://cartesia.ai",
    logoSrc: "/ecosystem/cartesia.png",
    logoAlt: "Cartesia logo",
    logoWidth: 200,
    logoHeight: 200,
    surfaceMode: "dark_tile",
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
    surfaceMode: "light_tile",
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
      icon: "text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300",
      compactPill:
        "bg-slate-100 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200",
    };
  }

  return {
    container: "bg-[#0a0f1d]/80 border-white/[0.08] text-slate-100",
    heading: "text-slate-400",
    item: "bg-white/[0.025] border-white/[0.08] hover:border-white/20 hover:bg-white/[0.04] text-white",
    title: "text-white",
    icon: "text-slate-500 group-hover:text-slate-300",
    compactPill: "bg-white/[0.03] border-white/10 text-slate-200",
  };
}

function LogoMark({
  supporter,
  theme,
  compact = false,
  hasError,
  onError,
}: {
  supporter: StartupProgramSupporter;
  theme: "dark" | "light" | "auto";
  compact?: boolean;
  hasError: boolean;
  onError: () => void;
}) {
  const effectiveSrc =
    theme !== "light" && supporter.darkLogoSrc ? supporter.darkLogoSrc : supporter.logoSrc;

  if (hasError) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-lg border border-white/15 bg-white/[0.06] font-bold ${
          compact ? "h-6 px-2 text-[9px]" : "h-9 px-2.5 text-[11px]"
        }`}
      >
        {supporter.name.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  if (supporter.surfaceMode === "wide_wordmark") {
    return (
      <span
        className={`relative flex items-center justify-center overflow-hidden max-w-full select-none ${
          compact ? "h-6 w-20" : "h-9 w-full max-w-[116px]"
        }`}
      >
        <Image
          src={effectiveSrc}
          alt={supporter.logoAlt}
          width={supporter.logoWidth}
          height={supporter.logoHeight}
          unoptimized
          loading="eager"
          onError={onError}
          className={`w-auto object-contain pointer-events-none ${
            compact ? "max-h-4 max-w-[74px]" : "max-h-6 max-w-[104px]"
          }`}
        />
      </span>
    );
  }

  const frameStyle =
    supporter.surfaceMode === "light_tile"
      ? "bg-white/95 border border-slate-200/80 p-1"
      : supporter.surfaceMode === "dark_tile"
      ? "bg-black border border-white/15 p-0.5"
      : "bg-white/[0.05] border border-white/10 p-1";

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 rounded-lg overflow-hidden select-none ${
        compact ? "w-6 h-6" : "w-9 h-9"
      } ${frameStyle}`}
    >
      <Image
        src={effectiveSrc}
        alt={supporter.logoAlt}
        width={supporter.logoWidth}
        height={supporter.logoHeight}
        unoptimized
        loading="eager"
        onError={onError}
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
  const [erroredIds, setErroredIds] = useState<Record<string, boolean>>({});
  const markErrored = (id: string) =>
    setErroredIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));

  if (variant === "compact") {
    return (
      <div
        data-testid="startup-program-supporters"
        data-variant="compact"
        className={`w-full max-w-full flex flex-col items-center justify-center gap-2.5 px-4 py-3 rounded-2xl border text-center ${t.compactPill} ${className}`}
      >
        {showHeading && (
          <span className={`text-[10px] sm:text-[11px] font-semibold tracking-[0.18em] uppercase ${t.heading}`}>
            Supported by
          </span>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 max-w-full">
          {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => {
            const tileBody = (
              <span className="flex flex-col items-center justify-center gap-1 min-w-[66px] sm:min-w-[78px]">
                <span className="h-6 flex items-center justify-center w-full overflow-hidden">
                  <LogoMark
                    supporter={supporter}
                    theme={theme}
                    compact
                    hasError={Boolean(erroredIds[supporter.id])}
                    onError={() => markErrored(supporter.id)}
                  />
                </span>
                <span className={`text-[11px] font-semibold tracking-tight whitespace-nowrap leading-none ${t.title}`}>
                  {supporter.name}
                </span>
              </span>
            );

            return linkable ? (
              <a
                key={supporter.id}
                href={supporter.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${supporter.name} — ${supporter.program} (opens in a new tab)`}
                className={`group inline-flex items-center justify-center px-2.5 py-2 rounded-xl border transition-colors ${t.item}`}
              >
                {tileBody}
              </a>
            ) : (
              <span
                key={supporter.id}
                className={`inline-flex items-center justify-center px-2.5 py-2 rounded-xl border ${t.item}`}
              >
                {tileBody}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  const wrapperPadding = variant === "card" ? "p-4 sm:p-5 rounded-3xl shadow-lg space-y-4" : "rounded-2xl px-4 py-4 sm:px-6 sm:py-5 space-y-4";

  return (
    <section
      aria-label="Supported by"
      data-testid="startup-program-supporters"
      data-variant={variant}
      className={`veyrai-supporters-container w-full border text-center ${wrapperPadding} ${t.container} ${className}`}
    >
      {showHeading && (
        <div className="flex items-center justify-center">
          <h3 className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] ${t.heading}`}>
            Supported by
          </h3>
        </div>
      )}

      <div className="veyrai-supporters-grid">
        {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => {
          const cardBody = (
            <div className="flex flex-col items-center justify-center gap-2.5 w-full min-w-0">
              <div className="h-9 w-full flex items-center justify-center overflow-hidden">
                <LogoMark
                  supporter={supporter}
                  theme={theme}
                  hasError={Boolean(erroredIds[supporter.id])}
                  onError={() => markErrored(supporter.id)}
                />
              </div>
              <span className={`text-xs sm:text-sm font-semibold tracking-tight text-center leading-tight truncate max-w-full ${t.title}`}>
                {supporter.name}
              </span>
            </div>
          );

          return linkable ? (
            <a
              key={supporter.id}
              href={supporter.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${supporter.name} — ${supporter.program} (opens in a new tab)`}
              className={`group relative flex flex-col items-center justify-center min-h-[96px] px-3 py-4 rounded-2xl border transition-colors min-w-0 overflow-hidden ${t.item}`}
            >
              <ArrowUpRight
                aria-hidden="true"
                className={`absolute top-2.5 right-2.5 w-3.5 h-3.5 transition-colors opacity-60 group-hover:opacity-100 ${t.icon}`}
              />
              {cardBody}
            </a>
          ) : (
            <div
              key={supporter.id}
              className={`flex flex-col items-center justify-center min-h-[96px] px-3 py-4 rounded-2xl border min-w-0 overflow-hidden ${t.item}`}
            >
              {cardBody}
            </div>
          );
        })}
      </div>
    </section>
  );
}
