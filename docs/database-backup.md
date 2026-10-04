# Veyra AI — Database Backup & Recovery Strategy

This document establishes the persistence, backup automation, and restore drills for Veyra's PostgreSQL database infrastructure across Neon and Google Cloud SQL.

---

## 1. Backup Strategies by Infrastructure Engine

### 1.1 Neon Serverless PostgreSQL (Active Production)
- **Continuous WAL Archiving**: Neon continuously archives write-ahead logs (WAL) to S3-compatible cloud storage.
- **Point-In-Time Restore (PITR)**: Provides granular recovery down to the second within the retention window (up to 7 days on production tier).
- **Instant Branching**: Instant copy-on-write branches can be spawned in $< 1\text{ second}$ to verify data integrity without disturbing production queries.

### 1.2 Google Cloud SQL for PostgreSQL (Target Architecture)
- **Automated Daily Backups**: Daily full physical backup snapshot taken during low-traffic maintenance window (03:00 UTC).
- **Binary Logging / WAL Archiving**: High-availability WAL archiving enabled for 7-day point-in-time recovery.
- **Retention Period**: 7 daily snapshots retained automatically.

---

## 2. Logical Export Automation (`pg_dump`)

In addition to managed platform backups, Veyra supports scheduled logical SQL dumps for platform-independent disaster recovery.

### Automated Backup Script (`scripts/backup_database.sh`)

```bash
#!/usr/bin/env bash
set -euo pipefail

TIMESTAMP=$(date -u +"%Y%m%d_%H%M%SZ")
BACKUP_FILE="/tmp/veyra_backup_${TIMESTAMP}.dump"
GCS_BUCKET="gs://veyra-database-backups"

echo "[Backup] Starting pg_dump for Veyra database..."
pg_dump "${DATABASE_URL}" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="${BACKUP_FILE}"

echo "[Backup] Uploading backup to Google Cloud Storage: ${GCS_BUCKET}..."
gsutil cp "${BACKUP_FILE}" "${GCS_BUCKET}/"

echo "[Backup] Cleaning up temporary dump file..."
rm -f "${BACKUP_FILE}"

echo "[Backup] Database backup completed successfully: ${TIMESTAMP}"
```

---

## 3. Restoration Drill Procedure

Every quarter, the engineering team executes a non-destructive restoration drill:
1. Export the latest logical dump or spin up a restore branch from production timestamp $T-1\text{h}$.
2. Run database migration tests:
   ```bash
   npx prisma migrate status
   ```
3. Run the adversarial data integrity test suite:
   ```bash
   node tests/e2e_live_neon_adversarial.test.mjs
   ```
4. Verify that 100% of candidate profiles, turns, and scores match expected hashes.
