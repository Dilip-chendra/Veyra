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
  CheckCircle2,
} from "lucide-react";

const TYPEWRITER_PHRASES = [
  "YOUR SYSTEM ARCHITECTURE.",
  "YOUR CODE & DATA STRUCTURES.",
  "YOUR EXACT RESUME CLAIMS.",
  "YOUR PROBLEM-SOLVING LOGIC.",
];

export function HeroExperience() {
  const [selectedPersona, setSelectedPersona] = useState<"marcus" | "elena">("marcus");

  // Typewriter effect state for headline - initialized with first phrase to prevent CLS
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [headlineText, setHeadlineText] = useState(TYPEWRITER_PHRASES[0]);
  const [isDeleting, setIsDeleting] = useState(false);

  // Typewriter effect state for active inquiry probe - initialized with full probe to prevent CLS
  const [probeText, setProbeText] = useState(
    "Walk me through how your system handles high-scale load and the most critical architectural trade-off you faced."
  );
  const hasMountedProbeRef = useRef(false);

  const personas = {
    marcus: {
      name: "Marcus Vance",
      role: "VP of Engineering",
      experience: "Ex-Staff Distributed Systems",
      domainTag: "System Architecture & Scale",
      photo: "/avatars/interviewer_male.jpg",
      activeProbe: "Walk me through how your system handles high-scale load and the most critical architectural trade-off you faced.",
      contextTag: "System Architecture · Scalability",
      turnNumber: "Turn 03"
    },
    elena: {
      name: "Elena Rostova",
      role: "Principal Architect",
      experience: "Cloud Platforms & Infrastructure",
      domainTag: "Resilience & Cloud Platforms",
      photo: "/avatars/interviewer_female.jpg",
      activeProbe: "When traffic surges rapidly during peak hours, what backpressure strategy prevents database exhaustion and cascading failures?",
      contextTag: "System Resilience · Fault Tolerance",
      turnNumber: "Turn 04"
    }
  };

  const current = personas[selectedPersona];

  // 1. Headline Typewriter Effect Loop with comfortable reading pacing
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

  // 2. Active Probe Typewriter Effect (only retypes when persona actually switches)
  useEffect(() => {
    if (!hasMountedProbeRef.current) {
      hasMountedProbeRef.current = true;
      return;
    }
    setProbeText("");
    let charIdx = 0;
    const probe = current.activeProbe;

    const interval = setInterval(() => {
      if (charIdx <= probe.length) {
        setProbeText(probe.slice(0, charIdx));
        charIdx++;
      } else {
        clearInterval(interval);
      }
    }, 24);

    return () => clearInterval(interval);
  }, [selectedPersona, current.activeProbe]);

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

            {/* Subhead with strict product philosophy */}
            <p className="mt-6 text-base sm:text-lg md:text-xl text-slate-300 font-light leading-relaxed max-w-2xl">
              Veyrai doesn&apos;t just ask questions. Veyrai <strong className="text-white font-semibold underline decoration-indigo-500/50 underline-offset-4">interviews you</strong>. 
              An autonomous engineering director that inspects your actual code, listens to your architectural choices, 
              and interrogates edge cases in real time with sub-200ms voice turn latency.
            </p>

            {/* Persona Selector Deck: World-Class Trending Twin Cards */}
            <div className="mt-8 w-full max-w-2xl space-y-3">
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                  <span className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-widest text-indigo-300">
                    Choose Your Evaluator
                  </span>
                </div>
                <span className="text-[10px] sm:text-[11px] font-mono text-slate-400">
                  Sub-200ms Neural Turn Latency
                </span>
              </div>

              {/* Twin Evaluator Interactive Cards */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full">
                
                {/* Marcus Vance Card */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedPersona("marcus")}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedPersona("marcus"); }}
                  className={`group relative text-left p-3 sm:p-4 rounded-2xl border transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer select-none active:scale-[0.98] ${
                    selectedPersona === "marcus"
                      ? "bg-gradient-to-b from-indigo-950/80 via-slate-900/95 to-slate-950 border-indigo-500/90 shadow-[0_0_35px_rgba(99,102,241,0.32)] ring-1 ring-indigo-400/50"
                      : "bg-slate-900/40 hover:bg-slate-900/75 border-white/10 hover:border-white/20"
                  }`}
                >
                  {/* Subtle active spotlight */}
                  {selectedPersona === "marcus" && (
                    <div className="absolute top-0 right-0 w-36 h-36 bg-indigo-500/15 rounded-full blur-2xl pointer-events-none" />
                  )}

                  {/* Top Row: Avatar + Selection Pill */}
                  <div className="flex items-center justify-between gap-2 w-full mb-3">
                    <div className="relative">
                      <div className={`w-11 h-11 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border-2 transition-all duration-300 ${
                        selectedPersona === "marcus"
                          ? "border-indigo-400 shadow-[0_0_16px_rgba(99,102,241,0.6)] scale-105"
                          : "border-white/20 group-hover:border-white/40"
                      }`}>
                        <Image
                          src="/avatars/interviewer_male.jpg"
                          alt="Marcus Vance"
                          width={56}
                          height={56}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      {selectedPersona === "marcus" && (
                        <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        </span>
                      )}
                    </div>

                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider border transition-all flex items-center gap-1 ${
                      selectedPersona === "marcus"
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm"
                        : "bg-white/5 text-slate-400 border-white/10 group-hover:text-slate-200 group-hover:border-white/20"
                    }`}>
                      {selectedPersona === "marcus" ? (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Active</span>
                        </>
                      ) : (
                        <span>Select</span>
                      )}
                    </span>
                  </div>

                  {/* Identity Details */}
                  <div className="space-y-0.5 mb-3">
                    <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight leading-tight">
                      Marcus Vance
                    </h4>
                    <p className="text-[11px] sm:text-xs font-semibold text-indigo-300 line-clamp-1">
                      VP of Engineering
                    </p>
                    <p className="text-[10px] text-slate-400 line-clamp-1 font-mono">
                      Ex-Staff Distributed Systems
                    </p>
                  </div>

                  {/* Focus Badge */}
                  <div className="pt-2 border-t border-white/5">
                    <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-200 font-medium bg-white/[0.04] px-2.5 py-1 rounded-lg border border-white/5 w-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <span className="truncate">System Architecture</span>
                    </div>
                  </div>
                </div>

                {/* Elena Rostova Card */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedPersona("elena")}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedPersona("elena"); }}
                  className={`group relative text-left p-3 sm:p-4 rounded-2xl border transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer select-none active:scale-[0.98] ${
                    selectedPersona === "elena"
                      ? "bg-gradient-to-b from-purple-950/80 via-slate-900/95 to-slate-950 border-purple-500/90 shadow-[0_0_35px_rgba(168,85,247,0.32)] ring-1 ring-purple-400/50"
                      : "bg-slate-900/40 hover:bg-slate-900/75 border-white/10 hover:border-white/20"
                  }`}
                >
                  {/* Subtle active spotlight */}
                  {selectedPersona === "elena" && (
                    <div className="absolute top-0 right-0 w-36 h-36 bg-purple-500/15 rounded-full blur-2xl pointer-events-none" />
                  )}

                  {/* Top Row: Avatar + Selection Pill */}
                  <div className="flex items-center justify-between gap-2 w-full mb-3">
                    <div className="relative">
                      <div className={`w-11 h-11 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border-2 transition-all duration-300 ${
                        selectedPersona === "elena"
                          ? "border-purple-400 shadow-[0_0_16px_rgba(168,85,247,0.6)] scale-105"
                          : "border-white/20 group-hover:border-white/40"
                      }`}>
                        <Image
                          src="/avatars/interviewer_female.jpg"
                          alt="Elena Rostova"
                          width={56}
                          height={56}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      {selectedPersona === "elena" && (
                        <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        </span>
                      )}
                    </div>

                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider border transition-all flex items-center gap-1 ${
                      selectedPersona === "elena"
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm"
                        : "bg-white/5 text-slate-400 border-white/10 group-hover:text-slate-200 group-hover:border-white/20"
                    }`}>
                      {selectedPersona === "elena" ? (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Active</span>
                        </>
                      ) : (
                        <span>Select</span>
                      )}
                    </span>
                  </div>

                  {/* Identity Details */}
                  <div className="space-y-0.5 mb-3">
                    <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight leading-tight">
                      Elena Rostova
                    </h4>
                    <p className="text-[11px] sm:text-xs font-semibold text-purple-300 line-clamp-1">
                      Principal Architect
                    </p>
                    <p className="text-[10px] text-slate-400 line-clamp-1 font-mono">
                      Cloud Platforms & Resilience
                    </p>
                  </div>

                  {/* Focus Badge */}
                  <div className="pt-2 border-t border-white/5">
                    <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-200 font-medium bg-white/[0.04] px-2.5 py-1 rounded-lg border border-white/5 w-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                      <span className="truncate">Cloud Platforms</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Mobile Live Inquiry Probe Preview */}
              <div className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-slate-900/90 via-indigo-950/40 to-slate-900/90 border border-white/10 backdrop-blur-md shadow-lg">
                <div className="flex items-center justify-between text-[10px] font-mono mb-1.5">
                  <div className="flex items-center gap-1.5 text-indigo-300 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                    <span>{current.name.toUpperCase()} · OPENING INQUIRY</span>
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

            {/* Primary Action Button Suite: Trending Luminous Shimmer CTA */}
            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full max-w-2xl">
              <Link
                href="/signup"
                className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-black text-sm sm:text-base text-white overflow-hidden transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] shadow-[0_0_35px_rgba(99,102,241,0.45)] border border-white/20 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 cursor-pointer"
              >
                {/* Subtle shimmer effect */}
                <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform pointer-events-none" />

                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <span className="font-extrabold tracking-tight">
                  Launch Live Interview with {selectedPersona === "marcus" ? "Marcus" : "Elena"}
                </span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                href="/pricing"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl font-bold text-xs sm:text-sm text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800/80 border border-white/10 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Free Trial Included</span>
              </Link>
            </div>

            {/* High-Tech Spec Pills Bar: Ultra-Clean Responsive Glass Grid */}
            <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-4 text-[10px] sm:text-xs font-mono text-slate-400 pt-5 border-t border-white/10 w-full max-w-2xl">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/5">
                <Cpu className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="truncate">Sonic-3.6 Neural Voice</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/5">
                <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">Zero Hallucination</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/5">
                <Zap className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span className="truncate">Sub-200ms Turn Latency</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/5">
                <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse shrink-0" />
                <span className="truncate">AST Code Scrutiny</span>
              </div>
            </div>

          </div>

          {/* Right Column: Static Focal Interviewer Stage */}
          <div 
            className="lg:col-span-5 flex flex-col items-center justify-center w-full"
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
              className="relative w-full max-w-[420px] rounded-3xl border border-white/20 bg-gradient-to-b from-white/[0.12] to-white/[0.02] p-2.5 shadow-2xl shadow-black/80"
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
            <div className="w-full max-w-[420px] mt-3 flex items-center justify-between text-xs font-mono text-slate-400 px-1">
              <span className="text-slate-400">Sub-200ms Turn-Taking</span>
              <span className="text-indigo-400">Zero Scripting Engine</span>
            </div>

          </div>

        </div>
      </div>
    </section>
  );
}
