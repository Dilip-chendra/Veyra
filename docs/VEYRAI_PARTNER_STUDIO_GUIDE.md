# Veyrai Partner Studio — Architecture, API & Operations Guide

## 1. Five Connected Auth-Isolated Surfaces
1. **Self-Service Organization Onboarding (`/create-organization`)**: Automated partner & institution signup flow (`GET|POST /api/org/self-register`). Requires an authenticated session and positively verified email (`emailVerified` or 6-digit OTP verification inside `/create-organization`). Immediately provisions an isolated `Organization` (`ACTIVE`, `FREE` Starter Sandbox tier, zero Founder approval bottleneck), assigns `ORG_OWNER` role, seeds default assessment templates, mints one initial `vyk_test_...` sandbox API key, enforces IP/user rate limits (`15/hr` IP, `3/hr` user) and duplicate-slug/name checks, and restricts live `vyk_live_...` key issuance (`403`) until upgraded above the `FREE` plan.
2. **Founder Partner Studio (`/admin/partner-studio`)**: Protected by server-side Founder RBAC (`isFounderActor`). Includes Portfolio + Instant Worker-wide Kill Switch, 10-Step Graphic Partner Creation Wizard, 6 Editable/Versioned Config Templates, **Free Plan & Security** central policy configuration (`GET|PATCH /api/admin/partner-studio/free-plan`), Illustrative Commercial Model Simulator (`MODEL_A`–`MODEL_G`), and Editable Email Draft Templates.
3. **Partner Admin Portal (`/org`)**: Protected by Organization RBAC (`ORG_OWNER`, `ORG_ADMIN`, `TRAINER_RECRUITER`) and active org status (`Organization.status === 'ACTIVE'`). Adds **Assessment Studio**, **Cohorts & Bulk CSV Onboarding** (with dry-run duplicate/invalid preview + CSV report download), hosted assessment launch link minting (`POST /api/org/partner-studio/launch`), and **Developers & API** (`vyk_test_` / `vyk_live_` keys, SSRF-protected HTTPS webhooks, and one-click Integration Package download).
4. **Partner Developer Portal (`/developers`)**: Public interactive endpoint explorer + OpenAPI 3.1.0 viewer + code snippet generator (TypeScript, Python, cURL, AI coding prompts) + downloadable `veyrai-partner-integration-kit.zip` (zero external LLM calls required).
5. **Branded Learner Portal & Hosted Launch (`/p/[slug]`, `/p/[slug]/launch`)**: Renders tenant brand styling & public assessments; redeems single-use `vlch_...` launch tokens atomically in SQL (`launchConsumedAt IS NULL AND launchExpiresAt > NOW()`) with strict account-takeover protection (`requiresSignIn` for existing accounts).

## 2. Database & Migration Safety
- Partner Studio migration: `prisma/migrations/20261219_veyrai_universal_partner_studio/migration.sql` (strictly additive `ADD COLUMN IF NOT EXISTS` & 9 `CREATE TABLE IF NOT EXISTS` tables: `PartnerConfigTemplate`, `AssessmentTemplate`, `PartnerCohort`, `PartnerAssessmentSession`, `PartnerWebhookEndpoint`, `PartnerWebhookDelivery`, `PartnerOnboardingImport`, `OrganizationProvisioningBlueprint`, `PartnerEmailDraftTemplate`).
- Partner Studio rollback: `prisma/migrations/20261219_veyrai_universal_partner_studio/rollback.sql`.
- Self-Service Partner Onboarding migration: `prisma/migrations/20261219_self_service_partner_onboarding/migration.sql` (adds optional `websiteUrl`, `country`, `expectedLearners`, and `onboardingSource` on `Organization`).
- Self-Service rollback: `prisma/migrations/20261219_self_service_partner_onboarding/rollback.sql`.

## 3. Versioned Partner REST API (`/api/partner/v1/*`) & Self-Service Endpoints
- `GET|POST /api/org/self-register` (authenticated + email-verified self-service partner creation; rate-limited; provisions `FREE` Sandbox workspace + initial `vyk_test_` key)
- `POST /api/org/partner-studio/launch` (authenticated `/org` dashboard hosted assessment link minting)
- `GET|PATCH /api/admin/partner-studio/free-plan` (Founder-only Free Starter Sandbox limits & blueprint configuration)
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
- Bearer Partner API keys (`vyk_test_...` / `vyk_live_...`) store only SHA-256 hashes (`PartnerApiKey.keyHash`) and enforce `Organization.status === 'ACTIVE'` on every invocation. Free Starter Sandbox (`planTier === 'FREE'`) organizations can mint `vyk_test_` keys immediately and receive HTTP `403 LIVE_KEY_UPGRADE_REQUIRED` when requesting `vyk_live_` keys until upgraded.
- Suspending an organization via `/api/admin/partner-studio/lifecycle` immediately blocks `/org`, `/p/[slug]/launch`, `/api/partner/v1/*`, and Cartesia token execution across Cloudflare Workers.
- Illustrative economics from `computeIllustrativePartnerEconomics()` carry explicit `illustrativeOnly: true` notices and never mutate real revenue ledgers.
