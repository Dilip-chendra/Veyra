import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AuthorizationService } from "@/lib/auth/authorization";
import {
  applyRoundTransitionToBlueprint,
  hydrateRoundStateFromBlueprint,
} from "@/lib/services/interviewRoundService";

export const runtime = "nodejs";

/**
 * POST /api/interviews/[id]/round
 * Authoritative round-switching & draft preservation endpoint for non-Edge Next.js runtimes.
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
  const interview = await db.interview.findUnique({
    where: { id: interviewId },
  });

  if (!interview) {
    return NextResponse.json({ error: "Interview not found" }, { status: 404 });
  }

  if (!AuthorizationService.canAccessInterview(session, interview)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (interview.status === "COMPLETED") {
    return NextResponse.json({ error: "Interview already completed" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  let bp: Record<string, any> = {};
  try {
    bp = JSON.parse(interview.blueprint || "{}");
  } catch {}

  const action = String(body.action || "switch");
  if (action === "save_draft") {
    const state = hydrateRoundStateFromBlueprint(
      interview.interviewType,
      interview.role,
      interview.difficulty,
      bp
    );
    const nowIso = new Date().toISOString();
    if (body.currentCodeState?.code !== undefined) {
      const pid = body.currentCodeState.problemId || state.codingProblem?.id || "default_coding_problem";
      state.savedCodeByProblem = {
        ...state.savedCodeByProblem,
        [pid]: {
          language: String(body.currentCodeState.language || "python"),
          code: String(body.currentCodeState.code),
          updatedAt: nowIso,
          ...(body.currentCodeState.lastRunSummary
            ? { lastRunSummary: String(body.currentCodeState.lastRunSummary).slice(0, 400) }
            : {}),
        },
      };
    }
    if (body.currentWhiteboardState && Array.isArray(body.currentWhiteboardState.nodes)) {
      state.whiteboardState = body.currentWhiteboardState;
      bp.whiteboardState = body.currentWhiteboardState;
    }
    state.updatedAt = nowIso;
    bp.roundState = state;
    await db.interview.update({
      where: { id: interviewId },
      data: { blueprint: JSON.stringify(bp) },
    });
    return NextResponse.json({ ok: true, saved: true, roundState: state });
  }

  const targetRound = String(body.targetRound || body.mode || "").trim();
  const transition = applyRoundTransitionToBlueprint({
    interviewType: interview.interviewType,
    role: interview.role,
    difficulty: interview.difficulty,
    blueprint: bp,
    targetRoundRaw: targetRound,
    source: body.source === "voice_agent" || body.source === "voice_turn" ? body.source : "manual_ui",
    focusArea: typeof body.focusArea === "string" ? body.focusArea : undefined,
    forceNewProblem: Boolean(body.forceNewProblem),
    transitionId: typeof body.transitionId === "string" ? body.transitionId : undefined,
    currentCodeState: body.currentCodeState || null,
    currentWhiteboardState: body.currentWhiteboardState || null,
  });

  if (!transition.ok) {
    return NextResponse.json(
      {
        ok: false,
        blockedByPolicy: Boolean(transition.blockedByPolicy),
        code: transition.code || "ROUND_RESTRICTED",
        error: transition.error || "Round switch is restricted.",
        activeMode: transition.activeMode,
        roundState: transition.roundState,
      },
      { status: transition.blockedByPolicy ? 403 : 400 }
    );
  }

  await db.interview.update({
    where: { id: interviewId },
    data: { blueprint: JSON.stringify(transition.updatedBlueprint) },
  });

  return NextResponse.json({
    ok: true,
    activeMode: transition.activeMode,
    previousRound: transition.previousRound,
    roundState: transition.roundState,
    codingProblem: transition.codingProblem,
    systemDesignProblem: transition.systemDesignProblem,
    authoritativeSpokenPrompt: transition.authoritativeSpokenPrompt,
  });
}
