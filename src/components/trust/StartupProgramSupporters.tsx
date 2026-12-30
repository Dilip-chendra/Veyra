"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

export interface StartupProgramSupporter {
  id: "livekit" | "mongodb" | "yandex-cloud" | "cartesia" | "backblaze";
  name: string;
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
    item: "bg-white/[0.025] border-white/[0.08] hover:border-white/20 text-white",
    title: "text-white",
    icon: "text-slate-500 group-hover:text-slate-300",
    compactPill: "bg-white/[0.03] border-white/10 text-slate-200",
  };
}

function LogoMark({
  supporter,
  theme,
  sizeClass,
  wideClass,
  hasError,
  onError,
}: {
  supporter: StartupProgramSupporter;
  theme: "dark" | "light" | "auto";
  sizeClass: string;
  wideClass: string;
  hasError: boolean;
  onError: () => void;
}) {
  const effectiveSrc =
    theme !== "light" && supporter.darkLogoSrc ? supporter.darkLogoSrc : supporter.logoSrc;

  if (hasError) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-lg border border-white/15 bg-white/[0.06] text-[10px] font-bold px-2 ${
          supporter.surfaceMode === "wide_wordmark" ? wideClass : sizeClass
        }`}
      >
        {supporter.name.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  if (supporter.surfaceMode === "wide_wordmark") {
    return (
      <span className="relative inline-flex items-center justify-center max-w-full overflow-hidden select-none">
        <Image
          src={effectiveSrc}
          alt={supporter.logoAlt}
          width={supporter.logoWidth}
          height={supporter.logoHeight}
          unoptimized
          loading="lazy"
          onError={onError}
          className={`${wideClass} w-auto max-w-full object-contain pointer-events-none`}
        />
      </span>
    );
  }

  const frameStyle =
    supporter.surfaceMode === "light_tile"
      ? "bg-white/95 border border-slate-200/80 p-1"
      : supporter.surfaceMode === "dark_tile"
      ? "bg-black border border-white/15 p-0.5"
      : "bg-white/[0.04] border border-white/10 p-1";

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 rounded-lg overflow-hidden select-none ${sizeClass} ${frameStyle}`}
    >
      <Image
        src={effectiveSrc}
        alt={supporter.logoAlt}
        width={supporter.logoWidth}
        height={supporter.logoHeight}
        unoptimized
        loading="lazy"
        onError={onError}
        className="w-full h-full object-contain pointer-events-none"
      />
    </span>
  );
}

function SupporterTile({
  supporter,
  theme,
  t,
  linkable,
  hasError,
  onError,
  compactCard = false,
}: {
  supporter: StartupProgramSupporter;
  theme: "dark" | "light" | "auto";
  t: ReturnType<typeof getThemeClasses>;
  linkable: boolean;
  hasError: boolean;
  onError: () => void;
  compactCard?: boolean;
}) {
  const tileContent = (
    <div className="relative w-full h-full flex flex-col items-center justify-center text-center gap-2 min-w-0">
      {linkable && (
        <ArrowUpRight
          aria-hidden="true"
          className={`w-3 h-3 absolute top-0 right-0 transition-colors pointer-events-none ${t.icon}`}
        />
      )}
      <div
        className={`w-full flex items-center justify-center overflow-hidden px-3 ${
          compactCard ? "h-8 sm:h-9" : "h-9 sm:h-10"
        }`}
      >
        <LogoMark
          supporter={supporter}
          theme={theme}
          sizeClass={compactCard ? "w-8 h-8" : "w-9 h-9"}
          wideClass={compactCard ? "h-4 sm:h-[18px] max-w-[96px]" : "h-[18px] sm:h-5 max-w-[110px]"}
          hasError={hasError}
          onError={onError}
        />
      </div>
      <span
        className={`text-xs sm:text-[13px] font-semibold tracking-tight leading-tight text-center ${t.title}`}
      >
        {supporter.name}
      </span>
    </div>
  );

  const sharedClasses = `group relative flex items-center justify-center min-w-0 ${
    compactCard ? "min-h-[88px] p-3 rounded-xl" : "min-h-[96px] p-3.5 sm:p-4 rounded-2xl"
  } border transition-colors ${t.item}`;

  return linkable ? (
    <a
      key={supporter.id}
      href={supporter.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${supporter.name} (opens in a new tab)`}
      className={sharedClasses}
    >
      {tileContent}
    </a>
  ) : (
    <div key={supporter.id} className={sharedClasses}>
      {tileContent}
    </div>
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
        className={`w-full max-w-full flex flex-col items-center justify-center text-center gap-2.5 px-4 py-3 rounded-2xl border ${t.compactPill} ${className}`}
      >
        {showHeading && (
          <span className={`text-[10px] sm:text-[11px] font-semibold tracking-[0.18em] uppercase ${t.heading}`}>
            Supported by
          </span>
        )}

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 max-w-full">
          {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => {
            const isWide = supporter.surfaceMode === "wide_wordmark";
            const inner = (
              <span className="inline-flex items-center justify-center gap-1.5 min-w-0">
                <LogoMark
                  supporter={supporter}
                  theme={theme}
                  sizeClass="w-5 h-5 rounded-md"
                  wideClass="h-4 max-w-[84px]"
                  hasError={Boolean(erroredIds[supporter.id])}
                  onError={() => markErrored(supporter.id)}
                />
                {isWide && !erroredIds[supporter.id] ? (
                  <span className="sr-only">{supporter.name}</span>
                ) : (
                  <span className={`text-xs font-semibold tracking-tight whitespace-nowrap ${t.title}`}>
                    {supporter.name}
                  </span>
                )}
              </span>
            );

            return linkable ? (
              <a
                key={supporter.id}
                href={supporter.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${supporter.name} (opens in a new tab)`}
                className="group inline-flex items-center hover:opacity-90 transition-opacity"
              >
                {inner}
              </a>
            ) : (
              <span key={supporter.id} className="inline-flex items-center">
                {inner}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  if (variant === "card") {
    return (
      <section
        aria-label="Supported by"
        data-nosnippet
        data-testid="startup-program-supporters"
        data-variant="card"
        className={`supporter-card-shell p-4 sm:p-5 rounded-3xl border shadow-lg space-y-3.5 ${t.container} ${className}`}
      >
        {showHeading && (
          <h3 className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em] text-center ${t.heading}`}>
            Supported by
          </h3>
        )}

        <div className="supporter-card-grid">
          {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => (
            <SupporterTile
              key={supporter.id}
              supporter={supporter}
              theme={theme}
              t={t}
              linkable={linkable}
              hasError={Boolean(erroredIds[supporter.id])}
              onError={() => markErrored(supporter.id)}
              compactCard
            />
          ))}
        </div>
      </section>
    );
  }

  // variant === "horizontal" — centered heading and symmetric centered tiles across responsive breakpoints
  return (
    <section
      aria-label="Supported by"
      data-nosnippet
      data-testid="startup-program-supporters"
      data-variant="horizontal"
      className={`w-full rounded-2xl border px-4 py-4 sm:px-6 sm:py-5 flex flex-col items-center justify-center text-center gap-3.5 ${t.container} ${className}`}
    >
      {showHeading && (
        <p className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em] text-center ${t.heading}`}>
          Supported by
        </p>
      )}

      <div className="grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 w-full max-w-4xl mx-auto">
        {STARTUP_PROGRAM_SUPPORTERS.map((supporter) => (
          <SupporterTile
            key={supporter.id}
            supporter={supporter}
            theme={theme}
            t={t}
            linkable={linkable}
            hasError={Boolean(erroredIds[supporter.id])}
            onError={() => markErrored(supporter.id)}
          />
        ))}
      </div>
    </section>
  );
}
