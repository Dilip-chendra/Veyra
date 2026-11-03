"use client";

import { useEffect } from "react";

/**
 * Global Client Error Monitoring & Stale Chunk Auto-Recovery
 * 
 * 1. Automatically recovers stale browser tabs after new production deployments
 *    by detecting ChunkLoadError / failed module fetches and executing a single safe reload.
 * 2. Captures unhandled client-side runtime errors and forwards sanitized diagnostics
 *    to /api/monitor/error without blocking user interaction or logging private data.
 */
export function GlobalClientErrorMonitoring() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const reportClientError = (payload: {
      type: "uncaught_error" | "unhandled_rejection" | "chunk_load_error";
      message: string;
      stack?: string;
      source?: string;
      lineno?: number;
      colno?: number;
    }) => {
      try {
        // Sanitize URL to avoid transmitting sensitive tokens in query params
        const urlObj = new URL(window.location.href);
        const searchParams = new URLSearchParams(urlObj.search);
        const sensitiveKeys = ["token", "code", "secret", "password", "key", "auth"];
        sensitiveKeys.forEach((k) => {
          if (searchParams.has(k)) searchParams.set(k, "[REDACTED]");
        });

        const sanitizedUrl = `${urlObj.origin}${urlObj.pathname}${searchParams.toString() ? "?" + searchParams.toString() : ""}`;

        // Deduplicate error reports within the same session
        const reportHash = `${payload.type}_${payload.message.substring(0, 100)}`;
        const lastReported = sessionStorage.getItem(`veyra_err_${reportHash}`);
        if (lastReported && Date.now() - Number(lastReported) < 60000) {
          return; // Skip reporting duplicate errors within 60s
        }
        sessionStorage.setItem(`veyra_err_${reportHash}`, String(Date.now()));

        navigator.sendBeacon?.(
          "/api/monitor/error",
          JSON.stringify({
            ...payload,
            url: sanitizedUrl,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
          })
        ) ||
          fetch("/api/monitor/error", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...payload,
              url: sanitizedUrl,
              timestamp: new Date().toISOString(),
              userAgent: navigator.userAgent,
            }),
            keepalive: true,
          }).catch(() => {});
      } catch (e) {
        // Silent failure — monitoring must never throw
      }
    };

    const isChunkOrDeploymentError = (msg: string): boolean => {
      const lower = (msg || "").toLowerCase();
      return (
        lower.includes("loading chunk") ||
        lower.includes("chunkloaderror") ||
        lower.includes("failed to fetch dynamically imported module") ||
        lower.includes("cannot find module") ||
        lower.includes("error loading dynamic script") ||
        lower.includes("failed to fetch rsc")
      );
    };

    const handleStaleChunkRecovery = (errorMsg: string) => {
      try {
        const reloadKey = "veyra_chunk_reload_" + window.location.pathname;
        const lastReload = sessionStorage.getItem(reloadKey);
        const now = Date.now();

        // Allow at most one automatic reload within 30 seconds to prevent refresh loops
        if (!lastReload || now - Number(lastReload) > 30000) {
          sessionStorage.setItem(reloadKey, String(now));
          console.warn("[Veyrai Reliability] Stale deployment chunk detected. Reloading latest assets...");
          window.location.reload();
          return true;
        }
      } catch (e) {}
      return false;
    };

    const isBenignNoise = (msg: string, source?: string): boolean => {
      const lower = (msg || "").toLowerCase();
      const src = (source || "").toLowerCase();
      return (
        lower.includes("resizeobserver loop") ||
        lower.includes("script error.") ||
        src.includes("chrome-extension://") ||
        src.includes("moz-extension://") ||
        src.includes("safari-extension://")
      );
    };

    // 1. Window Error Listener
    const onError = (event: ErrorEvent) => {
      const errorMsg = event.message || event.error?.message || "Unknown client error";
      if (isBenignNoise(errorMsg, event.filename)) return;

      if (isChunkOrDeploymentError(errorMsg)) {
        reportClientError({
          type: "chunk_load_error",
          message: errorMsg,
          stack: event.error?.stack,
          source: event.filename,
          lineno: event.lineno,
          colno: event.colno,
        });

        const reloaded = handleStaleChunkRecovery(errorMsg);
        if (reloaded) return;
      } else {
        reportClientError({
          type: "uncaught_error",
          message: errorMsg,
          stack: event.error?.stack,
          source: event.filename,
          lineno: event.lineno,
          colno: event.colno,
        });
      }
    };

    // 2. Unhandled Promise Rejection Listener
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const errorMsg =
        typeof reason === "string"
          ? reason
          : reason?.message || "Unhandled promise rejection";

      if (isBenignNoise(errorMsg)) return;

      if (isChunkOrDeploymentError(errorMsg)) {
        reportClientError({
          type: "chunk_load_error",
          message: errorMsg,
          stack: reason?.stack,
        });

        const reloaded = handleStaleChunkRecovery(errorMsg);
        if (reloaded) return;
      } else {
        reportClientError({
          type: "unhandled_rejection",
          message: errorMsg,
          stack: reason?.stack,
        });
      }
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  return null;
}
