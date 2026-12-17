"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  GA_MEASUREMENT_ID,
  isAnalyticsProductionHost,
  markAnalyticsDedupe,
  readStoredAnalyticsConsent,
  sanitizeAnalyticsPath,
  sendFirstPartyAggregatePing,
  type AnalyticsConsentState,
} from "@/lib/analytics";

export function GoogleAnalyticsConsent() {
  const pathname = usePathname();
  const [eligibleProdHost, setEligibleProdHost] = useState(false);
  const [consent, setConsent] = useState<AnalyticsConsentState>("denied");
  const initializedRef = useRef(false);
  const lastTrackedPathRef = useRef<string | null>(null);
  const lastFirstPartyPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isProd = isAnalyticsProductionHost(window.location.hostname, window.navigator);
    setEligibleProdHost(isProd);
    let latestPolicy: { optInRequired?: boolean; country?: string | null } | null = null;
    // Start conservative ("unset" or explicit user choice) until authoritative Edge Geo policy confirms
    setConsent(readStoredAnalyticsConsent(null));

    if (isProd) {
      fetch("/api/analytics/policy", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((pol) => {
          latestPolicy = pol;
          setConsent(readStoredAnalyticsConsent(pol));
        })
        .catch(() => null);
    }

    const handleUpdate = () => setConsent(readStoredAnalyticsConsent(latestPolicy));
    window.addEventListener("veyrai:consent-updated", handleUpdate);
    return () => window.removeEventListener("veyrai:consent-updated", handleUpdate);
  }, []);

  // Aggregate privacy-friendly first-party tracking (respects DNT/GPC, zero PII/cookies)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const cleanPath = sanitizeAnalyticsPath(pathname);
    if (lastFirstPartyPathRef.current === cleanPath) return;
    lastFirstPartyPathRef.current = cleanPath;

    const batch: Array<{ metricType: "PAGE_VIEW" | "EVENT" | "SOURCE"; dimensionKey: string }> = [
      { metricType: "PAGE_VIEW", dimensionKey: cleanPath },
    ];
    if (markAnalyticsDedupe("first_party_session_visit")) {
      batch.push({ metricType: "EVENT", dimensionKey: "website_visit" });
      const refHost = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "direct";
      const src = refHost.includes("google.")
        ? "google"
        : refHost.includes("linkedin.com")
          ? "linkedin"
          : refHost.includes("github.com")
            ? "github"
            : refHost.includes("x.com") || refHost === "t.co"
              ? "x"
              : refHost || "direct";
      batch.push({ metricType: "SOURCE", dimensionKey: src });
    }
    sendFirstPartyAggregatePing(batch);
  }, [pathname]);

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
