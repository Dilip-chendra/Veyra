import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveDomainConnectionUrl,
  executeAnalyticsSafe,
} from "../src/cloudflare/edgeDbRouter.ts";

const url = (endpoint, database = "neondb") =>
  `postgresql://test:invalid@${endpoint}-pooler.c-9.us-east-2.aws.neon.tech/${database}?sslmode=require`;

const primary = url("ep-green-tree-b50u9l0u");
const secondary = url("ep-plain-resonance-bnfwnmcw");
const stages = {
  VEYRAI_ENV: "staging",
  STAGING_CORE_DATABASE_URL: url("ep-fancy-haze-bop64s6i", "veyrai_staging_core"),
  STAGING_ASSESSMENTS_DATABASE_URL: url("ep-fancy-haze-bop64s6i", "veyrai_staging_assessments"),
  STAGING_ANALYTICS_DATABASE_URL: url("ep-fancy-haze-bop64s6i", "veyrai_staging_analytics"),
};

test("legacy Core compatibility stays authoritative until split is explicitly enabled", () => {
  const env = { DATABASE_URL: primary, ASSESSMENTS_DATABASE_URL: url("ep-delicate-dust-bo9if7hx") };
  assert.equal(resolveDomainConnectionUrl(env, "core_primary"), primary);
  assert.equal(resolveDomainConnectionUrl(env, "assessments"), primary);
  assert.equal(resolveDomainConnectionUrl(env, "analytics"), primary);
  assert.equal(resolveDomainConnectionUrl({ ...env, ENABLE_DATABASE_DOMAIN_SPLIT: "true" }, "analytics"), null);
});

test("staging domain addresses are isolated and wrong endpoints fail closed", () => {
  assert.equal(resolveDomainConnectionUrl(stages, "analytics"), stages.STAGING_CORE_DATABASE_URL);
  const split = { ...stages, ENABLE_DATABASE_DOMAIN_SPLIT: "true" };
  assert.equal(resolveDomainConnectionUrl(split, "assessments"), stages.STAGING_ASSESSMENTS_DATABASE_URL);
  assert.equal(resolveDomainConnectionUrl(split, "analytics"), stages.STAGING_ANALYTICS_DATABASE_URL);
  assert.equal(resolveDomainConnectionUrl({ ...split, CORE_SECONDARY_DATABASE_URL: secondary }, "core_secondary"), null);
  assert.throws(() => resolveDomainConnectionUrl({ ...split, STAGING_CORE_DATABASE_URL: primary }, "core_primary"));
  assert.throws(() => resolveDomainConnectionUrl({ ...split, STAGING_ANALYTICS_DATABASE_URL: stages.STAGING_CORE_DATABASE_URL }, "analytics"));
  assert.throws(() => resolveDomainConnectionUrl({ DATABASE_URL: secondary }, "core_primary"));
  assert.throws(() => resolveDomainConnectionUrl({ DATABASE_URL: stages.STAGING_CORE_DATABASE_URL }, "core_primary"));
});

test("analytics misconfiguration degrades without falling back to another domain", async () => {
  const env = { ...stages, ENABLE_DATABASE_DOMAIN_SPLIT: "true", STAGING_ANALYTICS_DATABASE_URL: primary };
  let called = false;
  const result = await executeAnalyticsSafe(env, async () => { called = true; }, null);
  assert.equal(called, false);
  assert.equal(result.ok, false);
  assert.equal(result.stale, true);
});
