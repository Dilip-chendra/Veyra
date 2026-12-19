# Veyrai Partner Studio — Architecture, API & Operations Guide

## 1. Four Connected Auth-Isolated Surfaces
1. **Founder Partner Studio (`/admin/partner-studio`)**: Protected by server-side Founder RBAC (`isFounderActor`). Includes Portfolio + Instant Worker-wide Kill Switch, 10-Step Graphic Partner Creation Wizard, 6 Editable/Versioned Config Templates, Illustrative Commercial Model Simulator (`MODEL_A`–`MODEL_G`), and Editable Email Draft Templates.
2. **Partner Admin Portal (`/org`)**: Protected by Organization RBAC (`ORG_OWNER`, `ORG_ADMIN`, `TRAINER_RECRUITER`) and active org status (`Organization.status === 'ACTIVE'`). Adds **Assessment Studio**, **Cohorts & Bulk CSV Onboarding** (with dry-run duplicate/invalid preview + CSV report download), and **Developers & API** (`vyk_test_` / `vyk_live_` keys, SSRF-protected HTTPS webhooks, and one-click Integration Package download).
3. **Partner Developer Portal (`/developers`)**: Public interactive endpoint explorer + OpenAPI 3.1.0 viewer + code snippet generator (TypeScript, Python, cURL, AI coding prompts) + downloadable `veyrai-partner-integration-kit.zip` (zero external LLM calls required).
4. **Branded Learner Portal & Hosted Launch (`/p/[slug]`, `/p/[slug]/launch`)**: Renders tenant brand styling & public assessments; redeems single-use `vlch_...` launch tokens atomically in SQL (`launchConsumedAt IS NULL AND launchExpiresAt > NOW()`) with strict account-takeover protection (`requiresSignIn` for existing accounts).

## 2. Database & Migration Safety
- Migration: `prisma/migrations/20261219_veyrai_universal_partner_studio/migration.sql` (strictly additive `ADD COLUMN IF NOT EXISTS` & 9 `CREATE TABLE IF NOT EXISTS` tables: `PartnerConfigTemplate`, `AssessmentTemplate`, `PartnerCohort`, `PartnerAssessmentSession`, `PartnerWebhookEndpoint`, `PartnerWebhookDelivery`, `PartnerOnboardingImport`, `OrganizationProvisioningBlueprint`, `PartnerEmailDraftTemplate`).
- Rollback: `prisma/migrations/20261219_veyrai_universal_partner_studio/rollback.sql`.

## 3. Versioned Partner REST API (`/api/partner/v1/*`)
- `GET /api/partner/v1/capabilities`
- `GET|POST /api/partner/v1/learners`
- `GET|POST /api/partner/v1/cohorts`
- `GET|POST /api/partner/v1/assessment-templates`
- `GET|POST /api/partner/v1/assessments` (idempotent via `externalReferenceId`)
- `POST /api/partner/v1/launch` (SSRF-guarded `callbackUrl`, single-use SHA-256 launch token)
- `GET /api/partner/v1/results` & `/api/partner/v1/results/{sessionId}` (strict `orgId` tenant isolation)
- `GET|POST /api/partner/v1/webhooks` (HTTPS-only, private/loopback/metadata IP SSRF block, AES-GCM encrypted signing secret, `X-Veyrai-Signature: t=...,v1=...` HMAC-SHA256)
- `POST /api/partner/v1/resume-analyze` (deterministic 6-dimension ATS engine; zero silent external LLM fallback)
- `GET /api/partner/v1/usage`, `/openapi.json`, `/package` (`?format=zip|markdown|postman|json`)

## 4. Security & Privacy Boundaries
- Bearer Partner API keys (`vyk_test_...` / `vyk_live_...`) store only SHA-256 hashes (`PartnerApiKey.keyHash`) and enforce `Organization.status === 'ACTIVE'` on every invocation.
- Suspending an organization via `/api/admin/partner-studio/lifecycle` immediately blocks `/org`, `/p/[slug]/launch`, `/api/partner/v1/*`, and Cartesia token execution across Cloudflare Workers.
- Illustrative economics from `computeIllustrativePartnerEconomics()` carry explicit `illustrativeOnly: true` notices and never mutate real revenue ledgers.
