import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { DatabaseIntegrityService, type AccountClassification } from "@/lib/services/databaseIntegrityService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const [scan, batches] = await Promise.all([
      DatabaseIntegrityService.runDryRunScan(),
      db
        .$queryRawUnsafe(
          `SELECT "id", "initiatedByEmail", "actionType", "status", "notes", "rolledBackAt", "createdAt"
           FROM "DatabaseCleanupBatch"
           ORDER BY "createdAt" DESC
           LIMIT 20`
        )
        .catch(() => []),
    ]);
    return NextResponse.json({ success: true, scan, batches });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to run database integrity scan" },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const body = await req.json().catch(() => ({}));

    if (body.action === "QUARANTINE_CONFIRMED") {
      const result = await DatabaseIntegrityService.applySafeQuarantineBatch({
        initiatorEmail: founder.email || "founder@veyrai.world",
        includeLikelyTest: Boolean(body.includeLikelyTest),
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (body.action === "REVIEW_ACCOUNT") {
      if (!body.userId || !body.classification) {
        return NextResponse.json({ error: "userId and classification are required" }, { status: 400 });
      }
      await DatabaseIntegrityService.setManualClassification({
        userId: String(body.userId),
        classification: String(body.classification) as AccountClassification,
        excludedFromAnalytics: Boolean(body.excludedFromAnalytics),
        adminEmail: founder.email || "founder@veyrai.world",
        reason: typeof body.reason === "string" ? body.reason : undefined,
      });
      return NextResponse.json({ success: true });
    }

    if (body.action === "ROLLBACK_BATCH") {
      if (!body.batchId) {
        return NextResponse.json({ error: "batchId is required" }, { status: 400 });
      }
      const rolled = await DatabaseIntegrityService.rollbackCleanupBatch({
        batchId: String(body.batchId),
        adminEmail: founder.email || "founder@veyrai.world",
      });
      return NextResponse.json({ success: true, ...rolled });
    }

    return NextResponse.json({ error: "Unsupported integrity action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Database integrity action failed" },
      { status: err?.statusCode || 500 }
    );
  }
}
