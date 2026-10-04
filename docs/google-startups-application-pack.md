# Google for Startups Cloud Program — Official Application Pack

This document provides ready-to-use, fully verified responses for the official Google for Startups Cloud Program application form.

---

## 1. Application Form Fields & Answers

### Question 1: Company / Startup Name
**Answer:**
```text
Veyra AI
```

### Question 2: Website URL
**Answer:**
```text
https://veyrai.xyz
```
*(Staging preview accessible at: `https://veyra-three-mu.vercel.app`)*

### Question 3: Describe your startup in one sentence (Elevator Pitch)
**Answer:**
```text
Veyra AI is a realtime autonomous AI human interviewer that conducts voice-driven technical and system design interviews, evaluates candidate reasoning dynamically, and generates objective hiring rubrics.
```

### Question 4: Detailed Description of the Product and Technology
**Answer:**
```text
Veyra AI transforms technical recruitment by conducting human-grade, voice-first technical interviews in real time. Rather than relying on static multiple-choice tests or asynchronous one-way video recordings, Veyra pairs candidates with an autonomous AI interviewer capable of natural two-way conversational flow (<800ms voice turnaround), dynamic follow-up probing, live coding challenge execution, and architectural whiteboard discussions.

The system is built on Next.js 15, PostgreSQL, and a multi-model AI routing engine designed specifically to harness Google's Gemini family (Gemini 1.5 Flash and Gemini 1.5 Pro) for multimodal reasoning, dynamic question synthesis, and comprehensive post-interview rubric evaluation. Veyra features a cloud-agnostic architecture ready for containerized deployment on Google Cloud Run, Cloud SQL, and Google Cloud Storage.
```

### Question 5: How does your startup utilize or plan to utilize Google Cloud and Google AI?
**Answer:**
```text
Veyra AI leverages Google Cloud and Google AI across three primary operational tiers:

1. Google Gemini (Vertex AI & Google AI Studio):
   - Gemini 1.5 Flash powers real-time conversational understanding, intent classification, and low-latency follow-up questions during live interviews.
   - Gemini 1.5 Pro performs multi-turn evaluation of candidate transcript trajectories, cross-referencing verbal claims against code submissions and resume metrics to generate 5-dimension scorecards and personalized training plans.

2. Google Cloud Run:
   - Hosting containerized Next.js application workloads with automatic scale-to-zero efficiency and low-latency regional compute in us-central1.

3. Google Cloud Storage & Cloud SQL:
   - Encrypted storage of candidate resumes, interview transcript artifacts, and structured PostgreSQL evaluation data with strict multi-tenant isolation.
```

### Question 6: Current Stage and Funding Status
**Answer:**
```text
Current Stage: Live Working MVP (Active Testing)
Funding Status: Bootstrapped / Pre-Seed (Unfunded)
Program Tier Target: Start Tier ($2,000 USD credits over 2 years), with scaling eligibility to Scale / AI-First tiers upon future institutional equity rounds.
```
*(Founder Note: If your startup has received institutional equity funding from an accredited VC or partner accelerator, update this field accordingly and attach proof of investment).*

### Question 7: Google Cloud Billing Account ID
**Answer:**
```text
[INSERT_YOUR_18_CHAR_GCP_BILLING_ACCOUNT_ID_HERE]
```
*(Example format: `012345-6789AB-CDEF01` — Created in Google Cloud Console > Billing).*

### Question 8: Primary Technical & Administrative Contact Email
**Answer:**
```text
founder@veyrai.xyz
```
*(Must use an email address with your custom domain name. Free webmail providers like `@gmail.com` are not accepted).*

---

## 2. Key Reminders for the Founder Prior to Submission

1. **Google Workspace 31-Day Rule**: Ensure you have NOT paid for a Google Workspace subscription on `@veyrai.xyz` within the last 31 days. Startups receive Google Workspace credits only if the domain has no existing paid Workspace contract.
2. **Active GCP Billing Account**: Ensure a valid payment method (credit card / debit card) is attached to the Google Cloud Billing Account in Google Cloud Console. Google verifies billing accounts before issuing credits.
