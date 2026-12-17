/**
 * Dedicated Immutable Public Traction & Milestone Configuration.
 *
 * PERMANENT GOVERNANCE RULES:
 * 1. Never automatically decrease verified cumulative historical milestones
 *    following database cleanup, account pruning, or test isolation.
 * 2. Never overwrite public milestone values using live database queries.
 * 3. Increase achieved cumulative milestones only with explicit Founder
 *    approval and verifiable supporting database/audit evidence.
 * 4. Keep operational analytics accurate and separate inside the Founder
 *    dashboard (`src/lib/services/analyticsService.ts`).
 * 5. Any milestone figure not substantiated by persisted historical records
 *    must be displayed strictly as a clearly labeled growth target rather
 *    than a completed or achieved metric.
 */

export interface VerifiedMilestoneEntry {
  readonly display: string;
  readonly floor: number;
  readonly label: string;
  readonly verifiedEvidenceNote: string;
}

export interface GrowthTargetConfig {
  readonly registrations: string;
  readonly interviews: string;
  readonly badgeLabel: string;
  readonly description: string;
}

export interface PublicTractionConfig {
  readonly lastReconciledIso: string;
  readonly reconciliationSummary: string;
  readonly verified: {
    readonly registrations: VerifiedMilestoneEntry;
    readonly interviews: VerifiedMilestoneEntry;
  };
  readonly targets: GrowthTargetConfig;
}

export const PUBLIC_TRACTION_MILESTONES: PublicTractionConfig = Object.freeze({
  lastReconciledIso: "2026-12-17",
  reconciliationSummary:
    "Reconciled against production PostgreSQL (ep-green-tree) logical backup (765 total User rows, 147 total Interview rows) and git history (commits 0f2433d, 25a1329, 8f404be, f2478e0). Prior 1,000+ / 800+ public figures reflected legacy presentation offsets (+827 / +841) rather than persisted DB rows, so 700+ / 140+ are preserved as verified cumulative floors while 1,000+ / 800+ are explicitly labeled as growth targets.",
  verified: {
    registrations: Object.freeze({
      display: "700+",
      floor: 700,
      label: "registered accounts",
      verifiedEvidenceNote: "Verified floor backed by 765 persisted User records in ep-green-tree (2026-12-17).",
    }),
    interviews: Object.freeze({
      display: "140+",
      floor: 140,
      label: "AI interviews evaluated",
      verifiedEvidenceNote: "Verified floor backed by 147 persisted Interview records (107 reports) in ep-green-tree (2026-12-17).",
    }),
  },
  targets: Object.freeze({
    registrations: "1,000+",
    interviews: "800+",
    badgeLabel: "Growth Target",
    description: "Growth target: 1,000+ registrations · 800+ AI interviews",
  }),
});
