"use client";

import React, { Component, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, AlertCircle, Home, RotateCcw, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

/* =========================================================================
   Tier 1: Inline Notice / Banner
   Used when cached or fallback data is visible, but live sync is interrupted.
   ========================================================================= */
export interface ErrorNoticeInlineProps {
  message?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

export function ErrorNoticeInline({
  message = "Showing cached information. We're reconnecting to fetch live updates.",
  onRetry,
  isRetrying = false,
  className = "",
}: ErrorNoticeInlineProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200/90 text-xs shadow-sm backdrop-blur-sm transition-all ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${isRetrying ? "animate-spin" : ""}`} />
          <span>{isRetrying ? "Updating…" : "Refresh"}</span>
        </button>
      )}
    </div>
  );
}

/* =========================================================================
   Tier 2: Contextual Section Fallback
   Used when an isolated card, grid column, or widget cannot display data.
   Leaves the surrounding page navigation, filters, and layout intact.
   ========================================================================= */
export interface SectionFallbackProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  actionText?: string;
  className?: string;
}

export function SectionFallback({
  title = "Content temporarily unavailable",
  description = "We couldn't load this section right now. Your other tools and navigation remain available.",
  onRetry,
  isRetrying = false,
  actionText = "Try Again",
  className = "",
}: SectionFallbackProps) {
  return (
    <div
      className={`rounded-2xl border border-slate-800/80 bg-slate-900/40 p-6 sm:p-8 text-center space-y-3.5 transition-all ${className}`}
    >
      <div className="w-10 h-10 mx-auto rounded-xl bg-slate-800/60 border border-slate-700/60 text-slate-400 flex items-center justify-center">
        <AlertCircle className="w-5 h-5 text-slate-400" />
      </div>
      <div className="space-y-1 max-w-sm mx-auto">
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
      </div>
      {onRetry && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-600 text-white text-xs font-medium shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isRetrying ? "animate-spin" : ""}`} />
            <span>{isRetrying ? "Connecting…" : actionText}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   Tier 3: Minimalist Page / Route Recovery
   Calm, polished recovery view (Linear / Stripe style).
   Never displays scary technical jargon, giant cards, or raw diagnostic IDs.
   ========================================================================= */
export interface MinimalPageRecoveryProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  homeUrl?: string;
  homeLabel?: string;
  error?: (Error & { digest?: string }) | null;
  errorType?: string;
}

export function MinimalPageRecovery({
  title = "Something went wrong",
  description = "We ran into an unexpected hiccup loading this page. Please try refreshing or return to the homepage.",
  onRetry,
  homeUrl = "/",
  homeLabel = "Return Home",
  error,
  errorType = "route_error",
}: MinimalPageRecoveryProps) {
  const [isChunkError, setIsChunkError] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Generate safe reference token internally for telemetry without alarming the user
  const referenceToken = error?.digest || "REF-" + (error ? Math.abs(error.message.split("").reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString(36).toUpperCase() : Date.now().toString(36).toUpperCase());

  useEffect(() => {
    const msg = (error?.message || "").toLowerCase();
    const isChunk =
      error?.name === "ChunkLoadError" ||
      msg.includes("loading chunk") ||
      msg.includes("failed to fetch dynamically imported module") ||
      msg.includes("cannot find module") ||
      msg.includes("failed to fetch rsc");

    if (isChunk) {
      setIsChunkError(true);
      try {
        const reloadKey = "veyra_chunk_recov_" + (typeof window !== "undefined" ? window.location.pathname : "");
        const last = sessionStorage.getItem(reloadKey);
        const now = Date.now();
        if (!last || now - Number(last) > 30000) {
          sessionStorage.setItem(reloadKey, String(now));
          window.location.reload();
          return;
        }
      } catch (e) {}
    }

    // Silent background telemetry
    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: errorType,
          message: error?.message || title,
          digest: error?.digest,
          referenceToken,
          url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }, [error, errorType, referenceToken, title]);

  const handleCopyRef = () => {
    try {
      navigator.clipboard.writeText(referenceToken);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (e) {}
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4 sm:p-6 bg-[#06070d] text-slate-100">
      <div className="max-w-md w-full text-center space-y-6 px-4">
        <div className="flex justify-center">
          <BrandLogo size={40} />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {isChunkError ? "Updating to Latest Version…" : title}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed max-w-sm mx-auto">
            {isChunkError
              ? "A fresh production update was recently released. Reloading the latest version."
              : description}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {onRetry && (
            <button
              type="button"
              onClick={() => (isChunkError ? window.location.reload() : onRetry())}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isChunkError ? "Reload Now" : "Try Again"}</span>
            </button>
          )}

          <Link
            href={homeUrl}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/90 text-slate-300 text-xs font-medium border border-slate-700/60 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>{homeLabel}</span>
          </Link>
        </div>

        {/* Discreet reference token at bottom, copyable if needed for support */}
        <div className="pt-4 text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
          <span>Ref:</span>
          <button
            type="button"
            onClick={handleCopyRef}
            className="font-mono text-slate-400 hover:text-slate-300 underline underline-offset-2 transition cursor-pointer"
            title="Click to copy reference code"
          >
            {referenceToken}
          </button>
          {isCopied && <span className="text-emerald-400 text-[10px] ml-1">Copied</span>}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   React Class Error Boundary: Widget / Section Isolation
   Wraps components so child failures do not crash the parent page.
   ========================================================================= */
interface WidgetErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackDescription?: string;
  onReset?: () => void;
  compact?: boolean;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, WidgetErrorBoundaryState> {
  constructor(props: WidgetErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "widget_boundary_caught",
          message: error?.message || "Widget error",
          stack: error?.stack,
          componentStack: errorInfo?.componentStack,
          url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.compact) {
        return (
          <ErrorNoticeInline
            message={this.props.fallbackTitle || "Unable to display this widget."}
            onRetry={this.handleRetry}
          />
        );
      }
      return (
        <SectionFallback
          title={this.props.fallbackTitle || "Card temporarily unavailable"}
          description={
            this.props.fallbackDescription ||
            "This section encountered a problem loading. You can retry without reloading the page."
          }
          onRetry={this.handleRetry}
        />
      );
    }
    return this.props.children;
  }
}
