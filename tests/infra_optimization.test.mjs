import dotenv from "dotenv";
import dns from "node:dns";
import net from "node:net";
dotenv.config({ path: ".env" });
dotenv.config({ path: ".env.local", override: true });
dns.setServers(["8.8.8.8", "1.1.1.1"]);

async function pickReachableNeonIp(hostname) {
  const ips = await dns.promises.resolve4(hostname).catch(() => []);
  for (const ip of ips) {
    const ok = await new Promise((resolve) => {
      const sock = net.createConnection({ host: ip, port: 5432, timeout: 1500 });
      sock.once("connect", () => { sock.destroy(); resolve(true); });
      sock.once("error", () => { sock.destroy(); resolve(false); });
      sock.once("timeout", () => { sock.destroy(); resolve(false); });
    });
    if (ok) return ip;
  }
  return ips[0] || null;
}

if (process.env.STAGING_CORE_DATABASE_URL) {
  process.env.VEYRAI_ENV = "staging";
  let stagedUrl = process.env.STAGING_CORE_DATABASE_URL;
  try {
    const u = new URL(stagedUrl);
    if (u.hostname.endsWith(".neon.tech")) {
      const endpoint = u.hostname.split(".")[0];
      const reachableIp = await pickReachableNeonIp(u.hostname);
      if (reachableIp) {
        stagedUrl = stagedUrl.replace(u.hostname, reachableIp);
        if (!stagedUrl.includes("options=")) {
          stagedUrl += (stagedUrl.includes("?") ? "&" : "?") + `options=endpoint%3D${encodeURIComponent(endpoint)}`;
        }
      }
    }
  } catch {}
  process.env.DATABASE_URL = stagedUrl;
  process.env.DIRECT_URL = stagedUrl;
} else if (process.env.ACTIVE_CORE_DOMAIN === "core_secondary" && process.env.CORE_SECONDARY_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.CORE_SECONDARY_DATABASE_URL;
}
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const { db } = await import("../src/lib/db.ts");
const { RateLimitService } = await import("../src/lib/services/rateLimitService.ts");
const { InfraMonitor } = await import("../src/lib/observability/infraMonitor.ts");
const { FoundingAccessService } = await import("../src/lib/services/foundingAccessService.ts");

test("1. RateLimitService atomic upsert + L1 hot-reject guard", async () => {
  const key = `test_infra_rl_${crypto.randomBytes(6).toString("hex")}`;
  try {
    const r1 = await RateLimitService.checkRateLimit(key, 2, 30);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    const r2 = await RateLimitService.checkRateLimit(key, 2, 30);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    const r3 = await RateLimitService.checkRateLimit(key, 2, 30);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);

    // 4th attempt should hit L1 hot-reject cache in-memory (<5ms, 0 DB round-trips)
    const t0 = performance.now();
    const r4 = await RateLimitService.checkRateLimit(key, 2, 30);
    const dt = performance.now() - t0;
    assert.equal(r4.allowed, false);
    assert.ok(dt < 20, `Expected L1 hot-reject under 20ms, took ${dt.toFixed(2)}ms`);
  } finally {
    await db.rateLimitBucket.deleteMany({ where: { key } }).catch(() => {});
  }
});

test("2. InfraMonitor tracks latencies and hit counts safely in-memory", () => {
  const route = `/api/test-infra-${crypto.randomBytes(3).toString("hex")}`;
  InfraMonitor.recordRouteHit({ route, status: 200, durationMs: 42, dbMs: 12 });
  InfraMonitor.recordRouteHit({ route, status: 500, durationMs: 120, dbMs: 40 });

  const snap = InfraMonitor.getSnapshot();
  const entry = snap.topRoutesByHits.find((r) => r.route === route);
  assert.ok(entry, "Recorded route must appear in InfraMonitor snapshot");
  assert.equal(entry.count, 2);
  assert.equal(entry.status2xx, 1);
  assert.equal(entry.status5xx, 1);
  assert.equal(entry.avgMs, 81);
  assert.equal(entry.maxMs, 120);
  assert.equal(entry.avgDbMs, 26);
});

test("3. FoundingAccessService TTL cache reuses result within window", async () => {
  FoundingAccessService.clearCache();
  const s1 = await FoundingAccessService.getRealSeatSummary();
  const t0 = performance.now();
  const s2 = await FoundingAccessService.getRealSeatSummary();
  const dt = performance.now() - t0;
  assert.equal(s1.config.offerName, s2.config.offerName);
  assert.ok(dt < 10, `Cached getRealSeatSummary took ${dt.toFixed(2)}ms`);
});

test("4. Critical Vercel Fluid CPU guardrails remain in codebase", () => {
  const root = process.cwd();
  const dbSrc = fs.readFileSync(path.join(root, "src/lib/db.ts"), "utf8");
  assert.ok(dbSrc.includes('ENABLE_RUNTIME_DB_SYNC === "true"'), "Cold-start auto-DDL must be gated behind ENABLE_RUNTIME_DB_SYNC");
  assert.ok(dbSrc.includes("pgbouncer=true"), "Neon pooler connection string must enforce pgbouncer=true");

  const navbarSrc = fs.readFileSync(path.join(root, "src/components/layout/Navbar.tsx"), "utf8");
  assert.ok(navbarSrc.includes("lastSessionCheckRef"), "Navbar must throttle/skip anonymous /api/auth/session polling");

  const liveRoomSrc = fs.readFileSync(path.join(root, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.ok(liveRoomSrc.includes("60000") && liveRoomSrc.includes("visibilityState"), "LiveRoom heartbeat must be 60s and skip hidden tabs");

  for (const staticRoute of [
    "src/app/pricing/page.tsx",
    "src/app/refer-and-earn/page.tsx",
    "src/app/tools/page.tsx",
    "src/app/tools/online-python-compiler/page.tsx",
    "src/app/sitemap-pages.xml/route.ts",
    "src/app/sitemap-resources.xml/route.ts",
  ]) {
    const content = fs.readFileSync(path.join(root, staticRoute), "utf8");
    assert.ok(content.includes('force-static'), `${staticRoute} must declare force-static`);
  }
});
