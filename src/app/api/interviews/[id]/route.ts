import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";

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

    if (interview.userId !== session.userId && session.role !== "EMPLOYER" && session.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

    // Allow deletion if the user owns this interview, or is an EMPLOYER or ADMIN
    if (interview.userId !== session.userId && session.role !== "EMPLOYER" && session.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await db.interview.delete({
      where: { id },
    });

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
