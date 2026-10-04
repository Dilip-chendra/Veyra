# Google for Startups Cloud Program — Founder Action Checklist

This checklist contains the explicit, step-by-step actions that the founder must execute to complete the application process for the Google for Startups Cloud Program.

---

## 1. What NOT to Do (Critical Pitfalls)

> [!CAUTION]
> **DO NOT purchase a paid Google Workspace subscription on your domain (`@veyrai.xyz`) right now!**  
> Google's official program policy states that startups are only eligible for Google Workspace credits if the domain has **NOT** had an active paid Google Workspace contract within the past **31 days**. If you buy Workspace before your application is approved, you will forfeit this benefit.

> [!WARNING]
> **DO NOT apply using a personal `@gmail.com` address.**  
> Google automatically rejects applications submitted with consumer webmail accounts. The application contact email MUST be on your corporate domain (e.g., `founder@veyrai.xyz`).

> [!IMPORTANT]
> **DO NOT claim venture funding or investor backing unless legally finalized.**  
> Pre-funded or bootstrapped startups are eligible for the **Start Tier ($2,000 USD)** credits. Only claim the **Scale Tier ($200,000)** or **AI-First Tier ($350,000)** if you have verified equity financing documents from an accredited VC or partner accelerator.

---

## 2. Pre-Application Setup Checklist (Step-by-Step)

### Step 1: Set Up Domain Email Routing
- Set up MX records for `@veyrai.xyz` using a free or forwarding service (e.g., Cloudflare Email Routing, Zoho Mail free tier, or standard cPanel webmail).
- Ensure you can send and receive emails from `founder@veyrai.xyz` or `admin@veyrai.xyz`.

### Step 2: Create a Google Cloud Account & Billing ID
1. Navigate to the [Google Cloud Console](https://console.cloud.google.com/).
2. Sign in using your corporate email (`founder@veyrai.xyz`) or your linked Google Account.
3. Open **Billing** $\rightarrow$ **Manage Billing Accounts** $\rightarrow$ **Create Account**.
4. Enter your company name, business address, and attach a valid credit or debit card for identity verification.
5. Once created, copy the **Billing Account ID** (format: `XXXXXX-XXXXXX-XXXXXX`, 18 characters).

### Step 3: Verify Your Website & Live Staging
1. Ensure `https://veyrai.xyz` (or the Vercel staging preview `https://veyra-three-mu.vercel.app`) loads quickly without errors.
2. Confirm that public pages (Landing, About, Pricing, Privacy Policy, Terms) are accessible.

---

## 3. Submitting the Application

1. Open the official application portal: [Google for Startups Cloud Program Application](https://cloud.google.com/startup).
2. Open [`docs/google-startups-application-pack.md`](file:///c:/Users/admin/Downloads/Git%20Uploads/Veyra/docs/google-startups-application-pack.md) in your editor.
3. Copy and paste the verified responses into each matching field on the Google form.
4. Input your 18-character Google Cloud Billing Account ID from Step 2.
5. Submit the application.

---

## 4. Post-Approval Onboarding (What to Do When Accepted)

1. **Verify Credit Receipt**: Check your Google Cloud Billing Console to confirm the credit grant (e.g., \$2,000 USD) has been applied.
2. **Activate Gemini Billing Mode**: In Vercel or your `.env` configuration, update:
   ```ini
   GEMINI_BILLING_MODE="PROGRAM_CREDITS"
   ```
3. **Claim Google Workspace Benefit**: Follow the approval email instructions to redeem your Google Workspace startup license.
4. **Deploy Standby Cloud Run Containers**: Follow [`docs/deployment.md`](file:///c:/Users/admin/Downloads/Git%20Uploads/Veyra/docs/deployment.md) to initialize your backup Google Cloud Run service.
