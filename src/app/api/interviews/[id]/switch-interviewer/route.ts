import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import { InterviewerPersonaRegistry } from "@/lib/services/interviewerPersonaRegistry";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;

  try {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: {
        id: true,
        userId: true,
        orgId: true,
        status: true,
        blueprint: true,
        title: true,
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    if (!AuthorizationService.canAccessInterview(session, interview as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json(
      {
        error: "Switching interviewer persona during an active interview is disabled.",
        code: "INTERVIEWER_SWITCH_DISABLED",
      },
      { status: 403 }
    );
  } catch (err: any) {
    console.error("[Switch Interviewer] Error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to switch interviewer" },
      { status: 500 }
    );
  }
}
