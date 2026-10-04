# Google for Startups Cloud Program — Official Eligibility Assessment

**Date of Review**: October 2026  
**Official Sources**:
- Google for Startups Cloud Program: https://cloud.google.com/startup
- Pre-Funded (Start Tier): https://cloud.google.com/startup/pre-funded
- Early-Stage & Funded (Scale Tier): https://cloud.google.com/startup/early-stage
- Official FAQ: https://cloud.google.com/startup/faq
- Onboarding & Eligibility Guide: https://cloud.google.com/startup/onboarding

---

## Strict Verification Taxonomy

As required by rigorous startup audit governance, all criteria are classified under eight discrete statuses:
- **`VERIFIED BY CODE`**: Directly evidenced in the repository source code or architecture.
- **`VERIFIED BY LIVE TEST`**: Confirmed by execution against live deployed endpoints or automated test suites.
- **`VERIFIED BY FOUNDER`**: Company or legal entity information that only the founder can attest.
- **`FOUNDER ACTION REQUIRED`**: Concrete action or setup that must be executed by the founder.
- **`REQUIRES GOOGLE REVIEW`**: Discretionary evaluation decided solely by Google Cloud.
- **`NOT VERIFIED`**: Items where evidence is currently absent.
- **`PLANNED`**: Future architectural components not yet deployed.
- **`NOT APPLICABLE`**: Criteria irrelevant to Veyra's current operational stage.

---

## 1. Technical & Engineering Readiness

| Requirement | Current Google Rule | Veyra Evidence | Status | Owner |
| :--- | :--- | :--- | :--- | :--- |
| **Working Product / MVP** | Must have an active, functioning MVP or software prototype. | 54/54 automated tests pass (`npm test`); live Next.js app deployed at `https://veyra-three-mu.vercel.app/` with live voice turn loop. | **`VERIFIED BY LIVE TEST`** | ENGINEERING |
| **Digital-Native SaaS Product** | Must be a digital technology platform (not an agency, consultancy, or traditional business). | Autonomous AI human technical interviewer SaaS web platform. | **`VERIFIED BY CODE`** | ENGINEERING |
| **AI-First Architecture** | Foundationally relies on AI/ML models for core business value. | Realtime voice STT $\rightarrow$ conversational understanding $\rightarrow$ adaptive interview strategy $\rightarrow$ Gemini/Groq LLM $\rightarrow$ Cartesia Sonic TTS $\rightarrow$ rubric scoring. | **`VERIFIED BY CODE`** | ENGINEERING |
| **Google Cloud Compatibility** | Architecture capable of running on or integrating with Google Cloud. | Standalone Docker container (`Dockerfile`), Cloud Run/Cloud SQL specs (`infra/gcp/`), first-class `GeminiProvider` service (`src/lib/services/geminiProvider.ts`). | **`VERIFIED BY CODE`** | ENGINEERING |
| **Security & Secret Isolation** | API credentials and keys isolated from public clients. | Server-only credential isolation; 0 leaks with `NEXT_PUBLIC_` verified by `tests/security_secrets.test.mjs`. | **`VERIFIED BY CODE`** | ENGINEERING |

---

## 2. Company & Founder Administrative Eligibility

| Requirement | Current Google Rule | Veyra Evidence | Status | Owner |
| :--- | :--- | :--- | :--- | :--- |
| **Company Age** | Founded within the last 5 years (up to 10 for AI scale tier). | `NOT PROVIDED` in repository (corporate establishment records held by founder). | **`FOUNDER VERIFICATION REQUIRED`** | FOUNDER |
| **Funding Status** | Unfunded/bootstrapped eligible for Start Tier ($2,000 USD); Institutional equity (Pre-Seed to Series A) required for Scale ($200k) / AI ($350k). | `NOT PROVIDED` in repository (self-reported bootstrapped/pre-funded status). | **`FOUNDER VERIFICATION REQUIRED`** | FOUNDER |
| **Prior Google Cloud Credits** | Startup entity must not have previously received more than $4,000 in Google Cloud credits. | `NOT PROVIDED` in repository. | **`FOUNDER VERIFICATION REQUIRED`** | FOUNDER |
| **Business Model & High-Growth Plans** | Must have a scalable business model and plans to grow or raise capital. | B2B / B2C hiring intelligence SaaS. | **`FOUNDER VERIFICATION REQUIRED`** | FOUNDER |
| **Business Website** | Must maintain an active public business website. | Staging active at `https://veyra-three-mu.vercel.app/`; target domain `https://veyrai.xyz` DNS is not yet resolving. | **`FOUNDER ACTION REQUIRED`** (Configure DNS for `veyrai.xyz`) | FOUNDER |
| **Business Email & Domain Relationship** | Contact email domain must match the business website domain. | `founder@veyrai.xyz` requires DNS and MX record setup. Generic webmail (`@gmail.com`) is rejected. | **`FOUNDER ACTION REQUIRED`** | FOUNDER |
| **Google Cloud Billing Account** | Must provide a valid 18-character Billing Account ID in good standing. | `NOT PROVIDED` (requires founder to create account in GCP Console). | **`FOUNDER ACTION REQUIRED`** | FOUNDER |

---

## 3. Google Workspace Benefit Constraint

| Policy Item | Official Google Rule | Status | Action Guidance |
| :--- | :--- | :--- | :--- |
| **Workspace 31-Day Restriction** | The business domain must NOT have had an active paid Google Workspace contract within the 31 days prior to application. | **`FOUNDER VERIFICATION REQUIRED`** | **DO NOT purchase paid Google Workspace** prior to application approval if seeking the 12-month free Google Workspace startup benefit. |

---

## 4. Program Tier Potential & Discretionary Status

| Tier Level | Official Credit Range | Formal Requirement | Veyra Program Status |
| :--- | :--- | :--- | :--- |
| **Start Tier** | **$2,000 USD** (2-year validity) | Pre-funded to early-stage technology startup, business website, matching email domain, active GCP billing account. | **Potentially eligible — founder verification required** |
| **Scale Tier** | Up to **$200,000 USD** (Year 1 up to $100k, Year 2 20% match up to $100k) | Verified institutional equity funding (Pre-Seed to Series A) through an approved Google VC/Accelerator partner. | **`REQUIRES GOOGLE REVIEW` & Verified Equity Round** |
| **AI-First Tier** | Up to **$350,000 USD** (Year 1 up to $250k, Year 2 up to $100k) | AI-native product core, verified equity funding round, heavy compute consumption plan. | **`REQUIRES GOOGLE REVIEW` & Verified Equity Round** |

*Note: Final acceptance into any tier and all credit allocations are solely at Google Cloud's discretion upon formal application review.*
