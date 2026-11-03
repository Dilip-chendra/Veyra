"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Video, RefreshCw, Home, Sparkles } from "lucide-react";

export default function InterviewsErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [errorId] = useState<string>(() => error.digest || "INT-" + Date.now().toString(36).toUpperCase());

  useEffect(() => {
    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "interview_room_error",
          message: error?.message || "AI interview room error",
          stack: error?.stack,
          digest: error?.digest,
          url: typeof window !== "undefined" ? window.location.href : "/interviews",
          timestamp: new Date().toISOString(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }, [error]);

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4 sm:p-6 bg-[#06070d] text-slate-100">
      <div className="max-w-md w-full bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
          <Video className="w-6 h-6 text-indigo-400" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-black text-white tracking-tight">Interview Room Connection Error</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            A media stream, Web Audio or neural voice pipeline error occurred. You can reconnect to the interview session or return to dashboard.
          </p>
        </div>

        <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-500 flex items-center justify-between">
          <span>Session Ref ID:</span>
          <span className="text-slate-300 font-bold">{errorId}</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reconnect Session</span>
          </button>

          <Link
            href="/dashboard"
            className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition flex items-center justify-center gap-2 border border-slate-700/80 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
