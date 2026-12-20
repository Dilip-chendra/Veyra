import test from "node:test";
import assert from "node:assert/strict";
import {
  getProjectionSql, refreshDomainProjection, readProjectionSource, writeProjection,
} from "../src/cloudflare/edgeDomainProjections.ts";
import { getSql } from "../src/cloudflare/edgeShared.ts";

test("dedicated staging Core handlers reject a production binding and never use process fallback", () => {
  const env = { VEYRAI_ENV: "staging" };
  assert.equal(getSql(env), null);
  assert.throws(() => getSql({ ...env, DATABASE_URL: "postgresql://fixture:unused@ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech/neondb" }), /STAGING_DATABASE_ISOLATION_VIOLATION/);
});

test("projection connections are explicit, environment-isolated, and never fall back to Core", async () => {
  const env = {
    VEYRAI_ENV: "staging",
    DATABASE_URL: "postgresql://fixture:unused@ep-fancy-haze-bop64s6i-pooler.c-11.us-east-2.aws.neon.tech/veyrai_staging_core",
    ENABLE_ANALYTICS_PROJECTION: "true",
  };
  assert.equal(getProjectionSql(env, "analytics"), null);
  assert.throws(() => getProjectionSql({ ...env, ANALYTICS_PROJECTION_DATABASE_URL: env.DATABASE_URL }, "analytics"));
  assert.equal((await refreshDomainProjection(env, "analytics")).status, "unavailable");
  assert.equal((await refreshDomainProjection({ ...env, ENABLE_ANALYTICS_PROJECTION: "false" }, "analytics")).status, "disabled");
});

test("aggregate projection reconciliation verifies every tenant count without candidate or scorecard content", async () => {
  const payload = { tenantCount: 2, interviews: 3, completed: 2, scorecards: 1, tenants: [
    { orgId: null, interviews: 1, completed: 1, scorecards: 1 },
    { orgId: "synthetic-org", interviews: 2, completed: 1, scorecards: 0 },
  ] };
  const core = async (query, args) => {
    assert.match(query, /COUNT\(r\."id"\)/);
    assert.doesNotMatch(query, /overallSummary|technicalEvidence|SELECT \*/);
    assert.deepEqual(args, [true]);
    return [{ sourceAt: "2026-12-20T12:00:00Z", payload: JSON.stringify(payload) }];
  };
  assert.deepEqual(JSON.parse((await readProjectionSource(core, "assessments", true)).payload), payload);
  payload.interviews = 4;
  await assert.rejects(() => readProjectionSource(core, "assessments", true), /aggregate mismatch/);
});

test("snapshot replacement uses source time and is idempotent rather than additive", async () => {
  let persisted = null;
  const target = async (query, params) => {
    assert.match(query, /ON CONFLICT \("key"\) DO UPDATE/);
    assert.match(query, /"sourceAt" < EXCLUDED\."sourceAt"/);
    if (persisted && Date.parse(persisted[1]) >= Date.parse(params[1])) return [];
    persisted = params;
    return [{ key: params[0] }];
  };
  const snapshot = { sourceAt: "2026-12-20T12:00:00Z", payload: '{"tenants":[{"orgId":"deleted"}]}' };
  assert.equal(await writeProjection(target, snapshot), true);
  assert.equal(await writeProjection(target, snapshot), false);
  assert.equal(await writeProjection(target, { ...snapshot, sourceAt: "2026-12-20T11:00:00Z" }), false);
  assert.equal(await writeProjection(target, { sourceAt: "2026-12-20T13:00:00Z", payload: '{"tenants":[]}' }), true);
  assert.deepEqual(JSON.parse(persisted[2]).tenants, []);
});
