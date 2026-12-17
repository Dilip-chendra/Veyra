# 11 — Production Deployment Runbook (Cloudflare Workers Free)

Follow this exact sequence for EVERY deployment from Windows PowerShell (`c:\Users\admin\Downloads\Git Uploads\Veyra`).

## Step 0: Environment & Proxy Hygiene
```powershell
Set-Location "c:\Users\admin\Downloads\Git Uploads\Veyra"
Remove-Item Env:https_proxy, Env:http_proxy, Env:HTTPS_PROXY, Env:HTTP_PROXY -ErrorAction SilentlyContinue
$env:NODE_OPTIONS = "--max-old-space-size=4096"
npx wrangler whoami
```

## Step 1: Pre-Commit Quality Gates
```powershell
npx tsc --noEmit
$env:SYNTHETIC_TEST_SKIP_EMAIL = "true"
node --test tests/presentation_mode.test.mjs tests/technology_ecosystem_trust.test.mjs tests/aeo_seo_geo_verification.test.mjs tests/final_release_closure.test.mjs
```
- Verify zero TypeScript errors and zero failed/skipped tests.
- Check `git status` and `git diff` — ensure ZERO secrets, `.env*`, backup files, or unintended edits exist.

## Step 2: Staging Build & Deploy (`veyra-staging`)
Verify changes on staging (`https://veyra-staging.soultech351.workers.dev` backed by Neon `ep-noisy-cherry`) BEFORE touching production:
```powershell
npm run build:cloudflare
npx wrangler deploy --env staging
```
Verify staging endpoints return expected HTTP 200 & JSON without Error 1102:
- `https://veyra-staging.soultech351.workers.dev/api/health`
- `https://veyra-staging.soultech351.workers.dev/`
- `https://veyra-staging.soultech351.workers.dev/api/auth/session` (should return unauthenticated payload cleanly, no 500/1102)
- Founder Hub `/admin` mode toggle & presentation simulation check (staging only).
- Ensure preserved staging demos (`/demo/fd841994...`, `/demo/3afe908c...`) remain untouched.

## Step 3: Database Migration Check (If Applicable)
- Any future schema changes MUST be additive (`IF NOT EXISTS`), paired with `rollback.sql`, backed up first, applied to **staging (`ep-noisy-cherry`)** first, and applied to **production (`ep-green-tree`)** ONLY with explicit Founder confirmation.
- Remember: `20261217_phase8_event_analytics_and_presentation` is **already applied** to both staging and production.

## Step 4: Production Commit, Push & Deploy (`veyra` -> `https://veyrai.world`)
Only after Founder approval and green staging checks:
1. Commit & push clean repository state to GitHub `main`:
   ```powershell
   git add <verified files>
   git commit -m "<clear descriptive message>"
   git push origin main
   ```
2. Build production bundle (injecting public build-time vars such as `NEXT_PUBLIC_GA_MEASUREMENT_ID="G-Y385FZNN4X"` and `NEXT_PUBLIC_APP_URL="https://veyrai.world"`):
   ```powershell
   $env:NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-Y385FZNN4X"
   $env:NEXT_PUBLIC_APP_URL = "https://veyrai.world"
   $env:APP_URL = "https://veyrai.world"
   $env:NODE_OPTIONS = "--max-old-space-size=4096"
   npm run build:cloudflare
   npx wrangler deploy --env=""
   ```
   *(If GitHub Actions `ci.yml` deploys automatically via `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`, avoid colliding concurrent deploys.)*
   **Verify Wrangler output**:
   - Startup time stays well below `1000 ms` limit (baseline: `45 ms`).
   - Total uncompressed bundle stays well below `64 MiB` limit (baseline: `~30,498.87 KiB`).
   - Record deployed Version ID.

## Step 5: Post-Deploy Live Production Smoke Checks (`https://veyrai.world`)
```powershell
curl.exe -sS -i https://veyrai.world/api/health
curl.exe -sS https://veyrai.world/api/billing/providers
curl.exe -sS -I https://veyrai.world/
```
- Confirm `200 OK`, latest Build ID / rendered HTML (no stale cached version), GA4 snippet `G-Y385FZNN4X` present on `/` without blocking popups, `Supported by` unclipped, Razorpay active + Dodo *Coming soon* informational-only, zero `Error 1102` or 5xx responses.

## Step 6: Rollback Procedure
- **Application rollback**: `npx wrangler rollback --env=""` (or re-deploy previous known-good commit `7597ed6`).
- **Schema rollback**: Apply matching `rollback.sql` against target DB after verifying backup integrity (`C:\Users\admin\.veyrai-prod-backups\`).
