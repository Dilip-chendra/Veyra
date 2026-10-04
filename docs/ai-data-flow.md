# Veyra AI — AI Data Flow & Pipeline Architecture

This document describes the end-to-end data pipeline from candidate microphone input to conversational synthesis, intelligent follow-up generation, and final performance scorecard generation.

---

## 1. High-Level AI Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Candidate (Browser)
    participant STT as Deepgram / Cartesia STT
    participant Brain as Interview Brain & Intent Engine
    participant Router as AI Provider Router
    participant LLM as Gemini / Groq / Workers AI
    participant TTS as Cartesia Sonic TTS
    participant DB as Neon / Cloud SQL

    Candidate->>STT: Realtime PCM Audio (WebSocket)
    STT-->>Candidate: Live Transcript Delimited Tokens
    Candidate->>Brain: Final Candidate Utterance
    Brain->>Router: Route Prompt (Job Context + History + Code)
    Router->>LLM: Streaming / Structured Generation
    LLM-->>Router: JSON / Conversational Utterance
    Router-->>Brain: Sanitized Conversational Response
    Brain->>TTS: Stream Clean Spoken Text
    TTS-->>Candidate: High-fidelity Audio Stream (<300ms TTFB)
    Brain->>DB: Persist Turn State, Signals & Telemetry
```

---

## 2. Pipeline Stages

### Stage 1: Realtime Audio Ingestion & Transcription
- **Protocol**: Binary WebSocket stream transmitting 16kHz linear PCM audio chunks.
- **Speech Engine**: Cartesia / Deepgram realtime STT engine with Voice Activity Detection (VAD).
- **Latency**: Interruption threshold $< 400\text{ms}$; interim transcripts delivered within $150\text{ms}$.

### Stage 2: Conversational Understanding & Intent Classification
- Utterances are classified into semantic intents:
  - `ANSWER_COMPLETE`: Candidate finished their technical explanation.
  - `INCOMPLETE_THOUGHT`: Candidate paused mid-sentence.
  - `CLARIFICATION_REQUEST`: Candidate asked for more context or constraints.
  - `OFF_TOPIC`: Digression requiring polite redirection.
- Deep interview memory tracks:
  - Metric verification (challenging unsubstantiated resume metrics).
  - Collective vs. individual ownership ("we did" vs. "I architected").
  - First-principles probing when the candidate indicates uncertainty.

### Stage 3: Multi-Provider Model Routing
The `AIProviderRouter` coordinates multiple frontier and open-source models:

| Provider | Model | Latency Target | Role in Pipeline |
| :--- | :--- | :--- | :--- |
| **Gemini (Google Cloud)** | `gemini-1.5-flash` / `gemini-2.0-flash` | $< 600\text{ms}$ | Primary reasoning, structured rubric extraction & deep follow-up generation. |
| **Groq** | `llama-3.3-70b-versatile` | $< 250\text{ms}$ | Ultra-fast conversational conversational turns & real-time steering. |
| **Cloudflare Workers AI** | `@cf/meta/llama-3.1-8b-instruct` | $< 400\text{ms}$ | Free-quota resilient fallback when other providers encounter rate limits. |

### Stage 4: Anti-Leakage & Utterance Sanitization
- Spoken responses pass through strict sanitization filters:
  - Stripping markdown formatting, code block markers, bullet symbols, and raw JSON wrappers.
  - Suppressing candidate utterance echoes ("How are you doing today" -> prevents mirror loops).
  - Eliminating AI persona leaks ("As an AI language model...").

### Stage 5: Cartesia Sonic Voice Streaming
- Text is tokenized into natural conversational phrases and streamed to Cartesia Sonic via WebSocket.
- Sonic yields ultra-low time-to-first-byte (TTFB) audio with human-like breathing, tone pacing, and conversational cadence.

### Stage 6: Post-Interview Evaluation & Scorecard Synthesis
- Upon interview completion (`/api/interviews/[id]/complete`):
  1. The complete conversational trajectory and code execution attempts are aggregated.
  2. Gemini 1.5 Pro / Flash computes structured performance rubrics across 5 dimensions:
     - Technical Depth & Correctness
     - Architectural & System Design Acumen
     - Communication Clarity & Structure
     - Problem Solving & Adaptability
     - Ownership & Honesty Verification
  3. Actionable remediation plans and personalized learning paths are generated and saved to the database.
