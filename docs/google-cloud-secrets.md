# Veyra AI — Google Cloud Secret Management & Security Isolation

This document outlines the security classification, handling policies, and Google Cloud Secret Manager migration plan for Veyra credentials.

## 1. Secret Classification Policy

Every environment variable and credential in Veyra is classified into one of three strict tiers:

```text
┌──────────────────────┬─────────────────────────────────────────────────┬─────────────────────────────────┐
│ Tier                 │ Rules & Restrictions                            │ Examples                        │
├──────────────────────┼─────────────────────────────────────────────────┼─────────────────────────────────┤
│ PUBLIC               │ Bundled into client JS; non-sensitive           │ NEXT_PUBLIC_APP_URL             │
│                      │ Never holds API keys or database strings        │ NEXT_PUBLIC_STRIPE_KEY (if used)│
├──────────────────────┼─────────────────────────────────────────────────┼─────────────────────────────────┤
│ SERVER_ONLY          │ Never exposed to client; backend runtime only   │ DATABASE_URL, AUTH_SECRET       │
│                      │ Never prefixed with NEXT_PUBLIC_                │ PISTON_API_URL                  │
├──────────────────────┼─────────────────────────────────────────────────┼─────────────────────────────────┤
│ SENSITIVE            │ High-privilege external provider keys           │ CARTESIA_API_KEY, GEMINI_API_KEY│
│                      │ Subject to automated rotation & audit logging   │ OPENROUTER_API_KEY              │
└──────────────────────┴─────────────────────────────────────────────────┴─────────────────────────────────┘
```

> [!CAUTION]
> **Zero Public Leakage Guarantee**: Adding `NEXT_PUBLIC_` to any `SERVER_ONLY` or `SENSITIVE` credential exposes it in unminified client-side JavaScript. This is actively guarded against by `tests/security_secrets.test.mjs`.

---

## 2. Google Cloud Secret Manager Catalog

When migrating to Google Cloud, all `SERVER_ONLY` and `SENSITIVE` credentials should be stored in Google Secret Manager.

| Secret Identifier in GCP | Consumer Service | Environment | Rotation Strategy | Owner |
|:---|:---|:---|:---:|:---:|
| `veyra-auth-secret` | Next.js Auth Engine (`src/lib/auth.ts`) | Staging / Production | 90 Days | Security Admin |
| `veyra-database-url` | Prisma Client (`src/lib/db.ts`) | Staging / Production | 180 Days | Database Admin |
| `veyra-cartesia-api-key` | Cartesia TTS/STT Proxies | Staging / Production | On demand / Annually | Product Lead |
| `veyra-gemini-api-key` | `GeminiProvider` (`src/lib/services/geminiProvider.ts`) | Staging / Production | 90 Days | Engineering Lead |
| `veyra-resend-api-key` | Transactional Email Service | Staging / Production | On demand | Operations |

---

## 3. Secret Manager Cloud Run Integration

Secrets are bound directly to Cloud Run revisions at deploy time using IAM least privilege:

```bash
gcloud run deploy veyra \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/veyra-repo/veyra:latest \
  --set-secrets \
    AUTH_SECRET=veyra-auth-secret:latest,\
    DATABASE_URL=veyra-database-url:latest,\
    CARTESIA_API_KEY=veyra-cartesia-api-key:latest,\
    GEMINI_API_KEY=veyra-gemini-api-key:latest
```

This prevents credentials from ever being written to disk, stored in container layers, or exposed in CI/CD build logs.
