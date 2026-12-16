import { sanitizeAnalyticsPath } from "../analytics.ts";

// Safe non-conversion client telemetry permitted from unauthenticated browser beacons
export const CLIENT_BEACON_ALLOWED_EVENTS = new Set([
  "website_visit",
  "studio_viewed",
  "demo_viewed",
]);

// Business conversions MUST originate strictly from authoritative server-side database handlers
export const SERVER_ONLY_CONVERSION_EVENTS = new Set([
  "sign_up",
  "interview_completed",
  "demo_created",
  "demo_requested",
  "organisation_approved",
  "organisation_setup_completed",
  "first_candidate_invited",
  "first_assessment_created",
  "first_assessment_completed",
  "organisation_activated",
  "platform_request_submitted",
  "purchase",
  "dodo_checkout_started",
  "dodo_test_completed",
]);

export const ALLOWED_AGGREGATE_EVENTS = new Set([
  ...CLIENT_BEACON_ALLOWED_EVENTS,
  ...SERVER_ONLY_CONVERSION_EVENTS,
]);

const OPT_IN_REQUIRED_COUNTRIES = new Set([
  // EU / EEA + UK + Switzerland
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
  "IS", "IE", "IT", "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL", "PT", "RO",
  "SK", "SI", "ES", "SE", "GB", "UK", "CH",
  // Strict opt-in / prior-consent jurisdictions globally
  "BR", "CA", "AU", "NZ", "JP", "KR", "SG", "IN", "ZA", "AR",
]);

const US_PRIVACY_STATES = new Set([
  "CA", "CO", "CT", "DE", "FL", "IA", "MD", "MN", "MT", "NE", "NH", "NJ", "OR", "TN", "TX", "UT", "VA",
]);

export interface AnalyticsGeoPolicy {
  optInRequired: boolean;
  country: string | null;
  regionCode: string | null;
  reason: string;
}

/**
 * Authoritative conservative jurisdiction resolver.
 * Never infers permission from browser timezone alone; defaults to optInRequired=true when
 * country is unknown, private, missing, or covered by opt-in privacy regimes.
 */
export function resolveAnalyticsGeoPolicy(
  rawCountry?: string | null,
  rawRegionCode?: string | null
): AnalyticsGeoPolicy {
  const country = typeof rawCountry === "string" ? rawCountry.trim().toUpperCase() : "";
  const regionCode = typeof rawRegionCode === "string" ? rawRegionCode.trim().toUpperCase() : null;

  if (!country || country === "XX" || country === "T1" || country.length !== 2) {
    return { optInRequired: true, country: country || null, regionCode, reason: "uncertain_jurisdiction_conservative_default" };
  }
  if (OPT_IN_REQUIRED_COUNTRIES.has(country)) {
    return { optInRequired: true, country, regionCode, reason: "opt_in_country" };
  }
  if (country === "US" && (!regionCode || US_PRIVACY_STATES.has(regionCode))) {
    return { optInRequired: true, country, regionCode, reason: "us_privacy_state_or_unknown" };
  }
  return { optInRequired: false, country, regionCode, reason: "confirmed_opt_out_permitted" };
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function normalizeTrafficSource(
  rawReferrer?: string | null,
  rawUtmSource?: string | null
): string {
  if (rawUtmSource && typeof rawUtmSource === "string") {
    const cleanUtm = rawUtmSource
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 32);
    if (cleanUtm) return cleanUtm;
  }

  if (!rawReferrer || typeof rawReferrer !== "string" || !rawReferrer.trim()) {
    return "direct";
  }

  try {
    const parsed = new URL(rawReferrer.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!host) return "direct";
    if (host.includes("google.")) return "google";
    if (host.includes("linkedin.com")) return "linkedin";
    if (host.includes("github.com")) return "github";
    if (host === "t.co" || host.includes("twitter.com") || host.includes("x.com")) return "x";
    if (host.includes("bing.com")) return "bing";
    if (host.includes("chatgpt.com") || host.includes("perplexity.ai")) return "ai_search";
    if (host.includes("veyrai.world") || host.includes("veyra")) return "internal";
    return host.slice(0, 48);
  } catch {
    return "direct";
  }
}

function cleanDimensionValue(
  metricType: "PAGE_VIEW" | "EVENT" | "SOURCE",
  rawValue: string,
  allowedEvents: Set<string>
): string | null {
  const val = String(rawValue || "").trim();
  if (!val) return null;

  if (metricType === "EVENT") {
    const clean = val.toLowerCase();
    return allowedEvents.has(clean) ? clean : null;
  }

  if (metricType === "SOURCE") {
    return (
      val
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "")
        .slice(0, 48) || "direct"
    );
  }

  const safePath = sanitizeAnalyticsPath(val)
    .replace(/\/demo\/[^/]+/gi, "/demo/[token]")
    .slice(0, 120);
  return safePath.startsWith("/") ? safePath : "/";
}

export function sanitizeAggregateDimension(
  metricType: "PAGE_VIEW" | "EVENT" | "SOURCE",
  rawValue: string
): string | null {
  return cleanDimensionValue(metricType, rawValue, ALLOWED_AGGREGATE_EVENTS);
}

/** Strict validator for unauthenticated client beacons: rejects business conversion events. */
export function sanitizeClientBeaconDimension(
  metricType: "PAGE_VIEW" | "EVENT" | "SOURCE",
  rawValue: string
): string | null {
  return cleanDimensionValue(metricType, rawValue, CLIENT_BEACON_ALLOWED_EVENTS);
}
