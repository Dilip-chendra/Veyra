"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, RefreshCw, Home, Mail, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function RootErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isStaleChunk, setIsStaleChunk] = useState(false);
  const [errorId, setErrorId] = useState<string>(() => error.digest || "ERR-" + Date.now().toString(36).toUpperCase());

  useEffect(() => {
    // Check if error is due to stale deployment assets / chunk load failure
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
        const reloadKey = "veyra_root_chunk_reload_" + window.location.pathname;
        const lastReload = sessionStorage.getItem(reloadKey);
        const now = Date.now();

        // Perform at most one automatic reload within 30s to retrieve fresh build assets
        if (!lastReload || now - Number(lastReload) > 30000) {
          sessionStorage.setItem(reloadKey, String(now));
          console.warn("[Veyrai ErrorBoundary] Stale deployment chunk detected. Refreshing for latest version...");
          window.location.reload();
          return;
        }
      } catch (e) {}
    }

    // Report client crash to monitoring pipeline
    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: isChunkFailure ? "chunk_load_error" : "uncaught_error",
          message: error?.message || "Unknown root layout error",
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
    <div className="min-h-[85vh] flex items-center justify-center p-4 sm:p-6 bg-[#06070d] text-slate-100">
      <div className="max-w-md w-full bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 text-center backdrop-blur-xl">
        {/* Veyrai Brand Logo */}
        <div className="flex justify-center">
          <BrandLogo size={42} />
        </div>

        {/* Status Indicator */}
        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
          {isStaleChunk ? <RefreshCw className="w-7 h-7 animate-spin text-indigo-400" /> : <AlertCircle className="w-7 h-7 text-indigo-400" />}
        </div>

        {/* Messaging */}
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {isStaleChunk ? "New Version Available" : "Something went wrong"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {isStaleChunk
              ? "A fresh production update was recently deployed. Please reload the page to get the latest features and improvements."
              : "An unexpected client-side error occurred while rendering this page. Our team has received the diagnostic trace."}
          </p>
        </div>

        {/* Error Reference ID */}
        <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-500 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
            <span>Ref ID:</span>
          </span>
          <span className="text-slate-300 font-bold select-all">{errorId}</span>
        </div>

        {/* Actions */}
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
            className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isStaleChunk ? "Reload Page" : "Try Again"}</span>
          </button>

          <Link
            href="/"
            className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition flex items-center justify-center gap-2 border border-slate-700/80 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return Home</span>
          </Link>
        </div>

        {/* Support Link */}
        <div className="pt-2 text-[11px] text-slate-500">
          Need assistance?{" "}
          <a
            href={`mailto:founder@veyrai.world?subject=Issue Report [${encodeURIComponent(errorId)}]`}
            className="text-indigo-400 hover:underline inline-flex items-center gap-1"
          >
            <Mail className="w-3 h-3 inline" />
            <span>Contact Veyrai Support</span>
          </a>
        </div>
      </div>
    </div>
  );
}
