# Master Copy-Ready Prompt for OpenAI Codex — Veyrai Continuation

Copy everything below the horizontal rule directly into OpenAI Codex.

---

You are taking over principal software engineering, architecture, UI/UX refinement, QA, and Cloudflare Workers production operations for **Veyrai** (`https://veyrai.world`), continuing directly from the Antigravity engineering session inside repository `c:\Users\admin\Downloads\Git Uploads\Veyra` (GitHub: `Dilip-chendra/Veyra`).

## 1. Mandatory First Steps Before Writing Code
Read the workspace handover package inside `VEYRAI_CODEX_HANDOVER/` and the root `AGENTS.md` before modifying any file:
1. `./AGENTS.md`
2. `./VEYRAI_CODEX_HANDOVER/02_PRODUCT_AND_ARCHITECTURE.md`
3. `./VEYRAI_CODEX_HANDOVER/03_REPOSITORY_AND_DEPLOYMENT_STATE.md`
4. `./VEYRAI_CODEX_HANDOVER/04_SOURCE_FILE_MAP.md`
5. `./VEYRAI_CODEX_HANDOVER/05_DATABASE_AND_MIGRATION_STATUS.md`
6. `./VEYRAI_CODEX_HANDOVER/06_ENVIRONMENT_VARIABLES_REDACTED.md`
7. `./VEYRAI_CODEX_HANDOVER/07_COMPLETED_DEVELOPMENT_HISTORY.md`
8. `./VEYRAI_CODEX_HANDOVER/08_TESTING_AND_SECURITY_STATUS.md`
9. `./VEYRAI_CODEX_HANDOVER/09_UNFINISHED_TASKS_AND_KNOWN_ISSUES.md`
10. `./VEYRAI_CODEX_HANDOVER/10_DESIGN_ASSETS_AND_UI_REQUIREMENTS.md`
11. `./VEYRAI_CODEX_HANDOVER/11_PRODUCTION_DEPLOYMENT_RUNBOOK.md`
12. `./VEYRAI_CODEX_HANDOVER/12_FOUNDER_PREFERENCES_AND_NEXT_ACTIONS.md`

## 2. Verified Baseline State You Are Inheriting
- **Repository & Git**: Local repo at `c:\Users\admin\Downloads\Git Uploads\Veyra`, checked out on `main` at commit `7597ed604ca72a8f5a23c35ee3ab9150ce556956` (`7597ed6`, synced with `origin/main`).
- **Live Production (`https://veyrai.world`)**:
  - Cloudflare Worker `veyra` on **Cloudflare Workers Free**, live Version ID `b272b395-3a77-40e7-bc3f-a22015b6554d` (Build ID `KFJfP5LeXJThW1ypx6lqK`).
  - Phase 1–5 Neon migrations AND `20261217_phase8_event_analytics_and_presentation` tables (`AnalyticsMetricEvent`, `AnalyticsLiveRollup`, `FounderPresentationScenario`) are **already applied** to both Neon Production (`ep-green-tree-...`) and Staging (`ep-noisy-cherry-...`).
  - Responsive `Supported by` Technology Supporter Card fix (5 brands: LiveKit, MongoDB, Yandex Cloud, Cartesia, Backblaze) is **committed (`7597ed6`) and live**.
  - Four solution hero artwork pages (`/solutions/education`, `/solutions/training`, `/solutions/recruitment`, `/solutions/enterprise`) are **committed (`f00e9fb`) and live**.
- **Uncommitted Local Working Tree (Started After `7597ed6` — NOT YET COMMITTED OR DEPLOYED)**:
  - **21 modified files + 5 untracked files/dirs** implementing:
    1. Public homepage Social Proof banner removal (`src/app/page.tsx`, `src/components/landing/HeroExperience.tsx`, `src/components/landing/AudiencePathwaysSection.tsx`).
    2. Event-driven persistent analytics ledger (`src/lib/analytics/liveAnalyticsLedger.ts` + hooks in `edgeAuth.ts`, `edgeInterviews.ts`, `edgeTenant.ts`, `edgeShared.ts`, `signup/route.ts`, `oauth/google/route.ts`, `interviews/create/route.ts`, `interviews/[id]/complete/route.ts`, `company/organization/route.ts`, `foundingAccessService.ts`, `identityService.ts`, `analyticsService.ts`).
    3. Founder Hub two-mode analytics toggle (`Live Truth Mode` vs `Presentation Mode` with 9 baseline/interactive simulation cards and reset) in `src/app/admin/page.tsx`, `src/app/api/admin/intelligence/presentation/route.ts`, `src/cloudflare/edgeDodo.ts`, `src/cloudflare/edgeApiRouter.ts`, `src/lib/analytics/presentationScenario.ts`, and `prisma/schema.prisma`.
  - **Known Compile Blocker in Uncommitted Code**:
    - `npx tsc --noEmit` currently fails at `src/cloudflare/edgeAuth.ts(1384,9): error TS2304: Cannot find name '_ctx'` inside `handleEdgeRecoveryVerifyPost` (signature omits `_ctx`, while line 1384 passes `_ctx` to `emitEdgeAnalyticsEvents`). Fix signature/wiring carefully across `edgeApiRouter.ts` -> `edgeAuth.ts` and re-run full `tsc --noEmit` plus offline tests!
- **Pending Design / Hero Image Work (Not Started Yet)**:
  - Hero artwork integration still remains for 5 categories once the Founder confirms/supplies the exact image files:
    1. `Partners & Resellers` (`/partners`)
    2. `Individual Practice Hub` (`/practice` / `/ai-mock-interview` — confirm route with Founder)
    3. `AI Voice Interviews` (`/voice-ai-interviewer` / `/ai-interview`)
    4. `Coding & System Design` (`/coding`, `/system-design`, `/coding-interview`, `/system-design-interview`)
    5. `Online Compilers & Developer Tools` (`/tools` — MUST use a language-independent visual showing multi-language capabilities, never a single-language screenshot!)

## 3. Non-Negotiable Engineering & Product Guardrails
1. **Zero Extra Paid Infrastructure**: Stay strictly on **Cloudflare Workers Free** (10 ms CPU budget/invocation, 128 MB RAM, 64 MiB uncompressed limit) + existing **Neon PostgreSQL**. Never introduce Vercel, AWS, GCP, Oracle, or paid Cloudflare Workers features.
2. **Route & CPU Discipline**: Keep latency/CPU-sensitive endpoints routed through `src/cloudflare/edgeApiRouter.ts` (`@neondatabase/serverless` HTTP SQL) rather than initializing Prisma WASM inside Hot Worker paths. Preserve `routePreloadingBehavior: "none"` in `open-next.config.ts` and `scripts/optimize-opennext-worker.mjs`.
3. **Authentication & Security Integrity**: Keep Passwordless Edge Email OTP, Google OAuth, Microsoft OAuth, and Recovery OTP working; preserve existing legacy password hashes (`PASSWORD_EDGE_UNSUPPORTED` structured 422 on Edge); keep strict tenant isolation (`orgId`), server-side Founder RBAC (`src/lib/auth/founderAuthorization.ts`), and `@example.test` synthetic quarantine.
4. **Honest Commercial Claims & Design Discipline**:
   - Preserve the existing Veyrai design language (dark `#06070d` obsidian, `#FFE57F` gold italic accents, crisp typography, typing animation).
   - Never fabricate metrics, testimonials, fake partner endorsements, or fake scarcity timers. Keep `Presentation Mode` strictly Founder-gated (`Live Truth Mode` stays untouched by simulations).
   - Keep `Supported by` copy neutral (LiveKit, MongoDB, Yandex Cloud, Cartesia, Backblaze — never claim investor/endorser status).
   - Preserve Founding Access **8 Months Free**, Razorpay INR payments, and keep Dodo Payments live toggle OFF (`ALLOW_LIVE_DODO_PAYMENTS="false"`).
5. **No Secret Exposure & No Unapproved Live DB Writes**: Never print or commit secrets (`.env`, `.env.local`, `C:\Users\admin\.veyrai-prod-backups\`). Clear workstation proxy vars (`https_proxy`, `http_proxy`, `HTTPS_PROXY`, `HTTP_PROXY`) in PowerShell before running remote git/Wrangler/Neon commands.
6. **Communication & Proof Rule**: Keep user-facing text in plain, clear English for the Founder, and NEVER report a build, test suite, or deployment as passing unless you executed it after your final edit and observed it pass.

## 4. Immediate Priority Order for You
1. **Unblock Compile & Verify Uncommitted Phase 8 Changes**:
   - Fix `src/cloudflare/edgeAuth.ts(1384,9)` (`handleEdgeRecoveryVerifyPost` `_ctx` parameter & caller in `edgeApiRouter.ts`).
   - Run `npx tsc --noEmit`.
   - Re-verify `tests/presentation_mode.test.mjs`, `tests/technology_ecosystem_trust.test.mjs`, `tests/aeo_seo_geo_verification.test.mjs`, `tests/final_release_closure.test.mjs`, and all relevant offline suites after the edit. Also check whether homepage `SocialProofSection` removal affects any assertions or copy in Hero/`llms*.txt`.
2. **Test Staging Before Production**:
   - Check git diff cleanly, run `npm run build:cloudflare` with `$env:NODE_OPTIONS="--max-old-space-size=4096"`, deploy to `veyra-staging` (`npx wrangler deploy --env staging`) only when ready to test, and verify `/`, `/admin` (Live Truth vs Presentation Mode, increment/reset persistence), and Edge auth/interview endpoints.
3. **Commit, Push & Deploy Production (with Founder Approval per `11_PRODUCTION_DEPLOYMENT_RUNBOOK.md`)**:
   - Commit verified changes on `main`, push to `origin/main`, deploy Worker `veyra` (`npx wrangler deploy --env=""`), and run post-deploy live smoke checks on `https://veyrai.world`.
4. **Integrate Remaining 5 Hero Images (`10_DESIGN_ASSETS_AND_UI_REQUIREMENTS.md`)**:
   - Ask Founder to attach/confirm the 5 category-specific images (especially confirming the latest language-independent Online Compilers image), convert to `.webp`, optimize for responsive zero-overflow hero layout (matching the 4 completed `/solutions/*` pages), test, and deploy.
