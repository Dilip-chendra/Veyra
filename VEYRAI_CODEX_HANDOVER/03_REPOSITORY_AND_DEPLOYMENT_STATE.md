# 03 — Repository & Deployment State

## 1. Git & Branch Status (Verified on Disk)
- **Repository**: `Dilip-chendra/Veyra` (`c:\Users\admin\Downloads\Git Uploads\Veyra`)
- **Current checked-out branch**: `main`
- **Latest `main` & `origin/main` commit**: `7597ed604ca72a8f5a23c35ee3ab9150ce556956` (`7597ed6`) — *"fix(ui): center supporter logos above names with container-responsive grids"*
- **Recent `main` history (newest first)**:
  - `7597ed6` — Center supporter logos above names (`StartupProgramSupporters.tsx` + `globals.css`)
  - `3dd9636` — Prior supporter grid fix
  - `f00e9fb` — 4 solution hero `.webp` artworks (`/solutions/education`, `training`, `recruitment`, `enterprise`), `publicTractionMilestones.ts`, `CommercialPageLayout.tsx`
  - `7e39aad` — Eager image loading for trust/landing initial paint
  - `22761fa` — Added LiveKit, MongoDB, Yandex Cloud; fixed Sign-In 6 circular AI logos (`openai`, `claude`, `qwen`, `mistral`); standardized `"Supported by"`
  - `ec67a05` — Merge `feat/final-release-closure` into `main` for production launch
  - `5e4d142` — Domestic (Razorpay INR) + Coming-Soon International (Dodo Payments) billing UI visibility
- **Existing local & remote historical branches**:
  - `feat/cloudflare-workers-migration`, `feat/final-release-closure`, `feat/phase1-white-label-website`, `feat/phase2-multi-tenant-foundation`, `feat/phase3-commercial-branded-platforms`, `feat/phase4-customer-growth-engine`, `feat/phase5-global-monetisation-engine`, `feat/phase5-2-commercial-release-candidate`, `feat/phase5-3-pilot-release-hardening`, `feat/phase5-4-commercial-launch-readiness`, `feat/phase6-commercial-launch`, `feat/phase6-1-production-activation`.
  - **Note**: Post-launch work (`22761fa`..`7597ed6`) landed directly on `main`. Future Codex work should either work cleanly on `main` (deploying to `veyra-staging` first before `veyra`) or use a short-lived branch per Founder preference.

## 2. Uncommitted Working Tree Status (CRITICAL)
As of handover creation, `c:\Users\admin\Downloads\Git Uploads\Veyra` is **NOT clean**: it contains **uncommitted Phase 8 work** (started after `7597ed6`) covering:
- Landing page `SocialProofSection` removal
- Persistent event-driven live analytics ledger (`AnalyticsMetricEvent`, `AnalyticsLiveRollup`)
- Founder Hub Two-Mode Analytics (`Live Truth Mode` vs `Presentation Mode` + 9 interactive simulation cards)

### Modified Files (21)
- `prisma/schema.prisma`
- `src/app/admin/page.tsx`
- `src/app/api/auth/oauth/google/route.ts`
- `src/app/api/auth/signup/route.ts`
- `src/app/api/company/organization/route.ts`
- `src/app/api/interviews/[id]/complete/route.ts`
- `src/app/api/interviews/create/route.ts`
- `src/app/page.tsx`
- `src/cloudflare/edgeApiRouter.ts`
- `src/cloudflare/edgeAuth.ts` (**currently has 1 TypeScript error on line 1384**)
- `src/cloudflare/edgeDodo.ts`
- `src/cloudflare/edgeInterviews.ts`
- `src/cloudflare/edgeShared.ts`
- `src/cloudflare/edgeTenant.ts`
- `src/components/landing/AudiencePathwaysSection.tsx`
- `src/components/landing/HeroExperience.tsx`
- `src/lib/services/analyticsService.ts`
- `src/lib/services/foundingAccessService.ts`
- `src/lib/services/identityService.ts`
- `tests/presentation_mode.test.mjs`
- `tests/technology_ecosystem_trust.test.mjs`

### Untracked Files/Directories in Working Tree (5 — plus newly created handover files)
- `prisma/migrations/20261217_phase8_event_analytics_and_presentation/migration.sql`
- `prisma/migrations/20261217_phase8_event_analytics_and_presentation/rollback.sql`
- `src/app/api/admin/intelligence/presentation/route.ts`
- `src/lib/analytics/liveAnalyticsLedger.ts`
- `src/lib/analytics/presentationScenario.ts`
- Added by handover: `AGENTS.md`, `VEYRAI_CODEX_HANDOVER/*.md`

## 3. Live Cloudflare Workers State
| Environment | Worker Name | URL | Live Version ID | Live Next Build ID | Plan | Notes |
|---|---|---|---|---|---|---|
| **Production** | `veyra` | `https://veyrai.world` (`www.veyrai.world`, `https://veyra.soultech351.workers.dev`) | `b272b395-3a77-40e7-bc3f-a22015b6554d` | `KFJfP5LeXJThW1ypx6lqK` | Cloudflare Workers Free | Built from commit `7597ed6`. Startup: 45 ms, uncompressed ~30,498.87 KiB, gzip ~5,246.13 KiB. `keep_vars: true`, `WORKER_SELF_REFERENCE` bound to `veyra`. |
| **Staging** | `veyra-staging` | `https://veyra-staging.soultech351.workers.dev` | `73684103-8a1c-4135-93c4-75ea77e98083` | `HYDiGwIYkOIr7QtEviUPP` | Cloudflare Workers Free | Points to isolated Neon `ep-noisy-cherry` staging DB. Preserves customer demo links (`/demo/fd841994...` & `/demo/3afe908c...`). |

## 4. Build, CI/CD & Toolchain Versions
- **Local Toolchain Verified**: Node `v24.14.0`, npm `11.9.0`, Windows OS (`~1.98 GB` free disk on `C:` noted during prior session — avoid unnecessary duplicate backups/build caches).
- **CI Workflow (`.github/workflows/ci.yml`)**: Runs on Node `22`, executes `npx tsc --noEmit`, offline unit tests, `npm run build:cloudflare`, `npx wrangler deploy --dry-run`, and deploys production when `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID` GitHub Secrets are configured.
- **Workstation Quirk**: Windows shell has `http_proxy` / `https_proxy` env vars set by default that break `git`, `wrangler`, and `fetch`. Always clear them in PowerShell before network commands (`Remove-Item Env:https_proxy, Env:http_proxy, Env:HTTPS_PROXY, Env:HTTP_PROXY -ErrorAction SilentlyContinue`), and set `$env:NODE_OPTIONS="--max-old-space-size=4096"` before Next/OpenNext builds.
