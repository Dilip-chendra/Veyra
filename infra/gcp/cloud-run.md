# Google Cloud Run — Deployment Specification

## Overview

Veyra is structured as a stateless Next.js 15 application capable of running on **Google Cloud Run** with full container isolation, zero in-memory session persistence, dynamic PORT routing, and graceful SIGTERM handling.

## Runtime Specification

- **Base Image**: `node:22-alpine`
- **User**: Non-root `nextjs:nodejs` (`uid: 1001`, `gid: 1001`)
- **Port**: Dynamically bound via `PORT` environment variable (default: `8080`)
- **Memory**: 1 GiB minimum (2 GiB recommended for peak multi-turn concurrency)
- **CPU**: 1 vCPU (2 vCPU for high-throughput enterprise panels)
- **Concurrency**: 80 requests per container instance
- **Min Instances**: `0` (scales to zero during idle periods to preserve credits)
- **Max Instances**: `10` (governed upper threshold against runaway cost)
- **Execution Timeout**: 300 seconds (accommodates deep evaluation scorecard generation)

## Deployment Command (`gcloud`)

```bash
# 1. Build and push container to Google Artifact Registry
gcloud builds submit \
  --tag us-central1-docker.pkg.dev/$PROJECT_ID/veyra-repo/veyra:latest

# 2. Deploy service to Cloud Run
gcloud run deploy veyra \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/veyra-repo/veyra:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 2Gi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 10 \
  --set-env-vars NODE_ENV=production,NEXT_TELEMETRY_DISABLED=1,NEXT_PUBLIC_APP_URL=https://veyrai.xyz \
  --set-secrets DATABASE_URL=veyra-database-url:latest,AUTH_SECRET=veyra-auth-secret:latest,CARTESIA_API_KEY=veyra-cartesia-api-key:latest,GEMINI_API_KEY=veyra-gemini-api-key:latest
```

## Health Checks & Readiness

Cloud Run probes the root health endpoint:
- **Liveness & Readiness**: `GET /api/health`
- **Realtime Voice Health**: `GET /api/realtime/health`
- **Database Dependency Check**: `GET /api/health/database`
