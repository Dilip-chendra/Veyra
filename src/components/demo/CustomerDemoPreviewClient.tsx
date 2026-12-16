"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, Code2, Layers, Mic, Sparkles } from "lucide-react";
import { trackAnalyticsEvent } from "@/lib/analytics";

interface DemoData {
  organizationName: string;
  organizationType: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  aiInterviewerName: string;
  welcomeMessage: string | null;
  enabledFeatures: string[];
  expiresAt: string;
  isSampleDemo: true;
}

const FEATURE_CARDS: Record<
  string,
  { label: string; desc: string; icon: React.ComponentType<{ className?: string }> }
> = {
  VOICE_INTERVIEWS: {
    label: "Adaptive AI Voice Interviews",
    desc: "Sub-200ms conversational interviews tuned to role expectations and technical depth.",
    icon: Mic,
  },
  LIVE_CODING: {
    label: "Live Coding Verification",
    desc: "Interactive multi-language execution sandbox with Big-O & edge-case questioning.",
    icon: Code2,
  },
  SYSTEM_DESIGN: {
    label: "System Design Whiteboard",
    desc: "Interactive architecture canvas with real-time scalability trade-off interrogation.",
    icon: Layers,
  },
  SCORE_REPORTS: {
    label: "Evidence-Grounded Scorecards",
    desc: "Quote-linked competency rubrics and branded PDF candidate reports.",
    icon: Award,
  },
};

export const CustomerDemoPreviewClient: React.FC<{ demo: DemoData }> = ({ demo }) => {
  const [previewTab, setPreviewTab] = useState<"portal" | "interview" | "report">("portal");

  useEffect(() => {
    trackAnalyticsEvent("demo_viewed", { org_type: demo.organizationType });
  }, [demo.organizationType]);

  const visibleFeatures = demo.enabledFeatures.filter((f) => f in FEATURE_CARDS);

  return (
    <div className="min-h-screen bg-[#06070d] text-white flex flex-col justify-between relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 right-0 w-[34rem] h-[34rem] rounded-full blur-[160px] opacity-20"
        style={{ backgroundColor: demo.primaryColor }}
      />

      {/* Explicit Honest Demonstration Notice Bar */}
      <div className="relative z-10 border-b border-amber-400/25 bg-amber-500/10 px-4 py-2 text-center text-xs font-mono text-amber-200">
        PERSONALISED PLATFORM PREVIEW · SAMPLE DEMONSTRATION ONLY (NOT A LIVE TENANT) · EXPIRES{" "}
        {new Date(demo.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
      </div>

      <header className="relative z-10 border-b border-white/10 bg-[#06070d]/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 min-h-[4rem] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 max-w-full">
            {demo.logoUrl ? (
              <img
                src={demo.logoUrl}
                alt={`${demo.organizationName} logo preview`}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-contain bg-white/10 p-1 shrink-0"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-lg font-black text-xs text-white flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: demo.primaryColor || "#4F46E5",
                  textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                }}
              >
                {demo.organizationName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-black uppercase tracking-tight text-white break-words">
                {demo.organizationName}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Personalised Veyrai Studio Demonstration · Powered by Veyrai
              </div>
            </div>
          </div>

          <Link
            href={`/white-label?org=${encodeURIComponent(demo.organizationName)}#studio-request-form`}
            className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-[#FFE57F] text-[#06070d] hover:bg-white transition-colors shrink-0"
          >
            Activate My Platform
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-4 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/15 bg-white/5 text-[11px] font-mono text-[#FFE57F]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Prepared Exclusively For {demo.organizationName}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-[1.0]">
            Experience{" "}
            <span style={{ color: demo.secondaryColor }}>{demo.organizationName}</span>{" "}
            on Veyrai.
          </h1>
          <p className="text-base sm:text-lg text-slate-200 font-light leading-relaxed">
            {demo.welcomeMessage ||
              `Preview how your candidates and team members will interact with ${demo.aiInterviewerName} and verified evaluations under your own identity.`}
          </p>
        </div>

        {/* Interactive Stage Switcher */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "portal", label: "1. Candidate Portal" },
            { id: "interview", label: "2. Live Interviewer Preview" },
            { id: "report", label: "3. Branded Scorecard Preview" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPreviewTab(t.id as any)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer transition ${
                previewTab === t.id
                  ? "bg-white text-[#06070d]"
                  : "border border-white/15 bg-[#0b101b] text-slate-300 hover:border-[#FFE57F]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-white/12 bg-[#0b101b] p-6 sm:p-8 space-y-6">
          {previewTab === "portal" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visibleFeatures.map((fKey) => {
                const meta = FEATURE_CARDS[fKey];
                const Icon = meta.icon;
                return (
                  <div key={fKey} className="rounded-xl border border-white/10 bg-[#06070d] p-5 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <Icon className="w-4 h-4" />
                      <span>{meta.label}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{meta.desc}</p>
                  </div>
                );
              })}
            </div>
          )}

          {previewTab === "interview" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 border-b border-white/10 pb-3">
                <span>AI Evaluator: {demo.aiInterviewerName}</span>
                <span>Adaptive Voice &amp; Sandbox Demo</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#06070d] p-5 space-y-3">
                <div className="text-[11px] font-mono uppercase text-[#FFE57F]">
                  SAMPLE INTERVIEWER PROMPT
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">
                  &ldquo;Welcome to {demo.organizationName}. Let&apos;s walk through your real engineering decisions—how did you handle data consistency, failure recovery, and edge cases in your recent project?&rdquo;
                </p>
              </div>
            </div>
          )}

          {previewTab === "report" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <span className="text-sm font-bold text-white">
                  {demo.organizationName} Sample Scorecard
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  Illustrative Preview Only · Quotes Linked to Candidate Transcript
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Real provisioned interviews include verbatim evidence quotes, honest Insufficient Evidence gating when questions are skipped, and downloadable branded PDF reports.
              </p>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/10">
            <span className="text-xs text-slate-400">
              Want to launch {demo.organizationName} live at /p/your-brand?
            </span>
            <Link
              href={`/white-label?org=${encodeURIComponent(demo.organizationName)}#studio-request-form`}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider bg-white text-[#06070d] hover:bg-[#FFE57F]"
            >
              <span>Request Live Platform Provisioning</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 px-4 sm:px-6 py-4 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-3">
        <span>{demo.organizationName} · Sample Demonstration</span>
        <span className="font-mono text-[11px]">Powered by Veyrai AI Technology Platform</span>
      </footer>
    </div>
  );
};
