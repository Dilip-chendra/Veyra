# 06 — Environment Variables & Secrets Inventory (REDACTED)

**ZERO secret values appear in this document.** Obtain/manage secrets strictly via local `.env` / `.env.local` (gitignored) or `npx wrangler secret list` / Cloudflare Dashboard (`Workers & Pages -> veyra / veyra-staging -> Settings -> Variables and Secrets`).

## 1. Plaintext Non-Secret Variables Configured in `wrangler.jsonc`
- **Production (`veyra`)**:
  - `APP_URL`: `"https://veyrai.world"`
  - `AUTH_URL`: `"https://veyrai.world"`
  - `EMAIL_FROM`: `"Veyrai <onboarding@veyrai.world>"`
  - `GOOGLE_REDIRECT_URI`: `"https://veyrai.world/api/auth/callback/google"`
  - `MICROSOFT_REDIRECT_URI`: `"https://veyrai.world/api/auth/callback/microsoft"`
  - `SKIP_DB_ENSURE_SCHEMA`: `"true"`
  - `STRICT_FREE_MODE`: `"true"`
  - `FREE_ONLY`: `"true"`
  - `PAYMENT_REQUIRED`: `"false"`
  - `CARTESIA_AGENT_MODEL_ID`: `"gemini-2.5-flash"`
  - `CARTESIA_MANAGED_AGENTS_ENABLED`: `"false"`
  - `CARTESIA_USAGE_MONITORING_ENABLED`: `"true"`
  - `CARTESIA_AGENT_RECORDING_REDACT_ON_COMPLETE`: `"true"`
  - `CARTESIA_ELENA_VOICE_ID`: `"0ee8beaa-db49-4024-940d-c7ea09b590b3"`
  - `CARTESIA_MARCUS_VOICE_ID`: `"c0f43c66-9f21-4034-b485-8f1d3340d759"`
  - `NEXT_PUBLIC_GA_MEASUREMENT_ID`: `"G-Y385FZNN4X"` (Stream ID `16559315212`; baked at build time into client JS!)
  - `DODO_PAYMENTS_TEST_MODE`: `"true"`
  - `ALLOW_LIVE_DODO_PAYMENTS`: `"false"`
  - `ENABLE_DODO_SANDBOX_PREVIEW`: `"false"`
- **Staging (`veyra-staging`, `env.staging` in `wrangler.jsonc`)**:
  - Same free/AI/GA/Dodo flags, with `APP_URL`, `AUTH_URL`, `GOOGLE_REDIRECT_URI`, `MICROSOFT_REDIRECT_URI` pointed to `https://veyra-staging.soultech351.workers.dev`.
- **Wrangler Worker Settings**:
  - `keep_vars: true` — preserves Dashboard-managed runtime variables and secrets during Wrangler deployments.
  - Service binding: `WORKER_SELF_REFERENCE` (`veyra` in prod, `veyra-staging` in staging).
  - **Cloudflare Free 64 Env Var/Secret Limit**: Audit var count per Worker whenever adding new keys (`npx wrangler secret list` + `wrangler.jsonc` `vars`).

## 2. Encrypted Cloudflare Runtime Secrets & Build Secrets (Names Only)
| Category | Variable / Secret Name | Storage Location | Purpose / Notes |
|---|---|---|---|
| **Database** | `DATABASE_URL` | CF Worker Secret (`veyra` prod / `veyra-staging` staging), `.env`, `.env.local` | Neon PostgreSQL pooler connection string (also needed during `next build` if sitemap/SSG queries DB) |
| **Database (Local Migrations)** | `STAGING_DATABASE_URL`, `STAGING_DIRECT_URL` | `.env.local` only | Used for local staging `prisma migrate` / SQL verification (`ep-noisy-cherry`) |
| **Auth & Signing** | `AUTH_SECRET`, `NEXTAUTH_SECRET`, `JWT_SECRET`, `SESSION_SECRET`, `ASSESSMENT_SESSION_SECRET` | CF Worker Secret (`AUTH_SECRET` primary; fallbacks checked in `edgeShared.ts` / `auth.ts`), `.env` | HS256 JWT / session / assessment token signing |
| **Auth RBAC** | `FOUNDER_ADMIN_EMAIL`, `LIFETIME_DEMO_EMAILS` | Env / hardcoded RBAC fallback (`rbac.ts`) | Founder & reviewer access checks |
| **OAuth Providers** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | CF Worker Secrets + `.env` | Google & Microsoft OAuth (callbacks registered per Worker domain) |
| **Voice AI (Cartesia)** | `CARTESIA_API_KEY`, `CARTESIA_ADMIN_API_KEY`, `CARTESIA_WEBHOOK_SECRET`, `CARTESIA_AGENT_ID`, `CARTESIA_ELENA_AGENT_ID`, `CARTESIA_MARCUS_AGENT_ID`, `CARTESIA_VOICE_ID`, `CARTESIA_MANAGED_AGENTS_ALLOWED_MODES` | `CARTESIA_API_KEY` active in CF Secrets; optional Managed Agent IDs/webhook when testing Managed Agents | Cartesia Sonic TTS, Ink-2 STT, optional Line Managed Agents |
| **LLM Providers** | `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `MISTRAL_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_MODEL`, `GEMINI_PROJECT_ID`, `GEMINI_LOCATION`, `GOOGLE_CLOUD_PROJECT`, `AI_BILLING_MODE`, `AI_FREE_ONLY` | `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `MISTRAL_API_KEY` in CF Worker Secrets | Free-tier-first LLM failover routing |
| **Payments (Razorpay Live)** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` | CF Worker Secrets (plus build-time secret for `NEXT_PUBLIC_RAZORPAY_KEY_ID`) | Live INR domestic payments |
| **Payments (Dodo Pending)** | `DODO_PAYMENTS_WEBHOOK_SECRET` (plus future Dodo API key / product IDs) | Future CF Worker Secret | **Intentionally unconfigured/disabled in prod (`ALLOW_LIVE_DODO_PAYMENTS="false"`)** |
| **Email & Comms** | `RESEND_API_KEY`, `SUPPORT_NOTIFICATION_EMAIL`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | `RESEND_API_KEY` active in CF Secrets | Resend transactional Email OTP, recovery codes, org invites |
| **Code Execution & Integrations** | `PISTON_API_URL`, `PISTON_API_KEY`, `JUDGE0_API_URL`, `JUDGE0_AUTH_TOKEN`, `FIRECRAWL_API_KEY`, `GITHUB_TOKEN`, `TURNSTILE_SECRET_KEY` | `PISTON_API_URL`, `FIRECRAWL_API_KEY`, `GITHUB_TOKEN` in CF Secrets | Remote code runners (`codeExecutionService.ts`), scraping, GitHub profile/repo analyzer |
| **Google Sheets / Indexing / Storage** | `GOOGLE_SHEETS_CLIENT_EMAIL`, `GOOGLE_SHEETS_PRIVATE_KEY`, `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_INDEXING_CLIENT_EMAIL`, `GOOGLE_INDEXING_PRIVATE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `GCS_BUCKET_NAME`, `STORAGE_PROVIDER`, `STORAGE_BUCKET` | CF Secrets / `.env` | Careers spreadsheet export, Google Indexing API, R2/object storage |
| **Cloudflare / CI** | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_KEY`, `CLOUDFLARE_API_TOKEN` | CF Secrets & GitHub Repo Actions Secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) | Wrangler / OpenNext deployment |
| **Test/Build Controls** | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_CLOUDFLARE_WS_URL`, `ENABLE_RUNTIME_DB_SYNC`, `SYNTHETIC_TEST_SKIP_EMAIL`, `VEYRA_TEST_NEON_FETCH`, `CAREER_APPLICATION_RATE_LIMIT`, `CAREER_APPLICATION_SHEET_NAME`, `CAREER_MAX_RESUME_SIZE` | `.env` / test harness / runtime vars | `NEXT_PUBLIC_*` MUST be present at `next build` time to bake into client bundle |

> **Important Security Note**: During an earlier session, `STAGING_DIRECT_URL` was pasted in chat by the user, and earlier pre-launch audits documented historical secret hygiene checks. Any previously shared staging/test credential outside active production control should be rotated before untrusted external use, though staging (`ep-noisy-cherry`) holds synthetic data only.
