import "dotenv/config";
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
