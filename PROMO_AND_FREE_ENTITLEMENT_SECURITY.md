# Veyra AI — Promotional Code & Free Entitlement Security Architecture

**Date:** October 7, 2026  
**Auditor:** Principal Security & Growth Economics Architect  
**Status:** **ACTIVE PRODUCTION SPECIFICATION**

---

## 1. Overview & Threat Vectors

Promotional campaigns (such as `VEYRA1YEAR` offering 1 year of free interview preparation) and introductory free interview quotas are the primary growth drivers of Veyra AI. Consequently, they represent the highest-priority target for abusive identity farming.

### Key Threats Solved:
1. **Multi-Gmail Plus-Addressing Farming:** `user+1@gmail.com`, `user+2@gmail.com` claiming the promo repeatedly.
2. **Multi-SIM / Virtual Number Farming:** Generating puppet accounts on the same computer to stockpile promo coupons.
3. **Puppet Referral Farming:** An attacker creating 50 fake accounts using their own referral code to unlock unlimited interview credits.
4. **Concurrency Double-Spending:** Submitting simultaneous redemption requests to bypass database balance updates.

---

## 2. Server-Authoritative Entitlement Architecture

Veyra enforces a strict, server-authoritative lifecycle for all interview entitlements:

```
┌──────────────┐     Atomic      ┌──────────────┐    Interview End   ┌──────────────┐
│  AVAILABLE   │ ──────────────> │   RESERVED   │ ─────────────────> │   CONSUMED   │
└──────────────┘   updateMany    └──────────────┘                    └──────────────┘
                         │                                                   ▲
                         │ Failed / Aborted                                  │
                         └───────────────────────────────────────────────────┘
```

### PostgreSQL Atomic Row-Level Locking:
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
  throw new PaymentRequiredError("No available entitlements remaining.");
}
```
If two HTTP requests hit `/api/interviews/create` within milliseconds of each other, the database executes an atomic row-level conditional lock. One request succeeds (`count === 1`), while the second request fails with `count === 0` and is safely aborted with `PaymentRequiredError`.

---

## 3. Identity-Bound Promotional Codes (`PromoService`)

Promotions such as `VEYRA1YEAR` are secured by multi-layered identity gating:
1. **Phone Verification Mandatory:** A user cannot redeem any promotional coupon without verifying a genuine mobile phone number.
2. **Canonical Email Normalization:** Email intelligence strips Gmail plus-tags (`user+test@gmail.com` $\rightarrow$ `user@gmail.com`) and periods (`u.s.e.r@gmail.com` $\rightarrow$ `user@gmail.com`).
3. **Cluster-Level Single Redemption:**
   - Every redemption is checked against the user's `IdentityCluster`.
   - If ANY account in the device/phone/network cluster has redeemed `VEYRA1YEAR`, subsequent redemptions by other accounts in the cluster are rejected.
4. **Phone Intelligence Gating:**
   - Numbers classified as `NON_FIXED_VOIP` or with `fraudScore >= 60` are held for review.

---

## 4. Referral Fraud Prevention (`ReferralService`)

Veyra's referral architecture prevents self-referrals and puppet chains:
1. **Self-Referral Prevention:** Users cannot refer themselves or use their own referral code.
2. **Cluster & Device Correlation:** The referrer and referee cannot share the same `installationId`, phone number, or payment fingerprint.
3. **Completion Requirement:** Referral rewards are only issued when the referred candidate completes a full, legitimate autonomous interview (not merely signs up).
