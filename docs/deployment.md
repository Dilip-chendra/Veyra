# Veyra AI — Deployment Guide

This guide covers deployment instructions for both **Vercel** (active production) and **Google Cloud Run** (cloud-native target).

---

## 1. Active Production Deployment: Vercel

Veyra is configured for continuous zero-downtime deployment on Vercel linked to the GitHub repository `Dilip-chendra/Veyra`.

### 1.1 Environment Variables
Configure the following mandatory variables in the Vercel Project Dashboard:

```ini
# Production URLs
NEXT_PUBLIC_APP_URL="https://veyrai.xyz"

# Authentication & Encryption
AUTH_SECRET="<cryptographically_secure_random_64_char_secret>"

# Relational Database
DATABASE_URL="postgresql://neondb_owner:***@ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"

# Voice & AI Providers
CARTESIA_API_KEY="<cartesia_api_key>"
GEMINI_API_KEY="<google_ai_gemini_api_key>"
GEMINI_BILLING_MODE="STRICT_FREE" # Or PROGRAM_CREDITS upon grant approval
GROQ_API_KEY="<groq_api_key>"
CLOUDFLARE_API_TOKEN="<cf_token>"
CLOUDFLARE_ACCOUNT_ID="<cf_account_id>"

# Code Execution Sandbox
PISTON_API_URL="https://emkc.org/api/v2/piston"
```

### 1.2 Build & Deployment Settings
- **Framework Preset**: Next.js
- **Build Command**: `prisma generate && next build`
- **Output Directory**: `.next`
- **Install Command**: `npm install`
- **Node.js Version**: 20.x

---

## 2. Google Cloud Run Deployment (Target)

### 2.1 Prerequisites
1. Google Cloud Project: `veyra-ai-prod`
2. Artifact Registry repository: `projects/veyra-ai-prod/locations/us-central1/repositories/veyra-docker`
3. Google Cloud CLI (`gcloud`) authenticated:
   ```bash
   gcloud auth login
   gcloud config set project veyra-ai-prod
   ```

### 2.2 Container Build via Cloud Build
```bash
gcloud builds submit \
  --tag us-central1-docker.pkg.dev/veyra-ai-prod/veyra-docker/veyra-app:latest \
  --timeout=20m
```

### 2.3 Cloud Run Service Deployment
```bash
gcloud run deploy veyra-production \
  --image us-central1-docker.pkg.dev/veyra-ai-prod/veyra-docker/veyra-app:latest \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 10 \
  --cpu 1 \
  --memory 1Gi \
  --port 8080 \
  --set-env-vars NODE_ENV=production,PORT=8080 \
  --set-secrets DATABASE_URL=DATABASE_URL:latest,AUTH_SECRET=AUTH_SECRET:latest,CARTESIA_API_KEY=CARTESIA_API_KEY:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest
```

### 2.4 Health Check Verification
After deployment, verify system capabilities:
```bash
curl -f https://veyra-production-***.a.run.app/api/health
curl -f https://veyra-production-***.a.run.app/api/system/capabilities
```
Both endpoints must return HTTP 200 with `{ "status": "healthy" }`.
