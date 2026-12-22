import test from "node:test";
import assert from "node:assert/strict";
import {
  attemptAutomaticCoreFailover,
  classifyDatabaseError,
  evaluateOrExecuteFailback,
  executeAnalyticsSafe,
  getAuthoritySnapshotSync,
  getDomainMetricsSnapshot,
  getDomainSql,
  getFailoverCoreSql,
  getQuotaThresholdLevel,
  resetDomainMetricsForTests,
  updateDomainOfficialQuota,
  verifyCoreSecondaryPromotionSafety,
} from "../src/cloudflare/edgeDbRouter.ts";
import { handleInterviewCompletePost } from "../src/cloudflare/edgeInterviews.ts";
import { SignJWT } from "jose";

const url = (endpoint, db = "neondb") =>
  `postgresql://test:invalid@${endpoint}-pooler.c-9.us-east-2.aws.neon.tech/${db}?sslmode=require`;

const PRIMARY = url("ep-green-tree-b50u9l0u");
const SECONDARY = url("ep-plain-resonance-bnfwnmcw");
const ASSESSMENTS = url("ep-delicate-dust-bo9if7hx");
const ANALYTICS = url("ep-calm-rice-boyozplh");

const BASE_PROD_ENV = {
  CORE_PRIMARY_DATABASE_URL: PRIMARY,
  DATABASE_URL: PRIMARY,
  CORE_SECONDARY_DATABASE_URL: SECONDARY,
  ASSESSMENT_PROJECTION_DATABASE_URL: ASSESSMENTS,
  ANALYTICS_PROJECTION_DATABASE_URL: ANALYTICS,
  AUTO_FAILOVER_ENABLED: "true",
  ALLOW_CORE_SECONDARY_PROMOTION: "true",
  AUTH_SECRET: "test-auth-secret-32-chars-minimum-ok",
};

function makeFakeSql(handler) {
  const fn = (q, params = []) => {
    const queryStr = Array.isArray(q) ? q.join("") : String(q);
    return Promise.resolve(handler(queryStr, params));
  };
  fn.transaction = async (queries) => {
    const out = [];
    for (const q of queries) {
      out.push(await q);
    }
    return out;
  };
  return fn;
}

test("1. Classifies Neon HTTP 402 quota exceeded, 53300 pool exhaustion, timeout, and SQL errors accurately", () => {
  assert.equal(classifyDatabaseError(new Error("HTTP status 402: exceeded the quota")).category, "QUOTA_EXHAUSTED");
  assert.equal(classifyDatabaseError(new Error("HTTP status 402: exceeded the quota")).retryableOnFailover, true);
  assert.equal(classifyDatabaseError(Object.assign(new Error("too many clients"), { code: "53300" })).category, "POOL_EXHAUSTED");
  assert.equal(classifyDatabaseError(new Error("connection timeout exceeded")).category, "CONNECTION_TIMEOUT");
  assert.equal(classifyDatabaseError(new Error("duplicate key value violates unique constraint")).retryableOnFailover, false);
});

test("2. Quota thresholds map 50/75/85/90/95/100 accurately and open circuit breaker at 100%", () => {
  resetDomainMetricsForTests();
  assert.equal(getQuotaThresholdLevel(49), 0);
  assert.equal(getQuotaThresholdLevel(52), 50);
  assert.equal(getQuotaThresholdLevel(78), 75);
  assert.equal(getQuotaThresholdLevel(86), 85);
  assert.equal(getQuotaThresholdLevel(92), 90);
  assert.equal(getQuotaThresholdLevel(97), 95);
  assert.equal(getQuotaThresholdLevel(101.77), 100);

  updateDomainOfficialQuota("core_primary", 101.77);
  const snap = getDomainMetricsSnapshot(BASE_PROD_ENV, "core_primary");
  assert.equal(snap.circuitState, "QUOTA_EXHAUSTED");
  assert.equal(snap.writable, false);
});

test("3. Automatic failover promotes verified Core Secondary on HTTP 402 and retries operation once", async () => {
  resetDomainMetricsForTests();
  let primaryCalls = 0;
  let secondaryCalls = 0;
  let coordEpoch = 1;
  let coordWriter = "core_primary";

  const fakePrimary = makeFakeSql(() => {
    primaryCalls++;
    throw new Error('Server error (HTTP status 402): {"message":"Your account or project has exceeded the quota."}');
  });
  const fakeSecondary = makeFakeSql((q) => {
    secondaryCalls++;
    if (q.includes("AS users")) return [{ users: 778, migrations: 8 }];
    return [{ id: "usr_real_1", email: "student@example.com" }];
  });
  const fakeCoord = makeFakeSql((q, params) => {
    if (q.includes(`FROM "VeyraiHaAuthorityState"`)) {
      return [{ activeWriter: coordWriter, epoch: coordEpoch, fencedDomainsJson: "[]", maintenanceDomainsJson: "[]" }];
    }
    if (q.includes(`UPDATE "VeyraiHaAuthorityState"`)) {
      if (params[0] === coordEpoch && coordWriter === "core_primary") {
        coordWriter = "core_secondary";
        coordEpoch += 1;
        return [{ activeWriter: coordWriter, epoch: coordEpoch }];
      }
      return [];
    }
    return [];
  });

  const sql = getFailoverCoreSql(BASE_PROD_ENV, {
    primarySqlOverride: fakePrimary,
    secondarySqlOverride: fakeSecondary,
    coordSqlOverride: fakeCoord,
  });
  const rows = await sql(`SELECT "id", "email" FROM "User" WHERE "id" = $1 LIMIT 1`, ["usr_real_1"]);
  assert.equal(rows[0].email, "student@example.com");
  assert.equal(primaryCalls, 1);
  assert.ok(secondaryCalls >= 2); // 1 safety check + 1 retried query
  const auth = getAuthoritySnapshotSync(BASE_PROD_ENV);
  assert.equal(auth.activeWriter, "core_secondary");
  assert.equal(auth.epoch, 2);
  assert.ok(auth.fencedDomains.includes("core_primary"));

  // Next query routes straight to active Core Secondary without hitting dead Primary!
  const prevPrimaryCalls = primaryCalls;
  await sql(`SELECT "id" FROM "User" LIMIT 1`);
  assert.equal(primaryCalls, prevPrimaryCalls);
});

test("4. Concurrent failover storm triggers CAS atomic promotion only once without split-brain", async () => {
  resetDomainMetricsForTests();
  let casUpdates = 0;
  let coordEpoch = 1;
  let coordWriter = "core_primary";

  const fakeSecondary = makeFakeSql((q) => {
    if (q.includes("AS users")) return [{ users: 778, migrations: 8 }];
    return [{ ok: 1 }];
  });
  const fakeCoord = makeFakeSql((q, params) => {
    if (q.includes(`FROM "VeyraiHaAuthorityState"`)) {
      return [{ activeWriter: coordWriter, epoch: coordEpoch, fencedDomainsJson: "[]", maintenanceDomainsJson: "[]" }];
    }
    if (q.includes(`UPDATE "VeyraiHaAuthorityState"`)) {
      if (params[0] === coordEpoch && coordWriter === "core_primary") {
        casUpdates++;
        coordWriter = "core_secondary";
        coordEpoch += 1;
        return [{ activeWriter: coordWriter, epoch: coordEpoch }];
      }
      return [];
    }
    return [];
  });

  const [a, b, c] = await Promise.all([
    attemptAutomaticCoreFailover(BASE_PROD_ENV, new Error("402 quota exceeded"), { coordSqlOverride: fakeCoord, secondarySqlOverride: fakeSecondary }),
    attemptAutomaticCoreFailover(BASE_PROD_ENV, new Error("402 quota exceeded"), { coordSqlOverride: fakeCoord, secondarySqlOverride: fakeSecondary }),
    attemptAutomaticCoreFailover(BASE_PROD_ENV, new Error("402 quota exceeded"), { coordSqlOverride: fakeCoord, secondarySqlOverride: fakeSecondary }),
  ]);

  assert.equal(a.promoted, true);
  assert.equal(b.promoted, true);
  assert.equal(c.promoted, true);
  assert.equal(casUpdates, 1);
  assert.equal(a.epoch, 2);
  assert.equal(b.epoch, 2);
});

test("5. Rejects promotion of empty/stale or unreachable Secondary (no fake accounts; enters degraded mode)", async () => {
  resetDomainMetricsForTests();
  const emptySecondary = makeFakeSql(() => [{ users: 0, migrations: 0 }]);
  const safety = await verifyCoreSecondaryPromotionSafety(BASE_PROD_ENV, emptySecondary);
  assert.equal(safety.eligible, false);
  assert.equal(safety.reason, "UNSAFE_FOR_PROMOTION_EMPTY_USER_STORE");

  const outcome = await attemptAutomaticCoreFailover(BASE_PROD_ENV, new Error("402 quota exceeded"), {
    secondarySqlOverride: emptySecondary,
  });
  assert.equal(outcome.promoted, false);
  assert.equal(outcome.activeWriter, "core_primary");
  assert.equal(outcome.degradedFallbackActive, true);
});

test("6. Controlled failback enforces hysteresis, 5 stability checks, reconciliation, and explicit approval", async () => {
  resetDomainMetricsForTests();
  const promotedEnv = {
    ...BASE_PROD_ENV,
    ACTIVE_CORE_DOMAIN: "core_secondary",
    CORE_PRIMARY_FENCED: "true",
    ACTIVE_PROMOTION_EPOCH: "2",
  };
  const healthyPrimary = makeFakeSql(() => [{ users: 780 }]);

  for (let i = 1; i <= 4; i++) {
    const step = await evaluateOrExecuteFailback(promotedEnv, { primarySqlOverride: healthyPrimary });
    assert.equal(step.status, "STABILIZING");
    assert.equal(step.stableChecks, i);
  }

  const unrec = await evaluateOrExecuteFailback(promotedEnv, {
    primarySqlOverride: healthyPrimary,
    reconciliationVerified: false,
  });
  assert.equal(unrec.status, "BLOCKED_RECONCILIATION");

  const ready = await evaluateOrExecuteFailback(promotedEnv, {
    primarySqlOverride: healthyPrimary,
    reconciliationVerified: true,
    manualApproval: false,
  });
  assert.equal(ready.status, "READY_FOR_APPROVAL");

  const done = await evaluateOrExecuteFailback(promotedEnv, {
    primarySqlOverride: healthyPrimary,
    reconciliationVerified: true,
    manualApproval: true,
  });
  assert.equal(done.status, "FAILED_BACK");
  assert.equal(done.activeWriter, "core_primary");
  assert.equal(done.epoch, 3);
});

test("7. Fenced Core Primary refuses mutating writes after promotion", async () => {
  resetDomainMetricsForTests();
  const promotedEnv = {
    ...BASE_PROD_ENV,
    ACTIVE_CORE_DOMAIN: "core_secondary",
    CORE_PRIMARY_FENCED: "true",
    ACTIVE_PROMOTION_EPOCH: "2",
  };
  const primaryClient = getDomainSql(promotedEnv, "core_primary");
  await assert.rejects(
    () => primaryClient(`INSERT INTO "User" ("id") VALUES ('bad')`),
    /FENCED_WRITE_BLOCKED/
  );
  await assert.rejects(
    () => primaryClient.transaction([]),
    /FENCED_WRITE_BLOCKED/
  );
});

test("8. Assessment completion protects student submissions (explicit 503 on DB error & idempotent replay)", async () => {
  resetDomainMetricsForTests();
  const token = await new SignJWT({
    userId: "u_student_1",
    email: "student@example.test",
    name: "Test Student",
    role: "CANDIDATE",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(BASE_PROD_ENV.AUTH_SECRET));

  let failCommit = true;
  const mockSql = (q) => {
    const str = Array.isArray(q) ? q.join("") : String(q);
    if (str.includes(`FROM "SessionRecord"`)) {
      return Promise.resolve([{ id: "s1", userId: "u_student_1", isRevoked: false, expiresAt: new Date(Date.now() + 60_000).toISOString(), lastActiveAt: new Date().toISOString() }]);
    }
    if (str.includes(`FROM "User"`)) {
      return Promise.resolve([{ id: "u_student_1", email: "student@example.test", name: "Test Student", role: "CANDIDATE", orgId: null, emailVerified: new Date().toISOString(), trustState: "EMAIL_VERIFIED" }]);
    }
    if (str.includes(`FROM "Interview"`)) {
      return Promise.resolve([{ id: "iv_1", userId: "u_student_1", orgId: null, status: "IN_PROGRESS", blueprint: "{}" }]);
    }
    if (str.includes(`FROM "InterviewReport"`)) return Promise.resolve([]);
    if (str.includes(`FROM "ConversationTurn"`)) return Promise.resolve([{ cnt: 2 }]);
    if (str.includes(`FROM "InterviewQuestion"`)) return Promise.resolve([{ id: "q_1" }]);
    if (failCommit && (str.includes(`UPDATE "Interview"`) || str.includes(`INSERT INTO "InterviewEvent"`))) {
      return Promise.reject(new Error("402 quota exceeded during commit"));
    }
    return Promise.resolve([]);
  };
  mockSql.transaction = async (queries) => Promise.all(queries);

  const reqFail = new Request("https://veyrai.world/api/interviews/iv_1/complete", {
    method: "POST",
    headers: { Cookie: `veyra_session=${token}`, "Content-Type": "application/json", "x-idempotency-key": "idem_1" },
    body: JSON.stringify({}),
  });
  const resFail = await handleInterviewCompletePost("iv_1", reqFail, BASE_PROD_ENV, { waitUntil() {} }, mockSql);
  assert.equal(resFail.status, 503);
  const bodyFail = await resFail.json();
  assert.equal(bodyFail.code, "ASSESSMENT_SAVE_UNCONFIRMED");
  assert.equal(bodyFail.savedDurably, false);

  failCommit = false;
  const mockCompletedSql = (q) => {
    const str = Array.isArray(q) ? q.join("") : String(q);
    if (str.includes(`FROM "Interview"`)) {
      return Promise.resolve([{ id: "iv_1", userId: "u_student_1", orgId: null, status: "COMPLETED", blueprint: "{}" }]);
    }
    return mockSql(q);
  };
  mockCompletedSql.transaction = (queries) => Promise.all(queries);
  const resReplay = await handleInterviewCompletePost(
    "iv_1",
    new Request("https://veyrai.world/api/interviews/iv_1/complete", {
      method: "POST",
      headers: { Cookie: `veyra_session=${token}`, "Content-Type": "application/json", "x-idempotency-key": "idem_1" },
      body: JSON.stringify({}),
    }),
    BASE_PROD_ENV,
    { waitUntil() {} },
    mockCompletedSql
  );
  assert.equal(resReplay.status, 200);
  const replayBody = await resReplay.json();
  assert.equal(replayBody.idempotentReplay, true);
  assert.equal(replayBody.savedDurably, true);
});

test("9. Analytics outage degrades safely and Staging strictly blocks failover to Production", async () => {
  resetDomainMetricsForTests();
  const brokenAnalytics = await executeAnalyticsSafe(
    { VEYRAI_ENV: "staging", ENABLE_DATABASE_DOMAIN_SPLIT: "true", STAGING_ANALYTICS_DATABASE_URL: PRIMARY },
    async () => "never",
    { count: 0 }
  );
  assert.equal(brokenAnalytics.ok, false);
  assert.deepEqual(brokenAnalytics.data, { count: 0 });

  const stagingOutcome = await attemptAutomaticCoreFailover(
    { VEYRAI_ENV: "staging", DATABASE_URL: url("ep-fancy-haze-bop64s6i", "veyrai_staging_core"), CORE_SECONDARY_DATABASE_URL: SECONDARY },
    new Error("transient")
  );
  assert.equal(stagingOutcome.promoted, false);
});
