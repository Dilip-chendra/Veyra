# Veyra AI — Abuse Surface Audit & Threat Vector Inventory

**Date:** October 7, 2026  
**Auditor:** Principal Security & Abuse Prevention Engineering  
**Scope:** Comprehensive Platform Audit (55 API Routes, Client Bundles, Webhooks, Storage, Realtime, Compute)  
**Status:** **ACTIVE AUDIT INVENTORY**

---

## 1. Executive Summary

This document establishes the exhaustive abuse-surface inventory across the entire Veyra AI platform as required by Section 1 of the Advanced Anti-Farming & Disposable Identity Prevention specification.

The core objective is to identify every vector where:
1. An attacker can instantiate or mutate an identity (signups, OAuth, phone changes, password resets).
2. Free value or promotional resources can be claimed or harvested.
3. High-cost third-party AI compute (Cartesia TTS/STT, Groq/Gemini LLM inference, Piston code sandbox) can be drained.
4. Proprietary intellectual property (evaluation blueprints, question banks, rubrics, candidate intelligence) can be scraped.
5. Accounts or identities can be clustered to bypass rate limits and entitlements.

---

## 2. Exhaustive API Route Abuse Surface Inventory

| Route Path | Method | Auth Required | High-Cost Resource / Asset | Potential Abuse Vectors & Attack Vectors |
| :--- | :---: | :---: | :--- | :--- |
| `/api/auth/signup` | POST | No | Account identity creation, email/phone state | Automated mass account creation, disposable email abuse, VoIP numbers, distributed farming loops. |
| `/api/auth/verify-phone` | POST | Yes | Phone verification, Free Quota Granting | OTP brute forcing, disposable virtual phone farming (SMS pumping, temporary VoIP numbers), re-verifying numbers. |
| `/api/auth/verify-email` | POST | Yes | Email verification state | Token enumeration, rapid verification cycling. |
| `/api/auth/login` | POST | No | JWT issuance, session creation | Credential stuffing, brute-force dictionary attacks, account sharing. |
| `/api/auth/oauth/google` | POST | No | OAuth account creation & linking | Cycling Google accounts to create puppet identities and evade phone blocks. |
| `/api/auth/forgot-password` | POST | No | Outbound email delivery, reset tokens | Email enumeration, SMS/email pumping, spamming candidate inboxes. |
| `/api/auth/reset-password` | POST | No | Password mutation | Code brute-forcing, account takeover. |
| `/api/auth/sessions` | GET/DEL | Yes | Session revocation, active devices | Zombie token reuse, session fixation. |
| `/api/auth/delete-data` | POST | Yes | Account deletion & cleanup | Account deletion followed by immediate re-registration with fresh quotas ("churn & reset"). |
| `/api/interviews/create` | POST | Yes | Free/Paid Interview Entitlement, LLM Blueprint | Double-spending race conditions, creating interviews with zero available credits, attaching unauthorized third-party resumes/projects. |
| `/api/interviews/[id]/turn` | POST | Yes | Groq / Gemini LLM inference, adaptive feedback | Automated conversational turn loops, rapid answer submissions, prompt injection via candidate answers, rubric scraping. |
| `/api/interviews/[id]/complete` | POST | Yes | Comprehensive Evaluation Report Generation | Report farming, referral unlock manipulation before full session completes. |
| `/api/interviews/[id]/report-data` | GET | Yes | Full candidate intelligence report, rubrics, metrics | IDOR report scraping, competitor intelligence extraction, bulk enumeration. |
| `/api/cartesia/stt-token` | POST | Yes | Cartesia Ink-2 Speech-to-Text WebSocket token | Token hoarding, using Veyra-subsidized STT for external transcription tasks, unauthorized speech streaming. |
| `/api/cartesia/tts` | POST | Partial | Cartesia Sonic Text-to-Speech audio generation | Unauthenticated audio preview abuse, high-frequency audio synthesis spam, financial denial-of-wallet. |
| `/api/code/execute` | POST | Yes | Piston sandboxed code execution | Fork bombs, memory exhaustion, crypto mining attempts, high-concurrency container saturation. |
| `/api/promos/redeem` | POST | Yes | Free interview entitlements, premium campaigns | Automated promo guessing, multi-account promo redemption (`VEYRA1YEAR`) using virtual phones or distinct Gmail accounts. |
| `/api/referrals` | GET/POST| Yes | Referral reward credits | Self-referral loops, puppet account referral farms, claiming rewards without completing real interviews. |
| `/api/resumes/upload` | POST | Yes | PDF parsing, claim extraction, storage | Upload bomb (massive files), prompt injection inside resume text, storage exhaustion. |
| `/api/github/analyze` | POST | Yes | GitHub API token, repository analysis | Prompt injection in README/code files, scraping competitor repos, triggering unbounded analysis. |
| `/api/jobs/analyze` | POST | Yes | LLM rubric synthesis | Submitting huge arbitrary text prompts to force heavy LLM compute. |
| `/api/gym/submit` | POST | Yes | LLM drill grading, code execution | Rapid drill answer submissions, draining evaluation LLM tokens. |
| `/api/admin/metrics` | GET | Admin | System analytics, financial and user metrics | Broken access control, unauthorized candidate inspection of platform revenue and stats. |
| `/api/payments/create-order` | POST | Yes | Razorpay order creation | Order ID flooding, fake transaction initiation. |
| `/api/webhooks/razorpay` | POST | No | Payment entitlement fulfillment | Signature forgery, replay attacks, duplicate entitlement fulfillment. |

---

## 3. High-Priority Threat Vectors

### Vector A: The Distributed Identity Farming Attack
- **Attacker Goal:** Continuously practice interviews or sell interview preparation services without ever paying Veyra.
- **Method:** 
  1. Attacker obtains batches of virtual/disposable numbers (via Indian/global virtual SMS services) or uses multiple SIMs.
  2. Creates Account A (`user1@gmail.com` + Phone A), finishes 3 free interviews.
  3. Switches browser or clears cookies, creates Account B (`user2@gmail.com` + Phone B), finishes 3 free interviews.
  4. Repeats for 20+ accounts on the same computer or through residential proxies.
- **Vulnerability in Previous Model:** Because the previous invariant was strictly `1 Phone = 1 Account`, accounts with *different* phone numbers were treated as entirely unrelated humans, even when operating from the exact same device and executing identical automated bursts.

### Vector B: Content & Interview Blueprint Scraping
- **Attacker Goal:** Steal Veyra's proprietary interviewer personas, evaluation rubrics, question trees, and scoring algorithms.
- **Method:** Sending rapid automated responses to trigger all follow-up questions across different technical roles, saving complete interview transcripts and rubrics.

### Vector C: Compute & API Denial-of-Wallet
- **Attacker Goal:** Drain Veyra's operational budget by triggering thousands of TTS voice clips or Piston code executions.
- **Method:** Automated scripts hitting `/api/cartesia/tts` or `/api/code/execute` directly, bypassing the UI.

### Vector D: Account Churning via Deletion
- **Attacker Goal:** Evade identity limits by deleting an account and re-registering with the same credentials or device to reset entitlements.

---

## 4. Required Defenses Matrix

| Attack Vector | Required Defense Mechanism | Responsible Component |
| :--- | :--- | :--- |
| Many Accounts with Different Phones | **Identity Cluster Graph** linking accounts by `installationId`, network patterns, payment markers, and behavioral sequence. | `IdentityClusterService` |
| Disposable / Virtual Phone Farming | **Phone Intelligence Provider** scoring carrier line type (VoIP, prepaid, mobile), fraud scores, and abuse reputation. | `PhoneIntelligenceService` |
| Disposable Email Registration | **Email Intelligence Provider** checking MX records, disposable domain lists, and role addresses. | `EmailIntelligenceService` |
| Bot / Automated Headless Signups | **Bot Verification Service** (Turnstile/hCaptcha) validating server-side single-use tokens. | `BotVerificationService` |
| High-Velocity Burst Consumption | **Multi-Window Velocity Engine** tracking 1m/10m/1h/24h actions across user, device, and cluster. | `VelocityService` |
| AI Turn & Voice Compute Scraping | **Resource Access Service** enforcing authentication, ownership, cluster entitlements, and rate limits. | `ResourceAccessService` |
| Double-Consumption Race Conditions | **Atomic Database Transactions** (`SELECT FOR UPDATE`) on credit reservations. | `EntitlementService` |
