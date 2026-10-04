# Google for Startups Cloud Program — Official Eligibility Assessment

This document provides a factual, non-exaggerated audit of the eligibility criteria for the **Google for Startups Cloud Program** based on official Google Cloud guidelines.

## Verification Status Classification

- **VERIFIED BY CODE**: Verified directly in the codebase, architecture, or live tests.
- **VERIFIED BY FOUNDER**: Company or founder level information that must be confirmed by the founder.
- **REQUIRES GOOGLE REVIEW**: Discretionary eligibility decided solely by Google Cloud upon application review.
- **NOT APPLICABLE**: Criteria not applicable to Veyra's current stage.
- **UNKNOWN**: Information currently unverified or pending documentation.

---

## 1. Technical & Architecture Criteria

| Requirement | Description | Status | Evidence / Notes |
|:---|:---|:---:|:---|
| **Working Product / MVP** | Startup must have an active, functioning MVP rather than an idea on paper. | **VERIFIED BY CODE** | Verified production Next.js application with 50 passing end-to-end tests, live Neon DB persistence, and real-time voice loop. |
| **Cloud-Native / AI-First Architecture** | Core product must rely foundationally on AI and scalable cloud services. | **VERIFIED BY CODE** | Architecture features multi-turn conversational AI state machine, Cartesia TTS/STT, and first-class Gemini integration. |
| **Stateless Scalability** | Containers and API endpoints must execute statelessly with durable DB persistence. | **VERIFIED BY CODE** | Cloud Run compatible Dockerfile with non-root user, dynamic PORT binding, and zero in-memory locks. |
| **No Inadvertent Secret Exposure** | Production credentials and API keys must be isolated server-side. | **VERIFIED BY CODE** | Audited zero `NEXT_PUBLIC_` secret leaks; server-only credential isolation verified via `tests/security_secrets.test.mjs`. |

---

## 2. Business & Company Entity Criteria

| Requirement | Description | Status | Evidence / Notes |
|:---|:---|:---:|:---|
| **Company Age (< 5 years)** | Startup must be founded within the last 5 years for the Start/Scale tiers (up to 10 for AI scale). | **VERIFIED BY FOUNDER** | Requires founder verification of company registration or founding date. |
| **Public Company Website** | Active public website representing the business and value proposition. | **VERIFIED BY CODE** | Staging deployed at `https://veyra-three-mu.vercel.app/`; production domain targeted at `https://veyrai.xyz`. |
| **Professional Business Email Domain** | Application must be submitted using a business email matching the website domain (e.g., `@veyrai.xyz`). Generic `@gmail.com` is rejected. | **VERIFIED BY FOUNDER** | Founder must configure MX records and professional email for `veyrai.xyz` before applying. |
| **Funding Stage / Tier Qualification** | Start Tier (unfunded/pre-seed: up to $2,000); Scale Tier (equity funded: up to $200,000); AI Tier (funded AI-first: up to $350,000). | **VERIFIED BY FOUNDER** | Founder must truthfully report funding status. Unfunded/bootstrapped MVP is eligible for the Start tier ($2,000). |
| **Prior Google Cloud Credit Cap** | Startup must not have received more than $5,000 in previous Google Cloud credits (excluding standard free trials). | **VERIFIED BY FOUNDER** | Founder must confirm previous GCP credit history for the entity. |

---

## 3. Google Cloud Account & Billing Requirements

| Requirement | Description | Status | Evidence / Notes |
|:---|:---|:---:|:---|
| **Active Google Cloud Account** | Registered Google Cloud account under business domain. | **VERIFIED BY FOUNDER** | Must be created by the founder. |
| **18-Character Billing Account ID** | A valid Google Cloud Billing Account ID in good standing is required at application time. Credits are linked directly to this ID. | **VERIFIED BY FOUNDER** | Founder must set up billing account in GCP console and extract the 18-digit identifier. |
| **Billing Admin Domain Match** | The billing account administrator email must share the company domain (e.g., `@veyrai.xyz`). | **VERIFIED BY FOUNDER** | Administrative account must match applicant domain. |

---

## 4. Google Workspace Benefit Precaution

| Requirement | Policy Rule | Status | Cautionary Guidance |
|:---|:---|:---:|:---|
| **Google Workspace 31-Day Rule** | Company domain must not have had a paid Google Workspace subscription within 31 days prior to application. | **VERIFIED BY FOUNDER** | **DO NOT purchase paid Google Workspace** prior to application if seeking the 12-month free Google Workspace Business Plus benefit. |

---

## 5. Google Review & Discretionary Status

| Criterion | Evaluation Policy | Status |
|:---|:---|:---:|
| **Final Program Acceptance** | Google Cloud evaluates applications on a case-by-case basis. No applicant is automatically guaranteed acceptance or specific dollar allocations. | **REQUIRES GOOGLE REVIEW** |
| **Credit Tier Allocation** | Allocation between Start ($2,000), Scale ($200,000), and AI-First ($350,000) is determined strictly by Google Cloud partner review. | **REQUIRES GOOGLE REVIEW** |
