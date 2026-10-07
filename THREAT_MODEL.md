# Veyra AI — Threat Model & Security Architecture

**Author:** Veyra Engineering Security Team  
**Date:** October 7, 2026  
**Scope:** Veyra AI Autonomous Interview Platform, Realtime Voice Stack, Identity Engine & AI Compute Infrastructure  

---

## 1. Threat Actors & Attacker Profiles

| Attacker Profile | Motivation | Capabilities & Tools | Target Assets |
| :--- | :--- | :--- | :--- |
| **Quota Farmer / Freemium Abuser** | Free interview coaching, zero-cost resume screening | Disposable email generators, Gmail dot/alias automation, virtual VoIP numbers | Free interview entitlements, promo codes, referral rewards |
| **Compute / API Scraper** | Steal AI voice synthesis or code execution sandbox | Custom Puppeteer/Playwright scripts, curl/Postman loops | Cartesia STT/TTS tokens, Piston code engine, Groq/Gemini LLM inference |
| **Malicious Competitor** | Reverse engineer interview rubrics, denial-of-wallet | Distributed residential proxies, prompt injection | Interview rubrics, candidate intelligence reports, API rate exhaustion |
| **Account Hijacker / Credential Stuffer** | Access candidate resumes, GitHub repos, interview transcripts | Leaked credential combo-lists, automated credential stuffing tools | User accounts, candidate profiles, active sessions |
| **Malicious Candidate / IDOR Exploiter** | Access other candidates' interview scores & confidential reports | Burp Suite, parameter tampering | `/api/interviews/[id]/report`, `/api/resumes/upload` |

---

## 2. STRIDE Threat Analysis & Applied Mitigations

```mermaid
flowchart TD
    Client["Client / Untrusted Browser"] -->|TLS 1.3 HTTPS| Edge["Veyra Next.js API Routes"]
    Edge -->|Verify Auth & Rate Limit| Services["Security Services (Identity / Risk / RateLimit)"]
    Services -->|State & Ledger Mutations| DB[("Neon PostgreSQL")]
    Edge -->|Scoped Ephemeral Token| Cartesia["Cartesia Voice AI (STT / TTS)"]
    Edge -->|Sanitized Execution| Piston["Piston Code Execution Sandbox"]
    Edge -->|Scoped Prompts| LLM["Groq / Gemini LLM Providers"]
```

### 2.1 Spoofing (Identity Impersonation)
- **Threat 1.1:** Attacker creates 50 Gmail accounts to bypass the 3 free interview session cap.
  - *Mitigation:* Phone number identity binding. Accounts cannot claim free entitlements until verifying an E.164 phone number. The database enforces a strict `1 Phone = 1 Free Entitlement` invariant via `VerifiedPhone`. Subsequent accounts receive 0 free credits and enter `RESTRICTED` status.
- **Threat 1.2:** Attacker signs up with disposable domains (`tempmail.com`, `mailinator.com`).
  - *Mitigation:* `IdentityService.isDisposableEmail` evaluates registrations against known disposable provider lists and rejects them with a 400 Bad Request error.
- **Threat 1.3:** Attacker uses multiple Google OAuth logins to reset free quotas.
  - *Mitigation:* Google OAuth signups are initialized with 0 free credits until an independent phone number is submitted and verified.

### 2.2 Tampering (Data Modification)
- **Threat 2.1:** Attacker modifies client-side LocalStorage or cookies to claim remaining free sessions.
  - *Mitigation:* Server-authoritative architecture. Entitlements are tracked exclusively in the database `InterviewEntitlement` and immutable `InterviewEntitlementEvent` ledgers.
- **Threat 2.2:** Concurrent race condition to consume 1 credit across 3 simultaneous interview sessions.
  - *Mitigation:* Interactive Prisma database transactions (`SELECT FOR UPDATE`) atomically transition credit status (`AVAILABLE` -> `RESERVED`), guaranteeing only 1 credit is consumed.

### 2.3 Repudiation (Denial of Actions)
- **Threat 3.1:** Abuser claims credits were lost due to system glitch or denies abusing promotions.
  - *Mitigation:* All balance adjustments, promo redemptions, and referral payouts write immutable event records to `InterviewEntitlementEvent` and `AbuseEvent` tables with timestamps, IP addresses, and user-agent metadata.

### 2.4 Information Disclosure (Data Leakage)
- **Threat 4.1:** Primary Cartesia API key exposed to the client browser for Speech-to-Text streaming.
  - *Mitigation:* Primary keys never leave the server. `/api/cartesia/stt-token` mints ephemeral, scoped, 1-hour access tokens strictly for authenticated sessions tied to active interviews.
- **Threat 4.2:** IDOR attack accessing another candidate's confidential interview feedback.
  - *Mitigation:* `AuthorizationService.assertInterviewAccess` enforces strict tenant ownership checks. Cross-tenant access attempts immediately fail with 403 Forbidden and log an `AbuseEvent`.
- **Threat 4.3:** Candidate enumerating user emails via the password reset endpoint.
  - *Mitigation:* Generic anti-enumeration response on `/api/auth/forgot-password`. Returns the same message regardless of whether the email exists.

### 2.5 Denial of Service (Resource Starvation & Financial Drain)
- **Threat 5.1:** Bot spamming `/api/cartesia/tts` to cause exorbitant voice generation bills.
  - *Mitigation:* Durable token-bucket rate limiter (`RateLimitBucket`) caps TTS to 15 requests/minute per IP, and restricts unauthenticated character lengths to 100 characters.
- **Threat 5.2:** Abusive code execution loops targeting `/api/code/execute`.
  - *Mitigation:* Durable rate limit of 10 executions/minute per user with payload execution timeouts.
- **Threat 5.3:** Turn spamming inside an active interview session.
  - *Mitigation:* Capped at 30 turns/minute per interview session in `/api/interviews/[id]/turn`.

### 2.6 Elevation of Privilege
- **Threat 6.1:** Authenticated candidate accessing `/api/admin/metrics` to inspect system stats.
  - *Mitigation:* Strict role check `session.role === 'ADMIN'` returning 403 Forbidden and logging an `UNAUTHORIZED_ADMIN_ACCESS` security event.

---

## 3. DREAD Risk Assessment Matrix

| Threat Scenario | Damage (1-10) | Reproducibility (1-10) | Exploitability (1-10) | Affected Users (1-10) | Discoverability (1-10) | DREAD Score (Avg) | Severity Tier |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Free Quota Farming (Multi-Account) | 9 | 9 | 8 | 10 | 9 | **9.0 / 10** | **CRITICAL (Mitigated)** |
| Cartesia API Key Exposure | 10 | 8 | 8 | 8 | 9 | **8.6 / 10** | **HIGH (Mitigated)** |
| Cross-User Report Scraping (IDOR) | 9 | 7 | 6 | 8 | 7 | **7.4 / 10** | **HIGH (Mitigated)** |
| Promo Code Double-Redemption | 7 | 8 | 7 | 6 | 8 | **7.2 / 10** | **HIGH (Mitigated)** |
| Piston Code Runner Denial-of-Service | 8 | 7 | 6 | 6 | 7 | **6.8 / 10** | **MEDIUM (Mitigated)** |
| Brute-Force Password Reset | 7 | 6 | 5 | 5 | 7 | **6.0 / 10** | **MEDIUM (Mitigated)** |

---

## 4. Security Incident Response & Abuse Triage Runbook

1. **Investigating High-Risk Accounts:**
   Query `IdentityRiskProfile` where `riskLevel IN ('HIGH', 'CRITICAL')` or `riskScore > 60`.
2. **Reviewing Abuse Events:**
   Query `AbuseEvent` grouped by `eventType` to inspect recent attack patterns (e.g. `DUPLICATE_PHONE_REGISTRATION`, `SCRAPING_ATTEMPT`).
3. **Session Revocation Action:**
   Admins or compromised candidates can invoke `SessionSecurityService.revokeAllUserSessions(userId)` to instantly invalidate all active JWT tokens across all devices.
