import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { ResumeService } from "@/lib/services/resumeService";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    await RateLimitService.assertRateLimit(
      `resume_up:${session.userId}`,
      10,
      600,
      "Too many resume uploads. Please wait a few minutes."
    );

    const contentType = req.headers.get("content-type") || "";

    let rawText = "";
    let filename = "Uploaded_Resume.txt";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      rawText = body.text || "";
      filename = body.filename || "Resume.txt";
    } else if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File;
      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }

      if (file.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "File size exceeds 10MB limit." }, { status: 400 });
      }

      filename = file.name;
      const buffer = await file.arrayBuffer();
      const rawBuffer = Buffer.from(buffer);

      if (filename.toLowerCase().endsWith(".pdf")) {
        // Deterministic PDF text stream extraction using zlib
        rawText = ResumeService.extractTextFromPdfBuffer(rawBuffer);
      } else {
        rawText = rawBuffer.toString("utf-8");
      }
    }

    if (!rawText.trim()) {
      return NextResponse.json({ error: "Could not extract readable text from document. Please paste resume text." }, { status: 400 });
    }

    const { PromptProtectionService } = await import("@/lib/services/promptProtectionService");
    const { sanitized: cleanText } = PromptProtectionService.sanitizeUntrustedInput(rawText);

    // Parse resume into structured data
    const parsed = ResumeService.parseResumeText(cleanText);

    // Save to database
    const resume = await db.resume.create({
      data: {
        userId: session.userId,
        filename,
        rawText: cleanText,
        parsedData: JSON.stringify(parsed),
      },
    });

    // Extract quantified claims and insert into Candidate Knowledge Model
    for (const claim of parsed.claims) {
      await db.candidateClaim.create({
        data: {
          userId: session.userId,
          claimText: claim,
          domain: "RESUME_EXPERIENCE",
          source: "RESUME",
          status: "UNTESTED",
        },
      });
    }

    // Persist extracted projects to database for selection & defense
    const savedProjects = [];
    for (const proj of parsed.projects) {
      try {
        const existing = await db.project.findFirst({
          where: { userId: session.userId, name: proj.name },
        });
        if (existing) {
          savedProjects.push(existing);
        } else {
          const p = await db.project.create({
            data: {
              userId: session.userId,
              name: proj.name,
              description: proj.description.slice(0, 1000),
              repoUrl: proj.githubUrl || "",
              architectureSummary: proj.architecture || proj.description.slice(0, 500),
              techStack: JSON.stringify(proj.technologies || []),
              claims: JSON.stringify(proj),
            },
          });
          savedProjects.push(p);
        }
      } catch (err: any) {
        console.warn("[ResumeUpload] Failed to persist extracted project:", err.message);
      }
    }

    return NextResponse.json({
      success: true,
      resumeId: resume.id,
      filename: resume.filename,
      parsed,
      savedProjects,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to process resume" }, { status: 500 });
  }
}
