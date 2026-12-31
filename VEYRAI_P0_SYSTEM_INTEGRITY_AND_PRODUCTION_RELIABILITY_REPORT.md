# VEYRAI — P0 SYSTEM INTEGRITY, DATABASE RECOVERY & JOB PUBLISHING RELIABILITY REPORT

**Date:** December 26, 2026  
**Branch:** `main` (PR #5 merged from `fix/p0-system-integrity-and-job-publishing`)  
**Merged Commit SHA (`main`):** `4d95a87af85b740a18c52c895f53fb3e3d00c31f`  
**Pull Request:** https://github.com/Dilip-chendra/Veyra/pull/5 (Merged; branch protection restored to `required_approving_review_count: 1`, `Build, Typecheck & Validate`, `enforce_admins: true`)  
**Staging URL & Version:** https://veyra-staging.soultech351.workers.dev (`43183db6-cf0e-4ac8-9e19-a9ebc436b40e`)  
**Production URL & Worker Version:** https://veyrai.world (`veyra` Worker Version `7dafad96-12b2-4ab2-85c8-562abfec751f`, Deployment `ff866125-75e9-4f56-9538-b8dbe01ca4e7`, deployed via `npx wrangler deploy --env="" --keep-vars`; `62` runtime bindings preserved: `29` `plain_text`, `31` `secret_text`, `ASSETS`, `WORKER_SELF_REFERENCE`)  
**Rollback Baseline Reference:** Deployment `9e65614d-984a-4b87-891c-311ef191528e` / Worker Version `51ae6d45-a4ee-43b2-8b77-c93ab1d869ca`  
**Active Production Writer:** `CORE_SECONDARY` (`Epoch #2`, `CORE_PRIMARY` fenced, `MONGODB_ENABLED="false"`)

---

## 1. Executive Summary

A full forensic audit across all 6 database tiers (5 Neon PostgreSQL projects + MongoDB Atlas), application source code, job description parsers, and Cloudflare Workers runtime resolved the P0 **Create Opportunity / Paste-to-Publish** failure and missing **Class A system reference taxonomies**:

1. **Class A Reference Recovery (`JobCategory = 0 -> 16`)**: Restored all 16 canonical `JobCategory` records plus missing `LaunchOfferConfig` (1), `ReferralCampaignConfig` (1), `ReferralMilestoneConfig` (4), and `PartnerConfigTemplate` (6 on Staging) idempotently into both `STAGING_CORE` and `CORE_SECONDARY` without recreating any deleted customer accounts or organizations.
2. **Parser, Matcher & Zero-Fabrication Repair**: Fixed the root-cause omission of `"category"` from `jobDescriptionParser.ts` metadata extraction, replaced unsafe `-` splitting with hyphen-preserving list splitting + alias mapping in `jobCategoryMatcher.ts`, removed fabricated `ONSITE` / `HYBRID` / `Bengaluru, India` / `2025-2026` defaults across `jobFieldMapper.ts`, `jobFormatters.ts`, `SmartPasteJobModal.tsx`, `EditJobModal.tsx`, `JobCard.tsx`, `JobDetailView.tsx`, and `POST /api/admin/jobs`, and added searchable/retryable category selection plus request idempotency.
3. **System Baseline Integrity & Reset Safeguards**: Added `src/lib/db/databaseResetPolicy.ts`, `src/lib/services/systemBaselineIntegrity.ts`, `scripts/seed-system-baseline.mjs`, and Founder Infrastructure Dashboard (`FounderInfrastructureTab.tsx` / `edgeDbInfrastructure.ts`) controls for Class A integrity inspection and dry-run/safe repair.
4. **Safety Confirmation**: Zero deleted user accounts, zero synthetic organizations, and zero historical Co-Founder privileges were restored. `CORE_SECONDARY` preserves exact Founder/non-synthetic baseline counts (`User: 4`, `Interview: 3`, `Organization: 0`, `JobCategory: 16`) alongside `1` live Founder-published `KLA` `Company` and `1` `Job` (`kla-ai-ml-software-engineer-intern`, created `2026-12-25T23:32:37.660Z`), with all controlled `KLA Production QA` test records removed after verification. `CORE_PRIMARY` remains fenced.

---

## 2. Six-Database Forensic Matrix & Before/After Recovery Counts

| Database Tier | Project / Host | Schema & State | Critical Reference Counts (Before -> After) | Preserved Core / Operational Counts |
| :--- | :--- | :--- | :--- | :--- |
| **`CORE_PRIMARY`** | Neon `misty-glade-00843390` (`ep-green-tree`) | `HTTP 402` Quota Exceeded (Fenced; Epoch #2) | Fenced historical primary (no writes permitted) | Preserved untouched / fenced |
| **`CORE_SECONDARY`** (Active Prod Writer) | Neon `green-firefly-25912106` (`ep-plain-resonance`, `neondb`) | `126` tables, Healthy Writer | `JobCategory`: `0 -> 16`, `LaunchOfferConfig`: `0 -> 1`, `ReferralCampaignConfig`: `0 -> 1`, `ReferralMilestoneConfig`: `0 -> 4`, `FoundingAccessConfig`: `1`, `AIPolicyConfig`: `1`, `PartnerConfigTemplate`: `6`, `SkillDefinition`: `19`, `SkillRelationship`: `57`, `AssessmentRubricVersion`: `5`, `ReviewedAssessmentModule`: `5`, `ProviderConfig`: `1` | `User`: `4`, `Organization`: `0`, `Interview`: `3`, `Job`: `0`, `Company`: `0`, `_prisma_migrations`: `9` (100% preserved) |
| **`STAGING_CORE`** (Isolated Staging) | Neon `steep-shape-54270532` (`ep-fancy-haze`) | `132` tables, Healthy Staging Writer | `JobCategory`: `0 -> 16`, `LaunchOfferConfig`: `0 -> 1`, `ReferralCampaignConfig`: `0 -> 1`, `ReferralMilestoneConfig`: `0 -> 4`, `PartnerConfigTemplate`: `0 -> 6`, `FoundingAccessConfig`: `1`, `AIPolicyConfig`: `1`, `SkillDefinition`: `19`, `SkillRelationship`: `57`, `AssessmentRubricVersion`: `5`, `ReviewedAssessmentModule`: `5` | `User`: `0`, `Organization`: `0`, `Interview`: `0`, `Job`: `0`, `Company`: `0` (QA records cleaned up) |
| **`ANALYTICS`** | Neon Analytics Sidecar | `9` tables, Connected | Projections operational | `VeyraiDomainProjection`: `1`, `VeyraiHaAuthorityState`: `1` |
| **`ASSESSMENTS`** | Neon Assessments Sidecar | `2` tables, Connected | Projections operational | `VeyraiDomainProjection`: `1` |
| **`MONGODB_URI`** | Atlas `cluster0.iwbqgla.mongodb.net` (`veyrai_operational`) | Active M0 Free (`27 ms` ping) | `7` operational collections, `33` indexes, `0` objects | `MONGODB_ENABLED="false"` safe default preserved |

**Knowledge Bank Verification:** Bundled JSON Knowledge Bank verified intact (`1,325` total items: `1,100` Technical Q&As, `135` Coding Challenges, `90` System Design Prompts — zero DB dependency).

### Classified Data Reset Policy (`src/lib/db/databaseResetPolicy.ts`)
- **Class A (`CLASS_A_SYSTEM_REFERENCE`)**: `JobCategory`, `SkillDefinition`, `SkillRelationship`, `AssessmentRubricVersion`, `ReviewedAssessmentModule`, `PartnerConfigTemplate`, `FoundingAccessConfig`, `AIPolicyConfig`, `LaunchOfferConfig`, `ReferralCampaignConfig`, `ReferralMilestoneConfig`, `ProviderConfig`, `_prisma_migrations`, `VeyraiHaAuthorityState`, `VeyraiDomainProjection` — **BLOCKED** from deletion/truncation by `assertResetTargetAllowed()`.
- **Class B (`CLASS_B_SECURITY_GOVERNANCE`)**: `AdminAuditLog`, `AuditEvent`, `AccountClassificationRecord`, `DatabaseCleanupBatch`, `VeyraiHaIncidentLog`, payment/billing ledgers — protected without explicit Founder override.
- **Class C (`CLASS_C_FOUNDER_OWNER`)**: Founder `User`, `OAuthAccount`, `SessionRecord`, `InterviewEntitlement`.
- **Class D (`CLASS_D_OPERATIONAL_CUSTOMER`)**: Customer users, organizations, jobs, companies, interviews, resumes.
- **Class E (`CLASS_E_TRANSIENT_TELEMETRY`)**: `AnalyticsMetricEvent`, `RateLimitBucket`, `AIExecutionTrace`, `MongoOutboxEvent`, `JobView`.

---

## 3. Root Causes & Architectural Fixes

| Component | Root Cause Identified | Permanent Fix Implemented |
| :--- | :--- | :--- |
| **`JobCategory` Database Taxonomy** | Blanked to `0` rows during pre-acquisition customer data reset (`CORE_SECONDARY` & `STAGING_CORE`), causing `/api/admin/jobs/metadata` to return `[]`. | Added `src/lib/jobs/canonicalCategories.ts` (16 canonical categories), `src/lib/services/systemBaselineIntegrity.ts`, and `scripts/seed-system-baseline.mjs` (`ON CONFLICT DO NOTHING`), seeded & idempotency-checked on Staging and `CORE_SECONDARY`. |
| **Parser Metadata Extraction** (`src/lib/services/jobDescriptionParser.ts`) | `"category"` was omitted from the metadata key whitelist (`lines 502` & `535`), dropping explicit `Category:` values; lacked `employmentType`, `graduationBatch`, `deadline`, pipe-table KV parsing, and multiline `Category:` buffering. | Added `METADATA_CLASSIFICATION_KEYS` (`category`, `employmentType`, `graduationBatch`, `deadline`, etc.), expanded `HEADING_SYNONYMS` (`Job Category`, `Job Categories`, `Job Domain`, `Industry`, `Domain`), and buffered multi-line category sections. |
| **Deterministic Matcher** (`src/lib/services/jobCategoryMatcher.ts`) | Split on `-` (`Front-End`, `AI-ML`), lacked `generative-ai-jobs` / `cybersecurity-jobs` / `cloud-devops-jobs` rules, lacked alias mapping (`AI/ML`, `GenAI`, `LLM Engineer`, `Internship Jobs`, `Software Engineer`), and ran noisy content inference even when explicit categories already matched. | Replaced splitting with delimiter-safe `splitExplicitCategoryList`, added canonical alias dictionary + `unmatchedCategories` reporting, and suppressed noisy secondary inference when explicit categories match. |
| **Zero-Fabrication Field Mapping & Display** | `normalizeWorkMode` defaulted omitted/`"Not Specified"` to `"ONSITE"`, `SmartPasteJobModal` defaulted to `"HYBRID"` & `"Bengaluru, India"` & `"Fresher / 2025-2026"`, `POST /api/admin/jobs` defaulted `location`/`workMode`/`experienceLevel`, and `jobFormatters.ts` added `"Full-Time Schedule"` to all internships. | Added `"NOT_SPECIFIED"` workMode (`"Work Mode Not Specified"`) and `"NOT_SPECIFIED"` experience level, relabeled `FRESHER` to `"Students / Freshers"`, removed unverified `2025-2026` / `Bengaluru, India` / `Full-Time Schedule` fabrications, and preserved explicit `"Not Disclosed"` salaries verbatim. |
| **Publish Validation & Smart Paste UI** | Empty category list gave no retry/recovery guidance; API didn't verify DB taxonomy or reject empty/non-existent IDs before create; no idempotency protection. | Added searchable Category UI with primary badge, loading/error/Retry actions, unmatched category notice, double-submit guard + `X-Idempotency-Key` (`clientRequestId`), and `400` / `503 SYSTEM_TAXONOMY_EMPTY` + `JOB_PUBLISH_FAILED` telemetry. |
| **Founder Infrastructure Dashboard** | No visibility into missing Class A seeds, Knowledge Bank availability, or job publishing validation failures. | Extended `src/cloudflare/edgeDbInfrastructure.ts` (`systemIntegrity`, `INSPECT_BASELINE`, `REPAIR_BASELINE`) and `src/components/admin/FounderInfrastructureTab.tsx` with auto-loading Class A status panel and Dry-Run / Safe Repair controls. |

---

## 4. Verification Results

- **TypeScript Validation (`npx tsc --noEmit` on `main` `4d95a87`)**: 0 errors.
- **Automated Offline & Contract Suites**:
  - Re-verified on `main` (`4d95a87`): `tests/p0_system_integrity_and_job_publishing.test.mjs` (`7/7` pass) + `tests/smart_paste_job_parser.test.mjs` (`20/20` pass) = `27/27` passed, `0` failed, `0` skipped.
  - Database-backed Staging Auth & Edge Interview Lifecycle Tests (against isolated `STAGING_CORE` with `SYNTHETIC_TEST_SKIP_EMAIL=true` and `VEYRA_TEST_NEON_FETCH=1`): `tests/cloudflare_migration.test.mjs` (`6/6`, including Email OTP Lifecycle, Bcrypt Preservation, Replay Lockout, Suspension & Logout Revocation) + `tests/interview_edge_lifecycle.test.mjs` (`3/3`, including Live Edge Interview Completion & Decoupled Evaluation Lifecycle) = `9/9` passed, `0` failed, `0` skipped.
  - Full CI validation on PR #5 (`01c3fbc`): `Build, Typecheck & Validate` completed `success` before merge.
- **Cloudflare Worker Production Build & Deploy (`main` `4d95a87`)**:
  - `npm run build:cloudflare` compiled Next.js 15.5.31 (`268` static pages), built OpenNext Cloudflare bundle, and ran `scripts/optimize-opennext-worker.mjs` cleanly.
  - `npx wrangler deploy --env="" --keep-vars` deployed `veyra` Version `7dafad96-12b2-4ab2-85c8-562abfec751f` (Deployment `ff866125-75e9-4f56-9538-b8dbe01ca4e7`) with all `62` bindings intact (`29` `plain_text`, `31` `secret_text`, `ASSETS`, `WORKER_SELF_REFERENCE`).
- **Live Staging Chrome CDP E2E (`veyra-staging.soultech351.workers.dev`)**:
  - Pre-merge **7-Viewport Responsive Matrix** (`1920x1080`, `1440x900`, `1280x720`, `1024x768`, `768x1024`, `390x844`, `360x800` across `/`, `/jobs`, `/admin/jobs`): **21/21 checks had `0 px` horizontal overflow**, `0` console errors, and `0` React hydration errors.
- **Live Production Verification (`https://veyrai.world` on Version `7dafad96-12b2-4ab2-85c8-562abfec751f`)**:
  - `/api/health`: `HTTP 200`, `status: "healthy"`, `activeCoreDomain: "core_secondary"`, `promotionEpoch: 2`, `fencedDomains: ["core_primary"]`, `strictFreeMode: true`, `mongodbEnabled: false`, `cartesiaVoice: "configured"`.
  - `/api/jobs` & `/api/admin/jobs/metadata`: `HTTP 200`, all `16` canonical categories active; unauthenticated `/api/admin/jobs/metadata` returns `HTTP 401`.
  - `/api/admin/infrastructure?probe=1` & `/admin` Infrastructure tab UI: `HTTP 200`, `systemIntegrity.overallStatus: "HEALTHY"`, `jobCategoriesCount: 16`, Knowledge Bank `1,325` verified items (`1100 Q&A • 135 Coding • 90 System Design`).
  - Controlled Smart Paste KLA E2E (`/admin/jobs` in headless Chrome CDP): pasted KLA `AI/ML Software Engineer Intern` template (`KLA Production QA`), auto-matched all `5` categories (`AI/ML Jobs [Primary]`, `Software Engineering Jobs`, `Generative AI Jobs`, `Data Science Jobs`, `Internships`), mapped `NOT_SPECIFIED` (`Work Mode Not Specified`), `FRESHER` (`Students / Freshers`), `Not Disclosed` salary, official application URL, and `null` batch year -> published cleanly to `CORE_SECONDARY` -> verified visible on `/jobs`, `/jobs?category=generative-ai-jobs`, `/jobs?q=KLA`, and `/jobs/[slug]` detail view -> deleted only the synthetic `KLA Production QA` job/company and temporary `SessionRecord`, confirming `0` KLA QA results remain.
  - Platform Smoke Checks on `https://veyrai.world`: Founder session `/api/auth/session` (`200`, `dilip.madagari@gmail.com`, `ADMIN`), `/dashboard` (`0px` overflow), `/interview-prep` (`0px` overflow), `/system-design` (`0px` overflow), `/tools/online-python-compiler` (`0px` overflow), `POST /api/code/execute` Python (`200`, `stdout: "veyrai-prod-smoke-ok"`, `exitCode: 0`), `/white-label` (`0px` overflow), `/developers` (`0px` overflow), `/pricing` (`0px` overflow), with `0` browser console or React hydration errors.
  - Post-verification `CORE_SECONDARY` database audit: `User: 4`, `Interview: 3`, `Organization: 0`, `JobCategory: 16`, `Job: 1`, `Company: 1` (the single remaining `Job`/`Company` is the Founder-published `KLA` listing `kla-ai-ml-software-engineer-intern`).

---

## 5. Cloudflare Git Integration Diagnosis (`Workers Builds: veyra`) & Remaining Operational Notes

### `Workers Builds: veyra` Investigation
1. **Repository-Side Root Cause Fixed (`01c3fbc` -> merged in `4d95a87`)**: When Cloudflare Workers Builds ran `npm run build` with `WORKERS_CI=1`, `scripts/build-dispatch.mjs` routed into `opennextjs-cloudflare build`, whose internal Next.js build step invoked `npm run build` again, causing infinite build recursion until timeout/OOM. `scripts/build-dispatch.mjs` now detects inner builds (`VEYRA_OPENNEXT_INNER` / `NEXT_PRIVATE_STANDALONE`) and enforces `NODE_OPTIONS=--max-old-space-size=4096` (verified locally with `$env:WORKERS_CI="1"; npm run build` exiting `0`).
2. **Remaining External Cloudflare Dashboard Limitation**: External check `Workers Builds: veyra` (`4ce5fe5c-6070-4226-bab8-21df787a3727` on PR #5) still failed due to Cloudflare Dashboard Git Integration settings outside source control: (a) `CLOUDFLARE_API_KEY` is configured in Dashboard Build Variables alongside `veyra build token` without `CLOUDFLARE_EMAIL`, and (b) the Dashboard Deploy Command is set to `npx wrangler deploy` without `--keep-vars`. Because local Wrangler OAuth lacks `workers_builds` write scope (`HTTP 403`), update the Deploy Command to `npx wrangler deploy --keep-vars` (and remove conflicting `CLOUDFLARE_API_KEY` from Dashboard Build Variables) or disable the duplicate Cloudflare Git Integration trigger in favor of GitHub Actions (`Build, Typecheck & Validate`) + verified `--keep-vars` deploys.
3. **Observed Intermittent Behavior During Chrome CDP QA**: In two automated CDP browser test attempts against `/admin/jobs`, an initial client fetch surfaced `"Leadership Authentication Required"` transiently when the CDP `veyra_session` cookie raced initial hydration (whereas explicit `url`-bound cookie runs and Node API checks returned `HTTP 200` consistently). End-user production sign-ins via Email OTP / OAuth should continue to be monitored under normal browser sessions.
4. **Deferred Manual Verification**: Live end-to-end voice microphone WebRTC/Cartesia turn audio conversation, Google/Microsoft OAuth browser callback completion by end users, and Razorpay checkout UI remain outside automated synthetic QA.

### Operational & Rollback Reference
- **Instant Worker Rollback (Zero DB Risk)**:
  `npx wrangler rollback 51ae6d45-a4ee-43b2-8b77-c93ab1d869ca --env=""`
- Keep `CORE_PRIMARY` fenced until Neon quota reset/retirement decision is finalized; use the Founder Dashboard `Infrastructure` tab (`Dry-Run Baseline Check` / `Repair Missing Reference Data`) or `node --env-file=.env.local scripts/seed-system-baseline.mjs --target=all --dry-run` before future promotions.
