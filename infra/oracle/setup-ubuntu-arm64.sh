#!/usr/bin/env bash
set -euo pipefail

# Oracle Cloud Always Free (Ubuntu 22.04/24.04 ARM64) bootstrap script.
# Locks HTTP/HTTPS ports to Cloudflare edge IPs only and installs Docker Engine.

if [[ $EUID -ne 0 ]]; then
  echo "Run as root: sudo bash infra/oracle/setup-ubuntu-arm64.sh"
  exit 1
fi

ARCH="$(uname -m)"
echo "[setup] Detected architecture: ${ARCH}"

# 1. Swapfile (4 GB) to prevent OOM during Next.js standalone Docker builds
if ! swapon --show | grep -q '/swapfile'; then
  echo "[setup] Creating 4G swapfile..."
  fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 2. System updates & security auto-patching
apt-get update -y
apt-get install -y ca-certificates curl gnupg ufw unattended-upgrades fail2ban

# 3. Install Docker Engine & Docker Compose plugin (official repo, ARM64-compatible)
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    tee /etc/apt/sources.list.d/docker.list > /dev/null
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

systemctl enable --now docker

if [[ -n "${SUDO_USER:-}" ]]; then
  usermod -aG docker "${SUDO_USER}"
fi

# 4. Docker daemon log rotation guard
mkdir -p /etc/docker
cat <<'EOF' > /etc/docker/daemon.json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "5"
  }
}
EOF
systemctl restart docker

# 5. Lock OS firewall to SSH (22) + Cloudflare-only IPv4/IPv6 ranges on 80 & 443
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment "SSH"

CF_IPV4=(
  173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22
  141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20
  197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13
  104.24.0.0/14 172.64.0.0/13 131.0.72.0/22
)
CF_IPV6=(
  2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32
  2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32
)

for cidr in "${CF_IPV4[@]}" "${CF_IPV6[@]}"; do
  ufw allow from "$cidr" to any port 80 proto tcp comment "Cloudflare HTTP"
  ufw allow from "$cidr" to any port 443 proto tcp comment "Cloudflare HTTPS"
done

ufw --force enable
ufw status verbose

echo "[setup] Oracle Ubuntu ARM64 setup complete. Remember to also restrict Oracle VCN Security List ingress on 80/443."
