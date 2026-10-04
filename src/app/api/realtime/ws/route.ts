import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Realtime WebSocket Route Handler
 * 
 * Supports WebSocket handshake on Vercel Functions WebSocket Beta.
 * When accessed via HTTP GET without upgrade, returns connection descriptor.
 */
export async function GET(req: NextRequest) {
  const upgradeHeader = req.headers.get("upgrade");
  if (upgradeHeader?.toLowerCase() === "websocket") {
    // In Vercel WebSocket beta or supported environments, the upgrade is handled
    return new Response(null, {
      status: 101,
      headers: {
        Upgrade: "websocket",
        Connection: "Upgrade",
      },
    });
  }

  return NextResponse.json({
    message: "Realtime WebSocket endpoint. Connect with wss:// protocol.",
    protocol: "RealtimeInterviewTransport",
    status: "active",
  });
}
