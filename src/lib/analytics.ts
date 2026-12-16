/**
 * Veyrai Analytics & Telemetry Utility (GA4 G-Y385FZNN4X)
 * Privacy-first, consent-aware, production-only telemetry.
 * Never transmits PII, candidate details, transcripts, private org IDs, or invite tokens.
 */

declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
    dataLayer?: any[];
  }
}

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-Y385FZNN4X";
export const GA_STREAM_ID = "16559315212";
export const ANALYTICS_CONSENT_KEY = "veyra_analytics_consent";

export type AnalyticsConsentState = "granted" | "denied" | "unset";

export type VeyraiAnalyticsEvent =
  | "sign_up"
  | "login"
  | "interview_started"
  | "interview_completed"
  | "coding_assessment_completed"
  | "job_viewed"
  | "studio_viewed"
  | "brand_studio_opened"
  | "brand_preview_started"
  | "brand_preview_completed"
  | "feature_selected"
  | "platform_request_submitted"
  | "org_portal_viewed"
  | "generate_lead"
  | "demo_created"
  | "demo_viewed"
  | "demo_requested"
  | "platform_enquiry_submitted"
  | "organisation_approved"
  | "organisation_setup_completed"
  | "first_candidate_invited"
  | "first_assessment_created"
  | "first_assessment_completed"
  | "organisation_activated"
  | "begin_checkout"
  | "purchase"
  | "compiler_page_view"
  | "compiler_run_clicked"
  | "compiler_run_success"
  | "compiler_run_error"
  | "compiler_language_changed"
  | "compiler_signup_started"
  | "compiler_signup_completed"
  | "ai_interview_started_from_compiler";

export type CompilerAnalyticsEvent = Extract<
  VeyraiAnalyticsEvent,
  | "compiler_page_view"
  | "compiler_run_clicked"
  | "compiler_run_success"
  | "compiler_run_error"
  | "compiler_language_changed"
  | "compiler_signup_started"
  | "compiler_signup_completed"
  | "ai_interview_started_from_compiler"
>;

const BANNED_PARAM_KEYS = new Set([
  "email",
  "user_email",
  "requesteremail",
  "name",
  "fullname",
  "candidate_name",
  "phone",
  "token",
  "invitetoken",
  "invite_token",
  "password",
  "secret",
  "transcript",
  "answer",
  "code",
  "resume",
  "score",
  "overallscore",
  "orgid",
  "org_id",
  "orgname",
  "organizationname",
  "displayname",
  "apikey",
]);

const PRODUCTION_HOSTS = new Set(["veyrai.world", "www.veyrai.world"]);
const firedDedupeKeys = new Set<string>();

export function isAnalyticsProductionHost(
  hostname?: string | null,
  nav?: { webdriver?: boolean } | null
): boolean {
  if (!hostname) return false;
  const host = hostname.toLowerCase().trim().split(":")[0];
  if (!PRODUCTION_HOSTS.has(host)) return false;
  if (nav?.webdriver === true) return false;
  return true;
}

export interface ClientAnalyticsGeoPolicy {
  optInRequired?: boolean;
  country?: string | null;
}

export function isOptInConsentJurisdiction(serverPolicy?: ClientAnalyticsGeoPolicy | null): boolean {
  // Never determine consent permissiveness purely from client browser timezone.
  // Conservative default: if authoritative server geo policy is unavailable or flags opt-in, require consent.
  if (!serverPolicy || serverPolicy.optInRequired !== false) {
    return true;
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (!tz || tz === "UTC" || tz.startsWith("Etc/") || tz.startsWith("Europe/")) {
      return true;
    }
    const langs = Array.isArray(navigator?.languages) ? navigator.languages.join(",").toLowerCase() : "";
    if (/(en-gb|de|fr|es|it|nl|pl|pt|sv|fi|da|nb|nn)/.test(langs) && tz.startsWith("America/") === false) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function isPrivacySignalActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(ANALYTICS_CONSENT_KEY) === "denied") return true;
    const nav = typeof navigator !== "undefined" ? navigator : window.navigator;
    if (nav?.doNotTrack === "1") return true;
    if ((nav as { globalPrivacyControl?: boolean })?.globalPrivacyControl === true) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function readStoredAnalyticsConsent(
  serverPolicy?: ClientAnalyticsGeoPolicy | null
): AnalyticsConsentState {
  if (typeof window === "undefined") return "unset";
  try {
    const nav = typeof navigator !== "undefined" ? navigator : window.navigator;
    if (
      nav?.doNotTrack === "1" ||
      (nav as { globalPrivacyControl?: boolean })?.globalPrivacyControl === true
    ) {
      return "denied";
    }
    const val = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    if (val === "denied") return "denied";
    if (val === "granted") return "granted";
    // Conservative default whenever jurisdiction requires opt-in OR server geo policy is uncertain
    if (isOptInConsentJurisdiction(serverPolicy)) {
      return "unset";
    }
  } catch {
    return "denied";
  }
  return "granted";
}

export function writeStoredAnalyticsConsent(state: "granted" | "denied"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, state);
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeAnalyticsPath(rawPath: string | null | undefined): string {
  const pathOnly = String(rawPath || "/").split("?")[0].split("#")[0] || "/";
  return pathOnly
    .replace(/\/interviews\/[^/]+/gi, "/interviews/[session]")
    .replace(/\/referral\/[^/]+/gi, "/referral/[code]")
    .replace(/\/r\/[^/]+/gi, "/r/[code]")
    .replace(/\/org\/[^/]+/gi, "/org/[tenant]")
    .replace(/\/p\/[^/]+/gi, "/p/[portal]")
    .replace(/\/demo\/[^/]+/gi, "/demo/[token]");
}

// Only safe non-conversion telemetry may emit from client beacons; business conversions are server-only
const FIRST_PARTY_ALLOWED_EVENTS = new Set([
  "website_visit",
  "studio_viewed",
  "demo_viewed",
]);

export function sendFirstPartyAggregatePing(
  items: Array<{ metricType: "PAGE_VIEW" | "EVENT" | "SOURCE"; dimensionKey: string }>
): void {
  if (typeof window === "undefined") return;
  if (window.navigator?.webdriver === true) return;
  if (isPrivacySignalActive()) return;
  const host = window.location.hostname.toLowerCase().split(":")[0];
  // Never pollute production DB from non-prod when testing locally unless explicitly enabled in staging/prod
  const isProdOrStaging = host === "veyrai.world" || host === "www.veyrai.world" || host === "veyra-staging.soultech351.workers.dev";
  if (!isProdOrStaging) return;

  try {
    const payload = JSON.stringify({ items: items.slice(0, 5) });
    if (typeof window.navigator?.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      window.navigator.sendBeacon("/api/analytics/collect", blob);
      return;
    }
    fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking
  }
}

export function scrubAnalyticsParams(
  params?: Record<string, string | number | boolean | null | undefined>
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  if (!params) return clean;

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const lowerKey = key.toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (BANNED_PARAM_KEYS.has(lowerKey)) continue;

    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed || trimmed.includes("@") || trimmed.length > 120) continue;
      clean[key] = trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      clean[key] = value;
    }
  }
  return clean;
}

export function markAnalyticsDedupe(dedupeKey: string): boolean {
  if (!dedupeKey) return true;
  if (firedDedupeKeys.has(dedupeKey)) return false;

  if (typeof window !== "undefined") {
    try {
      const storageKey = `veyra_ga_evt:${dedupeKey}`;
      if (window.sessionStorage.getItem(storageKey) === "1") {
        firedDedupeKeys.add(dedupeKey);
        return false;
      }
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // Fall back to in-memory set only
    }
  }

  firedDedupeKeys.add(dedupeKey);
  return true;
}

export function trackAnalyticsEvent(
  eventName: VeyraiAnalyticsEvent,
  params?: Record<string, string | number | boolean | null | undefined>,
  dedupeKey?: string
): boolean {
  if (typeof window === "undefined") return false;
  if (dedupeKey && !markAnalyticsDedupe(`${eventName}:${dedupeKey}`)) {
    return false;
  }
  if (!isAnalyticsProductionHost(window.location.hostname, window.navigator)) {
    if (FIRST_PARTY_ALLOWED_EVENTS.has(eventName)) {
      sendFirstPartyAggregatePing([{ metricType: "EVENT", dimensionKey: eventName }]);
    }
    return false;
  }

  try {
    const cleanPayload = scrubAnalyticsParams({
      ...params,
      page_path: sanitizeAnalyticsPath(params?.page_path ? String(params.page_path) : window.location.pathname),
    });

    if (FIRST_PARTY_ALLOWED_EVENTS.has(eventName)) {
      sendFirstPartyAggregatePing([{ metricType: "EVENT", dimensionKey: eventName }]);
    }

    if (readStoredAnalyticsConsent() !== "granted") {
      return false;
    }

    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, cleanPayload);
      return true;
    }
  } catch {
    // Fail silently on tracking blockers
  }
  return false;
}

interface CompilerEventParams {
  language: string;
  page_path?: string;
  execution_time_ms?: number;
  exit_code?: number;
  has_stdin?: boolean;
  is_guest?: boolean;
  error_type?: string;
  source_page?: string;
}

export function trackCompilerEvent(
  eventName: CompilerAnalyticsEvent,
  params: CompilerEventParams
): void {
  trackAnalyticsEvent(eventName, {
    language: params.language,
    page_path: params.page_path,
    execution_time_ms: params.execution_time_ms,
    exit_code: params.exit_code,
    has_stdin: params.has_stdin,
    is_guest: params.is_guest,
    error_type: params.error_type,
    source_page: params.source_page || "online_compiler",
  });
}
