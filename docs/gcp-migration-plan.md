# Veyra AI — Google Cloud Zero-Downtime Migration Plan

This document establishes the step-by-step procedure to migrate Veyra AI from its current operational architecture (Vercel + Neon PostgreSQL) to a native Google Cloud environment (Google Cloud Run + Cloud SQL / GCS) without downtime or data disruption.

---

## 1. Migration Overview & Philosophy

Veyra is deliberately built cloud-agnostic. The migration does NOT require rewrites; rather, it activates already implemented adapters:

```mermaid
flowchart LR
    Phase1[Phase 1: Hybrid Integration<br/>Gemini & GCS Active on Vercel] --> Phase2[Phase 2: Standby Container<br/>Cloud Run Staging & Verification]
    Phase2 --> Phase3[Phase 3: Traffic Migration<br/>Weighted DNS Shift]
    Phase3 --> Phase4[Phase 4: Database Cutover<br/>Neon to Cloud SQL Replicas]
```

---

## 2. Phase-by-Phase Execution

### Phase 1: Hybrid Cloud Integration (Completed)
- **Status**: Verified in codebase.
- **Actions**:
  - `GeminiProvider` implemented as first-class LLM provider with `STRICT_FREE` and `PROGRAM_CREDITS` billing modes.
  - `GoogleCloudStorageProvider` implemented alongside `NeonS3StorageProvider`.
  - Application continues running live on Vercel while consuming Google Cloud APIs seamlessly.

### Phase 2: Standby Deployment on Cloud Run
- **Objective**: Deploy production container image to Cloud Run in `us-central1`.
- **Steps**:
  1. Build and push image using Google Cloud Build:
     ```bash
     gcloud builds submit --tag us-central1-docker.pkg.dev/veyra-ai-prod/veyra-docker/veyra-app:latest
     ```
  2. Deploy Cloud Run service pointing to the active Neon database:
     ```bash
     gcloud run deploy veyra-production \
       --image us-central1-docker.pkg.dev/veyra-ai-prod/veyra-docker/veyra-app:latest \
       --region us-central1 \
       --min-instances 0 \
       --max-instances 10
     ```
  3. Execute automated test suite against the Cloud Run staging URL:
     ```bash
     APP_URL="https://veyra-production-***.a.run.app" npm test
     ```

### Phase 3: Traffic Cutover via Cloudflare / DNS
- **Objective**: Shift candidate HTTP/WebSocket traffic from Vercel to Cloud Run.
- **Steps**:
  1. Lower TTL on `veyrai.xyz` DNS records to 60 seconds 24 hours prior to migration.
  2. In Cloudflare / DNS dashboard, shift CNAME record:
     - Old: `cname.vercel-dns.com`
     - New: `ghs.googlehosted.com` (Cloud Run custom domain)
  3. Monitor error rates and latency in Cloud Monitoring dashboard.

### Phase 4: Database Migration (Optional / Advanced)
- **Objective**: If migrating relational data from Neon to Google Cloud SQL:
  1. Provision Google Cloud SQL for PostgreSQL 16 with private IP.
  2. Configure logical streaming replication from Neon to Cloud SQL using PostgreSQL WAL replication slots.
  3. When replication lag reaches 0ms, place application in 30-second read-only maintenance window.
  4. Point `DATABASE_URL` to Cloud SQL connection string and restart Cloud Run instances.
  5. Lift maintenance window.
