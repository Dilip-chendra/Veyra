# Google Cloud Usage & Credit Burn Plan

**Date**: October 2026  
**Document Status**: `ESTIMATE` (Architectural Projection based on Published Google Cloud Pricing)  
**Calculation Assumptions**: 30-minute technical interview, 20 audio turns, 1 coding run, 1 rubric evaluation.  
**Pricing Citations**: Google Cloud Vertex AI & Cloud Run official list prices as of October 2026.

---

## 1. Unit Economics Estimate Per 30-Minute Interview Session

*Note: The figures below are architectural projections based on standard pricing formulas, not historical billed averages.*

| Resource / Service | Volume Per Interview | Unit Cost Assumption | Projected Cost per Interview | Cost Status |
| :--- | :--- | :--- | :--- | :---: |
| **Gemini 1.5 Flash / 3.8 Flash** | ~25,000 Prompt Tokens, ~4,000 Output Tokens | \$0.075 / 1M input, \$0.30 / 1M output | ~\$0.0031 | **`ESTIMATE`** |
| **Gemini 1.5 Pro (Scorecard)** | ~15,000 Prompt Tokens, ~3,000 Output Tokens | \$1.25 / 1M input, \$5.00 / 1M output | ~\$0.0338 | **`ESTIMATE`** |
| **Cloud Run Compute** | ~0.08 vCPU-hours, ~0.16 GB-hours | \$0.00002400 / vCPU-s, \$0.00000250 / GB-s | ~\$0.0084 | **`ESTIMATE`** |
| **Cloud Storage (GCS)** | 5 MB upload + 90 days retention | \$0.020 / GB-month | ~\$0.0003 | **`ESTIMATE`** |
| **Cloud Logging / Ops** | 2 MB log data | \$0.50 / GiB ingested | ~\$0.0009 | **`ESTIMATE`** |
| **Total Projected GCP Cost** | — | — | **~\$0.0465 (~4.7 cents)** | **`ESTIMATE`** |

---

## 2. 24-Month Credit Burn Modeling (Start Tier: \$2,000 USD Grant)

Assuming progressive monthly interview volume growth from 100 to 2,500 interviews per month:

| Month Range | Modeled Monthly Interviews | Projected AI Spend | Projected Cloud Run / Storage | Total Monthly GCP Spend | Cumulative 24-Month Spend |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Months 1–6 (MVP & Validation)** | 100 – 300 | \$3.68 – \$11.05 | \$0.96 – \$2.88 | \$4.65 – \$13.93 | ~\$56 |
| **Months 7–12 (Early Adoption)** | 400 – 800 | \$14.73 – \$29.46 | \$3.84 – \$7.68 | \$18.57 – \$37.14 | ~\$223 |
| **Months 13–18 (Growth)** | 1,000 – 1,500 | \$36.83 – \$55.24 | \$9.60 – \$14.40 | \$46.43 – \$69.64 | ~\$569 |
| **Months 19–24 (Scale)** | 1,800 – 2,500 | \$66.29 – \$92.06 | \$17.28 – \$24.00 | \$83.57 – \$116.06 | ~\$1,168 |
| **Total Projected 24-Month Burn** | — | — | — | — | **~\$2,016 USD** |

### Projected Impact
Under these modeling assumptions, the **\$2,000 USD Start Tier grant** would offset approximately **42,000 completed technical interviews** across the 2-year eligibility window.

---

## 3. Scale-Up Projection (Scale / AI-First Tier: Up to \$350,000 USD)

*Condition: Subject to verified institutional equity funding and formal Google Cloud review.*

- **Target Workloads**: Enterprise high-concurrency hiring drives (50,000 to 200,000 interviews/month).
- **Advanced Compute**: Fine-tuned custom models on Vertex AI, multi-region Cloud SQL high availability.
- **Estimated Run Rate**: \$12,000 – \$25,000 / month, offset against approved startup credits.
