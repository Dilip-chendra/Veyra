import {
  getPlanAllowedFeaturePool,
  parseEnabledFeatures,
  sanitizeOrganizationBrandInput,
  type OrgFeatureKey,
} from "../services/tenantAccessService.ts";

export type EnterpriseOrgRole =
  | "ORG_OWNER"
  | "ORG_ADMIN"
  | "PLACEMENT_OFFICER"
  | "TRAINER_RECRUITER"
  | "READ_ONLY_REVIEWER"
  | "STUDENT_CANDIDATE";

export type EnterprisePermission =
  | "org:view_workspace"
  | "org:manage_members"
  | "org:manage_invites"
  | "org:manage_branding"
  | "org:manage_domains"
  | "org:manage_features"
  | "org:manage_billing"
  | "org:manage_byok"
  | "org:manage_proctoring_reviews"
  | "org:view_analytics"
  | "org:export_reports"
  | "org:view_assigned_interviews"
  | "org:view_all_interviews"
  | "org:take_interview";

const ENTERPRISE_ROLE_PERMISSIONS: Readonly<Record<EnterpriseOrgRole, EnterprisePermission[]>> = {
  ORG_OWNER: [
    "org:view_workspace",
    "org:manage_members",
    "org:manage_invites",
    "org:manage_branding",
    "org:manage_domains",
    "org:manage_features",
    "org:manage_billing",
    "org:manage_byok",
    "org:manage_proctoring_reviews",
    "org:view_analytics",
    "org:export_reports",
    "org:view_all_interviews",
  ],
  ORG_ADMIN: [
    "org:view_workspace",
    "org:manage_members",
    "org:manage_invites",
    "org:manage_branding",
    "org:manage_domains",
    "org:manage_features",
    "org:manage_billing",
    "org:manage_byok",
    "org:manage_proctoring_reviews",
    "org:view_analytics",
    "org:export_reports",
    "org:view_all_interviews",
  ],
  PLACEMENT_OFFICER: [
    "org:view_workspace",
    "org:manage_invites",
    "org:manage_proctoring_reviews",
    "org:view_analytics",
    "org:export_reports",
    "org:view_all_interviews",
  ],
  TRAINER_RECRUITER: [
    "org:view_workspace",
    "org:manage_invites",
    "org:manage_proctoring_reviews",
    "org:view_analytics",
    "org:view_assigned_interviews",
  ],
  READ_ONLY_REVIEWER: [
    "org:view_workspace",
    "org:view_analytics",
    "org:view_assigned_interviews",
  ],
  STUDENT_CANDIDATE: ["org:view_workspace", "org:take_interview"],
};

export function normalizeEnterpriseRole(raw?: string | null): EnterpriseOrgRole {
  const clean = String(raw || "").trim().toUpperCase();
  if (
    clean === "ORG_OWNER" ||
    clean === "ORG_ADMIN" ||
    clean === "PLACEMENT_OFFICER" ||
    clean === "TRAINER_RECRUITER" ||
    clean === "READ_ONLY_REVIEWER" ||
    clean === "STUDENT_CANDIDATE"
  ) {
    return clean;
  }
  return "STUDENT_CANDIDATE";
}

export function hasEnterprisePermission(role: string | null | undefined, perm: EnterprisePermission): boolean {
  const norm = normalizeEnterpriseRole(role);
  return ENTERPRISE_ROLE_PERMISSIONS[norm].includes(perm);
}

export type EnterpriseFontPreset = "INTER" | "PLUS_JAKARTA" | "SPACE_GROTESK" | "SYSTEM_SERIF";
export type HostingMode = "SUBPATH" | "SUBDOMAIN" | "CUSTOM_DOMAIN";

export const ENTERPRISE_FEATURE_KEYS = [
  "VOICE_INTERVIEWS",
  "LIVE_CODING",
  "SYSTEM_DESIGN",
  "SCORE_REPORTS",
  "RESUME_INTELLIGENCE",
  "CUSTOM_BRANDING",
  "CUSTOM_DOMAIN",
  "BULK_COHORTS",
  "BILLING_MANAGEMENT",
  "API_ACCESS",
  "WEBHOOKS",
  "REPORT_EXPORTS",
  "CUSTOM_QUESTION_BANKS",
  "SSO",
  "WHITE_LABEL_EMAIL",
  "INSTITUTIONAL_ANALYTICS",
  "GITHUB_ANALYSIS",
  "ADVANCED_PROCTORING",
  "WHITE_LABEL_FULL",
  "BYOK_AI",
] as const;

export type EnterpriseFeatureKey = (typeof ENTERPRISE_FEATURE_KEYS)[number];

export interface WhiteLabelBrandSnapshot {
  displayName: string;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontPreset: EnterpriseFontPreset;
  aiInterviewerName: string;
  welcomeMessage: string;
  loginTitle: string;
  loginSubtitle: string;
  heroHeadline: string;
  heroSubheadline: string;
  footerText: string;
  supportEmail: string | null;
  privacyUrl: string | null;
  termsUrl: string | null;
  emailSenderName: string | null;
  replyToEmail: string | null;
  removePoweredBy: boolean;
}

export interface WhiteLabelConfigEnvelope {
  whiteLabelContractEnabled: boolean;
  publishedAt: string | null;
  draftSnapshot: WhiteLabelBrandSnapshot;
  publishedSnapshot: WhiteLabelBrandSnapshot;
}

export interface SanitizedWhiteLabelInput {
  displayName?: string | null;
  logoLightUrl?: string | null;
  logoDarkUrl?: string | null;
  faviconUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  fontPreset?: string | null;
  aiInterviewerName?: string | null;
  welcomeMessage?: string | null;
  loginTitle?: string | null;
  loginSubtitle?: string | null;
  heroHeadline?: string | null;
  heroSubheadline?: string | null;
  footerText?: string | null;
  supportEmail?: string | null;
  privacyUrl?: string | null;
  termsUrl?: string | null;
  emailSenderName?: string | null;
  replyToEmail?: string | null;
  removePoweredBy?: boolean;
  whiteLabelContractEnabled?: boolean;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const FONT_PRESETS: ReadonlySet<EnterpriseFontPreset> = new Set([
  "INTER",
  "PLUS_JAKARTA",
  "SPACE_GROTESK",
  "SYSTEM_SERIF",
]);

function stripUnsafeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/javascript:/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/@import/gi, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const clean = raw.trim();
  return HEX_COLOR_RE.test(clean) ? clean : fallback;
}

export function sanitizeSafeImageUrl(raw: unknown, allowDataUrl = true): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") {
    throw new Error("Asset URL must be a string.");
  }
  const clean = raw.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (lower.includes("<script") || lower.startsWith("javascript:") || lower.startsWith("vbscript:")) {
    throw new Error("Unsafe script content blocked in branding asset.");
  }
  if (lower.startsWith("data:image/svg+xml") || lower.endsWith(".svg")) {
    throw new Error("SVG assets are blocked for XSS hardening. Upload PNG, JPEG, or WebP.");
  }
  if (lower.startsWith("data:image/")) {
    if (!allowDataUrl) {
      throw new Error("Data URL not permitted for this asset.");
    }
    const okPrefix =
      lower.startsWith("data:image/png;base64,") ||
      lower.startsWith("data:image/jpeg;base64,") ||
      lower.startsWith("data:image/webp;base64,") ||
      lower.startsWith("data:image/x-icon;base64,");
    if (!okPrefix) {
      throw new Error("Only PNG, JPEG, WebP, or ICO raster assets are allowed.");
    }
    if (clean.length > 2_800_000) {
      throw new Error("Image exceeds maximum allowed size (2 MB).");
    }
    return clean;
  }
  if (lower.startsWith("https://")) {
    const parsed = new URL(clean);
    if (parsed.protocol !== "https:") {
      throw new Error("Asset URL must use HTTPS.");
    }
    return parsed.toString();
  }
  if (clean.startsWith("/") && !clean.startsWith("//") && !clean.includes("..")) {
    return clean;
  }
  throw new Error("Brand asset URLs must be HTTPS, safe relative paths, or raster data URLs.");
}

export function sanitizeSafeExternalHttpUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") throw new Error("URL must be a string.");
  const clean = raw.trim();
  if (!clean) return null;
  const parsed = new URL(clean);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only HTTP/HTTPS URLs are allowed.");
  }
  return parsed.toString();
}

export function sanitizeOptionalEmail(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") throw new Error("Email must be a string.");
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  if (!EMAIL_RE.test(clean) || clean.length > 160) {
    throw new Error("Invalid support or reply-to email address.");
  }
  return clean;
}

export function buildDefaultSnapshot(org: {
  name?: string | null;
  displayName?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  aiInterviewerName?: string | null;
  welcomeMessage?: string | null;
}): WhiteLabelBrandSnapshot {
  const display = stripUnsafeText(org.displayName || org.name || "Veyrai Partner", 80) || "Veyrai Partner";
  return {
    displayName: display,
    logoLightUrl: org.logoUrl || null,
    logoDarkUrl: org.logoUrl || null,
    faviconUrl: null,
    primaryColor: sanitizeHexColor(org.primaryColor, "#635BEE"),
    secondaryColor: sanitizeHexColor(org.secondaryColor, "#B4A8FF"),
    accentColor: "#FFE57F",
    fontPreset: "INTER",
    aiInterviewerName: stripUnsafeText(org.aiInterviewerName || "Elena Rostova", 60) || "Elena Rostova",
    welcomeMessage:
      stripUnsafeText(
        org.welcomeMessage || "Complete your technical and voice assessment on our platform.",
        320
      ) || "Complete your technical and voice assessment on our platform.",
    loginTitle: `Sign in to ${display}`,
    loginSubtitle: "Access your assigned technical interviews, coding rounds, and skill records.",
    heroHeadline: `${display} Assessment Portal`,
    heroSubheadline: "Structured AI technical interviews, live coding evaluations, and evidence-backed readiness.",
    footerText: `${display} · Assessment Workspace`,
    supportEmail: null,
    privacyUrl: null,
    termsUrl: null,
    emailSenderName: display,
    replyToEmail: null,
    removePoweredBy: false,
  };
}

export function parseWhiteLabelEnvelope(org: {
  name?: string | null;
  displayName?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  aiInterviewerName?: string | null;
  welcomeMessage?: string | null;
  whiteLabelConfigJson?: string | null;
  commercialModel?: string | null;
  partnerTier?: string | null;
  enabledFeaturesJson?: string | null;
}): WhiteLabelConfigEnvelope {
  const fallback = buildDefaultSnapshot(org);
  let parsed: Record<string, any> = {};
  if (org.whiteLabelConfigJson) {
    try {
      const raw = JSON.parse(org.whiteLabelConfigJson);
      if (raw && typeof raw === "object") parsed = raw;
    } catch {
      parsed = {};
    }
  }

  const features = parseEnterpriseFeatures(org.enabledFeaturesJson);
  const contractEligible =
    Boolean(parsed.whiteLabelContractEnabled) ||
    org.commercialModel === "MODEL_E_DEDICATED_WHITE_LABEL" ||
    org.partnerTier === "RESELLER_OEM" ||
    features.includes("WHITE_LABEL_FULL");

  const mergeSnap = (candidate: any): WhiteLabelBrandSnapshot => {
    const c = candidate && typeof candidate === "object" ? candidate : {};
    const fontCandidate = String(c.fontPreset || fallback.fontPreset).toUpperCase() as EnterpriseFontPreset;
    const requestedRemovePoweredBy = Boolean(c.removePoweredBy);
    return {
      displayName: stripUnsafeText(c.displayName ?? fallback.displayName, 80) || fallback.displayName,
      logoLightUrl: c.logoLightUrl ?? fallback.logoLightUrl,
      logoDarkUrl: c.logoDarkUrl ?? fallback.logoDarkUrl,
      faviconUrl: c.faviconUrl ?? fallback.faviconUrl,
      primaryColor: sanitizeHexColor(c.primaryColor, fallback.primaryColor),
      secondaryColor: sanitizeHexColor(c.secondaryColor, fallback.secondaryColor),
      accentColor: sanitizeHexColor(c.accentColor, fallback.accentColor),
      fontPreset: FONT_PRESETS.has(fontCandidate) ? fontCandidate : "INTER",
      aiInterviewerName: stripUnsafeText(c.aiInterviewerName ?? fallback.aiInterviewerName, 60) || fallback.aiInterviewerName,
      welcomeMessage: stripUnsafeText(c.welcomeMessage ?? fallback.welcomeMessage, 320) || fallback.welcomeMessage,
      loginTitle: stripUnsafeText(c.loginTitle ?? fallback.loginTitle, 100) || fallback.loginTitle,
      loginSubtitle: stripUnsafeText(c.loginSubtitle ?? fallback.loginSubtitle, 220) || fallback.loginSubtitle,
      heroHeadline: stripUnsafeText(c.heroHeadline ?? fallback.heroHeadline, 120) || fallback.heroHeadline,
      heroSubheadline: stripUnsafeText(c.heroSubheadline ?? fallback.heroSubheadline, 260) || fallback.heroSubheadline,
      footerText: stripUnsafeText(c.footerText ?? fallback.footerText, 140) || fallback.footerText,
      supportEmail: c.supportEmail ?? fallback.supportEmail,
      privacyUrl: c.privacyUrl ?? fallback.privacyUrl,
      termsUrl: c.termsUrl ?? fallback.termsUrl,
      emailSenderName: stripUnsafeText(c.emailSenderName ?? fallback.emailSenderName ?? "", 80) || fallback.displayName,
      replyToEmail: c.replyToEmail ?? fallback.replyToEmail,
      removePoweredBy: contractEligible && requestedRemovePoweredBy,
    };
  };

  return {
    whiteLabelContractEnabled: contractEligible,
    publishedAt: typeof parsed.publishedAt === "string" ? parsed.publishedAt : null,
    draftSnapshot: mergeSnap(parsed.draftSnapshot || parsed),
    publishedSnapshot: mergeSnap(parsed.publishedSnapshot || parsed),
  };
}

export function applySanitizedWhiteLabelUpdate(
  currentEnvelope: WhiteLabelConfigEnvelope,
  input: SanitizedWhiteLabelInput,
  options: { publishNow: boolean; founderActor: boolean }
): WhiteLabelConfigEnvelope {
  const cleanLogoCandidate = input.logoDarkUrl !== undefined ? sanitizeSafeImageUrl(input.logoDarkUrl) : undefined;
  const cleanLightCandidate = input.logoLightUrl !== undefined ? sanitizeSafeImageUrl(input.logoLightUrl) : undefined;
  const baseCheck = sanitizeOrganizationBrandInput({
    displayName: input.displayName,
    logoUrl: cleanLogoCandidate ?? cleanLightCandidate ?? undefined,
    primaryColor: input.primaryColor,
    secondaryColor: input.secondaryColor,
    aiInterviewerName: input.aiInterviewerName,
    welcomeMessage: input.welcomeMessage,
  }) as Record<string, any>;
  if (baseCheck && baseCheck.ok === false) {
    throw new Error(baseCheck.error || "Invalid branding input.");
  }

  const contractAllowed =
    options.founderActor && typeof input.whiteLabelContractEnabled === "boolean"
      ? input.whiteLabelContractEnabled
      : currentEnvelope.whiteLabelContractEnabled;

  const fontRaw = String(input.fontPreset || currentEnvelope.draftSnapshot.fontPreset).toUpperCase() as EnterpriseFontPreset;
  if (!FONT_PRESETS.has(fontRaw)) {
    throw new Error("Unsupported font preset.");
  }

  const nextDraft: WhiteLabelBrandSnapshot = {
    displayName:
      input.displayName !== undefined
        ? stripUnsafeText(input.displayName, 80) || currentEnvelope.draftSnapshot.displayName
        : currentEnvelope.draftSnapshot.displayName,
    logoLightUrl:
      cleanLightCandidate !== undefined
        ? cleanLightCandidate
        : currentEnvelope.draftSnapshot.logoLightUrl,
    logoDarkUrl:
      cleanLogoCandidate !== undefined
        ? cleanLogoCandidate
        : currentEnvelope.draftSnapshot.logoDarkUrl,
    faviconUrl:
      input.faviconUrl !== undefined
        ? sanitizeSafeImageUrl(input.faviconUrl)
        : currentEnvelope.draftSnapshot.faviconUrl,
    primaryColor: sanitizeHexColor(input.primaryColor, currentEnvelope.draftSnapshot.primaryColor),
    secondaryColor: sanitizeHexColor(input.secondaryColor, currentEnvelope.draftSnapshot.secondaryColor),
    accentColor: sanitizeHexColor(input.accentColor, currentEnvelope.draftSnapshot.accentColor),
    fontPreset: fontRaw,
    aiInterviewerName:
      input.aiInterviewerName !== undefined
        ? stripUnsafeText(input.aiInterviewerName, 60) || currentEnvelope.draftSnapshot.aiInterviewerName
        : currentEnvelope.draftSnapshot.aiInterviewerName,
    welcomeMessage:
      input.welcomeMessage !== undefined
        ? stripUnsafeText(input.welcomeMessage, 320) || currentEnvelope.draftSnapshot.welcomeMessage
        : currentEnvelope.draftSnapshot.welcomeMessage,
    loginTitle:
      input.loginTitle !== undefined
        ? stripUnsafeText(input.loginTitle, 100) || `Sign in to ${currentEnvelope.draftSnapshot.displayName}`
        : currentEnvelope.draftSnapshot.loginTitle,
    loginSubtitle:
      input.loginSubtitle !== undefined
        ? stripUnsafeText(input.loginSubtitle, 220)
        : currentEnvelope.draftSnapshot.loginSubtitle,
    heroHeadline:
      input.heroHeadline !== undefined
        ? stripUnsafeText(input.heroHeadline, 120) || currentEnvelope.draftSnapshot.heroHeadline
        : currentEnvelope.draftSnapshot.heroHeadline,
    heroSubheadline:
      input.heroSubheadline !== undefined
        ? stripUnsafeText(input.heroSubheadline, 260)
        : currentEnvelope.draftSnapshot.heroSubheadline,
    footerText:
      input.footerText !== undefined
        ? stripUnsafeText(input.footerText, 140)
        : currentEnvelope.draftSnapshot.footerText,
    supportEmail:
      input.supportEmail !== undefined ? sanitizeOptionalEmail(input.supportEmail) : currentEnvelope.draftSnapshot.supportEmail,
    privacyUrl:
      input.privacyUrl !== undefined ? sanitizeSafeExternalHttpUrl(input.privacyUrl) : currentEnvelope.draftSnapshot.privacyUrl,
    termsUrl:
      input.termsUrl !== undefined ? sanitizeSafeExternalHttpUrl(input.termsUrl) : currentEnvelope.draftSnapshot.termsUrl,
    emailSenderName:
      input.emailSenderName !== undefined
        ? stripUnsafeText(input.emailSenderName, 80) || currentEnvelope.draftSnapshot.displayName
        : currentEnvelope.draftSnapshot.emailSenderName,
    replyToEmail:
      input.replyToEmail !== undefined ? sanitizeOptionalEmail(input.replyToEmail) : currentEnvelope.draftSnapshot.replyToEmail,
    removePoweredBy: contractAllowed
      ? Boolean(
          input.removePoweredBy !== undefined
            ? input.removePoweredBy
            : currentEnvelope.draftSnapshot.removePoweredBy
        )
      : false,
  };

  return {
    whiteLabelContractEnabled: contractAllowed,
    publishedAt: options.publishNow ? new Date().toISOString() : currentEnvelope.publishedAt,
    draftSnapshot: nextDraft,
    publishedSnapshot: options.publishNow ? nextDraft : currentEnvelope.publishedSnapshot,
  };
}

export function parseEnterpriseFeatures(raw: unknown): EnterpriseFeatureKey[] {
  const safeRaw = typeof raw === "string" || Array.isArray(raw) ? (raw as string | string[]) : null;
  const base = parseEnabledFeatures(safeRaw) as string[];
  const valid = new Set<string>(ENTERPRISE_FEATURE_KEYS);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.map((x) => String(x || "").trim().toUpperCase()).filter((x) => valid.has(x));
        if (cleaned.length > 0) return Array.from(new Set(cleaned)) as EnterpriseFeatureKey[];
      }
    } catch {
      // fall through
    }
  } else if (Array.isArray(raw)) {
    const cleaned = raw.map((x) => String(x || "").trim().toUpperCase()).filter((x) => valid.has(x));
    if (cleaned.length > 0) return Array.from(new Set(cleaned)) as EnterpriseFeatureKey[];
  }
  return base as EnterpriseFeatureKey[];
}

export function getEnterprisePlanFeaturePool(plan: string | null | undefined, contractWhiteLabel = false): EnterpriseFeatureKey[] {
  const base = getPlanAllowedFeaturePool(plan) as EnterpriseFeatureKey[];
  const cleanPlan = String(plan || "FREE").trim().toUpperCase();
  const extras: EnterpriseFeatureKey[] = ["REPORT_EXPORTS", "INSTITUTIONAL_ANALYTICS", "API_ACCESS"];
  if (cleanPlan === "PRO" || cleanPlan === "PREMIUM" || cleanPlan === "ENTERPRISE") {
    extras.push("WEBHOOKS", "CUSTOM_QUESTION_BANKS", "GITHUB_ANALYSIS", "ADVANCED_PROCTORING", "WHITE_LABEL_EMAIL");
  }
  if (cleanPlan === "PREMIUM" || cleanPlan === "ENTERPRISE") {
    extras.push("SSO", "BYOK_AI");
  }
  if (contractWhiteLabel || cleanPlan === "ENTERPRISE") {
    extras.push("WHITE_LABEL_FULL");
  }
  return Array.from(new Set<EnterpriseFeatureKey>([...base, ...(extras as OrgFeatureKey[] as any[])]));
}
