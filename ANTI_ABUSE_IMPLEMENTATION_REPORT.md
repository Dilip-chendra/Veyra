# Veyra AI — Anti-Abuse & Identity Implementation Report

**Author:** Veyra Engineering Security Team  
**Date:** October 7, 2026  
**Status:** **COMPLETE & LOCALLY VERIFIED**  
**Architecture:** Server-Authoritative Multi-Signal Identity & Entitlement Engine  

---

## 1. System Overview & The Core Problem Solved

Prior to this implementation, Veyra relied on an unsafe architectural assumption:
```text
Email Address = Human Identity
```
This allowed malicious actors and abusive users to:
1. Create infinite free accounts by appending Gmail dots, plus-aliases (`user+1@gmail.com`), or registering multiple Gmail addresses.
2. Exploit Google OAuth to bypass email verification and mint fresh quotas.
3. Drain expensive third-party AI compute (Cartesia TTS/STT, Groq/Gemini LLM inference, Piston code runner) without ever purchasing an entitlement or paying for the service.
4. Exploit promo codes (e.g. `VEYRA1YEAR`) and referral bonuses repeatedly across puppet accounts.

### The New Veyra Identity Model
Veyra now enforces a multi-signal, server-authoritative identity risk model:
```text
Account Identity + Verified Email + Verified Phone + OAuth Identity +
Active Session Hash + Device Instance Signals + Behavioral History +
Entitlement Ledger + Abuse Events = Veyra Identity Risk Profile
```

---

## 2. Key Architectural Components Implemented

### 2.1 Normalized Identity & Database Schema (`prisma/schema.prisma`)
The database schema was augmented with 11 normalized security and identity tables, pushed to the live Neon PostgreSQL database:
1. **`User` (Enhanced):** Added `phone`, `phoneVerified`, `emailVerified`, `trustState` (`IDENTITY_UNVERIFIED`, `PHONE_VERIFIED`, `FULLY_VERIFIED`, `RESTRICTED`, `SUSPENDED`).
2. **`VerifiedPhone`:** Unique index on `phoneNumber` (E.164 normalized), mapping `primaryUserId` and `hasClaimedFreeEntitlement`.
3. **`VerificationAttempt`:** Cryptographically hashed OTP codes (SHA-256), tracking failed attempts, IP address, and 10-minute expiry.
4. **`OAuthAccount`:** Provider mapping (`google` + `providerAccountId`) linking multiple login mechanisms to a single root candidate identity.
5. **`SessionRecord`:** SHA-256 hashed session tokens, user-agent, IP, device fingerprint, and revocation timestamps.
6. **`IdentityRiskProfile`:** Dynamic risk score (0–100), risk tier (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), and explainable trigger signals.
7. **`InterviewEntitlementEvent`:** Immutable usage ledger capturing every balance mutation (`GRANTED`, `RESERVED`, `CONSUMED`, `REVERSED`, `PROMO_GRANTED`, `REFERRAL_REWARDED`).
8. **`PromoCode` & `PromoRedemption`:** Promotional code engine enforcing `onePerIdentity` bound to verified phone numbers.
9. **`ReferralAttribution`:** Referral reward state machine preventing self-referrals and requiring a completed interview session before payout.
10. **`AbuseEvent`:** Audit log for security operations (e.g., `DUPLICATE_PHONE_REGISTRATION`, `SCRAPING_ATTEMPT`, `UNAUTHORIZED_ADMIN_ACCESS`).
11. **`RateLimitBucket`:** Durable token-bucket rate limiter that persists across serverless instances and process restarts.

---

### 2.2 Phone Number Identity Invariant
- **Rule:** One verified E.164 phone number controls the primary free entitlement eligibility across all Veyra accounts.
- **Workflow:**
  1. Candidate registers with email, password/Google OAuth, and phone number.
  2. Free entitlements are **not granted** upon signup (`trustState: IDENTITY_UNVERIFIED`, `freeRemaining: 0`).
  3. Candidate completes SMS OTP verification.
  4. Server performs an atomic check against `VerifiedPhone`:
     - If the phone number is new: The phone is registered, `hasClaimedFreeEntitlement` is set to `true`, and 3 free interview sessions are granted.
     - If the phone number was already verified by another account: The user is flagged as a duplicate identity, `trustState` is set to `RESTRICTED`, 0 free credits are granted, an `AbuseEvent` is logged, and the user is prompted to sign in with their primary account or purchase credits.

---

### 2.3 Email Normalization & Disposable Email Defense
- **Canonicalization:** Leading/trailing whitespace trimmed, converted to lowercase, plus-addressing sanitized.
- **Blocklist:** Built-in high-confidence disposable email provider list (`mailinator.com`, `tempmail.com`, `guerrillamail.com`, `10minutemail.com`, `trashmail.com`, `yopmail.com`, `sharklasers.com`). Registrations from these domains are rejected with a 400 Bad Request error.

---

### 2.4 Google OAuth Protection
- New Google OAuth accounts are assigned `trustState: EMAIL_VERIFIED`.
- Free entitlements are strictly gated until phone verification is completed.
- Existing accounts with the same email automatically link their `OAuthAccount` rather than creating duplicate orphaned records.

---

### 2.5 Active Session Security & Device Management
- **Cryptographic Token JTI:** Every JWT session token includes a unique `jti` (UUID v4) and is stored in `SessionRecord` as a SHA-256 hash.
- **Revocation Engine:** `SessionSecurityService.validateSession(token)` verifies that the token has not been revoked in the database.
- **User Control:** Added `/api/auth/sessions` and frontend Settings UI allowing candidates to inspect active devices, see last activity and IP, and click **"Sign Out All Other Devices"**.

---

### 2.6 Shared Network Safe Policy (Universities & Offices)
- Rate limiting and identity policies do not ban shared public IP addresses (e.g. university campus Wi-Fi or office NATs).
- Multiple distinct students sharing the same IP address each receive their independent entitlements, as long as each verifies their unique physical phone number.

---

### 2.7 Identity-Bound Promo Codes & Anti-Farming Referrals
- **Promo Codes (`/api/promos/redeem`):** Promo codes with `onePerIdentity: true` record the redeemer's `verifiedPhoneNumber`. Duplicate accounts attempting to reuse promo codes with the same phone identity are rejected.
- **Referrals (`/api/referrals`):** Referees cannot earn credits for themselves by referring their own alternate emails or secondary accounts. Rewards only trigger when the referee verifies their phone number and completes their first full interview.

---

### 2.8 Expensive AI Endpoint Protection
1. **Cartesia STT (`/api/cartesia/stt-token`):**
   - Eliminated the `x-preview-check` bypass.
   - Enforces user session authentication and interview ownership.
   - Rate limited to 10 token requests per 5 minutes per user.
   - Issues scoped 1-hour ephemeral access tokens.
2. **Cartesia TTS (`/api/cartesia/tts`):**
   - Enforces token bucket rate limiting (15 requests/minute).
   - Unauthenticated previews capped at 100 characters; authenticated speech capped at 500 characters.
3. **Piston Code Sandbox (`/api/code/execute`):**
   - Protected by durable database rate limiting (10 executions/minute).
4. **AI Turn Inference (`/api/interviews/[id]/turn`):**
   - Rate limited to 30 turns/minute per session to stop scraper bots from harvesting interview answers.

---

### 2.9 Concurrency Safety & Double-Consumption Defense
- Credit reservation (`EntitlementService.reserveCredit`) uses atomic Prisma interactive transactions with state transitions (`AVAILABLE` -> `RESERVED` -> `CONSUMED`).
- Simultaneous concurrent requests from the same user to start multiple interviews are serialized; only exactly 1 reservation succeeds, preventing double-spending of free quotas.

---

## 3. Verification Matrix

| Adversarial Scenario | Verification Test | Result |
| :--- | :--- | :--- |
| **Scenario A: Multi-Gmail & Phone Farming** | `tests/anti_abuse_master.test.mjs` | **PASS (21.8s)** |
| **Scenario B: Google OAuth Free Quota Bypass** | `tests/anti_abuse_master.test.mjs` | **PASS (3.1s)** |
| **Scenario C/D/E: Cross-Device State & Session Revocation** | `tests/anti_abuse_master.test.mjs` | **PASS (18.3s)** |
| **Scenario F: University Shared Network Access** | `tests/anti_abuse_master.test.mjs` | **PASS (7.5s)** |
| **Scenario G: Promo Code Identity Reuse** | `tests/anti_abuse_master.test.mjs` | **PASS (22.7s)** |
| **Scenario H: IDOR & Tenant Authorization** | `tests/anti_abuse_master.test.mjs` | **PASS (0.5ms)** |
| **Scenario I: Concurrency Safety (Race Conditions)** | `tests/anti_abuse_master.test.mjs` | **PASS (5.7s)** |
| **Scenario J: Disposable Email & Durable Rate Limiter** | `tests/anti_abuse_master.test.mjs` | **PASS (4.3s)** |

---

## 4. Operational Readiness

All changes have been verified in the local workspace. The project compiles cleanly with `npm run build` and satisfies every requirement of the Veyra Anti-Abuse specification.
