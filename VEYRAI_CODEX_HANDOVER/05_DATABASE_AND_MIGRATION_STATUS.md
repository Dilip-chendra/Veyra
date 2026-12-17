# 05 — Database & Migration Status

## 1. Database Topology (Neon PostgreSQL)
- **ORM / Driver**: Prisma `^6.4.1` (`prisma/schema.prisma`) + `@prisma/adapter-neon` (`^6.19.3`) + `@neondatabase/serverless` (`^0.10.4`).
- **Two Separate Neon Environments** (NEVER mix credentials or write synthetic tests to production):
  1. **Production Neon DB**: Host endpoint prefix `ep-green-tree-b50u9l0u` (`.c-7.us-east-2.aws.neon.tech`), DB `neondb`. Configured via Cloudflare Worker `veyra` runtime secret `DATABASE_URL`.
  2. **Staging Neon DB (`veyrai-staging`)**: Host endpoint prefix `ep-noisy-cherry-be8qedig` (`.c-9.us-east-2.aws.neon.tech`), DB `neondb` (Neon project `steep-shape-54270532`). Configured via `.env.local` (`STAGING_DATABASE_URL`, `STAGING_DIRECT_URL`) and Worker `veyra-staging` secret `DATABASE_URL`.

## 2. Verified Encrypted Production Backup & Recovery Drill
Completed and verified prior to production cutover (`scratch/prod_backup_recovery_verification.json`):
- **Tooling**: PostgreSQL `pg_dump` `18.7` (`-Fc`) against `ep-green-tree` + AES-256-GCM + Windows DPAPI encryption.
- **Artifact Location (outside repo)**: `C:\Users\admin\.veyrai-prod-backups\ep_green_tree_20261217.dump.enc` (`3,801,232` bytes plain -> `3,801,260` bytes encrypted; key also DPAPI-protected outside repo).
- **Restore & Parity Drill**: Restored cleanly (`pg_restore` exit code `0`) into an isolated recovery database on Neon (`parityMatch: true`), matching **85 tables**, **101 foreign keys**, **87 primary/unique constraints**, **239 indexes**, plus key row counts at pre-cutover snapshot (`765` Users, `147` Interviews, `107` InterviewReports, `73` Jobs, `8` PaymentOrders, `3` Organizations, `33` FoundingAccessGrants, `1` founder account).

## 3. Applied Migration History (`prisma/migrations/`)
Runbook reference: `prisma/migrations/PRODUCTION_MIGRATION_AND_RECOVERY_RUNBOOK.md`. All migrations below use **non-destructive additive DDL** (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, idempotent backfill `INSERT ... ON CONFLICT`) and include matching `rollback.sql` scripts:

| Migration Directory | Purpose | Production (`ep-green-tree`) | Staging (`ep-noisy-cherry`) | Git Status |
|---|---|---|---|---|
| `20261004_production_init` | Baseline Veyrai schema | Applied | Applied | Committed |
| `20261216_phase2_multi_tenant_foundation` | `Organization`, `OrganizationMembership`, `OrganizationInvitation`, multi-tenant `orgId` columns | Applied | Applied | Committed |
| `20261216_phase3_branded_platforms` | Branded portal customization, themes, slug routing, `DemoAccess` | Applied | Applied | Committed |
| `20261216_phase4_customer_growth_engine` | Commercial CRM pipeline, onboarding requests, growth/lead tracking | Applied | Applied | Committed |
| `20261216_phase5_global_monetisation_test_mode` | Billing catalogue, Dodo Payments test-mode columns, invoice/subscription lifecycle | Applied | Applied | Committed |
| `20261217_phase8_event_analytics_and_presentation` | Creates `AnalyticsMetricEvent`, `AnalyticsLiveRollup`, `FounderPresentationScenario`; seeds/backfills live metric rollups & initial presentation state | **ALREADY APPLIED** (backfilled `registered_users: 766`, `total_interviews: 147`, `completed_interviews: 105`, `unique_candidates_interviewed: 79`, `verified_contacts: 430`, `founding_8m_active: 34`, `active_organizations: 3`, `genuine_employers: 2`) | **ALREADY APPLIED** (`27` users / `11` interviews) | **UNTRACKED in working tree!** |

## 4. Schema Caution for Codex
- `prisma/schema.prisma` currently has **uncommitted edits** adding `AnalyticsMetricEvent`, `AnalyticsLiveRollup`, and `FounderPresentationScenario` models (matching the already-applied `20261217_phase8_event_analytics_and_presentation/migration.sql`).
- Do **NOT** delete `20261217_phase8_event_analytics_and_presentation` or revert those Prisma models unless also rolling back the database tables cleanly using `rollback.sql`. Commit `prisma/schema.prisma` + `prisma/migrations/20261217_phase8_event_analytics_and_presentation/*` together with the Phase 8 code once verified!
- Note `SKIP_DB_ENSURE_SCHEMA="true"` is set in production and staging Cloudflare runtime vars so Edge Workers never execute DDL (`CREATE TABLE` / `ALTER TABLE`) on hot requests.
