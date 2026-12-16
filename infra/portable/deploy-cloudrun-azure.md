# Portable Fallback Deployment: Azure Container Apps & Google Cloud Run ($0 Free Tiers)

Use this fallback **only** if Oracle Cloud Always Free returns `Out of host capacity` for `VM.Standard.A1.Flex` in your home region.
Both options below use the same root `Dockerfile` (`PORT=8080`, Next.js standalone + `server.mjs`).

> **CRITICAL BILLING WARNING:** Unlike Oracle Cloud Always Free (which will never charge your card unless you manually upgrade to Pay-As-You-Go) and Render Free (which suspends without a card), **both Azure Container Apps and Google Cloud Run require an active billing account with a payment card**. Always configure hard caps/alerts before opening traffic to public crawlers.

---

## Option A — Azure Container Apps (Consumption Always Free Grant — Recommended Fallback)

Why Azure wins as the serverless container fallback: **100 GiB/month free outbound egress** (100x Google Cloud Run's 1 GiB North America egress limit), plus:
- `180,000 vCPU-seconds/month` (`50 vCPU-hours`) free
- `360,000 GiB-seconds/month` (`100 GiB-hours`) free
- `2,000,000 HTTP requests/month` free
- Native WebSockets and managed custom domain TLS certificates

### Billing Risk
Exceeding `100 GiB/mo` egress, `180k` vCPU-s, or `360k` GiB-s bills Pay-As-You-Go rates automatically to the linked card. Use Cloudflare proxy + static edge caching (see `docs/ORACLE_CLOUD_DEPLOYMENT_GUIDE.md` Cloudflare section) so bots and static assets never hit the container.

### Example Deploy Commands (Wait for Approval Before Enabling Billing)
```bash
# Build & push amd64 image to GitHub Container Registry (ghcr.io, free for public images or low storage)
docker buildx build --platform linux/amd64 -t ghcr.io/<OWNER>/veyra:latest --push .

# Deploy to Azure Container Apps Consumption plan with scale-to-zero (min-replicas=0)
az containerapp create \
  --name veyra-app \
  --resource-group veyra-rg \
  --environment veyra-env \
  --image ghcr.io/<OWNER>/veyra:latest \
  --target-port 8080 \
  --ingress external \
  --min-replicas 0 \
  --max-replicas 2 \
  --cpu 0.5 --memory 1.0Gi
```

---

## Option B — Google Cloud Run (Tier 1 North America Always Free + Hard Spend Cap)

Why Cloud Run is #2 fallback: supports **native hard Spend Caps** that automatically pause Cloud Run (returning `5xx`) at your budget cap instead of letting runaway traffic bill your card.

### Strict Region & Egress Rules
1. Must deploy to a **Tier 1 North America region** such as `us-central1`, `us-east1`, or `us-west1` to receive the Always Free grant (`180,000 vCPU-s`, `360,000 GiB-s`, `2,000,000 requests/month`).
2. **Egress limit is ONLY `1 GiB/month` within North America.** Always place Cloudflare Proxy (`orange-cloud`) in front of `*.run.app` and cache static paths (`/_next/static/*`, `/public/*`, static pages) aggressively at Cloudflare so container egress stays well under `1 GiB/month`.
3. Immediately enable a **Cloud Run Spend Cap** in Google Cloud Billing before switching DNS.

### Example Deploy Command (Wait for Approval Before Activating Billing)
```bash
gcloud run deploy veyra \
  --source . \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --cpu 1 \
  --memory 512Mi \
  --min-instances 0 \
  --max-instances 2 \
  --timeout 300
```
