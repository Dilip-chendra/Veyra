import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

console.log("Running Client Error Resilience & Reliability Tests...\n");

// Test 1: Verify Error Boundaries Exist and Export Default React Components
{
  console.log("Test 1: Verify existence of root and route error boundaries");
  const requiredFiles = [
    "src/app/error.tsx",
    "src/app/global-error.tsx",
    "src/app/jobs/error.tsx",
    "src/app/tools/error.tsx",
    "src/app/interviews/error.tsx",
    "src/app/dashboard/error.tsx",
    "src/components/common/GlobalClientErrorMonitoring.tsx",
    "src/app/api/monitor/error/route.ts",
  ];

  requiredFiles.forEach((f) => {
    assert.ok(fs.existsSync(f), `Required file ${f} must exist`);
    const content = fs.readFileSync(f, "utf8");
    if (f.endsWith("error.tsx") || f.endsWith("Monitoring.tsx")) {
      assert.ok(
        content.includes('"use client"') || content.includes("'use client'"),
        `${f} must be a client component`
      );
    }
  });
  console.log("  [PASS] All 8 error boundaries and monitoring components verified on disk.");
}

// Test 2: Verify Stale Chunk Recovery Logic in Error Boundaries
{
  console.log("\nTest 2: Verify ChunkLoadError and deployment skew detection logic");
  const rootErrorContent = fs.readFileSync("src/app/error.tsx", "utf8");
  const recoveryContent = fs.readFileSync("src/components/ui/ErrorRecovery.tsx", "utf8");
  assert.ok(rootErrorContent.includes("MinimalPageRecovery"), "Root error boundary must delegate to MinimalPageRecovery");
  assert.ok(recoveryContent.includes("ChunkLoadError"), "Must detect ChunkLoadError");
  assert.ok(recoveryContent.toLowerCase().includes("loading chunk"), "Must detect Loading chunk failure");
  assert.ok(recoveryContent.includes("sessionStorage"), "Must use sessionStorage safeguard");
  assert.ok(recoveryContent.includes("window.location.reload"), "Must allow controlled reload");
  assert.ok(recoveryContent.includes("Try Again"), "Must offer Try Again");
  assert.ok(rootErrorContent.includes("Return Home"), "Must offer Return Home");

  const globalErrorContent = fs.readFileSync("src/app/global-error.tsx", "utf8");
  assert.ok(globalErrorContent.includes("<html"), "Global error must render html root");
  assert.ok(globalErrorContent.includes("<body"), "Global error must render body root");
  console.log("  [PASS] Stale chunk recovery and fallback UI logic verified.");
}

// Test 3: Verify GlobalClientErrorMonitoring Integration in Root Layout
{
  console.log("\nTest 3: Verify GlobalClientErrorMonitoring mounted in root layout");
  const layoutContent = fs.readFileSync("src/app/layout.tsx", "utf8");
  assert.ok(
    layoutContent.includes("GlobalClientErrorMonitoring"),
    "Root layout must import and render GlobalClientErrorMonitoring"
  );
  assert.ok(
    layoutContent.includes("<GlobalClientErrorMonitoring />") ||
    layoutContent.includes("<GlobalClientErrorMonitoring/>"),
    "Root layout must render <GlobalClientErrorMonitoring />"
  );
  console.log("  [PASS] GlobalClientErrorMonitoring correctly mounted in root layout.");
}

// Test 4: Verify Hydration-Safe State in Navbar
{
  console.log("\nTest 4: Verify Navbar does not access localStorage in useState initializer");
  const navbarContent = fs.readFileSync("src/components/layout/Navbar.tsx", "utf8");
  assert.ok(
    !navbarContent.includes("useState<UserSession | null>(() =>"),
    "Navbar must not use dynamic localStorage initializer inside useState that causes SSR mismatch"
  );
  assert.ok(
    navbarContent.includes("useState<UserSession | null>(initialSession || null)"),
    "Navbar must initialize with initialSession || null for SSR match"
  );
  console.log("  [PASS] Navbar session state is strictly hydration-safe.");
}

// Test 5: Verify Safe Data Defaults in JobsPortalClient
{
  console.log("\nTest 5: Verify JobsPortalClient safeData guards against null data");
  const jobsPortalContent = fs.readFileSync("src/app/jobs/JobsPortalClient.tsx", "utf8");
  assert.ok(
    jobsPortalContent.includes("safeData"),
    "JobsPortalClient must define safeData fallback"
  );
  assert.ok(
    jobsPortalContent.includes("safeData.jobs"),
    "JobsPortalClient must use safeData.jobs"
  );
  assert.ok(
    jobsPortalContent.includes("safeData.categories"),
    "JobsPortalClient must use safeData.categories"
  );
  console.log("  [PASS] JobsPortalClient protects against null/undefined API responses.");
}

// Test 6: Verify Privacy and Sanitization in Error Monitoring Route
{
  console.log("\nTest 6: Verify error monitoring route privacy and sanitization");
  const monitorRouteContent = fs.readFileSync("src/app/api/monitor/error/route.ts", "utf8");
  assert.ok(
    monitorRouteContent.includes("cleanMessage"),
    "Monitoring route must sanitize message length"
  );
  assert.ok(
    monitorRouteContent.includes("cleanStack"),
    "Monitoring route must sanitize stack length"
  );
  assert.ok(
    monitorRouteContent.includes("db.adminAuditLog.create"),
    "Monitoring route logs to adminAuditLog"
  );
  console.log("  [PASS] Error monitoring route enforces privacy boundaries.");
}

console.log("\n✅ ALL 6 CLIENT ERROR RESILIENCE TESTS PASSED!\n");
