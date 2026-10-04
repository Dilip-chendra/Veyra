# Google for Startups Cloud Program — Founder Action Pack

**Audience**: Startup Founder / Executive  
**Responsibility Notice**:  
*The tasks in this document are strictly administrative, legal, and commercial actions that can only be executed by the startup founder. The AI coding assistant (Antigravity) has NOT completed these tasks and CANNOT complete them.*

---

## 1. Founder Verification Tasks (Pre-Application)

| Action Item | Description | How the Founder Must Verify | Status |
| :--- | :--- | :--- | :---: |
| **1. Verify Startup Founding Date** | Confirm the legal incorporation date or initial founding date of the startup. | Check corporate certificate of incorporation or company formation records. (Must be within 5-10 years for Google eligibility). | **`FOUNDER ACTION REQUIRED`** |
| **2. Verify Funding Status** | Confirm whether the entity is unfunded/bootstrapped (Start Tier: \$2,000) or has verified institutional equity (Scale Tier: \$200,000 / AI Tier: \$350,000). | Review investment agreements (SAFE, Convertible Note, Series Seed equity). Bootstrapped startups apply under the Pre-Funded Start Tier. | **`FOUNDER ACTION REQUIRED`** |
| **3. Verify Prior Google Cloud Credits** | Confirm that the company has not received more than \$4,000 in Google Cloud startup credits previously. | Check historical Google Cloud Billing accounts associated with your entity or founders. | **`FOUNDER ACTION REQUIRED`** |
| **4. Create GCP Billing Account ID** | Generate an active 18-character Billing Account ID linked to a verified payment method. | 1. Navigate to https://console.cloud.google.com/billing<br>2. Click **Create Account**<br>3. Add company details and payment card<br>4. Record the 18-digit ID (`XXXXXX-XXXXXX-XXXXXX`). | **`FOUNDER ACTION REQUIRED`** |
| **5. Configure Business Domain Email** | Establish email receiving and sending capability on `@veyrai.xyz`. | 1. Ensure `https://veyrai.xyz` DNS is pointed to Vercel/Cloudflare<br>2. Set up MX records for `founder@veyrai.xyz`<br>3. Send a test email to confirm receipt.<br>*(Note: Google rejects generic @gmail.com applicant emails).* | **`FOUNDER ACTION REQUIRED`** |
| **6. Google Workspace Precaution** | Do NOT purchase a paid Google Workspace subscription prior to application approval. | Official Google policy requires domains to NOT have had an active paid Google Workspace contract in the prior 31 days to receive the startup Workspace benefit. | **`FOUNDER ACTION REQUIRED`** |
| **7. Verify Public Website Availability** | Ensure the public landing page and legal disclosures are live and accessible. | Verify `https://veyra-three-mu.vercel.app` (or `https://veyrai.xyz` once DNS resolves) loads cleanly on desktop and mobile. | **`FOUNDER ACTION REQUIRED`** |
| **8. Review Business Model & Growth Narrative** | Review the monetization structure and target customer description. | Confirm that pricing tiers and hiring team value propositions in `docs/google-startups-application-pack.md` match your company vision. | **`FOUNDER ACTION REQUIRED`** |
| **9. Review Application Responses** | Review the prepared technical responses in the application pack. | Open `docs/google-startups-application-pack.md` and ensure all factual statements accurately represent your product. | **`FOUNDER ACTION REQUIRED`** |
| **10. Submit Official Application** | Submit the application through Google's official startup portal. | Go to https://cloud.google.com/startup, fill in the verified answers, and submit. | **`FOUNDER ACTION REQUIRED`** |

---

## 2. Post-Application & Approval Actions

1. **Monitor Email Inbox**: Watch for verification communications from the Google for Startups team sent to `founder@veyrai.xyz`.
2. **Apply Credit Grant**: Once approved, log in to Google Cloud Console > Billing and confirm the startup credit coupon has been linked to your Billing Account.
3. **Redeem Google Workspace Startup Benefit**: Follow the redemption link in Google's acceptance email to activate up to 12 months of free Google Workspace Business Plus.
4. **Notify Engineering**: Inform the development team so they can switch the production environment variable `AI_BILLING_MODE="PROGRAM_CREDITS"`.
