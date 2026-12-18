"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Cpu, Sparkles, ExternalLink, Info } from "lucide-react";
import { AIProviderRegistry, type AIProviderSpec } from "@/lib/ai/providerRegistry";
import { AIProviderLogo } from "./AIProviderLogo";

interface AIProviderInformationPanelProps {
  expandable?: boolean;
  defaultExpanded?: boolean;
  includePlanned?: boolean;
  title?: string;
  className?: string;
}

function ProviderGroupCard({
  heading,
  subtitle,
  providers,
}: {
  heading: string;
  subtitle: string;
  providers: AIProviderSpec[];
}) {
  if (providers.length === 0) return null;

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-slate-950/60 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-white/[0.06] pb-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">{heading}</h4>
        <span className="text-[11px] text-slate-400">{subtitle}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {providers.map((p) => (
          <div
            key={p.providerId}
            className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-start gap-3"
          >
            <AIProviderLogo provider={p} size="md" shape="circle" className="mt-0.5" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">{p.displayName}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase ${
                      p.isIntegrated
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {p.isIntegrated ? "Active" : "Planned"}
                  </span>
                </div>
                <a
                  href={p.documentationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-slate-400 hover:text-indigo-300 inline-flex items-center gap-1"
                >
                  <span>Docs</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>

              <p className="text-[11px] text-slate-300 leading-relaxed">{p.shortDescription}</p>

              {p.enabledModels.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {p.enabledModels.slice(0, 4).map((m) => (
                    <span
                      key={m}
                      className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-950/60 border border-indigo-800/50 text-indigo-200"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}

              <div className="text-[10px] text-slate-400">
                Used in: <span className="text-slate-300">{p.associatedFeatures.join(", ")}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AIProviderInformationPanel({
  expandable = true,
  defaultExpanded = false,
  includePlanned = true,
  title = "AI Technology Ecosystem & Architecture Transparency",
  className = "",
}: AIProviderInformationPanelProps) {
  const [expanded, setExpanded] = useState(!expandable || defaultExpanded);
  const grouped = AIProviderRegistry.getProvidersByCategory();

  return (
    <div
      className={`rounded-3xl border border-white/[0.08] bg-slate-900/80 backdrop-blur-md p-4 sm:p-6 space-y-4 shadow-xl ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-indigo-300 font-bold">
            <Cpu className="w-3.5 h-3.5 text-indigo-400" />
            <span>Multi-Model Orchestration Architecture</span>
          </div>
          <h3 className="text-sm sm:text-base font-bold text-white">{title}</h3>
        </div>

        {expandable && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-semibold text-indigo-200 transition-colors cursor-pointer self-start sm:self-center"
          >
            <span>{expanded ? "Hide Provider Breakdown" : "Explore AI Technology Ecosystem"}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-4 pt-2">
          {grouped.directProviders.length > 0 && (
            <ProviderGroupCard
              heading="A. Direct AI Providers (Founder Override Active)"
              subtitle="Explicitly approved external structured text inference"
              providers={grouped.directProviders}
            />
          )}
          <ProviderGroupCard
            heading="A. Voice & Speech Infrastructure"
            subtitle="Low-latency neural Sonic-3.6 TTS & Ink-2 streaming STT via Cartesia"
            providers={grouped.voiceSpeechInfrastructure}
          />
          <ProviderGroupCard
            heading="B. Models Verified Through Cartesia Managed Agents"
            subtitle="Live real-time dialogue LLMs orchestrated inside Cartesia /v1/agents/models"
            providers={grouped.cartesiaManagedAgents}
          />
          {includePlanned && (
            <ProviderGroupCard
              heading="C. Policy-Disabled & Experimental Integrations"
              subtitle="Blocked from silent runtime fallbacks under Cartesia-First AI Policy"
              providers={grouped.experimentalPlanned}
            />
          )}

          <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-800/40 flex items-start gap-2.5 text-[11px] text-slate-300">
            <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p>
                <strong>Technology Integrations Notice:</strong> Live voice interviews and Talk to Your Resume run on Cartesia speech and Cartesia Managed Agents (OpenAI GPT, Anthropic Claude, Google Gemini). Text scoring and ATS rubrics run deterministically unless explicitly unlocked in Founder AI Control. Logos denote technology integrations only and never imply sponsorship or endorsement.
              </p>
              <p className="text-emerald-300 flex items-center gap-1 font-medium">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>Supported by LiveKit, MongoDB, Yandex Cloud, Cartesia, and Backblaze technology support programs.</span>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
