# Production Migration & Data-Preserving Recovery Runbook

## 1. Audited Production Schema Status (Read-Only Check)
- **Production Endpoint**: `ep-green-tree-b50u9l0u`
- **`_prisma_migrations` rows**: `0` (production schema was synced via idempotent DDL rather than `prisma migrate`).
- **Currently Present on Production**: Base Phase 1 tables (`85` tables total) plus partial Phase 2 tables (`Organization`, `OrganizationMember`, `OrganizationInvitation`, `OrganizationRequest`).
- **Pending Additions on Production** (DO NOT RUN WITHOUT EXPLICIT FOUNDER APPROVAL):
  1. Phase 2 remaining idempotent tables: `OrganizationUsageMonthly`, `BillingAgreement`
  2. Phase 3 additive columns: `Organization.welcomeMessage`, `Organization.customDomain` (+ unique index)
  3. Phase 4 additive schema: `Organization.updatedAt DEFAULT CURRENT_TIMESTAMP`, `Organization.setupSkippedStepsJson`, `OrganizationInvitation.cohortGroup/resentCount/lastSentAt`, `SiteAnalyticsDaily`, `CustomerDemoPreview`, `CommercialLead`
  4. Phase 5 additive schema (test-mode only until live merchant approval): `GlobalCheckoutSession`, `GlobalWebhookReceipt`

## 2. Exact Idempotent Execution Order (Upon Founder Approval)
Execute inside a single pre-backed-up Neon branch checkpoint in order:
1. Create Neon instant branch snapshot `pre-phase4-5-backup` in Neon Console before running DDL.
2. Execute `prisma/migrations/20261216_phase2_multi_tenant_foundation/migration.sql` (uses `IF NOT EXISTS` — safely adds `OrganizationUsageMonthly` & `BillingAgreement` without failing on existing `Organization` tables!).
3. Execute `prisma/migrations/20261216_phase3_branded_platforms/migration.sql`.
4. Execute `prisma/migrations/20261216_phase4_customer_growth_engine/migration.sql`.
5. Execute `prisma/migrations/20261216_phase5_global_monetisation_test_mode/migration.sql`.

## 3. Zero-Data-Loss Recovery Strategy
- **Routine Recovery = Code Rollback Only**: Additive columns/tables never break older Next.js/Cloudflare builds. Run `wrangler rollback` (instant Worker version restore) or Git revert without touching Postgres.
- **No Destructive `DROP TABLE` in Production**: Dropping `CommercialLead`, `CustomerDemoPreview`, or `SiteAnalyticsDaily` destroys irreplaceable customer enquiries and metrics. Use `archive_and_preserve.sql` / `rollback.sql` archival copies instead.
