/**
 * Centralized navigation & organization CTA registry for Veyrai.
 * Keeps public marketing dropdowns, authenticated application menus, mobile navigation,
 * and institutional onboarding CTAs cleanly aligned.
 */

export type SelfServiceOrgCategory =
  | "UNIVERSITY_COLLEGE"
  | "TRAINING_INSTITUTE"
  | "RECRUITMENT_AGENCY"
  | "BUSINESS_COMPANY"
  | "ENTREPRENEUR_RESELLER"
  | "EDTECH_API";

export interface AuthenticatedNavItem {
  href: string;
  label: string;
  desc?: string;
  iconName:
    | "layout-dashboard"
    | "briefcase"
    | "gift"
    | "history"
    | "code"
    | "terminal"
    | "layers"
    | "file-text"
    | "users"
    | "trending-up"
    | "building-2";
  isNew?: boolean;
}

export const AUTH_PRIMARY_LINKS: readonly AuthenticatedNavItem[] = [
  { href: "/dashboard", label: "Dashboard", iconName: "layout-dashboard" },
  { href: "/jobs", label: "Jobs & Internships", iconName: "briefcase", isNew: true },
  { href: "/refer-and-earn", label: "Refer & Earn", iconName: "gift" },
];

export const AUTH_PREP_LINKS: readonly AuthenticatedNavItem[] = [
  { href: "/sessions", label: "Mock Sessions", desc: "Past & active interview sessions", iconName: "history" },
  { href: "/coding", label: "Live Coding IDE", desc: "Algorithms & data structures", iconName: "code" },
  { href: "/tools", label: "Online Compilers", desc: "Fast browser sandbox (Java, C, Python, JS, C++)", iconName: "terminal" },
  { href: "/system-design", label: "System Design", desc: "Interactive architectural whiteboard", iconName: "layers" },
  {
    href: "/resume-intelligence",
    label: "Resume Intelligence",
    desc: "ATS analysis, role matching & AI career guidance.",
    iconName: "file-text",
  },
  {
    href: "/delta",
    label: "Skill Passport (DELTA)",
    desc: "Reusable verified evidence & adaptive assessments.",
    iconName: "trending-up",
    isNew: true,
  },
  { href: "/panel", label: "Interview Panel", desc: "Behavioral & HR rounds", iconName: "users" },
  { href: "/progress", label: "Readiness Tracker", desc: "Skill benchmark radar", iconName: "trending-up" },
];

export const AUTH_PREP_ACTIVE_PREFIXES = AUTH_PREP_LINKS.map((l) => l.href);

export const SELF_SERVICE_ORG_CTAS: Record<
  | "education"
  | "training"
  | "recruitment"
  | "enterprise"
  | "partners"
  | "business"
  | "whitelabel"
  | "developers",
  {
    primaryLabel: string;
    orgType: SelfServiceOrgCategory;
    focus?: "api" | "brand" | "assessments";
    href: string;
    demoHref: string;
  }
> = {
  education: {
    primaryLabel: "Get Started Free",
    orgType: "UNIVERSITY_COLLEGE",
    href: "/create-organization?type=UNIVERSITY_COLLEGE",
    demoHref: "/book-demo?type=University%20%2F%20College",
  },
  training: {
    primaryLabel: "Create Your Academy Workspace",
    orgType: "TRAINING_INSTITUTE",
    href: "/create-organization?type=TRAINING_INSTITUTE",
    demoHref: "/book-demo?type=Training%20Academy",
  },
  recruitment: {
    primaryLabel: "Start Assessing Candidates",
    orgType: "RECRUITMENT_AGENCY",
    href: "/create-organization?type=RECRUITMENT_AGENCY",
    demoHref: "/book-demo?type=Recruitment%20Agency",
  },
  enterprise: {
    primaryLabel: "Create Organization",
    orgType: "BUSINESS_COMPANY",
    href: "/create-organization?type=BUSINESS_COMPANY",
    demoHref: "/book-demo?type=Engineering%20Organization&category=ENTERPRISE",
  },
  partners: {
    primaryLabel: "Become a Partner",
    orgType: "ENTREPRENEUR_RESELLER",
    href: "/create-organization?type=ENTREPRENEUR_RESELLER",
    demoHref: "/book-demo?category=PARTNER_PROGRAM",
  },
  business: {
    primaryLabel: "Get Started Free",
    orgType: "BUSINESS_COMPANY",
    href: "/create-organization?type=BUSINESS_COMPANY",
    demoHref: "/book-demo?category=BUSINESS",
  },
  whitelabel: {
    primaryLabel: "Create Your Platform",
    orgType: "ENTREPRENEUR_RESELLER",
    focus: "brand",
    href: "/create-organization?type=ENTREPRENEUR_RESELLER&focus=brand",
    demoHref: "/book-demo?source=studio-request",
  },
  developers: {
    primaryLabel: "Get API Access",
    orgType: "EDTECH_API",
    focus: "api",
    href: "/create-organization?type=EDTECH_API&focus=api",
    demoHref: "/book-demo?category=PARTNER_API",
  },
};

export interface AuthAwareOrgCtaResolution {
  href: string;
  label: string;
  isOrgAdminRedirect: boolean;
}

/**
 * Resolves organization CTA destination & label based on caller's authentication and org role:
 * - Existing organization admins/owners: go straight to `/org` (or `/org?tab=developers` when `focus === "api"`).
 * - Signed-in individual users: go to `/create-organization?...` (`Create Organization` if overriding generic CTA).
 * - New visitors: go to `/create-organization?...` keeping the page-specific primary CTA label.
 */
export function resolveAuthAwareOrgCta(params: {
  baseHref: string;
  defaultLabel: string;
  focus?: "api" | "brand" | "assessments";
  sessionUser?: { orgId?: string | null; orgRole?: string | null } | null;
}): AuthAwareOrgCtaResolution {
  const { baseHref, defaultLabel, focus, sessionUser } = params;
  const hasOrg = Boolean(sessionUser?.orgId);
  const role = String(sessionUser?.orgRole || "").toUpperCase();
  const isAdmin = hasOrg && ["ORG_OWNER", "ORG_ADMIN", "TRAINER", ""].includes(role);

  if (hasOrg && role !== "CANDIDATE" && role !== "STUDENT") {
    if (focus === "api") {
      return {
        href: "/org?tab=developers",
        label: "API and Integration Dashboard",
        isOrgAdminRedirect: true,
      };
    }
    return {
      href: "/org",
      label: "Organization Dashboard",
      isOrgAdminRedirect: true,
    };
  }

  return {
    href: baseHref,
    label: defaultLabel,
    isOrgAdminRedirect: isAdmin && false,
  };
}
