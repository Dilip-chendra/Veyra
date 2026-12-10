import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import type { IntegrityAuditEvent, IntegritySummary } from "@/types";
import { AssessmentSessionService } from "@/lib/services/assessmentSessionService";
import { AssessmentIntegrityEngine } from "@/lib/services/assessmentIntegrityEngine";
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
    await db.interviewEvent.create({
      data: {
        interviewId: id,
        eventType: `INTEGRITY_${eventType}`,
        payload: JSON.stringify({
          eventType,
          timestamp,
          durationMs,
          context,
          severity,
          sessionId,
        }),
      },
    });

    // 2. Parse and update cumulative IntegritySummary (persisted in blueprint)
    let blueprintObj: any = {};
    try {
      blueprintObj = interview.blueprint ? JSON.parse(interview.blueprint) : {};
    } catch {}

    let summary: IntegritySummary = blueprintObj.integritySummary || null;

    if (!summary || !summary.events) {
      summary = {
        fullscreenExits: 0,
        tabSwitches: 0,
        blurEvents: 0,
        pastesRecorded: 0,
        cameraAnomalies: 0,
        multiFaceEvents: 0,
        audioAnomalies: 0,
        concurrentSessions: 0,
        adherenceScore: 100,
        events: [],
        overallFlag: "NORMAL",
      };
    }

    const newEvent: IntegrityAuditEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      eventType,
      timestamp,
      durationMs: durationMs || undefined,
      context: context || undefined,
      severity,
      confidence: body.confidence,
      evidenceReference: body.evidenceReference,
      details: body.details,
    };

    summary.events.push(newEvent);

    if (concurrentDetected) {
      summary.concurrentSessions = (summary.concurrentSessions || 0) + 1;
      summary.events.push({
        id: `evt_conc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        eventType: "CONCURRENT_SESSION_DETECTED",
        timestamp: Date.now(),
        context: "Multiple active client browser sessions detected concurrently",
        severity: "CRITICAL",
      });
    }

    // Keep max 60 recent events to prevent unbounded JSON growth
    if (summary.events.length > 60) {
      summary.events = summary.events.slice(-60);
    }

    // Update counters
    if (eventType === "FULLSCREEN_EXIT") summary.fullscreenExits += 1;
    if (eventType === "TAB_HIDDEN") summary.tabSwitches += 1;
    if (eventType === "WINDOW_BLUR") summary.blurEvents += 1;
    if (
      eventType === "PASTE_DETECTED" ||
      eventType === "RAPID_TEXT" ||
      eventType === "MONACO_PASTE_LOGGED" ||
      eventType === "CHAT_PASTE_LOGGED"
    ) {
      summary.pastesRecorded += 1;
    }
    if (eventType === "MONACO_PASTE_BLOCKED" || eventType === "CHAT_PASTE_BLOCKED") {
      summary.blockedPastesCount = (summary.blockedPastesCount || 0) + 1;
    }
    if (eventType === "LARGE_CODE_INSERTION") {
      summary.suspiciousInsertionsCount = (summary.suspiciousInsertionsCount || 0) + 1;
    }
    if (eventType === "PHONE_DETECTED" || eventType === "SUSPICIOUS_OBJECT_DETECTED") {
      summary.phoneDetections = (summary.phoneDetections || 0) + 1;
    }
    if (eventType === "DOWNWARD_READING_DETECTED" || eventType === "GAZE_DEVIATION_SUSTAINED") {
      summary.readingGlancesCount = (summary.readingGlancesCount || 0) + 1;
    }
    if (eventType === "CAMERA_ANOMALY" || eventType === "FACE_ABSENT") summary.cameraAnomalies += 1;
    if (eventType === "MULTI_FACE_DETECTED") summary.multiFaceEvents = (summary.multiFaceEvents || 0) + 1;
    if (eventType === "AUDIO_ANOMALY") summary.audioAnomalies = (summary.audioAnomalies || 0) + 1;
    if (eventType === "CONCURRENT_SESSION_DETECTED") summary.concurrentSessions = (summary.concurrentSessions || 0) + 1;

    // Evaluate risk tier with AssessmentIntegrityEngine
    const evaluation = AssessmentIntegrityEngine.evaluateSession({
      assessmentId: id,
      summary,
      policyTier: summary.policyTier || "PROCTORED",
    });

    summary.adherenceScore = evaluation.adherenceScore;
    summary.riskTier = evaluation.riskTier;

    // Objective flag classification
    if (evaluation.riskTier === "CRITICAL" || evaluation.riskTier === "HIGH") {
      summary.overallFlag = "MANUAL_REVIEW_RECOMMENDED";
    } else if (evaluation.riskTier === "MEDIUM") {
      summary.overallFlag = "NOTED_ANOMALIES";
    } else {
      summary.overallFlag = "NORMAL";
    }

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
