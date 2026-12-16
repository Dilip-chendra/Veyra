/**
 * Unified Commercial Product Catalogue & Unit-Economics Model (Phase 5.1)
 *
 * Single authoritative source for:
 * 1. Approved Production India INR Individual & Subscription SKUs (Razorpay)
 * 2. Veyrai Founding Access (8 Months Free, zero auto-renewal)
 * 3. Organisation SaaS Plan Allowances
 * 4. Proposed International Multi-Currency SKUs (Dodo Payments Sandbox ONLY — not published live)
 * 5. Defensible Cost-Basis & Margin Models accounting for LLM inference, Cartesia TTS/STT,
 *    interview duration, Neon PostgreSQL storage/egress, MoR payment fees, support & org quota.
 */

export type BillingProviderId = "RAZORPAY" | "DODO_PAYMENTS" | "MANUAL_AGREEMENT";

export interface UnifiedCatalogueItem {
  code: string;
  name: string;
  provider: BillingProviderId;
  releaseStage: "APPROVED_PRODUCTION" | "SANDBOX_PROPOSAL_UNAPPROVED";
  audience: "INDIVIDUAL" | "ORGANISATION";
  billingKind: "ONE_TIME" | "SUBSCRIPTION" | "FOUNDING_GRANT";
  interval?: "monthly" | "annual" | "8_months_free";
  currency: "INR" | "USD" | "EUR";
  amountMinor: number;
  displayPrice: string;
  creditsOrMonthlyQuota: number;
  maxDurationMinutes: number;
  estimatedUnitCostUsd: number;
  dodoProductIdEnvKey?: string;
  description: string;
}

export const UNIFIED_BILLING_CATALOGUE: readonly UnifiedCatalogueItem[] = [
  // Approved India INR SKUs (Live Production via Razorpay)
  {
    code: "founding_access_8m",
    name: "Veyrai Founding Access (8 Months Free)",
    provider: "MANUAL_AGREEMENT",
    releaseStage: "APPROVED_PRODUCTION",
    audience: "INDIVIDUAL",
    billingKind: "FOUNDING_GRANT",
    interval: "8_months_free",
    currency: "INR",
    amountMinor: 0,
    displayPrice: "₹0 / 8 months",
    creditsOrMonthlyQuota: 12,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 0.14,
    description: "8 full calendar months free (12 adaptive interviews/30-day cycle, zero card/auto-renewal).",
  },
  {
    code: "single",
    name: "Single Interview Pass (INR)",
    provider: "RAZORPAY",
    releaseStage: "APPROVED_PRODUCTION",
    audience: "INDIVIDUAL",
    billingKind: "ONE_TIME",
    currency: "INR",
    amountMinor: 10000,
    displayPrice: "₹100",
    creditsOrMonthlyQuota: 1,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 0.14,
    description: "1 lifetime full-length adaptive interview session with scorecard & PDF export.",
  },
  {
    code: "pack",
    name: "Interview Pack (4 Credits, INR)",
    provider: "RAZORPAY",
    releaseStage: "APPROVED_PRODUCTION",
    audience: "INDIVIDUAL",
    billingKind: "ONE_TIME",
    currency: "INR",
    amountMinor: 30000,
    displayPrice: "₹300",
    creditsOrMonthlyQuota: 4,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 0.56,
    description: "4 non-expiring interview credits (₹75/interview).",
  },
  {
    code: "starter",
    name: "Starter Plan (INR)",
    provider: "RAZORPAY",
    releaseStage: "APPROVED_PRODUCTION",
    audience: "INDIVIDUAL",
    billingKind: "SUBSCRIPTION",
    interval: "monthly",
    currency: "INR",
    amountMinor: 49900,
    displayPrice: "₹499 / month",
    creditsOrMonthlyQuota: 8,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 1.12,
    description: "8 adaptive interviews per month via Razorpay INR subscription.",
  },
  {
    code: "pro",
    name: "Pro Plan (INR)",
    provider: "RAZORPAY",
    releaseStage: "APPROVED_PRODUCTION",
    audience: "INDIVIDUAL",
    billingKind: "SUBSCRIPTION",
    interval: "monthly",
    currency: "INR",
    amountMinor: 99900,
    displayPrice: "₹999 / month",
    creditsOrMonthlyQuota: 25,
    maxDurationMinutes: 60,
    estimatedUnitCostUsd: 3.5,
    description: "25 adaptive interviews per month via Razorpay INR subscription.",
  },
  {
    code: "premium",
    name: "Premium Plan (INR)",
    provider: "RAZORPAY",
    releaseStage: "APPROVED_PRODUCTION",
    audience: "INDIVIDUAL",
    billingKind: "SUBSCRIPTION",
    interval: "monthly",
    currency: "INR",
    amountMinor: 199900,
    displayPrice: "₹1,999 / month",
    creditsOrMonthlyQuota: 60,
    maxDurationMinutes: 60,
    estimatedUnitCostUsd: 8.4,
    description: "60 adaptive interviews per month via Razorpay INR subscription.",
  },

  // Proposed International Dodo Payments Sandbox SKUs (Unapproved for Production)
  {
    code: "global_single_usd",
    name: "Single Interview Pass (Proposed USD)",
    provider: "DODO_PAYMENTS",
    releaseStage: "SANDBOX_PROPOSAL_UNAPPROVED",
    audience: "INDIVIDUAL",
    billingKind: "ONE_TIME",
    currency: "USD",
    amountMinor: 400,
    displayPrice: "$4 USD",
    creditsOrMonthlyQuota: 1,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 0.14,
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_SINGLE_USD",
    description: "Proposed sandbox pass — staged for test-mode validation; not published on veyrai.world.",
  },
  {
    code: "global_pack_usd",
    name: "Career Prep Pack (4x Proposed USD)",
    provider: "DODO_PAYMENTS",
    releaseStage: "SANDBOX_PROPOSAL_UNAPPROVED",
    audience: "INDIVIDUAL",
    billingKind: "ONE_TIME",
    currency: "USD",
    amountMinor: 1200,
    displayPrice: "$12 USD",
    creditsOrMonthlyQuota: 4,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 0.56,
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_PACK_USD",
    description: "Proposed 4-pack — staged for test-mode validation; not published on veyrai.world.",
  },
  {
    code: "global_starter_eur",
    name: "European Prep Bundle (Proposed EUR)",
    provider: "DODO_PAYMENTS",
    releaseStage: "SANDBOX_PROPOSAL_UNAPPROVED",
    audience: "INDIVIDUAL",
    billingKind: "ONE_TIME",
    currency: "EUR",
    amountMinor: 1100,
    displayPrice: "€11 EUR",
    creditsOrMonthlyQuota: 4,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 0.56,
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_STARTER_EUR",
    description: "Proposed EU bundle — staged for test-mode validation; not published on veyrai.world.",
  },
  {
    code: "global_institute_usd",
    name: "Institution Studio Pilot (Proposed USD)",
    provider: "DODO_PAYMENTS",
    releaseStage: "SANDBOX_PROPOSAL_UNAPPROVED",
    audience: "ORGANISATION",
    billingKind: "SUBSCRIPTION",
    interval: "monthly",
    currency: "USD",
    amountMinor: 4900,
    displayPrice: "$49 USD / month",
    creditsOrMonthlyQuota: 150,
    maxDurationMinutes: 45,
    estimatedUnitCostUsd: 16.5,
    dodoProductIdEnvKey: "DODO_TEST_PRODUCT_GLOBAL_INSTITUTE_USD",
    description: "Proposed organisation pilot — staged for test-mode validation; not published on veyrai.world.",
  },
];

export const ORGANISATION_PLAN_ALLOWANCES: Record<
  "FREE" | "PRO" | "PREMIUM" | "ENTERPRISE",
  { monthlyInterviewLimit: number; maxSeats: number; customDomainEligible: boolean; supportSla: string }
> = {
  FREE: { monthlyInterviewLimit: 50, maxSeats: 25, customDomainEligible: false, supportSla: "Email (48h)" },
  PRO: { monthlyInterviewLimit: 250, maxSeats: 250, customDomainEligible: true, supportSla: "Priority Email (12h)" },
  PREMIUM: { monthlyInterviewLimit: 1000, maxSeats: 1500, customDomainEligible: true, supportSla: "Dedicated Slack & SLA (4h)" },
  ENTERPRISE: { monthlyInterviewLimit: 5000, maxSeats: 10000, customDomainEligible: true, supportSla: "Named Success Engineer (1h)" },
};

export interface PricingModelOption {
  modelId: "MODEL_A_LEAN_GROWTH" | "MODEL_B_VALUE_HYBRID" | "MODEL_C_ENTERPRISE_TIERED";
  title: string;
  summary: string;
  individualTiers: Array<{ sku: string; proposedUsd: number; includedInterviews: number; grossMarginPct: number }>;
  organisationTiers: Array<{ tier: string; proposedMonthlyUsd: number; includedInterviews: number; overagePerInterviewUsd: number; grossMarginPct: number }>;
  unitCostAssumptions: {
    aiInferenceAndEvalPer30MinUsd: number;
    cartesiaTtsAndSttPer30MinUsd: number;
    neonDbAndStoragePerSessionUsd: number;
    supportAllocationPerOrgMonthUsd: number;
    dodoMorFeePctPlusFixed: string;
    razorpayIndiaFeePct: string;
  };
}

export const DEFENSIBLE_PRICING_MODELS: readonly PricingModelOption[] = [
  {
    modelId: "MODEL_A_LEAN_GROWTH",
    title: "Model A — High-Velocity Global Entry (Cost-Plus 80%+ Margin)",
    summary: "Maximizes conversion from international developers and bootcamp cohorts while comfortably absorbing Dodo Payments 4% + $0.40 MoR fees and Cartesia voice inference.",
    individualTiers: [
      { sku: "Single Pass (1x)", proposedUsd: 5, includedInterviews: 1, grossMarginPct: 84 },
      { sku: "Loop Pack (5x)", proposedUsd: 19, includedInterviews: 5, grossMarginPct: 87 },
      { sku: "Unlimited Pro Monthly (Fair-use 30x)", proposedUsd: 29, includedInterviews: 30, grossMarginPct: 80 },
    ],
    organisationTiers: [
      { tier: "Institute Growth", proposedMonthlyUsd: 99, includedInterviews: 200, overagePerInterviewUsd: 0.75, grossMarginPct: 74 },
      { tier: "Recruitment Scale", proposedMonthlyUsd: 299, includedInterviews: 750, overagePerInterviewUsd: 0.6, grossMarginPct: 76 },
      { tier: "Enterprise Branded", proposedMonthlyUsd: 799, includedInterviews: 2500, overagePerInterviewUsd: 0.45, grossMarginPct: 78 },
    ],
    unitCostAssumptions: {
      aiInferenceAndEvalPer30MinUsd: 0.04,
      cartesiaTtsAndSttPer30MinUsd: 0.09,
      neonDbAndStoragePerSessionUsd: 0.01,
      supportAllocationPerOrgMonthUsd: 12,
      dodoMorFeePctPlusFixed: "4.0% + $0.40 (+ international card/FX ~1.5%)",
      razorpayIndiaFeePct: "2.0% + 18% GST on fee",
    },
  },
  {
    modelId: "MODEL_B_VALUE_HYBRID",
    title: "Model B — Value-Anchored Seat + Quota Bundles (Recommended Commercial Balance)",
    summary: "Separates base white-label platform access (custom domain, branding, CSV cohort tools, analytics) from metered interview capacity to eliminate negative-margin inactive accounts.",
    individualTiers: [
      { sku: "Single Pass (1x)", proposedUsd: 7, includedInterviews: 1, grossMarginPct: 86 },
      { sku: "Career Sprint (4x)", proposedUsd: 24, includedInterviews: 4, grossMarginPct: 89 },
      { sku: "Career Pro Monthly (25x)", proposedUsd: 39, includedInterviews: 25, grossMarginPct: 85 },
    ],
    organisationTiers: [
      { tier: "Campus / Bootcamp Studio", proposedMonthlyUsd: 149, includedInterviews: 250, overagePerInterviewUsd: 0.8, grossMarginPct: 78 },
      { tier: "Agency Screening Pro", proposedMonthlyUsd: 399, includedInterviews: 800, overagePerInterviewUsd: 0.65, grossMarginPct: 80 },
      { tier: "Enterprise Dedicated SLA", proposedMonthlyUsd: 999, includedInterviews: 3000, overagePerInterviewUsd: 0.5, grossMarginPct: 82 },
    ],
    unitCostAssumptions: {
      aiInferenceAndEvalPer30MinUsd: 0.04,
      cartesiaTtsAndSttPer30MinUsd: 0.09,
      neonDbAndStoragePerSessionUsd: 0.01,
      supportAllocationPerOrgMonthUsd: 18,
      dodoMorFeePctPlusFixed: "4.0% + $0.40 (+ international card/FX ~1.5%)",
      razorpayIndiaFeePct: "2.0% + 18% GST on fee",
    },
  },
  {
    modelId: "MODEL_C_ENTERPRISE_TIERED",
    title: "Model C — B2B Annual Contract & High-Margin Institutional Licensing",
    summary: "Positioned against technical interviewing vendors ($500–$2,000/mo): annual upfront invoicing with white-label domain SLA, dedicated customer success, and 60-min executive panel sessions.",
    individualTiers: [
      { sku: "Single Pass (1x)", proposedUsd: 9, includedInterviews: 1, grossMarginPct: 89 },
      { sku: "Executive Prep (5x)", proposedUsd: 35, includedInterviews: 5, grossMarginPct: 91 },
      { sku: "Mastery Monthly (40x)", proposedUsd: 59, includedInterviews: 40, grossMarginPct: 87 },
    ],
    organisationTiers: [
      { tier: "University Semester License", proposedMonthlyUsd: 249, includedInterviews: 400, overagePerInterviewUsd: 0.7, grossMarginPct: 81 },
      { tier: "Recruiting Firm Unlimited Team", proposedMonthlyUsd: 599, includedInterviews: 1200, overagePerInterviewUsd: 0.55, grossMarginPct: 83 },
      { tier: "White-Label OEM Partner", proposedMonthlyUsd: 1499, includedInterviews: 4000, overagePerInterviewUsd: 0.45, grossMarginPct: 85 },
    ],
    unitCostAssumptions: {
      aiInferenceAndEvalPer30MinUsd: 0.05,
      cartesiaTtsAndSttPer30MinUsd: 0.11,
      neonDbAndStoragePerSessionUsd: 0.015,
      supportAllocationPerOrgMonthUsd: 35,
      dodoMorFeePctPlusFixed: "4.0% + $0.40 (+ international card/FX ~1.5%)",
      razorpayIndiaFeePct: "2.0% + 18% GST on fee",
    },
  },
];

export function resolveCatalogueForEnvironment(includeUnapprovedProposals: boolean): UnifiedCatalogueItem[] {
  if (includeUnapprovedProposals) {
    return [...UNIFIED_BILLING_CATALOGUE];
  }
  return UNIFIED_BILLING_CATALOGUE.filter((item) => item.releaseStage === "APPROVED_PRODUCTION");
}
