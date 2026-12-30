"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, ChevronDown, Mic } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { EditorialReveal, ScrollWordReveal } from "@/components/motion/GsapEditorialPrimitives";
import { AuthAwareOrgLink } from "@/components/navigation/AuthAwareOrgLink";

export interface CommercialSectionCard {
  title: string;
  description: string;
  badge?: string;
}

export interface CommercialPageProps {
  eyebrow: string;
  headline: string;
  italicWord?: string;
  subheadline: string;
  heroVisual?: {
    src: string;
    alt: string;
    width?: number;
    height?: number;
  };
  primaryCta: { label: string; href: string; focus?: "api" | "brand" | "assessments" };
  secondaryCta?: { label: string; href: string };
  tertiaryCta?: { label: string; href: string };
  statusNotice?: string;
  capabilitiesTitle: string;
  capabilitiesSubtitle: string;
  capabilities: CommercialSectionCard[];
  workflowsTitle: string;
  workflows: Array<{ step: string; title: string; detail: string }>;
  faqs?: Array<{ q: string; a: string }>;
  breadcrumbs?: Array<{ name: string; path: string }>;
  jsonLdSchema?: Record<string, unknown>;
  children?: React.ReactNode;
}

export const CommercialPageLayout: React.FC<CommercialPageProps> = ({
  eyebrow,
  headline,
  italicWord,
  subheadline,
  heroVisual,
  primaryCta,
  secondaryCta,
  tertiaryCta,
  statusNotice,
  capabilitiesTitle,
  capabilitiesSubtitle,
  capabilities,
  workflowsTitle,
  workflows,
  faqs,
  breadcrumbs,
  jsonLdSchema,
  children,
}) => {
  const breadcrumbJsonLd =
    breadcrumbs && breadcrumbs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: breadcrumbs.map((b, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            name: b.name,
            item: b.path === "/" || b.path === "" ? "https://veyrai.world" : `https://veyrai.world${b.path}`,
          })),
        }
      : null;
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const activeCap = capabilities[selectedIdx] || capabilities[0];

  // Automatically emphasize final 2 words with signature Hero serif italic when italicWord isn't explicitly passed
  const words = headline.trim().split(/\s+/);
  const splitPoint = Math.max(1, words.length - 2);
  const leadHeadline = italicWord ? headline : words.slice(0, splitPoint).join(" ");
  const accentHeadline = italicWord || words.slice(splitPoint).join(" ");

  return (
    <main className="veyra-grain relative flex flex-col w-full min-h-screen overflow-x-hidden bg-[#06070d] text-white">
      {jsonLdSchema && <JsonLd data={jsonLdSchema} />}
      {breadcrumbJsonLd && <JsonLd data={breadcrumbJsonLd} />}

      {/* Clean Architectural Ambient Glow (NO noisy crossing wireframe text occlusion) */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle at 78% 18%, rgba(99,102,241,0.14), transparent 45%), radial-gradient(circle at 18% 55%, rgba(255,229,127,0.06), transparent 40%)",
        }}
      />

      {/* Asymmetric Monolithic Editorial Hero */}
      <section className="relative z-10 pt-28 sm:pt-36 lg:pt-40 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-10 border-b border-white/[0.06]">
        {heroVisual ? (
          <div className="max-w-7xl mx-auto space-y-10 lg:space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)] gap-10 xl:gap-14 items-center">
              <div className="space-y-5 sm:space-y-6 min-w-0">
                <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
                  {eyebrow}
                </div>

                <h1 className="text-3xl sm:text-5xl xl:text-[3.4rem] 2xl:text-[4rem] font-black uppercase tracking-[-0.035em] leading-[0.96] text-white break-words">
                  {leadHeadline}{" "}
                  <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                    {accentHeadline}
                  </span>
                </h1>

                <p className="text-base sm:text-lg lg:text-xl text-slate-300 font-light leading-relaxed max-w-2xl">
                  {subheadline}
                </p>

                {statusNotice && (
                  <div className="pt-1 text-xs font-mono text-amber-200/90 border-l-2 border-amber-300/70 pl-4 max-w-2xl">
                    {statusNotice}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <AuthAwareOrgLink
                    href={primaryCta.href}
                    label={primaryCta.label}
                    focus={primaryCta.focus}
                    className="group inline-flex items-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors"
                  >
                    {(resolved) => (
                      <>
                        <span>{resolved.label}</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </AuthAwareOrgLink>
                  {secondaryCta && (
                    <Link
                      href={secondaryCta.href}
                      className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white underline underline-offset-8 decoration-white/25 hover:decoration-amber-300 py-3 transition-colors"
                    >
                      {secondaryCta.label}
                    </Link>
                  )}
                  {tertiaryCta && (
                    <Link
                      href={tertiaryCta.href}
                      className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-white underline underline-offset-8 decoration-white/20 hover:decoration-white/50 py-3 transition-colors"
                    >
                      {tertiaryCta.label}
                    </Link>
                  )}
                </div>
              </div>

              {/* Right Category-Specific Visual Stage (4:3 preserved proportions) */}
              <div className="relative w-full animate-fadeUp motion-reduce:animate-none">
                {/* Subtle Emerald Ambient Glow behind frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-[2rem] bg-radial from-emerald-500/[0.12] via-emerald-500/[0.03] to-transparent blur-2xl opacity-85"
                />
                <div
                  className="group relative w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/[0.12] bg-[#0a0f18] shadow-2xl shadow-black/75 transition-all duration-500 ease-out lg:hover:-translate-y-0.5 lg:hover:border-emerald-400/25 motion-reduce:transition-none motion-reduce:transform-none"
                  style={{ aspectRatio: `${heroVisual.width ?? 1024} / ${heroVisual.height ?? 768}` }}
                >
                  <Image
                    src={heroVisual.src}
                    alt={heroVisual.alt}
                    width={heroVisual.width ?? 1024}
                    height={heroVisual.height ?? 768}
                    priority
                    loading="eager"
                    unoptimized
                    sizes="(max-width: 1023px) 100vw, 45vw"
                    className="w-full h-full object-contain transition-transform duration-700 ease-out lg:group-hover:scale-[1.015] motion-reduce:transition-none motion-reduce:transform-none"
                  />
                  {/* Gentle Edge Blending Gradients */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06070d]/45 via-transparent to-[#06070d]/15"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl sm:rounded-3xl ring-1 ring-inset ring-white/[0.06]"
                  />
                </div>
              </div>
            </div>

            {/* Compact Editorial Architecture Specs Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-7 border-t border-white/[0.07]">
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-500">
                  VOICE INFRASTRUCTURE
                </div>
                <div className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Cartesia Streaming Voice Core
                </div>
              </div>
              <div className="space-y-1 sm:border-l sm:border-white/10 sm:pl-6">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-500">
                  CODE VERIFICATION
                </div>
                <div className="text-base sm:text-lg font-serif italic text-amber-200">
                  5 Languages · Live Coding Tests
                </div>
              </div>
              <div className="space-y-1 sm:border-l sm:border-white/10 sm:pl-6">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-500">
                  GRADING STANDARD
                </div>
                <div className="text-sm text-slate-300">
                  Verbatim transcript citations &amp; structured rubrics
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-end">
            <div className="lg:col-span-8 space-y-6">
              <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
                {eyebrow}
              </div>

              <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black uppercase tracking-[-0.035em] leading-[0.94] text-white">
                {leadHeadline}{" "}
                <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                  {accentHeadline}
                </span>
              </h1>

              <p className="text-base sm:text-xl text-slate-300 font-light leading-relaxed max-w-2xl">
                {subheadline}
              </p>

              {statusNotice && (
                <div className="pt-1 text-xs font-mono text-amber-200/90 border-l-2 border-amber-300/70 pl-4 max-w-2xl">
                  {statusNotice}
                </div>
              )}

              <div className="pt-3 flex flex-wrap items-center gap-4">
                <AuthAwareOrgLink
                  href={primaryCta.href}
                  label={primaryCta.label}
                  focus={primaryCta.focus}
                  className="group inline-flex items-center gap-2.5 px-7 py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors"
                >
                  {(resolved) => (
                    <>
                      <span>{resolved.label}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </AuthAwareOrgLink>
                {secondaryCta && (
                  <Link
                    href={secondaryCta.href}
                    className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white underline underline-offset-8 decoration-white/25 hover:decoration-amber-300 py-3 transition-colors"
                  >
                    {secondaryCta.label}
                  </Link>
                )}
                {tertiaryCta && (
                  <Link
                    href={tertiaryCta.href}
                    className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-white underline underline-offset-8 decoration-white/20 hover:decoration-white/50 py-3 transition-colors"
                  >
                    {tertiaryCta.label}
                  </Link>
                )}
              </div>
            </div>

            {/* Right Editorial Metadata Rail */}
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/10 pt-6 lg:pt-0 lg:pl-8 space-y-5">
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-500">
                  VOICE INFRASTRUCTURE
                </div>
                <div className="text-2xl font-black text-white tracking-tight">Cartesia Streaming Voice</div>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-500">
                  CODE VERIFICATION
                </div>
                <div className="text-lg font-serif italic text-amber-200">
                  5 Languages · Live Coding Tests
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-500">
                  GRADING STANDARD
                </div>
                <div className="text-sm text-slate-300">
                  Verbatim transcript citations &amp; structured rubrics
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Interactive Split Capability Stage — ZERO Identical Box Card Grids */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto space-y-14">
          <EditorialReveal className="max-w-3xl space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              CAPABILITIES IN DEPTH
            </div>
            <ScrollWordReveal
              as="h2"
              text={capabilitiesTitle.toUpperCase()}
              className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.03em] leading-[1.02]"
            />
            <p className="text-sm sm:text-base text-slate-400 font-light">
              {capabilitiesSubtitle}
            </p>
          </EditorialReveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left Clickable Hairline Index (6 cols) */}
            <div className="lg:col-span-6 divide-y divide-white/10 border-t border-b border-white/10">
              {capabilities.map((cap, idx) => {
                const isSelected = idx === selectedIdx;
                return (
                  <button
                    key={cap.title}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className="w-full text-left py-5 flex items-baseline justify-between gap-4 group cursor-pointer focus:outline-none"
                  >
                    <div className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={`font-mono text-xs shrink-0 transition-colors ${
                          isSelected ? "text-[#FFE57F] font-bold" : "text-slate-600 group-hover:text-slate-400"
                        }`}
                      >
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`text-lg sm:text-xl font-bold tracking-tight transition-colors ${
                          isSelected ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                        }`}
                      >
                        {cap.title}
                      </span>
                    </div>
                    {cap.badge && (
                      <span
                        className={`text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                          isSelected ? "text-[#FFE57F]" : "text-slate-600"
                        }`}
                      >
                        {cap.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right Sticky Architectural Spotlight Stage (6 cols) */}
            {activeCap && (
              <div className="lg:col-span-6 lg:sticky lg:top-28 rounded-2xl border border-white/12 bg-[#090c16] p-7 sm:p-10 space-y-6">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-amber-300">
                  <span>FEATURE {String(selectedIdx + 1).padStart(2, "0")}</span>
                  <span>{activeCap.badge || "VEYRAI CORE"}</span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
                  {activeCap.title}
                </h3>

                <p className="text-base text-slate-300 leading-relaxed font-light">
                  {activeCap.description}
                </p>

                <div className="pt-5 border-t border-white/10 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
                    <Mic className="w-3.5 h-3.5" />
                    <span>Built on Veyrai Autonomous Interrogation Core</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Check className="w-3.5 h-3.5 text-[#FFE57F]" />
                    <span>Zero generic script prompts · Transcript-grounded evaluation</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Optional Embedded Slot (Brand Studio etc.) */}
      {children}

      {/* Clean Architectural Timeline — Vertical Hairline Columns */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              EXECUTION SEQUENCE
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white">
              {workflowsTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 border-t border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10">
            {workflows.map((wf) => (
              <div key={wf.step} className="py-8 md:px-8 first:md:pl-0 last:md:pr-0 space-y-3">
                <div className="text-xs font-mono font-bold text-[#FFE57F] tracking-widest">
                  STEP {wf.step}
                </div>
                <h3 className="text-xl font-black uppercase tracking-tight text-white">
                  {wf.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed font-light">{wf.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Optional Editorial Accordion FAQs */}
      {faqs && faqs.length > 0 && (
        <section className="relative z-10 py-24 px-4 sm:px-6 lg:px-10 border-b border-white/[0.06]">
          <div className="max-w-4xl mx-auto space-y-8">
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
              Frequently Asked{" "}
              <span className="font-serif italic font-normal text-amber-200">Questions</span>
            </h2>
            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {faqs.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      aria-expanded={open}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-base font-bold text-white">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          open ? "rotate-180 text-[#FFE57F]" : ""
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="mt-3 text-sm text-slate-400 leading-relaxed max-w-2xl">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <Footer />
    </main>
  );
};
