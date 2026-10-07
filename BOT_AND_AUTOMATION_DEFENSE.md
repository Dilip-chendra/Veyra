# Veyra AI — Bot, Automation & Scripting Defense Architecture

**Date:** October 7, 2026  
**Auditor:** Principal Bot Defense & Reverse Engineering Specialist  
**Status:** **ACTIVE PRODUCTION SPECIFICATION**

---

## 1. Overview & Threat Vector Analysis

Adversaries use headless browser automation (Puppeteer, Playwright, Selenium, curl scripts) to automate multi-account generation, harvest evaluation blueprints, and drain high-cost AI compute.

### Key Attack Vectors:
1. **Automated Registration Farming:** Scripting hundreds of accounts with disposable emails and virtual SMS receivers.
2. **Challenge Token Replay:** Capturing a valid CAPTCHA token and submitting it in hundreds of concurrent API requests.
3. **Headless AI Scraping:** Automating conversational turns via `/api/interviews/[id]/turn` to extract all interview questions and scoring rubrics.
4. **Denial-of-Wallet (Audio/Code Execution):** Flooding Cartesia TTS or Piston code execution endpoints with synthetic load.

---

## 2. Multi-Layered Bot Defense Model

```
                    ┌────────────────────────────┐
                    │     Incoming HTTP Call     │
                    └─────────────┬──────────────┘
                                  │
    ┌─────────────────────────────┼─────────────────────────────┐
    ▼                             ▼                             ▼
┌──────────────┐          ┌──────────────┐              ┌──────────────┐
│  Layer 1:    │          │  Layer 2:    │              │  Layer 3:    │
│  Cloudflare  │          │ Token Replay │              │ Installation │
│  Turnstile   │          │ SHA-256 Hash │              │  Fingerprint │
└───────┬──────┘          └───────┬──────┘              └───────┬──────┘
        │                         │                             │
        └─────────────────────────┼─────────────────────────────┘
                                  │
                                  ▼
                    ┌────────────────────────────┐
                    │   Layer 4: Velocity Capping│
                    │   (1m, 10m, 1h, 24h)       │
                    └─────────────┬──────────────┘
                                  │
                                  ▼
                    ┌────────────────────────────┐
                    │   Allow / Step-Up / Block  │
                    └────────────────────────────┘
```

---

## 3. Cloudflare Turnstile Server-Side Verification

All sensitive endpoints (signup, phone verification, promo redemption) accept a `turnstileToken` verified server-side against Cloudflare:

```typescript
const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    secret: secretKey,
    response: token,
    remoteip: clientIp || "",
  }),
});
```

---

## 4. Cryptographic Single-Use Replay Protection

Standard Turnstile implementations are vulnerable to replay attacks if an attacker intercepts a valid response and uses it across parallel threads before Cloudflare's server invalidates it.

### Veyra Invariant (`BotChallengeRecord`):
```prisma
model BotChallengeRecord {
  id        String   @id @default(cuid())
  tokenHash String   @unique // SHA-256 of the challenge token
  action    String
  ipAddress String
  userId    String?
  status    String   // VERIFIED, REPLAYED, EXPIRED
  expiresAt DateTime
  createdAt DateTime @default(now())

  @@index([tokenHash])
}
```
1. Before honoring any token, Veyra computes `SHA-256(token)`.
2. Veyra attempts an atomic record insertion into `BotChallengeRecord`.
3. If a record with that hash already exists, the database triggers a unique constraint violation.
4. The request is immediately rejected with `TOKEN_REPLAYED`.

---

## 5. Multi-Window Token Bucket Velocity Tracking

`VelocityService` tracks actions across 4 distinct sliding windows to defeat slow-and-low automated bots:
- **1-Minute Window:** Defeats high-frequency bursts (e.g. max 5 signups / min).
- **10-Minute Window:** Defeats scripted batch automation.
- **1-Hour Window:** Defeats distributed rotational scripts.
- **24-Hour Window:** Enforces daily limits per IP subnet, device, and cluster.
