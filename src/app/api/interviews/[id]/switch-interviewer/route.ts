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

    if (interview.status === "COMPLETED") {
      return NextResponse.json({ error: "Cannot switch interviewer on completed interview" }, { status: 400 });
    }

    const body = await req.json();
    const targetPersonaId = body.targetPersona || (body.gender === "male" ? "marcus" : "elena");
    const newPersona = InterviewerPersonaRegistry.getPersona(targetPersonaId);

    // Update Blueprint
    let blueprint: any = {};
    try {
      blueprint = JSON.parse(interview.blueprint || "{}");
    } catch {}

    const previousInterviewer = blueprint.interviewerName || "Elena Rostova";
    blueprint.interviewerGender = newPersona.gender;
    blueprint.interviewerName = newPersona.displayName;
    blueprint.interviewerTitle = newPersona.professionalTitle;
    blueprint.interviewerId = newPersona.interviewerId;

    await db.interview.update({
      where: { id: interviewId },
      data: {
        blueprint: JSON.stringify(blueprint),
      },
    });

    // Record interview event
    await db.interviewEvent.create({
      data: {
        interviewId,
        eventType: "INTERVIEWER_SWITCHED",
        payload: JSON.stringify({
          fromInterviewer: previousInterviewer,
          toInterviewer: newPersona.displayName,
          gender: newPersona.gender,
          personaId: newPersona.interviewerId,
          timestamp: new Date().toISOString(),
        }),
      },
    });

    return NextResponse.json({
      success: true,
      persona: {
        interviewerId: newPersona.interviewerId,
        gender: newPersona.gender,
        displayName: newPersona.displayName,
        professionalTitle: newPersona.professionalTitle,
      },
      message: `Switched interviewer to ${newPersona.displayName}`,
    });
  } catch (err: any) {
    console.error("[Switch Interviewer] Error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to switch interviewer" },
      { status: 500 }
    );
  }
}
