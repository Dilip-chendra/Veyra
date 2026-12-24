import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Phase 6.1 AI Evaluation: Edge fallback removes word-count scoring (no synthetic 61/100) and uses ASSESSMENT_PENDING_REVIEW", () => {
  const edgeInterviewsSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeInterviews.ts"), "utf8");
  assert.ok(
    !edgeInterviewsSrc.includes("const dynamicRating = Math.min(4.2, Math.max(2.0"),
    "Heuristic word-count fallbackScore formula (producing 61/100) must be removed"
  );
  assert.ok(
    !edgeInterviewsSrc.includes("const fallbackScore = Math.round((dynamicRating / 5) * 100)"),
    "Synthetic word-count fallbackScore calculation must not exist"
  );
  assert.match(edgeInterviewsSrc, /export function buildEdgeReportPayload/);
  assert.match(edgeInterviewsSrc, /assessmentStatus:\s*"ASSESSMENT_PENDING_REVIEW"/);
  assert.match(edgeInterviewsSrc, /overallScore:\s*null/);
  assert.match(edgeInterviewsSrc, /authorizeExternalLlmExecution/);
  assert.match(edgeInterviewsSrc, /maxTotalBudgetMs:\s*16500/);

  const typesSrc = fs.readFileSync(path.join(ROOT, "src/types/index.ts"), "utf8");
  assert.match(typesSrc, /"ASSESSMENT_PENDING_REVIEW"/);

  const reportPageSrc = fs.readFileSync(path.join(ROOT, "src/app/interviews/[id]/report/page.tsx"), "utf8");
  assert.match(reportPageSrc, /isPendingReview/);
  assert.match(reportPageSrc, /PENDING AI \/ HUMAN REVIEW/);
  assert.match(reportPageSrc, /Regenerate Scorecard/);
});

test("Phase 6.1 Multi-Tenant Cache Isolation: /api/org/public/[slug] blocks SUSPENDED/REJECTED and disables shared CDN caching", () => {
  const edgeTenantSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeTenant.ts"), "utf8");
  const fnIdx = edgeTenantSrc.indexOf("export async function handlePublicOrgPortalGet");
  assert.ok(fnIdx > -1, "handlePublicOrgPortalGet must exist");
  const nextFnIdx = edgeTenantSrc.indexOf("\nexport ", fnIdx + 10);
  const fnBody = edgeTenantSrc.slice(fnIdx, nextFnIdx > -1 ? nextFnIdx : fnIdx + 2000);

  assert.match(fnBody, /org\.status === "SUSPENDED" \|\| org\.status === "REJECTED"/);
  assert.match(fnBody, /PRIVATE_NO_STORE_HEADERS/);
  assert.ok(!fnBody.includes("s-maxage="), "handlePublicOrgPortalGet must never emit public s-maxage CDN caching headers");

  const adminPatchIdx = edgeTenantSrc.indexOf("export async function handleAdminOrganisationPatch");
  const adminPatchEnd = edgeTenantSrc.indexOf("\nexport ", adminPatchIdx + 10);
  const adminPatchBody = edgeTenantSrc.slice(adminPatchIdx, adminPatchEnd > -1 ? adminPatchEnd : adminPatchIdx + 2800);
  assert.match(adminPatchBody, /invalidateEdgeSessionCache/);
  assert.match(adminPatchBody, /clearDemoEdgeCaches/);

  const edgeDodoSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeDodo.ts"), "utf8");
  const checkoutIdx = edgeDodoSrc.indexOf("export async function handleDodoCheckoutEdgePost");
  assert.ok(checkoutIdx > -1, "handleDodoCheckoutEdgePost must exist");
  const checkoutEnd = edgeDodoSrc.indexOf("\nexport ", checkoutIdx + 10);
  const checkoutBody = edgeDodoSrc.slice(checkoutIdx, checkoutEnd > -1 ? checkoutEnd : checkoutIdx + 4000);
  assert.match(checkoutBody, /JOIN "Organization" o ON o\."id" = m\."orgId"/);
  assert.match(checkoutBody, /orgStatus === "SUSPENDED"/);
});

test("Phase 6.1 Dodo Safety & CI Coverage: Test mode stays isolated and workflow validates Phase 6.1 branch & tests", () => {
  const wrangler = fs.readFileSync(path.join(ROOT, "wrangler.jsonc"), "utf8");
  assert.match(wrangler, /"DODO_PAYMENTS_TEST_MODE":\s*"true"/);
  assert.match(wrangler, /"ALLOW_LIVE_DODO_PAYMENTS":\s*"false"/);
  assert.match(wrangler, /"ENABLE_DODO_SANDBOX_PREVIEW":\s*"false"/);

  const ciYml = fs.readFileSync(path.join(ROOT, ".github/workflows/ci.yml"), "utf8");
  assert.match(ciYml, /feat\/phase6-1-production-activation/);
  assert.match(ciYml, /tests\/phase6_1_production_activation\.test\.mjs/);
});
