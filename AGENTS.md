# AGENTS.md — Veyrai Repository Guide

## 1. Platform Overview
- **Product**: Veyrai (`https://veyrai.world`) — AI technical interview preparation, voice/coding/system-design assessments, evidence-backed scorecards, curated tech jobs/internships, referral pass workflows, and multi-tenant white-label AI hiring/training portals (**Veyrai Studio**, `/white-label` & `/p/[slug]`).
- **Stack**: Next.js 15 (`^15.5.29`, React `^19.0.0`, TypeScript `^5.8.2`), Tailwind CSS (`^3.4.17`), Prisma (`^6.4.1`) + `@prisma/adapter-neon` + `@neondatabase/serverless`, OpenNext Cloudflare adapter (`@opennextjs/cloudflare ^1.21.0`, Wrangler `^4.173.1`), Razorpay (`^2.9.8`), Dodo Payments (test-mode scaffold only — live disabled), Cartesia Voice AI, multi-provider LLM router.
- **Founder & Commercial Rule**: Founder-first commercial rollout on Cloudflare Workers **Free** (`veyra` production, `veyra-staging` staging) + **Neon PostgreSQL**. Never introduce paid hosting/services, never remove the Founding Access 8-Months-Free offer, never touch genuine production user records for testing, and never fabricate metrics, testimonials, or partnerships.

## 2. Architecture & Request Routing
- **Two execution layers in Cloudflare Workers (`wrangler.jsonc` -> `.open-next/worker.js`)**:
  1. **Native Edge Handlers (`src/cloudflare/edgeApiRouter.ts`)**: Intercepts latency- and CPU-sensitive API & SSR shell traffic BEFORE OpenNext/Prisma WASM initialization to stay under Cloudflare Workers Free **10 ms CPU/invocation** budget. Split across `edgeShared.ts`, `edgeAuth.ts`, `edgeInterviews.ts`, `edgeJobs.ts`, `edgeVoice.ts`, `edgeTenant.ts`, `edgeWorkspace.ts`, `edgeDodo.ts`.
  2. **OpenNext Next.js Runtime (`src/app/**`)**: Handles static/cached App Router pages (`export const dynamic = "force-static"` on `/` and commercial/SEO pages), edge shells (`src/app/edge-shell/**`), and fallback Next.js routes/APIs.
  3. **Custom Node Dev/WS Server (`server.mjs`)**: Local WebSocket relay (`/api/cartesia/stt-relay`) & standalone server entry. No `src/middleware.ts` exists; caching/headers are managed in `public/_headers` and per-route headers (`PRIVATE_NO_STORE_HEADERS`).

## 3. Coding Conventions & Security Boundaries
- **Database Queries**:
  - Edge modules use parameterized `@neondatabase/serverless` HTTP SQL (`neon(...)`) from `src/cloudflare/edgeShared.ts`. Never interpolate user input into SQL strings.
  - Prisma (`src/lib/db.ts`) configures `neonConfig.poolQueryViaFetch = true` on Cloudflare Workers. Keep `SKIP_DB_ENSURE_SCHEMA="true"` in production so workers never attempt runtime DDL.
- **Authentication & RBAC**:
  - Cloudflare Workers Free rejects heavy `bcryptjs` hashing (returns HTTP `422 PASSWORD_EDGE_UNSUPPORTED`); supported low-CPU Edge auth methods are **6-digit Email OTP**, **Google OAuth**, **Microsoft OAuth**, and **6-digit Account Recovery OTP** (`edgeAuth.ts`). Never silently delete legacy password columns or weaken bcrypt for Node/existing hashes.
  - Founder/admin authorization is enforced server-side in `src/lib/auth/founderAuthorization.ts`, `src/lib/auth/rbac.ts`, and `src/cloudflare/edgeShared.ts`.
  - Multi-tenant org isolation (`orgId`) is enforced across `edgeTenant.ts`, `edgeWorkspace.ts`, `src/lib/services/tenantAccessService.ts`, and `src/lib/services/authorization.ts` (never share private caches across tenants).
- **Zero-Cost AI & Payment Modes**:
  - Preserve `STRICT_FREE_MODE="true"`, `FREE_ONLY="true"`, `PAYMENT_REQUIRED="false"` until explicitly changed by the Founder.
  - Razorpay (INR) is live; Dodo Payments (international) must keep `ALLOW_LIVE_DODO_PAYMENTS="false"` until live credentials and webhooks are verified.
- **Secrets Hygiene**:
  - Never commit `.env`, `.env.local`, `C:\Users\admin\.veyrai-prod-backups\`, service-account JSONs, or raw credentials. Read secrets only via environment variables (`src/lib/config/env.ts` / Worker `EdgeEnv`).

## 4. Essential Commands (Windows PowerShell)
- **Clear proxy interference first** (required on this workstation before git/wrangler/remote calls):
  `Remove-Item Env:https_proxy, Env:http_proxy, Env:HTTPS_PROXY, Env:HTTP_PROXY -ErrorAction SilentlyContinue`
- **Typecheck**: `npx tsc --noEmit`
- **Offline tests**: Run `node --test tests/<suite>.test.mjs` (or batch script across non-DB tests; inspect `tests/final_release_closure.test.mjs` & specific feature suites). Always pass `SYNTHETIC_TEST_SKIP_EMAIL=true` or use `@example.test` emails when running tests that touch auth flows.
- **Cloudflare build**:
  `$env:NODE_OPTIONS="--max-old-space-size=4096"; npm run build:cloudflare`
  (`build:cloudflare` runs `opennextjs-cloudflare build && node scripts/optimize-opennext-worker.mjs`)
- **Deploy staging vs production**:
  - Staging: `npx wrangler deploy --env staging`
  - Production (`veyrai.world`): Only with Founder approval -> verify clean `git status`, `tsc`, tests, `build:cloudflare`, then `npx wrangler deploy --env=""` (and `git push origin main` after committing).
