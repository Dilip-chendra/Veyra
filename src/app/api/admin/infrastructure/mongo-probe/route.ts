import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import {
  FounderAuthorizationError,
  FounderAuthorizationService,
} from "@/lib/auth/founderAuthorization";
import { probeMongoHealth } from "@/lib/mongodb/client";
import {
  collectMongoCollectionMetrics,
  ensureMongoOperationalCollections,
} from "@/lib/mongodb/collections";
import {
  drainMongoOutboxBatch,
  getMongoOutboxQueueStats,
  type SqlOutboxQueryFn,
} from "@/lib/mongodb/asyncOutbox";
import { getMongoHealthSnapshot } from "@/lib/mongodb/healthAndCredits";
import { redactMongoSecretStrings } from "@/lib/mongodb/tenantScope";
import { PRIVATE_NO_STORE_HEADERS } from "@/cloudflare/edgeShared";

function resolveSqlOutboxFn(): SqlOutboxQueryFn | null {
  const isStaging =
    process.env.VEYRAI_ENV === "staging" ||
    (process.env.APP_URL || "").toLowerCase().includes("veyra-staging");
  const url = isStaging
    ? process.env.STAGING_ANALYTICS_DATABASE_URL ||
      process.env.STAGING_CORE_DATABASE_URL ||
      process.env.DATABASE_URL
    : process.env.ANALYTICS_DATABASE_URL ||
      process.env.CORE_SECONDARY_DATABASE_URL ||
      process.env.DATABASE_URL;
  if (!url) return null;
  const sql = neon(url);
  return async (text: string, params?: unknown[]) => {
    const rows = await sql(text, params || []);
    return rows as Array<Record<string, any>>;
  };
}

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const sqlQuery = resolveSqlOutboxFn();
    const probe = await probeMongoHealth();
    const [collections, queueStats] = await Promise.all([
      probe.ok ? collectMongoCollectionMetrics() : Promise.resolve({ ok: false, collections: [], storageBytesUsed: null }),
      getMongoOutboxQueueStats(sqlQuery),
    ]);

    return NextResponse.json(
      {
        ok: probe.ok,
        disabled: probe.disabled,
        snapshot: probe.snapshot || getMongoHealthSnapshot(),
        collections: collections.collections,
        queueStats,
        checkedAt: new Date().toISOString(),
      },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: any) {
    if (err instanceof FounderAuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode, headers: PRIVATE_NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: redactMongoSecretStrings(err?.message || "MongoDB probe unavailable") },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    const action = String(body.action || "PROBE").toUpperCase();
    const sqlQuery = resolveSqlOutboxFn();

    if (action === "ENSURE_SCHEMA") {
      const schemaResult = await ensureMongoOperationalCollections();
      return NextResponse.json(
        { action, schemaResult, snapshot: getMongoHealthSnapshot() },
        { status: schemaResult.ok ? 200 : 200, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (action === "DRAIN_OUTBOX") {
      const drainResult = await drainMongoOutboxBatch({ sqlQuery, limit: 25 });
      const queueStats = await getMongoOutboxQueueStats(sqlQuery);
      return NextResponse.json(
        { action, drainResult, queueStats, snapshot: getMongoHealthSnapshot() },
        { status: 200, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const probe = await probeMongoHealth();
    const queueStats = await getMongoOutboxQueueStats(sqlQuery);
    return NextResponse.json(
      { action: "PROBE", probe, queueStats, snapshot: probe.snapshot },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: any) {
    if (err instanceof FounderAuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode, headers: PRIVATE_NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: redactMongoSecretStrings(err?.message || "MongoDB action failed") },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
