/**
 * Cartesia TTS API Route — server-side audio proxy.
 * 
 * POST /api/cartesia/tts
 * Body: { text: string; gender: "male" | "female" }
 * Response: audio/x-raw PCM stream (44100Hz, f32le, mono)
 * 
 * The CARTESIA_API_KEY is read server-side only — never exposed to browser.
 */

import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import {
  CartesiaConfigError,
  CartesiaAuthError,
  CartesiaQuotaError,
} from "@/lib/providers/cartesiaTTSProvider";
import { CartesiaSpeechService } from "@/lib/providers/cartesiaSpeechService";
import { InfraMonitor } from "@/lib/observability/infraMonitor";
import { AuthorizationError } from "@/lib/auth/authorization";
import { enforceOrganizationExecutionAllowance } from "@/lib/services/organizationProvisioningService";

export const runtime = "nodejs"; // Required for fetch streaming

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const session = await getSessionFromRequest(req);

  let text: string;
  let gender: "male" | "female";
  let isPreview = false;

  try {
    const body = await req.json();
    text = (body.text ?? "").trim();
    gender = body.gender === "male" ? "male" : "female";
    isPreview = Boolean(body.isPreview);
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  const clientIp = RateLimitService.getClientIp(req);

  // Require session unless this is a strictly throttled short landing demo preview (max 150 chars)
  if (!session) {
    if (!isPreview || text.length > 150) {
      return NextResponse.json({ error: "Unauthorized: Please sign in to generate audio." }, { status: 401 });
    }
    // Strict IP rate limit on unauthenticated voice demos: max 6 per minute
    await RateLimitService.assertRateLimit(
      `tts_preview:ip:${clientIp}`,
      6,
      60,
      "Voice preview rate limit reached. Please sign in to continue."
    );
  } else {
    // Authenticated user rate limit: max 40 per minute
    await RateLimitService.assertRateLimit(
      `tts_user:${session.userId}`,
      40,
      60,
      "Voice synthesis rate limit reached. Please wait a moment."
    );
    if (!isPreview && session.orgId) {
      try {
        await enforceOrganizationExecutionAllowance({
          actor: session,
          orgId: session.orgId,
          requiredFeature: "VOICE_INTERVIEWS",
          consumeSlot: false,
        });
      } catch (policyErr: any) {
        if (policyErr instanceof AuthorizationError) {
          return NextResponse.json({ error: policyErr.message }, { status: policyErr.statusCode });
        }
        throw policyErr;
      }
    }
  }

  if (!text || text.length === 0) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  if (text.length > 4000) {
    return NextResponse.json({ error: "text too long (max 4000 chars)" }, { status: 400 });
  }

  try {
    const cartesiaResponse = await CartesiaSpeechService.synthesizeSpeechStream(text, gender);

    // Attribute Sonic TTS credit usage (approx 1 credit/char) to Wallet A
    if (session?.userId) {
      import("@/lib/services/cartesiaUsageMonitor")
        .then(({ CartesiaUsageMonitor }) =>
          CartesiaUsageMonitor.recordUsageAttribution({
            candidateId: session.userId,
            organizationId: session.orgId ?? null,
            provider: "cartesia_sonic",
            model: "sonic-3.6",
            feature: "tts_synthesis",
            metric: "TTS_CHARS",
            quantity: text.length,
            costUsd: 0, // Drawn from 8M monthly Scale credit pool
            metadata: { gender },
          })
        )
        .catch(() => {});
    }

    // Stream the SSE response body directly to the browser
    // The browser will receive raw PCM audio chunks via Server-Sent Events
    InfraMonitor.recordRouteHit({
      route: "/api/cartesia/tts",
      status: 200,
      durationMs: Date.now() - startedAt,
      aiMs: Date.now() - startedAt,
    });
    return new Response(cartesiaResponse.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-store",
        "Transfer-Encoding": "chunked",
        "X-Cartesia-Gender": gender,
      },
    });
  } catch (err) {
    if (err instanceof CartesiaConfigError) {
      return NextResponse.json(
        { error: "Cartesia not configured on this server. Contact the administrator." },
        { status: 503 }
      );
    }
    if (err instanceof CartesiaAuthError) {
      return NextResponse.json(
        { error: "Cartesia authentication failed. The API key may be invalid or expired." },
        { status: 502 }
      );
    }
    if (err instanceof CartesiaQuotaError) {
      return NextResponse.json(
        { error: "Cartesia quota or rate limit reached. Please wait a moment." },
        { status: 429 }
      );
    }
    console.error("[CartesiaTTS] Unexpected error:", err instanceof Error ? err.message : String(err));
    InfraMonitor.recordRouteHit({
      route: "/api/cartesia/tts",
      status: 500,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      { error: "Voice synthesis unavailable. Please retry." },
      { status: 500 }
    );
  }
}
