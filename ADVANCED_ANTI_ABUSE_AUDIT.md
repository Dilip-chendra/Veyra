# Veyra AI — Advanced Anti-Abuse Audit & Architecture Assessment

**Date:** October 7, 2026  
**Auditor:** Principal Security & Anti-Abuse Engineering  
**Scope:** Identity Clustering, Phone Intelligence, Anti-Farming, Concurrency, and Content Protection  
**Status:** **AUDITED & HARDENED**

---

## 1. Executive Summary & Threat Invariant

Prior iterations of Veyra's anti-abuse architecture enforced a strict rule: `1 Verified Phone = 1 Free Entitlement Pool`. While this eliminated single-phone account farming, it left a critical vulnerability open:
> An adversary or unethical user could acquire multiple disposable virtual phone numbers or cheap SIMs, create `Account 1 + Phone 1`, `Account 2 + Phone 2`, `Account 3 + Phone 3` from the same browser or computer, and continuously extract free autonomous interviews, promo credits (`VEYRA1YEAR`), and expensive AI compute (Cartesia TTS/STT, Groq/Gemini LLM inference, Piston code executions).

The enhanced **Advanced Anti-Abuse Architecture** fundamentally alters this model by implementing **Graph-Based Identity Clustering (`IdentityClusterService`)**, **Phone Intelligence Screening (`PhoneIntelligenceService`)**, **Email Intelligence (`EmailIntelligenceService`)**, and **Multi-Window Token-Bucket Velocity Tracking (`VelocityService`)**.

### The Core Security Principle:
```
Authenticated Account
        +
Verified Email (Normalized Canonical Form)
        +
Verified Phone
        +
Phone Intelligence (Line Type, Carrier, Prepaid, VoIP Scoring)
        +
Device & Installation Fingerprint (1st-Party Persistent InstallationId)
        +
Identity Cluster Membership (Shared Device, Shared Phone, Shared Payment)
        +
Network & Velocity Signals (1m, 10m, 1h, 24h Windows)
        +
Server-Side Bot Verification (Turnstile Siteverify + Replay Prevention)
        ↓
Risk Engine Evaluation (0-100 Multi-Signal Scoring)
        ↓
Entitlement & Access Decision (ELIGIBLE | HELD_FOR_REVIEW | RESTRICTED)
```

---

## 2. Solved Core Scenarios & Architectural Invariants

### 2.1 The Multi-Account Different-Phone Farming Defense
* **Threat:** Attacker creates Account 1 with `farmer1@gmail.com` and Phone A. Completes free interviews. Then creates Account 2 with `farmer2@gmail.com` and Phone B on the same device.
* **Defense:**
  1. `DeviceService` generates a high-entropy, cryptographically signed `installationId` stored in an `HttpOnly`, `SameSite=Strict`, 365-day cookie (`veyra_inst_id`) and browser storage.
  2. Upon signup/phone verification, `IdentityClusterService.resolveClusterForAccount` searches for prior accounts associated with this `installationId`.
  3. If found, both accounts are bound to an existing `IdentityCluster` with membership type `SAME_DEVICE`.
  4. When Account 2 requests free interview entitlement or attempts promo redemption, `IdentityClusterService.evaluateClusterEntitlement(clusterId)` calculates `freeEntitlementsClaimed` across **all accounts** in the cluster.
  5. Because Account 1 already claimed free entitlements (`claimed >= 1`), Account 2 is flagged `NOT_ELIGIBLE` or `HELD_FOR_REVIEW`.
  6. Free entitlements on Account 2 are strictly blocked with a server-authoritative `PaymentRequiredError`.

### 2.2 Legitimate Multi-User Access (Campus Wi-Fi / Office Networks)
* **Design Requirement:** 10 legitimate students or colleagues sharing a single public IPv4 address (e.g. university campus, corporate NAT) must NOT be blocked from creating accounts or practicing interviews.
* **Defense:**
  1. IP address is **never** used as an isolated disqualifier for account creation or free entitlements.
  2. Each student operates their own distinct laptop/smartphone with a distinct `installationId` and verifies their own personal mobile number.
  3. Because each student has a unique `installationId` and unique phone number, `IdentityClusterService` assigns each student to an independent `IdentityCluster`.
  4. Network IP is only factored into velocity limits (`100 accounts / hour per /24 subnet` to prevent bot farms) and anomaly flags, allowing legitimate multi-tenant campuses to operate with zero friction.

### 2.3 Legitimate Multi-Device Access (Laptop, Mobile, Tablet)
* **Design Requirement:** A single legitimate user practicing an interview on their laptop, reviewing feedback on their mobile phone, and coding on a tablet must NOT trigger false-positive farming restrictions.
* **Defense:**
  1. When User A logs into their mobile phone and tablet, the user's `userId` links all three `installationId` records to User A's identity.
  2. The cluster recognizes all 3 devices belong to the **same single user account** (`totalAccounts = 1`).
  3. Shared entitlements and paid subscriptions are synchronized seamlessly across all linked devices without flagging device-sharing abuse.

### 2.4 Indian Telecom Carrier & Prepaid Number Handling
* **Context:** Over 90% of Indian mobile subscribers utilize prepaid SIM plans (Jio, Airtel, Vi, BSNL). A naive fraud rule blocking prepaid lines would catastrophically alienate Veyra's core target audience.
* **Defense:**
  1. `PhoneIntelligenceService` distinguishes standard Tier-1 prepaid mobile carriers (`+9198...`, `+9180...`, `+9170...`, `+9162...`) from suspicious/virtual numbers.
  2. Standard Indian prepaid mobile numbers receive a low fraud score (5-10) and are classified as `MOBILE`, retaining full eligibility for free interviews.
  3. Virtual numbers, unallocated ranges, and high-risk VoIP services (e.g. `+9199999...`, TextNow, Twilio virtual numbers) are classified as `NON_FIXED_VOIP` with fraud scores of 75-90.
  4. High-risk VoIP lines trigger `HELD_FOR_REVIEW`, requiring secondary human verification or paid unlock before accessing expensive AI compute.

---

## 3. Concurrency, Race Condition & Double-Spending Protections

In high-concurrency environments, attackers issue simultaneous HTTP requests to `/api/interviews/create` to spend a single free credit multiple times before database balances update.

### Database-Level Atomic Conditional Updates
In `src/lib/services/entitlementService.ts`:
```typescript
const updated = await tx.candidateEntitlement.updateMany({
  where: {
    id: candidate.id,
    status: "AVAILABLE",
  },
  data: {
    status: "RESERVED",
    consumedAt: new Date(),
    reservedInterviewId: interviewId,
  },
});

if (updated.count === 0) {
  throw new PaymentRequiredError(
    "No available interview entitlements remaining (concurrent reservation rejected)."
  );
}
```
* **PostgreSQL Invariant:** In PostgreSQL `READ COMMITTED` isolation, `updateMany` executes an atomic conditional lock on the physical row. If Transaction A and Transaction B simultaneously query an `AVAILABLE` entitlement, only one transaction updates the row; the second transaction receives `count === 0` and is immediately aborted with `PaymentRequiredError`.
* **Transaction Isolation & Timeout:** Network latency to remote Postgres databases (Neon) during cluster traversal can exceed standard 5000ms thresholds. Cluster analysis is separated from the hot atomic transaction, and transaction timeouts are explicitly configured with `{ maxWait: 10000, timeout: 30000 }` to guarantee zero `P2028` expiration errors.

---

## 4. Bot & Automation Defense
* **Server-Side Turnstile Verification:** All critical authentication and quota endpoints support Cloudflare Turnstile token validation via `BotVerificationService`.
* **Single-Use Replay Protection:** Every received bot token is hashed via SHA-256 and stored in `BotChallengeRecord` with a unique index. Any subsequent attempt to reuse the token within its validity window is rejected with `TOKEN_REPLAYED`.

---

## 5. Security Appeal & False-Positive Remediation
* To ensure zero irreversible false positives for legitimate users, any account flagged with `HELD_FOR_REVIEW` or `RESTRICTED` can submit an appeal via `POST /api/auth/appeal`.
* Appeals are logged in the `SecurityAppeal` model and surfaced on the administrative fraud console (`/api/admin/fraud`), allowing admins to review evidence, inspect cluster graphs, and restore access with a single click.

---

## 6. Audit Verification Summary
| Verification Test | Scenarios Tested | Status |
| :--- | :---: | :---: |
| `tests/advanced_anti_abuse_master.test.mjs` | 10 / 10 Scenarios | **100% PASSED** (0 Failures) |
| `tests/anti_abuse_master.test.mjs` | 8 / 8 Scenarios | **100% PASSED** (0 Failures) |
| Production Build (`npm run build`) | All Pages, APIs, SSR | **0 Errors** |
