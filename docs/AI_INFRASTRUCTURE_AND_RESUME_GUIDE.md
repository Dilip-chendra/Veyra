# Veyrai AI Ecosystem Policy & Resume Intelligence Architecture

## 1. Permanent AI Ecosystem Branding Policy
- **Frontend Preservation Mandate**: ALL 9 AI ecosystem brand assets (`Cartesia`, `OpenAI GPT`, `Anthropic Claude`, `Google Gemini`, `Qwen`, `Mistral AI`, `Sarvam AI`, `DeepSeek`, `Moonshot Kimi`) in `src/lib/ai/providerRegistry.ts` MUST remain permanently preserved in UI surfaces (Hero Orbit, Login, Signup, Dashboard, Footer, Technology Ecosystem panels) — never deleted because a provider is temporarily disabled.
- **Architectural Separation**:
  1. `src/lib/ai/providerRegistry.ts` — Frontend ecosystem branding & roadmap showcase catalog.
  2. `src/lib/ai/cartesiaAIGateway.ts` — Authoritative backend runtime policy gate (`CARTESIA_VERIFIED_MODELS`, `authorizeExternalLlmExecution`, `selectCartesiaVoiceModel`).
  3. `src/lib/ai/modelRegistry.ts` — Truthful feature-to-engine classification matrix (`CARTESIA_SPEECH`, `CARTESIA_MANAGED_AGENT_REASONING`, `DETERMINISTIC_COMPUTATION`, `EXTERNAL_REASONING_LLM`).
  4. `AIPolicyConfig` + `AIExecutionTrace` — Runtime activation switches & per-call audit log.

## 2. Live Verified Cartesia Protocol Findings (`API 2026-08-14`)
- **Verified Account Models (`GET /v1/agents/models`)**: 14 total across OpenAI (`gpt-5.4-mini`, `gpt-5.4`, `gpt-5.5`, `gpt-5.6-luna`, `gpt-4.1`, `gpt-4.1-mini`), Anthropic (`claude-sonnet-5` fixed_temp=1, `claude-haiku-4.5`, `claude-sonnet-4.6`, `claude-haiku-5.5` fixed_temp=1), and Google (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`).
- **Session vs Agent Model Configuration Rule**:
  - `POST /v1/agents/websocket/{agentId}/sessions` returns HTTP `200` with `{ call_id, url, token, expires_at }` when given `config_overrides: { instructions, initial_message, language: { primary: "en" }, audio: { output: { voice_id, speed } } }` and `dynamic_variables`.
  - Per-session `config_overrides.model` / `llm_model` is rejected by Cartesia (`400: Selecting a model for this session is not permitted.`); LLM model selection is persisted at the **Agent level** (`POST /v1/agents` / `PATCH /v1/agents/{agentId}` via `/api/admin/ai-control`).
  - WebSocket `session_create` accepts ONLY `{ type: "session_create", audio: { input_format: "pcm_16000", output_delivery: "speaking_pace" } }` and streams real `session_ready`, `turn_started`, `turn_output_text_delta`, `audio_output`, and `turn_ended`.
- **Post-Call Summary Extraction & Redaction**:
  - Cartesia Managed Agent call transcripts and automatic native `summary` are retrieved from `GET /agents/calls/{callId}` (without `/v1`) and redacted immediately when enabled via `DELETE /agents/calls/{callId}`.
- **Native Text-Only Completions Limitation**:
  - Cartesia does NOT offer standalone REST `/v1/chat/completions` or `/v1/text/generate` endpoints (HTTP 404). Text-only ATS resume scoring and deterministic insufficient-evidence gates therefore execute honestly as `DETERMINISTIC_RUBRIC` (`0ms` external LLM overhead, never disguised as `AI_PRIMARY`), while live interactive coaching runs via Cartesia Managed Agents WebSocket.

## 3. Billing & Admin Key Telemetry
- Live Wallet A (Sonic/Ink Speech Credits) & Wallet B (Prepaid Managed Agent Dollars) balances on `/balance` require `CARTESIA_ADMIN_API_KEY` (`play.cartesia.ai/keys/admin`). Without it, `/admin` displays `UNAVAILABLE (Admin Key Needed)` honestly and overages remain disabled.
