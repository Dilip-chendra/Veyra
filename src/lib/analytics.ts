/**
 * Veyrai Analytics & Telemetry Utility
 * Safely dispatches GA4 custom events without leaking PII, source code, or credentials.
 */

declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
    dataLayer?: any[];
  }
}

export type CompilerAnalyticsEvent =
  | "compiler_page_view"
  | "compiler_run_clicked"
  | "compiler_run_success"
  | "compiler_run_error"
  | "compiler_language_changed"
  | "compiler_signup_started"
  | "compiler_signup_completed"
  | "ai_interview_started_from_compiler";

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
  if (typeof window === "undefined") return;

  try {
    const payload = {
      language: params.language,
      page_path: params.page_path || window.location.pathname,
      execution_time_ms: params.execution_time_ms,
      exit_code: params.exit_code,
      has_stdin: params.has_stdin,
      is_guest: params.is_guest,
      error_type: params.error_type,
      source_page: params.source_page || "online_compiler",
    };

    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, payload);
    } else if (process.env.NODE_ENV === "development") {
      console.log(`[Analytics Event] ${eventName}:`, payload);
    }
  } catch (err) {
    // Fail silently to avoid breaking UI on tracking blockers
  }
}
