# Google Cloud Secret Manager — Specification & IAM Policy

## Overview

All sensitive credentials in Veyra are categorized as `SERVER_ONLY` or `SENSITIVE` and must never be exposed to the client bundle or committed into source control. On Google Cloud, these are managed via **Secret Manager**.

## Secret Catalog & Consumers

| Secret Name | Consumer | Purpose | Rotation Interval |
|:---|:---|:---|:---:|
| `veyra-auth-secret` | Next.js Auth (`src/lib/auth.ts`) | HS256 JWT session signing (64-char hex) | 90 Days |
| `veyra-database-url` | Prisma Client (`src/lib/db.ts`) | PostgreSQL connection string with SSL | 180 Days |
| `veyra-cartesia-api-key` | Cartesia Voice Service | Realtime TTS audio synthesis & STT proxy | As needed |
| `veyra-gemini-api-key` | Gemini Provider (`src/lib/services/geminiProvider.ts`) | Google AI Studio / Gemini API queries | 90 Days |
| `veyra-resend-api-key` | Transactional Email | Scorecard report delivery | As needed |

## IAM Least Privilege Architecture

The Cloud Run execution service account (`veyra-runner@$PROJECT_ID.iam.gserviceaccount.com`) is granted only the `roles/secretmanager.secretAccessor` role on the specific secrets above.

```bash
# Grant Secret Accessor role to Cloud Run service account
gcloud secrets add-iam-policy-binding veyra-auth-secret \
  --member="serviceAccount:veyra-runner@$PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding veyra-database-url \
  --member="serviceAccount:veyra-runner@$PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```
