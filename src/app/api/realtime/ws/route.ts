import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Realtime WebSocket Route Handler
 * 
 * In serverless environments, bidirectional WebSockets must connect to an active
 * persistent relay. Returning bare HTTP 101 without socket binding is strictly prohibited.
 */
export async function GET(req: NextRequest) {
  const upgradeHeader = req.headers.get("upgrade");
  if (upgradeHeader?.toLowerCase() === "websocket") {
    return new Response(
      JSON.stringify({
        error: "Upgrade Required. Direct WebSocket connections require an active persistent relay.",
        code: "WEBSOCKET_RELAY_REQUIRED",
      }),
      {
        status: 426,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  return NextResponse.json({
    message: "Realtime WebSocket gateway. Connect with wss:// protocol to the active relay.",
    protocol: "RealtimeInterviewTransport",
    status: "active",
  });
}
