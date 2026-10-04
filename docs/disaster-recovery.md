# Veyra AI — Disaster Recovery & Business Continuity Plan

This document establishes the Recovery Time Objective (RTO), Recovery Point Objective (RPO), and cross-platform recovery procedures for Veyra AI.

---

## 1. Objectives & Metrics

- **Recovery Time Objective (RTO)**: $< 30\text{ minutes}$ for complete application recovery.
- **Recovery Point Objective (RPO)**: $< 5\text{ minutes}$ of transactional data loss.

---

## 2. Platform Failover Procedures

### Scenario: Primary Hosting Provider (Vercel) Outage
If Vercel encounters a regional or global outage:

1. **Activate Standby Container on Google Cloud Run**:
   - The pre-built image in Artifact Registry is already deployed or staged.
   - Run:
     ```bash
     gcloud run services update veyra-production --region us-central1 --min-instances 1
     ```
2. **Update DNS Records**:
   - In Cloudflare DNS management, switch the `@` and `www` CNAME records from `cname.vercel-dns.com` to `ghs.googlehosted.com` (pointing to the Cloud Run custom domain mapping).
   - TTL is set to 60 seconds to ensure immediate propagation.
3. **Verify Health**:
   - Test endpoints at `https://veyrai.xyz/api/health`.

### Scenario: Primary Relational Database (Neon) Failure
1. **Branch / Point-In-Time Restoration**:
   - Using the Neon Management Console or CLI:
     ```bash
     neon branches create --project-id misty-glade-00843390 --name recovery-branch --timestamp "2026-10-04T12:00:00Z"
     ```
   - Update `DATABASE_URL` in environment secrets to point to the new branch endpoint.
2. **Cloud SQL Replica Failover (Target Architecture)**:
   - If configured as an active read-replica or secondary hot-standby, promote the Cloud SQL instance to primary and update the connection string.

---

## 3. Communication Plan During Outages

| Phase | Audience | Message Template |
| :--- | :--- | :--- |
| **T+5m (Incident Detected)** | Internal Team | `SEV-1 Incident declared: Service degradation detected on [Service]. Failover procedures initiated.` |
| **T+15m (Failover Progress)** | Affected Candidates | `We are experiencing a temporary disruption with our voice engine. Your interview progress has been saved. Please refresh or resume via your dashboard link.` |
| **T+30m (Resolution)** | All Stakeholders | `Incident resolved: Services restored via secondary infrastructure. All session states intact.` |
