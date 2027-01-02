"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Loader2, ShieldAlert, Sparkles } from "lucide-react";

export default function WorkforceRunReplayPage() {
  const params = useParams();
  const runId = String(params?.id || "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<any | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/workforce/runs/${encodeURIComponent(runId)}`, { cache: "no-store" });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) setError(data.error || "Unable to load replay trace.");
        else setRun(data.run);
      } catch {
        if (active) setError("Network error loading Consequence Replay.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [runId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06070d] text-slate-300 flex items-center justify-center text-sm">
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#635BEE]" /> Loading Consequence Replay...
      </div>
    );
  }

  if (error || !run) {
    return (
      <div className="min-h-screen bg-[#06070d] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 rounded-2xl bg-[#080C18] border border-[#1E293B] space-y-3 text-center">
          <ShieldAlert className="w-7 h-7 text-[#F43F5E] mx-auto" />
          <div className="text-sm font-semibold">{error || "Run not found."}</div>
          <Link href="/workforce-studio" className="inline-block text-xs text-[#B4A8FF] hover:underline">
            Return to AI Workforce Studio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 pt-24 px-6 pb-10">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link href="/workforce-studio" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to AI Workforce Studio
            </Link>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#635BEE]" /> Interactive Consequence Replay
            </h1>
            <div className="text-xs font-mono text-slate-400">
              Run {run.id} · Scenario {run.scenarioId} · {run.executionMethodLabel}
            </div>
          </div>
          {run.rubricScore?.overallScore !== null && run.rubricScore?.overallScore !== undefined && (
            <div className="px-4 py-2 rounded-xl bg-[#080C18] border border-[#635BEE]/50 text-right">
              <div className="text-[10px] font-mono text-slate-400">CAPABILITY SCORE</div>
              <div className="text-lg font-bold text-[#48D6A8]">{run.rubricScore.overallScore}/100</div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          {(run.replayEvents || []).map((ev: any, idx: number) => (
            <div key={idx} className="p-4 rounded-xl bg-[#080C18] border border-[#1E293B] space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm text-white">
                  {ev.outcomeImpact === "POSITIVE" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#48D6A8]" />
                  ) : ev.outcomeImpact === "NEGATIVE" ? (
                    <ShieldAlert className="w-4 h-4 text-[#F43F5E]" />
                  ) : (
                    <Clock className="w-4 h-4 text-[#FFE57F]" />
                  )}
                  <span>
                    Step {ev.step || idx + 1}: {ev.nodeLabel} ({ev.nodeId})
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">{ev.outcomeImpact}</span>
              </div>
              <div className="text-xs font-mono text-[#B4A8FF]">Decision: {ev.configFactor}</div>
              <div className="text-xs text-slate-200">Consequence: {ev.observedEffect}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
