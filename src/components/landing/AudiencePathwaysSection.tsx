"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { EditorialReveal } from "@/components/motion/GsapEditorialPrimitives";

const PATHWAYS = [
  {
    id: "individuals",
    index: "01",
    label: "Veyrai For Individuals",
    headline: "YOUR SKILLS.",
    italicAccent: "YOUR FUTURE.",
    tag: "Students • Job seekers • Professionals",
    summary:
      "Prepare for interviews, discover your strengths and prove what you can do.",
    highlights: [
      "AI interviews and live coding.",
      "Resume Intelligence and skill reports.",
      "Jobs and internship discovery.",
    ],
    primary: { label: "Start Practicing Free", href: "/signup" },
    secondary: { label: "Explore Student Hub", href: "/students" },
    stageTitle: "LIVE ADAPTIVE SESSION",
    stageSubtitle: "Marcus Vance · Systems & Coding",
    stageLine:
      "\"Your Redis cache absorbs read spikes cleanly—now tell me what breaks if two producers race the fallback write.\"",
  },
  {
    id: "business",
    index: "02",
    label: "Veyrai For Business",
    headline: "HIRE FOR SKILLS.",
    italicAccent: "NOT JUST RÉSUMÉS.",
    tag: "Companies • Institutions • Recruiters",
    summary:
      "Assess candidates, identify skill gaps and develop talent with evidence-backed AI assessments.",
    highlights: [
      "Assess talent at scale.",
      "Understand candidate strengths and gaps.",
      "Manage assessments in one workspace.",
    ],
    primary: { label: "Explore Business Solutions", href: "/business" },
    secondary: { label: "Talk to Our Team", href: "/book-demo" },
    stageTitle: "STRUCTURED INTERVIEW RESULTS",
    stageSubtitle: "Verified Shortlist Calibration",
    stageLine:
      "\"Evaluates concurrency safety, distributed tradeoffs, and live coding—delivering clear interview results before senior panel time.\"",
  },
  {
    id: "custom",
    index: "03",
    label: "Your Own Platform",
    headline: "YOUR BRAND.",
    italicAccent: "OUR TECHNOLOGY.",
    tag: "White-label • APIs • Integrations",
    summary:
      "Launch your own AI assessment platform without building the technology from scratch.",
    highlights: [
      "Customize your branding.",
      "Configure AI interviews and assessments.",
      "Integrate through partner APIs.",
    ],
    primary: { label: "Create Your Platform", href: "/white-label/demo" },
    secondary: { label: "How Custom Platforms Work", href: "/white-label" },
    stageTitle: "BRAND STUDIO PREVIEW",
    stageSubtitle: "Custom branding",
    stageLine:
      "Your logo. Your learners. Your platform.",
  },
] as const;

export const AudiencePathwaysSection: React.FC = () => {
  const [activeId, setActiveId] = useState<(typeof PATHWAYS)[number]["id"]>("custom");
  const current = PATHWAYS.find((p) => p.id === activeId) || PATHWAYS[0];

  return (
    <section
      id="audience-pathways"
      className="relative z-10 py-20 sm:py-28 px-4 sm:px-6 lg:px-10 bg-[#06070d]/95 border-t border-white/[0.06]"
    >
      <div className="max-w-7xl mx-auto">
        <EditorialReveal className="max-w-4xl mb-14 sm:mb-20 space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
            02 / AI INFRASTRUCTURE
          </div>
          <h2 className="text-4xl sm:text-6xl lg:text-7xl font-black text-white tracking-[-0.03em] leading-[0.95] uppercase">
            ONE AI ENGINE.
            <br />
            <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
              THREE WAYS TO GROW.
            </span>
          </h2>
          <p className="text-slate-400 text-base sm:text-lg max-w-2xl leading-relaxed font-light">
            Use Veyrai, empower your organization, or launch your own branded AI assessment platform.
          </p>
        </EditorialReveal>

        {/* Interactive Split Showcase — Zero Bento Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Spine Index Switcher (5 cols) */}
          <div className="lg:col-span-5 divide-y divide-white/10 border-t border-b border-white/10">
            {PATHWAYS.map((item) => {
              const selected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  className="w-full text-left py-6 sm:py-7 flex items-start gap-5 group cursor-pointer focus:outline-none"
                >
                  <span
                    className={`font-mono text-xs tracking-widest mt-1.5 transition-colors ${
                      selected ? "text-[#FFE57F] font-bold" : "text-slate-600 group-hover:text-slate-400"
                    }`}
                  >
                    {item.index}
                  </span>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xl sm:text-2xl font-black uppercase tracking-tight transition-colors ${
                          selected ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                        }`}
                      >
                        {item.label}
                      </span>
                      <ArrowRight
                        className={`w-4 h-4 transition-all duration-300 ${
                          selected
                            ? "text-[#FFE57F] translate-x-0 opacity-100"
                            : "text-slate-600 -translate-x-2 opacity-0 group-hover:opacity-60 group-hover:translate-x-0"
                        }`}
                      />
                    </div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      {item.tag}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Dynamic Editorial Stage (7 cols) */}
          <div className="lg:col-span-7 relative pl-0 lg:pl-8 lg:border-l border-white/10 space-y-8">
            <div className="space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-amber-300">
                {current.index} · {current.tag}
              </div>
              <h3 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-[0.96] text-white">
                {current.headline}{" "}
                <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                  {current.italicAccent}
                </span>
              </h3>
              <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed max-w-2xl">
                {current.summary}
              </p>
            </div>

            {/* Clean Architectural Callout Quote — No Box Spam */}
            <div className="py-5 pl-6 border-l-2 border-[#FFE57F]/70 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-400">
                {current.stageTitle} — {current.stageSubtitle}
              </div>
              <p className="font-serif italic text-lg sm:text-xl text-amber-100/95 leading-snug">
                {current.stageLine}
              </p>
            </div>

            {/* Capabilities Bullet Lines */}
            <ul className="space-y-2.5">
              {current.highlights.map((pt) => (
                <li key={pt} className="flex items-start gap-3 text-sm text-slate-300">
                  <Check className="w-4 h-4 text-[#FFE57F] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <Link
                href={current.primary.href}
                className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors"
              >
                <span>{current.primary.label}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href={current.secondary.href}
                className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white underline underline-offset-8 decoration-white/25 hover:decoration-[#FFE57F] transition-colors py-2"
              >
                {current.secondary.label}
              </Link>
            </div>
          </div>
        </div>

        {/* Concise Veyrai DELTA Skill Verification Callout */}
        <div className="mt-14 pt-8 border-t border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#FFE57F]">
              VEYRAI DELTA · ADAPTIVE SKILL VERIFICATION
            </div>
            <p className="text-base sm:text-lg font-semibold text-white">
              Verify skills once. Assess what is missing. Reduce unnecessary repeated interviews.
            </p>
          </div>
          <Link
            href="/delta"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/15 bg-white/[0.04] hover:border-[#FFE57F]/50 text-xs font-bold text-[#FFE57F] shrink-0 transition-colors"
          >
            <span>Explore Skill Passport</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
};
