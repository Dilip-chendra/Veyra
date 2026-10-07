import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sessions = await SessionSecurityService.getActiveSessions(session.userId);
  return NextResponse.json({ success: true, sessions });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { sessionId, revokeAll } = body;

    if (revokeAll) {
      // Sign out all devices
      await SessionSecurityService.revokeAllUserSessions(session.userId);
      return NextResponse.json({ success: true, message: "All sessions have been revoked." });
    }

    if (sessionId) {
      await SessionSecurityService.revokeSession(sessionId, session.userId);
      return NextResponse.json({ success: true, message: "Session revoked successfully." });
    }

    return NextResponse.json({ error: "Please specify sessionId or revokeAll: true" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to manage session" }, { status: 500 });
  }
}
