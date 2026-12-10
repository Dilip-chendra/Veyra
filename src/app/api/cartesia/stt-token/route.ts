import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  createCartesiaSTTAccessToken,
  CARTESIA_API_VERSION,
  CARTESIA_STT_MODEL,
  CARTESIA_WS_BASE_URL,
} from "@/lib/providers/cartesiaTTSProvider";
import { InfraMonitor } from "@/lib/observability/infraMonitor";

export const runtime = "nodejs";

/**
 * POST /api/cartesia/stt-token
 *
 * Mints an ephemeral, scoped access token for browser-side STT connection to Cartesia Ink-2.
 * The primary CARTESIA_API_KEY is never sent to the browser.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized: Active session required to generate speech recognition tokens." }, { status: 401 });
  }

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  const clientIp = RateLimitService.getClientIp(req);

  // Rate Limiting: Max 10 STT token mints per 5 minutes per user
  await RateLimitService.assertRateLimit(
    `stt_token:${session.userId}`,
    10,
    300,
    "Too many voice session initialization requests. Please wait a moment."
  );

  const { searchParams } = new URL(req.url);
  const interviewId = searchParams.get("interviewId");
  if (interviewId) {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, userId: true, orgId: true, status: true },
    });
    if (!interview) {
      return NextResponse.json({ error: "Interview session not found." }, { status: 404 });
    }
    const { AuthorizationService } = await import("@/lib/auth/authorization");
    if (!AuthorizationService.canAccessInterview(session, interview)) {
      return NextResponse.json({ error: "Forbidden: You cannot mint voice tokens for another user's interview." }, { status: 403 });
    }
  }

  try {
    const token = await createCartesiaSTTAccessToken(3600);
    const wsUrl = `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?access_token=${encodeURIComponent(token)}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`;

    InfraMonitor.recordRouteHit({
      route: "/api/cartesia/stt-token",
      status: 200,
      durationMs: Date.now() - startedAt,
      aiMs: Date.now() - startedAt,
    });
    return NextResponse.json({
      success: true,
      token,
      wsUrl,
      model: CARTESIA_STT_MODEL,
      sampleRate: 16000,
      encoding: "pcm_s16le",
      expiresIn: 3600,
    });
  } catch (err: any) {
    InfraMonitor.recordRouteHit({
      route: "/api/cartesia/stt-token",
      status: 500,
      durationMs: Date.now() - startedAt,
    });
    console.error("[CartesiaSTTToken] Error minting token:", err.message);
    return NextResponse.json(
      {
        error: err.message || "Failed to generate Cartesia STT token",
        fallbackMode: "webspeech",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
