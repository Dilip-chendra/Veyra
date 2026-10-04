# Veyra AI — Google Cloud Reference Architecture

This document maps Veyra's current production components to their sensible Google Cloud Platform equivalents, clearly distinguishing between **Current**, **Optional Future**, and **Recommended Migration** stages.

## Architectural Component Mapping

```text
┌─────────────────────────────────┬───────────────────────────────────┬─────────────────────────────────┐
│ System Layer                    │ Current Production                │ Google Cloud Target             │
├─────────────────────────────────┼───────────────────────────────────┼─────────────────────────────────┤
│ Web & API Hosting               │ Vercel Serverless (Next.js 15)    │ Google Cloud Run (Containers)   │
│ Relational Database             │ Neon PostgreSQL Serverless        │ Cloud SQL for PostgreSQL 16     │
│ Object & Resume Storage         │ Neon S3-Compatible Storage        │ Google Cloud Storage (GCS)      │
│ Real-Time Voice Synthesis       │ Cartesia Sonic-3.6 (Server Proxy) │ Cartesia / GCP Vertex Audio     │
│ Conversational AI Intelligence  │ Multi-Provider Router + Gemini    │ Google Vertex AI & Gemini Flash │
│ Secrets Management              │ Vercel Environment Variables      │ Google Secret Manager           │
│ Observability & Logging         │ Vercel Logs / Standard Output     │ Cloud Logging & Cloud Monitoring│
│ Background Processing           │ Synchronous Execution             │ Cloud Tasks & Cloud Run Jobs    │
└─────────────────────────────────┴───────────────────────────────────┴─────────────────────────────────┘
```

---

## 1. Web & API Tier: Cloud Run

- **Status**: `RECOMMENDED MIGRATION` (via containerized Next.js standalone build).
- **Architecture**: Next.js 15 packaged into a multi-stage Alpine Docker container executing on Cloud Run.
- **Benefits**:
  - Request timeouts up to 60 minutes (eliminates serverless execution limits during deep scorecard compiling).
  - Scales to zero instances during idle off-hours, preserving program credits.
  - Native integration with Google Cloud VPC and Cloud SQL Auth Proxy.

---

## 2. Relational Database Tier: Cloud SQL

- **Status**: `OPTIONAL FUTURE` (Current Neon DB is fully functional and zero-cost).
- **Architecture**: Cloud SQL for PostgreSQL 16 with regional high availability, automated daily snapshots, and WAL point-in-time recovery.
- **Migration Strategy**: Zero-downtime replication or logical `pg_dump`/`pg_restore` directly into Cloud SQL. Schema managed via Prisma.

---

## 3. Object & Document Storage: Cloud Storage (GCS)

- **Status**: `RECOMMENDED MIGRATION`.
- **Architecture**: Resumes (PDFs), candidate avatar recordings, and system-design diagram snapshots stored in GCS buckets with fine-grained IAM and pre-signed URLs.
- **Security**: Strict CORS controls, uniform bucket-level access, and 1-hour signed URL expirations.

---

## 4. AI & Inference Tier: Vertex AI / Gemini API

- **Status**: `CURRENT & EXPANDING`.
- **Architecture**: `GeminiProvider` service integrated natively into `AIProviderRouter`.
  - **Fast Turns**: Gemini 2.0 Flash / 1.5 Flash for sub-second conversational responses.
  - **Deep Evaluation**: Gemini Pro for multi-dimensional competency scoring and gap analysis.
- **Governance**: Explicit `STRICT_FREE`, `PROGRAM_CREDITS`, and `NORMAL_PAID` billing modes preventing unauthorized consumption.

---

## 5. Security & Secrets Management: Secret Manager

- **Status**: `RECOMMENDED MIGRATION`.
- **Architecture**: Centralized storage of `DATABASE_URL`, `AUTH_SECRET`, `CARTESIA_API_KEY`, and `GEMINI_API_KEY`.
- **Access**: Injected into Cloud Run containers via direct secret volume mounts or environment binding with `roles/secretmanager.secretAccessor`.

---

## 6. Observability: Cloud Logging & Monitoring

- **Status**: `CURRENT CODE COMPATIBLE`.
- **Architecture**: `StructuredLogger` outputs JSON format traces with `requestId`, `userId`, `interviewId`, `turnId`, `latencyMs`, and `errorCode`, ready for ingestion by Cloud Logging and metric dashboarding.
