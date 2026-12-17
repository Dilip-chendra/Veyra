# DODO PAYMENTS ACTIVATION GUIDE — VEYRAI INTERNATIONAL BILLING

> **Current Status**: Complete credential-independent international payment infrastructure is implemented across Next.js App Router and Cloudflare Edge Workers (`TEST_MODE` lock active). Live international charges remain **disabled** until Dodo merchant credentials arrive, official sandbox verification completes, international prices are Founder-approved, and separate production authorization is granted.

---

## 1. Required Dodo Dashboard Configuration
1. Sign in to the official Dodo Payments merchant dashboard.
2. Enable **Test Mode** first for staging setup (`veyra-staging.soultech351.workers.dev`).
3. Confirm merchant business profile details, supported currencies (**USD** and **EUR**), and tax/billing settings.
4. Keep **Live Mode** disabled on `veyrai.world` until Test Mode passes end-to-end and Founder release sign-off is completed.

## 2. Required API Keys and Environment Variable Names
Exact environment variable names expected by `src/lib/services/dodoPaymentsService.ts`, `src/lib/config/featureControls.ts`, `src/cloudflare/edgeDodo.ts`, and `wrangler.jsonc`:

| Variable Name | Secret? | Staging Value | Production Default (Until Approved) |
|---|---|---|---|
| `DODO_PAYMENTS_API_KEY` | **Yes** | `dodo_test_...` | Omit / empty |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | **Yes** | `whsec_...` (from Dodo Webhooks) | Omit / empty |
| `DODO_PAYMENTS_TEST_MODE` | No (`vars`) | `"true"` | `"true"` |
| `ALLOW_LIVE_DODO_PAYMENTS` | No (`vars`) | `"false"` | `"false"` |
| `ENABLE_DODO_SANDBOX_PREVIEW` | No (`vars`) | `"true"` | `"false"` |
| `NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW` | No (`vars`) | `"true"` | `"false"` |

## 3. Required Product IDs
Create four corresponding Test-Mode products in Dodo Dashboard and record each `pdt_...` ID:

- `DODO_TEST_PRODUCT_GLOBAL_SINGLE_USD` — Single Proctored Mock Interview (USD)
- `DODO_TEST_PRODUCT_GLOBAL_PACK_USD` — 4-Session Interview Pack (USD)
- `DODO_TEST_PRODUCT_GLOBAL_STARTER_EUR` — Candidate Monthly Starter Subscription (EUR)
- `DODO_TEST_PRODUCT_GLOBAL_INSTITUTE_USD` — Institutional Cohort Starter Subscription (USD)

*(Optional production live product overrides later use `DODO_PRODUCT_GLOBAL_*` only after live activation approval.)*

## 4. Test Versus Live Environment Configuration
- **Official Test Base URL**: `https://test.dodopayments.com` (resolved automatically when `DODO_PAYMENTS_TEST_MODE="true"` or `ALLOW_LIVE_DODO_PAYMENTS !== "true"`).
- **Official Live Base URL**: `https://live.dodopayments.com` (strictly blocked unless BOTH `ALLOW_LIVE_DODO_PAYMENTS === "true"` AND `DODO_PAYMENTS_TEST_MODE !== "true"` AND key does NOT start with `dodo_test_`).
- Client components and requests can NEVER override `TEST` mode into `LIVE` mode.

## 5. Webhook Endpoint Setup
Configure Dodo Payments Webhooks in Test Mode to point to:
- **Staging URL**: `https://veyra-staging.soultech351.workers.dev/api/webhooks/dodo`
- *(Later Live Production URL)*: `https://veyrai.world/api/webhooks/dodo`

Subscribe to all lifecycle events:
- `checkout.completed`
- `payment.succeeded`
- `payment.failed`
- `refund.succeeded`
- `subscription.active`
- `subscription.renewed`
- `subscription.cancelled`
- `subscription.expired`
- `subscription.on_hold`

## 6. Webhook Signing Secret Configuration
Veyrai verifies **Standard Webhooks** HMAC-SHA256 signatures (`webhook-id`, `webhook-timestamp`, `webhook-signature` with `whsec_` base64 secret, +/- 5 minute replay tolerance, constant-time signature comparison, and atomic DB deduplication on `GlobalWebhookReceipt`).

Store the signing secret via Cloudflare Workers Secrets (NEVER commit secrets to `.env` or Git):
```powershell
npx wrangler secret put DODO_PAYMENTS_WEBHOOK_SECRET --env staging
```

## 7. Cloudflare Secret Configuration
Run the following commands ONLY for `staging` until production authorization is issued:
```powershell
npx wrangler secret put DODO_PAYMENTS_API_KEY --env staging
npx wrangler secret put DODO_PAYMENTS_WEBHOOK_SECRET --env staging
npx wrangler secret put DODO_TEST_PRODUCT_GLOBAL_SINGLE_USD --env staging
npx wrangler secret put DODO_TEST_PRODUCT_GLOBAL_PACK_USD --env staging
npx wrangler secret put DODO_TEST_PRODUCT_GLOBAL_STARTER_EUR --env staging
npx wrangler secret put DODO_TEST_PRODUCT_GLOBAL_INSTITUTE_USD --env staging
```

## 8. Product Mapping Instructions
`resolveConfiguredDodoProductId(planCode, env)` in `src/lib/services/dodoPaymentsService.ts` maps internal SKU codes (`global_single_usd`, `global_pack_usd`, `global_starter_eur`, `global_institute_usd`) strictly against server-side configured environment variables. Unknown SKU codes or mismatched currencies fail validation before reaching Dodo APIs.

## 9. Actual Sandbox Testing Procedure
Once staging secrets are populated:
1. Verify `GET https://veyra-staging.soultech351.workers.dev/api/billing/providers` reports `"status": "SANDBOX_API_READY"` and `"realSandboxApiReady": true`.
2. Verify USD one-time checkout and EUR recurring checkout return an official `https://test.dodopayments.com/...` checkout URL (`isRealDodoTransaction: true`).
3. Complete test card payments inside Dodo-hosted checkout for success, decline/failure, and cancellation.
4. Confirm provider webhook delivery (`200 OK`), duplicate replay idempotency (`idempotentReplay: true`), payment reconciliation (`POST /api/billing/dodo/reconcile`), subscription cancel/upgrade/downgrade (`POST /api/billing/dodo/subscription`), refund (`POST /api/billing/dodo/refund`), and unified receipt listing (`GET /api/billing/invoices`).
5. Confirm **zero** production `InterviewEntitlement` credits or India INR `PaymentOrder` rows are affected by staging test transactions.

## 10. Production Activation Checklist (Founder Sign-Off Required)
- [ ] All Dodo KYC/KYB merchant payout requirements approved.
- [ ] Founder-approved final USD/EUR commercial pricing confirmed (replacing unapproved draft amounts).
- [ ] All real Test-Mode journeys (`USD`, `EUR`, webhooks, subscriptions, refunds, reconciliation) verified on `veyra-staging`.
- [ ] Live Dodo API keys and live product IDs stored in production `veyra` Wrangler secrets.
- [ ] `DODO_PAYMENTS_TEST_MODE="false"` and `ALLOW_LIVE_DODO_PAYMENTS="true"` explicitly approved by Founder.
- [ ] Existing Razorpay INR checkout (`/api/create-order`, `/api/verify-payment`, `/api/webhooks/razorpay`) re-verified unaffected.

## 11. Error Troubleshooting
- **`HTTP 422 DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED`**: `DODO_PAYMENTS_API_KEY` (`dodo_test_...`) or the matching `DODO_TEST_PRODUCT_*` secret is missing in Worker secrets.
- **`HTTP 403 LIVE_DODO_DISABLED` / `DODO_LIVE_BLOCKED`**: Client or webhook attempted a LIVE event while `ALLOW_LIVE_DODO_PAYMENTS` is `"false"`.
- **`HTTP 400 Invalid Dodo webhook signature`**: Ensure `DODO_PAYMENTS_WEBHOOK_SECRET` matches the exact `whsec_...` secret for that webhook endpoint and server clocks are synced within 5 minutes.
- **`HTTP 403 DODO_SANDBOX_DISABLED`**: Production `/pricing` and production Worker block Dodo sandbox endpoints for ordinary users when `ENABLE_DODO_SANDBOX_PREVIEW="false"`.

## 12. Rollback Procedure
To immediately disable international Dodo billing without disturbing Razorpay INR checkout, student interviews, or Neon PostgreSQL:
1. Set `ALLOW_LIVE_DODO_PAYMENTS="false"` and `ENABLE_DODO_SANDBOX_PREVIEW="false"` and `NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW="false"`.
2. Deploy or re-apply environment vars on Worker `veyra` (`npx wrangler deploy --env=""`).
3. Existing Razorpay INR flows, Foundry access, organisations, and saved student credits remain 100% operational.
