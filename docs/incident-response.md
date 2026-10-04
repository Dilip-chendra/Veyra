# Veyra AI — Incident Response & Runbooks

This document outlines incident severity classifications, escalation protocols, and operational runbooks for production operations.

---

## 1. Incident Severity Matrix

| Severity Level | Definition | Response SLA | Examples |
| :--- | :--- | :--- | :--- |
| **SEV-1 (Critical)** | Core interview capability down for all users; data corruption or critical credential exposure. | $< 15\text{ minutes}$ | Total audio stream failure across all sessions; database inaccessible. |
| **SEV-2 (Major)** | Degradation of key capability with fallback working or high latency impacting user experience. | $< 1\text{ hour}$ | Primary AI provider failure (tripping to fallback); TTS high latency ($>2\text{s}$). |
| **SEV-3 (Moderate)** | Non-blocking feature impaired; administrative or reporting dashboard delays. | $< 6\text{ hours}$ | Delay in post-interview scorecard synthesis; resume parsing timeout. |
| **SEV-4 (Minor)** | Minor cosmetic or documentation issues with no functional impact. | Next business day | Typos in candidate feedback tips; styling artifact on non-standard viewports. |

---

## 2. On-Call Escalation Path

```mermaid
flowchart TD
    Alert[Automated Alert: Cloud Monitoring / Sentry / Health Ping]
    Alert -->|SEV-1 / SEV-2| PrimaryOnCall[Primary Engineer: founder / engineering lead]
    PrimaryOnCall -->|Unresolved in 30 min| Escalation[Emergency Fallback / Cloud Platform Escalation]
```

- **Primary Contact**: Founder / Engineering Lead (`admin@veyrai.xyz`)
- **Emergency Channel**: PagerDuty / Webhook notification to engineering group

---

## 3. Operational Runbooks

### Runbook A: Primary AI Provider Outage / 429 Rate Exceeded
1. **Symptoms**: Health check `/api/health/ai` indicates degraded provider; error logs show `429 Too Many Requests` or `503 Service Unavailable`.
2. **Automated Response**: `AIProviderRouter` automatically opens circuit breaker and switches traffic:
   - Primary: Gemini $\rightarrow$ Fallback: Groq $\rightarrow$ Resilient: Cloudflare Workers AI.
3. **Manual Action**:
   - Verify rate quota in Google Cloud Console / Groq Console.
   - If quota reached, temporarily toggle `GEMINI_BILLING_MODE="PROGRAM_CREDITS"` or update API keys.

### Runbook B: Database Connection Saturation
1. **Symptoms**: Database queries throw `timeout waiting for connection from pool` or HTTP 500 on auth routes.
2. **Mitigation**:
   - Check Neon Console for active connection count.
   - Ensure `DATABASE_URL` uses the pooled endpoint connection string (`-pooler.c-7.us-east-2.aws.neon.tech`).
   - If using Cloud SQL, increase `max_connections` or restart Cloud SQL Auth Proxy sidecar.

### Runbook C: Secret Compromise / Accidental Exposure
1. **Symptoms**: Secret identified in public logs or commit history.
2. **Mitigation**:
   - Immediately rotate compromised key in provider console (Cartesia, Gemini, Groq, Neon).
   - Update Vercel Environment Variables or Google Secret Manager versions.
   - Trigger zero-downtime redeploy of the application.
   - Audit provider usage logs to detect unauthorized calls during the exposure window.
