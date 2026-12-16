import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const interview = await db.interview.findUnique({
      where: { id },
      include: {
        stages: true,
        report: true,
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    if (!(await AuthorizationService.canAccessInterviewStrict(session, interview as any))) {
      return NextResponse.json({ error: "Forbidden: You do not have permission to access this interview session" }, { status: 403 });
    }

    return NextResponse.json({ interview });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch interview" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const interview = await db.interview.findUnique({
      where: { id },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // Allow deletion if the user owns this interview, or is an authorized active employer/admin
    if (!(await AuthorizationService.canAccessInterviewStrict(session, interview as any))) {
      return NextResponse.json({ error: "Forbidden: You do not have permission to delete this interview session" }, { status: 403 });
    }

    await db.interview.delete({
      where: { id },
    });

    await db.auditEvent.create({
      data: {
        userId: session.userId,
        orgId: interview.orgId || undefined,
        action: "INTERVIEW_DELETED",
        details: JSON.stringify({ interviewId: id, candidateUserId: interview.userId }),
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Interview session deleted successfully",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete interview session" },
      { status: 500 }
    );
  }
}
