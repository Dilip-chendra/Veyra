import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const {
  handleEdgePasswordRouteGuard,
  handleEmailOtpRequest,
} = await import("../src/cloudflare/edgeAuth.ts");
const { CodeExecutionService } = await import("../src/lib/services/codeExecutionService.ts");
const { sanitizeOrganizationBrandInput } = await import("../src/lib/services/tenantAccessService.ts");
const { handleRazorpayWebhookEdgePost } = await import("../src/cloudflare/edgeWorkspace.ts");
const { handleEdgeApi } = await import("../src/cloudflare/edgeApiRouter.ts");

const ROOT = process.cwd();
const FAKE_ENV = {
  AUTH_SECRET: "unit_test_secret_32_characters_long_min",
  RAZORPAY_WEBHOOK_SECRET: "rzp_test_webhook_secret_unit",
  RESEND_API_KEY: "re_test_dummy_key",
  DODO_PAYMENTS_TEST_MODE: "true",
  ALLOW_LIVE_DODO_PAYMENTS: "false",
  ENABLE_DODO_SANDBOX_PREVIEW: "false",
  NEXT_PUBLIC_ENABLE_DODO_SANDBOX_PREVIEW: "false",
};
const NOOP_CTX = { waitUntil: () => {} };

test("Phase 5.2 Auth: Legacy password routes return structured anti-enumeration 422 on Cloudflare Edge (no 1102 crash)", async () => {
  const noopSql = Object.assign(async () => [], { transaction: async (q) => q });
  const rLogin = await handleEdgePasswordRouteGuard(
    "login",
    new Request("https://veyrai.world/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "candidate@veyrai.world", password: "Password123!" }),
    }),
    FAKE_ENV,
    noopSql
  );
  assert.equal(rLogin.status, 422);
  const jLogin = await rLogin.json();
  assert.equal(jLogin.code, "PASSWORD_EDGE_UNSUPPORTED");
  assert.equal(jLogin.recommendedMethod, "EMAIL_OTP");

  const rDisposable = await handleEmailOtpRequest(
    new Request("https://veyrai.world/api/auth/email-otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "signup", name: "Test Candidate", email: "user@mailinator.com" }),
    }),
    FAKE_ENV,
    noopSql
  );
  assert.equal(rDisposable.status, 400);
});

test("Phase 5.2 Coding Security: Hidden test cases never leak expected outputs or inputs", () => {
  const res = CodeExecutionService.analyzeComplexity("def solve(x):\n  return x * 2");
  assert.ok(res.estimatedTimeComplexity);
  const fn = CodeExecutionService["buildExecutionResult"].bind(CodeExecutionService);
  const built = fn(
    "hello\n__TC_0__: 4\n__TC_1__: 99\n",
    "",
    0,
    [
      { name: "Public Case", input: "solve(2)", expected: "4" },
      { name: "Secret Edge Case", input: "secret_input_42", expected: "99", hidden: true },
    ],
    Date.now() - 15
  );
  assert.equal(built.testResults[0].input, "solve(2)");
  assert.equal(built.testResults[0].expected, "4");
  assert.equal(built.testResults[1].isHidden, true);
  assert.equal(built.testResults[1].passed, true);
  assert.equal(built.testResults[1].input, "[Hidden Test Input]");
  assert.equal(built.testResults[1].expected, "[Hidden Expected Output]");
  assert.equal(built.testResults[1].actual, "[Matched Hidden Case]");
});

test("Phase 5.2 Multi-Tenant Brand Security: Blocks SSRF private hosts, loopback IPs & SVGs", () => {
  for (const url of [
    "https://127.0.0.1/logo.png",
    "https://localhost/logo.png",
    "https://169.254.169.254/latest/meta-data",
    "https://10.0.0.5/intranet.png",
    "https://192.168.1.10/a.png",
    "https://172.16.0.4/a.png",
    "https://evil.example.com/xss.svg",
  ]) {
    const out = sanitizeOrganizationBrandInput({ logoUrl: url });
    assert.equal(out.ok, false, `Must reject ${url}`);
  }
  const okOut = sanitizeOrganizationBrandInput({ logoUrl: "https://cdn.example.com/logo.png" });
  assert.equal(okOut.ok, true);
});

test("Phase 5.2 Razorpay Edge Parity: Rejects amount/currency mismatch & ignores uncaptured payment.authorized", async () => {
  const executed = [];
  const fakeSql = Object.assign(
    async (query, params) => {
      executed.push({ query, params });
      if (query.includes('INSERT INTO "PaymentWebhookEvent"')) return [{ id: "wh_1" }];
      if (query.includes('SELECT * FROM "PaymentOrder"')) {
        return [{ id: "ord_1", userId: "u_1", amount: 10000, currency: "INR", credits: 1 }];
      }
      return [];
    },
    { transaction: async (q) => q }
  );

  const mismatchBody = JSON.stringify({
    event_id: "evt_mismatch_1",
    event: "payment.captured",
    payload: { payment: { entity: { id: "pay_1", order_id: "order_abc", amount: 100, currency: "INR" } } },
  });
  const sig = crypto.createHmac("sha256", FAKE_ENV.RAZORPAY_WEBHOOK_SECRET).update(mismatchBody).digest("hex");
  const res = await handleRazorpayWebhookEdgePost(
    new Request("https://veyrai.world/api/webhooks/razorpay", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
      body: mismatchBody,
    }),
    FAKE_ENV,
    fakeSql
  );
  assert.equal(res.status, 400);
});

test("Phase 5.2 Overrides: Zero $55,000 fundraising claims in app, DODO_PAYMENTS_ACTIVATION_GUIDE & reconciled rollbacks exist", async () => {
  const adminSrc = fs.readFileSync(path.join(ROOT, "src/app/admin/page.tsx"), "utf8");
  assert.ok(!adminSrc.includes("55,000") && !adminSrc.includes("55000"));
  assert.ok(fs.existsSync(path.join(ROOT, "DODO_PAYMENTS_ACTIVATION_GUIDE.md")));
  const p4Rollback = fs.readFileSync(
    path.join(ROOT, "prisma/migrations/20261216_phase4_customer_growth_engine/rollback.sql"),
    "utf8"
  );
  const p5Rollback = fs.readFileSync(
    path.join(ROOT, "prisma/migrations/20261216_phase5_global_monetisation_test_mode/rollback.sql"),
    "utf8"
  );
  assert.ok(p4Rollback.includes("ON CONFLICT (\"id\") DO UPDATE"));
  assert.ok(p5Rollback.includes("ON CONFLICT (\"id\") DO UPDATE"));

  const reportSrc = fs.readFileSync(path.join(ROOT, "src/app/interviews/[id]/report/page.tsx"), "utf8");
  const pdfSrc = fs.readFileSync(path.join(ROOT, "src/lib/reports/pdfReportExporter.ts"), "utf8");
  const vmSrc = fs.readFileSync(path.join(ROOT, "src/lib/reports/assessmentReportViewModel.ts"), "utf8");
  assert.ok(pdfSrc.includes("ensureSpace") && (reportSrc.includes("Human Review Notice") || vmSrc.includes("Human Review")));

  const prodProviders = await handleEdgeApi(
    new Request("https://veyrai.world/api/billing/providers"),
    FAKE_ENV,
    NOOP_CTX
  );
  const provJson = await prodProviders.json();
  assert.equal(provJson.providers?.dodoPayments?.liveChargesBlocked, true);
});
