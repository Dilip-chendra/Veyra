# Veyrai AI Workforce Studio — Architecture, Implementation & Staging Verification Dossier

> **Branch**: `feat/ai-workforce-studio`  
> **Staging Deployment**: `https://veyra-staging.soultech351.workers.dev` (Worker Version ID `cf57e827-29a3-4fd5-be30-060ceb2dd125`)  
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
  - Staging (`env.staging.vars`): `aiWorkforceStudio: true`, `workforceVisualExecution: true`, `workforceBoundary: true`, `workforceForkV2: true`, `workforceRealModelExecution: false`, `workforcePartnerAccess: true`.
  - Production top-level `vars` (`veyrai.world`): unchanged (new flags default `false`).

---

## 7. Verification Results, Bundle Sizes & Staging Measurements

### Unit & Regression Test Suites (`npx tsc --noEmit` + 12 Suites)
- `npx tsc --noEmit`: 0 errors.
- Executed across `phase_workforce_studio_complete.test.mjs` + all 11 existing suites (`phase_workspace_intelligence_bridge.test.mjs`, `phase_context_grounding_and_report.test.mjs`, `interview_round_switching.test.mjs`, `adaptive_ai_interview.test.mjs`, `recall_shift_fork_and_adversarial.test.mjs`, `phase1_text_mode_integrity_hardening.test.mjs`, `phase2_shared_integrity_engine.test.mjs`, `phase8_complete_intelligence.test.mjs`, `final_release_closure.test.mjs`, `evaluation_accuracy_and_evidence_gate.test.mjs`, `voice_interview_overhaul_regression.test.mjs`).

### Cloudflare Build & Bundle Footprint
- `/workforce-studio`: `121 kB` route chunk, `230 kB` First Load JS.
- `/workforce-studio/runs/[id]/replay`: `4 kB`, `111 kB` First Load JS.
- `/interviews/[id]/live`: `177 B`, `186 kB` First Load JS (Workforce Studio loaded dynamically only when active).
- `/interviews/[id]/replay`: `3.92 kB`, `111 kB` First Load JS.
- `.open-next/worker.js`: `2,623` bytes; `handler.mjs`: `30,099,381` bytes; `edge-api.mjs`: `2,968,853` bytes; Total Wrangler upload: `44,309.17 KiB` uncompressed / `7,985.19 KiB` gzip.

### Live Staging API, Security & Chrome Verification (`veyra-staging` `cf57e827-29a3-4fd5-be30-060ceb2dd125`)
- **Prod isolation**: `GET https://veyrai.world/api/workforce/studio` returned `404` (untouched).
- **Hidden test isolation**: `GET /api/workforce/studio` returned `200` (`12` scenarios) with `hiddenCases === undefined`.
- **Cross-user access control**: Peer user received HTTP `403` attempting to read Owner's run or approve Owner's HitL request.
- **Anti-replay approval**: Owner HitL approval transitioned `$145` pause (`WAITING_FOR_APPROVAL`) -> `COMPLETED` with `refundLedger` updated; replay of same approval returned `409`.
- **FORK 2.0**: Baseline AI (`1/5`, BOUNDARY `54/100`) vs. Human-configured workflow (`5/5`, BOUNDARY `90/100`) -> verdict `IMPROVEMENT`.
- **Latency (Staging Worker -> Neon HTTP)**: `/api/workforce/interact`: `590 ms`; `/workflows`: `656 ms`; `/runs`: `866 ms`; `/approvals/[id]`: `759 ms`; `/fork`: `999 ms`; `/submit`: `788 ms` (`overallScore: 94`); `/studio`: `2684 ms` (cold edge start).
- **Chrome Chromium UI (Desktop `1366x840` & Mobile `390x844`)**: `5/5` starter `@xyflow/react` nodes visibly rendered inside `.react-flow__node`, `desktopOverflowPx: 0`, `mobileOverflowPx: 0`, `consoleErrorsCount: 0`, `pageErrorsCount: 0`. Synthesized `@example.test` records cleaned from `staging_core` after run.

---

## 8. Honest Remaining Limitations & Disclosure

1. **Deterministic Simulation vs. Open-Ended Real LLM Inference**: With `workforceRealModelExecution: false` and `allowExternalInference: false` (Founder AI Control Policy), open-ended natural-language Interaction Lab evaluations run deterministic structural checks rather than live multi-provider LLM completions and are explicitly labeled `DETERMINISTIC_SIMULATION`.
2. **Partner Studio Workforce Launch UI**: Partner Assessment creation (`AI_WORKFORCE_STUDIO` mode) maps cleanly to `FORK` + `HUMAN_AI_COLLABORATION` in `edgePartnerStudio.ts`, and Partner REST endpoints (`/api/partner/v1/workforce/*`) are deployed, though end-to-end live webhook delivery for `workforce.completed` from an external partner webhook consumer was not exercised with a live external URL in Staging.
3. **Production Deployment Pending**: `migration.sql` has NOT been executed against `core_secondary`, no PR has been opened or merged to `main`, and Production Workers remain unmodified.
