"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowRight, ChevronDown, Check } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { EditorialReveal, ScrollWordReveal } from "@/components/motion/GsapEditorialPrimitives";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { StudioPlatformRequestPanel } from "@/components/whitelabel/StudioPlatformRequestPanel";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";
import { AuthAwareOrgLink } from "@/components/navigation/AuthAwareOrgLink";

const InteractiveBrandingStudio = dynamic(
  () =>
    import("@/components/whitelabel/InteractiveBrandingStudio").then(
      (mod) => mod.InteractiveBrandingStudio
    ),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[460px] border-t border-b border-white/10 animate-pulse flex items-center justify-center text-xs font-mono uppercase tracking-widest text-slate-500">
        Loading Brand Studio...
      </div>
    ),
  }
);

const STUDIO_STEPS = [
  {
    num: "01",
    title: "Choose your tools",
    desc: "Choose the AI interviews, coding tests, assessments and other features that your organisation needs.",
  },
  {
    num: "02",
    title: "Make it yours",
    desc: "Add your organisation's name, logo and colours. Preview how your own AI platform could look.",
  },
  {
    num: "03",
    title: "Work with our team",
    desc: "Tell us what you want to achieve. We will help you understand the available options and prepare your branded platform.",
  },
  {
    num: "04",
    title: "Bring it to your people",
    desc: "Offer AI-powered interviews and assessments to your students, candidates, employees or customers under your own brand.",
  },
];

const AUDIENCES = [
  {
    id: "colleges",
    num: "01",
    name: "Colleges and Universities",
    tagline: "Campus Placement Preparation",
    description:
      "Help your students prepare for placements using AI interviews, coding tests, technical assessments and personalised feedback under your institution's brand.",
    highlights: [
      "Give every student realistic voice interview practice before campus drives",
      "Support Java, Python, C, C++ and JavaScript coding exercises",
      "Present results and feedback under your college identity",
    ],
  },
  {
    id: "training",
    num: "02",
    name: "Training Institutes",
    tagline: "Career & Coding Academies",
    description:
      "Give your learners realistic interview practice and skill assessments through a platform that reflects your institute's identity.",
    highlights: [
      "Turn course lessons into spoken technical and coding practice",
      "Help instructors spot concepts where learners need extra guidance",
      "Reinforce your institute's brand across student sign-in and reports",
    ],
  },
  {
    id: "recruitment",
    num: "03",
    name: "Recruitment Agencies",
    tagline: "Consistent Candidate Screening",
    description:
      "Evaluate candidates using AI-powered interviews, coding assessments and structured reports to support better hiring decisions.",
    highlights: [
      "Ask structured technical and behavioral follow-up questions",
      "Pair spoken answers with live coding tests for clearer candidate review",
      "Share clean, structured interview results with hiring managers",
    ],
  },
  {
    id: "businesses",
    num: "04",
    name: "Businesses",
    tagline: "Hiring & Team Skill Development",
    description:
      "Explore AI-powered tools for evaluating candidates, developing employee skills and supporting your recruitment process.",
    highlights: [
      "Screen engineering and technical applicants consistently",
      "Use structured skill assessments across teams and hiring rounds",
      "Work directly with our team to match features to your goals",
    ],
  },
  {
    id: "entrepreneurs",
    num: "05",
    name: "Entrepreneurs",
    tagline: "Launch With Existing Technology",
    description:
      "Explore starting your own AI-powered interview, career development or assessment business using Veyrai's technology instead of building everything from scratch.",
    highlights: [
      "Skip months of building voice AI and coding tools on your own",
      "Focus on building relationships with colleges, companies or learners",
      "Explore platform options tailored around your brand",
    ],
  },
] as const;

const REASONS = [
  {
    num: "01",
    title: "Build less. Launch sooner.",
    desc: "Use existing AI technology instead of spending months developing an entire platform independently.",
  },
  {
    num: "02",
    title: "Make your brand stand out.",
    desc: "Create an experience that reflects your organisation's identity, colours and goals.",
  },
  {
    num: "03",
    title: "Focus on your business.",
    desc: "Spend more time serving your customers and less time worrying about building AI technology.",
  },
  {
    num: "04",
    title: "Offer more to your customers.",
    desc: "Introduce AI interviews, coding assessments, personalised feedback and other available tools to your audience.",
  },
  {
    num: "05",
    title: "Grow at your own pace.",
    desc: "Discuss the tools and platform options that match your organisation's requirements.",
  },
  {
    num: "06",
    title: "Get technology support.",
    desc: "Work with the Veyrai team to understand the available features, setup process and future possibilities.",
  },
];

const STUDIO_FAQS = [
  {
    q: "What is Veyrai Studio?",
    a: "Veyrai Studio helps organisations explore launching their own branded AI interview, assessment and hiring platforms using Veyrai's existing technology.",
  },
  {
    q: "Do I need technical knowledge?",
    a: "No. You can discuss your requirements with our team without needing to understand how AI software is developed.",
  },
  {
    q: "Can I use my own company name and logo?",
    a: "Yes. You can preview your organisation's name, logo and colours using the Brand Studio. Our team will discuss the available options for your actual platform.",
  },
  {
    q: "Who can use Veyrai Studio?",
    a: "Colleges, universities, training institutes, recruitment agencies, businesses and entrepreneurs interested in offering AI-powered interviews and assessments.",
  },
  {
    q: "What features can I choose?",
    a: "Depending on your requirements and available integrations, you can explore AI interviews, coding tests, technical assessments, feedback reports and other existing Veyrai capabilities.",
  },
  {
    q: "How much does it cost?",
    a: "Pricing depends on your requirements, selected features and expected usage. Contact our team to discuss a suitable plan.",
  },
  {
    q: "Can I use my own website address?",
    a: "Discuss your domain requirements with our team. Availability depends on current domain setup and onboarding options.",
  },
  {
    q: "How do I get started?",
    a: "Explore the Brand Studio, preview your branding and send us your requirements. Our team will help you understand the next steps.",
  },
];

export const YourStudioExperience: React.FC = () => {
  useEffect(() => {
    trackAnalyticsEvent("studio_viewed", { section: "hero" }, "studio_viewed");
  }, []);
  const artworkRef = useRef<HTMLDivElement>(null);
  const [activeAudienceId, setActiveAudienceId] =
    useState<(typeof AUDIENCES)[number]["id"]>("colleges");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const currentAudience =
    AUDIENCES.find((a) => a.id === activeAudienceId) || AUDIENCES[0];

  // Subtle pointer depth on artwork only (respects prefers-reduced-motion)
  useEffect(() => {
    const el = artworkRef.current;
    if (!el || typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const handleMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.transform = `translate3d(${(nx * -8).toFixed(2)}px, ${(ny * -6).toFixed(2)}px, 0)`;
    };
    const handleLeave = () => {
      el.style.transform = "translate3d(0px, 0px, 0)";
    };

    window.addEventListener("pointermove", handleMove, { passive: true });
    el.addEventListener("pointerleave", handleLeave, { passive: true });
    return () => {
      window.removeEventListener("pointermove", handleMove);
      el.removeEventListener("pointerleave", handleLeave);
    };
  }, []);

  return (
    <main className="veyra-grain relative flex flex-col w-full min-h-screen overflow-x-hidden bg-[#06070d] text-white">
      {/* Controlled atmospheric lighting matching artwork gold + violet tones */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-75"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle at 75% 24%, rgba(255,229,127,0.08), transparent 45%), radial-gradient(circle at 65% 30%, rgba(129,140,248,0.10), transparent 55%)",
        }}
      />

      {/* 1. HERO SECTION — Ordered for Mobile Reading Clarity + Seamless Desktop Composition */}
      <section className="relative z-10 pt-24 sm:pt-32 lg:pt-36 pb-14 sm:pb-20 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            {/* Left Copy (Desktop) / Ordered Primary Flow (Mobile) */}
            <div className="lg:col-span-6 space-y-4 sm:space-y-5 z-10">
              <div className="text-[11px] font-mono uppercase tracking-[0.26em] text-[#FFE57F]">
                VEYRAI STUDIO
              </div>

              <div className="space-y-2 sm:space-y-3">
                <h1 className="text-3xl sm:text-5xl xl:text-[64px] font-black uppercase tracking-[-0.035em] leading-[0.96] text-white">
                  YOUR BRAND.
                  <br />
                  YOUR OWN AI PLATFORM.
                </h1>
                <p className="text-xl sm:text-3xl xl:text-4xl font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100 tracking-tight">
                  Powered by Veyrai.
                </p>
              </div>

              <p className="text-sm sm:text-lg text-slate-200 font-light leading-relaxed max-w-xl">
                Launch your own AI-powered interview, assessment and hiring platform with your company name, logo and colours — without having to build the technology yourself.
              </p>

              {/* Supporting details kept with left stack on desktop, moved cleanly right after artwork on mobile */}
              <div className="hidden lg:block space-y-4">
                <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed max-w-xl">
                  Whether you run a college, training institute, recruitment agency or business, Veyrai helps you bring AI technology to your students, candidates and customers under your own brand.
                </p>
                <p className="text-sm sm:text-base font-medium text-amber-100/95 border-l-2 border-[#FFE57F]/75 pl-4">
                  You grow your business. We take care of the technology.
                </p>
              </div>

              <div className="pt-1 sm:pt-2 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                <AuthAwareOrgLink
                  href="/create-organization?type=ENTREPRENEUR_RESELLER&focus=brand"
                  label="Create Your Platform"
                  focus="brand"
                  className="group inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors min-h-[44px]"
                >
                  {(resolved) => (
                    <>
                      <span>{resolved.label}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </AuthAwareOrgLink>

                <a
                  href="#brand-studio"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 sm:py-4 rounded-xl text-xs font-mono uppercase tracking-wider text-amber-200 hover:text-white border border-amber-400/25 hover:border-amber-300/50 transition-colors min-h-[44px]"
                >
                  <span>Preview Brand Studio</span>
                </a>

                <Link
                  href="/book-demo"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 sm:py-4 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-200 hover:text-white border border-white/25 hover:border-white/45 transition-colors min-h-[44px]"
                >
                  <span>Talk to Our Team</span>
                </Link>
              </div>
            </div>

            {/* Right Supplied Conceptual Artwork — Ultra-Smooth Perimeter Vignette Melt */}
            <div className="lg:col-span-6 relative flex items-center justify-center lg:-mr-6 xl:-mr-10">
              <div
                className="pointer-events-none absolute inset-4 rounded-full bg-amber-400/12 blur-[95px]"
                aria-hidden="true"
              />
              <div
                ref={artworkRef}
                className="relative w-full transition-transform duration-300 ease-out will-change-transform"
                style={{
                  maskImage:
                    "radial-gradient(ellipse 80% 78% at 50% 48%, #000000 46%, rgba(0,0,0,0.32) 74%, transparent 95%)",
                  WebkitMaskImage:
                    "radial-gradient(ellipse 80% 78% at 50% 48%, #000000 46%, rgba(0,0,0,0.32) 74%, transparent 95%)",
                }}
              >
                <picture>
                  <source
                    media="(max-width: 639px)"
                    srcSet="/images/studio/veyrai-studio-intelligence-sm.webp"
                    type="image/webp"
                  />
                  <source
                    media="(max-width: 1023px)"
                    srcSet="/images/studio/veyrai-studio-intelligence-md.webp"
                    type="image/webp"
                  />
                  <img
                    src="/images/studio/veyrai-studio-intelligence.webp"
                    alt="Central golden AI platform core connecting universities, training institutes, recruitment rooms and businesses"
                    width={1024}
                    height={576}
                    fetchPriority="high"
                    decoding="async"
                    className="w-full h-auto block select-none"
                  />
                </picture>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(ellipse 88% 84% at 50% 48%, transparent 56%, rgba(6,7,13,0.72) 86%, #06070d 99%)",
                  }}
                />
              </div>
            </div>

            {/* Mobile Supporting Context (Step 6 after Artwork, keeping above-fold clean on phones) */}
            <div className="lg:hidden space-y-3 pt-1">
              <p className="text-sm sm:text-base text-slate-300 font-light leading-relaxed">
                Whether you run a college, training institute, recruitment agency or business, Veyrai helps you bring AI technology to your students, candidates and customers under your own brand.
              </p>
              <p className="text-sm font-medium text-amber-100/95 border-l-2 border-[#FFE57F]/75 pl-3.5">
                You grow your business. We take care of the technology.
              </p>
            </div>
          </div>

          {/* Three Core Benefits — Refined Hairline Composition (Zero Generic Cards) */}
          <div className="mt-16 sm:mt-20 pt-10 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
            <div className="space-y-1.5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-[#FFE57F]">01</span>
                <h2 className="text-lg font-black uppercase tracking-tight text-white">
                  Your Brand
                </h2>
              </div>
              <p className="text-sm text-slate-300 font-light pl-7">
                Your company name, logo and colours.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-[#FFE57F]">02</span>
                <h2 className="text-lg font-black uppercase tracking-tight text-white">
                  Our Technology
                </h2>
              </div>
              <p className="text-sm text-slate-300 font-light pl-7">
                AI interviews, coding tests, skill assessments and detailed feedback.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-[#FFE57F]">03</span>
                <h2 className="text-lg font-black uppercase tracking-tight text-white">
                  Your People
                </h2>
              </div>
              <p className="text-sm text-slate-300 font-light pl-7">
                Give your students, candidates or customers access to your own branded AI experience.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. WHAT YOUR STUDIO ACTUALLY IS */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-6 space-y-5">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              WHAT IS VEYRAI STUDIO?
            </div>
            <ScrollWordReveal
              text="YOUR OWN AI PLATFORM,"
              accentText="WITHOUT STARTING FROM SCRATCH."
              className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.03em] leading-[1.0]"
            />
          </div>

          <EditorialReveal className="lg:col-span-6 space-y-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            <p>
              Building an AI platform from the ground up takes time, money and technical expertise.
            </p>
            <p>
              Veyrai Studio gives organisations a simpler way to offer AI-powered interviews, coding tests, assessments and career development tools under their own brand.
            </p>
            <p>
              Instead of building everything yourself, you can use Veyrai&apos;s existing technology and customise the experience for your organisation.
            </p>
            <p className="text-white font-medium">
              Your customers see your brand. Veyrai provides the underlying technology.
            </p>
            <p>
              Our team works with you to understand your requirements and help you prepare the right platform for your business.
            </p>
          </EditorialReveal>
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-7xl mx-auto space-y-14">
          <EditorialReveal className="max-w-4xl space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-amber-300">
              HOW IT WORKS
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.03em] leading-[0.98] text-white">
              FROM YOUR IDEA TO{" "}
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                YOUR OWN PLATFORM.
              </span>
            </h2>
          </EditorialReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10">
            {STUDIO_STEPS.map((step) => (
              <div key={step.num} className="py-8 md:px-6 first:md:pl-0 last:md:pr-0 space-y-3">
                <div className="font-mono text-xs text-[#FFE57F] tracking-widest">
                  STEP {step.num}
                </div>
                <h3 className="text-xl font-black uppercase tracking-tight text-white">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-300 font-light leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. WHO CAN USE YOUR STUDIO — Asymmetric Interactive Switcher */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-7xl mx-auto space-y-14">
          <EditorialReveal className="max-w-3xl space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              WHO CAN USE VEYRAI STUDIO?
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.03em] leading-[0.98] text-white">
              BUILT FOR EVERY ORGANISATION{" "}
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                GROWING TALENT.
              </span>
            </h2>
          </EditorialReveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left Vertical Audience List (5 cols) */}
            <div className="lg:col-span-5 divide-y divide-white/10 border-t border-b border-white/10">
              {AUDIENCES.map((aud) => {
                const selected = aud.id === activeAudienceId;
                return (
                  <button
                    key={aud.id}
                    type="button"
                    onClick={() => setActiveAudienceId(aud.id)}
                    className="w-full text-left py-5 flex items-center justify-between gap-4 group cursor-pointer focus:outline-none"
                  >
                    <div className="flex items-baseline gap-4">
                      <span
                        className={`font-mono text-xs transition-colors ${
                          selected ? "text-[#FFE57F] font-bold" : "text-slate-600 group-hover:text-slate-400"
                        }`}
                      >
                        {aud.num}
                      </span>
                      <div>
                        <div
                          className={`text-lg sm:text-xl font-black uppercase tracking-tight transition-colors ${
                            selected ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                          }`}
                        >
                          {aud.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {aud.tagline}
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-all ${
                        selected
                          ? "text-[#FFE57F] opacity-100 translate-x-0"
                          : "text-slate-600 opacity-0 -translate-x-2 group-hover:opacity-60 group-hover:translate-x-0"
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Right Active Audience Story (7 cols) */}
            <div className="lg:col-span-7 lg:pl-10 lg:border-l border-white/10 space-y-6">
              <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#FFE57F]">
                {currentAudience.num} · {currentAudience.tagline}
              </div>
              <h3 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
                {currentAudience.name}
              </h3>
              <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed max-w-2xl">
                {currentAudience.description}
              </p>
              <ul className="space-y-3 pt-2 border-t border-white/10">
                {currentAudience.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-slate-300">
                    <Check className="w-4 h-4 text-[#FFE57F] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <Link
                  href={`/book-demo?type=${encodeURIComponent(currentAudience.name)}`}
                  className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-200 hover:text-white underline underline-offset-8 decoration-amber-300/40"
                >
                  <span>Discuss This Setup With Us</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. WHY ORGANISATIONS CHOOSE YOUR STUDIO */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-amber-300">
              WHY VEYRAI STUDIO?
            </div>
            <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight leading-[0.98] text-white">
              SIMPLE TOOLS.{" "}
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                REAL VALUE.
              </span>
            </h2>
          </div>

          <div className="lg:col-span-8 divide-y divide-white/10 border-t border-b border-white/10">
            {REASONS.map((reason) => (
              <div
                key={reason.num}
                className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-baseline"
              >
                <div className="sm:col-span-5 flex items-baseline gap-3">
                  <span className="font-mono text-xs text-slate-500">{reason.num}</span>
                  <h3 className="text-lg font-black uppercase tracking-tight text-white">
                    {reason.title}
                  </h3>
                </div>
                <p className="sm:col-span-7 text-sm sm:text-base text-slate-300 font-light leading-relaxed">
                  {reason.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. EMBEDDED INTERACTIVE BRAND STUDIO (#brand-studio) */}
      <section
        id="brand-studio"
        className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06] scroll-mt-20"
      >
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-3xl space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              BRAND STUDIO
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.03em] leading-[0.98] text-white">
              SEE YOUR BRAND{" "}
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                COME TO LIFE.
              </span>
            </h2>
            <p className="text-base text-slate-300 font-light leading-relaxed">
              Add your organisation&apos;s name, upload your logo and choose your colours. See how your own AI platform could look before taking the next step.
            </p>
          </div>

          <InteractiveBrandingStudio />
          <StudioPlatformRequestPanel />
        </div>
      </section>

      {/* BUILD YOURSELF VS VEYRAI STUDIO — Transparent Engineering & Time Comparison */}
      <section className="relative z-10 py-20 sm:py-24 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="max-w-3xl space-y-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              REALISTIC COMPARISON
            </div>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
              Build In-House{" "}
              <span className="font-serif italic font-normal text-[#FFE57F]">
                vs Launch on Veyrai Studio.
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 border-t border-b border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10">
            <div className="py-7 md:pr-10 space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Building Your Own System From Scratch
              </div>
              <ul className="space-y-2.5 text-sm text-slate-300 font-light">
                <li>• 6–12 months of hiring senior Voice AI, WebRTC, and full-stack engineers.</li>
                <li>• Managing multi-language code sandboxes, turn-taking latency, and evaluation drift yourself.</li>
                <li>• Ongoing cloud scaling, prompt reliability, and security compliance overhead.</li>
              </ul>
            </div>
            <div className="py-7 md:pl-10 space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-[#FFE57F]">
                Launching Under Your Brand With Veyrai Studio
              </div>
              <ul className="space-y-2.5 text-sm text-slate-200 font-light">
                <li>• Live branded portal at <span className="font-mono text-amber-200">veyrai.world/p/your-name</span> once approved.</li>
                <li>• Your logo, accent colours, welcome banner, and enabled modules without writing code.</li>
                <li>• Transparent agreements with Veyrai maintaining the AI core — supported by Cartesia, Backblaze, LiveKit, MongoDB, and Yandex Cloud technology support programs.</li>
              </ul>
            </div>
          </div>

          <div className="pt-8">
            <StartupProgramSupporters variant="horizontal" theme="dark" />
          </div>
        </div>
      </section>

      {/* 7. FREQUENTLY ASKED QUESTIONS */}
      <section className="relative z-10 py-24 sm:py-28 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-slate-400">
              CLEAR ANSWERS
            </div>
            <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
              FREQUENTLY ASKED{" "}
              <span className="font-serif italic font-normal text-[#FFE57F]">
                QUESTIONS.
              </span>
            </h2>
          </div>

          <div className="divide-y divide-white/10 border-t border-b border-white/10">
            {STUDIO_FAQS.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div key={item.q} className="py-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    aria-expanded={open}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-base sm:text-lg font-bold text-white">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                        open ? "rotate-180 text-[#FFE57F]" : ""
                      }`}
                    />
                  </button>
                  {open && (
                    <p className="mt-3 text-sm sm:text-base text-slate-300 font-light leading-relaxed max-w-2xl">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. FINAL CALL TO ACTION */}
      <section className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 border-t border-white/[0.06]">
        <div className="max-w-5xl mx-auto space-y-6">
          <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-[-0.03em] leading-[0.95] text-white">
            YOUR BRAND. YOUR OPPORTUNITY.
          </h2>
          <p className="text-2xl sm:text-4xl font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
            Let&apos;s build something together.
          </p>
          <p className="text-base sm:text-lg text-slate-300 font-light max-w-2xl leading-relaxed">
            Bring AI-powered interviews, assessments and career development to your audience under your own brand. Start by exploring what your platform could look like.
          </p>
          <div className="pt-3 flex flex-wrap items-center gap-4">
            <AuthAwareOrgLink
              href="/create-organization?type=ENTREPRENEUR_RESELLER&focus=brand"
              label="Create Your Platform"
              focus="brand"
              className="group inline-flex items-center gap-2.5 px-7 py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors"
            >
              {(resolved) => (
                <>
                  <span>{resolved.label}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </AuthAwareOrgLink>
            <Link
              href="/book-demo"
              className="inline-flex items-center gap-2 px-6 py-4 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-200 hover:text-white border border-white/20 hover:border-white/40 transition-colors"
            >
              <span>Talk to Our Team</span>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
};
