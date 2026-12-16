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
  const initializedRef = useRef(false);
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isProd = isAnalyticsProductionHost(window.location.hostname, window.navigator);
    setEligibleProdHost(isProd);
    if (!isProd) return;

    const stored = readStoredAnalyticsConsent();
    setConsent(stored);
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

  return null;
}
