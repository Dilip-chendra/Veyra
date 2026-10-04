import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const cartesiaConfigured = Boolean(process.env.CARTESIA_API_KEY);
  const strictFree = process.env.STRICT_FREE_MODE === "true" || process.env.STRICT_FREE_MODE === undefined;
  const isHealthy = cartesiaConfigured;

  return NextResponse.json({
    status: isHealthy ? "healthy" : "degraded",
    realtimeTransport: "ServerRelayTransport",
    cartesiaSTT: cartesiaConfigured ? "configured" : "unconfigured",
    cartesiaTTS: cartesiaConfigured ? "configured" : "unconfigured",
    protocolVersion: "2026-v1",
    reconnectableSegments: true,
    strictFreeMode: strictFree,
    timestamp: new Date().toISOString(),
  }, {
    status: isHealthy ? 200 : 503,
  });
}
