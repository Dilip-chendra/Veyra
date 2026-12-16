"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  GA_MEASUREMENT_ID,
  isAnalyticsProductionHost,
  readStoredAnalyticsConsent,
  sanitizeAnalyticsPath,
  writeStoredAnalyticsConsent,
  type AnalyticsConsentState,
} from "@/lib/analytics";

export function GoogleAnalyticsConsent() {
  const pathname = usePathname();
  const [eligibleProdHost, setEligibleProdHost] = useState(false);
  const [consent, setConsent] = useState<AnalyticsConsentState>("denied");
  const [showBanner, setShowBanner] = useState(false);
  const initializedRef = useRef(false);
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isProd = isAnalyticsProductionHost(window.location.hostname, window.navigator);
    setEligibleProdHost(isProd);
    if (!isProd) return;

    const stored = readStoredAnalyticsConsent();
    setConsent(stored);
    if (stored === "unset") {
      setShowBanner(true);
    }
  }, []);

  useEffect(() => {
    if (!eligibleProdHost || consent !== "granted") return;
    if (typeof window === "undefined") return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      window.dataLayer = window.dataLayer || [];
      window.gtag =
        window.gtag ||
        function gtag() {
          // eslint-disable-next-line prefer-rest-params
          window.dataLayer?.push(arguments);
        };

      window.gtag("consent", "default", {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
      window.gtag("js", new Date());
      window.gtag("config", GA_MEASUREMENT_ID, {
        send_page_view: false,
        anonymize_ip: true,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_flags: "SameSite=Lax;Secure",
      });

      const existing = document.querySelector(`script[data-veyra-ga="${GA_MEASUREMENT_ID}"]`);
      if (!existing) {
        const script = document.createElement("script");
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
        script.setAttribute("data-veyra-ga", GA_MEASUREMENT_ID);
        document.head.appendChild(script);
      }
    }

    const cleanPath = sanitizeAnalyticsPath(pathname);
    if (lastTrackedPathRef.current !== cleanPath && typeof window.gtag === "function") {
      lastTrackedPathRef.current = cleanPath;
      window.gtag("event", "page_view", {
        page_path: cleanPath,
        page_location: `https://${window.location.hostname}${cleanPath}`,
      });
    }
  }, [eligibleProdHost, consent, pathname]);

  if (!eligibleProdHost || !showBanner) {
    return null;
  }

  const handleChoice = (choice: "granted" | "denied") => {
    writeStoredAnalyticsConsent(choice);
    setConsent(choice);
    setShowBanner(false);
    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      window.gtag("consent", "update", {
        analytics_storage: choice,
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
    }
  };

  return (
    <aside
      aria-label="Analytics privacy preferences"
      className="fixed bottom-4 right-4 z-50 max-w-sm rounded-2xl border border-white/15 bg-[#0b0d17]/95 backdrop-blur-md p-4 shadow-2xl text-white"
    >
      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FFE57F]">
          Analytics &amp; Privacy
        </p>
        <p className="text-xs text-slate-300 leading-relaxed">
          Allow aggregated usage analytics to improve Veyrai? We never collect names, emails, transcripts, or scores.
        </p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleChoice("denied")}
            className="min-h-[38px] px-3 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white transition"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => handleChoice("granted")}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#FFE57F] text-[#06070d] font-semibold text-xs hover:opacity-90 transition"
          >
            Accept Analytics
          </button>
        </div>
      </div>
    </aside>
  );
}
