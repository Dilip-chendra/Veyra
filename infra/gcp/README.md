# Veyra AI — Google Cloud Platform Deployment Foundation

This directory documents the optional, forward-looking Google Cloud Platform (GCP) target architecture for Veyra AI Human Interviewer.

> [!IMPORTANT]
> **Zero Disruption Policy**: The current production deployment runs stably on **Vercel** with **Neon Serverless PostgreSQL** and **Cartesia Sonic Voice Engine**. The resources documented in this directory represent a clean, containerized migration foundation for Google Cloud Run, Cloud SQL, Secret Manager, and Vertex AI/Gemini, designed to be provisioned when transitioning to Google Cloud under program credits.

## Target Google Cloud Service Mapping

| Component | Current Architecture | GCP Target Service | Readiness Status |
|:---|:---|:---|:---:|
| **Application Runtime** | Vercel Serverless (Next.js 15) | Google Cloud Run (Containerized) | **CONTAINER_READY** |
| **Relational Database** | Neon PostgreSQL Serverless | Google Cloud SQL for PostgreSQL 16 | **SCHEMA_PORTABLE** |
| **Object Storage** | S3-Compatible Storage | Google Cloud Storage (GCS) | **PROVIDER_ABSTRACTED** |
| **AI Inference** | Groq / OpenRouter / Gemini | Google Vertex AI / Gemini API | **INTEGRATED & GATED** |
| **Secrets Management** | Vercel Environment Variables | Google Cloud Secret Manager | **SPECIFIED** |
| **Observability** | Vercel Logs / Console | Google Cloud Logging & Monitoring | **STRUCTURED_LOGGING** |
| **Container Registry** | N/A | Google Artifact Registry | **DOCKERFILE_READY** |

## Directory Guide

- [`cloud-run.md`](./cloud-run.md): Container runtime specifications, scaling bounds, port mapping, and deployment commands.
- [`cloud-sql.md`](./cloud-sql.md): Cloud SQL PostgreSQL 16 sizing, connection pooling with Cloud SQL Auth Proxy, and Prisma migration strategy.
- [`secret-manager.md`](./secret-manager.md): Secret schema, access IAM policies, and environment injection into Cloud Run.
- [`artifact-registry.md`](./artifact-registry.md): Docker image builds, multi-stage optimization, and deployment pipelines.
