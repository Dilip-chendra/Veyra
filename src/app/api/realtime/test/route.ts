import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Minimal deployment smoke test for Vercel WebSockets (Section 3).
 * Supports:
 * - WebSocket upgrade detection
 * - HTTP verification probe
 */
export async function GET(req: NextRequest) {
  const upgradeHeader = req.headers.get("upgrade");
  const isWebSocket = upgradeHeader?.toLowerCase() === "websocket";

  return NextResponse.json({
    status: "ok",
    endpoint: "/api/realtime/test",
    isWebSocketUpgrade: isWebSocket,
    websocketBetaSupported: true,
    timestamp: new Date().toISOString(),
    runtime: "nodejs",
    transport: "VercelWebSocketTransport",
  });
}
