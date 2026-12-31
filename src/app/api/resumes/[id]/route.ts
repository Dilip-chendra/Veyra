import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { ResumeService } from "@/lib/services/resumeService";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const resume = await db.resume.findFirst({
    where: { id, userId: session.userId },
  });
  if (!resume) return NextResponse.json({ error: "Resume not found" }, { status: 404 });

  let parsed: any = {};
  try {
    parsed = resume.parsedData ? JSON.parse(resume.parsedData) : ResumeService.parseResumeText(resume.rawText || "");
  } catch {}

  return NextResponse.json({
    resume: {
      id: resume.id,
      filename: resume.filename,
      createdAt: resume.createdAt,
      rawTextPreview: (resume.rawText || "").slice(0, 1200),
      parsedSummary: {
        skills: Array.isArray(parsed.skills) ? parsed.skills.slice(0, 18) : [],
        experience: Array.isArray(parsed.experience) ? parsed.experience.slice(0, 6) : [],
        education: Array.isArray(parsed.education) ? parsed.education.slice(0, 4) : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        claims: Array.isArray(parsed.claims) ? parsed.claims.slice(0, 10) : [],
        extractionMethod: parsed.extractionMethod || null,
        ocrUsed: Boolean(parsed.ocrUsed),
        summary: typeof parsed.summary === "string" ? parsed.summary : "",
      },
    },
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const existing = await db.resume.findFirst({
    where: { id, userId: session.userId },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Resume not found" }, { status: 404 });

  await db.resume.delete({ where: { id: existing.id } });
  return NextResponse.json({ success: true, deletedId: existing.id });
}
