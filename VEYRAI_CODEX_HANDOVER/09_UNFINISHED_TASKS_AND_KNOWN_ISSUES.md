# 09 — Unfinished Tasks, Blockers & Known Issues

Be 100% honest about what is committed/live vs what is unfinished on disk right now.

## 1. CRITICAL P0: Broken Uncommitted TypeScript Build (`edgeAuth.ts`)
- **Exact error**: `src/cloudflare/edgeAuth.ts(1384,9): error TS2304: Cannot find name '_ctx'.`
- **Root cause**: In `handleEdgeRecoveryVerifyPost(req: Request, env: EdgeEnv, sqlOverride?: any)` (`src/cloudflare/edgeAuth.ts:1315`), lines `1380–1386` call `emitEdgeAnalyticsEvents(sql, [...], _ctx)`, but `_ctx?: ExecutionContext` was not added to the function parameter list (and verify how callers in `src/cloudflare/edgeApiRouter.ts` invoke `handleEdgeRecoveryVerifyPost`).
- **Required fix**: Add `ctx?: EdgeExecutionContext` (matching `edgeAuth.ts` / `edgeShared.ts` signature convention) and pass `ctx` from `edgeApiRouter.ts`, then run `npx tsc --noEmit`.

## 2. CRITICAL P1: Uncommitted & Unverified Phase 8 Work
Three related changes are sitting **locally uncommitted** across 21 modified + 5 untracked files (`03_REPOSITORY_AND_DEPLOYMENT_STATE.md`):
1. **Landing Page Social Proof Removal**:
   - Modified `src/app/page.tsx`, `src/components/landing/HeroExperience.tsx`, `src/components/landing/AudiencePathwaysSection.tsx` to remove `SocialProofSection` (`"Trusted by 700+ registered accounts..."`) and duplicate social-proof copy from the public homepage per Founder request (screenshot showed text/orbit overlap + Founder wanted public pages free of misleading live metric banners).
   - **Check needed**: Verify `HeroExperience.tsx`, `AudiencePathwaysSection.tsx`, `public/llms.txt`, `public/llms-full.txt`, and `tests/aeo_seo_geo_verification.test.mjs` / `tests/technology_ecosystem_trust.test.mjs` for any stale assertions expecting `SocialProofSection` or metric badges! Also verify homepage visual layout in a browser screenshot.
2. **Event-Driven Live Analytics Ledger (`liveAnalyticsLedger.ts`)**:
   - Tables `AnalyticsMetricEvent` and `AnalyticsLiveRollup` were **already migrated and backfilled** on both Neon Production and Staging!
   - Code hooks added across `edgeAuth.ts`, `edgeInterviews.ts`, `edgeTenant.ts`, `edgeShared.ts`, `signup/route.ts`, `oauth/google/route.ts`, `interviews/create/route.ts`, `interviews/[id]/complete/route.ts`, `company/organization/route.ts`, `foundingAccessService.ts`, `identityService.ts`, `analyticsService.ts`.
   - **Check needed**: Audit every signup/OTP/OAuth/interview-create/interview-complete/founding-grant/org-create path (both Edge & Node routes) to ensure `@example.test` synthetic accounts are skipped cleanly and single operations are idempotently deduplicated (`eventKey`), so live counts increment by exact `+1` per real event.
3. **Founder Hub Two-Mode Analytics (`Live Truth Mode` vs `Presentation Mode`)**:
   - Added `FounderPresentationScenario` DB model + `/api/admin/intelligence/presentation` (`GET`, `POST` event increment/reset) wired in `edgeDodo.ts` + `src/app/admin/page.tsx` + `src/lib/analytics/presentationScenario.ts`.
   - Presentation baselines verified in `tests/presentation_mode.test.mjs`: `registeredUsers: 1723`, `activeUsers30d: 247`, `verifiedContacts: 1346`, `totalInterviews: 1145`, `uniqueCandidatesInterviewed: 797`, `employersCount: 12`, `activeCompaniesCount: 9`, `foundingActive: 593`, `testInternalQuarantined: 14`, `avgDurationSeconds: 1122` (`18m 42s`).
   - **Check needed**: Verify `src/app/admin/page.tsx` compiles cleanly, renders both modes without layout overlap (`Live Truth Mode` badge/data completely untouched when toggling/simulating `Presentation Mode`), persists across refreshes via `FounderPresentationScenario` table, and exposes Reset cleanly only to Founder (`FOUNDER` RBAC).

## 3. CRITICAL P1: 5 Remaining Hero Section Visual Enhancements (Images Pending Founder Supply)
- Four `/solutions/*` pages ARE live (`f00e9fb`).
- Five remaining categories are **NOT integrated yet** because final image assets for these 5 categories have not yet been saved into `public/images/...` (only the earlier batch of 4 solutions + dashboard/bug screenshots were in recent attachments):
  1. `Partners & Resellers` (`/partners`)
  2. `Individual Practice Hub` (`/practice` / `/ai-mock-interview` — confirm exact target pages with Founder)
  3. `AI Voice Interviews` (`/voice-ai-interviewer` / `/ai-interview`)
  4. `Coding & System Design` (`/coding` / `/system-design` / `/coding-interview` / `/system-design-interview`)
  5. `Online Compilers & Developer Tools` (`/tools` — **Founder explicitly warned NOT to use any old single-language screenshot; wait for / confirm the latest language-independent Online Compilers image showing multi-language support!**)

## 4. Known Operational & Deferred Items
- **Legacy Password Users on Cloudflare Edge**: `bcryptjs` compare exceeds Cloudflare Free `10 ms` CPU limit (`edgeAuth.ts` returns `422 PASSWORD_EDGE_UNSUPPORTED` guiding users to instant 6-digit Email OTP / Google / Microsoft while preserving `passwordHash` in Neon). Keep this UX clean & tested; obtain Founder approval before removing Password tab completely from `/login` (`src/app/login/page.tsx` still defaults `"otp"` while offering `"password"` tab).
- **Dodo International Payments**: Keep `ALLOW_LIVE_DODO_PAYMENTS="false"` until Founder supplies live Dodo credentials + webhook secret and approves activation.
- **Unverified Manual Flows (`08_TESTING_AND_SECURITY_STATUS.md`)**: Interactive browser checks on `veyrai.world` for OAuth, Gmail/Outlook OTP inbox receipt, live mic voice interview on desktop + Android Chrome / iOS Safari, and PDF download still await post-launch verification.
- **Workstation Constraints**: Local `C:` drive had `~1.98 GB` free disk space in prior session — monitor disk before running multiple Next/OpenNext builds; always unset Windows `http_proxy` / `https_proxy` before remote CLI commands.
