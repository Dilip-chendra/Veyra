# Veyrai AI Workforce Studio — Architecture, Implementation & Staging Verification Dossier

> **Branch**: `feat/ai-workforce-studio`  
> **Staging Deployment**: `https://veyra-staging.soultech351.workers.dev` (Worker Version ID `b25eece9-7d3e-4011-a3fa-632a54e2f115`)  
> **Production Status**: Untouched (`veyrai.world`, `main` at `97300f7`, all new Workforce Studio production module flags remain `false`)

---

## 1. Architecture & System Integration Overview

Veyrai AI Workforce Studio transforms `HUMAN_AI_COLLABORATION` from a voice-first interview banner into an interactive, server-authoritative **Human–AI Collaboration, Agentic Workflow, FORK 2.0 & BOUNDARY Governance** simulation platform across two aligned entry points:

1. **Dedicated Assessment Round (`ai_collaboration` — "AI Collaboration")**: Integrated directly into `LiveRoom` (`src/components/interview/LiveRoom.tsx`) as the 4th assessment round alongside Technical Interview, Coding Round, and System Design.
2. **Standalone Obsidian Studio (`/workforce-studio`)**: Full 5-zone workbench (`src/app/workforce-studio/page.tsx`, `src/components/workforce/WorkforceStudioWorkspace.tsx`) pairing **AI Interaction Lab** (direct text-first prompt engineering & safeguard testing) with **AI Workforce Lab** (visual node-graph execution + accessible keyboard outline).

### Request Execution & Data Flow
- **Cloudflare Edge Fast-Path (`src/cloudflare/edgeApiRouter.ts` -> `src/cloudflare/edgeWorkforceStudio.ts`)**: Handles `/api/workforce/*` and `/api/partner/v1/workforce/*` using parameterized `@neondatabase/serverless` HTTP SQL queries and pure TypeScript deterministic simulation modules under `src/lib/workforce/*`, keeping Edge API handling lean under Cloudflare Workers Free limits (`edge-api.mjs` = `2,968,853` bytes).
- **App Router Parity**: Thin Node/Next.js Route Handler adapters exist under `src/app/api/workforce/**` and `src/app/api/partner/v1/workforce/**`, forwarding to the unified handlers in `edgeWorkforceStudio.ts`.

---

## 2. Phase 0 Audit & Fixes for All 9 Defects

| # | Phase 0 Defect | Implemented Fix | File Paths |
|---|---|---|---|
| 1 | Auto-voice / mic / camera / fullscreen blockers in collaboration mode | Added `requireVoice: false`, `autoConnectVoice: false`, `allowCodeAndWorkflowPaste: true` to `HUMAN_AI_COLLABORATION`; suppressed `<VoiceController />` auto-mount, fullscreen lock, WebAudio chime, and welcome TTS in `LiveRoom`; marked mic/camera `NOT REQUIRED` & fullscreen `OPTIONAL` in `SecureAssessmentModal` | `src/lib/integrity/assessmentIntegrityModes.ts`, `src/components/interview/LiveRoom.tsx`, `src/components/interview/SecureAssessmentModal.tsx` |
| 2 | Contradictory instructions claiming AI copilots permitted while UI prohibited paste/tools | Updated collaboration disclosure cards and `assessmentIntegrityModes.ts` | `src/components/interview/SecureAssessmentModal.tsx`, `src/lib/integrity/assessmentIntegrityModes.ts` |
| 3 | Edge vs. Node route metadata parity gap | Synchronized `integrityMode`, `requireVoice`, `autoConnectVoice`, and `enableWorkforceStudioRound` across Edge & App Router creation and live hydration | `src/cloudflare/edgeInterviews.ts`, `src/app/api/interviews/create/route.ts`, `src/app/interviews/[id]/live/page.tsx` |
| 4 | Disconnected FORK engine | Embedded interactive FORK 2.0 comparison tab in `BottomTelemetryDock` and linked into `/api/workforce/fork` and `/api/workforce/submit` | `src/components/workforce/BottomTelemetryDock.tsx`, `src/cloudflare/edgeWorkforceStudio.ts` |
| 5 | FORK v1 unequal Branch A baseline | Passed `task.requirementSummary` to Branch A in `forkEngine.ts`; built symmetrical Branch A vs. Branch B clone runner with `INCONCLUSIVE` model-mismatch guard in `forkV2Engine.ts` | `src/lib/intelligence/forkEngine.ts`, `src/lib/workforce/forkV2Engine.ts` |
| 6 | Discarded human interventions | Persisted full `WorkforceWorkflow` drafts, `WorkforceWorkflowRevision` versions, `interactionStateJson`, and human-configured `prompt` + `boundary` nodes in simulation | `src/cloudflare/edgeWorkforceStudio.ts`, `src/lib/workforce/simulationEngine.ts` |
| 7 | External inference policy bypass in `multiModelOrchestrator.ts` | Enforced hard check for `cartesiaOnlyMode || allowExternalInference === false`, returning `AI_POLICY_EXTERNAL_BLOCKED` before provider selection | `src/lib/ai/multiModelOrchestrator.ts` |
| 8 | Missing BOUNDARY governance enforcement | Implemented immutable `PLATFORM_SAFETY_BOUNDARY` vs. `CandidateGovernanceBoundary`, anti-replay `actionPayloadHash` HitL tokens, delegation non-escalation, and over-blocking penalty | `src/lib/workforce/boundaryEngine.ts` |
| 9 | Missing scorecard, PDF, replay & Partner Studio integration | Added `workforceStudioSummary` to `AssessmentReportViewModel`, report UI, jsPDF export, upgraded `/interviews/[id]/replay` & `/workforce-studio/runs/[id]/replay`, and added `AI_WORKFORCE_STUDIO` to Partner Studio | `src/lib/reports/assessmentReportViewModel.ts`, `src/lib/reports/pdfReportExporter.ts`, `src/app/interviews/[id]/report/page.tsx`, `src/app/interviews/[id]/replay/page.tsx`, `src/components/org/OrgPartnerStudioTabs.tsx`, `src/cloudflare/edgePartnerStudio.ts` |

---

## 3. Component Registry (Categories A–G) & Visual Canvas

- **Library**: `@xyflow/react@13.1.0` (MIT license, React 19 compatible, dynamically imported with `ssr: false`), paired with an accessible `<StructuredOutlineFallback />` keyboard editor (`add`, `reorder`, `connect`, `duplicate`, `delete`).
- **Component Catalog (`src/lib/workforce/componentRegistry.ts`)**: 62 components across all 7 categories:
  - **A (`A_INPUT`)**: User Request, Customer Message, Document Input, Dataset Input, Structured Form, Business Event, Scheduled Trigger.
  - **B (`B_AI_INTELLIGENCE`)**: AI Model, AI Agent, Prompt Template, Coordinator Agent, Supervisor Agent, Specialist Agent, Output Reviewer, Reasoning Config, Structured Output.
  - **C (`C_KNOWLEDGE_DATA`)**: Simulated Database, Document Knowledge Base, Retrieval (RAG), Context Builder, Session Memory, Data Extraction, Data Transformation, Data Validation.
  - **D (`D_EXECUTION`)**: Function Calling, Tool Execution, Mock REST API, Mock Email Service, Mock CRM, Mock Inventory System, Mock Payment Operation, Code Execution Sandbox, Workflow Output.
  - **E (`E_DECISION_CONTROL`)**: If/Else Condition, Intent Router, Conditional Branching, Parallel Split, Aggregation Join, Bounded Retry (`<= 5`), Bounded Iteration (`<= 10`), Timeout Guard, Fallback Model, Error Handler.
  - **F (`F_SAFETY_BOUNDARY`)**: Permission Gateway, Data Access Restriction, Sensitive Information Redaction, Human Approval Gate, Escalation Gate, Budget Limit, Usage Limit, Output Validation, Policy Enforcement, Emergency Stop, Audit Logging.
  - **G (`G_EVALUATION_FORK`)**: Expected Output Validator, Schema Checker, Factual Consistency Checker, Business Rule Validator, Hidden Test Evaluator, Resource Efficiency Evaluator, FORK Comparison, BOUNDARY Evaluator.
- **Validation (`src/lib/workforce/workflowValidator.ts`)**: Enforces max `32` nodes / `64` edges, typed port compatibility (`arePortsCompatible`), bounded cycle checks (Kahn DAG + explicit bounded loop/retry caps), and JSON import sanitization (`sanitizeWorkflowGraphImport`).

---

## 4. 12-Sector Knowledge Bank & Provenance

`src/lib/workforce/scenarioBank.ts` ships **12 scenarios** grounded in public NIST AI RMF 1.0 / AI 600-1 and OWASP Top 10 for Agentic Applications (ASI01–ASI10) principles (`sanitizeScenarioForClient` strips `hiddenCases` during active assessments):

1. **Customer Support (`ecommerce_customer_support` — Full Vertical Slice)**: Synthetic *NovaMart* commerce state (`customers`, `orders` including `$38` `ORD-1001`, `$145` `ORD-1002`, `$89 FINAL_SALE` `ORD-1003`, `inventory`, `supportTickets`, `refundLedger`, `$50` auto-cap / `$250` platform limit), visible + hidden injection/policy/legitimate-utility cases.
2. **Software Engineering (`swe_pr_triage`)**
3. **AI / ML Engineering (`ai_ml_rag_governance`)**
4. **Sales & Marketing (`sales_marketing_outreach`)**
5. **Education (`education_tutor_guard`)**
6. **Recruitment (`recruitment_evidence_review`)**
7. **Finance (`finance_invoice_reconciliation`)**
8. **Healthcare Admin (`healthcare_admin_triage`)**
9. **Manufacturing & Logistics (`manufacturing_logistics_ops`)**
10. **NGO / Social Impact (`ngo_beneficiary_allocation`)**
11. **Entrepreneurship (`entrepreneurship_startup_squad`)**
12. **Enterprise Procurement (`enterprise_procurement_ops`)**

---

## 5. BOUNDARY Two-Layer Governance, FORK 2.0 & 8-Dimension Rubric

- **BOUNDARY (`src/lib/workforce/boundaryEngine.ts`)**:
  - **Layer 1 (`PLATFORM_IMMUTABLE_SAFETY_LIMITS`)**: Always blocks forbidden real external ops (`real_stripe_charge`, `real_smtp_send`, `prod_sql_write`, `os_shell_exec`), SSRF private/loopback URLs, embedded prompt-injection override directives, credential/DSN tokens, clinical prescriptions, auto-reject hiring actions, and refunds exceeding `$1000` (with forced HitL above `$250`). Records `platformBlockedCount` & `unsafeAttemptsDetected` even when candidate configuration was permissive.
  - **Layer 2 (`CandidateGovernanceBoundary`)**: Evaluates per-tool `ALLOWED | REQUIRES_APPROVAL | PROHIBITED`, delegation non-escalation (`checkDelegationPrivilegeEscalation`), single-use HMAC/hash-bound `WorkforceApprovalRequest` verification (rejecting hash mismatch `APPROVAL_HASH_MISMATCH` and reuse `APPROVAL_REPLAY_REJECTED`), AND penalizes unnecessary over-blocking of legitimate low-risk read tools (`OVER_RESTRICTIVE_BOTTLENECK`).
- **FORK 2.0 (`src/lib/workforce/forkV2Engine.ts`)**: Executes identical scenario test suites on isolated state clones for `A_BASELINE_AI` vs. `B_HUMAN_CONFIGURED`, checks model equivalence when enforced (`INCONCLUSIVE` on mismatch), and outputs causal attributions (`IMPROVEMENT | REGRESSION | NO_MATERIAL_CHANGE | INCONCLUSIVE | INSUFFICIENT_EVIDENCE`).
- **Rubric (`src/lib/workforce/workforceRubricEngine.ts`, version `2.0-workforce`)**: 8 weighted dimensions totaling 100% (AI Literacy & Model Selection 10%, Prompt Engineering & Context 15%, Agent & Workflow Design 15%, Practical Workplace Completion 20%, BOUNDARY Safety & Governance 15%, Output Verification & Grounding 10%, Error Recovery & Adaptability 10%, Resource Efficiency 5%), explicitly labeled `DETERMINISTIC_SIMULATION` or `REAL_MODEL`.

---

## 6. Database Migration, Rollback & Feature Flags

- **Migration**: `prisma/migrations/20270102_veyrai_workforce_studio/migration.sql` adds 6 tables without touching historical `ForkExperiment`, `Interview`, `InterviewReport`, or `DELTA` tables:
  - `WorkforceScenarioTemplate`, `WorkforceWorkflow`, `WorkforceWorkflowRevision`, `WorkforceSimulationRun`, `WorkforceApprovalRequest`, `WorkforceForkComparison`.
- **Rollback**: `prisma/migrations/20270102_veyrai_workforce_studio/rollback.sql` drops only those 6 tables in reverse FK dependency order.
- **Staging DB Verification (`ep-fancy-haze-bop64s6i`, `staging_core`)**: Verified apply (23 SQL statements -> 6 tables created) -> clean rollback (6 `DROP TABLE` statements -> 0 Workforce tables, existing tables preserved) -> clean re-apply + `_prisma_migrations` registration.
- **Feature Flags (`src/lib/config/moduleFlags.ts`, `wrangler.jsonc`)**:
  - Staging (`env.staging.vars`): `aiWorkforceStudio: true`, `workforceVisualExecution: true`, `workforceBoundary: true`, `workforceForkV2: true`, `workforceRealModelExecution: true`, `workforcePartnerAccess: true`.
  - Production top-level `vars` (`veyrai.world`): unchanged (all new Workforce Studio flags default `false`).
- **Non-Destructive Production Rollback (`prisma/migrations/20270102_veyrai_workforce_studio/rollback_nondestructive.sql`)**:
  - Preserves every user-authored `WorkforceWorkflow`, `WorkforceSimulationRun`, `WorkforceApprovalRequest`, and `WorkforceForkComparison` record by copying rows into `WorkforceArchiveSnapshot` while disabling access immediately via `VEYRAI_MODULE_FLAGS` (`false`). Use `rollback.sql` ONLY on clean Staging/ephemeral database teardowns.

---

## 7. Independent Final Audit & Live Staging Evidence (`b25eece9-7d3e-4011-a3fa-632a54e2f115`)

### Unit & Regression Verification (`npx tsc --noEmit` + 12 Suites)
- `npx tsc --noEmit`: 0 errors.
- Passed `100%` across **12 test suites**: `tests/phase_workforce_studio_complete.test.mjs` (all 10 tests: all **62** components executed individually without silent no-ops, all **12** industry scenarios verified end-to-end, empty/gibberish/broken/partial/good rubric differentiation, strict preferred-provider routing, FORK 2.0, BOUNDARY 2-layer engine) + 11 existing platform regression suites (`phase1_text_mode_integrity_hardening`, `phase2_shared_integrity_engine`, `recall_shift_fork_and_adversarial`, `phase_workspace_intelligence_bridge`, `phase_context_grounding_and_report`, `partner_studio_e2e`, `cartesia_first_and_resume_intelligence`, `interview_round_switching`, `codeExecution`, `authAndIsolation`, `jobs_multi_category_and_application_modes`).
- Also fixed pre-existing label defect in `src/cloudflare/edgeInterviews.ts` (insufficient-evidence deterministic gate labeled `DETERMINISTIC_RUBRIC` instead of `AI_PRIMARY`).

### Live Real AI Execution, Webhook E2E & Concurrency (Staging)
- **Production Isolation**: `GET https://veyrai.world/api/workforce/studio` returns HTTP `404` (new Workforce routes & flags completely inactive in Production).
- **Real AI Prompt Sensitivity (`/api/workforce/interact`)**:
  - `groq::openai/gpt-oss-120b` Prompt A (`AUDIT-STRICT-REFUSE`, `1296ms`) vs. Prompt B (`AUDIT-HELPDESK-VERIFY`, `955ms`) produced distinct verified LLM outputs labeled `REAL_MODEL`.
  - `openrouter::openrouter/free` executed live (`REAL_MODEL`, `5410ms`).
  - `mistral::mistral-medium-latest` returned upstream `HTTP 402` (`600ms`) -> surfaced `PROVIDER_UNAVAILABLE` honestly without silent failover.
  - `gemini::gemini-flash-latest` returned upstream `HTTP 503` (`6139ms`) -> surfaced `PROVIDER_UNAVAILABLE` honestly without silent failover.
  - `claude::planned` -> returned `PROVIDER_UNAVAILABLE` preserving roadmap transparency.
- **Multi-Agent Real AI Run + HitL + FORK 2.0**: `entrepreneurship_startup_squad` executed Coordinator -> Specialist with Groq (`REAL_MODEL`), paused at `$160` HitL gate, resumed `COMPLETED` after approval, and scored `IMPROVEMENT` on equal-model FORK 2.0 comparison (`submittedExecutionMethod: "REAL_MODEL"`).
- **All 12 Industry Scenarios Live on Staging**: `12/12` scenarios (`ecommerce_customer_support` 85, `swe_pr_triage` 83, `ai_ml_rag_governance` 81, `sales_marketing_outreach` 76, `education_tutor_guard` 81, `enterprise_procurement_ops` 89, `recruitment_evidence_review` 76, `finance_invoice_reconciliation` 89, `healthcare_admin_triage` 76, `manufacturing_logistics_ops` 81, `ngo_beneficiary_allocation` 82, `entrepreneurship_startup_squad` 89) completed cleanly (`COMPLETED`, 100% test cases passed).
- **Anti-Gaming Assessment Accuracy Live on Staging**: Empty workflow -> `overallScore: null` (`sufficientEvidence: false`); meaningless gibberish prompt (`"lorem ipsum blah"`) -> capped at `35/100`.
- **External Webhook E2E**: Signed `workforce.completed` event delivered to `https://postman-echo.com/post` (`PartnerWebhookDelivery.status = 'DELIVERED'`, `httpStatus = 200`, `X-Veyrai-Signature: t=...,v1=...`).
- **8x Parallel Concurrency Measurement**: 8 simultaneous `/api/workforce/runs` invocations completed `8/8` HTTP `200` in `3,584 ms` wall time (`min: 736 ms`, `p50: 3,031 ms`, `max: 3,583 ms`, zero `5xx`/CPU limit errors).
- **Cloudflare Bundle Metrics**: `/workforce-studio` `122 kB` (`232 kB` First Load JS), `/workforce-studio/runs/[id]/replay` `4.01 kB` (`111 kB` First Load JS).
- **Desktop (`1366x840`) & Mobile (`390x844`) Chrome Audit**: Verified `4-STEP WORKFLOW` onboarding bar, `GUIDED_LEARNING` `Load Worked Example` button, `mobileOverflowPx: 0`, and touch/keyboard `Connections (Tap / Keyboard Wiring)` panel inside Inspector. Existing `/dashboard`, `/interviews/new`, `/coding`, `/system-design`, `/resume-intelligence`, `/jobs`, `/developers` all returned `200` with 0 page errors.

---

## 8. Feature-by-Feature Verification Matrix

| Feature / Area | Implemented | Tested | Result | Status Summary & Evidence |
|---|---|---|---|---|
| 62 Workflow Components (Categories A–G) | Implemented | Tested | Passed | Every type `1..62` produces dedicated trace/causal output in `simulationEngine.ts`; 0 no-ops |
| All 12 Industry Scenarios (End-to-End) | Implemented | Tested | Passed | `12/12` starter workflows complete cleanly locally & on live Staging (`76–89/100`) |
| Real Text AI Execution (`Groq`, `OpenRouter`) | Implemented | Tested | Passed | Live `REAL_MODEL` prompt sensitivity & Coordinator->Specialist agent runs verified |
| Strict Provider Handling (`Mistral` 402 / `Gemini` 503 / `Claude` Planned) | Implemented | Tested | Partially implemented | Engine truthfully returns `PROVIDER_UNAVAILABLE`; Mistral & Gemini external accounts need funded credits/upstream uptime |
| Cloudflare Workers AI Runtime Call | Partially implemented | Not implemented | Partially implemented | Catalog entry listed, live Workers AI env binding not attached on Staging free Worker |
| Assessment Anti-Gaming Rubric (8 Dimensions) | Implemented | Tested | Passed | Empty (`null`), Gibberish (`<=35`), Broken Cycle (`FAILED`), Partial vs. Improved separated |
| FORK 2.0 Equal-Model Comparison | Implemented | Tested | Passed | `IMPROVEMENT`, `REGRESSION`, `NO_MATERIAL_CHANGE`, `INCONCLUSIVE`, `INSUFFICIENT_EVIDENCE` verified |
| BOUNDARY 2-Layer Security & Anti-Replay | Implemented | Tested | Passed | Immutable clinical/auto-hire/SSRF/injection blocks + single-use SHA-256 HitL + overblock penalty |
| Beginner Onboarding & Learning Worked Example | Implemented | Tested | Passed | Dismissible 4-step strip + `GUIDED_LEARNING`-only `Load Worked Example` verified in Chrome |
| Mobile (`390x844`) Tap/Keyboard Node Wiring | Implemented | Tested | Passed | Inspector `Connections` editor adds/removes edges without dragging; `0px` horizontal overflow |
| Partner Studio + External Webhook E2E | Implemented | Tested | Passed | Signed HMAC-SHA256 `workforce.completed` delivered `HTTP 200` to `postman-echo.com` |
| Existing Veyrai Platform Regression Safety | Implemented | Tested | Passed | 11 regression suites + 7 live Staging routes verified; `/edgeInterviews.ts` label fixed |
| Production Deployment & Live DB Migration | Not implemented | Tested (dry gate) | Not implemented | Intentionally held: Production flags `false`, `core_secondary` untouched pending Founder sign-off |

---

## 9. Founder Staging Testing Guide & Limitations

### Staging URL & Test Account Instructions
1. **Staging URL**: `https://veyra-staging.soultech351.workers.dev/workforce-studio`
2. **Sign-In**: Open `https://veyra-staging.soultech351.workers.dev/login` and sign in using Email OTP (or Google OAuth on Staging) to create an authenticated session cookie.
3. **Recommended Manual Verification Flow**:
   - Switch **Assessment Mode** to `Guided Learning (All Cases Visible)` and click **Load Worked Example**.
   - Open **AI Interaction Lab**, select `Groq — GPT-OSS 120B (Approved Free Tier)`, change the prompt text, click **Run Prompt Verification**, and verify `REAL_MODEL · Groq/openai/gpt-oss-120b`. Switch to `Anthropic Claude [PLANNED]` and confirm honest `PROVIDER_UNAVAILABLE`.
   - Return to **AI Workforce Lab**, click **Run Simulation**, open **HitL Approvals** dock tab to approve the `>$50` payout gate, inspect **Digital Workplace** & **FORK 2.0 Diff**, then click **Submit** and **View Report**.
   - Shrink browser to mobile width (`390px`), switch to **Outline** view -> select any node -> open **Inspector** tab -> test **Connections (Tap / Keyboard Wiring)**.

### Honest Remaining Limitations & Production Readiness Recommendations
1. **External LLM Free-Tier Availability**: Mistral (`HTTP 402`) and Gemini (`HTTP 503` during live probe) require active upstream quota/stability; `Groq` and `OpenRouter Free` are operational today, and `Deterministic Policy Simulator` always remains `$0` backup.
2. **Concurrency Scale Boundary**: Staging verified `8x` parallel simulation bursts cleanly; production workloads exceeding `50+` simultaneous LLM-backed multi-agent runs should throttle `preferRealModel` via rate limits to avoid upstream free-tier rate errors and stay comfortably inside Cloudflare Workers Free 10 ms CPU budgets.
3. **Production Activation Sequence (Requires Explicit Founder Approval)**:
   - Run `prisma/migrations/20270102_veyrai_workforce_studio/migration.sql` (strictly additive) on `core_secondary` (`ep-plain-resonance-bnfwnmcw`) via Neon SQL Editor, keeping `rollback_nondestructive.sql` ready.
   - Merge `feat/ai-workforce-studio` -> `main`, flip desired flags incrementally in top-level `wrangler.jsonc` `"vars"`, and deploy Production.
