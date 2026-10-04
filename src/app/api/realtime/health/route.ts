import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const cartesiaConfigured = Boolean(process.env.CARTESIA_API_KEY);
  const cfWsUrl = process.env.NEXT_PUBLIC_CLOUDFLARE_WS_URL;

  return NextResponse.json({
    status: "healthy",
    realtimeTransport: cfWsUrl ? "CloudflareDurableObjectTransport" : "VercelWebSocketTransport",
    cartesiaSTT: cartesiaConfigured ? "ready" : "unconfigured",
    cartesiaTTS: cartesiaConfigured ? "ready" : "unconfigured",
    protocolVersion: "2026-v1",
    reconnectableSegments: true,
    strictFreeMode: process.env.STRICT_FREE_MODE === "true" || true,
    timestamp: new Date().toISOString(),
  });
}
