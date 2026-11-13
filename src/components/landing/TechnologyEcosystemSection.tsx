"use client";

import React from "react";
import Image from "next/image";
import { Sparkles, CheckCircle2, Cpu, Mic } from "lucide-react";

export function TechnologyEcosystemSection() {
  return (
    <section
      aria-labelledby="tech-ecosystem-heading"
      className="relative z-20 w-full py-16 sm:py-24 bg-transparent border-t border-white/[0.04]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-300 border border-indigo-500/30 bg-indigo-500/10 shadow-[0_0_24px_rgba(99,102,241,0.25)]">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
            <span>OUR TECHNOLOGY ECOSYSTEM</span>
          </div>

          <h2
            id="tech-ecosystem-heading"
            className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase leading-tight"
          >
            Powered by Leading AI Technologies
          </h2>

          <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto font-normal leading-relaxed">
            Veyrai integrates advanced AI, voice and language technologies to deliver intelligent interview, assessment and career experiences.
          </p>
        </div>

        {/* Provider Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-4xl mx-auto">
          {/* Provider 1: Cartesia */}
          <div className="rounded-3xl bg-slate-900/60 border border-slate-800/80 p-6 sm:p-8 flex flex-col justify-between shadow-xl transition-all duration-300 hover:border-slate-700 hover:bg-slate-900/80 group">
            <div className="space-y-6">
              {/* Logo Frame: High-contrast white canvas preserving original brand geometry */}
              <div className="h-24 sm:h-28 w-full bg-white rounded-2xl flex items-center justify-center p-4 sm:p-6 shadow-sm border border-slate-200/90 group-hover:shadow-md transition-shadow">
                <Image
                  src="/ecosystem/cartesia.png"
                  alt="Cartesia - Voice AI Infrastructure"
                  width={1024}
                  height={537}
                  className="max-h-11 sm:max-h-12 w-auto object-contain select-none pointer-events-none"
                  priority
                />
              </div>

              {/* Provider Info */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-white tracking-tight">Cartesia</h3>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Mic className="w-3 h-3" />
                    <span>Voice AI Infrastructure</span>
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Voice AI infrastructure supporting Veyrai&apos;s conversational voice experiences.
                </p>
              </div>

              {/* Technology Capabilities */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                  Sonic-3.6 Low-Latency TTS
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                  Ink-2 Streaming STT
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                  Sub-200ms Turn-Taking
                </span>
              </div>
            </div>

            {/* Visually Distinct Startup Program Recognition */}
            <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center gap-2 text-xs text-emerald-400/90 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Selected for the Cartesia Startup Program</span>
            </div>
          </div>

          {/* Provider 2: Sarvam AI */}
          <div className="rounded-3xl bg-slate-900/60 border border-slate-800/80 p-6 sm:p-8 flex flex-col justify-between shadow-xl transition-all duration-300 hover:border-slate-700 hover:bg-slate-900/80 group">
            <div className="space-y-6">
              {/* Logo Frame: High-contrast white canvas preserving original brand geometry */}
              <div className="h-24 sm:h-28 w-full bg-white rounded-2xl flex items-center justify-center p-4 sm:p-6 shadow-sm border border-slate-200/90 group-hover:shadow-md transition-shadow">
                <Image
                  src="/ecosystem/sarvam-ai.png"
                  alt="Sarvam AI - AI and Language Technologies"
                  width={640}
                  height={480}
                  className="max-h-14 sm:max-h-16 w-auto object-contain select-none pointer-events-none"
                  priority
                />
              </div>

              {/* Provider Info */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-white tracking-tight">Sarvam AI</h3>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                    <Cpu className="w-3 h-3" />
                    <span>AI & Language Technologies</span>
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  AI and language technologies integrated into Veyrai&apos;s platform.
                </p>
              </div>

              {/* Technology Capabilities */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                  Multilingual Foundation Models
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                  Speech & Language Intelligence
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                  Enterprise Natural Dialogue
                </span>
              </div>
            </div>

            {/* Core Technology Integration Status */}
            <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center gap-2 text-xs text-indigo-400/90 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>Technology Integration</span>
            </div>
          </div>
        </div>

        {/* Legal & Brand Transparency Notice */}
        <p className="text-[11px] text-slate-500 text-center max-w-xl mx-auto mt-8 sm:mt-10 leading-relaxed font-mono">
          Veyrai integrates leading third-party AI and voice infrastructure technologies to power core assessment and dialogue capabilities. All product and brand names are trademarks of their respective holders.
        </p>
      </div>
    </section>
  );
}
