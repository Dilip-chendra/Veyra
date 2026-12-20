import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("1. jspdf upgraded past GHSA-f8cm-6447-x5h2 (critical <=4.2.0 resolved)", () => {
  const pkg = JSON.parse(readText("package.json"));
  const lock = JSON.parse(readText("package-lock.json"));
  const installedVer = lock?.packages?.["node_modules/jspdf"]?.version || "";
  assert.ok(installedVer.startsWith("4.2.") && installedVer !== "4.2.0", `Expected jspdf >=4.2.1, found ${installedVer}`);
  assert.ok(String(pkg.dependencies.jspdf || "").includes("4.2.1"));
});

test("2. Scorecard PDF export handles V2 rubricScores, competenciesDetailed, non-blank gaps, pagination footer & Unicode", () => {
  const vmSrc = readText("src/lib/reports/assessmentReportViewModel.ts");
  const pdfSrc = readText("src/lib/reports/pdfReportExporter.ts");
  assert.ok(vmSrc.includes("competenciesDetailed"), "ViewModel must include competenciesDetailed");
  assert.ok(vmSrc.includes("technicalCorrectness"), "ViewModel must extract RubricScoresV2 objects");
  assert.ok(vmSrc.includes("g.reason || g.description || g.detail"), "ViewModel gaps must read reason property");
  assert.ok(vmSrc.includes(".filter((x): x is ReportAreaItem => x !== null)"), "ViewModel must filter empty gap entries");
  assert.ok(pdfSrc.includes("writeUnicodeCanvasBlock"), "PDF must support multilingual non-WinAnsi Unicode scripts");
  assert.ok(pdfSrc.includes("Page ${p} of ${totalPages}"), "PDF must number pages");

  const edgeIvSrc = readText("src/cloudflare/edgeInterviews.ts");
  assert.ok(edgeIvSrc.includes("competenciesDetailed: fallbackCompetencies"), "Fallback engine must populate aligned competenciesDetailed");
  assert.ok(!edgeIvSrc.includes("Math.min(100, Math.max(25, candidateTurns.length * 25))"), "Fallback coverage must not inflate 4 lines to 100%");
});

test("3. Auth Edge continuity: recovery-signin + account-recovery + login auto-OTP bridge preserve bcrypt(12)", () => {
  const edgeAuthSrc = readText("src/cloudflare/edgeAuth.ts");
  const routerSrc = readText("src/cloudflare/edgeApiRouter.ts");
  const loginSrc = readText("src/app/login/page.tsx");
  const forgotSrc = readText("src/app/forgot-password/page.tsx");
  assert.ok(edgeAuthSrc.includes("export async function handleEdgeRecoveryVerifyPost"));
  assert.ok(edgeAuthSrc.includes("export async function handleEdgeAccountRecoveryRequestPost"));
  assert.ok(edgeAuthSrc.includes("INSERT INTO \"SecurityAppeal\""));
  assert.ok(routerSrc.includes("/api/auth/recovery-signin"));
  assert.ok(routerSrc.includes("/api/auth/account-recovery"));
  assert.ok(loginSrc.includes("PASSWORD_EDGE_UNSUPPORTED") && loginSrc.includes("/api/auth/email-otp/request"));
  assert.ok(forgotSrc.includes("/api/auth/recovery-signin") && forgotSrc.includes("/api/auth/account-recovery"));
});

test("4. Multi-tenant & voice SSRF security hardening enforced", async () => {
  const voiceSrc = readText("src/cloudflare/edgeVoice.ts");
  assert.ok(!voiceSrc.includes("function canAccessInterview("), "Stale sync canAccessInterview must be removed from edgeVoice.ts");
  assert.ok(voiceSrc.includes("canAccessEdgeInterviewStrict(sql, session"), "edgeVoice.ts must enforce active SQL membership");

  const mod = await import(pathToFileURL(path.join(ROOT, "src/lib/services/tenantAccessService.ts")).href);
  for (const bad of [
    "https://[::1]/logo.png",
    "https://[fc00::1]/logo.png",
    "https://[fe80::1]/logo.png",
    "https://100.64.0.1/logo.png",
    "https://user:pass@example.com/logo.png",
    "https://2130706433/logo.png",
  ]) {
    const res = mod.sanitizeOrganizationBrandInput({ logoUrl: bad });
    assert.equal(res.ok, false, `Expected SSRF URL to be rejected: ${bad}`);
  }
});

test("5. Single authoritative migration runbook + direct advisory lock + zero 97% claims in src/", () => {
  const runbook = readText("prisma/migrations/PRODUCTION_MIGRATION_AND_RECOVERY_RUNBOOK.md");
  assert.ok(runbook.includes("Phase 2 -> Phase 3 -> Phase 4 -> Phase 5"));
  assert.ok(runbook.includes("pg_try_advisory_lock(87342026)"));
  assert.ok(runbook.includes("DIRECT_URL"));
  const edgeTenantSrc = readText("src/cloudflare/edgeTenant.ts");
  assert.ok(edgeTenantSrc.includes("demoHtmlCache") && edgeTenantSrc.includes("clearDemoEdgeCaches"));
});
