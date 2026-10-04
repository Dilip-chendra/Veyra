# Google Cloud Usage & Credit Burn Plan

This document models the infrastructure and AI compute consumption for Veyra AI over a 24-month horizon under the **Google for Startups Cloud Program**.

---

## 1. Unit Economics Per 30-Minute Interview Session

A standard 30-minute technical interview comprises approximately 20 conversational turns, 1 coding execution cycle, and 1 comprehensive post-interview evaluation report.

| Resource / Service | Volume Per Interview | Unit Cost | Projected Cost per Interview |
| :--- | :--- | :--- | :--- |
| **Gemini 1.5 Flash (Conversational Turns)** | 25,000 Prompt Tokens, 4,000 Output Tokens | \$0.075 / 1M input, \$0.30 / 1M output | \$0.003075 |
| **Gemini 1.5 Pro (Scorecard & Rubric)** | 15,000 Prompt Tokens, 3,000 Output Tokens | \$1.25 / 1M input, \$5.00 / 1M output | \$0.033750 |
| **Cloud Run Compute** | 0.08 vCPU-hours, 0.16 GB-hours | \$0.00002400 / vCPU-s, \$0.00000250 / GB-s | \$0.008400 |
| **Cloud Storage (Resume & Transcripts)** | 5 MB upload + 90 days retention | \$0.020 / GB-month | \$0.000300 |
| **Cloud Logging & Monitoring** | 2 MB log data | \$0.50 / GiB ingested | \$0.000950 |
| **Total GCP Cost Per Interview** | — | — | **\$0.0465 (~4.7 cents)** |

---

## 2. 24-Month Credit Burn Modeling (Start Tier: \$2,000 USD)

Assuming progressive monthly interview volume growth from 100 to 2,500 interviews per month:

| Month Range | Monthly Interviews | Monthly Gemini AI Spend | Monthly Cloud Run / Storage | Total Monthly GCP Spend | Cumulative 24-Month Spend |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Months 1–6 (MVP & Validation)** | 100 – 300 | \$3.68 – \$11.05 | \$0.96 – \$2.88 | \$4.65 – \$13.93 | \$55.80 |
| **Months 7–12 (Early Adoption)** | 400 – 800 | \$14.73 – \$29.46 | \$3.84 – \$7.68 | \$18.57 – \$37.14 | \$222.84 |
| **Months 13–18 (Growth)** | 1,000 – 1,500 | \$36.83 – \$55.24 | \$9.60 – \$14.40 | \$46.43 – \$69.64 | \$569.25 |
| **Months 19–24 (Scale)** | 1,800 – 2,500 | \$66.29 – \$92.06 | \$17.28 – \$24.00 | \$83.57 – \$116.06 | \$1,168.14 |
| **Total Burn (24 Months)** | — | — | — | — | **\$2,016.03** |

### Key Takeaway
The **\$2,000 USD Start Tier grant** comfortably funds over **42,000 complete live technical interviews** across the 2-year eligibility window.

---

## 3. Scale-Up Projection (Scale / AI-First Tier: Up to \$350,000 USD)

Upon securing institutional equity funding and expanding enterprise customer pilots:
- **Enterprise Workloads**: 50,000 to 200,000 monthly interviews.
- **Fine-Tuned Models & Vertex AI Custom Endpoints**: Custom fine-tuned Gemini adapters for specialized engineering rubrics and live video frame analysis.
- **Dedicated Cloud SQL High-Availability Clusters**: Multi-region read replicas with automated failover.
- **Monthly Run Rate**: \$12,000 – \$25,000 / month, fully offset by the \$350,000 credit allocation.
