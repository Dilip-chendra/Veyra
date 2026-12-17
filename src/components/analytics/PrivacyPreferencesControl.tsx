"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import {
  ANALYTICS_CONSENT_KEY,
  isOptInConsentJurisdiction,
  readStoredAnalyticsConsent,
  writeStoredAnalyticsConsent,
  type AnalyticsConsentState,
} from "@/lib/analytics";

export function PrivacyPreferencesControl() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<AnalyticsConsentState>("unset");
  const [optInRegion, setOptInRegion] = useState(true);
  const [geoPolicy, setGeoPolicy] = useState<{ optInRequired?: boolean; country?: string | null } | null>(null);

  useEffect(() => {
    setState(readStoredAnalyticsConsent(null));
    fetch("/api/analytics/policy", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((pol) => {
        if (!pol) return;
        setGeoPolicy(pol);
        setOptInRegion(isOptInConsentJurisdiction(pol));
        setState(readStoredAnalyticsConsent(pol));
      })
      .catch(() => null);
  }, []);

  const handleSetChoice = (choice: "granted" | "denied") => {
    writeStoredAnalyticsConsent(choice);
    setState(choice);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("veyrai:consent-updated", { detail: choice }));
    }
    setOpen(false);
  };

  const handleReset = () => {
    try {
      window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    } catch {}
    const next = readStoredAnalyticsConsent(geoPolicy);
    setState(next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("veyrai:consent-updated", { detail: next }));
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
      >
        <SlidersHorizontal className="w-3 h-3" />
        <span>Privacy &amp; Analytics Settings</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="veyrai-privacy-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="max-w-md w-full rounded-2xl border border-white/15 bg-[#0b101b] p-6 space-y-4 text-left shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2 text-white">
                <ShieldCheck className="w-5 h-5 text-[#FFE57F]" />
                <h2 id="veyrai-privacy-title" className="text-base font-bold">
                  Privacy &amp; Analytics Settings
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close privacy preferences"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Veyrai collects lightweight aggregate page counts internally without personal identifiers, advertising trackers, or remarketing cookies. Do Not Track (DNT) and Global Privacy Control (GPC) signals are automatically honored.
            </p>

            <div className="rounded-xl border border-white/10 bg-[#06070d] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Google Analytics 4 Status:</span>
                <span className="font-mono font-bold text-[#FFE57F]">
                  {state === "granted" ? "ENABLED" : state === "denied" ? "OPTED OUT" : "DISABLED (CONSENT REQUIRED)"}
                </span>
              </div>
              {optInRegion && state === "unset" && (
                <p className="text-[11px] text-slate-400">
                  Your timezone indicates an opt-in privacy jurisdiction; GA4 remains disabled until you choose Enable below.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleSetChoice("granted")}
                className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-white text-[#06070d] text-xs font-bold hover:bg-[#FFE57F] transition-colors cursor-pointer"
              >
                Enable GA4
              </button>
              <button
                type="button"
                onClick={() => handleSetChoice("denied")}
                className="flex-1 min-h-[40px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white hover:border-rose-400 transition-colors cursor-pointer"
              >
                Disable GA4
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2 text-[11px] font-mono text-slate-400 hover:text-white cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
