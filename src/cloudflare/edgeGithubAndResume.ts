import { consumeRateLimit, verifyEdgeSession } from "./edgeAuth.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getSql,
  jsonResponse,
} from "./edgeShared.ts";
import { GitHubApiError, GitHubService } from "../lib/services/githubService.ts";
import { JobDescriptionService } from "../lib/services/jobDescriptionService.ts";
import { PromptProtectionService } from "../lib/services/promptProtectionService.ts";
import { ResumeService } from "../lib/services/resumeService.ts";
import { RESUME_PROJECT_EXTRACTION_VERSION } from "../lib/services/resumeProjectCleanupService.ts";

function extractResumeSummary(parsedJsonRaw: any, rawText?: string) {
  let parsed: any = {};
  if (parsedJsonRaw && typeof parsedJsonRaw === "object") {
    parsed = parsedJsonRaw;
  } else if (typeof parsedJsonRaw === "string" && parsedJsonRaw.trim()) {
    try {
      parsed = JSON.parse(parsedJsonRaw);
    } catch {}
  } else if (rawText && rawText.trim()) {
    try {
      parsed = ResumeService.parseResumeText(rawText);
    } catch {}
  }
  const skills: string[] = Array.isArray(parsed.skills)
    ? parsed.skills.map((s: any) => String(s)).filter(Boolean).slice(0, 18)
    : Array.isArray(parsed.technologies)
      ? parsed.technologies.map((s: any) => String(s)).filter(Boolean).slice(0, 18)
      : [];
  const experience: string[] = Array.isArray(parsed.experience)
    ? parsed.experience.map((e: any) => (typeof e === "string" ? e : e?.summary || e?.title || JSON.stringify(e))).filter(Boolean).slice(0, 6)
    : [];
  const education: string[] = Array.isArray(parsed.education)
    ? parsed.education.map((e: any) => (typeof e === "string" ? e : e?.degree || e?.school || JSON.stringify(e))).filter(Boolean).slice(0, 4)
    : [];
  const projects: any[] = Array.isArray(parsed.projects) ? parsed.projects : [];
  const claims: string[] = Array.isArray(parsed.claims) ? parsed.claims.map((c: any) => String(c)).slice(0, 10) : [];
  return {
    skills,
    experience,
    education,
    projects,
    claims,
    extractionMethod: parsed.extractionMethod || null,
    ocrUsed: Boolean(parsed.ocrUsed),
    summary: typeof parsed.summary === "string" ? parsed.summary : "",
  };
}

/**
 * GET /api/github/repos?input=username_or_profile_url
 */
export async function handleGithubReposGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const input = (url.searchParams.get("input") || url.searchParams.get("username") || "").trim();
  if (!input) {
    return jsonResponse(
      { error: "Provide a GitHub username or profile URL (e.g. Dilip-chendra).", code: "MISSING_GITHUB_INPUT" },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const sql = getSql(env);
  if (sql) {
    const allowed = await consumeRateLimit(sql, `github_repos:${session.userId}`, 25, 300);
    if (!allowed) {
      return jsonResponse(
        { error: "Too many GitHub repository lookups. Please wait a moment.", code: "RATE_LIMITED" },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  try {
    const optionalToken = (req.headers.get("x-github-token") || "").trim() || undefined;
    const result = await GitHubService.listUserPublicRepositories(
      input,
      optionalToken,
      env as Record<string, string | undefined>
    );
    return jsonResponse({ success: true, ...result }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err: any) {
    if (err instanceof GitHubApiError) {
      return jsonResponse(
        { error: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds },
        err.status,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    return jsonResponse(
      { error: err?.message || "Failed to list GitHub repositories.", code: "GITHUB_UPSTREAM_ERROR" },
      502,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * POST /api/github/analyze
 * Inspects one or multiple public/authorized GitHub repositories rapidly on Edge and persists Project + Repository rows.
 */
export async function handleGithubAnalyzePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const allowed = await consumeRateLimit(sql, `github_an:${session.userId}`, 20, 600);
  if (!allowed) {
    return jsonResponse(
      { error: "Too many repository analysis requests. Please wait a few minutes.", code: "RATE_LIMITED" },
      429,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body: any = await req.json().catch(() => ({}));
  const token = typeof body.token === "string" && body.token.trim() ? body.token.trim() : undefined;
  const repoUrlsInput: string[] = Array.isArray(body.repoUrls)
    ? body.repoUrls.map((u: any) => String(u || "").trim()).filter(Boolean).slice(0, 4)
    : [];
  const singleInput = String(body.repoUrl || body.url || "").trim();

  if (!singleInput && repoUrlsInput.length === 0) {
    return jsonResponse({ error: "Repository URL or username is required.", code: "INVALID_GITHUB_INPUT" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  // If the caller supplied a bare username or profile URL (`https://github.com/Dilip-chendra`) in the URL box,
  // auto-normalize it into a clean repository discovery response instead of throwing!
  if (singleInput && repoUrlsInput.length === 0) {
    const parsedSingle = GitHubService.parseGitHubInput(singleInput);
    if (!parsedSingle) {
      return jsonResponse(
        {
          error: `Invalid GitHub reference "${singleInput}". Enter a GitHub repository URL (https://github.com/owner/repo) or profile URL (https://github.com/username).`,
          code: "INVALID_GITHUB_INPUT",
        },
        400,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    if (parsedSingle.kind === "user") {
      try {
        const listing = await GitHubService.listUserPublicRepositories(
          parsedSingle.owner,
          token,
          env as Record<string, string | undefined>
        );
        return jsonResponse(
          {
            success: true,
            kind: "USER_PROFILE_LISTING",
            ...listing,
            message: `Found ${listing.repositories.length} public repository(ies) for @${listing.username}. Select one or more to inspect.`,
          },
          200,
          PRIVATE_NO_STORE_HEADERS
        );
      } catch (err: any) {
        if (err instanceof GitHubApiError) {
          return jsonResponse(
            { error: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds },
            err.status,
            PRIVATE_NO_STORE_HEADERS
          );
        }
        return jsonResponse({ error: err?.message || "GitHub profile lookup failed" }, 502, PRIVATE_NO_STORE_HEADERS);
      }
    }
  }

  const targets = repoUrlsInput.length > 0 ? repoUrlsInput : [singleInput];
  const savedAnalyses: Array<{ projectId: string; analysis: any; repoUrl: string }> = [];

  try {
    for (const targetUrl of targets) {
      const analysis = await GitHubService.analyzeRepository(
        targetUrl,
        token,
        env as Record<string, string | undefined>,
        // Fast Edge execution: keep within Worker CPU/wall budget cleanly, or run quick AI questions only for single target
        { skipAiQuestions: targets.length > 1 }
      );

      const projName = `${analysis.owner}/${analysis.repoName}`;
      const existingRows = (await sql(
        `SELECT "id" FROM "Project" WHERE "userId" = $1 AND "name" = $2 ORDER BY "createdAt" DESC LIMIT 1`,
        [session.userId, projName]
      )) as any[];

      const projectId = existingRows[0]?.id || generateId("prj");
      const repositoryId = generateId("repo");
      const repoHtmlUrl = `https://github.com/${analysis.owner}/${analysis.repoName}`;

      const ops: any[] = [];
      if (existingRows[0]?.id) {
        ops.push(
          sql(
            `UPDATE "Project"
             SET "description" = $2, "repoUrl" = $3, "architectureSummary" = $4, "techStack" = $5, "claims" = $6
             WHERE "id" = $1 AND "userId" = $7`,
            [
              projectId,
              analysis.description,
              repoHtmlUrl,
              analysis.architectureSummary,
              JSON.stringify(analysis.detectedFrameworks || []),
              JSON.stringify(analysis.defenseQuestions || []),
              session.userId,
            ]
          )
        );
      } else {
        ops.push(
          sql(
            `INSERT INTO "Project" ("id", "userId", "name", "description", "repoUrl", "architectureSummary", "techStack", "claims", "createdAt")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
            [
              projectId,
              session.userId,
              projName,
              analysis.description,
              repoHtmlUrl,
              analysis.architectureSummary,
              JSON.stringify(analysis.detectedFrameworks || []),
              JSON.stringify(analysis.defenseQuestions || []),
            ]
          )
        );
      }

      ops.push(
        sql(
          `INSERT INTO "Repository" ("id", "userId", "projectId", "owner", "repoName", "languages", "structureSummary", "readmeContent", "dependencySummary", "createdAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
          [
            repositoryId,
            session.userId,
            projectId,
            analysis.owner,
            analysis.repoName,
            JSON.stringify(analysis.languages || {}),
            `${analysis.tree?.length || 0} architectural files indexed`,
            (analysis.readme || "").slice(0, 3500),
            JSON.stringify(analysis.dependencySummary || {}),
          ]
        )
      );

      for (const dq of (analysis.defenseQuestions || []).slice(0, 2)) {
        ops.push(
          sql(
            `INSERT INTO "CandidateClaim" ("id", "userId", "claimText", "domain", "source", "status", "evidenceNotes", "createdAt")
             VALUES ($1, $2, $3, 'PROJECT_ARCHITECTURE', 'GITHUB', 'UNTESTED', $4, NOW())`,
            [
              generateId("clm"),
              session.userId,
              `Analyzed repo ${analysis.repoName} (${analysis.primaryLanguage}) using ${(analysis.detectedFrameworks || []).join(", ") || "custom stack"}`,
              String(dq).slice(0, 240),
            ]
          )
        );
      }

      await sql.transaction(ops);
      savedAnalyses.push({ projectId, analysis, repoUrl: repoHtmlUrl });
    }

    const first = savedAnalyses[0];
    return jsonResponse(
      {
        success: true,
        kind: savedAnalyses.length > 1 ? "MULTI_REPO_ANALYSIS" : "SINGLE_REPO_ANALYSIS",
        projectId: first.projectId,
        analysis: first.analysis,
        analyses: savedAnalyses,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    if (err instanceof GitHubApiError) {
      return jsonResponse(
        {
          error: err.message,
          code: err.code,
          retryAfterSeconds: err.retryAfterSeconds,
          cachedAnalysis: err.cachedAnalysis,
        },
        err.status,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    return jsonResponse(
      { error: err?.message || "Failed to analyze GitHub repository.", code: "GITHUB_ANALYZE_FAILED" },
      502,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * POST /api/resumes/upload (Edge Fast-Path)
 */
export async function handleResumeUploadEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const allowed = await consumeRateLimit(sql, `resume_up:${session.userId}`, 15, 600);
  if (!allowed) {
    return jsonResponse({ error: "Too many resume uploads. Please wait a few minutes." }, 429, PRIVATE_NO_STORE_HEADERS);
  }

  const contentType = req.headers.get("content-type") || "";
  let rawText = "";
  let filename = "Uploaded_Resume.txt";
  let extractionMethod = "MANUAL_PASTE";
  let clientOcrUsed = false;

  try {
    if (contentType.includes("application/json")) {
      const body: any = await req.json().catch(() => ({}));
      rawText = typeof body.text === "string" ? body.text : "";
      filename = typeof body.filename === "string" && body.filename.trim() ? body.filename.trim() : "Pasted_Resume.txt";
      extractionMethod = typeof body.extractionMethod === "string" ? body.extractionMethod : "MANUAL_PASTE";
      clientOcrUsed = Boolean(body.clientOcrUsed);
    } else if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      const clientExtractedText = formData.get("extractedText");
      clientOcrUsed = String(formData.get("clientOcrUsed") || "") === "true";

      if (!file) {
        return jsonResponse({ error: "No file provided. Select a PDF, DOCX, or TXT file." }, 400, PRIVATE_NO_STORE_HEADERS);
      }
      if (file.size === 0) {
        return jsonResponse({ error: "The selected file is empty (0 bytes)." }, 400, PRIVATE_NO_STORE_HEADERS);
      }
      if (file.size > 10 * 1024 * 1024) {
        return jsonResponse(
          { error: "File exceeds the 10 MB limit. Upload a smaller document or paste your resume text." },
          400,
          PRIVATE_NO_STORE_HEADERS
        );
      }

      filename = file.name || "Uploaded_Resume.pdf";
      const lower = filename.toLowerCase();
      if (!/\.(pdf|docx|txt|rtf|md)$/i.test(lower)) {
        return jsonResponse(
          { error: "Unsupported format. Please upload PDF, DOCX, TXT, MD, or RTF." },
          400,
          PRIVATE_NO_STORE_HEADERS
        );
      }

      if (typeof clientExtractedText === "string" && clientExtractedText.trim().length >= 30) {
        rawText = clientExtractedText;
        extractionMethod = clientOcrUsed ? "CLIENT_OCR_TESSERACT" : "CLIENT_PDFJS";
      } else {
        const buffer = Buffer.from(await file.arrayBuffer());
        rawText = ResumeService.extractTextFromFileBuffer(filename, buffer);
        extractionMethod = lower.endsWith(".pdf") ? "PDF_PARSE" : lower.endsWith(".docx") ? "DOCX_XML" : "TXT_PLAIN";
      }
    } else {
      return jsonResponse({ error: "Unsupported content type for resume upload." }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const { sanitized: cleanText } = PromptProtectionService.sanitizeUntrustedInput(rawText);
    const sanitizedText = ResumeService.sanitizeResumeText(cleanText);
    if (!sanitizedText || sanitizedText.trim().length < 20) {
      return jsonResponse(
        {
          error:
            "Could not extract readable text from this document (it may be scanned or image-only). Enable OCR retry or switch to Paste Resume.",
          code: "EMPTY_OR_SCANNED_DOCUMENT",
        },
        400,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const sanitizedFilename =
      ResumeService.sanitizeResumeText(filename).replace(/[\r\n\t]/g, " ").slice(0, 200) || "Uploaded_Resume.pdf";
    const parsed = ResumeService.parseResumeText(sanitizedText);
    const parsedWithMeta = {
      ...parsed,
      extractionMethod,
      ocrUsed: clientOcrUsed,
    };

    const resumeId = generateId("rsm");
    const ops: any[] = [
      sql(
        `INSERT INTO "Resume" ("id", "userId", "filename", "fileUrl", "rawText", "parsedData", "createdAt")
         VALUES ($1, $2, $3, '', $4, $5, NOW())`,
        [resumeId, session.userId, sanitizedFilename, sanitizedText, JSON.stringify(parsedWithMeta)]
      ),
    ];

    for (const claim of (parsed.claims || []).slice(0, 8)) {
      const cleanClaim = ResumeService.sanitizeResumeText(claim).slice(0, 500);
      if (cleanClaim.length > 5) {
        ops.push(
          sql(
            `INSERT INTO "CandidateClaim" ("id", "userId", "claimText", "domain", "source", "status", "createdAt")
             VALUES ($1, $2, $3, 'RESUME_EXPERIENCE', 'RESUME', 'UNTESTED', NOW())`,
            [generateId("clm"), session.userId, cleanClaim]
          )
        );
      }
    }

    const savedProjects: any[] = [];
    for (const proj of (parsed.projects || []).slice(0, 6)) {
      const cleanName = ResumeService.sanitizeResumeText(proj.name).slice(0, 150);
      if (!cleanName) continue;
      const existingProj = (await sql(
        `SELECT * FROM "Project" WHERE "userId" = $1 AND "name" = $2 LIMIT 1`,
        [session.userId, cleanName]
      )) as any[];
      if (existingProj[0]) {
        savedProjects.push(existingProj[0]);
      } else {
        const pid = generateId("prj");
        const desc = ResumeService.sanitizeResumeText(proj.description || "").slice(0, 1000);
        const repoUrl = ResumeService.sanitizeResumeText(proj.githubUrl || "").slice(0, 255);
        const arch = ResumeService.sanitizeResumeText(proj.architecture || proj.description || "").slice(0, 500);
        const techStackJson = JSON.stringify(proj.technologies || []);
        const claimsJson = JSON.stringify({ ...proj, extractionVersion: RESUME_PROJECT_EXTRACTION_VERSION });
        ops.push(
          sql(
            `INSERT INTO "Project" ("id", "userId", "name", "description", "repoUrl", "architectureSummary", "techStack", "claims", "createdAt")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
            [pid, session.userId, cleanName, desc, repoUrl, arch, techStackJson, claimsJson]
          )
        );
        savedProjects.push({
          id: pid,
          name: cleanName,
          description: desc,
          repoUrl,
          architectureSummary: arch,
          techStack: techStackJson,
          claims: claimsJson,
        });
      }
    }

    await sql.transaction(ops);
    const parsedSummary = extractResumeSummary(parsedWithMeta, sanitizedText);

    return jsonResponse(
      {
        success: true,
        resumeId,
        filename: sanitizedFilename,
        parsed: parsedWithMeta,
        parsedSummary,
        savedProjects,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || "Failed to process resume document cleanly." },
      500,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * GET / DELETE /api/resumes/[id]
 */
export async function handleResumeDetailEdgeGetOrDelete(
  resumeId: string,
  method: "GET" | "DELETE",
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = (await sql(
    `SELECT "id", "userId", "filename", "rawText", "parsedData", "createdAt"
     FROM "Resume" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
    [resumeId, session.userId]
  )) as any[];

  if (!rows[0]) {
    return jsonResponse({ error: "Resume not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  if (method === "DELETE") {
    await sql(`DELETE FROM "Resume" WHERE "id" = $1 AND "userId" = $2`, [resumeId, session.userId]);
    return jsonResponse({ success: true, deletedId: resumeId }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const row = rows[0];
  return jsonResponse(
    {
      resume: {
        id: row.id,
        filename: row.filename,
        createdAt: row.createdAt,
        rawTextPreview: String(row.rawText || "").slice(0, 1200),
        parsedSummary: extractResumeSummary(row.parsedData, row.rawText),
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

/**
 * POST /api/jobs/analyze (Edge Fast-Path)
 */
export async function handleJobDescriptionAnalyzeEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body: any = await req.json().catch(() => ({}));
  const rawText = typeof body.rawText === "string" ? body.rawText.trim() : "";
  if (!rawText) {
    return jsonResponse({ error: "Job description text is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const parsed = JobDescriptionService.parseJobDescription(rawText, body.title, body.company);
  const blueprint = JobDescriptionService.generateBlueprint(
    parsed,
    Number(body.durationMinutes || 30),
    (body.style || "PROFESSIONAL") as any,
    (body.difficulty || "ADAPTIVE") as any
  );

  const jdId = generateId("jd");
  await sql(
    `INSERT INTO "JobDescription"
      ("id", "userId", "orgId", "title", "company", "rawText", "role", "seniority", "requiredSkills", "preferredSkills", "responsibilities", "technicalCompetencies", "behavioralCompetencies", "createdAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())`,
    [
      jdId,
      session.userId,
      session.orgId || null,
      parsed.title,
      parsed.company || "",
      rawText.slice(0, 12000),
      parsed.role || body.title || "",
      parsed.seniority || "Mid-Level",
      JSON.stringify(parsed.requiredSkills || []),
      JSON.stringify(parsed.preferredSkills || []),
      JSON.stringify(parsed.responsibilities || []),
      JSON.stringify(parsed.technicalCompetencies || []),
      JSON.stringify(parsed.behavioralCompetencies || []),
    ]
  );

  return jsonResponse(
    {
      success: true,
      jobDescriptionId: jdId,
      jobDescription: { id: jdId, title: parsed.title, role: parsed.role },
      parsed,
      blueprint,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}
