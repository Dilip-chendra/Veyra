import type { UserSession } from "../../types/index.ts";
import { FOUNDER_EMAIL, isCoFounderEmail, isFounderEmail } from "../auth/rbac.ts";

export type OrgRole =
  | "ORG_OWNER"
  | "ORG_ADMIN"
  | "TRAINER_RECRUITER"
  | "STUDENT_CANDIDATE";

export type OrganizationType =
  | "UNIVERSITY_COLLEGE"
  | "TRAINING_INSTITUTE"
  | "RECRUITMENT_AGENCY"
  | "BUSINESS_COMPANY"
  | "RESELLER_PARTNER";

export type OrganizationStatus =
  | "PENDING_APPROVAL"
  | "ACTIVE"
  | "SUSPENDED"
  | "REJECTED";

export type OrgFeatureKey =
  | "VOICE_INTERVIEWS"
  | "LIVE_CODING"
  | "SYSTEM_DESIGN"
  | "SCORE_REPORTS"
  | "RESUME_INTELLIGENCE"
  | "CUSTOM_BRANDING"
  | "CUSTOM_DOMAIN"
  | "BULK_COHORTS"
  | "BILLING_MANAGEMENT";

export type BillingProviderType =
  | "MANUAL_AGREEMENT"
  | "RAZORPAY"
  | "DODO_PAYMENTS";

export type OrgPermission =
  | "org:view_overview"
  | "org:view_members"
  | "org:manage_members"
  | "org:view_invitations"
  | "org:manage_invitations"
  | "org:invite_candidates"
  | "org:view_branding"
  | "org:manage_branding"
  | "org:view_features"
  | "org:manage_features"
  | "org:view_usage"
  | "org:view_billing"
  | "org:manage_billing"
  | "org:view_all_interviews"
  | "org:view_assigned_interviews"
  | "org:create_requisitions"
  | "org:take_interview"
  | "org:view_own_reports";

export const ALL_ORG_FEATURES: readonly OrgFeatureKey[] = [
  "VOICE_INTERVIEWS",
  "LIVE_CODING",
  "SYSTEM_DESIGN",
  "SCORE_REPORTS",
  "RESUME_INTELLIGENCE",
  "CUSTOM_BRANDING",
  "CUSTOM_DOMAIN",
  "BULK_COHORTS",
  "BILLING_MANAGEMENT",
] as const;

export const DEFAULT_ORG_FEATURES: OrgFeatureKey[] = [
  "VOICE_INTERVIEWS",
  "LIVE_CODING",
  "SYSTEM_DESIGN",
  "SCORE_REPORTS",
  "RESUME_INTELLIGENCE",
];

export const ORG_FEATURE_LABELS: Record<
  OrgFeatureKey,
  { label: string; description: string; defaultTier: string }
> = {
  VOICE_INTERVIEWS: {
    label: "AI Voice Interviews",
    description: "Adaptive conversational interviews with transcript citations.",
    defaultTier: "CORE",
  },
  LIVE_CODING: {
    label: "Live Coding Sandbox",
    description: "Real-time multi-language coding assessments and output checks.",
    defaultTier: "CORE",
  },
  SYSTEM_DESIGN: {
    label: "System Design Canvas",
    description: "Interactive architecture diagramming and verbal defense.",
    defaultTier: "CORE",
  },
  SCORE_REPORTS: {
    label: "Evidence Scorecards & PDF",
    description: "Claim-linked candidate reports and printable summaries.",
    defaultTier: "CORE",
  },
  RESUME_INTELLIGENCE: {
    label: "Veyrai Resume Intelligence",
    description: "Deterministic 6-dimension ATS diagnostics, honest rewrite builder & Cartesia voice resume advisor.",
    defaultTier: "CORE",
  },
  CUSTOM_BRANDING: {
    label: "Custom Organisation Branding",
    description: "Display name, palette colours, AI interviewer persona, and raster logo.",
    defaultTier: "GROWTH",
  },
  CUSTOM_DOMAIN: {
    label: "Custom Domain Foundation",
    description: "Reserved domain configuration slot (requires founder approval).",
    defaultTier: "ENTERPRISE",
  },
  BULK_COHORTS: {
    label: "Cohort & Batch Invites",
    description: "Bulk student/candidate invitation waves and batch tracking.",
    defaultTier: "GROWTH",
  },
  BILLING_MANAGEMENT: {
    label: "Billing & Plan Controls",
    description: "Invoice agreements, INR prepaid allocations, and future global billing.",
    defaultTier: "OWNER",
  },
};

const ROLE_PERMISSION_MAP: Record<OrgRole, ReadonlySet<OrgPermission>> = {
  ORG_OWNER: new Set<OrgPermission>([
    "org:view_overview",
    "org:view_members",
    "org:manage_members",
    "org:view_invitations",
    "org:manage_invitations",
    "org:invite_candidates",
    "org:view_branding",
    "org:manage_branding",
    "org:view_features",
    "org:manage_features",
    "org:view_usage",
    "org:view_billing",
    "org:manage_billing",
    "org:view_all_interviews",
    "org:view_assigned_interviews",
    "org:create_requisitions",
    "org:take_interview",
    "org:view_own_reports",
  ]),
  ORG_ADMIN: new Set<OrgPermission>([
    "org:view_overview",
    "org:view_members",
    "org:manage_members",
    "org:view_invitations",
    "org:manage_invitations",
    "org:invite_candidates",
    "org:view_branding",
    "org:manage_branding",
    "org:view_features",
    "org:view_usage",
    "org:view_all_interviews",
    "org:view_assigned_interviews",
    "org:create_requisitions",
    "org:take_interview",
    "org:view_own_reports",
  ]),
  TRAINER_RECRUITER: new Set<OrgPermission>([
    "org:view_overview",
    "org:invite_candidates",
    "org:view_invitations",
    "org:view_assigned_interviews",
    "org:create_requisitions",
    "org:take_interview",
    "org:view_own_reports",
  ]),
  STUDENT_CANDIDATE: new Set<OrgPermission>([
    "org:view_overview",
    "org:take_interview",
    "org:view_own_reports",
  ]),
};

export function isValidOrgRole(role: string | null | undefined): role is OrgRole {
  return (
    role === "ORG_OWNER" ||
    role === "ORG_ADMIN" ||
    role === "TRAINER_RECRUITER" ||
    role === "STUDENT_CANDIDATE"
  );
}

export function normalizeOrgRole(role: string | null | undefined): OrgRole {
  if (isValidOrgRole(role)) return role;
  const upper = String(role || "").trim().toUpperCase();
  if (upper === "EMPLOYER" || upper === "OWNER") return "ORG_OWNER";
  if (upper === "ADMIN") return "ORG_ADMIN";
  if (upper === "RECRUITER" || upper === "TRAINER") return "TRAINER_RECRUITER";
  return "STUDENT_CANDIDATE";
}

export function normalizeOrganizationType(raw: string | null | undefined): OrganizationType {
  const normalized = String(raw || "").trim().toUpperCase();
  if (
    normalized === "UNIVERSITY_COLLEGE" ||
    normalized.includes("UNIVERSITY") ||
    normalized.includes("COLLEGE") ||
    normalized.includes("CAMPUS")
  ) {
    return "UNIVERSITY_COLLEGE";
  }
  if (
    normalized === "TRAINING_INSTITUTE" ||
    normalized.includes("TRAINING") ||
    normalized.includes("COACHING") ||
    normalized.includes("BOOTCAMP") ||
    normalized.includes("INSTITUTE")
  ) {
    return "TRAINING_INSTITUTE";
  }
  if (
    normalized === "RECRUITMENT_AGENCY" ||
    normalized.includes("RECRUIT") ||
    normalized.includes("STAFFING") ||
    normalized.includes("AGENCY")
  ) {
    return "RECRUITMENT_AGENCY";
  }
  if (
    normalized === "RESELLER_PARTNER" ||
    normalized.includes("RESELLER") ||
    normalized.includes("PARTNER")
  ) {
    return "RESELLER_PARTNER";
  }
  return "BUSINESS_COMPANY";
}

export function formatOrganizationTypeLabel(orgType: string | null | undefined): string {
  switch (normalizeOrganizationType(orgType)) {
    case "UNIVERSITY_COLLEGE":
      return "University / College";
    case "TRAINING_INSTITUTE":
      return "Training Institute";
    case "RECRUITMENT_AGENCY":
      return "Recruitment Agency";
    case "RESELLER_PARTNER":
      return "Partner / Reseller";
    default:
      return "Business / Company";
  }
}

export function isFounderActor(
  actor: { email?: string | null; role?: string | null } | null | undefined
): boolean {
  if (!actor?.email) return false;
  if (isCoFounderEmail(actor.email)) return false;
  return isFounderEmail(actor.email) && actor.role === "ADMIN";
}

export function getFounderAllowlistedEmail(): string {
  return FOUNDER_EMAIL;
}

export function hasOrgPermission(
  orgRole: OrgRole | null | undefined,
  permission: OrgPermission
): boolean {
  if (!orgRole) return false;
  return ROLE_PERMISSION_MAP[orgRole]?.has(permission) ?? false;
}

export function getPermissionsForOrgRole(orgRole: OrgRole): OrgPermission[] {
  return Array.from(ROLE_PERMISSION_MAP[orgRole] ?? []);
}

export function canAccessOrgScopedInterview(params: {
  actor: { userId: string; role?: string | null; email?: string | null };
  membershipRole: OrgRole;
  interview: { userId: string; orgId?: string | null; blueprint?: string | null };
}): boolean {
  if (params.interview.userId === params.actor.userId) return true;
  if (hasOrgPermission(params.membershipRole, "org:view_all_interviews")) return true;
  if (!hasOrgPermission(params.membershipRole, "org:view_assigned_interviews")) return false;
  const rawBp = String(params.interview.blueprint || "");
  if (!rawBp) return false;
  try {
    const bp = JSON.parse(rawBp) as Record<string, unknown>;
    return (
      bp.assignedTrainerId === params.actor.userId ||
      bp.invitedBy === params.actor.userId
    );
  } catch {
    return (
      rawBp.includes(`"assignedTrainerId":"${params.actor.userId}"`) ||
      rawBp.includes(`"invitedBy":"${params.actor.userId}"`)
    );
  }
}

export function parseEnabledFeatures(rawJson: string | string[] | null | undefined): OrgFeatureKey[] {
  let list: unknown[] = [];
  if (Array.isArray(rawJson)) {
    list = rawJson;
  } else if (typeof rawJson === "string" && rawJson.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = DEFAULT_ORG_FEATURES;
    }
  } else {
    list = DEFAULT_ORG_FEATURES;
  }

  const validSet = new Set<OrgFeatureKey>(ALL_ORG_FEATURES);
  const filtered = list
    .map((item) => String(item).trim().toUpperCase() as OrgFeatureKey)
    .filter((item) => validSet.has(item));

  return filtered.length > 0 ? Array.from(new Set(filtered)) : [...DEFAULT_ORG_FEATURES];
}

export function hasOrgFeature(
  enabledFeatures: OrgFeatureKey[] | string | null | undefined,
  feature: OrgFeatureKey
): boolean {
  const parsed = parseEnabledFeatures(enabledFeatures);
  return parsed.includes(feature);
}

export function getPlanAllowedFeaturePool(plan: string | null | undefined): OrgFeatureKey[] {
  const upper = String(plan || "FREE").trim().toUpperCase();
  if (upper === "ENTERPRISE" || upper === "CUSTOM") {
    return [...ALL_ORG_FEATURES];
  }
  if (upper === "PRO" || upper === "PREMIUM" || upper === "GROWTH") {
    return [
      "VOICE_INTERVIEWS",
      "LIVE_CODING",
      "SYSTEM_DESIGN",
      "SCORE_REPORTS",
      "RESUME_INTELLIGENCE",
      "CUSTOM_BRANDING",
      "BULK_COHORTS",
      "BILLING_MANAGEMENT",
    ];
  }
  return [
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
    "RESUME_INTELLIGENCE",
    "BILLING_MANAGEMENT",
  ];
}

export interface OrganizationBrandInput {
  displayName?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  aiInterviewerName?: string | null;
  welcomeMessage?: string | null;
}

export interface SanitizedBrandResult {
  ok: true;
  brand: {
    displayName: string | null;
    logoUrl: string | null;
    primaryColor: string | null;
    secondaryColor: string | null;
    aiInterviewerName: string | null;
    welcomeMessage: string | null;
  };
}

export interface BrandValidationFailure {
  ok: false;
  error: string;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const RASTER_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\r\n]+$/;

export function sanitizeOrganizationBrandInput(
  input: OrganizationBrandInput
): SanitizedBrandResult | BrandValidationFailure {
  const cleanDisplay =
    typeof input.displayName === "string" ? input.displayName.trim().slice(0, 80) : null;
  const cleanInterviewer =
    typeof input.aiInterviewerName === "string"
      ? input.aiInterviewerName.trim().slice(0, 60)
      : null;

  let cleanWelcomeMessage: string | null = null;
  if (typeof input.welcomeMessage === "string" && input.welcomeMessage.trim().length > 0) {
    const stripped = input.welcomeMessage
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/javascript:/gi, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 280);
    if (stripped.length > 0) {
      cleanWelcomeMessage = stripped;
    }
  }

  let cleanPrimary: string | null = null;
  if (typeof input.primaryColor === "string" && input.primaryColor.trim().length > 0) {
    const c = input.primaryColor.trim();
    if (!HEX_COLOR_RE.test(c)) {
      return { ok: false, error: "Primary colour must be a valid hex code (e.g. #D4AF37)." };
    }
    cleanPrimary = c.toUpperCase();
  }

  let cleanSecondary: string | null = null;
  if (typeof input.secondaryColor === "string" && input.secondaryColor.trim().length > 0) {
    const c = input.secondaryColor.trim();
    if (!HEX_COLOR_RE.test(c)) {
      return { ok: false, error: "Secondary colour must be a valid hex code (e.g. #4F46E5)." };
    }
    cleanSecondary = c.toUpperCase();
  }

  let cleanLogoUrl: string | null = null;
  if (typeof input.logoUrl === "string" && input.logoUrl.trim().length > 0) {
    const rawLogo = input.logoUrl.trim();
    const lowerLogo = rawLogo.toLowerCase();

    // Explicitly block SVG assets and executable URI schemes to prevent stored XSS.
    if (
      lowerLogo.includes("image/svg") ||
      lowerLogo.includes("<svg") ||
      lowerLogo.endsWith(".svg") ||
      /\.svg(?:[?#]|$)/i.test(lowerLogo)
    ) {
      return {
        ok: false,
        error: "SVG logos are disabled for security. Please upload PNG, JPG, or WebP.",
      };
    }

    if (lowerLogo.startsWith("javascript:") || lowerLogo.startsWith("vbscript:")) {
      return { ok: false, error: "Invalid logo URL scheme." };
    }

    if (lowerLogo.startsWith("data:")) {
      if (!RASTER_DATA_URL_RE.test(rawLogo) || rawLogo.length > 2_800_000) {
        return {
          ok: false,
          error: "Only PNG, JPG, or WebP data URLs under 2 MB are permitted.",
        };
      }
      cleanLogoUrl = rawLogo;
    } else if (rawLogo.startsWith("/") && !rawLogo.startsWith("//")) {
      cleanLogoUrl = rawLogo.slice(0, 500);
    } else {
      try {
        const parsed = new URL(rawLogo);
        if (parsed.protocol !== "https:") {
          return { ok: false, error: "External logo URLs must use HTTPS." };
        }
        if (parsed.username || parsed.password) {
          return { ok: false, error: "Embedded URL credentials are not permitted." };
        }
        const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
        if (
          !host ||
          host === "localhost" ||
          host === "::" ||
          host === "::1" ||
          host.startsWith("::ffff:") ||
          host.startsWith("0:") ||
          host.endsWith(".local") ||
          host.endsWith(".internal") ||
          host.endsWith(".localhost") ||
          /^127\./.test(host) ||
          /^10\./.test(host) ||
          /^192\.168\./.test(host) ||
          /^169\.254\./.test(host) ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
          /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
          /^0\./.test(host) ||
          /^f[cd][0-9a-f]{2}:/.test(host) ||
          /^fe[89ab][0-9a-f]:/.test(host) ||
          /^(0x[0-9a-f]+|\d+)$/i.test(host)
        ) {
          return { ok: false, error: "Private, loopback, IPv6-local, or internal network logo URLs are not permitted." };
        }
        cleanLogoUrl = parsed.toString().slice(0, 500);
      } catch {
        return { ok: false, error: "Logo URL must be a valid HTTPS URL, app path, or PNG/JPG/WebP." };
      }
    }
  }

  return {
    ok: true,
    brand: {
      displayName: cleanDisplay || null,
      logoUrl: cleanLogoUrl,
      primaryColor: cleanPrimary,
      secondaryColor: cleanSecondary,
      aiInterviewerName: cleanInterviewer || null,
      welcomeMessage: cleanWelcomeMessage,
    },
  };
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getTenantSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}
