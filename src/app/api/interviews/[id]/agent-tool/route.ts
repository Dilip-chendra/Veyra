import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AuthorizationService } from "@/lib/auth/authorization";
import { InterviewBrainAgentBridge } from "@/lib/services/interviewBrainAgentBridge";
import { validateActiveInterviewState } from "@/lib/integrity/textTurnValidator";

export const runtime = "nodejs";

/**
 * POST /api/interviews/[id]/agent-tool
 *
 * Authenticated execution gateway for Cartesia Managed Agent client tools.
 * Preserves multi-tenant session isolation and InterviewBrain turn/score ownership.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  try {
    await RateLimitService.assertRateLimit(
      `agent_tool:${session.userId}`,
      60,
      60,
      "Tool execution rate limit reached. Please pause briefly."
    );
  } catch (rateErr: unknown) {
    return NextResponse.json(
      { error: rateErr instanceof Error ? rateErr.message : "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const interview = await db.interview.findUnique({
    where: { id: interviewId },
    select: { id: true, userId: true, orgId: true, status: true, startedAt: true, durationMinutes: true, blueprint: true },
  });

  if (!interview) {
    return NextResponse.json({ error: "Interview session not found." }, { status: 404 });
  }

  if (!AuthorizationService.canAccessInterview(session, interview)) {
    return NextResponse.json(
      { error: "Forbidden: You cannot dispatch agent tools for another user's interview." },
      { status: 403 }
    );
  }

  let body: {
    toolName?: string;
    args?: Record<string, unknown>;
    elapsedSeconds?: number;
    callId?: string;
    liveContext?: {
      activeMode?: string;
      codeState?: Record<string, unknown> | null;
      whiteboardState?: Record<string, unknown> | null;
    } | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body.toolName || typeof body.toolName !== "string") {
    return NextResponse.json({ error: "toolName is required." }, { status: 400 });
  }

  if (body.toolName !== "get_active_interview_context") {
    let bp: Record<string, any> = {};
    try {
      bp = JSON.parse(interview.blueprint || "{}");
    } catch {}
    const activeCheck = validateActiveInterviewState(interview as any, bp);
    if (!activeCheck.allowed) {
      return NextResponse.json(
        { ok: false, toolName: body.toolName, code: activeCheck.code, error: activeCheck.error || "Assessment is not active." },
        { status: activeCheck.statusCode }
      );
    }
  }

  try {
    const result = await InterviewBrainAgentBridge.executeToolCall({
      interviewId,
      userId: session.userId,
      toolName: body.toolName,
      args: body.args && typeof body.args === "object" ? body.args : {},
      elapsedSeconds: typeof body.elapsedSeconds === "number" ? body.elapsedSeconds : 0,
      callId: typeof body.callId === "string" ? body.callId : undefined,
      liveContext: body.liveContext && typeof body.liveContext === "object" ? body.liveContext : undefined,
    });

    return NextResponse.json(result, {
      status: result.ok ? 200 : result.blockedByPolicy ? 403 : 400,
    });
  } catch (err: unknown) {
    console.error("[AgentTool] Tool execution failed:", err instanceof Error ? err.message : String(err));
    return NextResponse.json(
      { ok: false, error: "Failed to execute InterviewBrain agent tool." },
      { status: 500 }
    );
  }
}
