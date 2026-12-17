# 08 — Testing & Security Status

## 1. Test Commands & Inventory
- **Total files in `tests/`**: `163` entries (mix of `.test.mjs` unit/integration suites, `.mjs` live/E2E browser verification scripts, and historical `.png` QA screenshots).
- **Primary offline unit suites (`tests/*.test.mjs`)**: Run individually via `node --test tests/<file>.test.mjs`.
- **Important Test Env Guard**: Set `$env:SYNTHETIC_TEST_SKIP_EMAIL="true"` (or use `@example.test` emails) so synthetic test runs never dispatch real Resend emails or inflate live analytics/user metrics.

## 2. Historical vs Current Verification Snapshot (DO NOT Misrepresent!)
- **Pre-Phase 8 Commit Baseline (`ec67a05` / prior closure run artifacts in `scratch/`)**:
  - `scratch/final_closure_offline_74_results.json`: `74 / 74` offline test suites passed before post-cutover UI & Phase 8 edits.
  - `scratch/phase54_remaining_26_results.json`: `26 / 26` DB-backed staging suites passed against `ep-noisy-cherry`.
  - Post-`7597ed6` responsive UI browser verification (`task-51800`): verified live `Supported by` grid on desktop, dashboard sidebar, mobile (`0px` horizontal overflow, zero broken images).
- **CURRENT WORKING TREE STATUS (Uncommitted Phase 8 State)**:
  - `npx tsc --noEmit`: **FAILING** — `src/cloudflare/edgeAuth.ts(1384,9): error TS2304: Cannot find name '_ctx'.`
  - **Test suites have NOT passed since the latest partial edit to `src/cloudflare/edgeAuth.ts`**. Codex MUST fix `edgeAuth.ts` and re-run `npx tsc --noEmit`, `tests/presentation_mode.test.mjs`, `tests/technology_ecosystem_trust.test.mjs`, `tests/aeo_seo_geo_verification.test.mjs`, and `tests/final_release_closure.test.mjs` before committing!

## 3. Dependency Vulnerability Audit (`scratch/npm_audit_final.json`)
`npm audit --json` recorded **10 total advisories (`0` critical, `5` high, `5` moderate)**:
1. **Prisma CLI / Config (`prisma` -> `@prisma/config`)**:
   - `deepmerge-ts` (high, `GHSA-ggr8-5vv4-36mx`)
   - `effect` (high, `GHSA-7589-6fvf-x4pw`)
   - *(Build/dev CLI dependency; excluded from Cloudflare Worker runtime bundle by `outputFileTracingExcludes`.)*
2. **Next.js (`next`)**:
   - `postcss` advisories (`GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849` — build-time CSS processing). Check safe minor/patch `next@15.5.x` update only if compatible with `@opennextjs/cloudflare`.
3. **OpenNext / Minifier (`@opennextjs/cloudflare` -> `@opennextjs/aws` -> `@node-minify/terser` -> `terser`)**:
   - `terser` (`GHSA-6jpm-p5cq-9q44` — build-time JS minifier only).
- Note: `dompurify` was already overridden to `^3.5.1` in `package.json` to patch XSS advisories.

## 4. Security Architecture & Post-Deployment Checks
- **Deferred Manual Human Verification Items** (authorized deferred by Founder prior to production cutover `ec67a05`; keep in post-launch QA checklist):
  1. Human interactive Google OAuth & Microsoft OAuth browser login on `https://veyrai.world`
  2. Real external inbox delivery check for 6-digit Email OTP (Gmail/Outlook)
  3. Live microphone WebRTC/Cartesia interview turn quality on Desktop + Mobile (Android Chrome / iOS Safari)
  4. Camera permission grant/deny recovery + PDF scorecard download check
  5. Live customer Razorpay ₹1 verification & refund check
- **Non-Negotiable Runtime Security Invariants**:
  - Multi-tenant queries always scope by authenticated `session.orgId` (`edgeTenant.ts`, `authorization.ts`) except Founder Hub cross-org views protected by `FounderAuthorizationService`.
  - No private responses cached (`PRIVATE_NO_STORE_HEADERS`: `Cache-Control: private, no-store, max-age=0, must-revalidate`).
  - Hidden test-case inputs stripped before sending coding payloads to client browsers.
  - `@example.test` and synthetic users isolated from genuine Founder revenue/adoption counts.
