# Google Cloud Cost Controls & Budget Governance

**Date**: October 2026  
**Document Status**: Architectural Specification & Implementation Guide  

This document specifies the application-level quotas (`ACTIVE`) and the planned Google Cloud budget alerting and kill-switch mechanisms (`DOCUMENTED FUTURE CONTROL`).

---

## 1. Active Application-Level Cost Controls (`VERIFIED BY CODE`)

The following safeguards are currently active in the production codebase and prevent runaway compute consumption:

| Control Mechanism | Implementation | Enforcement Level | Verification Status |
| :--- | :--- | :--- | :---: |
| **Strict Zero-Cost Mode** | `STRICT_FREE_MODE=true` in `env.ts` | Rejects calls to unapproved paid models. | **`VERIFIED BY CODE`** |
| **Circuit Breaker Quota Tripping** | `AIProviderRouter.recordFailure(provider, true)` | Opens circuit for 10-15s on HTTP 429 quota exhaustion; routes to free fallback. | **`VERIFIED BY LIVE TEST`** |
| **Per-Interview Turn Ceiling** | State machine in `InterviewPlanner` | Hard-caps interview dialogue turns to prevent infinite looping. | **`VERIFIED BY CODE`** |
| **Code Sandbox Timeout** | `CodeExecutionService` | Limits remote executions to 2,000ms and 128MB RAM. | **`VERIFIED BY CODE`** |

---

## 2. Planned Google Cloud Budget Alerting Architecture (`PLANNED / FUTURE CONTROL`)

Upon linking the official Google Cloud Project and receiving the startup credit grant, the following 4-tier alerting will be configured in Google Cloud Billing:

| Threshold | Trigger Condition | Notification Channel | Action |
| :--- | :--- | :--- | :--- |
| **50% of monthly budget** | Normal burn milestone | Email (`billing@veyrai.xyz`) | Informational logging in Cloud Monitoring |
| **80% of monthly budget** | Accelerated burn warning | Email + Slack/Webhook | Warning banner in internal admin dashboard |
| **100% of monthly budget** | Budget ceiling reached | Email + Slack Pager | Enforce free-tier AI model routes |
| **120% of monthly budget** | Credit overage breach | Immediate PagerDuty alert | Cloud Run max instances capped to 0 (Kill Switch) |

---

## 3. Planned Pub/Sub Kill-Switch Handler (`infra/gcp/budget-cap-handler.js`)

*Classification: `DOCUMENTED FUTURE CONTROL`*

```javascript
/**
 * Planned Budget Cap Handler for Google Cloud
 * Consumes Cloud Billing Pub/Sub messages and protects against bill shock.
 */
export async function onBudgetAlert(event, context) {
  const pubsubMessage = Buffer.from(event.data, 'base64').toString();
  const data = JSON.parse(pubsubMessage);

  const costAmount = data.costAmount;
  const budgetAmount = data.budgetAmount;
  const percentage = (costAmount / budgetAmount) * 100;

  console.log(`[CostControl] Current spend: $${costAmount} of $${budgetAmount} (${percentage.toFixed(1)}%)`);

  if (percentage >= 120) {
    console.error(`[CostControl] CRITICAL: 120% budget exceeded. Triggering Cloud Run scale-to-zero...`);
  }
}
```
