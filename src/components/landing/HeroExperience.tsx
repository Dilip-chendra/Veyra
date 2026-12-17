"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Sparkles,
  Shield,
  Cpu,
  Zap,
  Radio,
} from "lucide-react";
import { AIProviderOrbit } from "@/components/ai/AIProviderOrbit";
import { FoundingAccessHero } from "@/components/promotions/FoundingAccessHero";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";

const TYPEWRITER_PHRASES = [
  "YOUR SYSTEM ARCHITECTURE.",
  "YOUR CODE & DATA STRUCTURES.",
  "YOUR EXACT RESUME CLAIMS.",
  "YOUR PROBLEM-SOLVING LOGIC.",
];

export function HeroExperience() {
  const [selectedPersona] = useState<"marcus" | "elena">("marcus");

  useEffect(() => {
    try {
      if (typeof window !== "undefined" && localStorage.getItem("veyra_user")) {
        fetch("/api/auth/session")
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.user) {
              if (data.user.role === "CANDIDATE" && !window.location.search.includes("preview")) {
                window.location.replace("/dashboard");
              }
            } else {
              try {
                localStorage.removeItem("veyra_user");
              } catch {}
            }
          })
          .catch(() => {});
      }
    } catch {}
  }, []);

  // Typewriter effect state for headline - initialized with first phrase to prevent CLS
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [headlineText, setHeadlineText] = useState(TYPEWRITER_PHRASES[0]);
  const [isDeleting, setIsDeleting] = useState(false);

  // Typewriter effect state for active inquiry probe
  const [probeText, setProbeText] = useState(
    "Walk me through how your system handles high-scale load and the most critical architectural trade-off you faced."
  );

  const personas = {
    marcus: {
      name: "Marcus Vance",
      role: "VP of Engineering",
      experience: "Ex-Staff Distributed Systems",
      photo: "/avatars/interviewer_male.jpg",
      activeProbe: "Walk me through how your system handles high-scale load and the most critical architectural trade-off you faced.",
      contextTag: "System Architecture · Scalability",
      turnNumber: "Turn 03"
    },
    elena: {
      name: "Elena Rostova",
      role: "Principal Architect",
      experience: "Cloud Platforms & Infrastructure",
      photo: "/avatars/interviewer_female.jpg",
      activeProbe: "When traffic surges rapidly during peak hours, what backpressure strategy prevents database exhaustion and cascading failures?",
      contextTag: "System Resilience · Fault Tolerance",
      turnNumber: "Turn 04"
    }
  };

  const current = personas[selectedPersona];

  // 1. Headline Typewriter Effect Loop
  useEffect(() => {
    const fullPhrase = TYPEWRITER_PHRASES[headlineIndex];
    const typingSpeed = isDeleting ? 30 : 60;

    let dwellTimer: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      if (!isDeleting) {
        if (headlineText.length < fullPhrase.length) {
          setHeadlineText(fullPhrase.slice(0, headlineText.length + 1));
        } else {
          dwellTimer = setTimeout(() => setIsDeleting(true), 4800);
        }
      } else {
        if (headlineText.length > 0) {
          setHeadlineText(fullPhrase.slice(0, headlineText.length - 1));
        } else {
          setIsDeleting(false);
          setHeadlineIndex((prev) => (prev + 1) % TYPEWRITER_PHRASES.length);
        }
      }
    }, typingSpeed);

    return () => {
      clearTimeout(timer);
      if (dwellTimer) clearTimeout(dwellTimer);
    };
  }, [headlineText, isDeleting, headlineIndex]);

  return (
    <section 
      className="relative z-10 min-h-[92vh] flex flex-col justify-center pt-28 pb-20 px-4 sm:px-6 lg:px-8 bg-transparent text-white overflow-hidden"
    >
      {/* Background ambient lighting */}
      <div 
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1000px] h-[600px] pointer-events-none rounded-full blur-[160px] opacity-25"
        style={{
          background: "radial-gradient(ellipse at center, rgba(99, 102, 241, 0.45) 0%, rgba(147, 51, 234, 0.2) 40%, transparent 70%)"
        }}
      />
      <div 
        className="absolute top-2/3 right-1/4 w-[600px] h-[400px] pointer-events-none rounded-full blur-[180px] opacity-15"
        style={{
          background: "radial-gradient(ellipse at center, rgba(56, 189, 248, 0.3) 0%, transparent 70%)"
        }}
      />

      <div className="relative max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start lg:pt-4">
          
          {/* Left Column: Hero Narrative & Controls */}
          <div className="lg:col-span-7 flex flex-col items-start text-left z-10">
            {/* Monolithic Kinetic Headline with Stable Fixed Container */}
            <div className="w-full min-h-[160px] sm:min-h-[200px] md:min-h-[230px] flex flex-col justify-start">
              <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-[-0.035em] leading-[1.04] text-white drop-shadow-[0_4px_30px_rgba(0,0,0,0.8)] break-words">
                <span className="block text-sm sm:text-base font-mono tracking-widest uppercase text-indigo-400 mb-3 font-bold">
                  Veyrai — The Human AI Interviewer
                </span>
                THE INTERVIEW <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-indigo-100 to-slate-400">
                  ADAPTS TO{" "}
                </span>
                <br className="sm:hidden" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100 font-serif italic tracking-tight">
                  {headlineText}
                </span>
                <span className="inline-block w-1 sm:w-1.5 h-8 sm:h-12 bg-amber-400 animate-pulse ml-1 align-middle" />
              </h1>
            </div>

            {/* Subhead with commercial + individual positioning */}
            <p className="mt-5 text-base sm:text-lg text-slate-200 font-medium leading-relaxed max-w-2xl">
              AI that empowers talent. Technology that empowers businesses.
            </p>
            <p className="mt-2.5 text-sm sm:text-base text-slate-300 font-light leading-relaxed max-w-2xl">
              One intelligent platform for career development, technical assessments, recruitment, and white-label AI experiences—powered by sub-200ms conversational voice and AST code inspection.
            </p>

            {/* Primary Ecosystem Showcase: Above the Fold */}
            <div className="mt-6 w-full max-w-2xl space-y-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-indigo-300">
                  <Cpu className="w-3.5 h-3.5 text-amber-300" />
                  <span>THE INTELLIGENCE BEHIND VEYRAI</span>
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  One Platform. Multiple Leading AI Models. Endless Possibilities.
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  Veyrai brings together advanced AI models and voice technologies to power intelligent interviews, technical assessments, career preparation and hiring experiences.
                </p>
              </div>
              <AIProviderOrbit label="Explore the AI technologies powering Veyrai" />
            </div>

            {/* Autonomous Evaluators Showcase Deck */}
            <div className="mt-8 w-full max-w-2xl space-y-3">
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                  <span className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-widest text-indigo-300">
                    Autonomous Engineering Directors
                  </span>
                </div>
                <span className="text-[10px] sm:text-[11px] font-mono text-slate-400">
                  Sub-200ms Neural Turn Latency
                </span>
              </div>

              {/* Twin Evaluators Showcase (Non-clickable, Transparent Background, Seamless MNC Aesthetics) */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full">
                
                {/* Marcus Vance Profile */}
                <div
                  data-testid="persona-marcus"
                  className="relative text-left p-3.5 sm:p-4 rounded-2xl border border-white/10 bg-transparent flex flex-col justify-start select-none transition-colors duration-200 hover:border-white/20 cursor-default"
                >
                  {/* Top Row: Avatar with subtle active indicator */}
                  <div className="flex items-center justify-between gap-2 w-full mb-3">
                    <div className="relative">
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border border-white/20 shadow-md">
                        <Image
                          src="/avatars/interviewer_male.jpg"
                          alt="Marcus Vance"
                          width={56}
                          height={56}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center">
                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      </span>
                    </div>

                    <span className="text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-wider text-indigo-400/90">
                      Lead Director
                    </span>
                  </div>

                  {/* Identity Details */}
                  <div className="space-y-0.5">
                    <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight leading-tight">
                      Marcus Vance
                    </h4>
                    <p className="text-[11px] sm:text-xs font-semibold text-indigo-300 line-clamp-1">
                      VP of Engineering
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-slate-400 line-clamp-1 font-mono">
                      Ex-Staff Distributed Systems
                    </p>
                  </div>
                </div>

                {/* Elena Rostova Profile */}
                <div
                  data-testid="persona-elena"
                  className="relative text-left p-3.5 sm:p-4 rounded-2xl border border-white/10 bg-transparent flex flex-col justify-start select-none transition-colors duration-200 hover:border-white/20 cursor-default"
                >
                  {/* Top Row: Avatar with subtle active indicator */}
                  <div className="flex items-center justify-between gap-2 w-full mb-3">
                    <div className="relative">
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border border-white/20 shadow-md">
                        <Image
                          src="/avatars/interviewer_female.jpg"
                          alt="Elena Rostova"
                          width={56}
                          height={56}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center">
                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      </span>
                    </div>

                    <span className="text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-wider text-purple-400/90">
                      Principal Architect
                    </span>
                  </div>

                  {/* Identity Details */}
                  <div className="space-y-0.5">
                    <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight leading-tight">
                      Elena Rostova
                    </h4>
                    <p className="text-[11px] sm:text-xs font-semibold text-purple-300 line-clamp-1">
                      Principal Architect
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-slate-400 line-clamp-1 font-mono">
                      Cloud Platforms & Resilience
                    </p>
                  </div>
                </div>

              </div>

              {/* Mobile Live Inquiry Probe Preview */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-transparent border border-white/10 backdrop-blur-sm shadow-lg">
                <div className="flex items-center justify-between text-[10px] font-mono mb-1.5">
                  <div className="flex items-center gap-1.5 text-indigo-300 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                    <span>MARCUS VANCE · OPENING INQUIRY</span>
                  </div>
                  <span className="text-emerald-400 font-mono text-[9px] sm:text-[10px] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Sub-200ms Voice Turn
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-200 italic font-serif leading-relaxed line-clamp-2">
                  &ldquo;{probeText}&rdquo;
                  <span className="inline-block w-1 h-3 bg-amber-400 animate-pulse ml-0.5 align-middle" />
                </p>
              </div>
            </div>

            {/* Primary Action Button Suite */}
            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full max-w-2xl">
              <Link
                href="/signup"
                className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl font-black text-sm sm:text-base text-white overflow-hidden transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] shadow-[0_0_35px_rgba(99,102,241,0.45)] border border-white/20 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 cursor-pointer"
              >
                {/* Subtle shimmer effect */}
                <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform pointer-events-none" />

                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <span className="font-extrabold tracking-tight">
                  Start Free Practice
                </span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                href="/business"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl font-bold text-xs sm:text-sm text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/20 transition-colors"
              >
                <span>Explore Business Solutions</span>
              </Link>

              <Link
                href="/white-label/demo"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-4 rounded-2xl font-serif italic text-sm text-amber-200 hover:text-white bg-transparent hover:bg-amber-400/10 border border-amber-400/25 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Put Your Brand On It</span>
              </Link>
            </div>

            {/* High-Tech Spec Pills Bar */}
            <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-4 text-[10px] sm:text-xs font-mono text-slate-300 pt-5 border-t border-white/10 w-full max-w-2xl">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10">
                <Cpu className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="truncate">Sonic-3.6 Neural Voice</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10">
                <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">Evidence-Grounded Grading</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10">
                <Zap className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span className="truncate">Sub-200ms Turn Latency</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10">
                <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse shrink-0" />
                <span className="truncate">AST Code Scrutiny</span>
              </div>
            </div>

          </div>

          {/* Right Column: Static Focal Interviewer Stage + Founding Access 8 Months Free Offer */}
          <div 
            className="lg:col-span-5 flex flex-col items-center justify-center w-full space-y-4"
          >
            {/* Top context badge */}
            <div className="w-full max-w-[420px] mb-3 flex items-center justify-between text-xs font-mono text-slate-400 px-1">
              <span className="text-slate-400">Autonomous Director</span>
              <div className="flex items-center gap-1.5 text-emerald-400 text-[11px]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Active Cognition</span>
              </div>
            </div>

            {/* Focal Portrait Card */}
            <div 
              className="relative w-full max-w-[420px] rounded-3xl border border-white/20 bg-transparent p-2.5 shadow-2xl shadow-black/80"
            >
              
              {/* Photo Viewport */}
              <div className="relative aspect-[4/4.7] w-full rounded-2xl overflow-hidden bg-slate-950 border border-white/10">
                <Image
                  src={current.photo}
                  alt={current.name}
                  fill
                  sizes="(max-width: 768px) 90vw, 420px"
                  className="object-cover object-top filter brightness-[0.98] contrast-[1.05]"
                  priority
                />

                {/* Subtle dark gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#06070d] via-transparent to-black/25 pointer-events-none" />

                {/* Top Status Overlay */}
                <div className="absolute top-3 left-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-mono text-white shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{current.turnNumber} · ACTIVE EVALUATOR</span>
                </div>

                {/* Sleek Live Typing Probe Overlay at bottom of portrait */}
                <div className="absolute bottom-3 left-3 right-3 p-3.5 rounded-xl bg-black/80 backdrop-blur-md border border-white/15 shadow-xl min-h-[96px] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-indigo-300 uppercase tracking-wider mb-1">
                      <span className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                        Active Inquiry Probe
                      </span>
                      <span className="text-slate-400">{current.contextTag}</span>
                    </div>
                    <p className="text-xs sm:text-[13px] text-white font-medium leading-snug italic font-serif">
                      &ldquo;{probeText}&rdquo;
                      <span className="inline-block w-1 h-3 bg-amber-400 animate-pulse ml-0.5 align-middle" />
                    </p>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span className="text-slate-200 font-semibold">{current.name}</span>
                    <span>{current.role}</span>
                  </div>
                </div>

              </div>

            </div>

            {/* Bottom feature pill */}
            <div className="w-full max-w-[420px] flex items-center justify-between text-xs font-mono text-slate-400 px-1">
              <span className="text-slate-400">Sub-200ms Turn-Taking</span>
              <span className="text-indigo-400">Zero Scripting Engine</span>
            </div>

            {/* Founding Access Hero Offer Card (Immediately Visible Above Fold) */}
            <FoundingAccessHero className="max-w-[440px]" />

          </div>

        </div>

        {/* Centered Supported By Ecosystem Strip */}
        <div className="mt-8 sm:mt-10 flex justify-center w-full">
          <StartupProgramSupporters
            variant="compact"
            theme="dark"
            className="w-fit max-w-full px-5 sm:px-7 py-3 mx-auto"
          />
        </div>
      </div>
    </section>
  );
}
