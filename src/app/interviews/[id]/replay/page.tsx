"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, ShieldAlert, Sparkles } from "lucide-react";

export default function InterviewReplayPage() {
  const params = useParams();
  const router = useRouter();
  const id =
    (params?.id as string) ||
    (typeof window !== "undefined"
      ? window.location.pathname.match(/^\/interviews\/([^/]+)\/replay/)?.[1] || ""
      : "");

  const [loading, setLoading] = useState(true);
  const [replayEvents, setReplayEvents] = useState<any[]>([]);
  const [workforceSummary, setWorkforceSummary] = useState<any | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/interviews/${encodeURIComponent(id)}/report-data`, { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!active) return;
        const wf = data?.workforceStudioSummary || data?.blueprint?.workforceStudioSummary || null;
        if (wf?.runId) {
          setWorkforceSummary(wf);
          const runRes = await fetch(`/api/workforce/runs/${encodeURIComponent(wf.runId)}`, { cache: "no-store" });
          const runJson = await runRes.json().catch(() => null);
          if (active && Array.isArray(runJson?.run?.replayEvents)) {
            setReplayEvents(runJson.run.replayEvents);
          }
          setLoading(false);
          return;
        }
      } catch {}
      if (active) {
        router.replace(`/interviews/${id}/report`);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, router]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 bg-[#06070d]">
        <div className="flex items-center gap-2 text-indigo-400 text-xs font-semibold">
          <Sparkles className="w-4 h-4 animate-spin" /> Loading Assessment Replay...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href={`/interviews/${encodeURIComponent(id)}/report`}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Unified Report
            </Link>
            <h1 className="text-xl font-bold text-white mt-1">AI Workforce Studio Consequence Replay</h1>
            <p className="text-xs text-slate-400">
              {workforceSummary?.scenarioTitle || "Workflow Assessment"} · FORK 2.0: {workforceSummary?.forkVerdict || "N/A"}
            </p>
          </div>
          {workforceSummary?.overallScore !== undefined && (
            <div className="px-4 py-2 rounded-xl bg-[#080C18] border border-[#635BEE]/50 text-right">
              <div className="text-[10px] font-mono text-slate-400">SCORE</div>
              <div className="text-lg font-bold text-[#48D6A8]">{workforceSummary.overallScore}/100</div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          {replayEvents.map((ev, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-[#080C18] border border-[#1E293B] space-y-1">
              <div className="flex items-center justify-between text-sm font-semibold text-white">
                <span className="inline-flex items-center gap-2">
                  {ev.outcomeImpact === "POSITIVE" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#48D6A8]" />
                  ) : ev.outcomeImpact === "NEGATIVE" ? (
                    <ShieldAlert className="w-4 h-4 text-[#F43F5E]" />
                  ) : (
                    <Clock className="w-4 h-4 text-[#FFE57F]" />
                  )}
                  Step {ev.step || idx + 1}: {ev.nodeLabel}
                </span>
                <span className="text-[10px] font-mono text-slate-400">{ev.outcomeImpact}</span>
              </div>
              <div className="text-xs font-mono text-[#B4A8FF]">{ev.configFactor}</div>
              <div className="text-xs text-slate-200">{ev.observedEffect}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
