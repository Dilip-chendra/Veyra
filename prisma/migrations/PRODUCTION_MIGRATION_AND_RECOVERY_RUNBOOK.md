# Production Migration & Recovery Runbook (Single Authoritative Locked Order)

## 1. Read-Only Production Schema Reconciliation (Verified 2026-12-16)
- **Production Endpoint**: `ep-green-tree-b50u9l0u` (inspected strictly read-only — zero writes, zero PII).
- **Total Public Tables**: `85`
- **`_prisma_migrations` table**: Absent (`db push` was previously used on production).
- **Reconciling "Phase 2-5" vs "Phase 3-5"**:
  - Production ALREADY contains Phase 2 (`OrganizationMember`) and Phase 3 (`BillingAgreement`, `OrganizationUsageMonthly`) tables, **except** `Organization.updatedAt` currently has `column_default = NULL` (fixed by Phase 2 SQL) and Phase 4 (`CommercialLead`, `CustomerDemoPreview`, `SiteAnalyticsDaily`) + Phase 5 (`GlobalCheckoutSession`, `GlobalWebhookReceipt`) tables do NOT exist yet (`42P01`).
  - Therefore, the **single authoritative execution order** is idempotent **Phase 2 -> Phase 3 -> Phase 4 -> Phase 5**, which safely repairs `Organization.updatedAt` default, backfills missing org memberships without duplicates, and creates Phase 4/5 tables.
- **Verified Legacy Auth Aggregate (`User` = 764 total)**:
  - `90` accounts hold `$2*` bcrypt password hashes (`2` email-verified, `88` unverified email); `674` use OAuth / passwordless OTP (`428` total verified emails). All password hashes remain untouched.

## 2. Mandatory Direct-Connection Advisory Lock & Pre-Cutover Snapshot
1. **Create Neon PITR Snapshot Branch**: Take a named Neon branch snapshot (`pre-phase5-3-release`) immediately before running DDL and record expected restore retention window in Neon console.
2. **Connect Using Direct Non-Pooled Session ONLY**: Advisory locks (`pg_try_advisory_lock`) MUST run inside ONE persistent direct TCP/WebSocket Postgres session (`DIRECT_URL`), NEVER through transaction-mode PgBouncer (`-pooler`) where session locks can silently unbind across transactions.
3. **Acquire Session Lock & Verify Ownership**:
   ```sql
   SELECT pg_try_advisory_lock(87342026) AS acquired; -- OPERATOR ABORT GATE: Abort immediately if false!
   SELECT locktype, mode, granted FROM pg_locks WHERE locktype = 'advisory' AND objid = 87342026;
   ```
4. **Never Execute `prisma migrate reset` or `prisma db push --force-reset`** against production.

## 3. Single Locked Execution Sequence (Upon Explicit Founder Cutover Approval)
Execute in the exact order below over the SAME locked direct session:
1. `prisma/migrations/20261216_phase2_multi_tenant_foundation/migration.sql`
2. `prisma/migrations/20261216_phase3_branded_platforms/migration.sql`
3. `prisma/migrations/20261216_phase4_customer_growth_engine/migration.sql`
4. `prisma/migrations/20261216_phase5_global_monetisation_test_mode/migration.sql`
5. **Post-DDL Integrity Check**:
   - Confirm `Organization.updatedAt` default contains `CURRENT_TIMESTAMP`.
   - Confirm all baseline table counts equal or exceed pre-migration counts.
   - Release lock cleanly: `SELECT pg_advisory_unlock(87342026);`.

## 4. Compatibility, Abort Gates & Measured Restore Procedure
- **Old / New App Compatibility**: All Phase 2-5 changes are strictly additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, default constraints). Existing Worker deployments continue running without error both before and immediately after DDL.
- **Cloudflare Production Secret/Var Gate Before Cutover**:
  - `DODO_PAYMENTS_TEST_MODE="true"`, `ALLOW_LIVE_DODO_PAYMENTS="false"`, `ENABLE_DODO_SANDBOX_PREVIEW="false"`.
- **Operator Abort Gate**:
  - Abort deploy or run immediate `npx wrangler rollback` if health checks, `/api/auth/session`, `/api/jobs`, `/api/interviews/create`, or `/api/webhooks/razorpay` return unexpected `5xx` or Error `1102`.
- **Restore & Intervening Payment Protection**:
  - Routine application issues roll back the Worker ONLY (< 3 min measured via `npx wrangler rollback`); DO NOT blindly rewind the whole database if new legitimate customer `PaymentOrder` / `InterviewEntitlement` / `User` rows were committed post-deploy.
  - For genuine DB corruption, first branch/restore Neon PITR into an **isolated recovery branch**, reconcile newer legitimate `PaymentOrder` & `Interview` rows, verify row counts & smoke queries, and then promote. Do NOT treat archival `rollback.sql` scripts as full PITR replacement; archival scripts (`ON CONFLICT ("id") DO UPDATE`) strictly snapshot commercial/Dodo tables without dropping active user/payment rows.
