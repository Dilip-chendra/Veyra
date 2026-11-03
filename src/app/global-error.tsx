"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, Home, ShieldAlert } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isStaleChunk, setIsStaleChunk] = useState(false);
  const [errorId] = useState<string>(() => error.digest || "GLB-" + Date.now().toString(36).toUpperCase());

  useEffect(() => {
    const errorMsg = error?.message || "";
    const isChunkFailure =
      error?.name === "ChunkLoadError" ||
      errorMsg.includes("Loading chunk") ||
      errorMsg.includes("Failed to fetch dynamically imported module") ||
      errorMsg.includes("Cannot find module") ||
      errorMsg.includes("Failed to fetch RSC");

    if (isChunkFailure) {
      setIsStaleChunk(true);
      try {
        const reloadKey = "veyra_global_chunk_reload";
        const lastReload = sessionStorage.getItem(reloadKey);
        const now = Date.now();

        if (!lastReload || now - Number(lastReload) > 30000) {
          sessionStorage.setItem(reloadKey, String(now));
          window.location.reload();
          return;
        }
      } catch (e) {}
    }

    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "global_layout_error",
          message: error?.message || "Fatal root layout error",
          stack: error?.stack,
          digest: error?.digest,
          url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
          userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }, [error]);

  return (
    <html lang="en" className="dark">
      <head>
        <title>Veyrai — Service Recovery</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body className="min-h-screen bg-[#06070d] text-slate-100 flex items-center justify-center p-4 antialiased font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
            {isStaleChunk ? <RefreshCw className="w-7 h-7 animate-spin text-indigo-400" /> : <AlertCircle className="w-7 h-7 text-indigo-400" />}
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {isStaleChunk ? "New Version Available" : "Application Recovery"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {isStaleChunk
                ? "A fresh production update was recently deployed. Please reload to load the latest version."
                : "A client-side initialization error occurred. You can retry loading or return to the homepage."}
            </p>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-500 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
              <span>Event ID:</span>
            </span>
            <span className="text-slate-300 font-bold select-all">{errorId}</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                if (isStaleChunk) {
                  window.location.reload();
                } else {
                  reset();
                }
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isStaleChunk ? "Reload Page" : "Try Again"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition flex items-center justify-center gap-2 border border-slate-700/80 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Return Home</span>
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
