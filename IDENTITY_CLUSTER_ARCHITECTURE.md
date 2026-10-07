# Veyra AI — Identity Cluster Graph Architecture

**Date:** October 7, 2026  
**Auditor:** Principal Distributed Systems & Fraud Prevention Engineering  
**Status:** **ACTIVE PRODUCTION SPECIFICATION**

---

## 1. Overview & Threat Model

In modern identity farming, sophisticated bad actors bypass simple email or phone deduplication by acquiring disposable phone numbers or SIMs and creating multiple accounts on the same computer or mobile device.

To prevent this without penalizing multi-tenant campus networks or multi-device users, Veyra implements an **Identity Cluster Graph (`IdentityClusterService`)**.

Instead of treating each user in isolation, Veyra connects accounts through entity edges (Hardware/Installation IDs, Verified Phones, Payment Fingerprints, and Behavioral Profiles) into an interconnected `IdentityCluster`.

---

## 2. Graph Data Model

The identity cluster graph is modeled in PostgreSQL via Prisma with two relational entities:

### `IdentityCluster`
Represents the connected identity group:
```prisma
model IdentityCluster {
  id                      String                  @id @default(cuid())
  clusterType             String                  @default("DEVICE_LINKED") // DEVICE_LINKED, PHONE_LINKED, PAYMENT_LINKED, NETWORK_LINKED
  riskScore               Int                     @default(0)              // Aggregate cluster risk score (0-100)
  totalAccounts           Int                     @default(1)              // Number of accounts in cluster
  freeEntitlementsClaimed Int                     @default(0)              // Free entitlements claimed across the cluster
  status                  String                  @default("ACTIVE")       // ACTIVE, REVIEW_REQUIRED, SUSPENDED
  createdAt               DateTime                @default(now())
  updatedAt               DateTime                @updatedAt

  members                 IdentityClusterMember[]
}
```

### `IdentityClusterMember`
Links a specific account to the cluster with an explicit connection reason:
```prisma
model IdentityClusterMember {
  id              String          @id @default(cuid())
  clusterId       String
  cluster         IdentityCluster @relation(fields: [clusterId], references: [id], onDelete: Cascade)
  userId          String
  user            User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  linkReason      String          // SAME_DEVICE, SAME_PHONE, SAME_PAYMENT, BEHAVIORAL_TWIN
  confidenceScore Float           @default(1.0)
  createdAt       DateTime        @default(now())

  @@unique([clusterId, userId])
  @@index([userId])
}
```

---

## 3. Linkage Mechanisms & Edge Detection

When a user registers, verifies a phone number, logs in, or initiates a transaction, `IdentityClusterService.resolveClusterForAccount(userId, installationId, phoneNumber, paymentId)` executes:

```
                          ┌───────────────────────┐
                          │   Account (User ID)   │
                          └──────────┬────────────┘
                                     │
           ┌─────────────────────────┼─────────────────────────┐
           ▼                         ▼                         ▼
   ┌──────────────┐          ┌──────────────┐          ┌──────────────┐
   │ Installation │          │   Verified   │          │   Payment    │
   │      ID      │          │    Phone     │          │ Fingerprint  │
   └───────┬──────┘          └───────┬──────┘          └───────┬──────┘
           │                         │                         │
           ▼                         ▼                         ▼
   Linked Accounts           Linked Accounts           Linked Accounts
   (Same Hardware)           (Same SMS Target)         (Same Razorpay)
           │                         │                         │
           └─────────────────────────┼─────────────────────────┘
                                     │
                                     ▼
                       ┌───────────────────────────┐
                       │   Target IdentityCluster  │
                       └───────────────────────────┘
```

1. **`SAME_DEVICE`:** Found matching `installationId` in `DeviceInstance` across multiple `userId` records.
2. **`SAME_PHONE`:** Found matching verified phone number in `VerifiedPhone` across multiple `userId` records.
3. **`SAME_PAYMENT`:** Found matching Razorpay payment method, card fingerprint, or UPI ID across multiple accounts.
4. **`BEHAVIORAL_TWIN`:** Identical interview configurations, exact resume file hashes, and sub-second answer cadences.

---

## 4. Cluster-Level Entitlement & Anti-Farming Enforcement

Veyra enforces entitlement limits at the **Cluster Level**, not merely the Account Level.

### Invariant:
```text
Free Quotas Allowed per Identity Cluster = 1 (Default Policy)
```

When an account requests free interview access:
1. `IdentityClusterService.evaluateClusterEntitlement(clusterId)` is queried.
2. If `freeEntitlementsClaimed >= 1` within the cluster:
   - Account is deemed `NOT_ELIGIBLE` for free quotas.
   - Entitlement service throws `PaymentRequiredError` with reason:
     `"Free interview quota has already been claimed for this device/identity cluster. Upgrade to unlock full access."`
3. If `freeEntitlementsClaimed == 0`:
   - Account is granted free quota.
   - `IdentityCluster.freeEntitlementsClaimed` is atomically incremented to `1`.

---

## 5. False-Positive Protection

1. **Campus Wi-Fi / Corporate IP (Shared Network):**
   - Cluster members are linked on **strong hardware/phone edges**, not shared IP addresses.
   - 10 distinct students on university Wi-Fi each possess distinct devices and phones $\rightarrow$ 10 distinct clusters $\rightarrow$ 10 free quotas granted.
2. **Multi-Device Legitimate User:**
   - When User A logs into their laptop, mobile, and tablet, all three devices link to User A's single account (`totalAccounts = 1`).
   - Cluster risk remains `0` (LOW), and all entitlements synchronize across devices without friction.
