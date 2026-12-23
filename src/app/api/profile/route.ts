import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { filterOutLegacyAutoExtractedProjects } from "@/lib/services/resumeProjectCleanupService";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [profile, claims, skillAssessments, resumes, rawProjects] = await Promise.all([
    db.candidateProfile.findUnique({
      where: { userId: session.userId },
    }),
    db.candidateClaim.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.skillAssessment.findMany({
      where: { userId: session.userId },
      include: { skill: true },
      take: 100,
    }),
    db.resume.findMany({
      where: { userId: session.userId },
      select: { id: true, filename: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.project.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const { projects } = filterOutLegacyAutoExtractedProjects(rawProjects);

  return NextResponse.json(
    {
      profile: profile || {
        targetRole: "Software Engineer",
        experienceLevel: "Mid-Level",
        preferredLanguage: "en-US",
        technicalDomains: "[]",
        interviewerStyle: "PROFESSIONAL",
        targetCompanies: "",
        interviewGoals: "",
        confidenceLevel: "Moderate",
      },
      claims,
      skillAssessments,
      resumes,
      projects,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();

  const updatedProfile = await db.candidateProfile.upsert({
    where: { userId: session.userId },
    update: {
      targetRole: body.targetRole,
      experienceLevel: body.experienceLevel,
      preferredLanguage: body.preferredLanguage || "en-US",
      technicalDomains: JSON.stringify(body.technicalDomains || []),
      interviewerStyle: body.interviewerStyle || "PROFESSIONAL",
      targetCompanies: body.targetCompanies || "",
      interviewGoals: body.interviewGoals || "",
      confidenceLevel: body.confidenceLevel || "Moderate",
      githubHandle: body.githubHandle || "",
      linkedinUrl: body.linkedinUrl || "",
      preferredInterviewer: body.preferredInterviewer || "Elena Rostova",
      defaultDuration: Number(body.defaultDuration) || 30,
      defaultDifficulty: body.defaultDifficulty || "ADAPTIVE",
    },
    create: {
      userId: session.userId,
      targetRole: body.targetRole || "Software Engineer",
      experienceLevel: body.experienceLevel || "Mid-Level",
      preferredLanguage: body.preferredLanguage || "en-US",
      technicalDomains: JSON.stringify(body.technicalDomains || []),
      interviewerStyle: body.interviewerStyle || "PROFESSIONAL",
      targetCompanies: body.targetCompanies || "",
      interviewGoals: body.interviewGoals || "",
      confidenceLevel: body.confidenceLevel || "Moderate",
      githubHandle: body.githubHandle || "",
      linkedinUrl: body.linkedinUrl || "",
      preferredInterviewer: body.preferredInterviewer || "Elena Rostova",
      defaultDuration: Number(body.defaultDuration) || 30,
      defaultDifficulty: body.defaultDifficulty || "ADAPTIVE",
    },
  });

  return NextResponse.json({ success: true, profile: updatedProfile });
}
