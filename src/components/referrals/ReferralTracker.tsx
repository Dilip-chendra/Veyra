"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export function ReferralTracker() {
  const searchParams = useSearchParams();

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ref = searchParams?.get("ref") || searchParams?.get("code");
    if (!ref) return;

    try {
      // Manage persistent anonymous visitor ID
      let visitorId = localStorage.getItem("veyra_vid");
      if (!visitorId) {
        visitorId = "vid_" + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
        localStorage.setItem("veyra_vid", visitorId);
      }

      // Store in sessionStorage as backup for registration forms
      sessionStorage.setItem("veyra_pending_ref", ref.trim());

      const url = new URL("/api/referrals/resolve", window.location.origin);
      url.searchParams.set("ref", ref.trim());
      url.searchParams.set("vid", visitorId);
      url.searchParams.set("landingPage", window.location.pathname);

      const campaign = searchParams?.get("utm_campaign");
      if (campaign) url.searchParams.set("utm_campaign", campaign);

      fetch(url.toString(), {
        method: "GET",
        credentials: "include", // Ensures attribution cookie is stored
      }).catch((err) => {
        console.debug("[ReferralTracker] Could not resolve referral code:", err);
      });
    } catch (e) {
      console.debug("[ReferralTracker] Error tracking referral:", e);
    }
  }, [searchParams]);

  return null;
}
