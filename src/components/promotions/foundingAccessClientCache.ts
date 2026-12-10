"use client";

let inFlightPromise: Promise<any> | null = null;
let cachedResponse: { expiresAt: number; data: any } | null = null;

/**
 * Deduplicates simultaneous client fetches to /api/founding-access across sibling components
 * (e.g., FoundingAccessDashboardBadge + FoundingAccessBanner on /dashboard).
 */
export async function fetchFoundingAccessDeduplicated(forceRefresh = false): Promise<any> {
  if (!forceRefresh && cachedResponse && cachedResponse.expiresAt > Date.now()) {
    return cachedResponse.data;
  }
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch("/api/founding-access")
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      if (json?.success) {
        cachedResponse = { expiresAt: Date.now() + 20_000, data: json };
      }
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function clearFoundingAccessClientCache(): void {
  cachedResponse = null;
  inFlightPromise = null;
}
