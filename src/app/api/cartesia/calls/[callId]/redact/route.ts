import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AuthorizationService } from "@/lib/auth/authorization";
import { CartesiaManagedAgentProvider } from "@/lib/providers/cartesiaManagedAgentProvider";

export const runtime = "nodejs";

/**
 * POST /api/cartesia/calls/[callId]/redact
 *
 * Allows authenticated interview owner or Admin to permanently delete Cartesia-hosted
 * audio recordings, transcripts, summaries, and metadata for a call (DELETE /agents/calls/{callId}).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ callId: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { callId } = await params;
  if (!callId || callId.length < 4) {
    return NextResponse.json({ error: "Invalid callId" }, { status: 400 });
  }

  let body: { interviewId?: string } = {};
  try {
    body = await req.json();
  } catch {}

  if (body.interviewId) {
    const interview = await db.interview.findUnique({
      where: { id: body.interviewId },
      select: { id: true, userId: true, orgId: true },
    });
    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }
    if (!AuthorizationService.canAccessInterview(session, interview)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (session.role !== "ADMIN" && session.role !== "COFOUNDER") {
    return NextResponse.json(
      { error: "interviewId is required to authorize call recording redaction." },
      { status: 400 }
    );
  }

  const result = await CartesiaManagedAgentProvider.redactAndDeleteAgentCall(callId);

  if (body.interviewId) {
    await db.interviewEvent.create({
      data: {
        interviewId: body.interviewId,
        eventType: "CARTESIA_CALL_REDACTED",
        payload: JSON.stringify({
          ...result,
          triggeredBy: session.userId,
        }),
      },
    }).catch(() => {});
  }

  return NextResponse.json(result, { status: result.redacted ? 200 : 502 });
}
