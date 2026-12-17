# 04 — Verified Source File Map

All paths below are relative to `c:\Users\admin\Downloads\Git Uploads\Veyra`.

## 1. Configuration, Build & Worker Entry Points
- `package.json` — Scripts (`dev`, `build`, `build:cloudflare`, `lint`, `test`) and dependencies.
- `next.config.mjs` — `serverExternalPackages` (`@prisma/client`, `.prisma/client`, `bcryptjs`), `webpack` aliases (`jspdf: false`, `three: false` on server), `outputFileTracingExcludes` excluding Prisma Rust engines, tests, docs, videos.
- `open-next.config.ts` — `defineCloudflareConfig({ routePreloadingBehavior: "none" })`.
- `wrangler.jsonc` — Default (`veyra`) and `env.staging` (`veyra-staging`) Worker config, `ASSETS` binding, `WORKER_SELF_REFERENCE`, non-secret runtime vars, `keep_vars: true`.
- `scripts/optimize-opennext-worker.mjs` — Post-build OpenNext patch injecting `src/cloudflare/edgeApiRouter.ts` fast path before Next.js server handler.
- `public/_headers` — Cache headers for `/_next/static/*`, `/avatars/*`, `/ecosystem/*`, `/*.html`.
- `server.mjs` — Local/Node HTTP server + WebSocket relay (`/api/cartesia/stt-relay`) for Cartesia Ink-2 STT.
- `.github/workflows/ci.yml` — GitHub Actions CI & Cloudflare deployment workflow.
- `src/lib/config/env.ts` — Server environment access & validation (`EnvConfig`).

## 2. Cloudflare Native Edge Layer (`src/cloudflare/`)
- `src/cloudflare/edgeApiRouter.ts` — Primary Edge router dispatching API + shell routes before OpenNext.
- `src/cloudflare/edgeShared.ts` — Shared SQL (`@neondatabase/serverless` `neon`), JWT/HMAC cookie helpers, CORS/cache headers (`PRIVATE_NO_STORE_HEADERS`), rate limiter, founder checks, live analytics Edge emitter wrapper.
- `src/cloudflare/edgeAuth.ts` — Email OTP request/verify, Google & Microsoft OAuth start/callback, Recovery Code verify (**line 1384 currently broken `_ctx` reference**), `/api/auth/session`, `/api/auth/sessions`, `/api/auth/logout`, `/api/auth/signup`, `/api/auth/login` (returns `422 PASSWORD_EDGE_UNSUPPORTED` for password flow).
- `src/cloudflare/edgeInterviews.ts` — Interview list/get/create/start/turn/complete/evaluate/report-data/resume/integrity-event/takeover/switch-interviewer.
- `src/cloudflare/edgeVoice.ts` — `/api/cartesia/tts`, `/api/cartesia/stt-token`, `/api/cartesia/agent-session`, `/api/cartesia/health`.
- `src/cloudflare/edgeJobs.ts` — `/api/jobs`, `/api/jobs/[slug]`, save/apply/click/view/report/referral-pass, `/api/system/public-metrics`, `/api/system/capabilities`.
- `src/cloudflare/edgeTenant.ts` — `/api/org/*`, `/api/company/*`, `/api/admin/org-requests/*`, `/api/admin/organisations`, `/api/demos/public/[token]`.
- `src/cloudflare/edgeWorkspace.ts` — `/api/resumes/upload`, `/api/profile`, `/api/candidate/intelligence`, `/api/referrals/*`, `/api/promos/redeem`, `/api/founding-access`, `/api/entitlements`, `/api/gym/*`.
- `src/cloudflare/edgeDodo.ts` — Razorpay/Dodo payment & billing handlers plus **admin intelligence & newly added `/api/admin/intelligence/presentation` router hook**.

## 3. Core App Router Pages (`src/app/`)
- `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/robots.ts`, `src/app/sitemap.ts` (+ `sitemap-{pages,jobs,companies,categories,resources,index}.xml/route.ts`), `src/app/manifest.ts`, `src/app/error.tsx`, `src/app/global-error.tsx`.
- **Auth**: `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/onboarding`, `/unsubscribe`.
- **Core Candidate App**: `/dashboard`, `/practice`, `/interviews`, `/interviews/new`, `/interviews/[id]`, `/interviews/[id]/live`, `/interviews/[id]/report`, `/interviews/[id]/replay`, `/coding`, `/system-design`, `/panel`, `/projects`, `/resumes`, `/skills`, `/progress`, `/profile`, `/sessions`, `/settings`, `/refer-and-earn`, `/r/[code]`, `/referral/[code]`.
- **Jobs & SEO Programmatic Pages**: `/jobs`, `/jobs/[slug]` (+ `not-found.tsx`), `/jobs/category/[category]`, `/jobs/company/[companySlug]`, `/careers/**`, `/tools`, `/tools/online-{c,cpp,java,javascript,python}-compiler`.
- **Commercial, Solutions & Branded Platforms**: `/white-label`, `/white-label/demo`, `/solutions/{education,training,recruitment,enterprise}`, `/partners`, `/business`, `/pricing`, `/book-demo`, `/contact`, `/about`, `/features`, `/how-it-works`, `/faq`, `/product`, `/students`, `/blog/**`, `/org`, `/company`, `/p/[slug]`, `/demo/[token]`.
- **Founder Hub (`/admin`)**: `/admin`, `/admin/organisations`, `/admin/jobs`, `/admin/referrals`, `/admin/campaigns`.
- **Lightweight Edge Shells**: `src/app/edge-shell/{dashboard,demo-preview,interview-live,interview-report,jobs-detail,jobs-list,org-portal}/page.tsx`.

## 4. Key Components (`src/components/`)
- **Layout & Trust**: `Navbar.tsx`, `Footer.tsx`, `StartupProgramSupporters.tsx`, `CompactTechnologyTrust.tsx`, `CommercialPageLayout.tsx`.
- **Landing & Studio**: `HeroExperience.tsx`, `AudiencePathwaysSection.tsx`, `WhiteLabelShowcaseSection.tsx`, `LandingBrandingPreviewSection.tsx`, `InteractiveBrandingStudio.tsx`, `StudioPlatformRequestPanel.tsx`, `YourStudioExperience.tsx`, `TechnologyEcosystemSection.tsx`, `FoundingAccessLandingSection.tsx`, `SocialProofSection.tsx` (removed from `src/app/page.tsx` in uncommitted working tree).
- **Interview & Coding**: `interview/LiveRoom.tsx`, `interview/LiveTranscript.tsx`, `interview/CameraGazeMonitor.tsx`, `interview/HumanTakeoverBar.tsx`, `interview/TimerDisplay.tsx`, `interview/SecureAssessmentModal.tsx`, `coding/CodeEditorPane.tsx`, `whiteboard/SystemDesignCanvas.tsx`, `voice/VoiceController.tsx`, `avatar/PhotorealisticAvatar.tsx`, `tools/OnlineCompilerView.tsx`.
- **Checkout & Analytics**: `checkout/RazorpayCheckoutButton.tsx`, `checkout/RazorpayPricingCards.tsx`, `checkout/PaymentMethodsVisibilitySection.tsx`, `checkout/GlobalMonetisationPreviewSection.tsx`, `analytics/GoogleAnalyticsConsent.tsx`, `analytics/PrivacyPreferencesControl.tsx`.
- **Admin**: `admin/FounderCommercialPipelineSection.tsx`, `admin/FounderOrganisationsControlSection.tsx`, `admin/FounderOrgRequestsPanel.tsx`, `admin/FoundersLaunchOfferAdminTab.tsx`, `admin/SmartPasteJobModal.tsx`, `admin/EditJobModal.tsx`, `admin/JobIndexingTab.tsx`, `admin/ReferralPassRequestsTab.tsx`.

## 5. Business Services & Data Layer (`src/lib/`)
- `src/lib/db.ts` & `src/lib/dbPrismaEdgeAdapter.ts` — Prisma Client setup with Neon adapter & HTTP pooler config.
- `src/lib/auth.ts`, `src/lib/auth/authorization.ts`, `src/lib/auth/founderAuthorization.ts`, `src/lib/auth/rbac.ts` — Session, OAuth state, tenant/interview auth, Founder RBAC.
- `src/lib/services/analyticsService.ts` — Founder intelligence queries (`AnalyticsIntelligenceService`) + recent Presentation Mode / live rollup integration.
- `src/lib/analytics/liveAnalyticsLedger.ts` & `src/lib/analytics/presentationScenario.ts` — Uncommitted Phase 8 ledger & deterministic 9-card presentation scenario state machine.
- `src/lib/services/foundingAccessService.ts` — 8 Months Free offer logic, caps, non-auto-renew invariants.
- `src/lib/services/evaluationService.ts`, `src/lib/ai/rubricBuilder.ts`, `src/lib/ai/aiEvaluationOrchestrator.ts`, `src/lib/services/evidenceSufficiencyGate.ts`, `src/lib/services/questionAnswerMappingService.ts` — Evidence-backed grading pipeline.
- `src/lib/services/codeExecutionService.ts` — Multi-tier remote sandbox code execution (`Judge0 CE`, `Wandbox`, `Piston`).
- `src/lib/services/razorpayService.ts` & `src/lib/services/dodoPaymentsService.ts` & `src/lib/services/billingCatalogueService.ts` — Billing engines.
- `src/lib/services/organizationService.ts`, `organizationProvisioningService.ts`, `tenantAccessService.ts`, `demoAccountService.ts` — Multi-tenant & demo platform lifecycle.
- `src/lib/services/riskEngine.ts`, `identityClusterService.ts`, `phoneIntelligenceService.ts`, `emailIntelligenceService.ts`, `velocityService.ts` — Anti-abuse & synthetic/test account quarantine.
