"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";

interface OAuthButtonsProps {
  mode?: "login" | "signup";
}

export const OAuthButtons: React.FC<OAuthButtonsProps> = ({ mode = "login" }) => {
  const [loadingProvider, setLoadingProvider] = useState<"google" | "microsoft" | null>(null);

  const handleOAuthClick = (provider: "google" | "microsoft") => {
    setLoadingProvider(provider);
    let refParam = "";
    if (typeof window !== "undefined") {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const ref = urlParams.get("ref") || localStorage.getItem("veyra_pending_ref") || sessionStorage.getItem("veyra_pending_ref");
        if (ref) {
          refParam = `?ref=${encodeURIComponent(ref.trim())}`;
        }
      } catch (e) {}
    }
    window.location.href = `/api/auth/oauth/${provider}${refParam}`;
  };

  const actionText = mode === "signup" ? "Sign up" : "Continue";

  return (
    <div className="space-y-2.5 w-full">
      {/* Google Button */}
      <button
        type="button"
        onClick={() => handleOAuthClick("google")}
        disabled={loadingProvider !== null}
        className="w-full py-2.5 px-4 bg-slate-950 hover:bg-slate-850 hover:border-slate-600 border border-slate-700/80 rounded-xl text-xs font-semibold text-slate-200 shadow-sm transition-all flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer group"
      >
        {loadingProvider === "google" ? (
          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
        ) : (
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.03h3.88c2.27-2.09 3.665-5.17 3.665-9.12z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.03c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.13C3.26 21.36 7.33 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.13z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.13c.95-2.83 3.6-4.93 6.72-4.93z"
            />
          </svg>
        )}
        <span className="group-hover:text-white transition-colors">
          {actionText} with Google
        </span>
      </button>

      {/* Microsoft Button */}
      <button
        type="button"
        onClick={() => handleOAuthClick("microsoft")}
        disabled={loadingProvider !== null}
        className="w-full py-2.5 px-4 bg-slate-950 hover:bg-slate-850 hover:border-slate-600 border border-slate-700/80 rounded-xl text-xs font-semibold text-slate-200 shadow-sm transition-all flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer group"
      >
        {loadingProvider === "microsoft" ? (
          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
        ) : (
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 23 23">
            <path fill="#f35325" d="M1 1h10v10H1z" />
            <path fill="#81bc06" d="M12 1h10v10H12z" />
            <path fill="#05a6f0" d="M1 12h10v10H1z" />
            <path fill="#ffba08" d="M12 12h10v10H12z" />
          </svg>
        )}
        <span className="group-hover:text-white transition-colors">
          {actionText} with Microsoft
        </span>
      </button>

      {/* Divider */}
      <div className="relative flex items-center justify-center py-2">
        <div className="border-t border-slate-800 w-full" />
        <span className="bg-slate-900 px-3 text-[11px] font-medium text-slate-500 uppercase tracking-wider absolute">
          or continue with email
        </span>
      </div>
    </div>
  );
};
