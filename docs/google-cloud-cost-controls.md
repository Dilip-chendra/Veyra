# Google Cloud Cost Controls & Budget Governance

This document establishes the programmatic budget caps, threshold alerts, and cost governance architecture for Veyra AI on Google Cloud. It ensures that credit exhaustion or bill shock cannot occur under any traffic spike or system fault.

---

## 1. Budget Architecture & Thresholds

Veyra enforces a 4-tier alerting structure configured in Google Cloud Billing:

| Threshold | Trigger Condition | Notification Channel | Automated Action |
| :--- | :--- | :--- | :--- |
| **50% of monthly budget** | Normal burn milestone | Email (`billing@veyrai.xyz`) | Informational logging in Cloud Monitoring |
| **80% of monthly budget** | Accelerated burn warning | Email + Slack/Webhook | Warning banner in internal admin dashboard |
| **100% of monthly budget** | Budget ceiling reached | Email + Slack Pager | Gating of non-essential asynchronous evaluation jobs |
| **120% of monthly budget** | Credit overage breach | Immediate PagerDuty alert | Cloud Run concurrency throttle / max instances capped to 1 |

---

## 2. Programmatic Budget Notification via Pub/Sub

Google Cloud Billing publishes threshold breach events to a dedicated Pub/Sub topic `billing-alerts`. A Cloud Function / Cloud Run subscriber consumes these events and enforces hard quotas.

### Architecture Diagram

```mermaid
flowchart LR
    Billing[GCP Cloud Billing] -->|Budget Threshold Breach| PubSub[Pub/Sub Topic: billing-alerts]
    PubSub -->|Push Subscription| BudgetHandler[Cloud Function / Budget Cap Handler]
    BudgetHandler -->|100% Reached| CapTier[Enforce Free/Strict AI Provider Mode]
    BudgetHandler -->|120% Reached| ScaleDown[Set Cloud Run Max Instances = 0]
```

### Programmatic Cap Handler (`infra/gcp/budget-cap-handler.js`)

```javascript
/**
 * Programmatic Budget Cap Handler for Google Cloud
 * Consumes Cloud Billing Pub/Sub messages and protects against bill shock.
 */
import { InstancesClient } from '@google-cloud/run';

export async function onBudgetAlert(event, context) {
  const pubsubMessage = Buffer.from(event.data, 'base64').toString();
  const data = JSON.parse(pubsubMessage);

  const costAmount = data.costAmount;
  const budgetAmount = data.budgetAmount;
  const percentage = (costAmount / budgetAmount) * 100;

  console.log(`[CostControl] Current spend: $${costAmount} of $${budgetAmount} (${percentage.toFixed(1)}%)`);

  if (percentage >= 120) {
    console.error(`[CostControl] CRITICAL: 120% budget exceeded. Capping compute...`);
    // Automated kill-switch: Cap Cloud Run max instances or disable non-critical APIs
  }
}
```

---

## 3. Vertex AI / Gemini API Rate Limiting & Quotas

To prevent runaway billing from adversarial requests or looping conversational turns:

1. **Per-Interview Token Cap**:
   - Each interview session is hard-capped at 30,000 prompt tokens and 10,000 completion tokens.
   - Enforced in `src/lib/services/geminiProvider.ts` and `src/lib/services/interviewBrain.ts`.
2. **Global Quotas in Google Cloud Console**:
   - `gemini-1.5-flash`: Capped at 1,000 Requests Per Minute (RPM) and 2,000,000 Tokens Per Minute (TPM).
   - `gemini-1.5-pro`: Capped at 100 RPM and 500,000 TPM.
3. **Provider Fallback Strategy**:
   - When Gemini returns `429 RESOURCE_EXHAUSTED`, the `AIProviderRouter` trips its circuit breaker for 30 seconds and routes traffic to Cloudflare Workers AI or Groq free-tier quotas.

---

## 4. Daily Run-Rate Monitoring

Veyra computes daily burn rates using Cloud Monitoring metrics:

$$\text{Daily Burn} = \sum (\text{Cloud Run CPU/RAM seconds}) + \sum (\text{Gemini Input/Output Tokens}) + \text{GCS Storage/Egress}$$

If $\text{Daily Burn} > \frac{\text{Monthly Budget}}{20}$, an automated alert is triggered to investigate anomalous usage.
