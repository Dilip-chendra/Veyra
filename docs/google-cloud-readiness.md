# Veyra AI — Google Cloud Technical Readiness & AI-First Architecture

**Date**: October 2026 (v1.0)  
**Status**: Technical Architecture & Capability Specification  

**Veyra** is an AI-native human technical interviewer platform designed for real-time architectural, coding, and system-design assessments. Rather than utilizing static multiple-choice questions or rigid timer-based linear question scripts, Veyra conducts dynamic, natural spoken technical dialogues that adapt to candidate statements, probe architectural trade-offs, and generate verifiable, evidence-backed evaluation scorecards.

### Verified Core Capabilities
1. **Real-Time Voice Dialogue**: Bi-directional conversational voice interaction with ultra-low latency text-to-speech (Cartesia Sonic-3.6) and speech-to-text processing.
2. **Contextual Conversational Understanding**: Semantic decomposition of candidate utterances, identifying intent, technical depth, architectural claims, and clarification requests.
3. **Adaptive Interview Strategy Engine**: Dynamic multi-stage progression (Intro -> Technical Deep Dive -> Failure Modes & Trade-offs -> Algorithmic Verification -> System Design -> Closing).
4. **Live Coding & System Design Whiteboard**: Monaco code editor with remote sandboxed execution and interactive whiteboard canvas for distributed architecture diagrams.
5. **Evidence-Based Evaluation & Remediation**: Automatically extracts verbatim candidate quotes as evidence, maps competencies, identifies technical gaps, and compiles personalized remediation training plans.

---

## 2. Why Veyra is Foundationally AI-First

Veyra is not an existing CRUD application with a superficial AI chatbot overlay. The entire core runtime is impossible to execute without AI at each stage of the conversational pipeline:

```text
                     CANDIDATE SPOKEN AUDIO
                               │
                               ▼
               REALTIME SPEECH-TO-TEXT (STT)
                               │
                               ▼
              CONVERSATION UNDERSTANDING SERVICE
      (Analyzes intent, depth, trade-offs, evasion, questions)
                               │
                               ▼
                   INTERVIEW STRATEGY ENGINE
         (Decides probe angle, pacing, claim verification)
                               │
                               ▼
              CONVERSATIONAL RESPONSE GENERATOR
            (Gemini 2.0 Flash / AI Provider Router)
                               │
                               ▼
                CARTESIA SONIC TTS AUDIO STREAM
                               │
                               ▼
                     CANDIDATE RESPONDS
```

### Post-Interview Evidence & Synthesis Pipeline

```text
              CHRONOLOGICAL CONVERSATION TURNS
                               │
                               ▼
                   EVALUATION SERVICE ENGINE
        (Quotes extraction, claim verification, gap mapping)
                               │
                               ▼
                 EXECUTIVE EVALUATION REPORT
                               │
                               ▼
                     TRAINING PLAN ENGINE
            (Curated exercises targeting specific gaps)
```

### Technical Reasons AI is Foundational:
1. **Speech-Driven Interaction**: Real-time STT streaming captures natural human discourse, requiring immediate semantic interpretation.
2. **Dynamic Pacing & Counter-Probing**: If a candidate provides a shallow answer, the strategy engine immediately pivots to probe deeper into system boundaries and latency trade-offs rather than moving to an unrelated pre-scripted question.
3. **Automated Evidence Grounding**: The evaluation scorecard relies on exact textual attribution mapped to candidate quotes, preventing recruiter hallucination and subjectivity.

---

## 3. Google Cloud Alignment

Google Cloud Platform and the Gemini model family provide foundational infrastructure advantages for Veyra:
- **Gemini 2.0 Flash / 1.5 Flash**: Sub-second multimodal conversational generation and structured JSON extraction at high throughput.
- **Google Cloud Run**: Containerized, auto-scaling compute that scales to zero during idle periods and bursts instantly during concurrent live interviews.
- **Google Cloud SQL for PostgreSQL**: Managed, highly available database engine with point-in-time recovery for critical candidate interview transcripts.
- **Google Cloud Storage (GCS)**: Secure, signed-URL storage for uploaded resumes, project repositories, and system design whiteboard graph snapshots.
