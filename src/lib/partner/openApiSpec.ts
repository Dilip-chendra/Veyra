export function buildPartnerOpenApiSpec(baseUrl = "https://veyrai.world") {
  const serverUrl = baseUrl.replace(/\/$/, "");
  return {
    openapi: "3.1.0",
    info: {
      title: "Veyrai Partner Studio REST API",
      version: "1.0.0",
      description:
        "Programmatic multi-tenant API for creating partner cohorts, onboarding learners, authoring assessments, launching single-use hosted interviews, retrieving scorecards, analyzing resumes, and subscribing to signed webhooks.",
    },
    servers: [
      { url: serverUrl, description: "Primary Veyrai Edge Runtime" },
    ],
    security: [{ BearerApiKey: [] }],
    components: {
      securitySchemes: {
        BearerApiKey: {
          type: "http",
          scheme: "bearer",
          description: "Scoped Partner API Key (Sandbox `vyk_test_...` or Production `vyk_live_...`). Never expose in browser bundles.",
        },
      },
      schemas: {
        ApiError: {
          type: "object",
          properties: {
            error: { type: "string" },
            code: { type: "string" },
          },
          required: ["error"],
        },
        AssessmentLaunchRequest: {
          type: "object",
          properties: {
            learnerEmail: { type: "string", format: "email" },
            learnerName: { type: "string" },
            assessmentTemplateId: { type: "string" },
            cohortId: { type: "string" },
            externalLearnerId: { type: "string" },
            externalReferenceId: { type: "string" },
            callbackUrl: { type: "string", format: "uri" },
            expiresInMinutes: { type: "integer", minimum: 5, maximum: 10080, default: 60 },
          },
          required: ["learnerEmail"],
        },
      },
    },
    paths: {
      "/api/partner/v1/capabilities": {
        get: {
          summary: "Discover enabled capabilities, Cartesia voice status, and API key scopes",
          responses: { "200": { description: "Partner capability contract" } },
        },
      },
      "/api/partner/v1/learners": {
        get: { summary: "List partner-scoped learners", responses: { "200": { description: "Learner list" } } },
        post: {
          summary: "Upsert/invite a learner into the partner workspace",
          responses: { "201": { description: "Learner invited/upserted" }, "200": { description: "Existing learner synced" } },
        },
      },
      "/api/partner/v1/cohorts": {
        get: { summary: "List partner cohorts", responses: { "200": { description: "Cohort list" } } },
        post: { summary: "Create or update a partner cohort", responses: { "201": { description: "Cohort created" } } },
      },
      "/api/partner/v1/assessment-templates": {
        get: { summary: "List active Assessment Studio templates", responses: { "200": { description: "Assessment templates" } } },
        post: { summary: "Create a custom config-driven assessment template", responses: { "201": { description: "Template created" } } },
      },
      "/api/partner/v1/assessments": {
        get: { summary: "List partner assessment sessions", responses: { "200": { description: "Assessment sessions" } } },
        post: { summary: "Trigger a new idempotent assessment session for a learner", responses: { "201": { description: "Session created" } } },
      },
      "/api/partner/v1/launch": {
        post: {
          summary: "Generate a short-lived single-use replay-protected hosted launch URL",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/AssessmentLaunchRequest" } } },
          },
          responses: { "201": { description: "Hosted launch URL minted" } },
        },
      },
      "/api/partner/v1/results": {
        get: { summary: "List completed & in-progress learner assessment results", responses: { "200": { description: "Result list" } } },
      },
      "/api/partner/v1/results/{sessionId}": {
        get: {
          summary: "Retrieve detailed structured evaluation scorecard for a session",
          parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Detailed assessment result" }, "404": { description: "Session not found" } },
        },
      },
      "/api/partner/v1/webhooks": {
        get: { summary: "List registered HTTPS webhook endpoints and recent delivery attempts", responses: { "200": { description: "Webhooks & deliveries" } } },
        post: { summary: "Register an HTTPS webhook endpoint (SSRF-guarded) or trigger a test ping", responses: { "201": { description: "Registered or delivered" } } },
      },
      "/api/partner/v1/resume-analyze": {
        post: { summary: "Run deterministic 6-dimension Resume Intelligence diagnostics (no external LLM leak)", responses: { "200": { description: "ATS breakdown" } } },
      },
      "/api/partner/v1/usage": {
        get: { summary: "Fetch API key quota, partner org status, and monthly interview consumption", responses: { "200": { description: "Usage metrics" } } },
      },
      "/api/partner/v1/delta/requirements": {
        post: { summary: "Create or extract employer role skill requirements & evidence policy", responses: { "201": { description: "RoleSkillRequirement created" } } },
      },
      "/api/partner/v1/delta/evidence": {
        get: { summary: "Retrieve candidate-consented verified skill evidence", responses: { "200": { description: "Authorized SkillEvidence summary" } } },
      },
      "/api/partner/v1/delta/plan": {
        post: { summary: "Generate deterministic DELTA assessment plan (greedy set-cover)", responses: { "201": { description: "DeltaAssessmentPlan generated" } } },
      },
      "/api/partner/v1/delta/plan/{planId}/approve": {
        post: { summary: "Approve a generated DELTA assessment plan before execution", responses: { "200": { description: "Plan approved" } } },
      },
      "/api/partner/v1/delta/sessions": {
        post: { summary: "Create targeted DELTA assessment session for an approved plan", responses: { "201": { description: "DeltaAssessmentSession created" } } },
      },
      "/api/partner/v1/delta/sessions/{sessionId}": {
        get: { summary: "Retrieve completed DELTA assessment results & evidence", responses: { "200": { description: "Session results" } } },
      },
      "/api/partner/v1/delta/consent": {
        post: { summary: "Request candidate evidence sharing consent or validate a shareToken", responses: { "200": { description: "Consent instructions or scoped passport" } } },
      },
      "/api/partner/v1/delta/credentials/{credentialCode}": {
        get: { summary: "Verify portable DELTA credential authenticity & revocation status", responses: { "200": { description: "Credential verification payload" } } },
      },
    },
  };
}

export function buildPartnerPostmanCollection(baseUrl = "https://veyrai.world") {
  const host = baseUrl.replace(/\/$/, "");
  const mkReq = (name: string, method: string, path: string, body?: Record<string, unknown>) => ({
    name,
    request: {
      method,
      header: [
        { key: "Authorization", value: "Bearer {{veyrai_partner_key}}" },
        ...(body ? [{ key: "Content-Type", value: "application/json" }] : []),
      ],
      url: `${host}${path}`,
      ...(body ? { body: { mode: "raw", raw: JSON.stringify(body, null, 2) } } : {}),
    },
  });
  return {
    info: {
      name: "Veyrai Partner Studio API v1",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: [{ key: "veyrai_partner_key", value: "vyk_test_replace_me" }],
    item: [
      mkReq("1. Get Capabilities", "GET", "/api/partner/v1/capabilities"),
      mkReq("2. Create Cohort", "POST", "/api/partner/v1/cohorts", { name: "Spring Hiring Cohort", code: "SPRING_2027" }),
      mkReq("3. Upsert Learner", "POST", "/api/partner/v1/learners", {
        name: "Asha Verma",
        email: "asha.verma@example.test",
        cohortCode: "SPRING_2027",
        externalLearnerId: "ext_1001",
      }),
      mkReq("4. Mint Single-Use Hosted Launch URL", "POST", "/api/partner/v1/launch", {
        learnerEmail: "asha.verma@example.test",
        learnerName: "Asha Verma",
        externalReferenceId: "req_901",
        expiresInMinutes: 60,
      }),
      mkReq("5. Get Assessment Results", "GET", "/api/partner/v1/results"),
      mkReq("6. Analyze Resume", "POST", "/api/partner/v1/resume-analyze", {
        resumeText: "Software Engineer\nSUMMARY\nBuilt TypeScript, Next.js, and PostgreSQL APIs.\nEXPERIENCE\nBackend Engineer (2022 - Present)\n- Cut latency 42%.",
        targetRoleKey: "fullstack_nextjs_ts",
      }),
      mkReq("7. Get Usage & Quota", "GET", "/api/partner/v1/usage"),
      mkReq("8. DELTA: Create Role Requirement", "POST", "/api/partner/v1/delta/requirements", {
        jobTitle: "Senior Backend Engineer",
        jobDescriptionText: "Python, SQL, REST APIs, distributed caching, and database transactions.",
        maxEvidenceAgeDays: 180,
        allowAiAssistedEvidence: false,
      }),
      mkReq("9. DELTA: Generate Targeted Plan", "POST", "/api/partner/v1/delta/plan", {
        roleRequirementId: "drsr_replace_me",
        shareToken: "vdshr_replace_me",
        idempotencyKey: "delta-req-001",
      }),
    ],
  };
}

export function buildIntegrationGuideMarkdown(params: {
  baseUrl: string;
  orgName?: string;
  orgSlug?: string;
  keyPrefix?: string;
}) {
  const host = params.baseUrl.replace(/\/$/, "");
  const orgLabel = params.orgName || "Your Partner Platform";
  const slugLabel = params.orgSlug || "your-org-slug";
  const prefixLabel = params.keyPrefix || "vyk_test_...";

  return `# Integrate Veyrai Partner Studio with ${orgLabel}

> Generated by Veyrai Partner Studio (Zero External LLM Dependency — Always Complete & Version-Matched)

## Overview
Embed Veyrai's voice interviews, live coding checks, system design evaluations, and Resume Intelligence directly inside your LMS, ATS, campus portal, or HR SaaS platform using our versioned REST API, short-lived single-use hosted launch links, and HMAC-SHA256 webhooks.

- **Self-Service Onboarding**: \`${host}/create-organization\` (sign in, verify your email via 6-digit OTP or verified OAuth, and get an instant isolated workspace + Free Starter Sandbox \`vyk_test_...\` key without waiting for manual approval)
- **Partner Admin Portal**: \`${host}/org\` (manage cohorts, CSV imports, assessment templates, hosted launch links, API keys, and webhooks)
- **Base URL**: \`${host}\`
- **Portal Slug**: \`${host}/p/${slugLabel}\`
- **Key Prefix**: \`${prefixLabel}\` (Sandbox \`vyk_test_...\` on Free Starter Sandbox; Live \`vyk_live_...\` unlocked on upgraded paid tiers)
- **OpenAPI Spec**: \`${host}/api/partner/v1/openapi.json\`

---

## 0. Self-Service Onboarding & Free Starter Sandbox
1. Visit \`${host}/create-organization\` (optionally pass \`?type=COLLEGE_UNIVERSITY\`, \`TRAINING_ACADEMY\`, \`RECRUITMENT_AGENCY\`, \`CORPORATE_HIRING\`, or \`EDTECH_API_PARTNER\`).
2. Authenticate and verify your administrator email (mandatory OTP / verified OAuth check; no domain website required for early-stage teams).
3. Your isolated \`/org\` workspace, branded portal \`/p/${slugLabel}\`, default assessment templates, and first Sandbox key (\`vyk_test_...\`) are provisioned automatically under Free Starter Sandbox quotas.
4. Upgrade from Free Starter Sandbox when ready to unlock Production \`vyk_live_...\` API keys and higher monthly assessment volumes.

---

## 1. Environment Variables (Backend Only — Never Ship Key to Browser)
\`\`\`env
VEYRAI_BASE_URL=${host}
VEYRAI_PARTNER_API_KEY=${prefixLabel}
VEYRAI_WEBHOOK_SECRET=whsec_your_secret_from_developer_portal
\`\`\`

---

## 2. Quickstart: Mint Single-Use Hosted Launch URL (TypeScript / Next.js)
\`\`\`ts
export async function launchVeyraiAssessment(input: {
  learnerEmail: string;
  learnerName: string;
  assessmentTemplateId?: string;
  externalReferenceId?: string;
}) {
  const res = await fetch(\`\${process.env.VEYRAI_BASE_URL}/api/partner/v1/launch\`, {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.VEYRAI_PARTNER_API_KEY}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...input,
      expiresInMinutes: 60,
    }),
  });
  if (!res.ok) throw new Error(\`Veyrai launch failed: \${res.status} \${await res.text()}\`);
  return res.json() as Promise<{ launchUrl: string; sessionId: string; expiresAt: string }>;
}
\`\`\`

---

## 3. Quickstart: Python
\`\`\`python
import os, requests

resp = requests.post(
    f"{os.environ['VEYRAI_BASE_URL']}/api/partner/v1/launch",
    headers={"Authorization": f"Bearer {os.environ['VEYRAI_PARTNER_API_KEY']}"},
    json={
        "learnerEmail": "candidate@example.test",
        "learnerName": "Candidate One",
        "externalReferenceId": "ats-req-42",
        "expiresInMinutes": 60,
    },
    timeout=15,
)
resp.raise_for_status()
print(resp.json()["launchUrl"])
\`\`\`

---

## 4. Webhook Verification (HMAC-SHA256 + 5-Minute Replay Guard)
Every Veyrai webhook includes header \`X-Veyrai-Signature: t=<unix>,v1=<hmac_sha256_hex>\` signed over \`"\${t}.\${rawBody}"\`.

\`\`\`ts
import crypto from "node:crypto";

export function verifyVeyraiWebhook(rawBody: string, sigHeader: string, secret: string): boolean {
  const parts = Object.fromEntries(sigHeader.split(",").map((s) => s.trim().split("=")));
  const ts = Number(parts.t);
  const v1 = parts.v1 || "";
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(\`\${ts}.\${rawBody}\`).digest("hex");
  return expected.length === v1.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
\`\`\`

---

## 5. Prompt for AI Coding Assistants (Cursor / Codex / Claude / Antigravity)
\`\`\`text
Integrate our backend with Veyrai Partner Studio (${host}):
1. Read VEYRAI_BASE_URL, VEYRAI_PARTNER_API_KEY, and VEYRAI_WEBHOOK_SECRET from environment variables.
2. Add a server-only route POST /api/interviews/launch-veyrai that calls ${host}/api/partner/v1/launch with learnerEmail, learnerName, externalReferenceId, and returns the short-lived launchUrl to the client.
3. Add POST /api/webhooks/veyrai reading raw request text and verifying header X-Veyrai-Signature (t=...,v1=HMAC-SHA256(secret, t + "." + rawBody)) with timingSafeEqual and a 300s replay window, then storing assessment.completed scores idempotently by eventId.
4. Keep all secrets out of NEXT_PUBLIC_* / client bundles.
\`\`\`

---

## 6. VEYRAI DELTA — Adaptive Skill Verification API
- **Principle**: Verify skills once. Assess what is missing. Reduce unnecessary repeated interviews.
- **Scopes**: Write actions (\`/requirements\`, \`/plan\`, \`/plan/{planId}/approve\`, \`/sessions\`) require \`assessments:launch\` (or \`assessments:write\`); read actions (\`/evidence\`, \`/sessions/{sessionId}\`, \`/consent\`) require \`results:read\` (or \`interviews:read\`). Read scopes never authorize write mutations.
- **Flow**: \`POST /api/partner/v1/delta/requirements\` -> \`POST /api/partner/v1/delta/consent\` -> \`POST /api/partner/v1/delta/plan\` -> \`POST /api/partner/v1/delta/plan/{planId}/approve\` -> \`POST /api/partner/v1/delta/sessions\` -> \`GET /api/partner/v1/delta/sessions/{sessionId}\`.
- **Portable Credentials**: \`GET /api/partner/v1/delta/credentials/{credentialCode}\` verifies platform HMAC integrity & live revocation status for **preview credentials** (\`PREVIEW_LOCAL_HMAC_ONLY\`) prior to external DID/KMS verification.
- **Idempotency & Rate Limits**: Include \`idempotencyKey\` on \`/delta/plan\`; Partner API keys enforce \`monthlyQuota\` (\`429\`) and \`Organization.status === 'ACTIVE'\` (\`403\`).
- **Errors**: \`400 PLAN_APPROVAL_REQUIRED\`, \`403 GRANT_INACTIVE\`, \`403 DELTA_ROLLOUT_GATED\`, \`401\` invalid key, \`404\` missing session/credential.
`;
}

// Pure Edge-safe STORE-mode ZIP archive builder (zero Node fs/zlib dependency!)
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32Bytes(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function buildIntegrationZipBytes(params: {
  baseUrl: string;
  orgName?: string;
  orgSlug?: string;
  keyPrefix?: string;
}): Uint8Array {
  const te = new TextEncoder();
  const files: Array<{ name: string; content: string }> = [
    { name: "INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM.md", content: buildIntegrationGuideMarkdown(params) },
    { name: "openapi.json", content: JSON.stringify(buildPartnerOpenApiSpec(params.baseUrl), null, 2) },
    { name: "postman_collection.json", content: JSON.stringify(buildPartnerPostmanCollection(params.baseUrl), null, 2) },
    {
      name: ".env.example",
      content: `VEYRAI_BASE_URL=${params.baseUrl.replace(/\/$/, "")}\nVEYRAI_PARTNER_API_KEY=${params.keyPrefix || "vyk_test_replace_me"}\nVEYRAI_WEBHOOK_SECRET=whsec_replace_me\n`,
    },
  ];

  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const raw = te.encode(f.content);
    const nameBytes = te.encode(f.name);
    const crc = crc32Bytes(raw);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, raw.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    locals.push(local, raw);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, raw.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length + raw.length;
  }

  const centralSize = centrals.reduce((acc, b) => acc + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of locals) { out.set(part, pos); pos += part.length; }
  for (const part of centrals) { out.set(part, pos); pos += part.length; }
  out.set(eocd, pos);
  return out;
}
