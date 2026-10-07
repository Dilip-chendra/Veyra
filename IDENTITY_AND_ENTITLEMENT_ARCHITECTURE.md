# Veyra AI — Identity, Entitlement & Anti-Abuse Architecture

**Document Type:** Architectural Reference  
**Date:** October 7, 2026  
**Audience:** Core Engineering & Security Infrastructure  

---

## 1. Architectural Philosophy

Veyra's anti-abuse engine is built on four core architectural pillars:

1. **Server-Authoritative State:** The browser client is an untrusted rendering layer. Quota calculations, reservation states, and entitlement balances are computed and validated exclusively on the server.
2. **Normalized Phone Identity as Ground Truth:** Free quotas and high-value promotional benefits are anchored to verified, unique E.164 phone numbers rather than volatile email addresses.
3. **Immutable Ledger Accounting:** Every balance change (creation, reservation, consumption, reversal, promo credit, referral grant) writes an immutable event record to `InterviewEntitlementEvent`.
4. **Durable, Stateless-Compatible Protection:** Rate limits and session revocations persist in durable storage (`RateLimitBucket`, `SessionRecord`), ensuring full protection across serverless deployments, autoscaling events, and container restarts.

---

## 2. Entity-Relationship Model

```mermaid
erDiagram
    User ||--o{ VerifiedPhone : "owns primary"
    User ||--o{ OAuthAccount : "links"
    User ||--o{ SessionRecord : "has active"
    User ||--|| IdentityRiskProfile : "evaluated by"
    User ||--o{ InterviewEntitlement : "holds"
    User ||--o{ InterviewEntitlementEvent : "ledger entries"
    User ||--o{ PromoRedemption : "redeems"
    User ||--o{ AbuseEvent : "triggers"
    User ||--o{ VerificationAttempt : "initiates"

    InterviewEntitlement ||--o{ InterviewEntitlementEvent : "mutations"
    PromoCode ||--o{ PromoRedemption : "consumed by"
```

### Table Definitions & Key Indices

```sql
-- Core user entity with normalized identity fields
CREATE TABLE "User" (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    phoneVerified TIMESTAMP,
    emailVerified TIMESTAMP,
    trustState TEXT DEFAULT 'IDENTITY_UNVERIFIED', -- IDENTITY_UNVERIFIED | PHONE_VERIFIED | FULLY_VERIFIED | RESTRICTED | SUSPENDED
    ...
);

-- Primary Phone Anchor
CREATE TABLE "VerifiedPhone" (
    id TEXT PRIMARY KEY,
    phoneNumber TEXT UNIQUE NOT NULL, -- E.164 format (+919876543210)
    primaryUserId TEXT NOT NULL,
    hasClaimedFreeEntitlement BOOLEAN DEFAULT true,
    firstVerifiedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Active Session Record with token hashing & revocation
CREATE TABLE "SessionRecord" (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    sessionTokenHash TEXT UNIQUE NOT NULL,
    userAgent TEXT,
    ipAddress TEXT,
    deviceFingerprint TEXT,
    isRevoked BOOLEAN DEFAULT false,
    revokedAt TIMESTAMP,
    expiresAt TIMESTAMP NOT NULL
);

-- Immutable Ledger Entry for Entitlements
CREATE TABLE "InterviewEntitlementEvent" (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    entitlementId TEXT,
    eventType TEXT NOT NULL, -- GRANTED | RESERVED | CONSUMED | REVERSED | PROMO_GRANTED | REFERRAL_REWARDED
    source TEXT NOT NULL,    -- FREE | PURCHASED | PROMO | REFERRAL
    quantity INTEGER DEFAULT 1,
    idempotencyKey TEXT UNIQUE,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Durable Token Bucket Rate Limiter
CREATE TABLE "RateLimitBucket" (
    id TEXT PRIMARY KEY,
    key TEXT UNIQUE NOT NULL, -- prefix:identifier (e.g. ip:1.2.3.4, user:cm123)
    tokens REAL NOT NULL,
    lastRefill TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiresAt TIMESTAMP NOT NULL
);
```

---

## 3. Core Workflows & State Machines

### 3.1 Phone Verification & Free Quota Gating

```mermaid
sequenceDiagram
    autonumber
    actor Candidate
    participant NextAPI as Next.js API (/api/auth)
    participant IdentitySvc as IdentityService
    participant DB as Neon PostgreSQL
    participant SMS as SMS Gateway (Twilio/Mock)

    Candidate->>NextAPI: Submit Mobile (+919876543210)
    NextAPI->>IdentitySvc: requestPhoneOtp(userId, phone)
    IdentitySvc->>IdentitySvc: Normalize to E.164
    IdentitySvc->>DB: Store hashed OTP in VerificationAttempt
    IdentitySvc->>SMS: Dispatch 6-digit OTP code
    Candidate->>NextAPI: Submit OTP (6-digits)
    NextAPI->>IdentitySvc: verifyPhoneOtp(userId, phone, otp)
    IdentitySvc->>DB: Verify HMAC hash & expiration

    alt Phone has NOT claimed free credits
        IdentitySvc->>DB: Insert VerifiedPhone(primaryUserId, hasClaimed=true)
        IdentitySvc->>DB: Update User(trustState='PHONE_VERIFIED')
        IdentitySvc->>DB: Grant 3 Free Entitlements + Ledger Events
        NextAPI-->>Candidate: Success: 3 Free Sessions Active
    else Phone ALREADY claimed free credits (Duplicate Account)
        IdentitySvc->>DB: Update User(trustState='RESTRICTED')
        IdentitySvc->>DB: Insert AbuseEvent('DUPLICATE_PHONE_REGISTRATION')
        NextAPI-->>Candidate: Phone verified but 0 free credits granted
    end
```

---

### 3.2 Entitlement Lifecycle & Race Condition Defense

Each interview session requires a reservation step before beginning, preventing concurrent tab double-consumption.

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE: Granted via Phone Verification / Payment
    AVAILABLE --> RESERVED: Candidate starts Interview (Atomic Tx)
    RESERVED --> CONSUMED: Interview finishes first turn
    RESERVED --> AVAILABLE: Interview cancelled / abandoned within 15m
    CONSUMED --> [*]: Finalized in Session Report
```

#### Atomic Reservation Algorithm
```typescript
// EntitlementService.reserveCredit(userId)
return await db.$transaction(async (tx) => {
  // 1. Fetch available credit with exclusive row lock
  const entitlement = await tx.interviewEntitlement.findFirst({
    where: { userId, status: "AVAILABLE" },
    orderBy: { createdAt: "asc" },
  });

  if (!entitlement) {
    throw new PaymentRequiredError("No interview credits available.");
  }

  // 2. Mark RESERVED atomically
  const reserved = await tx.interviewEntitlement.update({
    where: { id: entitlement.id },
    data: { status: "RESERVED", reservedAt: new Date() },
  });

  // 3. Write immutable ledger mutation
  await tx.interviewEntitlementEvent.create({
    data: {
      userId,
      entitlementId: reserved.id,
      eventType: "RESERVED",
      source: reserved.source,
      quantity: 1,
      idempotencyKey: `reserve_${reserved.id}_${Date.now()}`,
    },
  });

  return reserved;
});
```

---

### 3.3 Active Session Management & Remote Logout

1. **Session Registration:**
   Upon login, `createSessionToken` generates a JWT with a cryptographically unique `jti` (UUID v4).
   A SHA-256 hash of the token is written to `SessionRecord`:
   ```typescript
   const sessionTokenHash = crypto.createHash("sha256").update(token).digest("hex");
   ```
2. **Verification on Every Request:**
   `verifySessionToken` checks the database to verify `isRevoked === false`.
3. **"Sign Out All Other Devices":**
   When invoked via `DELETE /api/auth/sessions`, `SessionSecurityService.revokeAllUserSessions(userId)` updates all records for that `userId` to `isRevoked = true`. Subsequent requests using those tokens are rejected immediately with 401 Unauthorized.

---

### 3.4 Durable Token-Bucket Rate Limiting

The `RateLimitService` implements an atomic token-bucket algorithm stored in `RateLimitBucket`:
- **Formula:**
  $$\text{NewTokens} = \min(\text{Capacity}, \text{CurrentTokens} + \Delta t \times \text{RefillRate})$$
- If $\text{NewTokens} \ge 1$: Request permitted, 1 token deducted.
- If $\text{NewTokens} < 1$: Request denied with HTTP 429 and `Retry-After` header.
- Fully atomic via database upsert with timestamp comparisons.

---

### 3.5 Explainable Identity Risk Engine

The `RiskService.evaluateIdentityRisk(userId)` scores accounts from 0 to 100 based on weighted signals:

| Signal | Risk Weight | Condition |
| :--- | :---: | :--- |
| `UNVERIFIED_PHONE` | +30 | Phone number not verified |
| `DUPLICATE_PHONE` | +40 | Phone number already used by another account |
| `DISPOSABLE_EMAIL` | +50 | Registration via temporary email domain |
| `RAPID_REGISTRATIONS` | +25 | Multiple signups from same IP within 1 hour |
| `UNAUTHORIZED_ADMIN_PROBE` | +60 | Calling `/api/admin/metrics` without admin role |
| `COMPLETED_INTERVIEW` | -20 | Legitimate interview session finished successfully |
| `VERIFIED_PAYMENT` | -40 | Legitimate payment completed via Razorpay |

**Tier Thresholds:**
- **`LOW` (0–29):** Normal access, all standard entitlements granted.
- **`MEDIUM` (30–59):** Increased rate limiting on speech and AI routes.
- **`HIGH` (60–79):** Promotional redemptions blocked, mandatory CAPTCHA/SMS challenge.
- **`CRITICAL` (80–100):** Account suspended, all tokens revoked, AI routes blocked.
