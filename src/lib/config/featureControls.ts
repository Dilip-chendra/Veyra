/**
 * Controlled Release Feature Controls (Phase 5.1 Commercial Release Readiness)
 *
 * Strictly zero-Prisma & Edge/Client safe.
 * - Enables approved production capabilities for individuals, Veyrai Studio, branded portals,
 *   customer onboarding, personalised demos, Founder CRM, Razorpay INR, and privacy analytics.
 * - Hides unapproved international prices, Dodo Payments sandbox checkout, and live Dodo Payments
 *   from ordinary production users until explicit Founder commercial sign-off.
 */

export interface PlatformFeatureControls {
  // Production-approved commercial capabilities
  individualStudents: boolean;
  veyraiStudio: boolean;
  brandedOrgPortals: boolean;
  customerOnboarding: boolean;
  personalisedDemos: boolean;
  founderCommercialPipeline: boolean;
  razorpayPayments: boolean;
  firstPartyPrivacyAnalytics: boolean;
  // Gated / restricted capabilities
  dodoSandboxPreview: boolean;
  unapprovedInternationalPricing: boolean;
  liveDodoPayments: boolean;
  isProductionEnvironment: boolean;
}

function readEnv(
  key: string,
  envLike?: Record<string, string | undefined>
): string | undefined {
  if (envLike && Object.prototype.hasOwnProperty.call(envLike, key)) {
    return envLike[key];
  }
  if (typeof process !== "undefined" && process.env) {
    return process.env[key];
  }
  return undefined;
}

export function isProductionDomainHost(hostname?: string | null): boolean {
  const clean = String(hostname || "").trim().toLowerCase();
  if (!clean) return false;
  return clean === "veyrai.world" || clean === "www.veyrai.world";
}

export function resolveFeatureControls(opts?: {
  hostname?: string | null;
  env?: Record<string, string | undefined>;
}): PlatformFeatureControls {
  const env = opts?.env;
  const appUrl =
    readEnv("NEXT_PUBLIC_APP_URL", env) ||
    readEnv("APP_URL", env) ||
    "";
  let derivedHost = String(opts?.hostname || "").trim().toLowerCase();
  if (!derivedHost && appUrl) {
    try {
      derivedHost = new URL(appUrl).hostname.toLowerCase();
    } catch {
      derivedHost = "";
    }
  }

  const isProdHost =
    isProductionDomainHost(derivedHost) ||
    (Boolean(appUrl) && isProductionDomainHost(new URL(appUrl.startsWith("http") ? appUrl : `https://${appUrl}`).hostname));

  const publicSandboxFlag =
    String(readEnv("NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW", env) || "").toLowerCase() === "true";
  const serverSandboxFlag =
    String(readEnv("ENABLE_DODO_SANDBOX_PREVIEW", env) || "").toLowerCase() === "true";

  const allowLive =
    String(readEnv("ALLOW_LIVE_DODO_PAYMENTS", env) || "false").toLowerCase() === "true";
  const forceTest =
    String(readEnv("DODO_PAYMENTS_TEST_MODE", env) || "true").toLowerCase() === "false";

  // Never show unapproved international prices / Dodo sandbox controls on veyrai.world
  // unless explicitly enabled via release flags (default false on production).
  const dodoSandboxPreview = isProdHost
    ? publicSandboxFlag && serverSandboxFlag
    : publicSandboxFlag || serverSandboxFlag || true;

  return {
    individualStudents: true,
    veyraiStudio: true,
    brandedOrgPortals: true,
    customerOnboarding: true,
    personalisedDemos: true,
    founderCommercialPipeline: true,
    razorpayPayments: true,
    firstPartyPrivacyAnalytics: true,
    dodoSandboxPreview,
    unapprovedInternationalPricing: dodoSandboxPreview,
    liveDodoPayments: allowLive && forceTest,
    isProductionEnvironment: isProdHost,
  };
}

export function isDodoSandboxRouteAllowed(opts: {
  hostname?: string | null;
  env?: Record<string, string | undefined>;
  isFounder?: boolean;
}): boolean {
  const env = opts.env;
  const enableFlag = String(readEnv("ENABLE_DODO_SANDBOX_PREVIEW", env) || "").toLowerCase();
  const publicFlag = String(readEnv("NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW", env) || "").toLowerCase();
  const isProd = isProductionDomainHost(opts.hostname);

  if (enableFlag === "false" || (isProd && publicFlag !== "true")) {
    return Boolean(opts.isFounder && enableFlag !== "false");
  }
  return true;
}
