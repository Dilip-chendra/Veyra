"use client";

import React from "react";
import Image from "next/image";
import { Sparkles, CheckCircle2 } from "lucide-react";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import { AIProviderInformationPanel } from "@/components/ai/AIProviderInformationPanel";

export function TechnologyEcosystemSection() {
  return (
    <section
      aria-labelledby="tech-ecosystem-heading"
      className="relative z-20 w-full py-12 sm:py-16 bg-transparent"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Single Unified MNC-Grade Technology Ecosystem Container */}
        <div className="relative rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-white/[0.01] backdrop-blur-xl p-6 sm:p-10 shadow-[0_8px_32px_rgba(0,0,0,0.36)] overflow-hidden">
          {/* Subtle Ambient Glow Accents */}
          <div className="absolute -top-24 -left-24 w-80 h-80 bg-emerald-500/[0.07] rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-indigo-500/[0.07] rounded-full blur-3xl pointer-events-none" />

          {/* Header Block */}
          <div className="relative z-10 text-center max-w-2xl mx-auto mb-8 sm:mb-10 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-300 border border-indigo-500/30 bg-indigo-500/10">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
              <span>OUR TECHNOLOGY ECOSYSTEM</span>
            </div>

            <h2
              id="tech-ecosystem-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight uppercase"
            >
              Powered by Leading AI Technologies
            </h2>

            <p className="text-slate-300 text-xs sm:text-sm font-normal leading-relaxed">
              Veyrai integrates advanced AI, voice and language technologies to deliver intelligent interview, assessment and career experiences.
            </p>
          </div>

          {/* Unified Logos & Integrations Dock */}
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch max-w-3xl mx-auto pt-2 pb-4">
            {/* Cartesia Integration */}
            <div className="flex items-center gap-4 sm:gap-5 p-4 sm:p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-emerald-500/30 transition-all duration-300 group">
              <div className="relative shrink-0">
                <div className="absolute -inset-1 rounded-2xl bg-emerald-500/20 blur group-hover:bg-emerald-500/30 transition-colors" />
                <Image
                  src="/ecosystem/cartesia.png"
                  alt="Cartesia"
                  width={200}
                  height={200}
                  className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl shadow-md border border-emerald-400/30 object-cover select-none pointer-events-none"
                  priority
                />
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base sm:text-lg font-bold text-white tracking-tight">Cartesia</span>
                  <span className="text-[10px] font-mono text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                    Voice AI
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Voice AI infrastructure supporting Veyrai&apos;s conversational voice experiences.
                </p>
              </div>
            </div>

            {/* Sarvam AI Integration */}
            <div className="flex items-center gap-4 sm:gap-5 p-4 sm:p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-indigo-500/30 transition-all duration-300 group">
              <div className="shrink-0 flex items-center justify-center h-12 sm:h-14 px-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] group-hover:border-indigo-400/30 transition-colors">
                <Image
                  src="/ecosystem/sarvam-ai.png"
                  alt="Sarvam AI"
                  width={202}
                  height={32}
                  className="h-6 sm:h-7 w-auto object-contain brightness-100 select-none pointer-events-none"
                  priority
                />
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base sm:text-lg font-bold text-white tracking-tight">Sarvam AI</span>
                  <span className="text-[10px] font-mono text-indigo-400 px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20">
                    Language AI
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  AI and language technologies integrated into Veyrai&apos;s platform.
                </p>
              </div>
            </div>
          </div>

          {/* Multi-Provider Ecosystem Toolbar & Expandable Transparency Panel */}
          <div className="relative z-10 mt-6 space-y-4 max-w-4xl mx-auto">
            <AIModelToolbar
              title="Integrated Multi-Model Ecosystem (Active Workflows)"
              includePlanned={false}
              interactive={true}
            />
            <AIProviderInformationPanel
              expandable={true}
              defaultExpanded={false}
              includePlanned={true}
            />
          </div>

          {/* Distinct Cartesia Startup Recognition & Status Bar */}
          <div className="relative z-10 mt-6 pt-5 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Selected for the Cartesia Startup Program</span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-400 text-[11px] font-mono">
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Core Technology Integrations</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
