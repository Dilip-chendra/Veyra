import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { ResumeService } from "@/lib/services/resumeService";

import { RESUME_PROJECT_EXTRACTION_VERSION } from "@/lib/services/resumeProjectCleanupService";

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
    let fileUrl = "";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      rawText = typeof body.text === "string" ? body.text : "";
      filename = typeof body.filename === "string" ? body.filename : "Resume.txt";
    } else if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File;
      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }

      if (file.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "File size exceeds 10MB limit. Please upload a smaller document." }, { status: 400 });
      }

      filename = file.name || "Uploaded_Resume.pdf";
      const lowerName = filename.toLowerCase();
      const isAllowed = lowerName.endsWith(".pdf") || lowerName.endsWith(".docx") || lowerName.endsWith(".txt") || lowerName.endsWith(".rtf") || lowerName.endsWith(".md");
      if (!isAllowed) {
        return NextResponse.json({ error: "Unsupported file format. Please upload a PDF, DOCX, or TXT resume." }, { status: 400 });
      }

      const buffer = await file.arrayBuffer();
      const rawBuffer = Buffer.from(buffer);

      // Persist binary document in object storage (R2/S3) or secure database reference
      try {
        const { StorageService } = await import("@/lib/services/storageService");
        const storageResult = await StorageService.uploadResume(
          session.userId,
          filename,
          rawBuffer,
          file.type || "application/octet-stream"
        );
        fileUrl = storageResult.url;
      } catch (storageErr: any) {
        console.warn("[ResumeUpload] StorageService upload warning:", storageErr?.message);
      }

      // Safe text extraction from PDF, DOCX, or text files
      rawText = ResumeService.extractTextFromFileBuffer(filename, rawBuffer);
    }

    // Sanitize untrusted input against prompt injections and strip UTF-8 null bytes
    const { PromptProtectionService } = await import("@/lib/services/promptProtectionService");
    const { sanitized: cleanText } = PromptProtectionService.sanitizeUntrustedInput(rawText);
    const sanitizedText = ResumeService.sanitizeResumeText(cleanText);

    if (!sanitizedText || sanitizedText.trim().length < 15) {
      return NextResponse.json({
        error: "We uploaded your resume, but couldn't extract readable text. Please upload a text-based PDF or DOCX, or paste your resume text."
      }, { status: 400 });
    }

    const sanitizedFilename = ResumeService.sanitizeResumeText(filename).replace(/[\r\n\t]/g, " ").slice(0, 200) || "Uploaded_Resume.pdf";

    // Parse resume into structured data with guaranteed UTF-8 sanitized attributes + optional bounded AI disambiguation
    const parsed = await ResumeService.parseResumeTextWithOptionalAI(sanitizedText);

    // Save to database with Postgres UTF-8 resilience
    let resume;
    try {
      resume = await db.resume.create({
        data: {
          userId: session.userId,
          filename: sanitizedFilename,
          fileUrl,
          rawText: sanitizedText,
          parsedData: JSON.stringify(parsed),
        },
      });
    } catch (dbErr: any) {
      console.error("[ResumeUpload] Database error persisting resume:", dbErr);
      const isEncoding = dbErr?.code === "22021" || dbErr?.message?.includes("0x00") || dbErr?.message?.includes("encoding");
      const userMessage = isEncoding
        ? "We couldn't process your resume because of an encoding issue. Your file has not been added. Please retry or upload another PDF, or paste your resume text."
        : "Failed to save your resume to your account. Please try again or paste your resume text.";
      return NextResponse.json({ error: userMessage }, { status: 500 });
    }

    // Extract quantified claims and insert into Candidate Knowledge Model
    for (const claim of parsed.claims) {
      try {
        const cleanClaim = ResumeService.sanitizeResumeText(claim).slice(0, 500);
        if (cleanClaim.length > 5) {
          await db.candidateClaim.create({
            data: {
              userId: session.userId,
              claimText: cleanClaim,
              domain: "RESUME_EXPERIENCE",
              source: "RESUME",
              status: "UNTESTED",
            },
          });
        }
      } catch (claimErr: any) {
        console.warn("[ResumeUpload] Failed to persist claim:", claimErr?.message);
      }
    }

    // Persist extracted projects to database for selection & defense
    const savedProjects = [];
    for (const proj of parsed.projects) {
      try {
        const cleanProjName = ResumeService.sanitizeResumeText(proj.name).slice(0, 150);
        const existing = await db.project.findFirst({
          where: { userId: session.userId, name: cleanProjName },
        });
        if (existing) {
          savedProjects.push(existing);
        } else {
          const p = await db.project.create({
            data: {
              userId: session.userId,
              name: cleanProjName,
              description: ResumeService.sanitizeResumeText(proj.description || "").slice(0, 1000),
              repoUrl: ResumeService.sanitizeResumeText(proj.githubUrl || "").slice(0, 255),
              architectureSummary: ResumeService.sanitizeResumeText(proj.architecture || proj.description || "").slice(0, 500),
              techStack: JSON.stringify(proj.technologies || []),
              claims: JSON.stringify({ ...proj, extractionVersion: RESUME_PROJECT_EXTRACTION_VERSION }),
            },
          });
          savedProjects.push(p);
        }
      } catch (err: any) {
        console.warn("[ResumeUpload] Failed to persist extracted project:", err?.message);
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
    console.error("[ResumeUpload] Unexpected error:", err);
    let message = "Failed to process resume. Please verify the file and try again.";
    if (err?.code === "22021" || err?.message?.includes("0x00") || err?.message?.includes("encoding")) {
      message = "We couldn't process your resume because of an encoding issue. Your file has not been added. Please retry or upload another PDF, or paste your resume text.";
    } else if (err?.message && !err.message.includes("prisma") && !err.message.includes("Postgres") && !err.message.includes("ConnectorError")) {
      message = err.message;
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
