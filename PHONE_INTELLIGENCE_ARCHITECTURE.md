# Veyra AI — Phone Intelligence Architecture & Integration Specification

**Date:** October 7, 2026  
**Auditor:** Principal Identity & Telecommunications Security  
**Status:** **ACTIVE PRODUCTION SPECIFICATION**

---

## 1. Overview & Objectives

Phone numbers are a vital identity verification pillar across Veyra AI. However, treating any successfully verified SMS recipient as an authenticated human exposes the platform to disposable virtual phone farming (VoIP apps, SMS receiving sites, virtual SIMs).

The **Phone Intelligence Architecture** provides deep carrier inspection, line-type classification, and fraud scoring before granting free interview quotas or promotional privileges.

---

## 2. Pluggable Architecture: `PhoneIntelligenceProvider`

Veyra defines an extensible provider interface (`PhoneIntelligenceProvider`) with dynamic provider selection:

```typescript
export interface PhoneIntelligenceResult {
  phoneNumber: string;       // Normalized E.164
  isValid: boolean;
  isActive: boolean;
  countryCode: string;       // ISO 3166-1 alpha-2 (e.g., 'IN', 'US')
  carrier: string;           // E.g., 'Airtel', 'Jio', 'Verizon'
  lineType: PhoneLineType;   // 'MOBILE' | 'LANDLINE' | 'FIXED_VOIP' | 'NON_FIXED_VOIP' | 'PREPAID' | 'UNKNOWN'
  isPrepaid: boolean;
  fraudScore: number;        // 0 (safe) to 100 (high risk)
  recentAbuse: boolean;
  provider: string;          // Name of the resolving provider
  rawSignals?: Record<string, any>;
}
```

### Supported Providers:
1. **Twilio Lookup v2 (`TwilioLookupProvider`):**
   - Active when `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` are configured.
   - Queries Twilio's Carrier and Line Type Intelligence API.
   - Detects live mobile status, ported numbers, and exact virtual line classifications.
2. **Local Heuristic Provider (`LocalHeuristicPhoneProvider`):**
   - Autonomous, zero-latency, zero-cost fallback provider.
   - Implements ITU-T E.164 structural validation.
   - Features deep knowledge of the Indian National Numbering Plan (DoT / TRAI series).
   - Identifies Tier-1 Indian mobile series (`98`, `99`, `80`, `70`, `62`, etc.), fixed landline series, and known virtual/VoIP blocks (`99999...`, `00000...`).

---

## 3. Indian Telecom Market Specialization

In India, over **90% of genuine mobile subscribers** use prepaid subscriptions (Jio, Airtel, Vi, BSNL). Standard anti-fraud heuristics that treat all prepaid lines as high risk would disqualify the majority of legitimate Indian university students and software engineers.

### Classification Matrix:
| Prefix / Pattern | Carrier Identification | Line Type | Prepaid? | Fraud Score | Entitlement Action |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `+91 98/99/97/96/95...` | Airtel / Jio / Vi (Tier 1) | `MOBILE` | Yes | 5 / 100 | **ELIGIBLE** |
| `+91 80-89...` | Jio / Airtel (Tier 1) | `MOBILE` | Yes | 5 / 100 | **ELIGIBLE** |
| `+91 70-79...` | Vi / BSNL / Jio | `MOBILE` | Yes | 10 / 100 | **ELIGIBLE** |
| `+91 60/62/63...` | Jio 4G/5G Network | `MOBILE` | Yes | 10 / 100 | **ELIGIBLE** |
| `+91 99999...` | Test / Virtual VoIP Gateway | `NON_FIXED_VOIP` | Yes | 75 / 100 | **HELD_FOR_REVIEW** |
| `+91 1-5...` (Fixed) | BSNL / Airtel Landline | `LANDLINE` | No | 35 / 100 | **HELD_FOR_REVIEW** (No SMS) |
| Non-E.164 / Malformed | Invalid / Unknown | `UNKNOWN` | No | 90 / 100 | **RESTRICTED** |

---

## 4. Persistent 30-Day Database Caching

To eliminate redundant third-party API costs and guarantee sub-millisecond response times:
1. Every phone intelligence evaluation is cached in the `PhoneIntelligenceRecord` database table.
2. Cached records have a **30-day Time-To-Live (TTL)** (`cachedUntil = now + 30 days`).
3. If a cached record exists and is fresh, subsequent requests retrieve the cached record with zero external network overhead.
4. If an account updates or re-verifies after 30 days, the record is refreshed in the background.

---

## 5. Risk Tiers & Gating Logic

`PhoneIntelligenceService.getRiskTier(result)` translates raw metrics into 4 deterministic tiers:
* **`LOW` (Score < 30):** Full access to free interviews, promos, and autonomous sessions.
* **`MEDIUM` (Score 30-59):** Eligible for free quota with velocity throttling (1 turn/min).
* **`HIGH` (Score 60-84):** Free quota held for manual admin review. User must provide identity appeal or upgrade to paid access.
* **`CRITICAL` (Score >= 85):** Account restricted from claiming free quotas; security alert logged.
