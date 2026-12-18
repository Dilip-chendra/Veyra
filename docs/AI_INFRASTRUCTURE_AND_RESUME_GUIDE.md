# Veyrai AI Infrastructure & Resume Intelligence Architecture

## 1. Cartesia-First AI Policy
- **Central Policy Gateway**: `src/lib/ai/cartesiaAIGateway.ts` (`CARTESIA_API_VERSION = "2026-08-14"`).
- **Verified Live Cartesia Managed Models (14 total via `/v1/agents/models`)**:
  - OpenAI: `gpt-5.4-mini`, `gpt-5.4`, `gpt-5.5`, `gpt-5.6-luna`, `gpt-4.1`, `gpt-4.1-mini`
  - Anthropic: `claude-sonnet-5` (fixed temp `1`), `claude-haiku-4.5`, `claude-sonnet-4.6`, `claude-haiku-5.5` (fixed temp `1`)
  - Google: `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`
- **External LLM Fallback Lockdown**:
  - Direct/unproxied external text providers (`Groq`, direct `Gemini`, `OpenRouter`, `Mistral`, `Cloudflare Workers AI`) are blocked by default (`allowExternalInference = false` in `AIPolicyConfig` and `authorizeExternalLlmExecution`).
  - Blocked attempts throw `CartesiaPolicyBlockedError` (`EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY`) and log into `AIExecutionTrace`.
  - Override / emergency kill-switch controls are restricted exclusively to Founder accounts via `/admin` (`FounderAiControlPanel` -> `/api/admin/ai-control`).
- **Two-Wallet Accounting Honesty**:
  - Cartesia Wallet A (Speech Credits: Sonic-3.6 / Ink-2) and Wallet B (Managed Agents USD) require `CARTESIA_ADMIN_API_KEY` for live `/balance` telemetry; when absent, UI explicitly reports `UNAVAILABLE (CARTESIA_ADMIN_API_KEY required)`.

## 2. Live Interview Voice & Evaluation Pipeline
- **Managed Agent Lifecycle**: `VoiceController.tsx` isolates the initial WebSocket probe (`probeInFlightRef`) from `transportMode` state transitions so connecting `probing -> managed_agent` never triggers unmount teardown.
- **Mute Isolation**: `useCartesiaSTT.ts` gates `processor.onaudioprocess` on `isMicActiveRef.current`, sending zero PCM audio while muted.
- **Deterministic InterviewBrain Client Tools**: `InterviewBrainAgentBridge.ts` runs deterministically without calling hidden external LLMs during `evaluate_turn`, allowing Cartesia Managed Agent LLMs to generate natural spoken follow-ups.
- **Evaluation Source Integrity**: `EvidenceSufficiencyGate` records `evaluationSource: "DETERMINISTIC_RUBRIC"` (never `"AI_PRIMARY"`), and `EvaluationService.evaluateDimensionRuleBased` uses granular multi-signal keyword/quote/depth scoring instead of flat `3.5/5 = 70` buckets.

## 3. Veyrai Resume Intelligence Workspace (`/resume-intelligence`)
- **Modules**:
  - `src/lib/resume/documentParser.ts` — PDF/DOCX/TXT/paste extraction + Prompt-Injection Firewall (`sanitizeResumeForPromptInjection`)
  - `src/lib/resume/intelligenceEngine.ts` — 6-dimension weighted deterministic ATS engine (`GENERAL`, 20 `TARGET_ROLE` profiles, `MULTI_JD` comparison), non-fabricating bullet rewrite coach (`[ADD REAL METRIC]`), and 7/30/90-day roadmap
  - `src/lib/resume/resumeExporter.ts` — pure Web/Edge binary `%PDF-1.4` and OOXML `.docx` ZIP + `.txt` + `.json` exporters across `EXECUTIVE_GOLD`, `MINIMAL_ATS`, and `TECHNICAL_ENGINEERING` templates
  - `src/cloudflare/edgeResumeIntelligence.ts` — Edge SQL handlers & **Talk to Your Resume** Cartesia Managed Agent session provisioning with explicit consent (`consentAccepted: true`) and call recording redaction (`DELETE /v1/agents/calls/{callId}`)
- **Multi-Tenant & Partner Ecosystem**:
  - `RESUME_INTELLIGENCE` feature flag in `tenantAccessService.ts` + cohort readiness analytics (`/api/org/resume-analytics`)
  - Reusable SHA-256 Partner API Keys (`/api/org/partner-keys` + `/api/partner/v1/resume-analyze` + `/api/partner/v1/usage`)
