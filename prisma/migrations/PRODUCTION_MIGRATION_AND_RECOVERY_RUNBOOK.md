# Production Migration & Data-Preserving Recovery Runbook (Phase 5.2 Audited)

## 1. Read-Only Production Schema & Record Count Verification
- **Production Endpoint**: `ep-green-tree-b50u9l0u` (inspected read-only via `SELECT`)
- **Total Public Tables**: `85`
- **`_prisma_migrations` table**: Absent (`42P01`) — schema was previously pushed via idempotent DDL.
- **Verified Existing Production Counts**:
  - `User`: `745`, `Organization`: `3`, `OrganizationMember`: `3`
  - `PaymentOrder`: `8`, `PaymentWebhookEvent`: `30`, `Subscription`: `0`, `BillingAgreement`: `0`
  - `Interview`: `147`, `InterviewReport`: `107`, `Job`: `73`, `FoundingAccessGrant`: `33`
- **Gaps Identified on Production**:
  - `Organization.updatedAt` currently has `column_default = NULL` (missing `DEFAULT CURRENT_TIMESTAMP`)
  - Missing columns on `Organization`: `welcomeMessage`, `customDomain`, `setupSkippedStepsJson`
  - Missing columns on `OrganizationInvitation`: `cohortGroup`, `resentCount`, `lastSentAt`
  - Missing tables (`42P01`): `SiteAnalyticsDaily`, `CustomerDemoPreview`, `CommercialLead`, `GlobalCheckoutSession`, `GlobalWebhookReceipt`

## 2. Pre-Migration Checkpoint & Concurrency Lock Procedure (Mandatory Before Prod DDL)
1. **Create Neon Branch/PITR Checkpoint**: Create `pre-phase2-5-release` snapshot in Neon console and record pre-migration row counts for `User`, `Organization`, `OrganizationMember`, `Interview`, `InterviewReport`, `Job`, `PaymentOrder`, `InterviewEntitlement`, `FoundingAccessGrant`.
2. **Prevent Concurrent Migration Runs**: Acquire PostgreSQL session advisory lock before running any DDL:
   ```sql
   SELECT pg_try_advisory_lock(87342026) AS acquired; -- Abort if false!
   ```
3. **Never Run `prisma migrate reset`**: Strictly prohibited on production.

## 3. Exact Idempotent Execution Order (Upon Founder Approval ONLY)
Execute sequentially inside one locked maintenance run:
1. `prisma/migrations/20261216_phase2_multi_tenant_foundation/migration.sql` (adds org foundation + backfills legacy memberships without duplicates)
2. `prisma/migrations/20261216_phase3_branded_platforms/migration.sql`
3. `prisma/migrations/20261216_phase4_customer_growth_engine/migration.sql`
4. `prisma/migrations/20261216_phase5_global_monetisation_test_mode/migration.sql`
5. Verify post-migration row counts equal pre-migration counts (`>=`), confirm `Organization.updatedAt` column default = `CURRENT_TIMESTAMP`, and release lock: `SELECT pg_advisory_unlock(87342026);`.

## 4. Recovery Time & Recovery Point Objectives (RTO / RPO) & Restore Drill
- **RPO (Data Loss Ceiling)**: `< 5 minutes` (Neon continuous WAL instant branch/point-in-time restore; additive-only migrations drop zero columns/rows).
- **RTO (Service Recovery Ceiling)**:
  - **Worker / Application Rollback**: `< 3 minutes` (`npx wrangler rollback` + feature flag toggle).
  - **Full Database Point-in-Time Restore**: `< 20 minutes` via Neon branch recovery (restore strictly into a new verification branch first if post-deploy customer payments exist — never overwrite newer paid transactions blindly).
- **Safe Deployment Order**:
  1. Neon snapshot + advisory-locked sequential migrations (Phase 2 -> 3 -> 4 -> 5).
  2. Verify read-only schema & baseline app compatibility (old Worker stays compatible because changes are strictly additive).
  3. Deploy `veyra` production Worker with `ENABLE_DODO_SANDBOX_PREVIEW="false"`, `DODO_PAYMENTS_TEST_MODE="true"`, `ALLOW_LIVE_DODO_PAYMENTS="false"`.

## 5. Zero-Data-Loss, Duplicate-Proof & Reconciled Archival Strategy
- **Routine Recovery = Application Rollback Only**: Additive columns and new tables remain backwards-compatible with rolled-back Worker builds.
- **Reconciled Archive Scripts**: Both Phase 4 and Phase 5 `rollback.sql` create `_archive_*` tables via `CREATE TABLE IF NOT EXISTS ... (LIKE ... INCLUDING INDEXES)` and execute `ON CONFLICT ("id") DO UPDATE SET ...`, guaranteeing **zero duplicate rows** and **zero stale archive records** across repeated runs.
