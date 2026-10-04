import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  createCartesiaSTTAccessToken,
  CARTESIA_API_VERSION,
  CARTESIA_STT_MODEL,
  CARTESIA_WS_BASE_URL,
} from "@/lib/providers/cartesiaTTSProvider";

export const runtime = "nodejs";

/**
 * POST /api/cartesia/stt-token
 *
 * Mints an ephemeral, scoped access token for browser-side STT connection to Cartesia Ink-2.
 * The primary CARTESIA_API_KEY is never sent to the browser.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);

  let isAuthorized = Boolean(session);
  if (!isAuthorized) {
    // If no direct session cookie, check if interviewId query parameter is provided and valid
    const { searchParams } = new URL(req.url);
    const interviewId = searchParams.get("interviewId");
    if (interviewId) {
      try {
        const interview = await db.interview.findUnique({
          where: { id: interviewId },
          select: { id: true, status: true },
        });
        if (interview && interview.status !== "COMPLETED") {
          isAuthorized = true;
        }
      } catch {}
    }
  }

  // Also allow preview or health check verification if header present
  if (!isAuthorized) {
    const isPreview = req.headers.get("x-preview-check") === "true";
    if (isPreview) {
      isAuthorized = true;
    }
  }

  if (!isAuthorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const token = await createCartesiaSTTAccessToken(3600);
    const wsUrl = `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?access_token=${encodeURIComponent(token)}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`;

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
