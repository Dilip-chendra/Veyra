"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ScrollWordReveal } from "@/components/motion/GsapEditorialPrimitives";

const STAGES = [
  {
    num: "01",
    title: "Your Identity Front & Center",
    detail:
      "Replace generic vendor branding with your college emblem, corporate palette, and institutional portal feel.",
  },
  {
    num: "02",
    title: "Custom AI Director Personas",
    detail:
      "Tune probing difficulty, domain focus, voice pacing, and role rubrics to match your hiring or placement standards.",
  },
  {
    num: "03",
    title: "Live Compilers & Voice Built In",
    detail:
      "Sub-200ms Cartesia voice interaction paired with real 5-language browser code execution from day one.",
  },
  {
    num: "04",
    title: "Your Own Branded Results",
    detail:
      "Deliver transcript-grounded candidate evaluations and exportable scorecards carrying your organization identity.",
  },
];

export const WhiteLabelShowcaseSection: React.FC = () => {
  return (
    <section
      id="custom-platform-engine"
      className="relative z-10 py-28 sm:py-36 px-4 sm:px-6 lg:px-10 bg-[#06070d] border-t border-white/[0.06]"
    >
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Scroll-Scrubbed Santal-Inspired Word Reveal */}
        <div className="space-y-6 max-w-5xl">
          <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-amber-300">
            YOUR BRAND · OUR INTELLIGENCE ENGINE
          </div>
          <ScrollWordReveal
            text="PUT YOUR ORGANIZATION NAME ON VEYRAI. KEEP EVERY DROP OF OUR REAL-TIME AI"
            accentText="UNDERNEATH YOUR LABEL."
            className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase tracking-[-0.03em] leading-[1.03]"
          />
          <p className="text-slate-400 text-base sm:text-lg font-light leading-relaxed max-w-2xl">
            Today, hiring teams run pipelines live inside our Employer Portal at{" "}
            <Link href="/company" className="text-white underline underline-offset-4">
              /company
            </Link>
            . Custom-domain portals extend this same verified engine so institutions and talent partners can ship under their own identity.
          </p>
        </div>

        {/* Minimalist Hairline 4-Step Architectural Grid — No Heavy Dark Card Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10">
          {STAGES.map((stage) => (
            <div key={stage.num} className="py-8 md:px-6 first:md:pl-0 last:md:pr-0 space-y-3">
              <div className="font-mono text-xs text-amber-300 tracking-widest">
                STAGE {stage.num}
              </div>
              <h3 className="text-xl font-black uppercase tracking-tight text-white">
                {stage.title}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed font-light">
                {stage.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-5">
          <Link
            href="/white-label/demo"
            className="group inline-flex items-center gap-2.5 px-7 py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-200 text-[#06070d] hover:brightness-105 transition-all"
          >
            <span>Open Interactive Brand Studio</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link
            href="/book-demo"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white underline underline-offset-8 decoration-white/25 hover:decoration-amber-300 py-2 transition-colors"
          >
            Book Platform Walkthrough
          </Link>
        </div>
      </div>
    </section>
  );
};
