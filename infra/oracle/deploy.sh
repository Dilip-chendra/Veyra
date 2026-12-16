#!/usr/bin/env bash
set -euo pipefail

# Safe deploy + automatic rollback script for Oracle Cloud Always Free Docker host.
# Usage:
#   ./infra/oracle/deploy.sh           # Build new image, deploy, verify health, rollback on failure
#   ./infra/oracle/deploy.sh rollback  # Immediately revert to veyra:previous

ACTION="${1:-deploy}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${APP_DIR}"

if [[ ! -f ".env.production" ]]; then
  echo "[error] Missing .env.production in ${APP_DIR}. Create it with chmod 600 before deploying."
  exit 1
fi

if [[ ! -f "infra/oracle/certs/cloudflare-origin.pem" || ! -f "infra/oracle/certs/cloudflare-origin.key" ]]; then
  echo "[error] Missing Cloudflare Origin CA cert/key in infra/oracle/certs/."
  exit 1
fi

rollback() {
  if docker image inspect veyra:previous >/dev/null 2>&1; then
    echo "[rollback] Restoring previous image veyra:previous..."
    docker tag veyra:previous veyra:latest
    docker compose up -d --no-build veyra caddy
    echo "[rollback] Previous container restored."
  else
    echo "[rollback] No veyra:previous image available."
    exit 1
  fi
}

if [[ "${ACTION}" == "rollback" ]]; then
  rollback
  exit 0
fi

# Save current running image as rollback target
if docker image inspect veyra:latest >/dev/null 2>&1; then
  docker tag veyra:latest veyra:previous
fi

echo "[deploy] Building veyra:latest..."
docker compose build veyra

echo "[deploy] Starting veyra and caddy..."
docker compose up -d veyra caddy

echo "[deploy] Waiting for healthy status (up to 60s)..."
for i in $(seq 1 20); do
  STATUS="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' veyra-app 2>/dev/null || echo "unknown")"
  if [[ "${STATUS}" == "healthy" ]]; then
    echo "[deploy] veyra-app is healthy."
    docker image prune -f >/dev/null 2>&1 || true
    exit 0
  fi
  echo "[deploy] Attempt ${i}/20: status=${STATUS}"
  sleep 3
done

echo "[deploy] Health check failed! Showing recent logs and triggering automatic rollback..."
docker logs --tail 50 veyra-app || true
rollback
exit 1
