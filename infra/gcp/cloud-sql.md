# Google Cloud SQL for PostgreSQL — Sizing & Migration Specification

## Overview

Veyra uses Prisma ORM with standard PostgreSQL primitives (foreign keys, cascading deletes, JSON columns, indices, and timestamps). The database layer is 100% portable between **Neon PostgreSQL** and **Google Cloud SQL for PostgreSQL 16**.

## Cloud SQL Instance Sizing

- **Database Engine**: PostgreSQL 16
- **Tier**: `db-custom-2-7680` (2 vCPU, 7.5 GiB RAM) for production, or `db-f1-micro` / `db-g1-small` for staging/testing
- **Storage**: 20 GiB SSD with automatic storage increase enabled
- **High Availability**: Regional with automatic failover (Production) / Zonal (Staging)
- **Automated Backups**: Enabled (daily at 02:00 UTC, 7-day retention)
- **Point-in-Time Recovery (PITR)**: Enabled (WAL archiving)

## Connection Architecture

### 1. Cloud SQL Auth Proxy (Recommended for local / container testing)

```bash
cloud-sql-proxy $PROJECT_ID:us-central1:veyra-pg --port 5432
```

### 2. Cloud Run Unix Socket Connection (Zero Public IP Exposure)

When deployed on Cloud Run in the same GCP project:

```env
DATABASE_URL="postgresql://veyra_user:PASSWORD@/veyra_db?host=/cloudsql/PROJECT_ID:us-central1:veyra-pg&sslmode=disable"
```

## Migration Execution

When migrating data from Neon to Cloud SQL:

```bash
# 1. Export schema and data from Neon
pg_dump "$NEON_DATABASE_URL" --format=c --file=veyra_backup.dump

# 2. Restore into Cloud SQL instance
pg_restore -d "$CLOUDSQL_DATABASE_URL" --clean --no-owner veyra_backup.dump

# 3. Synchronize Prisma Client migrations
npx prisma db push
```
