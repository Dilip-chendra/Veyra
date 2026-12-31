# VEYRAI — ASSESSMENT INTEGRITY AUDIT & SECURITY THREAT MODEL

**Audit Baseline Commit (`main`):** `e1682aae816f43228de48baada68add3802901fc`  
**Audit Date:** 2026-12-31  
**Context:** Pre-transformation security inspection following Founder-reported unauthorized AI automation (external tool referred to as **Skydive**) completing a Veyrai interview in text mode undetected, evaluated alongside risks from similar tools (**Jarvis**, **Parakeet AI**, browser extensions, DOM injectors, curl/API scripting, desktop overlays, external voice assistants, and second devices).

---

## 1. Existing Integrity Controls Audit (Pre-Hardening Baseline)

### 1.1 Controls That Actually Work End-to-End (Server + Client)
1. **Strict Session Auth & Multi-Tenant Ownership on Edge:** `verifyEdgeSession` (`src/cloudflare/edgeAuth.ts:132-270`) + `canAccessEdgeInterviewStrict` (`src/cloudflare/edgeTenant.ts:1225-1260`) verify active `Organization` and active `OrganizationMember` status across Edge `/live-data`, `/start`, `/turn`, `/round`, `/agent-tool`, `/complete`, `/evaluate`, `/integrity-event`, and `/report-data`.
2. **Round Policy Enforcement (`allowedRounds`, `lockedMode`):** `applyRoundTransitionToBlueprint` (`src/lib/services/interviewRoundService.ts:820-865`) rejects disallowed round jumps server-side (`ROUND_RESTRICTED`, HTTP `403`).
3. **Mid-Interview Persona Switching Blocked:** `/switch-interviewer` unconditionally returns `403 INTERVIEWER_SWITCH_DISABLED` on both Edge and Node.
4. **Hidden Test Case Field Stripping on Read:** `sanitizeCodingProblemForClient` (`src/lib/services/interviewRoundService.ts:175-192`) strips `hiddenTestCases` and `referenceSolutionPython` before sending problems to clients or Cartesia tools.
5. **Verbatim Quote Grounding & Sufficiency Gate:** `EvidenceSufficiencyGate.evaluateSufficiency` (`src/lib/services/evidenceSufficiencyGate.ts:47-208`) prevents emitting synthetic composite scores (`overallScore: null`) on intro-only/empty sessions; quote checks drop ungrounded quotes.
6. **Server-Side Acoustic Echo Check:** `AudioIsolationService.isAcousticEcho` runs server-side on Edge/Node `/turn` and `/complete` to reject transcripts matching AI questions.
7. **Consent Preflight Flags on `/start`:** Rejects `/start` with HTTP `400` if `!identityCertified || !rulesAcknowledged`.

### 1.2 Controls That Only Exist Visually or Are Cosmetically Mocked
1. **"Cryptographic Session Token" Badge (`SecureAssessmentModal.tsx:278-283`):** Hardcodes `"VERIFIED"`. `AssessmentSessionService.signAssessmentToken` / `verifyAssessmentToken` is never called by `/start`, `/turn`, `/complete`, or `LiveRoom.tsx` (which sends a plain `sessionStorage` string `sess_...`).
2. **Client-Side Accommodation Bypass (`SecureAssessmentModal.tsx:407-456`):** Any candidate with camera denied can click *"Accept Approved Accommodation"* to set `cameraState = "ACCOMMODATED"` locally without server policy check or employer review.
3. **"Voice-First Mode" Toggle (`LiveRoom.tsx:775, 2940`):** Only hides the chat textarea visually until the candidate clicks `"Type Answer"` or calls `/turn` directly; server has no `answerMode` or policy gate.
4. **`strictMandatoryOrder` (`interviewRoundService.ts:841-864`):** Checks `state.completedRounds`, but no code ever appends completed rounds into `state.completedRounds`.
5. **Edge Integrity Summary & Telemetry Display (`edgeInterviews.ts:1218-1286, 2562-2564, 2950`):**
   - Edge `/integrity-event` writes `InterviewEvent` rows while **dropping `body.details`** and **never updating `Interview.blueprint.integritySummary`**.
   - Edge `executeEdgeEvaluationJob` only counts `eventType = 'INTEGRITY_FLAG'` (ignoring `INTEGRITY_FULLSCREEN_EXIT`, `INTEGRITY_TAB_HIDDEN`, `INTEGRITY_MONACO_PASTE_*`, `INTEGRITY_PHONE_DETECTED`, etc.) and **never sets `reportData.integrityAudit`**.
   - Result: Production Cloudflare reports display zeroed proctoring metrics unless an employer manually triggers `/adjudicate`.
6. **Code Similarity & Evolution Services:** `CodeSimilarityService` and `CodeEvolutionService` exist with `0` callers in `src/`.
7. **PDF Integrity Export (`pdfReportExporter.ts:463-466`):** Drops paste counts, rapid insertions, camera/phone anomalies, and reviewer adjudications.
8. **Partner Launch Policy Transfer (`/p/[slug]/launch` in `edgePartnerStudio.ts:2316-2353`):** Drops `AssessmentTemplate.proctoringMode` and `policyTier`, causing all partner interviews to revert to default.

### 1.3 Controls Relying Entirely on Client-Side JavaScript (Trivially Bypassable)
1. **DOM Input & Paste Auditing (`LiveRoom.tsx:1095-1137, 1511`, `AiIntegrityAuditor`):** Runs solely in browser React handlers. Programmatic React/DOM value setters (`HTMLTextAreaElement.prototype.value` + `input` event) or chunked synthetic typing extensions bypass `onPaste` completely; server `/turn` never ran `AiIntegrityAuditor` and trusted optional `body.pasteIntegrity`.
2. **Fullscreen, Tab Visibility, Window Blur & `CameraGazeMonitor.tsx`:** All events generated in client JS and voluntarily POSTed to `/integrity-event`. Blocking `/integrity-event` or injecting virtual video suppresses all alerts cleanly. `CameraGazeMonitor` uses an `80x60` RGB skin-pixel threshold heuristic easily triggered/bypassed by lighting changes.
3. **Timer / Pause / `elapsedSeconds` & `durationSeconds`:** Computed client-side (`LiveRoom.tsx:1556`) and trusted by Edge/Node `/turn` and `/complete`; server never checks `startedAt + durationMinutes`.
4. **Code & Whiteboard Draft Summaries (`codeState`, `whiteboardState`):** Client-supplied `testResults`, `passedCount`, and `exitCode` in `/turn` and `/round` `save_draft` are trusted verbatim without checking against `/api/code/execute` server logs.

### 1.4 Unauthorized / Out-of-Sequence API State Manipulation Findings
1. **Skipping `/start` on Edge (`edgeInterviews.ts:1359, 3137, 3384`):** Edge `/turn`, `/round`, `/agent-tool`, and `/complete` only rejected `COMPLETED`, allowing `SCHEDULED`, `ABANDONED`, or `ABORTED` interviews without `/start` or preflight consents.
2. **0-Turn Forged Completion (`edgeInterviews.ts:1861-1894`):** Calling `/create` → `/complete` (with forged `body.clientTranscript` up to 30 candidate turns) → `/evaluate` bypasses `/start` and `/turn` entirely and produces a scored `InterviewReport`.
3. **Replaying Identical `/turn`, `/complete`, and `/evaluate` Calls:** `/turn` lacked idempotency `turnId` and duplicate-replay checks, permitting race/replay duplicate rows. Node `/complete` lacked `status === "COMPLETED"` early return; Node `/evaluate` allowed candidates to pass `?force=true`.
4. **No Question-ID / Sequence Binding Validation:** Server attached answers blindly to `lastQuestion` while ignoring client `questionId`, allowing automated scripts to blindly POST answers without matching active server question prompts.
5. **Unbounded Edge Rate Limits & Missing Endpoints:** Edge `/start`, `/round`, `/complete`, `/evaluate`, `/integrity-event` had zero rate limits; Edge `/create`, `/turn`, `/agent-tool` used isolate-volatile `Map`s and exempted the Founder.
6. **Node Auth/IDOR Parity Bugs:** Node routes used stale JWT-only `canAccessInterview` (missing DB `OrganizationMember`/`Organization.status` checks); Node `/api/code/execute` wrote `CODE_EXECUTED` to arbitrary `body.interviewId` without ownership verification; Node `/resume` lacked `EMPLOYER`/`ADMIN` role check.
7. **Hidden Test Sandbox Co-Location (`codeExecutionService.ts:119-151`):** Hidden test inputs/outputs were concatenated into the same script sent to external sandboxes (`open(__file__).read()` exposure + `__TC_i__` stdout spoofing risk).
8. **Edge Resume Context Bug (`edgeInterviews.ts:584, 626, 697`):** `/create` omitted `"rawText"` from `Resume` SQL query (`resumeExcerpt` always empty) and ignored explicit `resumeId`/`projectId` selection; `/turn` never loaded `CandidateClaim`s.

### 1.5 Root Cause of the Founder's Skydive Text-Mode Bypass
1. Text mode allowed arbitrary client entry (`LiveRoom` `"Type Answer"` or direct API `/turn`) regardless of assessment mode.
2. Automated DOM injection or timed synthetic keystrokes avoided `onPaste` while submitting coherent LLM-authored text.
3. Server `/turn` never computed server-side turn latency (`now - questionIssuedAt`), structural answer anomalies, or duplicate/replay checks, accepted answers without verifying `questionId`/`turnId`, did not load resume claims or trigger dynamic contextual follow-up probes in Edge mode, and dropped `/integrity-event` payloads before scorecard generation.
4. No server mechanism distinguished an unproctored preparation chat from a high-assurance assessment or human-AI collaboration session.

### 1.6 External Assistance That Cannot Be Reliably Observed from a Standard Web Browser
Per honest engineering boundaries, **no browser web application can reliably observe or block**:
- OS-level transparent desktop overlays, native system audio capture, or hardware HDMI splitters running outside browser sandboxes (like native desktop copilots / Skydive / Jarvis / Parakeet overlays).
- Secondary external hardware (phones, tablets, second laptops, smart glasses, off-camera displays, earbuds).
- Off-screen human accomplices speaking answers silently or typing elsewhere.
- Operating system kernel/process lists (prohibited and inaccessible to standard web APIs).

**Design Principle:** Browser telemetry MUST be recorded transparently as *supporting observational signals only*, never falsely marketed as "100% cheat-proof" or used alone to brand candidates "cheaters." True signal reliability comes from **Dynamic Answer Verification** (why/assumptions/trade-offs/counter-constraints), **Practical Execution & Code Modification**, **Whiteboard-to-Explanation Consistency**, and explicit separation of **Independent vs. AI-Collaborative (`FORK`) modes**.

---

## 2. Formal Security Threat Model (STRIDE + Assessment Attack Surface)

| Threat ID | Category | Attack Vector (Skydive / Automated / API) | Mitigation Strategy (Part A + Platform) | Observable Signal vs. Hard Guarantee |
|---|---|---|---|---|
| **T-01** | Spoofing / Workflow Bypass | Skip `/start`, inject `clientTranscript` on `/complete`, replay `/turn` or call `/evaluate` early | Enforce server state machine (`assertSessionActive` + `startedAt` + preflight consents), disable 0-turn forged `clientTranscript` completion, require active `questionId` + single-use `turnId` idempotency token, lock completed/expired sessions | **Hard Server Guarantee** (Edge + Node parity) |
| **T-02** | Automation / Text Injection | Browser overlay / extension (e.g., Skydive) injects LLM answer into text input or fires rapid scripted `/turn` requests | Server-enforced Integrity Modes (`PRACTICE` / `VERIFIED_ASSESSMENT` / `HUMAN_AI_COLLABORATION`), server clock `turnLatencyMs`, server-side structural/velocity audit (`AiIntegrityAuditor`), DB-backed `RateLimitBucket` on all endpoints, **Dynamic Answer Verification** probing assumptions/edge cases/modifications | **Strong Procedural & Behavioral Resistance** (browser automation still partially possible with slow human-paced typing; explicitly reported as unobservable externally) |
| **T-03** | Tampering / Telemetry Suppression | Candidate blocks `/integrity-event` requests, floods benign events to evict flags, or fakes `elapsedSeconds` / `testResults` | Compute `elapsedSeconds` server-side from `startedAt`; append-only SQL `InterviewEvent` storage; aggregate ALL `INTEGRITY_*` event types server-side into `IntegritySummary`; trust server-recorded `/api/code/execute` verdicts rather than client `codeState.testResults` summaries; rate limit `/integrity-event` | **Hard Server Auditability** (blocked `/integrity-event` detected via missing heartbeat expectations in Verified mode) |
| **T-04** | Hidden Test Leakage & Code Replay | Candidate reads appended `hiddenTestCases` inside Python/JS script (`open(__file__)`) or prints `__TC_0__` | Separate user code from server evaluation or sign per-test execution harness hashes with randomized nonces (`__VRY_<nonce>_TC_i__`) and isolate test verification; persist append-only `CodeSnapshot` history & modification probes | **Nonce Hardened (Phase 2)** + **True isolated runner caveat documented** |
| **T-05** | Privilege Escalation & IDOR | Revoked org user with valid JWT calls Node routes; Partner launch binds wrong logged-in user; Node `/code/execute` injects events | Unify strict org/membership checks (`canAccessInterviewStrict`) across Edge & Node; require ownership on `/code/execute`; match `learnerEmail` on `/p/[slug]/launch`; preserve `template.integrityMode` | **Hard Server Guarantee** |
| **T-06** | Whitebox / Diagram Desync | Candidate leaves whiteboard static or submits buzzwords unrelated to diagram | Server-persisted diagram snapshots + deterministic claim-vs-topology contradiction analyzer (`analyzeSystemDesignTopology`) + dynamic mid-session fault/constraint injection | **Strong Verification Signal** |
| **T-07** | Unfair / Biased Enforcement | Penalizing screen readers, disability accommodations, accents, or legitimate AI use in FORK | Separate Technical Capability Score from Integrity Evidence; clear integrity status enums (`No material anomalies observed`, `Limited verification`, `Review required`, `Assessment interrupted`, `Insufficient evidence`, `Confirmed policy violation`); non-punitive accommodation recording | **Fairness & Non-Punitive Invariant** |
