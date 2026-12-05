import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AuthorizationService } from "@/lib/auth/authorization";
import { CartesiaManagedAgentProvider } from "@/lib/providers/cartesiaManagedAgentProvider";
import { CartesiaUsageMonitor } from "@/lib/services/cartesiaUsageMonitor";
import { InterviewerPersonaRegistry } from "@/lib/services/interviewerPersonaRegistry";

export const runtime = "nodejs";

/**
 * POST /api/cartesia/agent-session
 *
 * Mints a short-lived, single-use / scoped browser WebSocket credential for Cartesia Managed Agents.
 *
 * Security Guarantees:
 * - Requires active authenticated user session + interview ownership authorization.
 * - CARTESIA_API_KEY and CARTESIA_ADMIN_API_KEY NEVER leave the server or appear in logs/responses.
 * - Applies strict rate limiting (max 8 mints / 5 min per user).
 * - Checks phased rollout feature flag & Voice Agent balance before minting.
 * - Sets Cache-Control: no-store to prohibit token caching.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized: Sign in required for voice agent session provisioning." },
      { status: 401, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  }

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  try {
    await RateLimitService.assertRateLimit(
      `agent_session:${session.userId}`,
      8,
      300,
      "Too many Managed Agent session requests. Please wait a moment."
    );
  } catch (rateErr: unknown) {
    return NextResponse.json(
      {
        error: rateErr instanceof Error ? rateErr.message : "Rate limit exceeded",
        fallbackMode: "standalone_voice",
      },
      { status: 429, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  }

  let body: { interviewId?: string; gender?: "female" | "male" } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const interviewId = body.interviewId?.trim();
  if (!interviewId) {
    return NextResponse.json(
      { error: "interviewId is required." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const interview = await db.interview.findUnique({
    where: { id: interviewId },
    include: {
      stages: { orderBy: { order: "asc" } },
      questions: { orderBy: { order: "asc" }, take: 1 },
      resume: true,
      project: true,
    },
  });

  if (!interview) {
    return NextResponse.json(
      { error: "Interview session not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!AuthorizationService.canAccessInterview(session, interview)) {
    return NextResponse.json(
      { error: "Forbidden: Cannot mint Managed Agent session for another user's interview." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Verify feature flag, mode eligibility, live model availability & balance limits
  const gate = await CartesiaUsageMonitor.canLaunchManagedAgentSession({
    interviewType: interview.interviewType,
  });

  if (!gate.allowed) {
    return NextResponse.json(
      {
        managedAgentAvailable: false,
        fallbackMode: gate.fallbackMode,
        reason: gate.reason,
      },
      { status: 200, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  }

  let parsedBp: Record<string, unknown> = {};
  try {
    parsedBp = JSON.parse(interview.blueprint || "{}") as Record<string, unknown>;
  } catch {}

  const personaHint =
    body.gender ||
    (parsedBp.interviewerName as string) ||
    (parsedBp.interviewerGender as string) ||
    interview.title;
  const persona = InterviewerPersonaRegistry.getPersona(personaHint);

  const activeStage = interview.stages[interview.currentStageIndex] || interview.stages[0];
  const openingQuestion =
    interview.questions[0]?.questionText ||
    (parsedBp.initialQuestion as string) ||
    `Welcome. Let's discuss your architecture and technical experience for the ${interview.role} position.`;

  try {
    const credentials = await CartesiaManagedAgentProvider.createBrowserWebSocketSession({
      interviewId: interview.id,
      role: interview.role,
      interviewType: interview.interviewType,
      gender: persona.gender,
      candidateName: session.name || "Candidate",
      currentQuestion: openingQuestion,
      currentStageName: activeStage?.name || "Introduction & Technical Background",
      resumeSummary: interview.resume?.rawText?.slice(0, 600),
      projectSummary: interview.project
        ? `${interview.project.name}: ${interview.project.architectureSummary || interview.project.description}`
        : undefined,
      profile: interview.interviewType === "SYSTEM_DESIGN" ? "TECHNICAL_INTERVIEW" : "FAST_INTERVIEW",
    });

    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "CARTESIA_AGENT_SESSION_PROVISIONED",
        payload: JSON.stringify({
          agentId: credentials.agentId,
          modelId: credentials.modelId,
          voiceId: credentials.voiceId,
          tokenType: credentials.tokenType,
          expiresInSeconds: credentials.expiresInSeconds,
        }),
      },
    }).catch(() => {});

    return NextResponse.json(
      {
        managedAgentAvailable: true,
        ...credentials,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          Pragma: "no-cache",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[CartesiaAgentSession] Provisioning unavailable, falling back cleanly:", msg);
    return NextResponse.json(
      {
        managedAgentAvailable: false,
        fallbackMode: "standalone_voice",
        reason: msg,
      },
      { status: 200, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  }
}
