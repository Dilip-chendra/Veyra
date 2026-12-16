import { sanitizeAnalyticsPath } from "../analytics.ts";

export const ALLOWED_AGGREGATE_EVENTS = new Set([
  "website_visit",
  "sign_up",
  "interview_completed",
  "studio_viewed",
  "demo_created",
  "demo_viewed",
  "demo_requested",
  "organisation_approved",
  "organisation_setup_completed",
  "first_candidate_invited",
  "first_assessment_created",
  "first_assessment_completed",
  "organisation_activated",
  "platform_request_submitted",
  "purchase",
]);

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

export function sanitizeAggregateDimension(
  metricType: "PAGE_VIEW" | "EVENT" | "SOURCE",
  rawValue: string
): string | null {
  const val = String(rawValue || "").trim();
  if (!val) return null;

  if (metricType === "EVENT") {
    const clean = val.toLowerCase();
    return ALLOWED_AGGREGATE_EVENTS.has(clean) ? clean : null;
  }

  if (metricType === "SOURCE") {
    return (
      val
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "")
        .slice(0, 48) || "direct"
    );
  }

  // PAGE_VIEW
  const safePath = sanitizeAnalyticsPath(val)
    .replace(/\/demo\/[^/]+/gi, "/demo/[token]")
    .slice(0, 120);
  return safePath.startsWith("/") ? safePath : "/";
}
