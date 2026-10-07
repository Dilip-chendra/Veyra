# Veyra AI — Identity Risk Engine Specification

**Date:** October 7, 2026  
**Auditor:** Principal Risk Architect & Data Science Engineering  
**Status:** **ACTIVE PRODUCTION SPECIFICATION**

---

## 1. Overview & Architectural Philosophy

Veyra's **Identity Risk Engine (`RiskEngine`)** provides unified, real-time risk assessment across all authentication, entitlement, and resource access events.

Rather than relying on binary heuristics (e.g. "is this IP a VPN?" or "is this email Gmail?"), the Risk Engine synthesizes **multi-dimensional weighted signals** into a continuous score from `0` (trusted human) to `100` (hostile/abusive actor).

---

## 2. Multi-Signal Scoring Breakdown

The risk score is computed dynamically based on the following signal weights:

| Signal Category | Weight | Specific Indicators Evaluated |
| :--- | :---: | :--- |
| **Phone Intelligence** | **25%** | Virtual/VoIP line (+40), unallocated/invalid (+50), high carrier fraud score, prepaid tiering. |
| **Identity Clustering** | **30%** | Device linked to prior accounts with free quotas (+40), multi-account cluster size > 2 (+25), cluster marked `SUSPENDED` (+60). |
| **Email Intelligence** | **15%** | Disposable/throwaway domain (+50), unresolvable MX record (+30), heavy plus-addressing alias (+15). |
| **Velocity & Rate Limit** | **15%** | Exceeded 1-minute burst (+20), high 24-hour account generation in subnet (+25). |
| **Device Integrity** | **10%** | Missing installation cookie (+15), rapid device identifier cycling (+25). |
| **Bot Verification** | **5%** | Cloudflare Turnstile token missing (+20), failed challenge (+40). |

---

## 3. Progressive Friction Tiers

Based on the calculated risk score (0-100), the system places the request into one of five progressive friction tiers:

```
Score:  0 ──────── 25 ──────── 50 ──────── 75 ──────── 90 ──────── 100
Tier:   TIER 0        TIER 1        TIER 2        TIER 3        TIER 4
Action: Low Risk    Monitoring    Bot Challenge   Review        Restricted
```

1. **`TIER 0: LOW_RISK` (Score 0 - 24)**
   - Full platform access.
   - Immediate access to free interview quotas upon phone verification.
   - Standard velocity limits (120 req/min).

2. **`TIER 1: ELEVATED_MONITORING` (Score 25 - 49)**
   - Silent telemetry logging.
   - Free entitlements granted with standard rate limits.
   - High-cost TTS voice streaming monitored for bursts.

3. **`TIER 2: STEPPED_UP_FRICTION` (Score 50 - 74)**
   - Mandatory Cloudflare Turnstile bot verification required before interview turn submission.
   - Free quotas granted with turn-rate throttling (maximum 1 response per 30 seconds).

4. **`TIER 3: HELD_FOR_REVIEW` (Score 75 - 89)**
   - Free interview quota is **held**. User is informed: *"Your account is queued for routine security verification."*
   - Immediate unlock available via paid single-session ticket (₹95) or legitimate identity appeal (`POST /api/auth/appeal`).

5. **`TIER 4: RESTRICTED` (Score 90 - 100)**
   - Access to free compute and promotional redemptions is completely blocked.
   - User session flagged in Admin Fraud Dashboard.

---

## 4. Server-Authoritative Decision Output

The Risk Engine outputs a strict deterministic enum:

```typescript
export type EntitlementDecision =
  | "ELIGIBLE"
  | "ELIGIBLE_WITH_VERIFICATION"
  | "HELD_FOR_REVIEW"
  | "NOT_ELIGIBLE"
  | "RESTRICTED";
```

This decision is consumed directly by:
- `EntitlementService.claimFreeInterview()`
- `PromoService.redeemCode()`
- `ResourceAccessService.checkAccess()`
