import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const start = Date.now();
    // Test database connectivity
    const userCount = await db.user.count();
    const durationMs = Date.now() - start;

    const dbUrl = process.env.DATABASE_URL || "";
    const isPostgres = dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

    return NextResponse.json({
      status: "healthy",
      databaseType: isPostgres ? "PostgreSQL (Neon / Cloud)" : "SQLite (Local Dev)",
      latencyMs: durationMs,
      userCount,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({
      status: "unhealthy",
      error: err.message || "Database connection failed",
      timestamp: new Date().toISOString(),
    }, { status: 500 });
  }
}
