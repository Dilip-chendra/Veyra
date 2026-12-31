import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import type { IntegrityAuditEvent, IntegritySummary } from "@/types";
import { AssessmentSessionService } from "@/lib/services/assessmentSessionService";
import { aggregateIntegrityFromEvents } from "@/lib/integrity/textTurnValidator";
import { InfraMonitor } from "@/lib/observability/infraMonitor";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    await RateLimitService.assertRateLimit(
      `integ_evt:${session.userId}`,
      60,
      60,
      "Integrity reporting rate limit exceeded."
    );

    const interview = await db.interview.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        orgId: true,
        status: true,
        blueprint: true,
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    if (!AuthorizationService.canAccessInterview(session, interview as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const eventType: IntegrityAuditEvent["eventType"] = body.eventType;
    const durationMs: number = body.durationMs || 0;
    const context: string = body.context || "";
    const severity: IntegrityAuditEvent["severity"] = body.severity || "LOW";
    const timestamp: number = body.timestamp || Date.now();
    const sessionId: string | undefined = body.sessionId;

    if (!eventType) {
      return NextResponse.json({ error: "Missing eventType" }, { status: 400 });
    }

    // Check concurrency heartbeat if sessionId is provided
    let concurrentDetected = false;
    if (sessionId) {
      const concurrency = AssessmentSessionService.registerHeartbeat({
        assessmentId: id,
        userId: session.userId,
        sessionId,
        ipAddress: req.headers.get("x-forwarded-for") || undefined,
        userAgent: req.headers.get("user-agent") || undefined,
      });
      if (concurrency.hasConcurrentSession) {
        concurrentDetected = true;
      }
    }

    // Fast-path routine HEARTBEAT when no concurrent session anomaly occurred:
    // skip DB event insert and full blueprint JSON rewrite to preserve Fluid CPU & Neon throughput
    if (String(eventType) === "HEARTBEAT" && !concurrentDetected) {
      InfraMonitor.recordRouteHit({
        route: "/api/interviews/[id]/integrity-event",
        status: 200,
        durationMs: Date.now() - startedAt,
      });
      return NextResponse.json({
        success: true,
        concurrentSession: false,
        lightweightHeartbeat: true,
      });
    }

    // 1. Record immutable audit event in InterviewEvent table
    const storedEvent = await db.interviewEvent.create({
      data: {
        interviewId: id,
        eventType: concurrentDetected ? "CONCURRENT_SESSION_DETECTED" : `INTEGRITY_${eventType}`,
        payload: JSON.stringify({
          eventType: concurrentDetected ? "CONCURRENT_SESSION_DETECTED" : eventType,
          timestamp,
          durationMs,
          context: String(context || "").slice(0, 300),
          severity,
          sessionId: typeof sessionId === "string" ? sessionId.slice(0, 80) : undefined,
          concurrentDetected,
        }),
      },
    });

    // 2. Recompute cumulative IntegritySummary server-side from persisted events
    let blueprintObj: any = {};
    try {
      blueprintObj = interview.blueprint ? JSON.parse(interview.blueprint) : {};
    } catch {}

    const allIntegrityEvents = await db.interviewEvent.findMany({
      where: {
        interviewId: id,
        OR: [
          { eventType: { startsWith: "INTEGRITY_" } },
          { eventType: "CONCURRENT_SESSION_DETECTED" },
        ],
      },
      orderBy: { timestamp: "asc" },
      take: 120,
    });

    const summary = aggregateIntegrityFromEvents({
      eventRows: allIntegrityEvents.length > 0 ? (allIntegrityEvents as any[]) : [storedEvent as any],
      bp: blueprintObj,
    });

    // Persist to database (saved inside blueprint)
    blueprintObj.integritySummary = summary;

    await db.interview.update({
      where: { id },
      data: {
        blueprint: JSON.stringify(blueprintObj),
      },
    });

    InfraMonitor.recordRouteHit({
      route: "/api/interviews/[id]/integrity-event",
      status: 200,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json({
      success: true,
      summary,
      concurrentSession: concurrentDetected,
    });
  } catch (err: any) {
    InfraMonitor.recordRouteHit({
      route: "/api/interviews/[id]/integrity-event",
      status: 500,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: err.message || "Failed to record integrity event" }, { status: 500 });
  }
}
