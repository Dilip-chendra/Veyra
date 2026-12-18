"use client";

import React, { useState } from "react";
import { ChevronDown, Cpu, Mic, Volume2, BrainCircuit, CheckCircle2, X } from "lucide-react";
import { AIProviderRegistry } from "@/lib/ai/providerRegistry";
import { AIProviderLogo } from "./AIProviderLogo";

interface AIInfrastructureBadgeProps {
  /** Which transport is running in this live interview session */
  transportMode?: "managed_agent" | "standalone";
  className?: string;
}

/**
 * Non-intrusive live interview badge displaying ONLY the active verified AI stack
 * participating in voice interview sessions without interrupting camera, mic, or controls.
 */
export function AIInfrastructureBadge({
  transportMode = "managed_agent",
  className = "",
}: AIInfrastructureBadgeProps) {
  const [open, setOpen] = useState(false);

  const activeIds =
    transportMode === "managed_agent"
      ? ["cartesia", "openai", "claude"]
      : ["cartesia", "gemini", "qwen", "mistral"];

  const providers = activeIds
    .map((id) => AIProviderRegistry.getProviderById(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p && p.isIntegrated));

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-950/90 hover:bg-slate-900 border border-white/10 hover:border-indigo-400/40 text-[10px] sm:text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer shadow-sm"
        title="Learn about the AI technologies behind this interview"
      >
        <div className="flex items-center shrink-0">
          {providers.map((p, idx) => (
            <div
              key={p.providerId}
              style={{ zIndex: providers.length - idx }}
              className="relative -ml-1.5 first:ml-0 rounded-full ring-1 ring-slate-900"
            >
              <AIProviderLogo provider={p} size="xs" shape="circle" />
            </div>
          ))}
        </div>
        <span className="font-medium whitespace-nowrap hidden md:inline">
          Powered by Veyrai AI Infrastructure
        </span>
        <span className="font-medium whitespace-nowrap md:hidden">AI Stack</span>
        <ChevronDown
          className={`w-3 h-3 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 w-80 sm:w-96 rounded-2xl bg-[#0a0f1e] border border-indigo-500/40 ring-1 ring-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.92)] p-4 z-[120] text-xs space-y-3">
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-indigo-300 font-bold">
                <Cpu className="w-3.5 h-3.5" />
                <span>Powered by Veyrai AI Infrastructure</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Learn about the AI technologies behind this interview.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI infrastructure details"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2 text-[11px]">
            <div className="flex items-start gap-2">
              <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Speech Recognition:</span>{" "}
                <span className="text-slate-300">Cartesia Ink-2 turn-aware streaming STT.</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Voice Generation:</span>{" "}
                <span className="text-slate-300">Cartesia Sonic-3.6 ultra-low-latency neural voice.</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <BrainCircuit className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Conversational Reasoning & Questions:</span>{" "}
                <span className="text-slate-300">
                  {transportMode === "managed_agent"
                    ? "Cartesia Managed Agents orchestrating verified GPT-5.4 / Claude Sonnet 5 / Gemini Flash models."
                    : "Deterministic InterviewBrain rubric progression (direct external LLM fallback disabled by Cartesia-first policy)."}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Technical Response Analysis:</span>{" "}
                <span className="text-slate-300">Deterministic AST execution & Rubric v4 transcript evidence gating.</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
            {providers.map((p) => (
              <span
                key={p.providerId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-[10px] text-slate-200"
              >
                <span>{p.shortName}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
