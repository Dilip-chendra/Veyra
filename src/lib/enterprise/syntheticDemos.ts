/**
 * Synthetic Prospective Customer Demo Definitions (Staging & Founder Preview Only)
 *
 * Notice: KITSW and Joinloop are strictly labelled as prospective synthetic demos
 * on isolated staging. Neither has a signed production commercial contract represented here.
 */

export interface SyntheticDemoTenantSeed {
  key: "KITSW" | "JOINLOOP";
  isSyntheticDemo: true;
  disclaimer: string;
  name: string;
  slug: string;
  organizationType: "UNIVERSITY_COLLEGE" | "RECRUITMENT_AGENCY";
  partnerTier: string;
  commercialModel: string;
  plan: string;
  hostingMode: "SUBPATH" | "SUBDOMAIN" | "CUSTOM_DOMAIN";
  enterprisePlanName: string;
  monthlyInterviewLimit: number;
  concurrencyLimit: number;
  storageLimitMb: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  aiInterviewerName: string;
  welcomeMessage: string;
  heroHeadline: string;
  heroSubheadline: string;
  loginTitle: string;
  loginSubtitle: string;
  footerText: string;
  supportEmail: string;
  enabledFeatures: string[];
  whiteLabelContractEnabled: boolean;
  removePoweredBy: boolean;
  demoHostname: string;
  domainType: "SUBDOMAIN" | "CUSTOM_DOMAIN";
  initialDomainStatus: "PENDING_DNS" | "PENDING_OWNERSHIP_VERIFICATION";
  cohortName: string;
  cohortCode: string;
  sampleStudents: Array<{
    name: string;
    email: string;
    department: string;
    academicYear: string;
    rollNumber: string;
    role: "STUDENT_CANDIDATE" | "PLACEMENT_OFFICER" | "READ_ONLY_REVIEWER";
  }>;
  assessmentTitle: string;
  assessmentRoleTitle: string;
}

export const SYNTHETIC_PROSPECTIVE_DEMO_SEEDS: readonly SyntheticDemoTenantSeed[] = [
  {
    key: "KITSW",
    isSyntheticDemo: true,
    disclaimer: "Synthetic prospective pilot demo for KITSW (100–500 participant tier). No commercial contract claimed.",
    name: "KITSW Placement Studio (Demo)",
    slug: "kitsw-pilot-demo",
    organizationType: "UNIVERSITY_COLLEGE",
    partnerTier: "UNIVERSITY",
    commercialModel: "MODEL_C_SEAT_SUBSCRIPTION",
    plan: "PRO",
    hostingMode: "SUBDOMAIN",
    enterprisePlanName: "University Campus Pilot (100-500 Participants)",
    monthlyInterviewLimit: 500,
    concurrencyLimit: 50,
    storageLimitMb: 2048,
    primaryColor: "#1E3A8A",
    secondaryColor: "#60A5FA",
    accentColor: "#FFE57F",
    aiInterviewerName: "Elena Rostova",
    welcomeMessage: "KITSW Career & Placement Readiness Portal — practice structured AI voice interviews and coding benchmarks.",
    heroHeadline: "KITSW Placement Readiness & Technical Assessment Portal",
    heroSubheadline: "Department-scoped coding rounds, AI voice interviews, and placement readiness diagnostics for B.Tech cohorts.",
    loginTitle: "Sign in to KITSW Assessment Portal",
    loginSubtitle: "Use your synthetic campus demo email to preview cohort assessments and readiness tracking.",
    footerText: "KITSW Career & Training Portal (Synthetic Pilot Demo)",
    supportEmail: "placement-demo@kitsw-demo.example",
    enabledFeatures: [
      "VOICE_INTERVIEWS",
      "LIVE_CODING",
      "SYSTEM_DESIGN",
      "SCORE_REPORTS",
      "RESUME_INTELLIGENCE",
      "CUSTOM_BRANDING",
      "BULK_COHORTS",
      "REPORT_EXPORTS",
      "INSTITUTIONAL_ANALYTICS",
    ],
    whiteLabelContractEnabled: false,
    removePoweredBy: false,
    demoHostname: "kitsw.veyrai.world",
    domainType: "SUBDOMAIN",
    initialDomainStatus: "PENDING_DNS",
    cohortName: "B.Tech 2026 Placement Cohort (CSE & ECE)",
    cohortCode: "KITSW-2026-DEMO",
    sampleStudents: [
      {
        name: "Dr. Rao Placement Lead (Demo)",
        email: "kitsw-placement-officer@example.test",
        department: "Training & Placement Cell",
        academicYear: "2026",
        rollNumber: "STAFF-TPO-01",
        role: "PLACEMENT_OFFICER",
      },
      {
        name: "Aarav Kumar (Demo Student)",
        email: "kitsw-cse-01@example.test",
        department: "CSE",
        academicYear: "2026",
        rollNumber: "B22CS001",
        role: "STUDENT_CANDIDATE",
      },
      {
        name: "Sneha Reddy (Demo Student)",
        email: "kitsw-ece-02@example.test",
        department: "ECE",
        academicYear: "2026",
        rollNumber: "B22EC014",
        role: "STUDENT_CANDIDATE",
      },
    ],
    assessmentTitle: "Campus Software Engineering & Coding Readiness",
    assessmentRoleTitle: "Software Development Engineer (Campus)",
  },
  {
    key: "JOINLOOP",
    isSyntheticDemo: true,
    disclaimer: "Synthetic prospective white-label partner demo for Joinloop. Custom domain awaiting partner DNS verification.",
    name: "Joinloop Talent AI (Demo)",
    slug: "joinloop-partner-demo",
    organizationType: "RECRUITMENT_AGENCY",
    partnerTier: "RESELLER_OEM",
    commercialModel: "MODEL_E_DEDICATED_WHITE_LABEL",
    plan: "ENTERPRISE",
    hostingMode: "CUSTOM_DOMAIN",
    enterprisePlanName: "Commercial White-Label Partner Architecture",
    monthlyInterviewLimit: 1000,
    concurrencyLimit: 100,
    storageLimitMb: 4096,
    primaryColor: "#4F46E5",
    secondaryColor: "#A5B4FC",
    accentColor: "#48D6A8",
    aiInterviewerName: "Marcus Vance",
    welcomeMessage: "Joinloop Branded Talent Assessment & API Partner Portal — evaluate engineering candidates with evidence-backed scorecards.",
    heroHeadline: "Joinloop Technical Hiring & Assessment Infrastructure",
    heroSubheadline: "Custom-branded voice interviews, coding challenges, and webhook-integrated scorecards for hiring teams.",
    loginTitle: "Sign in to Joinloop Hiring Portal",
    loginSubtitle: "Authenticate with your Joinloop recruiter or candidate email.",
    footerText: "Joinloop Technical Assessment Suite (Synthetic Demo)",
    supportEmail: "talent-ops@joinloop-demo.example",
    enabledFeatures: [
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
      "INSTITUTIONAL_ANALYTICS",
      "WHITE_LABEL_FULL",
      "BYOK_AI",
    ],
    whiteLabelContractEnabled: true,
    removePoweredBy: true,
    demoHostname: "assessments.joinloop-demo.example",
    domainType: "CUSTOM_DOMAIN",
    initialDomainStatus: "PENDING_OWNERSHIP_VERIFICATION",
    cohortName: "Joinloop Partner Screening Pipeline",
    cohortCode: "JOINLOOP-2026-DEMO",
    sampleStudents: [
      {
        name: "Joinloop Hiring Reviewer (Demo)",
        email: "joinloop-reviewer@example.test",
        department: "Technical Recruiting",
        academicYear: "2026",
        rollNumber: "JL-REV-01",
        role: "READ_ONLY_REVIEWER",
      },
      {
        name: "Vikram Nair (Demo Candidate)",
        email: "joinloop-candidate-01@example.test",
        department: "Backend Engineering",
        academicYear: "2026",
        rollNumber: "JL-CAND-101",
        role: "STUDENT_CANDIDATE",
      },
    ],
    assessmentTitle: "Backend Distributed Systems & Live Coding",
    assessmentRoleTitle: "Senior Backend Engineer",
  },
];
