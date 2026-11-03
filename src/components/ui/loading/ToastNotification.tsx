"use client";

import React, { createContext, useContext, useState, useCallback, useRef, ReactNode } from "react";
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
  timestamp: number;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (options: { type?: ToastType; title?: string; message: string; durationMs?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const recentToastsRef = useRef<Record<string, number>>({});

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({
      type = "info",
      title,
      message,
      durationMs = 4000,
    }: {
      type?: ToastType;
      title?: string;
      message: string;
      durationMs?: number;
    }) => {
      // Deduplication: ignore exact same toast if dispatched within 2.5 seconds
      const dedupeKey = `${type}:${title || ""}:${message}`;
      const now = Date.now();
      if (recentToastsRef.current[dedupeKey] && now - recentToastsRef.current[dedupeKey] < 2500) {
        return;
      }
      recentToastsRef.current[dedupeKey] = now;

      const id = "toast_" + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
      const newToast: ToastItem = {
        id,
        type,
        title,
        message,
        durationMs,
        timestamp: now,
      };

      setToasts((prev) => [...prev.slice(-4), newToast]); // Keep at most 5 toasts stacked

      if (durationMs > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, durationMs);
      }
    },
    [dismissToast]
  );

  const success = useCallback((message: string, title?: string) => showToast({ type: "success", message, title }), [showToast]);
  const error = useCallback((message: string, title?: string) => showToast({ type: "error", message, title }), [showToast]);
  const warning = useCallback((message: string, title?: string) => showToast({ type: "warning", message, title }), [showToast]);
  const info = useCallback((message: string, title?: string) => showToast({ type: "info", message, title }), [showToast]);

  return (
    <ToastContext.Provider value={{ toasts, showToast, success, error, warning, info, dismissToast }}>
      {children}

      {/* Floating Toast Container */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none p-2 sm:p-0"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={() => dismissToast(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const typeConfig: Record<
  ToastType,
  {
    icon: React.ElementType;
    iconClass: string;
    bgClass: string;
    borderClass: string;
    role: "status" | "alert";
  }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: "text-emerald-400",
    bgClass: "bg-slate-900/95",
    borderClass: "border-emerald-500/30",
    role: "status",
  },
  error: {
    icon: AlertCircle,
    iconClass: "text-rose-400",
    bgClass: "bg-slate-900/95",
    borderClass: "border-rose-500/30",
    role: "alert",
  },
  warning: {
    icon: AlertTriangle,
    iconClass: "text-amber-400",
    bgClass: "bg-slate-900/95",
    borderClass: "border-amber-500/30",
    role: "status",
  },
  info: {
    icon: Info,
    iconClass: "text-indigo-400",
    bgClass: "bg-slate-900/95",
    borderClass: "border-indigo-500/30",
    role: "status",
  },
};

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const config = typeConfig[toast.type];
  const Icon = config.icon;

  return (
    <div
      role={config.role}
      className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl ${config.bgClass} ${config.borderClass} border shadow-2xl shadow-black/80 backdrop-blur-xl animate-in fade-in slide-in-from-bottom-3 duration-200 transition-all`}
    >
      <div className="p-1 rounded-lg bg-white/5 shrink-0 mt-0.5">
        <Icon className={`w-4 h-4 ${config.iconClass}`} />
      </div>

      <div className="flex-1 min-w-0 pr-1 space-y-0.5">
        {toast.title && <div className="text-xs font-bold text-white tracking-tight">{toast.title}</div>}
        <div className="text-xs text-slate-300 leading-relaxed break-words">{toast.message}</div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-slate-500 hover:text-slate-300 p-1 rounded-lg hover:bg-white/5 transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    // Graceful fallback if called outside provider
    return {
      toasts: [],
      showToast: () => {},
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {},
      dismissToast: () => {},
    };
  }
  return context;
}
