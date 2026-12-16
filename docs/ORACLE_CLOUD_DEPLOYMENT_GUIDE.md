# Veyrai Zero-Cost Production Guide: Oracle Cloud Always Free + Cloudflare Free

This guide explains how to deploy Veyrai on **Oracle Cloud Infrastructure (OCI) Always Free (`VM.Standard.A1.Flex`, 2 OCPUs, 12 GB RAM, 10 TB/month free egress)** behind **Cloudflare Free** for **₹0 / $0 monthly hosting cost**, preserving Google/Microsoft OAuth, Neon PostgreSQL, Razorpay webhooks, Cartesia Sonic/Ink + WebSocket STT relay (`server.mjs`), and real HTTP 404 behavior on deleted jobs.

---

## ⚠️ Golden Cost Rules (Do Not Skip)
1. **Oracle Cloud:** Create an **Always Free** account. After the 30-day Free Trial ends, **DO NOT click "Upgrade to Pay-As-You-Go"**. Stay strictly on **Always Free** so Oracle cannot charge your card.
2. **Idle VM Reclamation Policy:** Oracle can reclaim idle Always Free VMs if CPU, memory, AND network 95th-percentile utilization all stay under 20% for 7 consecutive days. Regular site traffic, health checks, and Node runtime keep it above reclamation thresholds; verify VM health weekly during early launch.
3. **Cloudflare:** Keep the domain on the **Cloudflare Free** plan. Never enable paid Workers/Argo/Load Balancing.
4. **Database:** Keep using your existing **Neon PostgreSQL Free** database (`DATABASE_URL` with `-pooler`).

---

## Step 1: Create the Oracle Always Free ARM64 VM
1. Sign up for Oracle Cloud Free Tier (card + phone verification required only for identity verification; no automatic upgrade).
2. Open **Compute → Instances → Create Instance**:
   - **Name:** `veyra-prod-arm64`
   - **Image:** Ubuntu `24.04` Minimal or Ubuntu `22.04` (`aarch64` / ARM64)
   - **Shape:** `VM.Standard.A1.Flex` (`Ampere ARM`) → set **2 OCPUs** and **12 GB RAM** *(Always Free pool allowance)*
   - **Boot Volume:** Leave default (~47–50 GB free within Always Free storage)
   - **SSH Keys:** Download and safely store the private `.key` file.
   - Click **Create**.
   - *(If your home region shows "Out of host capacity" for `VM.Standard.A1.Flex`, try creating it in another availability domain or use the fallback guide in `infra/portable/deploy-cloudrun-azure.md`.)*
3. Note the VM's **Public IPv4 Address** (optional: reserve an **Always Free Reserved Public IP** in Networking so it never changes).

---

## Step 2: Lock Down Oracle VCN Firewall
In Oracle Cloud Console → **Networking → Virtual Cloud Networks → your VCN → Security Lists → Default Security List → Ingress Rules**:
- Allow **TCP Port `22`** from your own IP (or `0.0.0.0/0` only with key-only SSH).
- Allow **TCP Ports `80` and `443`** ONLY from **Cloudflare IPv4 CIDR ranges** (listed in `infra/oracle/setup-ubuntu-arm64.sh`) so bots/attackers cannot bypass Cloudflare and hit Oracle directly.
- **Do NOT open Port `8080` publicly.** Caddy inside Docker proxies privately to `veyra:8080`.

---

## Step 3: Prepare the Ubuntu Server
Connect via SSH (`ssh -i your-key.key ubuntu@YOUR_ORACLE_IP`) and run:

```bash
git clone -b feat/cloudflare-workers-migration https://github.com/Dilip-chendra/Veyra.git /opt/veyra
cd /opt/veyra
sudo bash infra/oracle/setup-ubuntu-arm64.sh
# Log out and back in so docker group permissions apply cleanly
```

---

## Step 4: Configure Cloudflare Free & Origin SSL Certificate
1. Add/manage `veyrai.world` in **Cloudflare Dashboard (Free Plan)**.
2. **DNS Records (must wait for final switchover approval before changing production DNS!):**
   - `A` record `@` (`veyrai.world`) → `YOUR_ORACLE_PUBLIC_IP` (**Proxied / Orange Cloud ON**)
   - `CNAME` record `www` → `veyrai.world` (**Proxied / Orange Cloud ON**)
3. **SSL/TLS → Origin Server → Create Certificate:**
   - Keep default 15-year Cloudflare Origin CA certificate covering `veyrai.world` and `*.veyrai.world`.
   - Copy the **Origin Certificate** to `/opt/veyra/infra/oracle/certs/cloudflare-origin.pem`
   - Copy the **Private Key** to `/opt/veyra/infra/oracle/certs/cloudflare-origin.key` (`chmod 600`)
4. **SSL/TLS → Overview:** Set encryption mode to **Full (strict)**.
5. **Caching → Cache Rules (CRITICAL Security & Integrity Rule):**
   - **NEVER cache private or deleted-job routes.** Create bypass cache rules (`Bypass Cache`) for:
     - `/api/*`
     - `/jobs/*`
     - `/dashboard*`
     - `/admin*`
     - `/interviews*`
     - `/settings*`
     - `/profile*`
     - `/resumes*`
     - Requests containing `Cookie` header `veyra_session`
   - Optionally cache **static public HTML & assets** cleanly (`/_next/static/*`, `/ecosystem/*`, `/opengraph-image.png`, `/twitter-image.png`) — Cloudflare respects Veyrai's `Cache-Control: no-store` on `/jobs/*` and `private, no-store` on `/api/auth/session` and `/api/founding-access`.
6. **Network Settings:** Ensure **WebSockets** is toggled **ON** (enabled by default on Cloudflare Free) so `/api/cartesia/stt-relay` continues working smoothly.

---

## Step 5: Create `.env.production` Safely on the Server
Never commit `.env.production` to GitHub. Create `/opt/veyra/.env.production` with `chmod 600` containing:

```bash
NODE_ENV=production
APP_URL=https://veyrai.world
NEXT_PUBLIC_APP_URL=https://veyrai.world
AUTH_URL=https://veyrai.world
AUTH_SECRET=<rotate-and-paste-64-char-hex-secret>

# Neon PostgreSQL (use your pooled connection string)
DATABASE_URL=<neon-pooler-url>
SKIP_DB_ENSURE_SCHEMA=true

# Google & Microsoft OAuth (rotate any previously exposed client secrets first)
GOOGLE_CLIENT_ID=<client-id>
GOOGLE_CLIENT_SECRET=<rotated-secret>
GOOGLE_REDIRECT_URI=https://veyrai.world/api/auth/callback/google
MICROSOFT_CLIENT_ID=<client-id>
MICROSOFT_CLIENT_SECRET=<rotated-secret>
MICROSOFT_REDIRECT_URI=https://veyrai.world/api/auth/callback/microsoft

# AI / Voice / Payments / Sheets / Compiler keys
CARTESIA_API_KEY=<rotated-cartesia-key>
CARTESIA_ELENA_VOICE_ID=0ee8beaa-db49-4024-940d-c7ea09b590b3
CARTESIA_MARCUS_VOICE_ID=c0f43c66-9f21-4034-b485-8f1d3340d759
STRICT_FREE_MODE=true
FREE_ONLY=true
PAYMENT_REQUIRED=false
# Add GEMINI_API_KEY, GROQ_API_KEY / OPENROUTER_API_KEY, RAZORPAY_*, GOOGLE_SHEETS_* as needed
```

---

## Step 6: Build, Deploy, Verify, and Rollback
```bash
cd /opt/veyra
chmod +x infra/oracle/deploy.sh
./infra/oracle/deploy.sh
```

### Verification Checklist After Launch
1. `docker ps` shows `veyra-app (healthy)` and `veyra-caddy (Up)`.
2. `curl -I https://veyrai.world/api/health` returns `200` with `Cache-Control: no-store`.
3. Deleted jobs (`/jobs/nonexistent-id-test`) return genuine HTTP **404**.
4. Google and Microsoft OAuth redirect to `https://veyrai.world/api/auth/callback/{google|microsoft}` and create a persistent session cookie.
5. Voice interview WebSocket `/api/cartesia/stt-relay` connects cleanly (`wss://veyrai.world/api/cartesia/stt-relay`).

### Instant One-Command Rollback
If any update behaves unexpectedly:
```bash
cd /opt/veyra
./infra/oracle/deploy.sh rollback
```
This immediately switches Caddy back to the previous verified `veyra:previous` container image without rebuilding.
