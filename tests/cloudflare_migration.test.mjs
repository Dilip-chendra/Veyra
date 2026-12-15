import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resolveOAuthOrigin,
  validateAllowedOAuthOrigin,
  isSecureOrigin,
} from "../src/lib/config/origin.ts";
import { handleEdgeApi } from "../src/cloudflare/edgeApiRouter.ts";
import { handleEmailOtpRequest, handleEmailOtpVerify } from "../src/cloudflare/edgeAuth.ts";
import { BLOG_SITEMAP_POSTS, STATIC_CORE_PAGES, STATIC_TOOL_PAGES } from "../src/lib/seo/sitemapCore.ts";
import { BLOG_POSTS } from "../src/lib/data/blogPosts.ts";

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

const noopCtx = { waitUntil() {} };

test("Edge API Router: Zero-DB endpoints, canonical redirects, OAuth staging init, and unauth fast-rejects", async () => {
  const fakeEnv = {
    AUTH_SECRET: "test-auth-secret-32-chars-minimum-ok",
    GOOGLE_CLIENT_ID: "test-google-client-id",
    GOOGLE_CLIENT_SECRET: "test-google-secret-placeholder",
    MICROSOFT_CLIENT_ID: "test-ms-client-id",
    MICROSOFT_CLIENT_SECRET: "test-ms-secret-placeholder",
    CARTESIA_API_KEY: "test-cartesia-key",
    STRICT_FREE_MODE: "true",
  };

  // 1. Canonical www -> apex 308
  const wwwRes = await handleEdgeApi(
    new Request("https://www.veyrai.world/jobs?page=2", { headers: { host: "www.veyrai.world" } }),
    fakeEnv,
    noopCtx
  );
  assert.equal(wwwRes?.status, 308);
  assert.equal(wwwRes?.headers.get("location"), "https://veyrai.world/jobs?page=2");

  // 2. Capabilities & providers
  const capRes = await handleEdgeApi(new Request("https://veyra-staging.soultech351.workers.dev/api/system/capabilities"), fakeEnv, noopCtx);
  assert.equal(capRes?.status, 200);
  assert.match(capRes?.headers.get("cache-control") || "", /s-maxage=300/);
  const capJson = await capRes.json();
  assert.equal(capJson.status, "HEALTHY");
  assert.equal(capJson.engines.voice.active, "CARTESIA_SONIC_3_6");
  assert.equal(capJson.engines.stt.active, "CARTESIA_INK_2");

  const provRes = await handleEdgeApi(new Request("https://veyra-staging.soultech351.workers.dev/api/system/providers"), fakeEnv, noopCtx);
  assert.equal(provRes?.status, 200);
  assert.match(provRes?.headers.get("cache-control") || "", /s-maxage=300/);

  // 3. Google & Microsoft OAuth init on staging origin
  const googleRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/oauth/google", {
      headers: { host: "veyra-staging.soultech351.workers.dev" },
    }),
    fakeEnv,
    noopCtx
  );
  assert.equal(googleRes?.status, 307);
  const googleLoc = new URL(googleRes.headers.get("location") || "");
  assert.equal(googleLoc.hostname, "accounts.google.com");
  assert.equal(
    googleLoc.searchParams.get("redirect_uri"),
    "https://veyra-staging.soultech351.workers.dev/api/auth/callback/google"
  );
  assert.match(googleRes.headers.get("cache-control") || "", /no-store/);

  const msRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/oauth/microsoft", {
      headers: { host: "veyra-staging.soultech351.workers.dev" },
    }),
    fakeEnv,
    noopCtx
  );
  assert.equal(msRes?.status, 307);
  const msLoc = new URL(msRes.headers.get("location") || "");
  assert.equal(msLoc.hostname, "login.microsoftonline.com");
  assert.equal(
    msLoc.searchParams.get("redirect_uri"),
    "https://veyra-staging.soultech351.workers.dev/api/auth/callback/microsoft"
  );

  // 4. Unauth fast-reject guards preserve strict private no-store headers
  const dashUnauth = await handleEdgeApi(new Request("https://veyra-staging.soultech351.workers.dev/dashboard"), fakeEnv, noopCtx);
  assert.equal(dashUnauth?.status, 307);
  assert.equal(dashUnauth?.headers.get("location"), "/login?returnUrl=%2Fdashboard");
  assert.match(dashUnauth?.headers.get("cache-control") || "", /no-store/);

  const adminUnauth = await handleEdgeApi(new Request("https://veyra-staging.soultech351.workers.dev/api/admin/jobs"), fakeEnv, noopCtx);
  assert.equal(adminUnauth?.status, 401);
  assert.match(adminUnauth?.headers.get("cache-control") || "", /no-store/);

  const ttsUnauth = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/cartesia/tts", { method: "POST" }),
    fakeEnv,
    noopCtx
  );
  assert.equal(ttsUnauth?.status, 401);

  const sessionUnauth = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/session", {
      headers: { cookie: "veyra_session=invalid.jwt.token" },
    }),
    fakeEnv,
    noopCtx
  );
  assert.equal(sessionUnauth?.status, 200);
  assert.match(sessionUnauth?.headers.get("cache-control") || "", /no-store/);
  assert.deepEqual(await sessionUnauth.json(), { user: null });

  const interviewsUnauth = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/interviews/list"),
    fakeEnv,
    noopCtx
  );
  assert.equal(interviewsUnauth?.status, 401);
  assert.match(interviewsUnauth?.headers.get("cache-control") || "", /no-store/);

  // 5. Internal shell prefixes must NEVER be directly accessible (404)
  for (const internalPath of ["/_auth_shells/dashboard.html", "/_edge_shells/jobs-list.html", "/edge-shell/jobs-list", "/edge-shell/dashboard"]) {
    const blocked = await handleEdgeApi(
      new Request(`https://veyra-staging.soultech351.workers.dev${internalPath}`),
      fakeEnv,
      noopCtx
    );
    assert.equal(blocked?.status, 404, `Must block direct access to ${internalPath}`);
  }

  // 6. Logout clears session cookie with Max-Age=0 & Email OTP rejects malformed payloads
  const logoutRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/logout", { method: "POST" }),
    fakeEnv,
    noopCtx
  );
  assert.equal(logoutRes?.status, 200);
  assert.match(logoutRes?.headers.get("set-cookie") || "", /Max-Age=0/);
  assert.match(logoutRes?.headers.get("cache-control") || "", /no-store/);

  const otpBadEmail = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    }),
    { ...fakeEnv, DATABASE_URL: "postgresql://user:pass@localhost.test/veyra" },
    noopCtx
  );
  assert.equal(otpBadEmail?.status, 400);

  const otpBadCode = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com", code: "abc" }),
    }),
    { ...fakeEnv, DATABASE_URL: "postgresql://user:pass@localhost.test/veyra" },
    noopCtx
  );
  assert.equal(otpBadCode?.status, 400);

  const sessionsUnauth = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/auth/sessions", { method: "DELETE" }),
    fakeEnv,
    noopCtx
  );
  assert.equal(sessionsUnauth?.status, 401);
});

test("Static Asset Allowlist Safety & Blog Sitemap Metadata Parity", () => {
  const optSrc = fs.readFileSync(path.join(ROOT, "scripts", "optimize-opennext-worker.mjs"), "utf8");
  const publicAllowlistBlock = optSrc.slice(
    optSrc.indexOf("PUBLIC_STATIC_HTML_ALLOWLIST"),
    optSrc.indexOf("AUTH_SHELL_ALLOWLIST")
  );
  const sensitiveExclusions = [
    '"dashboard.html"',
    '"admin.html"',
    '"settings.html"',
    '"profile.html"',
    '"jobs.html"',
    '"sitemap.xml.body"',
    '"sitemap-jobs.xml.body"',
    '"sitemap-categories.xml.body"',
    '"sitemap-companies.xml.body"',
    '"sitemap-index.xml.body"',
  ];
  for (const item of sensitiveExclusions) {
    assert.equal(publicAllowlistBlock.includes(item), false, `Public allowlist must NOT expose ${item}`);
  }
  assert.equal(fs.existsSync(path.join(ROOT, "wrangler.jsonc")), true);
  assert.equal(optSrc.includes("edge-shells.mjs"), true, "Auth/Edge shells must be bundled privately in edge-shells.mjs, never public assets");
  assert.ok(STATIC_CORE_PAGES.length >= 25);
  assert.ok(STATIC_TOOL_PAGES.length >= 5);
  assert.deepEqual(
    BLOG_SITEMAP_POSTS,
    BLOG_POSTS.map((p) => ({ slug: p.slug, publishedDate: p.publishedDate }))
  );
});

test("Email OTP Lifecycle, Bcrypt Preservation, Replay Lockout, Suspension & Logout Revocation", async (t) => {
  if (
    !process.env.DATABASE_URL ||
    !process.env.AUTH_SECRET ||
    process.env.SKIP_DB_TESTS === "true" ||
    process.env.DATABASE_URL.includes("@localhost:5432/ci_db")
  ) {
    t.skip("Skipping live DB Email OTP lifecycle test without live DATABASE_URL/AUTH_SECRET");
    return;
  }

  const { db } = await import("../src/lib/db.ts");
  const { createPrismaSqlAdapter } = await import("../src/lib/dbPrismaEdgeAdapter.ts");
  const sqlAdapter = createPrismaSqlAdapter();
  const email = `test_otp_edge_${Date.now()}@example.com`;
  const sentinelPasswordHash = "$2b$12$preservedLegacyHashDoNotErase0000000000000000000000";
  const edgeEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY || "re_test_mock_key",
  };

  await db.user.deleteMany({ where: { email } }).catch(() => {});
  const createdUser = await db.user.create({
    data: {
      email,
      passwordHash: sentinelPasswordHash,
      name: "Email OTP Edge Tester",
      role: "CANDIDATE",
      trustState: "IDENTITY_UNVERIFIED",
    },
  });

  const origFetch = globalThis.fetch;
  let capturedOtp = "";
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://api.resend.com/emails")) {
      const payload = JSON.parse(String(init?.body || "{}"));
      const match = String(payload.html || "").match(/\b(\d{6})\b/);
      if (match) capturedOtp = match[1];
      return new Response(JSON.stringify({ id: "email_test_mock_1" }), { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    // 1. Enumeration protection on unknown email (returns 200 generic message, creates no user)
    const unknownRes = await handleEmailOtpRequest(
      new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({ email: `unknown_${Date.now()}@example.com` }),
      }),
      edgeEnv,
      sqlAdapter
    );
    assert.equal(unknownRes?.status, 200);

    // 2. Request OTP for real isolated user
    const reqRes = await handleEmailOtpRequest(
      new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
        body: JSON.stringify({ email }),
      }),
      edgeEnv,
      sqlAdapter
    );
    assert.equal(reqRes?.status, 200);
    assert.match(capturedOtp, /^\d{6}$/, "Resend payload must contain generated 6-digit OTP");

    // 3. Reject wrong OTP cleanly
    const wrongOtp = capturedOtp === "000000" ? "111111" : "000000";
    const badVerify = await handleEmailOtpVerify(
      new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
        body: JSON.stringify({ email, code: wrongOtp }),
      }),
      edgeEnv,
      sqlAdapter
    );
    assert.equal(badVerify?.status, 401);

    // 4. Valid OTP issues session cookie & preserves existing bcrypt hash intact
    const goodVerify = await handleEmailOtpVerify(
      new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
        body: JSON.stringify({ email, code: capturedOtp }),
      }),
      edgeEnv,
      sqlAdapter
    );
    assert.equal(goodVerify?.status, 200);
    const setCookie = goodVerify?.headers.get("set-cookie") || "";
    const tokenMatch = setCookie.match(/veyra_session=([^;]+)/);
    assert.ok(tokenMatch?.[1], "Valid Email OTP verify must set HttpOnly veyra_session cookie");
    const sessionCookieHeader = `veyra_session=${tokenMatch[1]}`;

    const refreshedUser = await db.user.findUnique({ where: { id: createdUser.id } });
    assert.equal(refreshedUser?.passwordHash, sentinelPasswordHash, "Existing bcrypt hash MUST remain untouched");
    assert.equal(refreshedUser?.trustState, "EMAIL_VERIFIED");

    // 5. Replay protection: reusing the same OTP immediately fails with 401
    const replayRes = await handleEmailOtpVerify(
      new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
        body: JSON.stringify({ email, code: capturedOtp }),
      }),
      edgeEnv,
      sqlAdapter
    );
    assert.equal(replayRes?.status, 401, "Replaying single-use OTP must fail");

    // 6. Verify DB session validation & immediate revocation via SessionRecord
    const { verifySessionToken } = await import("../src/lib/auth.ts");
    const { SessionSecurityService } = await import("../src/lib/services/sessionSecurityService.ts");
    const activeClaims = await verifySessionToken(tokenMatch[1]);
    assert.equal(activeClaims?.email, email);

    await SessionSecurityService.revokeAllUserSessions(createdUser.id);
    const revokedClaims = await verifySessionToken(tokenMatch[1]);
    assert.equal(revokedClaims, null, "Session validation MUST reject revoked SessionRecord immediately");

    // 7. Per-email RateLimitBucket enforcement: 3/15m allowed, 4th request rejected with 429
    for (let i = 0; i < 2; i++) {
      const rOk = await handleEmailOtpRequest(
        new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/request", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.12" },
          body: JSON.stringify({ email }),
        }),
        edgeEnv,
        sqlAdapter
      );
      assert.equal(rOk?.status, 200);
    }
    const rBlocked = await handleEmailOtpRequest(
      new Request("https://veyra-staging.soultech351.workers.dev/api/auth/email-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.12" },
        body: JSON.stringify({ email }),
      }),
      edgeEnv,
      sqlAdapter
    );
    assert.equal(rBlocked?.status, 429, "4th Email OTP request within 15 minutes must be rate-limited (429)");
  } finally {
    globalThis.fetch = origFetch;
    await db.rateLimitBucket.deleteMany({
      where: {
        OR: [
          { key: { contains: "198.51.100." } },
          { key: { contains: email } },
        ],
      },
    }).catch(() => {});
    await db.user.delete({ where: { id: createdUser.id } }).catch(() => {});
  }
});
