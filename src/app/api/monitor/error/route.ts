import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    const clientIp = RateLimitService.getClientIp(req);
    const allowed = await RateLimitService.checkRateLimit(`err_mon:${clientIp}`, 12, 60);
    if (!allowed.allowed) {
      return NextResponse.json({ ok: true, throttled: true });
    }

    let body: any = null;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
    }

    const {
      type = "uncaught_error",
      message = "Unknown error",
      stack,
      url,
      source,
      lineno,
      colno,
      digest,
      userAgent,
      timestamp,
    } = body || {};

    // 1. Sanitize error message and stack
    const cleanMessage = String(message).slice(0, 500);
    const cleanStack = stack ? String(stack).slice(0, 2500) : null;
    const cleanUrl = url ? String(url).slice(0, 500) : null;

    console.error(
      `[CLIENT_EXCEPTION_MONITOR] [${type}] at ${cleanUrl || "unknown"}: ${cleanMessage}`,
      cleanStack ? `\nStack: ${cleanStack.slice(0, 500)}` : ""
    );

    // 2. Persist critical client error events in AdminAuditLog for founder observability
    try {
      await db.adminAuditLog.create({
        data: {
          adminEmail: "system@veyrai.world",
          action: "CLIENT_ERROR_REPORTED",
          targetType: "CLIENT_EXCEPTION",
          targetId: digest || `err_${Date.now().toString(36)}`,
          metadata: JSON.stringify({
            type,
            message: cleanMessage,
            stack: cleanStack?.slice(0, 1000) || null,
            url: cleanUrl,
            source,
            lineno,
            colno,
            userAgent: userAgent?.slice(0, 200),
            reportedAt: timestamp || new Date().toISOString(),
          }),
        },
      });
    } catch (dbErr) {
      // Non-fatal if DB is temporarily busy
      console.warn("[CLIENT_EXCEPTION_MONITOR] Could not persist to database:", dbErr);
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("[CLIENT_EXCEPTION_MONITOR] Handler error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
