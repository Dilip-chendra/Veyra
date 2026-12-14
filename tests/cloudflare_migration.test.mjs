import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resolveOAuthOrigin,
  validateAllowedOAuthOrigin,
  isSecureOrigin,
} from "../src/lib/config/origin.ts";

function mockRequest(url, headersObj = {}) {
  return {
    headers: new Headers(headersObj),
    nextUrl: new URL(url),
  };
}

const ROOT = process.cwd();

test("Cloudflare OAuth Origin Resolution: Supports production, workers.dev, and localhost safely", () => {
  // 1. Cloudflare workers.dev preview/deployment URL (even if internal URL is http://localhost)
  const reqWorkers = mockRequest("http://localhost/api/auth/oauth/google", {
    "x-forwarded-host": "veyra.soultech351.workers.dev",
    "x-forwarded-proto": "https",
  });
  assert.equal(resolveOAuthOrigin(reqWorkers), "https://veyra.soultech351.workers.dev");

  // 2. Production custom domain apex + www normalization
  const reqProd = mockRequest("http://127.0.0.1/api/auth/oauth/google", {
    "x-forwarded-host": "www.veyrai.world",
    "x-forwarded-proto": "https",
  });
  assert.equal(resolveOAuthOrigin(reqProd), "https://veyrai.world");

  // 3. Direct host header on veyrai.world
  const reqApex = mockRequest("http://internal-worker/api/auth/callback/google", {
    host: "veyrai.world",
  });
  assert.equal(resolveOAuthOrigin(reqApex), "https://veyrai.world");

  // 4. Local development on port 3000
  const reqLocal = mockRequest("http://localhost:3000/api/auth/oauth/google", {
    host: "localhost:3000",
  });
  assert.equal(resolveOAuthOrigin(reqLocal), "http://localhost:3000");
  assert.equal(isSecureOrigin("http://localhost:3000"), false);
  assert.equal(isSecureOrigin("https://veyrai.world"), true);

  // 5. Reject spoofed x-forwarded-host (open redirect / host poisoning defense)
  const reqSpoofed = mockRequest("https://veyrai.world/api/auth/oauth/google", {
    "x-forwarded-host": "evil.attacker.com",
    host: "veyrai.world",
  });
  assert.equal(resolveOAuthOrigin(reqSpoofed), "https://veyrai.world");

  assert.equal(validateAllowedOAuthOrigin("https://evil.com"), null);
  assert.equal(
    validateAllowedOAuthOrigin("https://veyra.soultech351.workers.dev"),
    "https://veyra.soultech351.workers.dev"
  );
  assert.equal(
    validateAllowedOAuthOrigin("https://veyra-staging.soultech351.workers.dev"),
    "https://veyra-staging.soultech351.workers.dev"
  );
});

test("Wrangler & OpenNext Configuration: Single wrangler.jsonc with keep_vars=true and zero secrets", () => {
  const wranglerPath = path.join(ROOT, "wrangler.jsonc");
  const duplicateTomlPath = path.join(ROOT, "wrangler.toml");
  const openNextPath = path.join(ROOT, "open-next.config.ts");

  assert.ok(fs.existsSync(wranglerPath), "wrangler.jsonc must exist");
  assert.equal(fs.existsSync(duplicateTomlPath), false, "Must not have duplicate wrangler.toml");
  assert.ok(fs.existsSync(openNextPath), "open-next.config.ts must exist");

  const rawWrangler = fs.readFileSync(wranglerPath, "utf8");
  // Strip // line comments before JSON.parse
  const parsed = JSON.parse(rawWrangler.replace(/^\s*\/\/.*$/gm, ""));

  assert.equal(parsed.name, "veyra");
  assert.equal(parsed.main, ".open-next/worker.js");
  assert.equal(parsed.keep_vars, true, "keep_vars MUST be true so dashboard vars are not wiped");
  assert.ok(parsed.compatibility_flags.includes("nodejs_compat"));
  assert.equal(parsed.assets?.directory, ".open-next/assets");
  assert.equal(parsed.assets?.binding, "ASSETS");

  // Strict check: NO secrets allowed inside wrangler.jsonc
  const forbiddenKeys = [
    "AUTH_SECRET",
    "DATABASE_URL",
    "GOOGLE_CLIENT_SECRET",
    "MICROSOFT_CLIENT_SECRET",
    "CARTESIA_API_KEY",
    "CLOUDFLARE_API_KEY",
    "GEMINI_API_KEY",
    "GROQ_API_KEY",
    "GITHUB_TOKEN",
    "GOOGLE_SHEETS_PRIVATE_KEY",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "RESEND_API_KEY",
    "FIRECRAWL_API_KEY",
    "HUGGINGFACE_API_KEY",
    "MISTRAL_API_KEY",
    "OPENROUTER_API_KEY",
  ];
  for (const key of forbiddenKeys) {
    assert.equal(Object.prototype.hasOwnProperty.call(parsed.vars || {}, key), false, `Secret ${key} must not be in wrangler.jsonc`);
  }
});

test("Security & Hardcoded Credential Redaction: Zero hardcoded OAuth or Razorpay live secrets in source", () => {
  const filesToCheck = [
    "src/app/api/auth/oauth/google/route.ts",
    "src/app/api/auth/callback/google/route.ts",
    "src/app/api/auth/oauth/microsoft/route.ts",
    "src/app/api/auth/callback/microsoft/route.ts",
    "src/lib/services/razorpayService.ts",
    "src/components/checkout/RazorpayCheckoutButton.tsx",
    "PRODUCT_AUDIT_REPORT.md",
  ];

  const leakedPatterns = [
    /GOCSPX-[A-Za-z0-9_-]{8,}/,
    /t~F8Q~[A-Za-z0-9._-]{8,}/,
    /whsec_[A-Za-z0-9_]{8,}/,
    /rzp_live_[A-Za-z0-9]{8,}/,
    /sk_car_[A-Za-z0-9]{8,}/,
    /npg_[A-Za-z0-9]{6,}/,
    /cfut_[A-Za-z0-9]{8,}/,
    /github_pat_[A-Za-z0-9_]{8,}/,
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of leakedPatterns) {
      assert.equal(pat.test(content), false, `Sensitive literal matching ${pat} found in ${rel}`);
    }
  }
});
