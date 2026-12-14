export interface OAuthOriginRequest {
  headers: { get(name: string): string | null };
  nextUrl?: { host?: string; protocol?: string };
}

const ALLOWED_CANONICAL_HOSTS: Readonly<Record<string, string>> = {
  "veyrai.world": "https://veyrai.world",
  "www.veyrai.world": "https://veyrai.world",
  "veyra.soultech351.workers.dev": "https://veyra.soultech351.workers.dev",
  "veyra-staging.soultech351.workers.dev": "https://veyra-staging.soultech351.workers.dev",
  "localhost:3000": "http://localhost:3000",
  "127.0.0.1:3000": "http://localhost:3000",
};

function canonicalizeAllowedHost(rawHost: string | null | undefined, forwardedProto?: string | null): string | null {
  if (!rawHost || typeof rawHost !== "string") return null;
  const cleanHost = rawHost.split(",")[0].trim().toLowerCase();
  if (!cleanHost) return null;

  const mapped = ALLOWED_CANONICAL_HOSTS[cleanHost];
  if (mapped) {
    if (cleanHost === "localhost:3000" || cleanHost === "127.0.0.1:3000") {
      const proto = forwardedProto?.split(",")[0].trim().toLowerCase() === "https" ? "https" : "http";
      return `${proto}://localhost:3000`;
    }
    return mapped;
  }

  return null;
}

/**
 * Resolves the canonical public origin for OAuth redirect_uri generation.
 *
 * Strictly validates candidate host headers (x-forwarded-host, host, nextUrl) against
 * an explicit allowlist of registered OAuth domains (veyrai.world, veyra.soultech351.workers.dev,
 * localhost:3000) to prevent:
 * - Cloudflare / OpenNext internal URL mismatches (e.g. http:// scheme or internal hostnames)
 * - Redirect mismatches between custom production domain and workers.dev preview URL
 * - Host-header poisoning / open-redirect spoofing attacks
 */
export function resolveOAuthOrigin(req: OAuthOriginRequest): string {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  const forwardedHost = req.headers.get("x-forwarded-host");
  const hostHeader = req.headers.get("host");
  const nextUrlHost = req.nextUrl?.host;

  // 1. Prefer verified browser-facing forwarded/host headers on registered domains
  const fromForwarded = canonicalizeAllowedHost(forwardedHost, forwardedProto);
  if (fromForwarded) return fromForwarded;

  const fromHost = canonicalizeAllowedHost(hostHeader, forwardedProto);
  if (fromHost) return fromHost;

  const fromNextUrl = canonicalizeAllowedHost(nextUrlHost, req.nextUrl?.protocol?.replace(/:$/, ""));
  if (fromNextUrl) return fromNextUrl;

  // 2. Fallback to configured explicit env URL if it maps to a valid allowlisted host
  const envUrlCandidates = [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.AUTH_URL,
    process.env.NEXTAUTH_URL,
  ];
  for (const candidate of envUrlCandidates) {
    if (!candidate || typeof candidate !== "string") continue;
    try {
      const parsed = new URL(candidate.trim());
      const mapped = canonicalizeAllowedHost(parsed.host, parsed.protocol.replace(/:$/, ""));
      if (mapped) return mapped;
    } catch {
      // Ignore malformed env candidate
    }
  }

  // 3. Authoritative production default
  return "https://veyrai.world";
}

/**
 * Validates whether a saved origin cookie is one of the registered OAuth origins.
 */
export function validateAllowedOAuthOrigin(candidate: string | null | undefined): string | null {
  if (!candidate || typeof candidate !== "string") return null;
  try {
    const parsed = new URL(candidate.trim());
    return canonicalizeAllowedHost(parsed.host, parsed.protocol.replace(/:$/, ""));
  } catch {
    return null;
  }
}

export function isSecureOrigin(origin: string): boolean {
  return origin.startsWith("https://");
}
