export type PartnerOrganizationType =
  | "UNIVERSITY_COLLEGE"
  | "TRAINING_INSTITUTE"
  | "RECRUITMENT_AGENCY"
  | "BUSINESS_COMPANY"
  | "RESELLER_PARTNER";

export type PartnerTier =
  | "UNIVERSITY_CAMPUS"
  | "EDTECH_ACADEMY"
  | "RECRUITMENT_STAFFING"
  | "CORPORATE_HIRING"
  | "RESELLER_OEM"
  | "CUSTOM_ENTERPRISE";

export type CommercialModelCode =
  | "MODEL_A_PILOT"
  | "MODEL_B_CREDITS"
  | "MODEL_C_SEAT_SUBSCRIPTION"
  | "MODEL_D_REVENUE_SHARE"
  | "MODEL_E_DEDICATED_WHITE_LABEL"
  | "MODEL_F_HYBRID"
  | "MODEL_G_MANAGED_PROGRAM";

export type PilotStatus =
  | "NONE"
  | "PILOT_ACTIVE"
  | "PILOT_CONVERTED"
  | "PILOT_EXPIRED"
  | "PAID_ACTIVE";

export interface PartnerBlueprintSeedAssessment {
  title: string;
  roleTitle: string;
  category: string;
  mode: "VOICE_INTERVIEW" | "LIVE_CODING" | "SYSTEM_DESIGN" | "MIXED" | "RESUME_SCREEN";
  difficulty: "ENTRY_CAMPUS" | "MID_LEVEL" | "SENIOR" | "PRINCIPAL";
  durationMinutes: number;
  passingThreshold: number;
  proctoringMode: "LIGHT" | "STANDARD" | "STRICT";
  questions: Array<{
    prompt: string;
    topic: string;
    weightPct: number;
    expectedSignals: string[];
  }>;
  codingChallenges: Array<{
    title: string;
    language: string;
    prompt: string;
    sampleInput: string;
    sampleOutput: string;
  }>;
  systemDesignPrompt?: {
    title: string;
    scenario: string;
    focusAreas: string[];
  };
  rubricWeights: Record<string, number>;
}

export interface PartnerConfigBlueprint {
  key: string;
  name: string;
  category: string;
  version: number;
  description: string;
  organizationType: PartnerOrganizationType;
  partnerTier: PartnerTier;
  commercialModel: CommercialModelCode;
  defaultPlan: "FREE" | "PRO" | "PREMIUM" | "ENTERPRISE";
  monthlyInterviewLimit: number;
  privacyRetentionDays: number;
  primaryColor: string;
  secondaryColor: string;
  aiInterviewerName: string;
  welcomeMessage: string;
  enabledFeatures: string[];
  apiScopes: string[];
  defaultAssessment: PartnerBlueprintSeedAssessment;
  defaultCohortName: string;
}

export const PARTNER_COMMERCIAL_MODELS: Array<{
  code: CommercialModelCode;
  shortLabel: string;
  title: string;
  bestFor: string;
  billingCadence: string;
  indicativePricingInr: string;
  indicativePricingUsd: string;
  summary: string;
}> = [
  {
    code: "MODEL_A_PILOT",
    shortLabel: "Model A — Time-Boxed Pilot",
    title: "Structured 14–30 Day Evaluation Pilot",
    bestFor: "First institutional or enterprise proof of outcomes",
    billingCadence: "Fixed Pilot Window (14–30 Days)",
    indicativePricingInr: "Rs 0 – Rs 15,000 (Scoped Pilot)",
    indicativePricingUsd: "$0 – $200 (Scoped Pilot)",
    summary: "Capped learner seats and voice minutes with exit scorecard and pilot-to-paid conversion milestone.",
  },
  {
    code: "MODEL_B_CREDITS",
    shortLabel: "Model B — Prepaid Credits",
    title: "Pay-Per-Assessment Credit Ledger",
    bestFor: "Recruitment drives, staffing spikes, and variable hiring cohorts",
    billingCadence: "Prepaid Bundles (Valid 12 Months)",
    indicativePricingInr: "Rs 25,000+ per 250 assessment credits",
    indicativePricingUsd: "$300+ per 250 assessment credits",
    summary: "Credits deduct only on genuine launched assessments with zero unused seat waste.",
  },
  {
    code: "MODEL_C_SEAT_SUBSCRIPTION",
    shortLabel: "Model C — Seat / Cohort Subscription",
    title: "Recurring Monthly or Semester Campus Plan",
    bestFor: "Universities, coding academies, and placement cells",
    billingCadence: "Monthly or Semester Invoicing",
    indicativePricingInr: "Rs 18,000 / month base (up to 150 active interviews)",
    indicativePricingUsd: "$220 / month base",
    summary: "Predictable per-cohort pricing with unlimited practice prep and capped live AI voice evaluations.",
  },
  {
    code: "MODEL_D_REVENUE_SHARE",
    shortLabel: "Model D — Partner Revenue Share",
    title: "Co-Sell & Reseller Margin Split",
    bestFor: "Regional staffing consultancies, EdTech networks, and channel alliances",
    billingCadence: "Monthly Reconciliation",
    indicativePricingInr: "70% / 30% net revenue split (configurable)",
    indicativePricingUsd: "70% / 30% net revenue split",
    summary: "Partner owns client relationship and invoicing; Veyrai delivers core voice, coding, and rubric infrastructure.",
  },
  {
    code: "MODEL_E_DEDICATED_WHITE_LABEL",
    shortLabel: "Model E — Dedicated White-Label Brand",
    title: "Full Custom-Branded Portal & API Platform",
    bestFor: "EdTech platforms and HR SaaS vendors embedding Veyrai",
    billingCadence: "Annual or Quarterly Retainer + Metered API",
    indicativePricingInr: "Rs 45,000 / month + metered overage",
    indicativePricingUsd: "$550 / month + metered overage",
    summary: "Dedicated /p/[slug] & custom-domain portal, full Partner REST API keys, signed webhooks, and priority governance.",
  },
  {
    code: "MODEL_F_HYBRID",
    shortLabel: "Model F — Hybrid Platform + Usage",
    title: "Base Platform Access + Metered Voice Minutes",
    bestFor: "Growing mid-market academies scaling past pilot usage",
    billingCadence: "Monthly Base + Metered Usage",
    indicativePricingInr: "Rs 12,000 base + Rs 45/extra interview",
    indicativePricingUsd: "$150 base + $0.60/extra interview",
    summary: "Low fixed platform access fee paired with transparent per-interview scaling above allowance.",
  },
  {
    code: "MODEL_G_MANAGED_PROGRAM",
    shortLabel: "Model G — Managed Turnkey Program",
    title: "Managed Placement / Technical Hiring Operations",
    bestFor: "Large university groups & high-volume enterprise hiring",
    billingCadence: "Quarterly SOW / Milestone Retainer",
    indicativePricingInr: "Custom Commercial SOW (Manual Agreement)",
    indicativePricingUsd: "Custom Commercial SOW",
    summary: "Includes custom rubric authoring, dedicated cohort setup, founder onboarding support, and executive score summaries.",
  },
];

export const BUILT_IN_PARTNER_TEMPLATES: PartnerConfigBlueprint[] = [
  {
    key: "UNIVERSITY_PLACEMENT",
    name: "Engineering College Placement Suite",
    category: "Universities & Colleges",
    version: 1,
    description: "Campus placement readiness with mock voice rounds, DSA coding checks, ATS resume checks, and batch scorecards.",
    organizationType: "UNIVERSITY_COLLEGE",
    partnerTier: "UNIVERSITY_CAMPUS",
    commercialModel: "MODEL_C_SEAT_SUBSCRIPTION",
    defaultPlan: "PRO",
    monthlyInterviewLimit: 300,
    privacyRetentionDays: 365,
    primaryColor: "#D4AF37",
    secondaryColor: "#FFE57F",
    aiInterviewerName: "Elena Rostova",
    welcomeMessage: "Complete your structured placement readiness rounds and review your skill gap roadmap.",
    enabledFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SYSTEM_DESIGN", "SCORE_REPORTS", "RESUME_INTELLIGENCE"],
    apiScopes: ["learners:write", "cohorts:write", "assessments:launch", "results:read", "resume:analyze", "usage:read"],
    defaultCohortName: "2026 Placement Batch",
    defaultAssessment: {
      title: "Campus Software Engineer Placement Round",
      roleTitle: "Software Development Engineer (Campus)",
      category: "CAMPUS_PLACEMENT",
      mode: "MIXED",
      difficulty: "ENTRY_CAMPUS",
      durationMinutes: 30,
      passingThreshold: 65,
      proctoringMode: "STANDARD",
      rubricWeights: { problemSolving: 35, technicalDepth: 30, communication: 20, codeQuality: 15 },
      questions: [
        {
          prompt: "Walk through a project you built end-to-end and explain one technical bottleneck you resolved.",
          topic: "Project Ownership",
          weightPct: 35,
          expectedSignals: ["concrete metrics", "trade-off awareness", "debugging steps"],
        },
        {
          prompt: "Compare hash maps vs balanced search trees when lookup latency and ordered traversal both matter.",
          topic: "Data Structures",
          weightPct: 35,
          expectedSignals: ["O(1) average vs O(log n)", "memory overhead", "collision handling"],
        },
        {
          prompt: "How do database indexes accelerate reads and what write amplification trade-off do they introduce?",
          topic: "DBMS & SQL",
          weightPct: 30,
          expectedSignals: ["B-tree", "write overhead", "selectivity"],
        },
      ],
      codingChallenges: [
        {
          title: "First Non-Repeating Log Event",
          language: "python",
          prompt: "Given a stream array of integer event IDs, return the first event ID that occurs exactly once, or -1 if none exists.",
          sampleInput: "[4, 5, 1, 2, 0, 4, 5, 2]",
          sampleOutput: "1",
        },
      ],
    },
  },
  {
    key: "CODING_BOOTCAMP",
    name: "Coding Academy & Training Cohort",
    category: "Training Institutes",
    version: 1,
    description: "Milestone skill verification for full-stack and backend bootcamps with live coding and trainer dashboards.",
    organizationType: "TRAINING_INSTITUTE",
    partnerTier: "EDTECH_ACADEMY",
    commercialModel: "MODEL_C_SEAT_SUBSCRIPTION",
    defaultPlan: "PRO",
    monthlyInterviewLimit: 250,
    privacyRetentionDays: 365,
    primaryColor: "#059669",
    secondaryColor: "#34D399",
    aiInterviewerName: "Marcus Vance",
    welcomeMessage: "Demonstrate hands-on coding fluency and production debugging skills for your cohort milestone.",
    enabledFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS", "RESUME_INTELLIGENCE"],
    apiScopes: ["learners:write", "cohorts:write", "assessments:launch", "results:read", "resume:analyze"],
    defaultCohortName: "Full-Stack Cohort Q1",
    defaultAssessment: {
      title: "Full-Stack Milestone Verification",
      roleTitle: "Full-Stack Web Developer",
      category: "BOOTCAMP_CHECKPOINT",
      mode: "LIVE_CODING",
      difficulty: "MID_LEVEL",
      durationMinutes: 35,
      passingThreshold: 70,
      proctoringMode: "STANDARD",
      rubricWeights: { codeQuality: 40, problemSolving: 30, technicalDepth: 20, communication: 10 },
      questions: [
        {
          prompt: "Explain how optimistic UI updates handle rollback cleanly when an API mutation fails.",
          topic: "Frontend State",
          weightPct: 50,
          expectedSignals: ["previous snapshot", "error boundary", "idempotency"],
        },
        {
          prompt: "How would you protect an API endpoint from duplicate double-clicks or webhook replay attacks?",
          topic: "Backend Reliability",
          weightPct: 50,
          expectedSignals: ["idempotency key", "timestamp replay window", "atomic constraints"],
        },
      ],
      codingChallenges: [
        {
          title: "Merge Overlapping API Rate Windows",
          language: "javascript",
          prompt: "Merge overlapping [start, end] timestamp intervals and return the sorted consolidated list.",
          sampleInput: "[[1,3],[2,6],[8,10],[15,18]]",
          sampleOutput: "[[1,6],[8,10],[15,18]]",
        },
      ],
    },
  },
  {
    key: "STAFFING_SCREENING",
    name: "Tech Staffing & Recruitment Screening",
    category: "Recruitment Agencies",
    version: 1,
    description: "Structured technical L1 screening interviews, anti-cheating guardrails, and shortlist-ready PDF scorecards.",
    organizationType: "RECRUITMENT_AGENCY",
    partnerTier: "RECRUITMENT_STAFFING",
    commercialModel: "MODEL_B_CREDITS",
    defaultPlan: "PREMIUM",
    monthlyInterviewLimit: 500,
    privacyRetentionDays: 180,
    primaryColor: "#2563EB",
    secondaryColor: "#60A5FA",
    aiInterviewerName: "Elena Rostova",
    welcomeMessage: "Complete your verified L1 technical screening interview on your own schedule.",
    enabledFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SYSTEM_DESIGN", "SCORE_REPORTS"],
    apiScopes: ["learners:write", "assessments:launch", "results:read", "webhooks:write", "usage:read"],
    defaultCohortName: "Client Technical Shortlist",
    defaultAssessment: {
      title: "Senior Backend L1 Technical Screening",
      roleTitle: "Senior Backend Engineer",
      category: "CLIENT_SCREENING",
      mode: "MIXED",
      difficulty: "SENIOR",
      durationMinutes: 30,
      passingThreshold: 72,
      proctoringMode: "STRICT",
      rubricWeights: { technicalDepth: 35, systemDesign: 30, communication: 20, integrity: 15 },
      questions: [
        {
          prompt: "Describe how you diagnose a sudden p99 latency spike in a PostgreSQL-backed microservice.",
          topic: "Production Diagnostics",
          weightPct: 50,
          expectedSignals: ["query plans", "connection pool exhaustion", "lock contention"],
        },
        {
          prompt: "When choosing between eventual consistency via queues and distributed ACID locks, how do you decide?",
          topic: "Distributed Architecture",
          weightPct: 50,
          expectedSignals: ["CAP trade-offs", "idempotent consumers", "compensation"],
        },
      ],
      codingChallenges: [
        {
          title: "Bounded Sliding Window Rate Limiter",
          language: "python",
          prompt: "Given sorted event timestamps in ms, verify if adding a request exceeds limit N inside window W.",
          sampleInput: "timestamps=[100,200,500], window=1000, limit=3",
          sampleOutput: "true",
        },
      ],
    },
  },
  {
    key: "CORPORATE_HIRING",
    name: "Corporate Engineering & Enterprise Hiring",
    category: "Enterprise Companies",
    version: 1,
    description: "Role-specific architecture, live coding, and structured hiring rubrics aligned with engineering ladder levels.",
    organizationType: "BUSINESS_COMPANY",
    partnerTier: "CORPORATE_HIRING",
    commercialModel: "MODEL_E_DEDICATED_WHITE_LABEL",
    defaultPlan: "ENTERPRISE",
    monthlyInterviewLimit: 600,
    privacyRetentionDays: 180,
    primaryColor: "#7C3AED",
    secondaryColor: "#A78BFA",
    aiInterviewerName: "Marcus Vance",
    welcomeMessage: "Welcome to our Engineering Hiring Portal. Complete your technical & design conversation below.",
    enabledFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SYSTEM_DESIGN", "SCORE_REPORTS", "RESUME_INTELLIGENCE"],
    apiScopes: ["learners:write", "cohorts:write", "assessments:launch", "results:read", "webhooks:write", "resume:analyze", "usage:read"],
    defaultCohortName: "Q1 Engineering Pipeline",
    defaultAssessment: {
      title: "Staff / Senior Systems & Architecture Loop",
      roleTitle: "Senior Software Engineer",
      category: "CORPORATE_HIRING",
      mode: "SYSTEM_DESIGN",
      difficulty: "SENIOR",
      durationMinutes: 45,
      passingThreshold: 75,
      proctoringMode: "STRICT",
      rubricWeights: { architecture: 40, technicalDepth: 30, ownership: 15, communication: 15 },
      questions: [
        {
          prompt: "Design a multi-tenant webhook delivery pipeline supporting retries, dead-lettering, and SSRF protection.",
          topic: "System Design",
          weightPct: 100,
          expectedSignals: ["backoff schedule", "HMAC signatures", "private IP egress filter"],
        },
      ],
      codingChallenges: [],
      systemDesignPrompt: {
        title: "Multi-Tenant Signed Webhook Dispatcher",
        scenario: "Deliver 50,000 webhook events/minute safely across untrusted partner URLs with strict per-tenant isolation and retries.",
        focusAreas: ["At-least-once delivery", "Exponential backoff", "SSRF filtering", "Idempotency keys"],
      },
    },
  },
  {
    key: "EDTECH_API_PARTNER",
    name: "EdTech & LMS API Embedded Partner",
    category: "API / OEM Platforms",
    version: 1,
    description: "Headless REST API, single-use hosted launch URLs, signed webhooks, and automated scorecard callbacks for external apps.",
    organizationType: "RESELLER_PARTNER",
    partnerTier: "RESELLER_OEM",
    commercialModel: "MODEL_E_DEDICATED_WHITE_LABEL",
    defaultPlan: "ENTERPRISE",
    monthlyInterviewLimit: 1000,
    privacyRetentionDays: 365,
    primaryColor: "#D97706",
    secondaryColor: "#FBBF24",
    aiInterviewerName: "Elena Rostova",
    welcomeMessage: "Hosted technical evaluation powered securely for your platform.",
    enabledFeatures: ["VOICE_INTERVIEWS", "LIVE_CODING", "SYSTEM_DESIGN", "SCORE_REPORTS", "RESUME_INTELLIGENCE"],
    apiScopes: ["learners:write", "cohorts:write", "assessments:launch", "results:read", "webhooks:write", "resume:analyze", "usage:read"],
    defaultCohortName: "API Embedded Cohort",
    defaultAssessment: {
      title: "API-Launched Technical Readiness Check",
      roleTitle: "Full-Stack / Cloud Engineer",
      category: "EMBEDDED_API",
      mode: "MIXED",
      difficulty: "MID_LEVEL",
      durationMinutes: 25,
      passingThreshold: 65,
      proctoringMode: "STANDARD",
      rubricWeights: { technicalDepth: 35, problemSolving: 35, communication: 30 },
      questions: [
        {
          prompt: "Explain how your backend authenticates external API webhooks reliably without exposing user secrets.",
          topic: "API Security",
          weightPct: 100,
          expectedSignals: ["HMAC-SHA256", "timestamp verification", "key rotation"],
        },
      ],
      codingChallenges: [
        {
          title: "Normalize & Deduplicate User Emails",
          language: "typescript",
          prompt: "Given an array of email strings with mixed case and whitespace, return sorted unique normalized emails.",
          sampleInput: "[' Alice@Example.COM ', 'alice@example.com', 'bob@test.org']",
          sampleOutput: "['alice@example.com', 'bob@test.org']",
        },
      ],
    },
  },
  {
    key: "CAREER_COACHING",
    name: "Career Mentorship & Mock Prep Cohort",
    category: "Coaching & Communities",
    version: 1,
    description: "Safe confidence-building mock interviews, resume readiness checks, and structured feedback for coaching cohorts.",
    organizationType: "TRAINING_INSTITUTE",
    partnerTier: "EDTECH_ACADEMY",
    commercialModel: "MODEL_A_PILOT",
    defaultPlan: "FREE",
    monthlyInterviewLimit: 100,
    privacyRetentionDays: 365,
    primaryColor: "#0D9488",
    secondaryColor: "#2DD4BF",
    aiInterviewerName: "Elena Rostova",
    welcomeMessage: "Practice realistic conversations, build confidence, and strengthen your resume with evidence.",
    enabledFeatures: ["VOICE_INTERVIEWS", "SCORE_REPORTS", "RESUME_INTELLIGENCE"],
    apiScopes: ["learners:write", "cohorts:write", "assessments:launch", "results:read", "resume:analyze"],
    defaultCohortName: "Mentorship Cohort Alpha",
    defaultAssessment: {
      title: "Behavioral & Core Engineering Confidence Check",
      roleTitle: "Associate Software Engineer",
      category: "CAREER_COACHING",
      mode: "VOICE_INTERVIEW",
      difficulty: "ENTRY_CAMPUS",
      durationMinutes: 20,
      passingThreshold: 60,
      proctoringMode: "LIGHT",
      rubricWeights: { communication: 45, problemSolving: 30, ownership: 25 },
      questions: [
        {
          prompt: "Tell me about a challenging bug or project trade-off and what you learned from resolving it.",
          topic: "Communication & Ownership",
          weightPct: 100,
          expectedSignals: ["STAR structure", "honest accountability", "clear outcome"],
        },
      ],
      codingChallenges: [],
    },
  },
];

export const PARTNER_WIZARD_STEPS = [
  { step: 1, key: "identity", title: "Organization Identity & Type", subtitle: "Name, URL slug, partner category, and primary admin contact" },
  { step: 2, key: "branding", title: "Brand Portal & Visual Identity", subtitle: "Display name, logo URL, primary/secondary palette, custom domain plan" },
  { step: 3, key: "template", title: "Config Blueprint Template", subtitle: "Start from one of 6 verified vertical templates or customize freely" },
  { step: 4, key: "interviewer", title: "AI Voice Persona & Guardrails", subtitle: "Cartesia interviewer voice, welcome prompt, and candidate messaging" },
  { step: 5, key: "capabilities", title: "Platform Capabilities", subtitle: "Voice interviews, live coding, system design, scorecards, and Resume Intelligence" },
  { step: 6, key: "assessment", title: "Default Assessment Blueprint", subtitle: "Role title, duration, passing threshold, rubric, and starter questions" },
  { step: 7, key: "cohort", title: "Initial Cohort & Admin Invite", subtitle: "Seed first cohort batch and optional owner onboarding invite" },
  { step: 8, key: "commercial", title: "Commercial Model & Quotas", subtitle: "Model A-G selection, monthly assessment cap, and pilot window" },
  { step: 9, key: "api_governance", title: "API, Webhooks & Privacy", subtitle: "Data retention policy and optional instant Sandbox API key issuance" },
  { step: 10, key: "review", title: "Review & Provision Live Portal", subtitle: "Verify idempotent payload and launch partner workspace atomically" },
] as const;

export function getBlueprintByKey(key: string | null | undefined): PartnerConfigBlueprint {
  const found = BUILT_IN_PARTNER_TEMPLATES.find((t) => t.key === key);
  return found || BUILT_IN_PARTNER_TEMPLATES[0];
}

export function computeIllustrativePartnerEconomics(input: {
  monthlyAssessments: number;
  avgDurationMinutes: number;
  commercialModel: CommercialModelCode;
  currency?: "INR" | "USD";
}) {
  const volume = Math.max(10, Math.min(50000, Math.round(input.monthlyAssessments || 100)));
  const minutes = Math.max(10, Math.min(90, Math.round(input.avgDurationMinutes || 30)));
  const currency = input.currency === "USD" ? "USD" : "INR";

  // Conservative Cartesia + compute cost envelope estimate (strictly labeled illustrative)
  const estVoiceMinutes = Math.round(volume * minutes * 0.45);
  const estInfraCostUsd = Number(((estVoiceMinutes * 0.012) + volume * 0.03).toFixed(2));
  const usdToInr = 85;
  const estInfraCostInr = Math.round(estInfraCostUsd * usdToInr);

  let suggestedMonthlyInr = 18000;
  if (input.commercialModel === "MODEL_A_PILOT") {
    suggestedMonthlyInr = volume <= 60 ? 0 : 12000;
  } else if (input.commercialModel === "MODEL_B_CREDITS") {
    suggestedMonthlyInr = Math.round(volume * 110);
  } else if (input.commercialModel === "MODEL_C_SEAT_SUBSCRIPTION") {
    suggestedMonthlyInr = 15000 + Math.max(0, volume - 100) * 85;
  } else if (input.commercialModel === "MODEL_D_REVENUE_SHARE") {
    suggestedMonthlyInr = Math.round(volume * 140 * 0.3);
  } else if (input.commercialModel === "MODEL_E_DEDICATED_WHITE_LABEL") {
    suggestedMonthlyInr = 45000 + Math.max(0, volume - 400) * 65;
  } else if (input.commercialModel === "MODEL_F_HYBRID") {
    suggestedMonthlyInr = 12000 + Math.max(0, volume - 100) * 55;
  } else {
    suggestedMonthlyInr = Math.max(60000, volume * 130);
  }

  const suggestedMonthlyUsd = Math.round(suggestedMonthlyInr / usdToInr);
  const estimatedGrossMarginPct =
    suggestedMonthlyInr > 0
      ? Math.max(0, Math.min(92, Math.round(((suggestedMonthlyInr - estInfraCostInr) / suggestedMonthlyInr) * 100)))
      : 0;

  return {
    illustrativeOnly: true as const,
    notice: "ILLUSTRATIVE SIMULATION ONLY — Not recorded as live platform revenue or a binding customer quote.",
    currency,
    monthlyAssessments: volume,
    avgDurationMinutes: minutes,
    estVoiceMinutes,
    estInfraCostUsd,
    estInfraCostInr,
    suggestedMonthlyInr,
    suggestedMonthlyUsd,
    estimatedGrossMarginPct,
  };
}

export function buildPartnerEmailDraft(input: {
  templateKey: "ONBOARDING_WELCOME" | "PILOT_MIDPOINT_REVIEW" | "API_INTEGRATION_KICKOFF";
  partnerName: string;
  contactName?: string | null;
  portalUrl: string;
  developerDocsUrl: string;
  pilotEndDateIso?: string | null;
}) {
  const greetingName = (input.contactName || "").trim() || `${input.partnerName} Team`;
  if (input.templateKey === "API_INTEGRATION_KICKOFF") {
    return {
      templateKey: input.templateKey,
      subject: `${input.partnerName} x Veyrai — Sandbox API & Developer Integration Kit Ready`,
      bodyMarkdown: [
        `Hi ${greetingName},`,
        ``,
        `Your Veyrai Partner workspace and Sandbox API environment for **${input.partnerName}** are now active.`,
        ``,
        `- Branded Portal: ${input.portalUrl}`,
        `- Interactive Developer Portal & Integration Kit ZIP: ${input.developerDocsUrl}`,
        ``,
        `Inside your Partner Workspace -> Developers & API tab, you can mint a scoped \`vyk_test_...\` Sandbox key, download \`INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM.md\` + OpenAPI 3.1 + Postman collection, and register an HTTPS webhook endpoint with HMAC-SHA256 verification.`,
        ``,
        `Reply directly if you would like a quick engineering pairing session to launch your first test cohort.`,
        ``,
        `Best regards,`,
        `Veyrai Partner Team`,
      ].join("\n"),
    };
  }
  if (input.templateKey === "PILOT_MIDPOINT_REVIEW") {
    const endLabel = input.pilotEndDateIso ? input.pilotEndDateIso.slice(0, 10) : "the end of your pilot window";
    return {
      templateKey: input.templateKey,
      subject: `${input.partnerName} Pilot Check-In — Cohort Progress & Rubric Review`,
      bodyMarkdown: [
        `Hi ${greetingName},`,
        ``,
        `Your **${input.partnerName}** pilot workspace is active through ${endLabel}.`,
        ``,
        `You can inspect candidate completion rates, average technical depth scores, and verified resume skill gaps in your Organization Analytics dashboard:`,
        `${input.portalUrl}`,
        ``,
        `Let us know if you would like to adjust your passing threshold, add custom coding/system-design questions in Assessment Studio, or schedule a pilot conversion review.`,
        ``,
        `Best regards,`,
        `Veyrai Team`,
      ].join("\n"),
    };
  }
  return {
    templateKey: "ONBOARDING_WELCOME",
    subject: `Welcome to Veyrai Partner Studio — Your ${input.partnerName} Portal Is Ready`,
    bodyMarkdown: [
      `Hi ${greetingName},`,
      ``,
      `Welcome aboard! We have provisioned the dedicated workspace for **${input.partnerName}**.`,
      ``,
      `- Learner Branded Portal: ${input.portalUrl}`,
      `- Partner Workspace & Assessment Studio: /org`,
      `- Developer API Docs: ${input.developerDocsUrl}`,
      ``,
      `Recommended first steps:`,
      `1. Confirm your brand logo and colors under Organization -> Branding.`,
      `2. Review or customize your starter role template under Assessment Studio.`,
      `3. Import your first learner cohort via CSV under Cohorts & Onboarding.`,
      ``,
      `Best regards,`,
      `Veyrai Onboarding Team`,
    ].join("\n"),
  };
}

export const SELF_SERVICE_FREE_PLAN_TEMPLATE_KEY = "__SELF_SERVICE_FREE_PLAN__";

export interface SelfServiceFreePlanConfig {
  planName: string;
  monthlyInterviewLimit: number;
  apiKeyMonthlyQuota: number;
  maxCohorts: number;
  maxAssessmentTemplates: number;
  maxWebhooks: number;
  maxTeamMembers: number;
  freeAccessDays: number;
  registrationRateLimitPerHour: number;
  sandboxOnlyApiKeys: boolean;
  defaultEnabledFeatures: string[];
}

export const DEFAULT_SELF_SERVICE_FREE_PLAN: SelfServiceFreePlanConfig = {
  planName: "Free Starter Sandbox",
  monthlyInterviewLimit: 15,
  apiKeyMonthlyQuota: 100,
  maxCohorts: 3,
  maxAssessmentTemplates: 5,
  maxWebhooks: 2,
  maxTeamMembers: 5,
  freeAccessDays: 30,
  registrationRateLimitPerHour: 3,
  sandboxOnlyApiKeys: true,
  defaultEnabledFeatures: [
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
    "RESUME_INTELLIGENCE",
  ],
};

export function sanitizeFreePlanConfig(input: Partial<SelfServiceFreePlanConfig> | null | undefined): SelfServiceFreePlanConfig {
  const raw = input || {};
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  const allowedFeatures = new Set([
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
    "RESUME_INTELLIGENCE",
    "CUSTOM_BRANDING",
  ]);
  const features = Array.isArray(raw.defaultEnabledFeatures)
    ? raw.defaultEnabledFeatures.map((f) => String(f)).filter((f) => allowedFeatures.has(f))
    : DEFAULT_SELF_SERVICE_FREE_PLAN.defaultEnabledFeatures;

  return {
    planName:
      typeof raw.planName === "string" && raw.planName.trim().length >= 3
        ? raw.planName.trim().slice(0, 60)
        : DEFAULT_SELF_SERVICE_FREE_PLAN.planName,
    monthlyInterviewLimit: clamp(raw.monthlyInterviewLimit, DEFAULT_SELF_SERVICE_FREE_PLAN.monthlyInterviewLimit, 1, 5000),
    apiKeyMonthlyQuota: clamp(raw.apiKeyMonthlyQuota, DEFAULT_SELF_SERVICE_FREE_PLAN.apiKeyMonthlyQuota, 10, 50000),
    maxCohorts: clamp(raw.maxCohorts, DEFAULT_SELF_SERVICE_FREE_PLAN.maxCohorts, 1, 200),
    maxAssessmentTemplates: clamp(raw.maxAssessmentTemplates, DEFAULT_SELF_SERVICE_FREE_PLAN.maxAssessmentTemplates, 1, 100),
    maxWebhooks: clamp(raw.maxWebhooks, DEFAULT_SELF_SERVICE_FREE_PLAN.maxWebhooks, 0, 25),
    maxTeamMembers: clamp(raw.maxTeamMembers, DEFAULT_SELF_SERVICE_FREE_PLAN.maxTeamMembers, 1, 100),
    freeAccessDays: clamp(raw.freeAccessDays, DEFAULT_SELF_SERVICE_FREE_PLAN.freeAccessDays, 7, 365),
    registrationRateLimitPerHour: clamp(raw.registrationRateLimitPerHour, DEFAULT_SELF_SERVICE_FREE_PLAN.registrationRateLimitPerHour, 1, 25),
    sandboxOnlyApiKeys:
      typeof raw.sandboxOnlyApiKeys === "boolean"
        ? raw.sandboxOnlyApiKeys
        : DEFAULT_SELF_SERVICE_FREE_PLAN.sandboxOnlyApiKeys,
    defaultEnabledFeatures: features.length > 0 ? features : DEFAULT_SELF_SERVICE_FREE_PLAN.defaultEnabledFeatures,
  };
}

export function resolveBlueprintKeyForOrgCategory(rawType?: string | null): string {
  const norm = String(rawType || "").trim().toUpperCase();
  if (norm === "UNIVERSITY_COLLEGE" || norm.includes("UNIVERSIT") || norm.includes("COLLEGE")) {
    return "UNIVERSITY_PLACEMENT";
  }
  if (norm === "TRAINING_INSTITUTE" || norm.includes("TRAINING") || norm.includes("COACHING") || norm.includes("BOOTCAMP") || norm.includes("ACADEMY")) {
    return "CODING_BOOTCAMP";
  }
  if (norm === "RECRUITMENT_AGENCY" || norm.includes("RECRUIT") || norm.includes("STAFFING") || norm.includes("TALENT")) {
    return "STAFFING_SCREENING";
  }
  if (
    norm === "EDTECH_API" ||
    norm === "ENTREPRENEUR_RESELLER" ||
    norm === "RESELLER_PARTNER" ||
    norm.includes("API") ||
    norm.includes("DEVELOPER") ||
    norm.includes("LMS") ||
    norm.includes("RESELLER") ||
    norm.includes("PARTNER") ||
    norm.includes("WHITE")
  ) {
    return "EDTECH_API_PARTNER";
  }
  return "CORPORATE_HIRING";
}

export function normalizeOptionalWebsiteUrl(raw?: string | null): { valid: boolean; value: string | null; error?: string } {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { valid: true, value: null };
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".")) {
      return { valid: false, value: null, error: "Website must be a valid domain URL (e.g. https://example.edu)." };
    }
    const lowerHost = u.hostname.toLowerCase();
    if (lowerHost === "localhost" || lowerHost.startsWith("127.") || lowerHost.startsWith("10.") || lowerHost.startsWith("192.168.")) {
      return { valid: false, value: null, error: "Private or localhost URLs cannot be used as an organization website." };
    }
    return { valid: true, value: u.toString().slice(0, 240) };
  } catch {
    return { valid: false, value: null, error: "Website must be a valid URL." };
  }
}
