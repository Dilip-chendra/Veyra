# Veyra AI — Production Architecture Specification

This document defines the production system topology of Veyra AI. Veyra operates under a **Dual-Mode, Cloud-Agnostic Architecture**:
1. **Mode A (Current Live Production)**: Vercel Serverless Edge + Neon Serverless PostgreSQL + Cartesia Sonic + Multi-Model AI Routing.
2. **Mode B (Google Cloud Native Target)**: Google Cloud Run (Containerized Next.js) + Cloud SQL PostgreSQL / Neon + Google Cloud Storage + Secret Manager + Gemini on Vertex AI.

---

## 1. High-Level Dual-Mode Topology

```mermaid
flowchart TB
    User[Candidate Browser / Voice Client]

    subgraph "Mode A: Current Live Production (Active)"
        Vercel[Vercel Edge / Serverless Functions]
        NeonDB[(Neon Serverless PostgreSQL)]
        Cartesia[Cartesia Sonic Realtime Audio]
        GroqCF[Groq & Cloudflare Workers AI]
    end

    subgraph "Mode B: Google Cloud Native Target (Ready)"
        CloudRun[Google Cloud Run Container]
        CloudSQL[(Cloud SQL PostgreSQL)]
        GCS[(Google Cloud Storage)]
        GeminiVertex[Gemini on Vertex AI]
        GSM[Google Secret Manager]
    end

    User -->|Live HTTPS & WSS| Vercel
    Vercel --> NeonDB
    Vercel --> Cartesia
    Vercel --> GroqCF
    Vercel -.->|First-class provider| GeminiVertex

    User -.->|Drop-In Migration Target| CloudRun
    CloudRun --> CloudSQL
    CloudRun --> GCS
    CloudRun --> GeminiVertex
    CloudRun --> GSM
```

---

## 2. Component Specifications

### 2.1 Web & Application Layer
- **Framework**: Next.js 15 (App Router, React 19).
- **Runtime Environment**:
  - *Current*: Node.js 20 on Vercel Serverless Functions.
  - *Target*: Standalone Node.js container on Google Cloud Run (`gcr.io/veyra-ai/veyra-app`).
- **Container Build**: Multi-stage Alpine container (`Dockerfile`), running as unprivileged `nextjs` user on dynamic `PORT 8080`.

### 2.2 Relational Data Persistence
- **Engine**: PostgreSQL 16.
- **ORM / Query Engine**: Prisma ORM with connection pooling.
- **Current Backend**: Neon Serverless Postgres with instant branching and connection pooling (`sslmode=require&channel_binding=require`).
- **Target Backend**: Google Cloud SQL for PostgreSQL with private IP and Cloud SQL Auth Proxy sidecar.

### 2.3 Object Storage Layer
- **Abstraction**: `IObjectStorageProvider` (`src/lib/storage/objectStorageProvider.ts`).
- **Implementations**:
  - `NeonS3StorageProvider`: S3-compatible bucket via AWS SDK v3.
  - `GoogleCloudStorageProvider`: Native Google Cloud Storage bucket via `@google-cloud/storage`.

### 2.4 Voice & AI Inference
- **Speech-to-Text & Text-to-Speech**: Cartesia Sonic low-latency voice pipeline (<300ms TTFB).
- **Core Reasoning & LLM**: Google Gemini (`gemini-1.5-flash`, `gemini-1.5-pro`) with failover to Groq and Cloudflare Workers AI.

---

## 3. Latency & Performance SLA Targets

| Interaction Segment | Target Latency | P95 Ceiling | Architecture Mechanism |
| :--- | :--- | :--- | :--- |
| **Candidate Utterance to Final STT** | $< 350\text{ms}$ | $500\text{ms}$ | Streaming WebSocket with voice activity detection |
| **Conversational Understanding & Intent** | $< 250\text{ms}$ | $450\text{ms}$ | In-memory candidate profile cache & dynamic stage indexing |
| **AI Follow-Up Generation (First Token)** | $< 400\text{ms}$ | $750\text{ms}$ | Low-latency inference (Groq / Gemini Flash) |
| **Sonic TTS Audio Playback (TTFB)** | $< 200\text{ms}$ | $350\text{ms}$ | Streaming audio chunks buffer directly to Web Audio API |
| **Total Voice Turn Turnaround** | $< 1,200\text{ms}$ | $2,000\text{ms}$ | Pipelined concurrent execution |
