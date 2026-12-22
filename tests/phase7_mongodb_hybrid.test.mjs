import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

import {
  MONGO_COLLECTIONS,
  MONGO_COLLECTION_SPECS,
  SIX_DATABASE_OWNERSHIP_MATRIX,
} from "../src/lib/mongodb/workloadOwnership.ts";
import {
  FOUNDER_VERIFIED_ATLAS_CREDITS,
  M0_STORAGE_LIMIT_BYTES,
  classifyMongoError,
  getMongoFeatureFlags,
  getMongoHealthSnapshot,
  isMongoCircuitOpen,
  recordMongoFailure,
  recordMongoSuccess,
  resetMongoHealthForTests,
} from "../src/lib/mongodb/healthAndCredits.ts";
import {
  MongoTenantIsolationError,
  assertBoundedMongoDocumentSize,
  buildStrictMongoTenantFilter,
  clampMongoPagination,
  redactMongoSecretStrings,
  sanitizeOperationalPayload,
} from "../src/lib/mongodb/tenantScope.ts";
import {
  PHASE7_ACTIVE_MONGO_COLLECTIONS,
  buildOperationalDocument,
  collectMongoCollectionMetrics,
  ensureMongoOperationalCollections,
  getMongoCollectionIndexSpecs,
} from "../src/lib/mongodb/collections.ts";
import {
  MAX_MEMORY_OUTBOX_BUFFER,
  drainMongoOutboxBatch,
  enqueueMongoOutboxEvent,
  getMongoOutboxQueueStats,
  resetMongoOutboxForTests,
} from "../src/lib/mongodb/asyncOutbox.ts";
import { closeMongoClient, getMongoDb, probeMongoHealth } from "../src/lib/mongodb/client.ts";
import { getEdgeMongoStatusSummary } from "../src/cloudflare/edgeMongoOutbox.ts";
import { getAuthoritySnapshotSync, invalidateAuthorityCache } from "../src/cloudflare/edgeDbRouter.ts";

test("Phase 7 flags default to false and keep disabled zero-impact state", async () => {
  resetMongoHealthForTests();
  resetMongoOutboxForTests();

  const flags = getMongoFeatureFlags({});
  assert.equal(flags.enabled, false);
  assert.equal(flags.telemetryEnabled, false);
  assert.equal(flags.proctoringEnabled, false);
  assert.equal(flags.reportProjectionsEnabled, false);
  assert.equal(flags.transcriptsEnabled, false);
  assert.equal(flags.simulationEnabled, false);

  const snapshot = getMongoHealthSnapshot({ MONGODB_ENABLED: "false", MONGODB_URI: "mongodb+srv://u:p@example.mongodb.net/" });
  assert.equal(snapshot.state, "DISABLED");
  assert.equal(snapshot.readEligible, false);
  assert.equal(snapshot.writeEligible, false);
  assert.equal(snapshot.credits.promotionalCreditsTotalUsd, 500);
  assert.equal(snapshot.credits.sourceAttribution, "MANUALLY_VERIFIED_FOUNDER_CREDIT_BASELINE");

  const enqueue = await enqueueMongoOutboxEvent(
    {
      targetCollection: "application_errors",
      sourceService: "unit-test",
      eventType: "OAUTH_FAIL",
      payload: { reason: "simulated" },
    },
    { env: { MONGODB_ENABLED: "false", MONGODB_TELEMETRY_ENABLED: "false" } }
  );
  assert.equal(enqueue.accepted, false);
  assert.equal(enqueue.reason, "FLAG_DISABLED");

  const edgeSummary = getEdgeMongoStatusSummary({});
  assert.equal(edgeSummary.state, "DISABLED");
  assert.equal(edgeSummary.flags.enabled, false);
});

test("Six-database matrix preserves SQL HA authority and collection TTL discipline", () => {
  assert.equal(SIX_DATABASE_OWNERSHIP_MATRIX.length, 6);
  const mongoEntry = SIX_DATABASE_OWNERSHIP_MATRIX.find((d) => d.resourceId === "mongodb_atlas");
  assert.ok(mongoEntry);
  assert.equal(mongoEntry.failoverAuthority, false);
  assert.equal(mongoEntry.pgRequired, false);

  assert.equal(MONGO_COLLECTIONS.length, 11);
  assert.equal(MONGO_COLLECTION_SPECS.failover_incidents.ttlSeconds, null);
  assert.equal(MONGO_COLLECTION_SPECS.report_projections.ttlSeconds, null);
  assert.equal(MONGO_COLLECTION_SPECS.proctoring_events.ttlSeconds, null);
  assert.equal(MONGO_COLLECTION_SPECS.interview_transcripts.ttlSeconds, null);
  assert.equal(MONGO_COLLECTION_SPECS.assessment_events.ttlSeconds, null);
  assert.equal(MONGO_COLLECTION_SPECS.application_errors.ttlSeconds, 14 * 86400);

  const incidentIndexes = getMongoCollectionIndexSpecs("failover_incidents");
  assert.equal(incidentIndexes.some((i) => i.expireAfterSeconds !== undefined), false);
  const errorIndexes = getMongoCollectionIndexSpecs("application_errors");
  assert.equal(errorIndexes.some((i) => i.expireAfterSeconds === 14 * 86400), true);
  assert.equal(FOUNDER_VERIFIED_ATLAS_CREDITS.paymentMethodAttached, false);
});

test("Tenant isolation, secret/PII redaction, pagination clamping, and size bounds", () => {
  // Org isolation
  const kitswFilter = buildStrictMongoTenantFilter({ userId: "u_1", orgId: "org_kitsw" });
  assert.deepEqual(kitswFilter, { orgId: "org_kitsw" });

  assert.throws(
    () => buildStrictMongoTenantFilter({ userId: "u_1", orgId: "org_kitsw" }, "org_joinloop"),
    (err) => err instanceof MongoTenantIsolationError && err.statusCode === 403
  );

  // B2C isolation cannot request org data
  const b2cFilter = buildStrictMongoTenantFilter({ userId: "u_b2c", orgId: null });
  assert.deepEqual(b2cFilter, { orgId: null, userId: "u_b2c" });

  assert.throws(
    () => buildStrictMongoTenantFilter({ userId: "u_b2c", orgId: null }, "org_kitsw"),
    (err) => err instanceof MongoTenantIsolationError && err.statusCode === 403
  );

  // Missing user rejected 401
  assert.throws(
    () => buildStrictMongoTenantFilter({ userId: "", orgId: null }),
    (err) => err instanceof MongoTenantIsolationError && err.statusCode === 401
  );

  // Redaction
  const redacted = redactMongoSecretStrings(
    "Connect failed mongodb+srv://dilip:SuperSecret99@cluster0.iwbqgla.mongodb.net/ and postgres://u:pw@ep-x.neon.tech/db Bearer tok_123"
  );
  assert.equal(redacted.includes("SuperSecret99"), false);
  assert.equal(redacted.includes("pw@ep-x"), false);

  const sanitized = sanitizeOperationalPayload({
    password: "123",
    mongodb_uri: "mongodb+srv://a:b@c.net/",
    route: "/api/jobs",
    latencyMs: 42,
  });
  assert.equal(sanitized.password, "[REDACTED]");
  assert.equal(sanitized.mongodb_uri, "[REDACTED]");
  assert.equal(sanitized.route, "/api/jobs");

  assert.deepEqual(clampMongoPagination(0, 500), { limit: 100, skip: 0 });
  assert.throws(() =>
    assertBoundedMongoDocumentSize({ huge: "x".repeat(300_000) })
  );
});

test("Health state machine classifies all failure/warning/recovery modes without disturbing PostgreSQL HA", () => {
  resetMongoHealthForTests();
  const baseEnv = {
    MONGODB_ENABLED: "true",
    MONGODB_TELEMETRY_ENABLED: "true",
    MONGODB_URI: "mongodb+srv://u:p@cluster0.example.net/",
    ACTIVE_CORE_DOMAIN: "core_secondary",
    ACTIVE_PROMOTION_EPOCH: "2",
    CORE_PRIMARY_FENCED: "true",
  };

  // High latency
  recordMongoSuccess(1500);
  assert.equal(getMongoHealthSnapshot(baseEnv).state, "HIGH_LATENCY");

  // Storage warning (75%) and Quota critical (90%)
  recordMongoSuccess(25, { storageBytesUsed: Math.round(M0_STORAGE_LIMIT_BYTES * 0.75) });
  assert.equal(getMongoHealthSnapshot(baseEnv).state, "STORAGE_WARNING");
  recordMongoSuccess(25, { storageBytesUsed: Math.round(M0_STORAGE_LIMIT_BYTES * 0.90) });
  const quotaSnap = getMongoHealthSnapshot(baseEnv);
  assert.equal(quotaSnap.state, "QUOTA_WARNING");
  assert.equal(quotaSnap.writeEligible, false);

  // Auth failure opens circuit immediately
  resetMongoHealthForTests();
  const authRes = recordMongoFailure({ message: "bad auth : Authentication failed", codeName: "AtlasError", code: 18 });
  assert.equal(authRes.state, "AUTH_FAILURE");
  assert.equal(authRes.retryable, false);
  assert.equal(isMongoCircuitOpen(), true);
  assert.equal(getMongoHealthSnapshot(baseEnv).state, "CIRCUIT_OPEN");

  // PostgreSQL HA authority remains untouched regardless of Mongo circuit open
  invalidateAuthorityCache();
  const sqlAuth = getAuthoritySnapshotSync(baseEnv);
  assert.equal(sqlAuth.activeWriter, "core_secondary");
  assert.equal(sqlAuth.epoch, 2);

  // Error classifier covers connection limit & network failures
  assert.equal(classifyMongoError(new Error("wait queue timed out maxPoolSize")).state, "CONNECTION_LIMIT");
  assert.equal(classifyMongoError(new Error("querySrv ETIMEOUT")).state, "NETWORK_FAILURE");
});

test("Durable outbox handles deduplication, partial batch failure, DLQ promotion, backpressure, and recovery", async () => {
  resetMongoHealthForTests();
  resetMongoOutboxForTests();

  const env = {
    MONGODB_ENABLED: "true",
    MONGODB_TELEMETRY_ENABLED: "true",
    MONGODB_URI: "mongodb+srv://u:p@cluster0.example.net/",
  };

  // Deduplication on identical idempotency key
  const e1 = await enqueueMongoOutboxEvent(
    {
      targetCollection: "performance_metrics",
      sourceService: "edge-jobs",
      eventType: "LATENCY_SAMPLE",
      idempotencyKey: "k_same_1",
      payload: { p95Ms: 120 },
    },
    { env }
  );
  const e1Dup = await enqueueMongoOutboxEvent(
    {
      targetCollection: "performance_metrics",
      sourceService: "edge-jobs",
      eventType: "LATENCY_SAMPLE",
      idempotencyKey: "k_same_1",
      payload: { p95Ms: 120 },
    },
    { env }
  );
  assert.equal(e1.accepted, true);
  assert.equal(e1Dup.accepted, false);
  assert.equal(e1Dup.reason, "DUPLICATE_IDEMPOTENCY_KEY");

  // Add transient failure item, duplicate server item, and permanent auth-failure item
  await enqueueMongoOutboxEvent(
    {
      targetCollection: "application_errors",
      orgId: "org_kitsw",
      sourceService: "oauth",
      eventType: "TRANSIENT_FAIL",
      idempotencyKey: "k_retry_1",
      payload: { step: "callback" },
    },
    { env }
  );
  await enqueueMongoOutboxEvent(
    {
      targetCollection: "application_errors",
      orgId: "org_joinloop",
      sourceService: "oauth",
      eventType: "E11000_DUP",
      idempotencyKey: "k_e11000_1",
      payload: { step: "callback" },
    },
    { env }
  );
  await enqueueMongoOutboxEvent(
    {
      targetCollection: "application_errors",
      orgId: "org_joinloop",
      sourceService: "oauth",
      eventType: "PERM_FAIL",
      idempotencyKey: "k_dlq_1",
      payload: { step: "callback" },
    },
    { env }
  );

  const partial = await drainMongoOutboxBatch({
    env,
    nowMs: Date.now(),
    mockInsert: async (_col, doc) => {
      if (doc.eventType === "E11000_DUP") {
        const err = Object.assign(new Error("E11000 duplicate key error"), { code: 11000 });
        throw err;
      }
      if (doc.eventType === "TRANSIENT_FAIL") {
        throw new Error("network timeout");
      }
      if (doc.eventType === "PERM_FAIL") {
        const err = Object.assign(new Error("Authentication failed"), { code: 18 });
        throw err;
      }
    },
  });

  assert.equal(partial.delivered, 1);
  assert.equal(partial.deduplicated, 1);
  assert.equal(partial.retried, 1);
  assert.equal(partial.deadLettered, 1);

  const statsAfter = await getMongoOutboxQueueStats();
  assert.equal(statsAfter.failedRetryCount, 1);
  assert.equal(statsAfter.deadLetterCount, 1);

  // Backpressure limit check (never throws or OOMs)
  resetMongoHealthForTests();
  resetMongoOutboxForTests();
  let dropped = 0;
  for (let i = 0; i < MAX_MEMORY_OUTBOX_BUFFER + 15; i++) {
    const r = await enqueueMongoOutboxEvent(
      {
        targetCollection: "performance_metrics",
        sourceService: "burst",
        eventType: "PING",
        idempotencyKey: `bp_${i}`,
        payload: { i },
      },
      { env }
    );
    if (!r.accepted && r.reason === "BACKPRESSURE_BUFFER_FULL") dropped++;
  }
  assert.equal(dropped, 15);
});

test("Edge Fast-Path modules never import raw mongodb driver", () => {
  const edgeFiles = [
    "src/cloudflare/edgeApiRouter.ts",
    "src/cloudflare/edgeDbInfrastructure.ts",
    "src/cloudflare/edgeJobs.ts",
    "src/cloudflare/edgeMongoOutbox.ts",
    "src/cloudflare/edgeAuth.ts",
  ];
  for (const rel of edgeFiles) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.equal(
      /from\s+["']mongodb["']|import\(["']mongodb["']\)/.test(src),
      false,
      `${rel} must never import raw mongodb driver`
    );
  }
});

test("Live MongoDB Atlas connectivity, schema validation, compound/TTL indexes, CRUD, and invalid auth rejection", async (t) => {
  if (!process.env.MONGODB_URI) {
    t.skip("MONGODB_URI not present in environment");
    return;
  }

  resetMongoHealthForTests();
  const liveTestEnv = { ...process.env, MONGODB_ENABLED: "true", MONGODB_TELEMETRY_ENABLED: "true" };
  const probe = await probeMongoHealth({ env: liveTestEnv });
  assert.equal(probe.ok, true, `Live Mongo probe failed: ${probe.error || "unknown"}`);
  assert.equal(probe.snapshot.state, "HEALTHY");

  const ensured = await ensureMongoOperationalCollections({
    env: liveTestEnv,
    collections: PHASE7_ACTIVE_MONGO_COLLECTIONS,
  });
  assert.equal(ensured.ok, true, ensured.error);
  assert.equal(ensured.ensuredCollections.length, 6);
  assert.ok(ensured.indexesVerified >= 20);

  // Verify live write, unique duplicate rejection, read, delete cleanup
  const conn = await getMongoDb({ env: liveTestEnv, throwOnFailure: true });
  assert.ok(conn);
  const testIdem = `phase7_live_test_${Date.now()}`;
  const doc = buildOperationalDocument({
    collection: "performance_metrics",
    orgId: "org_synthetic_phase7",
    userId: "user_synthetic_phase7",
    sourceService: "phase7-test",
    eventType: "LIVE_ATLAS_CHECK",
    idempotencyKey: testIdem,
    payload: { warmP95TargetMs: 500 },
  });

  await conn.db.collection("performance_metrics").insertOne(doc);
  try {
    const found = await conn.db.collection("performance_metrics").findOne({ idempotencyKey: testIdem });
    assert.ok(found);
    assert.equal(found.orgId, "org_synthetic_phase7");
    assert.equal(found.payload.warmP95TargetMs, 500);

    const dupDoc = buildOperationalDocument({
      collection: "performance_metrics",
      orgId: "org_synthetic_phase7",
      userId: "user_synthetic_phase7",
      sourceService: "phase7-test",
      eventType: "LIVE_ATLAS_CHECK_DUP",
      idempotencyKey: testIdem,
      payload: { warmP95TargetMs: 500 },
    });
    await assert.rejects(
      () => conn.db.collection("performance_metrics").insertOne(dupDoc),
      (err) => err?.code === 11000 && String(err?.message || "").includes("uniq_idempotencyKey")
    );

    const metrics = await collectMongoCollectionMetrics({ env: liveTestEnv });
    assert.equal(metrics.ok, true);
    assert.equal(metrics.collections.length, 6);
  } finally {
    await conn.db.collection("performance_metrics").deleteOne({ idempotencyKey: testIdem }).catch(() => {});
    await closeMongoClient();
  }

  // Negative check: invalid password rejected cleanly without exposing raw URI
  resetMongoHealthForTests();
  const parsed = new URL(process.env.MONGODB_URI);
  parsed.password = "WrongPasswordForNegativeTest999";
  const badProbe = await probeMongoHealth({
    connectTimeoutMS: 2500,
    serverSelectionTimeoutMS: 2500,
    env: { MONGODB_URI: parsed.toString(), MONGODB_ENABLED: "true" },
  });
  assert.equal(badProbe.ok, false);
  assert.equal(String(badProbe.error || "").includes("WrongPasswordForNegativeTest999"), false);
  resetMongoHealthForTests();
});
