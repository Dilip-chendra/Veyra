import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Phase 6 Cache Safety: Revoked demo PATCH clears isolate cache and /api/org/public disables public CDN caching", () => {
  const edgeTenantSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeTenant.ts"), "utf8");
  const patchIdx = edgeTenantSrc.indexOf("export async function handleAdminDemosPatch");
  assert.ok(patchIdx > -1, "handleAdminDemosPatch must exist");
  const patchEnd = edgeTenantSrc.indexOf("\nexport ", patchIdx + 10);
  const patchBody = edgeTenantSrc.slice(patchIdx, patchEnd > -1 ? patchEnd : patchIdx + 2500);
  assert.match(patchBody, /clearDemoEdgeCaches\(\)/, "PATCH /api/admin/demos must invalidate demoHtmlCache immediately");
  assert.match(edgeTenantSrc, /DEMO_HTML_CACHE_TTL_MS\s*=\s*5_000/, "Demo burst cache TTL must stay <= 5s");
  assert.match(edgeTenantSrc, /const cacheKey = `\$\{tokenHash\}:\$\{demo\.status\}/, "Demo HTML cache must key by live DB status/updatedAt so revocation never serves stale 200 across isolates");

  const orgPublicApiSrc = fs.readFileSync(path.join(ROOT, "src/app/api/org/public/[slug]/route.ts"), "utf8");
  assert.match(orgPublicApiSrc, /no-store/, "Public org portal API must use no-store to prevent serving suspended portals");
  assert.ok(!orgPublicApiSrc.includes("s-maxage="), "Public org portal API must never expose s-maxage shared CDN cache");
});

test("Phase 6 Security: dompurify override patched past 3.4.18, test Neon fetch blocked on prod/Vercel, and Zod arrays bounded", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.overrides?.dompurify, "^3.5.1");

  const dbSrc = fs.readFileSync(path.join(ROOT, "src/lib/db.ts"), "utf8");
  assert.match(dbSrc, /VEYRA_TEST_NEON_FETCH === "1"\s*&&\s*!process\.env\.VERCEL\s*&&\s*!dbUrl\.includes\("ep-green-tree-b50u9l0u"\)/);

  const careersSrc = fs.readFileSync(path.join(ROOT, "src/app/api/careers/applications/route.ts"), "utf8");
  assert.match(careersSrc, /programmingLanguages:\s*z\.array\(z\.string\(\)\.max\(60\)\)\.max\(30\)/);
  const featuresSrc = fs.readFileSync(path.join(ROOT, "src/app/api/org/features/route.ts"), "utf8");
  assert.match(featuresSrc, /enabledFeatures:\s*z\.array\(z\.string\(\)\.trim\(\)\.max\(40\)\)\.min\(1\)\.max\(16\)/);
});

test("Phase 6 Commercial Routes & Internal Links resolve cleanly without broken routes", () => {
  for (const routeDir of [
    "src/app/page.tsx",
    "src/app/white-label/page.tsx",
    "src/app/white-label/demo/page.tsx",
    "src/app/business/page.tsx",
    "src/app/book-demo/page.tsx",
    "src/app/jobs/page.tsx",
    "src/app/pricing/page.tsx",
    "src/app/login/page.tsx",
    "src/app/signup/page.tsx",
    "src/app/dashboard/page.tsx",
    "src/app/org/page.tsx",
    "src/app/p/[slug]/page.tsx",
    "src/app/admin/page.tsx",
    "src/app/admin/organisations/page.tsx",
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, routeDir)), `${routeDir} must exist`);
  }
});

test("Phase 6 Payment & Fundraising Guardrails stay active before launch approval", () => {
  const wrangler = fs.readFileSync(path.join(ROOT, "wrangler.jsonc"), "utf8");
  assert.match(wrangler, /"ALLOW_LIVE_DODO_PAYMENTS":\s*"false"/);
  assert.match(wrangler, /"DODO_PAYMENTS_TEST_MODE":\s*"true"/);
  assert.match(wrangler, /"ENABLE_DODO_SANDBOX_PREVIEW":\s*"false"/);
});
