# Veyrai Six-Database Operational Runbook (Phase 7)

## 1. Architecture & Authoritative Ownership Matrix

```mermaid
flowchart LR
  Edge["Cloudflare Worker Edge Fast-Path\n(.open-next/edge-api.mjs — NO mongodb import)"]
  NodeAPI["OpenNext Node Runtime\n(/api/admin/infrastructure/mongo-probe)"]
  CoreSec["DB #2 Veyrai-Core-Secondary\nNeon PostgreSQL (Authoritative Epoch #2)"]
  CorePri["DB #1 Veyra AI Primary\nNeon PostgreSQL (Fenced / Pre-2027-01-01 Recon)"]
  Assess["DB #3 Veyrai-Assessments\nNeon PostgreSQL Projection Sidecar"]
  Analytics["DB #4 Veyrai-Analytics\nHA Authority + Telemetry + MongoOutboxEvent"]
  Staging["DB #5 Veyrai-Staging\nIsolated Staging Environment"]
  Mongo["DB #6 MongoDB Atlas Cluster0 (M0)\nNon-Authoritative Operational Telemetry (Flagged OFF)"]

  Edge -->|"Auth / Interviews / Orgs / Payments"| CoreSec
  Edge -->|"HA Epoch Check & Async Outbox SQL"| Analytics
  Edge -->|"Assessment Projection Read"| Assess
  NodeAPI -->|"TLS + SCRAM Drain / Probe (When Enabled)"| Mongo
  Analytics -->|"Async Batch Drain"| NodeAPI
```

| # | Resource | Provider | Role | Authoritative Owner Of | Failover Authority |
|---|---|---|---|---|---|
| 1 | `neon_core_primary` | Neon PostgreSQL (`misty-glade-00843390`) | Fenced Primary | Historical pre-incident core (`ep-green-tree`), held fenced for post-Jan-1 reconciliation | Yes (Epoch #1, fenced) |
| 2 | `neon_core_secondary` | Neon PostgreSQL (`green-firefly-25912106`) | **Active Core Writer** | `User`, `OAuthAccount`, `SessionRecord`, `Organization`, `OrganizationMember`, `Interview`, `InterviewReport`, `Job`, `PaymentOrder`, `Subscription`, `FoundingAccessGrant` | **Yes (Epoch #2)** |
| 3 | `neon_assessments` | Neon PostgreSQL (`noisy-lab-09330277`) | Assessments Sidecar | `VeyraiDomainProjection` (assessment summary sidecar) | No |
| 4 | `neon_analytics` | Neon PostgreSQL (`long-dust-58480995`) | Analytics & HA Lock | `VeyraiHaAuthorityState`, `VeyraiHaIncidentLog`, `SiteAnalyticsDaily`, `AnalyticsLiveRollup`, **`MongoOutboxEvent`** | No |
| 5 | `neon_staging` | Neon PostgreSQL (`proud-glitter-19363674`) | Isolated Staging | All isolated `veyrai_staging_*` databases and synthetic QA entities | No |
| 6 | `mongodb_atlas` | MongoDB Atlas `Cluster0` M0 (`veyrai_operational`) | **Non-Authoritative Operational Store** | `infrastructure_health` (30d TTL), `failover_incidents` (NO TTL), `application_errors` (14d TTL, PII-redacted), `ai_usage_events` (90d TTL), `performance_metrics` (30d TTL), `report_projections` (rebuildable, NO TTL) | **NO — Isolated** |

---

## 2. Hard Safety Guarantees

1. **PostgreSQL Sovereignty**: Users, authentication, sessions, payments, interviews, scorecards, multi-tenant RLS (`Organization`), and HA epochs NEVER depend on MongoDB availability.
2. **Independent Circuit Breaker**: MongoDB failures (`AUTH_FAILURE`, `NETWORK_FAILURE`, `CONNECTION_LIMIT`, `QUOTA_WARNING`, `HIGH_LATENCY`, `UNAVAILABLE`) trip ONLY MongoDB's circuit breaker (`CIRCUIT_OPEN`, 60s cooldown) inside `src/lib/mongodb/healthAndCredits.ts`. They NEVER modify `VeyraiHaAuthorityState` or trigger PostgreSQL failover.
3. **Edge Bundle Isolation**: `src/cloudflare/edge-api.mjs` MUST NOT import the `mongodb` Node.js driver (verified: `mongodb` imports `net`/`tls`/`dns`/`child_process` unsupported by Cloudflare `browser` bundle target). All Edge-originated operational events enqueue via pure SQL into `"MongoOutboxEvent"` (`src/cloudflare/edgeMongoOutbox.ts`) and are drained by Node/server runtime (`src/app/api/admin/infrastructure/mongo-probe/route.ts`).
4. **Feature-Flagged Off by Default**: All six `MONGODB_*` flags (`MONGODB_ENABLED`, `MONGODB_TELEMETRY_ENABLED`, `MONGODB_PROCTORING_ENABLED`, `MONGODB_REPORT_PROJECTIONS_ENABLED`, `MONGODB_TRANSCRIPTS_ENABLED`, `MONGODB_SIMULATION_ENABLED`) default to `"false"`.
5. **Free-Tier Credit Protection (`M0 Free 512 MB`)**:
   - Promotional credit baseline is tracked in `FOUNDER_VERIFIED_ATLAS_CREDITS` as `MANUALLY_VERIFIED_FOUNDER_CREDIT_BASELINE`: `$500 USD` total (`$0` consumed, activated `2026-12-20`, expires `2027-12-20`), payment method **NOT attached**, backups **OFF**, auto-scaling **OFF**.
   - Automatic write shedding (`QUOTA_WARNING`, `writeEligible = false`) activates at `>= 85%` of the 512 MiB M0 cap (`STORAGE_WARNING` at `>= 70%`).

---

## 3. Incident Response & Operational Procedures

### A. MongoDB Outage / Circuit Open
- **Impact on Users**: Zero. Sign-in, OAuth, interviews, scorecards, and payments continue on Neon `Veyrai-Core-Secondary`.
- **Action**: Inspect `Founder Hub -> Infrastructure -> Probe All 6 Databases` and `/api/admin/infrastructure/mongo-probe`. Events wait safely in `"MongoOutboxEvent"` (`PENDING` / `FAILED`) up to 5 retry attempts before `DEAD_LETTER`.

### B. Dead-Letter Queue (`DEAD_LETTER`) Spike or Auth Failure
- Verify MongoDB Atlas IP Allowlist and SCRAM user credentials (NEVER set `0.0.0.0/0` in production).
- Check `deadLetterCount` via `GET /api/admin/infrastructure/mongo-probe`.
- Once credentials/network recover, trigger `POST /api/admin/infrastructure/mongo-probe` with `{ "action": "DRAIN_OUTBOX" }`.

### C. Safe Schema Rollback
- Apply `prisma/migrations/20261222_phase7_mongodb_outbox/rollback.sql` to remove `"MongoOutboxEvent"` if needed without affecting any authoritative user/org/interview/payment data.
- Disable flags cleanly by setting `MONGODB_ENABLED="false"` in Cloudflare runtime variables.

---

## 4. Mandatory Pre-Production Activation Checklist (Currently NO-GO for Prod)

Production activation of live MongoDB writes remains **NO-GO** until the Founder completes all four gates:
1. **Password Rotation**: Rotate the Atlas database user password used during initial configuration and store ONLY via encrypted Cloudflare secret (`npx wrangler secret put MONGODB_URI`).
2. **Least-Privilege DB User**: Replace `atlasAdmin` role with a dedicated role scoped strictly to `readWrite` on database `veyrai_operational` only.
3. **Network Security**: Establish an allowlisted egress relay / Atlas VPC peering / static egress strategy instead of `0.0.0.0/0`.
4. **Founder Approval**: Explicitly toggle desired `MONGODB_ENABLED` / `MONGODB_TELEMETRY_ENABLED` flags in Cloudflare after staging burn-in.
