import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { handleEdgeApi } from "../src/cloudflare/edgeApiRouter.ts";
import {
  handleInterviewCreatePost,
  handleInterviewStartPost,
  handleInterviewCompletePost,
  handleInterviewEvaluatePost,
} from "../src/cloudflare/edgeInterviews.ts";
import { createSessionToken } from "../src/lib/auth.ts";
import { createPrismaSqlAdapter } from "../src/lib/dbPrismaEdgeAdapter.ts";
import { db } from "../src/lib/db.ts";
import crypto from "node:crypto";

const ROOT = process.cwd();
const noopCtx = { waitUntil: () => {} };

test("Edge Router Enforces Auth on Live Interview Shell & All Interview Mutation Endpoints", async () => {
  const fakeEnv = {
    AUTH_SECRET: "test-secret-for-edge-routing-check",
    DATABASE_URL: "postgresql://user:pass@localhost.test/veyra",
    ASSETS: { fetch: async () => new Response("Not Found", { status: 404 }) },
  };

  // Unauthenticated live page redirects to login
  const livePageRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/interviews/iv_demo_123/live"),
    fakeEnv,
    noopCtx
  );
  assert.equal(livePageRes?.status, 307);
  assert.match(livePageRes?.headers.get("location") || "", /\/login\?returnUrl=/);

  const protectedEndpoints = [
    ["GET", "/api/interviews/iv_demo_123/live-data"],
    ["POST", "/api/interviews/create"],
    ["POST", "/api/interviews/iv_demo_123/start"],
    ["POST", "/api/interviews/iv_demo_123/turn"],
    ["POST", "/api/interviews/iv_demo_123/complete"],
    ["POST", "/api/interviews/iv_demo_123/evaluate"],
    ["POST", "/api/interviews/iv_demo_123/integrity-event"],
    ["POST", "/api/interviews/iv_demo_123/switch-interviewer"],
    ["POST", "/api/cartesia/tts"],
    ["POST", "/api/cartesia/stt-token"],
    ["GET", "/api/cartesia/stt-token"],
    ["POST", "/api/cartesia/agent-session"],
    ["POST", "/api/cartesia/calls/call_demo/redact"],
  ];

  for (const [method, endpoint] of protectedEndpoints) {
    const res = await handleEdgeApi(
      new Request(`https://veyra-staging.soultech351.workers.dev${endpoint}`, {
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : {},
        body: method === "POST" ? JSON.stringify({ text: "Long unauthorized TTS string exceeding 150 chars ".repeat(4) }) : undefined,
      }),
      fakeEnv,
      noopCtx
    );
    assert.equal(res?.status, 401, `${method} ${endpoint} must return 401 when unauthenticated`);
  }

  // Cartesia health & code execute handled on Edge without OpenNext fallback
  const cartesiaHealthRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/health/cartesia"),
    { ...fakeEnv, CARTESIA_API_KEY: "test_cartesia_key" },
    noopCtx
  );
  assert.equal(cartesiaHealthRes?.status, 200);
  const chJson = await cartesiaHealthRes.json();
  assert.equal(chJson.status, "configured");
  assert.equal(chJson.ttsModel, "sonic-3.6");
  assert.equal(chJson.sttModel, "ink-2");

  const webhookUnauthRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/cartesia/agent-webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-webhook-secret": "wrong_secret" },
      body: JSON.stringify({ type: "call_started" }),
    }),
    { ...fakeEnv, CARTESIA_WEBHOOK_SECRET: "expected_secret" },
    noopCtx
  );
  assert.equal(webhookUnauthRes?.status, 401);

  const codeInvalidLangRes = await handleEdgeApi(
    new Request("https://veyra-staging.soultech351.workers.dev/api/code/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.99" },
      body: JSON.stringify({ language: "ruby_disallowed", code: "puts 1" }),
    }),
    fakeEnv,
    noopCtx
  );
  assert.equal(codeInvalidLangRes?.status, 400);
});

test("Responsive Redesign & Decoupled Evaluation Contracts Across UI Components", () => {
  const liveRoomSrc = fs.readFileSync(path.join(ROOT, "src/components/interview/LiveRoom.tsx"), "utf8");
  const avatarSrc = fs.readFileSync(
    path.join(ROOT, "src/components/avatar/ProfessionalHumanInterviewer.tsx"),
    "utf8"
  );
  const reportSrc = fs.readFileSync(path.join(ROOT, "src/app/interviews/[id]/report/page.tsx"), "utf8");

  // Lazy-loading heavy studio panes
  assert.match(liveRoomSrc, /dynamic\(\s*\(\)\s*=>\s*import\(["']@\/components\/coding\/CodeEditorPane["']\)/);
  assert.match(liveRoomSrc, /dynamic\(\s*\(\)\s*=>\s*import\(["']@\/components\/whiteboard\/SystemDesignCanvas["']\)/);

  // Non-overlapping portrait: subtitle docked externally in Face-to-Face
  assert.match(avatarSrc, /hideOverlaySubtitle\?: boolean/);
  assert.match(liveRoomSrc, /hideOverlaySubtitle=\{true\}/);

  // Single CameraGazeMonitor instance (eliminates duplicate background video streams & header overlap)
  const gazeMonitorCount = (liveRoomSrc.match(/<CameraGazeMonitor/g) || []).length;
  assert.equal(gazeMonitorCount, 1, "LiveRoom must mount exactly one CameraGazeMonitor instance");

  // Minimum 44px touch targets on essential mobile controls & completion payload safety
  assert.match(liveRoomSrc, /min-h-\[44px\]/);
  assert.match(liveRoomSrc, /clientTranscript:\s*transcript/);
  assert.match(liveRoomSrc, /document\.exitFullscreen/);

  // Report page decoupled Stage 2 evaluation + retry recovery
  assert.match(reportSrc, /\/api\/interviews\/\$\{id\}\/evaluate/);
  assert.match(reportSrc, /Retry Scorecard Generation/);
  assert.match(reportSrc, /Generating Evidence-Based Scorecard/);
});

test("Live Edge Interview Completion & Decoupled Evaluation Lifecycle (Zero LLM in /complete, Idempotent /evaluate)", async (t) => {
  if (!process.env.DATABASE_URL || !process.env.AUTH_SECRET) {
    t.skip("Skipping live DB Edge interview lifecycle test without DATABASE_URL/AUTH_SECRET");
    return;
  }

  const sqlAdapter = createPrismaSqlAdapter();
  const ts = Date.now();
  const userAEmail = `test_iv_edge_a_${ts}@example.com`;
  const userBEmail = `test_iv_edge_b_${ts}@example.com`;

  const userA = await db.user.create({
    data: {
      email: userAEmail,
      name: "Edge Interview Tester A",
      passwordHash: "test_hash",
      role: "CANDIDATE",
      trustState: "EMAIL_VERIFIED",
    },
  });
  const userB = await db.user.create({
    data: {
      email: userBEmail,
      name: "Edge Interview Tester B",
      passwordHash: "test_hash",
      role: "CANDIDATE",
      trustState: "EMAIL_VERIFIED",
    },
  });

  const edgeEnv = {
    AUTH_SECRET: process.env.AUTH_SECRET,
    STRICT_FREE_MODE: "true",
    NODE_ENV: "test",
  };

  let createdInterviewId = "";
  const origFetch = globalThis.fetch;

  try {
    const tokenA = await createSessionToken({ userId: userA.id, email: userA.email, name: userA.name, role: "CANDIDATE" });
    const tokenB = await createSessionToken({ userId: userB.id, email: userB.email, name: userB.name, role: "CANDIDATE" });

    // Seed SessionRecord rows matching verifyEdgeSession's DB revocation check
    const hashToken = (t) => crypto.createHash("sha256").update(t).digest("hex");
    await db.sessionRecord.createMany({
      data: [
        {
          userId: userA.id,
          sessionTokenHash: hashToken(tokenA),
          expiresAt: new Date(Date.now() + 86400_000),
          isRevoked: false,
        },
        {
          userId: userB.id,
          sessionTokenHash: hashToken(tokenB),
          expiresAt: new Date(Date.now() + 86400_000),
          isRevoked: false,
        },
      ],
    });

    // 1. Create interview via Edge handler
    const createRes = await handleInterviewCreatePost(
      new Request("https://veyra-staging.soultech351.workers.dev/api/interviews/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
        body: JSON.stringify({ role: "Backend Systems Engineer", durationMinutes: 25, gender: "female" }),
      }),
      edgeEnv,
      noopCtx,
      sqlAdapter
    );
    assert.equal(createRes.status, 200);
    const createJson = await createRes.json();
    assert.ok(createJson.interviewId);
    createdInterviewId = createJson.interviewId;

    // 2. Reject start without mandatory consent
    const badStartRes = await handleInterviewStartPost(
      createdInterviewId,
      new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
        body: JSON.stringify({ consents: { identityCertified: false, rulesAcknowledged: false } }),
      }),
      edgeEnv,
      noopCtx,
      sqlAdapter
    );
    assert.equal(badStartRes.status, 400);

    // 3. Valid start + idempotent repeat start
    const goodStartBody = JSON.stringify({
      startOperationId: `op_${ts}`,
      consents: { identityCertified: true, rulesAcknowledged: true, cameraConsent: true, micConsent: true },
    });
    const startRes = await handleInterviewStartPost(
      createdInterviewId,
      new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
        body: goodStartBody,
      }),
      edgeEnv,
      noopCtx,
      sqlAdapter
    );
    assert.equal(startRes.status, 200);
    const startJson = await startRes.json();
    assert.equal(startJson.status, "ACTIVE_INTERVIEW");

    // 4. Tenant Isolation: User B cannot complete or evaluate User A's session
    const forbiddenComplete = await handleInterviewCompletePost(
      createdInterviewId,
      new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenB}` },
        body: "{}",
      }),
      edgeEnv,
      noopCtx,
      sqlAdapter
    );
    assert.equal(forbiddenComplete.status, 403);

    // 5. Stage 1 Completion: Verify ZERO external AI HTTP calls happen inside /complete!
    // Separate SQL transport (.neon.tech) from any external LLM / voice HTTP requests when VEYRA_TEST_NEON_FETCH is active.
    const originalFetch = globalThis.fetch;
    let externalFetchCount = 0;
    const externalUrls = [];
    globalThis.fetch = async (input, init) => {
      const urlStr = typeof input === "string" ? input : input && typeof input === "object" && "url" in input ? String(input.url) : "";
      if (urlStr.includes(".neon.tech")) {
        return originalFetch(input, init);
      }
      externalFetchCount++;
      externalUrls.push(urlStr);
      throw new Error(`Stage 1 /complete MUST NOT invoke external HTTP APIs: ${urlStr}`);
    };

    try {
      const completeBody = JSON.stringify({
        clientTranscript: [
          { role: "candidate", text: "Hi, my name is Test Candidate and I just introduced myself.", timestampSeconds: 12 },
        ],
        durationSeconds: 15,
      });
      const [comp1, comp2] = await Promise.all([
        handleInterviewCompletePost(
          createdInterviewId,
          new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/complete`, {
            method: "POST",
            headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
            body: completeBody,
          }),
          edgeEnv,
          noopCtx,
          sqlAdapter
        ),
        handleInterviewCompletePost(
          createdInterviewId,
          new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/complete`, {
            method: "POST",
            headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
            body: completeBody,
          }),
          edgeEnv,
          noopCtx,
          sqlAdapter
        ),
      ]);
      assert.equal(externalFetchCount, 0, `Stage 1 /complete must make 0 external AI HTTP calls (saw: ${externalUrls.join(",")})`);
      assert.equal(comp1.status, 200);
      assert.equal(comp2.status, 200);
      const comp1Json = await comp1.json();
      assert.equal(comp1Json.status, "COMPLETED");
      assert.equal(comp1Json.evaluationStatus, "PENDING");
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 6. Stage 2 Evaluation: Intro-only session produces honest INCOMPLETE/null score (NO fake 76!) & idempotency
    const eval1 = await handleInterviewEvaluatePost(
      createdInterviewId,
      new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
      }),
      edgeEnv,
      noopCtx,
      sqlAdapter
    );
    assert.equal(eval1.status, 200);
    const eval1Json = await eval1.json();
    assert.equal(eval1Json.evaluationStatus, "READY");
    assert.ok(eval1Json.reportId);
    assert.equal(eval1Json.report.overallScore, null, "Intro-only interview must receive null compositeScore (never 76)");

    const eval2 = await handleInterviewEvaluatePost(
      createdInterviewId,
      new Request(`https://veyra-staging.soultech351.workers.dev/api/interviews/${createdInterviewId}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `veyra_session=${tokenA}` },
      }),
      edgeEnv,
      noopCtx,
      sqlAdapter
    );
    assert.equal(eval2.status, 200);
    const eval2Json = await eval2.json();
    assert.equal(eval2Json.cached, true);
    assert.equal(eval2Json.reportId, eval1Json.reportId);
  } finally {
    globalThis.fetch = origFetch;
    if (createdInterviewId) {
      await db.interview.delete({ where: { id: createdInterviewId } }).catch(() => {});
    }
    await db.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } }).catch(() => {});
  }
});
