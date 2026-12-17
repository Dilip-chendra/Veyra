# 02 — Product & System Architecture

## 1. Company & Product Vision
- **Brand**: **Veyrai** (`https://veyrai.world`)
- **Founder**: Dilip Chendra (`src/app/layout.tsx` Organization schema: `"Founder & CEO"`, `foundingDate: "2026"`).
- **Business Model ("Customised Water Bottle Strategy" — Veyrai Studio)**:
  - One shared, high-reliability AI interview, coding, system-design, and assessment technology core powers BOTH:
    1. **Veyrai for Individuals**: AI voice/video mock interviews, live coding & system design sandboxes, evidence-backed scorecards, PDF reports, AI resume/GitHub evaluation, curated jobs & internships, Referral Pass workflows, Interview Gym drills, Founding Access (8 months free), and online compilers.
    2. **Veyrai Studio (`/white-label`, `/white-label/demo`, `/org`, `/p/[slug]`)**: Branded, multi-tenant AI platforms for external organizations — configurable logo, brand colors, custom welcome text, toggleable platform capabilities, seat allowances, invite/bulk CSV onboarding, and scoped candidate reports.
- **Commercial Customer Segments (`/solutions/*`, `/partners`, `/business`, `/company`)**:
  1. **Universities & Colleges** (`/solutions/education`): Batch readiness, placement cell analytics, mock drives.
  2. **Coaching & Training Academies** (`/solutions/training`): Live coding, voice AI mock interviews, individualized feedback loops.
  3. **Recruitment & Staffing** (`/solutions/recruitment`): Candidate shortlists, human adjudication reviews, evidence-backed scorecards.
  4. **Enterprise Engineering** (`/solutions/enterprise`): Role-level rubrics, system design evaluations, dedicated workspaces.
  5. **Partners & Alliances** (`/partners`): EdTech, staffing, HR consulting agencies packaging Veyrai under their client workflows.

## 2. Core Functional Capabilities
- **AI Voice & Adaptive Interviews (`/interviews/*`, `/api/cartesia/*`, `/api/interviews/*`)**:
  - Dual interviewer personas (`Marcus Vance` and `Elena Rostova`) backed by avatar state videos (`public/interviewer-videos/{elena,marcus}/*`), dynamic turn state machine (`interviewStateMachine.ts`), follow-up engine (`followUpEngine.ts`), memory (`interviewMemory.ts`), and brain (`interviewBrain.ts`).
  - Voice synthesis & speech-to-text via **Cartesia** (short-lived scoped `/api/cartesia/stt-token`, `/api/cartesia/tts`, `/api/cartesia/agent-session` for Managed Agents when enabled, plus browser WebSocket/server relay fallback in `server.mjs`).
  - Multi-provider zero-cost/resilient LLM routing (`aiProviderRouter.ts`, `llmService.ts`) supporting Groq, Gemini, OpenRouter, Mistral, etc. under `STRICT_FREE_MODE` / `FREE_ONLY`.
- **Live Coding & System Design (`/coding`, `/system-design`, `/interviews/[id]/live`)**:
  - Monaco code editor (`CodeEditorPane.tsx`) + remote sandbox code execution (`codeExecutionService.ts`: custom Piston -> Judge0 CE -> Wandbox -> public Piston fallback; `SANDBOX_UNAVAILABLE` fail-closed). Supports Python, JavaScript, TypeScript, Java, C++, C, Go, Rust, SQL.
  - Hidden test input masking, code similarity checks (`codeSimilarityService.ts`), interactive system design whiteboard (`SystemDesignCanvas.tsx`), proctoring/camera gaze monitor (`CameraGazeMonitor.tsx`), dynamic assessment watermark, and human takeover bar.
- **Evidence-Backed Evaluations & Scorecards (`/interviews/[id]/report`, `evaluationService.ts`, `rubricBuilder.ts`, `evidenceSufficiencyGate.ts`)**:
  - Strict transcript/code/claim sufficiency gating, competency rubrics (`RubricBuilder`), deterministic + AI evaluation orchestration (`aiEvaluationOrchestrator.ts`), employer human adjudication (`/api/company/assessments/[id]/adjudicate`), and client-side PDF export (`jspdf`).
- **Online Compilers & Developer Tools (`/tools`, `/tools/online-*-compiler`)**:
  - Public SEO static pages + isolated runner via `/api/code/execute` (`OnlineCompilerView.tsx`, `compilerLanguages.ts`).
- **Jobs, Internships & Referral Passes (`/jobs`, `/jobs/[slug]`, `/jobs/category/[category]`, `/jobs/company/[companySlug]`, `/refer-and-earn`, `/r/[code]`)**:
  - Dynamic JobPosting JSON-LD structured data, split XML sitemaps (`sitemap-jobs.xml`, `sitemap-companies.xml`, `sitemap-categories.xml`, `sitemap-pages.xml`, `sitemap-resources.xml`), HTTP 404/tombstone handling for deleted jobs (`JobTombstoneView.tsx`), AI Job Prep modal, gap analysis, and anti-abuse Referral Pass / student referral rewards.
- **Founder Hub (`/admin`, `/admin/organisations`, `/admin/jobs`, `/admin/referrals`, `/admin/campaigns`)**:
  - Live analytics & KPI telemetry, database integrity monitor, Founding 8M offer manager, demo provisioning (`/demo/[token]`), org request approval/provisioning, partner payouts, job Smart Paste & Google Indexing / IndexNow push, Cartesia usage monitor, and fraud/risk queue.
- **Google Analytics 4 (`src/components/analytics/GoogleAnalyticsConsent.tsx`, `src/lib/analytics.ts`)**:
  - Production-only tracking (`G-Y385FZNN4X`) gated via host check (`isAnalyticsProductionHost`) and policy endpoint (`/api/analytics/policy`), auto-tracking navigation + privacy-safe conversion events (`sign_up`, `login`, `interview_started`, `interview_completed`, `coding_assessment_completed`, `job_viewed`, `studio_viewed`, `brand_studio_opened`, `generate_lead`, `demo_requested`, `platform_enquiry_submitted`, `begin_checkout`, `purchase`).

## 3. Hosting & Edge Request Architecture
```
Browser / Crawler
   │
   ▼
Cloudflare CDN + Static Assets (ASSETS binding -> .open-next/assets, public/_headers)
   │   Static HTML (force-static pages) & immutable JS/CSS/images/videos bypass Worker CPU
   ▼
Cloudflare Worker `veyra` (.open-next/worker.js built by OpenNext + optimize-opennext-worker.mjs)
   │
   ├──► [Fast Edge Intercept] src/cloudflare/edgeApiRouter.ts
   │       Handles hot APIs + lightweight `/edge-shell/*` HTML routes (< 10 ms CPU target)
   │       Uses stateless @neondatabase/serverless HTTP SQL (`neon(...)`) — NO Prisma WASM init
   │
   └──► [Fallback] OpenNext Next.js App Router (`src/app/**`)
           Uses `src/lib/db.ts` (`PrismaClient` + `@prisma/adapter-neon` + `poolQueryViaFetch=true`)
           Handles complex SSR, sitemaps, infrequently hit routes, and Node-compatible logic
```

- **Why this architecture exists**: Cloudflare Workers **Free** limits each invocation to **10 ms CPU** and **128 MB RAM** (and **64 MiB uncompressed bundle**). Loading full Next.js SSR + Prisma WASM on high-frequency API routes caused Error 1102 CPU limit exceeded failures earlier. Routing auth, interviews, voice tokens, jobs, org portals, workspace, and billing through `src/cloudflare/edgeApiRouter.ts` reduced Worker CPU to well below 10 ms for production reliability.
- **Technology Supporters ("Supported by" — `src/components/trust/StartupProgramSupporters.tsx`)**:
  - Five retained ecosystem supporters: **LiveKit**, **MongoDB**, **Yandex Cloud**, **Cartesia**, **Backblaze** (stored locally in `public/ecosystem/`). Kept neutral — no fabricated investor/endorsement claims.
