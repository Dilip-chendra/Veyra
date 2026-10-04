# Google for Startups Cloud Program — Evidence & Verification Checklist

This document tracks the documentary and technical requirements for the Google for Startups Cloud Program application for Veyra AI.

All items are strictly classified under five verifiable statuses:
- `VERIFIED BY CODE`: Directly demonstrated by automated tests, codebase inspection, or build artifacts.
- `VERIFIED BY FOUNDER`: Self-attested company/legal administrative facts that only the founder can provide.
- `REQUIRES GOOGLE REVIEW`: Program eligibility criteria subject to Google's internal evaluation.
- `NOT APPLICABLE`: Requirements not relevant to current stage.
- `UNKNOWN`: Items pending founder confirmation.

---

## 1. Company & Founder Identity (Phase 28 & 34)

| Attribute | Value / Status | Verification Level | Notes |
| :--- | :--- | :--- | :--- |
| **Product Name** | Veyra AI Human Interviewer | `VERIFIED BY CODE` | Repository & landing page identity. |
| **Public Website Domain** | `https://veyrai.xyz` | `VERIFIED BY FOUNDER` | Staging active at `veyra-three-mu.vercel.app`. |
| **Legal Entity Name** | `NOT_PROVIDED` | `VERIFIED BY FOUNDER` | Founder to provide registered corporate name. |
| **Incorporation Date** | `NOT_PROVIDED` | `VERIFIED BY FOUNDER` | Must be within the last 5-10 years for startup program. |
| **Country of Registration** | `NOT_PROVIDED` | `VERIFIED BY FOUNDER` | Founder to specify jurisdiction. |
| **Tax ID / Registration Number** | `NOT_PROVIDED` | `VERIFIED BY FOUNDER` | Required during Google Cloud Billing registration. |
| **Equity Funding Status** | `NOT_PROVIDED` (Pre-Seed / Unfunded) | `VERIFIED BY FOUNDER` | If pre-funded, qualifies for Start Tier ($2,000 USD). If institutional equity funding verified, qualifies for up to $350k AI Tier. |
| **Institutional VC / Accelerator** | `NOT_PROVIDED` | `VERIFIED BY FOUNDER` | e.g., Y Combinator, Techstars, or affiliated partner fund. |

---

## 2. Google Cloud Account & Domain Governance

| Requirement | Value / Status | Verification Level | Action Required |
| :--- | :--- | :--- | :--- |
| **Google Cloud Billing Account ID** | `NOT_PROVIDED` | `VERIFIED BY FOUNDER` | Founder must create a valid 18-character GCP billing account linked to a payment method. |
| **Billing Admin Email** | `founder@veyrai.xyz` | `VERIFIED BY FOUNDER` | Email domain MUST match company website domain (`@veyrai.xyz`). Free Gmail addresses (`@gmail.com`) are rejected. |
| **Google Workspace Constraint** | No paid Workspace in last 31 days | `VERIFIED BY FOUNDER` | **CRITICAL**: Do NOT purchase paid Google Workspace before application approval to retain Workspace credits benefit. |

---

## 3. Technical MVP & Architecture Proof

| Requirement | Code Verification | Verification Level | Evidence Location |
| :--- | :--- | :--- | :--- |
| **Working MVP Deployed** | Live Next.js Web App | `VERIFIED BY CODE` | `https://veyra-three-mu.vercel.app/` |
| **Realtime Voice Interview Loop** | Cartesia Sonic STT/TTS | `VERIFIED BY CODE` | `tests/zero_cost_production_validation.test.mjs` (All 12 voice turns pass) |
| **First-Class Gemini Integration** | `GeminiProvider` service | `VERIFIED BY CODE` | `src/lib/services/geminiProvider.ts` |
| **Cloud-Agnostic Storage** | Object Storage Abstraction | `VERIFIED BY CODE` | `src/lib/storage/objectStorageProvider.ts` (NeonS3 & GCS) |
| **Containerization Ready** | Multi-stage Dockerfile | `VERIFIED BY CODE` | `Dockerfile`, `next.config.mjs` (standalone output) |
| **Infrastructure as Code** | Cloud Run & Cloud SQL specs | `VERIFIED BY CODE` | `infra/gcp/cloud-run.md`, `infra/gcp/cloud-sql.md` |
| **Zero Secret Leakage** | Automated scan in test suite | `VERIFIED BY CODE` | `tests/security_secrets.test.mjs` (0 client leaks) |
| **Data Isolation & Multi-Tenancy** | Database level scoping | `VERIFIED BY CODE` | `tests/authAndIsolation.test.mjs` |

---

## 4. Program Tier Eligibility Evaluation

| Tier | Credit Benefit | Formal Eligibility Requirement | Veyra Readiness Status |
| :--- | :--- | :--- | :--- |
| **Start Tier** | **$2,000 USD** (valid 2 years) | Early-stage, unfunded to pre-seed, corporate domain email, valid GCP Billing ID. | **ELIGIBLE & APPLICATION READY** (Subject to Founder Billing ID). |
| **Scale Tier** | Up to **$200,000 USD** | Validated institutional equity funding (Seed to Series A) through an approved Google VC/Accelerator partner. | `REQUIRES GOOGLE REVIEW` & Verified Equity Round. |
| **AI-First Tier** | Up to **$350,000 USD** | AI-native product core, institutional funding, heavy compute/Gemini utilization plan. | `REQUIRES GOOGLE REVIEW` & Verified Equity Round. |
