# Veyra AI — Provider Failover Matrix & Resilience Architecture

This document specifies the automated failover hierarchy, circuit-breaker parameters, and graceful degradation paths for all critical infrastructure providers in Veyra AI.

---

## 1. Provider Failover Hierarchy

```mermaid
flowchart TD
    subgraph "AI Reasoning / LLM"
        PrimaryLLM["1. Gemini (Google AI / Vertex AI)"] -->|Error / 429| FallbackLLM["2. Groq (Llama-3.3-70B)"]
        FallbackLLM -->|Error / 429| ResilientLLM["3. Cloudflare Workers AI (Llama-3.1-8B)"]
        ResilientLLM -->|Exhaustion| EmergencyLLM["4. OpenRouter / Static Graceful Turn"]
    end

    subgraph "Voice Synthesis / TTS"
        PrimaryTTS["1. Cartesia Sonic Streaming WebSocket"] -->|Failure / Timeout| FallbackTTS["2. Web Speech API (Browser Synthesis)"]
    end

    subgraph "Speech Recognition / STT"
        PrimarySTT["1. Cartesia / Deepgram Realtime STT"] -->|Disconnect| FallbackSTT["2. Client Web Speech Recognition"]
    end

    subgraph "Relational Storage"
        PrimaryDB["1. Neon Serverless Postgres (Pooled)"] -->|Pool Saturation| DirectDB["2. Neon Direct Connection"]
        DirectDB -->|Outage| CloudSQLDB["3. Cloud SQL Standby Replica"]
    end

    subgraph "Object Storage"
        PrimaryStorage["1. Neon S3 Compatible Bucket"] -->|Failure| TargetStorage["2. Google Cloud Storage (GCS)"]
    end
```

---

## 2. Circuit Breaker Parameters

The `AIProviderRouter` implements a stateful circuit breaker to prevent cascade failures:

- **Failure Threshold**: 2 consecutive network or HTTP $5xx$ errors, or 1 HTTP $429$ Rate Limit response.
- **Circuit State**: Transitions from `CLOSED` (healthy) to `OPEN` (tripped).
- **Cooldown Window**:
  - Rate limit ($429$): 10 seconds cooldown.
  - Server failure ($503$): 15 seconds cooldown.
- **Half-Open Probe**: After the cooldown expires, 1 request is dispatched to probe provider health. If successful, the circuit returns to `CLOSED`.

---

## 3. Graceful User Experience Degradation

When an upstream dependency suffers total unavailability:

1. **Voice synthesis offline**: The browser seamlessly switches to client-side speech synthesis using the HTML5 Web Speech Synthesis API, while displaying a subtle status badge ("Audio running in standard fidelity mode").
2. **Code execution offline**: The candidate's code is validated for syntax errors locally, and the interviewer politely acknowledges: *"The execution environment is currently undergoing maintenance, but let's review your algorithmic logic together verbally."*
3. **AI routing offline**: The system falls back to structured rule-based progression questions extracted from the Job Description competencies.
