# Production Migration & Data-Preserving Recovery Runbook (Phase 5.1 Audited)

## 1. Read-Only Production Schema & Record Count Verification
- **Production Endpoint**: `ep-green-tree-b50u9l0u` (inspected read-only via `SELECT`)
- **Total Public Tables**: `85`
- **`_prisma_migrations` table**: Absent (`42P01`) — schema was previously pushed via idempotent DDL.
- **Verified Existing Production Counts**:
  - `User`: `745`, `Organization`: `3`, `OrganizationMember`: `3`
  - `PaymentOrder`: `8`, `PaymentWebhookEvent`: `30`, `Subscription`: `0`, `BillingAgreement`: `0`
  - `Interview`: `147`, `InterviewReport`: `107`, `Job`: `73`, `FoundingAccessGrant`: `33`
- **Gaps Found on Production**:
  - `Organization.updatedAt` currently has `column_default = NULL` (missing `DEFAULT CURRENT_TIMESTAMP`)
  - Missing columns on `Organization`: `welcomeMessage`, `customDomain`, `setupSkippedStepsJson`
  - Missing columns on `OrganizationInvitation`: `cohortGroup`, `resentCount`, `lastSentAt`
  - Missing tables (`42P01`): `SiteAnalyticsDaily`, `CustomerDemoPreview`, `CommercialLead`, `GlobalCheckoutSession`, `GlobalWebhookReceipt`

## 2. Exact Idempotent Execution Order (Upon Founder Approval ONLY)
Execute ONLY after creating a Neon point-in-time / branch checkpoint (`pre-phase2-5-release`):
1. `prisma/migrations/20261216_phase2_multi_tenant_foundation/migration.sql` (idempotent `IF NOT EXISTS`)
2. `prisma/migrations/20261216_phase3_branded_platforms/migration.sql`
3. `prisma/migrations/20261216_phase4_customer_growth_engine/migration.sql`
4. `prisma/migrations/20261216_phase5_global_monetisation_test_mode/migration.sql`

## 3. Zero-Data-Loss & Duplicate-Proof Recovery Strategy
- **Routine Recovery = Application Rollback Only**: Additive columns and new tables remain backwards-compatible with rolled-back Worker builds. Execute `npx wrangler rollback` or `git revert` without touching PostgreSQL data.
- **Duplicate-Proof Archival Scripts**: Both Phase 4 and Phase 5 `rollback.sql` create `_archive_*` tables using `CREATE TABLE IF NOT EXISTS ... (LIKE ... INCLUDING INDEXES)` and insert with `ON CONFLICT ("id") DO NOTHING`, guaranteeing zero duplicate snapshot rows even across repeated recovery runs.
