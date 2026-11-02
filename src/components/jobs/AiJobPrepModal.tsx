"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
  CheckCircle2,
  Brain,
  Video,
  Clock,
  Code,
  ArrowRight,
  X,
  Target,
  Layers,
  ChevronRight,
} from "lucide-react";

export interface AiJobPrepModalProps {
  slug: string;
  isOpen: boolean;
  onClose: () => void;
  onAuthRequired: (action: string, returnUrl: string) => void;
  isAuthenticated: boolean;
}

export function AiJobPrepModal({
  slug,
  isOpen,
  onClose,
  onAuthRequired,
  isAuthenticated,
}: AiJobPrepModalProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    fetch(`/api/jobs/${slug}/ai-prep`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d) setData(d);
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, [slug, isOpen]);

  if (!isOpen) return null;

  const handleLaunchMockInterview = () => {
    const returnUrl = `/interviews/new?role=${encodeURIComponent(data?.job?.title || "")}&company=${encodeURIComponent(data?.job?.companyName || "")}&jobId=${encodeURIComponent(data?.job?.id || "")}`;
    if (!isAuthenticated) {
      onAuthRequired("Launch AI Mock Interview", returnUrl);
    } else {
      window.location.href = returnUrl;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#090b14] border border-white/10 shadow-2xl shadow-black z-10 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Header */}
        <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4 bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-transparent">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/20 mb-2">
              <Sparkles className="w-3 h-3" />
              <span>AI Job Preparation Engine</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Prepare for {data?.job?.title || "Role"} at {data?.job?.companyName || "Target Company"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Structured preparation roadmap and calibrated AI mock interview based on actual job requirements.
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs sm:text-sm">
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin mx-auto" />
              <p className="text-xs text-slate-400">Analyzing job requirements and extracting technical rubrics...</p>
            </div>
          ) : data ? (
            <>
              {/* Skills Extracted */}
              {data.job?.skills?.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-900/60 border border-white/5 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Required Core Skills Extracted:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {data.job.skills.map((s: string, i: number) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* 4-Step Preparation Roadmap */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-indigo-400" />
                  <span>Structured Preparation Roadmap</span>
                </h4>

                <div className="space-y-3">
                  {data.roadmap?.map((step: any) => (
                    <div
                      key={step.step}
                      className="p-4 rounded-2xl bg-slate-900/80 border border-white/5 space-y-2 hover:border-white/10 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {step.step}
                          </span>
                          <span className="font-bold text-white text-xs sm:text-sm">
                            {step.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {step.estimatedTime}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 pl-7">{step.focus}</p>
                      <ul className="pl-11 list-disc space-y-1 text-slate-300 text-[11px]">
                        {step.tasks?.map((t: string, idx: number) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* Practice Questions Preview */}
              {data.sampleQuestions?.length > 0 && (
                <div className="p-4 rounded-2xl bg-purple-950/20 border border-purple-800/30 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                    <Brain className="w-4 h-4 text-purple-400" />
                    <span>Sample Role-Specific Interview Questions</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    AI-generated practice questions calibrated to this role&apos;s requirements (not official company questions):
                  </p>
                  <div className="space-y-2">
                    {data.sampleQuestions.map((q: string, idx: number) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 text-slate-300 text-xs flex items-start gap-2"
                      >
                        <span className="text-amber-400 font-bold shrink-0">Q{idx + 1}.</span>
                        <span>{q}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Bottom CTA Footer */}
        <div className="p-5 border-t border-white/10 bg-slate-950/90 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-indigo-400" />
            <span>Sub-200ms voice dialogue + live coding execution</span>
          </div>

          <button
            onClick={handleLaunchMockInterview}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Start Job-Specific AI Interview</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
