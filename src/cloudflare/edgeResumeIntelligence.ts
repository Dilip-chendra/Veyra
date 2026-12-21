import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getEnvVar,
  getOrgMemberRoleSql,
  getSql,
  jsonResponse,
} from "./edgeShared.ts";
import {
  CARTESIA_API_VERSION,
  createTraceId,
  loadEdgeAIPolicyConfig,
  recordExecutionTraceSql,
  selectCartesiaVoiceModel,
} from "../lib/ai/cartesiaAIGateway.ts";
import {
  parseResumeDocumentInput,
  type ExtractionMethod,
} from "../lib/resume/documentParser.ts";
import { processDocumentIntelligence } from "../lib/resume/documentIntelligenceService.ts";
import {
  RESUME_TARGET_ROLES,
  analyzeResumeIntelligence,
  type ResumeAnalysisMode,
} from "../lib/resume/intelligenceEngine.ts";
import {
  getCombinedRoleTaxonomy,
  type RoleTaxonomyProfile,
} from "../lib/resume/taxonomyRegistry.ts";

async function loadCustomResumeRoles(
  sql: NonNullable<ReturnType<typeof getSql>>,
  env: EdgeEnv,
  orgId?: string | null
): Promise<RoleTaxonomyProfile[]> {
  try {
    const policy = await loadEdgeAIPolicyConfig(
      sql,
      env as Record<string, string | undefined>,
      orgId || null
    );
    const raw = (policy.taskRouting as any)?._customRolesJson;
    if (!raw) return [];
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function runWithResumeJsonGuard(
  label: string,
  fn: () => Promise<Response>
): Promise<Response> {
  try {
    return await fn();
  } catch (err: any) {
    console.error(`[EdgeResumeIntelligence] ${label} failed:`, err?.message || err);
    return jsonResponse(
      {
        error: err?.message || "Resume Intelligence processing failed unexpectedly.",
        code: "RESUME_PROCESSING_ERROR",
      },
      500,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}
import {
  generateResumeDocxBytes,
  generateResumePdfBytes,
  renderResumePlainText,
  type ResumeBuilderDraft,
  type ResumeTemplateId,
} from "../lib/resume/resumeExporter.ts";
import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import { ingestDeltaClaimsFromResume } from "./edgeDelta.ts";

const CARTESIA_BASE_URL = "https://api.cartesia.ai";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";

function buildDefaultDraftFromParsed(
  parsed: Awaited<ReturnType<typeof parseResumeDocumentInput>>,
  fallbackName?: string
): ResumeBuilderDraft {
  return {
    fullName: parsed.sections.candidateName || fallbackName || "Candidate Profile",
    headline: parsed.sections.skills.slice(0, 5).join(" • ") || "Software Engineer",
    email: parsed.sections.email || "",
    phone: parsed.sections.phone || "",
    links: parsed.sections.links || [],
    summary: parsed.sections.claims[0] || "",
    skills: parsed.sections.skills || [],
    experience: [
      {
        role: "Engineering Experience",
        company: "Verified History",
        period: "",
        bullets:
          parsed.sections.strongBullets.length > 0
            ? parsed.sections.strongBullets
            : parsed.sections.bulletLines.slice(0, 6),
      },
    ],
    projects: parsed.sections.claims.slice(0, 3).map((c, idx) => ({
      name: `Key Technical Initiative ${idx + 1}`,
      stack: parsed.sections.skills.slice(0, 4).join(", "),
      bullets: [c],
    })),
    education: [],
  };
}

async function fetchMatchedLiveJobs(
  sql: NonNullable<ReturnType<typeof getSql>>,
  skills: string[],
  limit = 6
) {
  try {
    const rows = await sql(
      `SELECT "id", "slug", "title", "company", "location", "experienceLevel", "requiredSkills", "category"
       FROM "JobDescription"
       WHERE "isActive" = true AND "deletedAt" IS NULL
       ORDER BY "createdAt" DESC
       LIMIT 30`
    );
    const skillSet = new Set(skills.map((s) => s.toLowerCase()));
    return (rows as any[])
      .map((row) => {
        let reqs: string[] = [];
        try {
          reqs = JSON.parse(row.requiredSkills || "[]");
        } catch {}
        const matched = reqs.filter((s) => skillSet.has(String(s).toLowerCase()));
        return {
          id: row.id,
          slug: row.slug,
          title: row.title,
          company: row.company,
          location: row.location,
          experienceLevel: row.experienceLevel,
          category: row.category,
          matchCount: matched.length,
          matchedSkills: matched.slice(0, 5),
        };
      })
      .sort((a, b) => b.matchCount - a.matchCount)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function handleResumeIntelligenceListGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  return runWithResumeJsonGuard("listGet", async () => {
    const session = await verifyEdgeSession(req, env, ctx);
    if (!session) {
      return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    }
    const sql = getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const [docs, customRoles] = await Promise.all([
      sql(
        `SELECT d."id", d."title", d."filename", d."mimeType", d."fileSizeBytes", d."extractionMethod",
                d."extractionQuality", d."promptInjectionFlagsJson", d."parsedSectionsJson", d."createdAt", d."updatedAt",
                (
                  SELECT row_to_json(a)
                  FROM (
                    SELECT "id", "mode", "targetRoleKey", "targetRoleTitle", "overallScore", "gradeLabel",
                           "atsCompatibilityScore", "evaluationSource", "evaluationProvider", "evaluationModel",
                           "rubricVersion", "promptInjectionDetected", "createdAt"
                    FROM "ResumeIntelligenceAnalysis"
                    WHERE "documentId" = d."id"
                    ORDER BY "createdAt" DESC
                    LIMIT 1
                  ) a
                ) AS "latestAnalysis"
         FROM "ResumeIntelligenceDocument" d
         WHERE d."userId" = $1
         ORDER BY d."createdAt" DESC
         LIMIT 25`,
        [session.userId]
      ),
      loadCustomResumeRoles(sql, env, session.orgId),
    ]);

    const combinedTaxonomy = getCombinedRoleTaxonomy(customRoles).map((r) => ({
      ...r,
      bonusSkills: r.preferredSkills,
    }));

    return jsonResponse(
      {
        documents: docs.map((d: any) => ({
          ...d,
          promptInjectionFlags: (() => {
            try { return JSON.parse(d.promptInjectionFlagsJson || "[]"); } catch { return []; }
          })(),
          parsedSections: (() => {
            try { return JSON.parse(d.parsedSectionsJson || "{}"); } catch { return {}; }
          })(),
        })),
        targetRoles: combinedTaxonomy.length > 0 ? combinedTaxonomy : RESUME_TARGET_ROLES,
        aiPolicyNote:
          "ATS scoring and extraction execute deterministically at $0 marginal cost; Talk to Your Resume runs via Cartesia Managed Agents.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  });
}

export async function handleResumeIntelligenceUploadPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  return runWithResumeJsonGuard("uploadPost", async () => {
    const session = await verifyEdgeSession(req, env, ctx);
    if (!session) {
      return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    }
    const sql = getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const startedAt = Date.now();
    const contentType = (req.headers.get("content-type") || "").toLowerCase();

    let filename = "resume.txt";
    let mimeType = "text/plain";
    let rawBuffer: Uint8Array | null = null;
    let manualText = "";
    let title = "";
    let mode: ResumeAnalysisMode = "GENERAL";
    let targetRoleKey: string | null = null;
    let jdInputs: Array<{ jobTitle?: string; companyName?: string; jdText: string }> = [];
    let clientPreExtractedText = "";
    let clientExtractionMethod: ExtractionMethod | undefined = undefined;
    let clientPageCount: number | undefined = undefined;
    let clientPageTexts: string[] = [];
    let clientRecoveryApplied: string[] = [];
    let clientOcrUsed = false;
    let clientProcessingMs = 0;
    let forceResumeScore = false;

    try {
      if (contentType.includes("multipart/form-data")) {
        const form = await req.formData();
        const fileEntry = form.get("file");
        if (fileEntry && typeof fileEntry !== "string") {
          const f = fileEntry as File;
          if (f.size > 5 * 1024 * 1024) {
            return jsonResponse({ error: "Resume file exceeds 5 MB limit.", code: "FILE_TOO_LARGE" }, 400, PRIVATE_NO_STORE_HEADERS);
          }
          filename = f.name || "uploaded_resume";
          mimeType = f.type || "application/octet-stream";
          rawBuffer = new Uint8Array(await f.arrayBuffer());
        }
        manualText = String(form.get("text") || "");
        title = String(form.get("title") || "");
        clientPreExtractedText = String(form.get("clientExtractedText") || "");
        const cMethod = String(form.get("clientExtractionMethod") || "").trim();
        if (cMethod === "BROWSER_PDFJS" || cMethod === "BROWSER_PDFJS_OCR") {
          clientExtractionMethod = cMethod;
        }
        const cPages = Number(form.get("clientPageCount") || 0);
        if (cPages > 0) clientPageCount = cPages;
        try {
          const pArr = JSON.parse(String(form.get("clientPageTexts") || "[]"));
          if (Array.isArray(pArr)) clientPageTexts = pArr.map(String);
        } catch {}
        try {
          const rArr = JSON.parse(String(form.get("clientRecoveryApplied") || "[]"));
          if (Array.isArray(rArr)) clientRecoveryApplied = rArr.map(String);
        } catch {}
        clientOcrUsed = String(form.get("clientOcrUsed") || "") === "true";
        clientProcessingMs = Number(form.get("clientProcessingMs") || 0) || 0;
        forceResumeScore = String(form.get("forceResumeScore") || "") === "true";

        const mRaw = String(form.get("mode") || "GENERAL").toUpperCase();
        if (mRaw === "TARGET_ROLE" || mRaw === "MULTI_JD") mode = mRaw;
        const explicitRole = String(form.get("targetRoleKey") || "").trim();
        targetRoleKey = explicitRole && explicitRole !== "AUTO" ? explicitRole : null;
        const jdJsonRaw = String(form.get("jdInputs") || "");
        if (jdJsonRaw) {
          try { jdInputs = JSON.parse(jdJsonRaw); } catch {}
        } else {
          const singleJd = String(form.get("jdText") || "");
          if (singleJd.trim()) {
            jdInputs = [{
              jobTitle: String(form.get("jobTitle") || ""),
              companyName: String(form.get("companyName") || ""),
              jdText: singleJd,
            }];
          }
        }
      } else {
        const body = (await req.json()) as {
          filename?: string;
          mimeType?: string;
          base64Content?: string;
          text?: string;
          title?: string;
          mode?: ResumeAnalysisMode;
          targetRoleKey?: string;
          jdText?: string;
          jobTitle?: string;
          companyName?: string;
          jdInputs?: Array<{ jobTitle?: string; companyName?: string; jdText: string }>;
          clientExtractedText?: string;
          clientExtractionMethod?: ExtractionMethod;
          clientPageCount?: number;
          clientPageTexts?: string[];
          clientRecoveryApplied?: string[];
          clientOcrUsed?: boolean;
          clientProcessingMs?: number;
          forceResumeScore?: boolean;
        };
        filename = body.filename || "resume.txt";
        mimeType = body.mimeType || "text/plain";
        manualText = body.text || "";
        title = body.title || "";
        clientPreExtractedText = body.clientExtractedText || "";
        clientExtractionMethod = body.clientExtractionMethod;
        clientPageCount = body.clientPageCount;
        clientPageTexts = Array.isArray(body.clientPageTexts) ? body.clientPageTexts : [];
        clientRecoveryApplied = Array.isArray(body.clientRecoveryApplied) ? body.clientRecoveryApplied : [];
        clientOcrUsed = Boolean(body.clientOcrUsed);
        clientProcessingMs = Number(body.clientProcessingMs || 0) || 0;
        forceResumeScore = Boolean(body.forceResumeScore);

        if (body.base64Content) {
          const binStr = atob(body.base64Content);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          rawBuffer = bytes;
        }
        if (body.mode === "TARGET_ROLE" || body.mode === "MULTI_JD") mode = body.mode;
        if (body.targetRoleKey && body.targetRoleKey !== "AUTO") {
          targetRoleKey = body.targetRoleKey;
        }
        if (Array.isArray(body.jdInputs)) jdInputs = body.jdInputs;
        else if (body.jdText?.trim()) {
          jdInputs = [{ jobTitle: body.jobTitle, companyName: body.companyName, jdText: body.jdText }];
        }
      }
    } catch {
      return jsonResponse({ error: "Invalid resume payload.", code: "INVALID_PAYLOAD" }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const docIntel = await processDocumentIntelligence({
      filename,
      mimeType,
      rawBuffer,
      manualText,
      clientPreExtractedText,
      clientExtractionMethod,
      clientPageCount,
      clientPageTexts,
      clientRecoveryApplied,
      clientOcrUsed,
      clientProcessingMs,
    });

    if (docIntel.validationStatus !== "VALID") {
      return jsonResponse(
        {
          error:
            docIntel.nonResumeNotice ||
            "Could not extract clean readable text from this document.",
          code: docIntel.validationStatus,
          extractionValid: false,
          extractionQuality: docIntel.extractionQuality,
          extractionConfidence: docIntel.extractionConfidence,
          extractionPreview: docIntel.extractionPreview,
          documentIntelligence: docIntel,
          filename: docIntel.filename,
        },
        422,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    // Separate Document Extraction & Classification from Resume ATS Scoring:
    // Non-résumé documents (Company Profiles, Job Descriptions, Cover Letters, etc.) succeed extraction
    // and return clear guidance without assigning bogus résumé ATS scores.
    if (docIntel.documentType !== "RESUME_OR_CV" && !forceResumeScore) {
      return jsonResponse(
        {
          extractionValid: true,
          isNonResumeDocument: true,
          documentIntelligence: docIntel,
          filename: docIntel.filename,
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const parsed = {
      filename: docIntel.filename,
      mimeType: docIntel.mimeType,
      fileSizeBytes: docIntel.fileSizeBytes,
      extractionMethod: docIntel.extractionMethod,
      extractionQuality: docIntel.extractionQuality,
      extractionValid: true,
      extractionFailureReason: null,
      extractionConfidence: docIntel.extractionConfidence,
      extractionDiagnostics: {
        valid: true,
        failureReason: null,
        confidence: docIntel.extractionConfidence,
        userMessage: null,
        printableRatio: 1,
        alphaCharRatio: 1,
        readableWordRatio: 1,
        garbledTokenRatio: 0,
      },
      extractionPreview: docIntel.extractionPreview,
      pageCount: docIntel.pageCount,
      pageTexts: docIntel.pageResults.map(() => docIntel.sanitizedText),
      isEncrypted: docIntel.isEncrypted,
      recoveryApplied: docIntel.recoveryAttempted,
      rawText: docIntel.extractedText,
      sanitizedText: docIntel.sanitizedText,
      promptInjectionDetected: docIntel.promptInjectionDetected,
      promptInjectionFlags: docIntel.promptInjectionFlags,
      sourceHash: docIntel.sourceHash,
      sections: docIntel.sections,
    };

    const customRoles = await loadCustomResumeRoles(sql, env, session.orgId);

    const report = analyzeResumeIntelligence({
      sanitizedText: parsed.sanitizedText,
      extractionQuality: parsed.extractionQuality,
      mode,
      targetRoleKey,
      jdInputs,
      customRoles,
    });

    const docId = generateId("rdoc");
    const analysisId = generateId("rana");
    const versionId = generateId("rver");
    const docTitle = title.trim() || parsed.sections.candidateName || filename.replace(/\.[^.]+$/, "");

    const draft = buildDefaultDraftFromParsed(parsed, session.name);
    const renderedText = renderResumePlainText(draft, "EXECUTIVE_GOLD");

    const extendedVerificationSummary = {
      ...report.verificationSummary,
      multiJdComparisons: report.multiJdComparisons,
      subMetrics: report.subMetrics,
      detectedRoles: report.detectedRoles,
      autoSelectedRole: report.autoSelectedRole,
      explicitSkillsByCategory: report.explicitSkillsByCategory,
      demonstratedCapabilities: report.demonstratedCapabilities,
      insufficientEvidenceFlags: report.insufficientEvidenceFlags,
      coverLetterDraft: report.coverLetterDraft,
      parseability: report.parseability,
      roleFitScore: report.roleFitScore,
      extractionConfidence: parsed.extractionConfidence,
      extractionPreview: parsed.extractionPreview,
    };

    await sql.transaction([
      sql(
        `INSERT INTO "ResumeIntelligenceDocument" (
          "id", "userId", "orgId", "title", "filename", "mimeType", "fileSizeBytes",
          "extractionMethod", "extractionQuality", "rawText", "sanitizedText",
          "promptInjectionFlagsJson", "parsedSectionsJson", "sourceHash"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          docId,
          session.userId,
          session.orgId || null,
          docTitle,
          parsed.filename,
          parsed.mimeType,
          parsed.fileSizeBytes,
          parsed.extractionMethod,
          parsed.extractionQuality,
          parsed.rawText,
          parsed.sanitizedText,
          JSON.stringify(parsed.promptInjectionFlags),
          JSON.stringify(parsed.sections),
          parsed.sourceHash,
        ]
      ),
      sql(
        `INSERT INTO "ResumeIntelligenceAnalysis" (
          "id", "documentId", "userId", "orgId", "mode", "targetRoleKey", "targetRoleTitle",
          "jobTitle", "companyName", "jdText", "overallScore", "gradeLabel", "atsCompatibilityScore",
          "dimensionScoresJson", "matchedKeywordsJson", "missingKeywordsJson", "weakBulletRewritesJson",
          "verificationSummaryJson", "roadmapJson", "recommendedRolesJson",
          "evaluationSource", "evaluationProvider", "evaluationModel", "rubricVersion", "promptInjectionDetected"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25)`,
        [
          analysisId,
          docId,
          session.userId,
          session.orgId || null,
          report.mode,
          report.targetRoleKey,
          report.targetRoleTitle,
          jdInputs[0]?.jobTitle || null,
          jdInputs[0]?.companyName || null,
          jdInputs.map((j) => j.jdText).join("\n---\n") || null,
          report.overallScore,
          report.gradeLabel,
          report.atsCompatibilityScore,
          JSON.stringify(report.dimensionScores),
          JSON.stringify(report.matchedKeywords),
          JSON.stringify(report.missingKeywords),
          JSON.stringify(report.weakBulletRewrites),
          JSON.stringify(extendedVerificationSummary),
          JSON.stringify(report.roadmap),
          JSON.stringify(report.recommendedRoles),
          report.attribution.evaluationSource,
          report.attribution.evaluationProvider,
          report.attribution.evaluationModel,
          report.attribution.rubricVersion,
          parsed.promptInjectionDetected,
        ]
      ),
      sql(
        `INSERT INTO "ResumeVersionSnapshot" (
          "id", "documentId", "userId", "orgId", "versionNumber", "label", "templateId",
          "structuredDataJson", "renderedText", "scoreSnapshot"
        ) VALUES ($1, $2, $3, $4, 1, 'Initial Extracted Draft', 'EXECUTIVE_GOLD', $5, $6, $7)`,
        [
          versionId,
          docId,
          session.userId,
          session.orgId || null,
          JSON.stringify(draft),
          renderedText,
          report.overallScore,
        ]
      ),
    ]);

    const tracePromise = recordExecutionTraceSql(sql, {
      traceId: createTraceId("res"),
      taskType: "TEXT_RESUME_SCORING",
      workflow: "RESUME_INTELLIGENCE_ANALYSIS",
      userId: session.userId,
      orgId: session.orgId || null,
      entityId: analysisId,
      requestedProvider: "VeyraiResumeEngine",
      actualProvider: report.attribution.evaluationProvider,
      actualModel: report.attribution.evaluationModel,
      evaluationSource: "DETERMINISTIC_RUBRIC",
      policyOutcome: "ALLOWED_DETERMINISTIC",
      rubricVersion: report.attribution.rubricVersion,
      latencyMs: Date.now() - startedAt,
      estimatedCostUsd: 0,
    });
    if (ctx?.waitUntil) ctx.waitUntil(tracePromise);
    await ingestDeltaClaimsFromResume(sql, {
      userId: session.userId,
      orgId: session.orgId || null,
      documentId: docId,
      matchedKeywords: report.matchedKeywords,
      text: parsed.sanitizedText,
    });

    const matchedJobs = await fetchMatchedLiveJobs(sql, report.matchedKeywords, 5);

    return jsonResponse(
      {
        extractionValid: true,
        isNonResumeDocument: false,
        documentIntelligence: docIntel,
        document: {
          id: docId,
          title: docTitle,
          filename: parsed.filename,
          extractionMethod: parsed.extractionMethod,
          extractionQuality: parsed.extractionQuality,
          extractionConfidence: parsed.extractionConfidence,
          extractionDiagnostics: parsed.extractionDiagnostics,
          extractionPreview: parsed.extractionPreview,
          promptInjectionDetected: parsed.promptInjectionDetected,
          promptInjectionFlags: parsed.promptInjectionFlags,
          sections: parsed.sections,
          sanitizedText: parsed.sanitizedText,
        },
        analysis: {
          id: analysisId,
          ...report,
        },
        initialVersion: {
          id: versionId,
          versionNumber: 1,
          templateId: "EXECUTIVE_GOLD",
          draft,
          renderedText,
        },
        matchedJobs,
      },
      201,
      PRIVATE_NO_STORE_HEADERS
    );
  });
}

async function loadOwnedDocument(
  sql: NonNullable<ReturnType<typeof getSql>>,
  docId: string,
  session: NonNullable<Awaited<ReturnType<typeof verifyEdgeSession>>>
) {
  const rows = await sql(
    `SELECT * FROM "ResumeIntelligenceDocument" WHERE "id" = $1 LIMIT 1`,
    [docId]
  );
  const doc = rows[0] as Record<string, any> | undefined;
  if (!doc) return { errorStatus: 404 as const, doc: null };
  const isOwner = doc.userId === session.userId;
  const isFounder = isFounderActor(session);
  let isOrgAdmin = false;
  if (!isOwner && !isFounder && doc.orgId && session.orgId && doc.orgId === session.orgId) {
    const mRole = await getOrgMemberRoleSql(sql, doc.orgId, session.userId);
    isOrgAdmin = mRole === "ORG_OWNER" || mRole === "ORG_ADMIN";
  }
  if (!isOwner && !isFounder && !isOrgAdmin) {
    return { errorStatus: 403 as const, doc: null };
  }
  return { errorStatus: null, doc };
}

export async function handleResumeIntelligenceDetailGet(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  return runWithResumeJsonGuard("detailGet", async () => {
    const session = await verifyEdgeSession(req, env, ctx);
    if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    const sql = getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const owned = await loadOwnedDocument(sql, docId, session);
    if (owned.errorStatus || !owned.doc) {
      return jsonResponse(
        { error: owned.errorStatus === 404 ? "Resume document not found" : "Forbidden" },
        owned.errorStatus || 403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const [analyses, versions, advisorSessions] = await sql.transaction([
      sql(
        `SELECT * FROM "ResumeIntelligenceAnalysis" WHERE "documentId" = $1 ORDER BY "createdAt" DESC LIMIT 10`,
        [docId]
      ),
      sql(
        `SELECT * FROM "ResumeVersionSnapshot" WHERE "documentId" = $1 ORDER BY "versionNumber" DESC LIMIT 15`,
        [docId]
      ),
      sql(
        `SELECT "id", "agentName", "callId", "llmModel", "transportMode", "consentAccepted",
                "redactionMode", "status", "durationSeconds", "startedAt", "endedAt", "createdAt"
         FROM "ResumeAdvisorSession" WHERE "documentId" = $1 ORDER BY "createdAt" DESC LIMIT 10`,
        [docId]
      ),
    ]);

    const latest = (analyses[0] as Record<string, any>) || null;
    let matchedKeywords: string[] = [];
    if (latest?.matchedKeywordsJson) {
      try { matchedKeywords = JSON.parse(latest.matchedKeywordsJson); } catch {}
    }
    const matchedJobs = await fetchMatchedLiveJobs(sql, matchedKeywords, 6);

    return jsonResponse(
      {
        document: {
          ...owned.doc,
          extractionValid: true,
          extractionConfidence: (() => {
            const firstVer = analyses[0]?.verificationSummaryJson;
            try { return JSON.parse(firstVer || "{}")?.extractionConfidence || "HIGH"; } catch { return "HIGH"; }
          })(),
          extractionPreview: String(owned.doc.sanitizedText || owned.doc.rawText || "").slice(0, 1200),
          promptInjectionFlags: (() => {
            try { return JSON.parse(owned.doc.promptInjectionFlagsJson || "[]"); } catch { return []; }
          })(),
          sections: (() => {
            try { return JSON.parse(owned.doc.parsedSectionsJson || "{}"); } catch { return {}; }
          })(),
        },
        analyses: (analyses as any[]).map((a) => {
          const verSummary = (() => {
            try { return JSON.parse(a.verificationSummaryJson || "{}"); } catch { return {}; }
          })();
          return {
            ...a,
            dimensionScores: (() => {
              try { return JSON.parse(a.dimensionScoresJson || "[]"); } catch { return []; }
            })(),
            matchedKeywords: (() => {
              try { return JSON.parse(a.matchedKeywordsJson || "[]"); } catch { return []; }
            })(),
            missingKeywords: (() => {
              try { return JSON.parse(a.missingKeywordsJson || "{}"); } catch { return {}; }
            })(),
            weakBulletRewrites: (() => {
              try { return JSON.parse(a.weakBulletRewritesJson || "[]"); } catch { return []; }
            })(),
            verificationSummary: verSummary,
            multiJdComparisons: verSummary.multiJdComparisons || [],
            subMetrics: verSummary.subMetrics || null,
            detectedRoles: verSummary.detectedRoles || [],
            autoSelectedRole: verSummary.autoSelectedRole || null,
            explicitSkillsByCategory: verSummary.explicitSkillsByCategory || {},
            demonstratedCapabilities: verSummary.demonstratedCapabilities || [],
            insufficientEvidenceFlags: verSummary.insufficientEvidenceFlags || [],
            coverLetterDraft: verSummary.coverLetterDraft || null,
            parseability: verSummary.parseability || null,
            roleFitScore: verSummary.roleFitScore ?? a.overallScore,
            roadmap: (() => {
              try { return JSON.parse(a.roadmapJson || "{}"); } catch { return {}; }
            })(),
            recommendedRoles: (() => {
              try { return JSON.parse(a.recommendedRolesJson || "[]"); } catch { return []; }
            })(),
          };
        }),
        versions: (versions as any[]).map((v) => ({
          ...v,
          draft: (() => {
            try { return JSON.parse(v.structuredDataJson || "{}"); } catch { return {}; }
          })(),
        })),
        advisorSessions,
        matchedJobs,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  });
}

export async function handleResumeIntelligenceDelete(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  return runWithResumeJsonGuard("delete", async () => {
    const session = await verifyEdgeSession(req, env, ctx);
    if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    const sql = getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const owned = await loadOwnedDocument(sql, docId, session);
    if (owned.errorStatus || !owned.doc) {
      return jsonResponse(
        { error: owned.errorStatus === 404 ? "Not found" : "Forbidden" },
        owned.errorStatus || 403,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    await sql(`DELETE FROM "ResumeIntelligenceDocument" WHERE "id" = $1`, [docId]);
    return jsonResponse({ deleted: true, id: docId }, 200, PRIVATE_NO_STORE_HEADERS);
  });
}

export async function handleResumeIntelligenceAnalyzePost(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  return runWithResumeJsonGuard("analyzePost", async () => {
    const session = await verifyEdgeSession(req, env, ctx);
    if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    const sql = getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

    const owned = await loadOwnedDocument(sql, docId, session);
    if (owned.errorStatus || !owned.doc) {
      return jsonResponse(
        { error: owned.errorStatus === 404 ? "Resume document not found" : "Forbidden" },
        owned.errorStatus || 403,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      mode?: ResumeAnalysisMode;
      targetRoleKey?: string;
      jdInputs?: Array<{ jobTitle?: string; companyName?: string; jdText: string }>;
      overrideText?: string;
    };

    const mode: ResumeAnalysisMode =
      body.mode === "TARGET_ROLE" || body.mode === "MULTI_JD" ? body.mode : "GENERAL";
    const sourceText = body.overrideText?.trim()
      ? body.overrideText.trim()
      : String(owned.doc.sanitizedText || owned.doc.rawText || "");

    const customRoles = await loadCustomResumeRoles(sql, env, session.orgId);

    const report = analyzeResumeIntelligence({
      sanitizedText: sourceText,
      extractionQuality: Number(owned.doc.extractionQuality || 85),
      mode,
      targetRoleKey: body.targetRoleKey && body.targetRoleKey !== "AUTO" ? body.targetRoleKey : null,
      jdInputs: Array.isArray(body.jdInputs) ? body.jdInputs : [],
      customRoles,
    });

    const extendedVerificationSummary = {
      ...report.verificationSummary,
      multiJdComparisons: report.multiJdComparisons,
      subMetrics: report.subMetrics,
      detectedRoles: report.detectedRoles,
      autoSelectedRole: report.autoSelectedRole,
      explicitSkillsByCategory: report.explicitSkillsByCategory,
      demonstratedCapabilities: report.demonstratedCapabilities,
      insufficientEvidenceFlags: report.insufficientEvidenceFlags,
      coverLetterDraft: report.coverLetterDraft,
      parseability: report.parseability,
      roleFitScore: report.roleFitScore,
      extractionConfidence: "HIGH",
      extractionPreview: sourceText.slice(0, 1200),
    };

    const analysisId = generateId("rana");
    await sql(
      `INSERT INTO "ResumeIntelligenceAnalysis" (
        "id", "documentId", "userId", "orgId", "mode", "targetRoleKey", "targetRoleTitle",
        "jdText", "overallScore", "gradeLabel", "atsCompatibilityScore",
        "dimensionScoresJson", "matchedKeywordsJson", "missingKeywordsJson", "weakBulletRewritesJson",
        "verificationSummaryJson", "roadmapJson", "recommendedRolesJson",
        "evaluationSource", "evaluationProvider", "evaluationModel", "rubricVersion", "promptInjectionDetected"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, false)`,
      [
        analysisId,
        docId,
        session.userId,
        session.orgId || null,
        report.mode,
        report.targetRoleKey,
        report.targetRoleTitle,
        Array.isArray(body.jdInputs) ? body.jdInputs.map((j) => j.jdText).join("\n---\n") : null,
        report.overallScore,
        report.gradeLabel,
        report.atsCompatibilityScore,
        JSON.stringify(report.dimensionScores),
        JSON.stringify(report.matchedKeywords),
        JSON.stringify(report.missingKeywords),
        JSON.stringify(report.weakBulletRewrites),
        JSON.stringify(extendedVerificationSummary),
        JSON.stringify(report.roadmap),
        JSON.stringify(report.recommendedRoles),
        report.attribution.evaluationSource,
        report.attribution.evaluationProvider,
        report.attribution.evaluationModel,
        report.attribution.rubricVersion,
      ]
    );

    const matchedJobs = await fetchMatchedLiveJobs(sql, report.matchedKeywords, 6);
    return jsonResponse({ analysis: { id: analysisId, ...report }, matchedJobs }, 200, PRIVATE_NO_STORE_HEADERS);
  });
}

export async function handleResumeIntelligenceVersionsPost(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const owned = await loadOwnedDocument(sql, docId, session);
  if (owned.errorStatus || !owned.doc) {
    return jsonResponse(
      { error: owned.errorStatus === 404 ? "Resume document not found" : "Forbidden" },
      owned.errorStatus || 403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    label?: string;
    templateId?: ResumeTemplateId;
    draft?: ResumeBuilderDraft;
    targetRoleKey?: string;
  };
  if (!body.draft) {
    return jsonResponse({ error: "draft is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const templateId: ResumeTemplateId =
    body.templateId === "MINIMAL_ATS" || body.templateId === "TECHNICAL_ENGINEERING"
      ? body.templateId
      : "EXECUTIVE_GOLD";
  const renderedText = renderResumePlainText(body.draft, templateId);
  const reScore = analyzeResumeIntelligence({
    sanitizedText: renderedText,
    extractionQuality: 96,
    mode: body.targetRoleKey ? "TARGET_ROLE" : "GENERAL",
    targetRoleKey: body.targetRoleKey || null,
  });

  const existingVersions = await sql(
    `SELECT COALESCE(MAX("versionNumber"), 0) AS "maxVer" FROM "ResumeVersionSnapshot" WHERE "documentId" = $1`,
    [docId]
  );
  const nextVer = Number((existingVersions[0] as any)?.maxVer || 0) + 1;
  const versionId = generateId("rver");

  await sql(
    `INSERT INTO "ResumeVersionSnapshot" (
      "id", "documentId", "userId", "orgId", "versionNumber", "label", "templateId",
      "structuredDataJson", "renderedText", "scoreSnapshot"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      versionId,
      docId,
      session.userId,
      session.orgId || null,
      nextVer,
      body.label?.trim() || `Builder Draft v${nextVer}`,
      templateId,
      JSON.stringify(body.draft),
      renderedText,
      reScore.overallScore,
    ]
  );

  return jsonResponse(
    {
      version: {
        id: versionId,
        versionNumber: nextVer,
        label: body.label?.trim() || `Builder Draft v${nextVer}`,
        templateId,
        draft: body.draft,
        renderedText,
        scoreSnapshot: reScore.overallScore,
      },
      analysis: reScore,
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleResumeIntelligenceExportPost(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const owned = await loadOwnedDocument(sql, docId, session);
  if (owned.errorStatus || !owned.doc) {
    return jsonResponse(
      { error: owned.errorStatus === 404 ? "Resume document not found" : "Forbidden" },
      owned.errorStatus || 403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    format?: "pdf" | "docx" | "txt" | "json";
    templateId?: ResumeTemplateId;
    draft?: ResumeBuilderDraft;
  };
  const format = body.format || "pdf";
  const templateId: ResumeTemplateId = body.templateId || "EXECUTIVE_GOLD";

  let textOut = String(owned.doc.sanitizedText || "");
  let draftOut: ResumeBuilderDraft | null = body.draft || null;
  if (draftOut) {
    textOut = renderResumePlainText(draftOut, templateId);
  } else {
    const vRows = await sql(
      `SELECT "renderedText", "structuredDataJson" FROM "ResumeVersionSnapshot" WHERE "documentId" = $1 ORDER BY "versionNumber" DESC LIMIT 1`,
      [docId]
    );
    if (vRows[0]?.renderedText) {
      textOut = String(vRows[0].renderedText);
      try { draftOut = JSON.parse(String(vRows[0].structuredDataJson || "{}")); } catch {}
    }
  }

  const safeSlug = String(owned.doc.title || "veyrai_resume")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48) || "veyrai_resume";

  if (format === "pdf") {
    const pdfBytes = generateResumePdfBytes(textOut);
    return new Response(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeSlug}.pdf"`,
        ...PRIVATE_NO_STORE_HEADERS,
      },
    });
  }
  if (format === "docx") {
    const docxBytes = generateResumeDocxBytes(textOut);
    return new Response(new Uint8Array(docxBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${safeSlug}.docx"`,
        ...PRIVATE_NO_STORE_HEADERS,
      },
    });
  }
  if (format === "json") {
    return jsonResponse(
      { documentId: docId, templateId, draft: draftOut, renderedText: textOut },
      200,
      {
        "Content-Disposition": `attachment; filename="${safeSlug}.json"`,
        ...PRIVATE_NO_STORE_HEADERS,
      }
    );
  }

  return new Response(textOut, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeSlug}.txt"`,
      ...PRIVATE_NO_STORE_HEADERS,
    },
  });
}

export async function handleResumeAdvisorPost(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const owned = await loadOwnedDocument(sql, docId, session);
  if (owned.errorStatus || !owned.doc) {
    return jsonResponse(
      { error: owned.errorStatus === 404 ? "Resume document not found" : "Forbidden" },
      owned.errorStatus || 403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    consentAccepted?: boolean;
    analysisId?: string;
  };
  if (body.consentAccepted !== true) {
    return jsonResponse(
      {
        error:
          "Explicit candidate voice consent (`consentAccepted: true`) is required before opening a Cartesia Talk to Your Resume session.",
      },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const apiKey = getEnvVar(env, "CARTESIA_API_KEY");
  const aiPolicy = await loadEdgeAIPolicyConfig(
    sql,
    env as Record<string, string | undefined>,
    session.orgId || null
  );
  if (aiPolicy.emergencyKillSwitch) {
    return jsonResponse(
      {
        advisorAvailable: false,
        reason: "AI Emergency Kill Switch is active in Founder AI Control Centre.",
      },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  if (!apiKey) {
    return jsonResponse(
      {
        advisorAvailable: false,
        reason: "CARTESIA_API_KEY is not configured in this Worker environment.",
      },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const latestRows = await sql(
    `SELECT * FROM "ResumeIntelligenceAnalysis" WHERE "documentId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
    [docId]
  );
  const latest = (latestRows[0] as Record<string, any>) || null;
  const matchedKw = (() => {
    try { return JSON.parse(latest?.matchedKeywordsJson || "[]"); } catch { return []; }
  })();
  const missingKw = (() => {
    try { return JSON.parse(latest?.missingKeywordsJson || "{}"); } catch { return {}; }
  })();

  const voiceId =
    getEnvVar(env, "CARTESIA_ELENA_VOICE_ID") || "0ee8beaa-db49-4024-940d-c7ea09b590b3";
  const modelSel = selectCartesiaVoiceModel({
    taskType: "RESUME_ADVISOR_VOICE",
    policy: aiPolicy,
  });

  // Resolve existing reusable advisor agent (preserving staging RESUME_CARTESIA_AGENT or discovering via API)
  let agentId = getEnvVar(env, "RESUME_CARTESIA_AGENT") || getEnvVar(env, "CARTESIA_ELENA_AGENT_ID") || "";
  if (!agentId) {
    try {
      const listRes = await fetch(`${CARTESIA_BASE_URL}/v1/agents`, {
        headers: { Authorization: `Bearer ${apiKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
        signal: AbortSignal.timeout(5000),
      });
      if (listRes.ok) {
        const listJson: any = await listRes.json();
        const items = Array.isArray(listJson) ? listJson : listJson?.data || [];
        const advisorMatch = items.find((a: any) =>
          String(a?.name || "").toLowerCase().includes("resume advisor")
        );
        if (advisorMatch?.id) agentId = String(advisorMatch.id);
      }
      if (!agentId) {
        const createRes = await fetch(`${CARTESIA_BASE_URL}/v1/agents`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Cartesia-Version": CARTESIA_API_VERSION,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: "Veyrai-Resume-Advisor",
            description: "Veyrai honest interactive voice resume coach via Cartesia Managed Agents",
            config: {
              model: {
                id: modelSel.model.id,
                ...(typeof modelSel.model.fixedTemp === "number"
                  ? { temperature: modelSel.model.fixedTemp }
                  : { temperature: 0.4 }),
              },
              audio: { output: { voice_id: voiceId, speed: 1.0 } },
              language: { primary: "en" },
            },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (createRes.ok) {
          const created: any = await createRes.json();
          if (created?.id) agentId = String(created.id);
        }
      }
    } catch {}
  }

  if (!agentId) {
    return jsonResponse(
      { advisorAvailable: false, reason: "Could not resolve Cartesia Resume Advisor agent." },
      502,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const instructionsOverride = `You are Elena Rostova, Veyrai's honest Career & Resume Advisor.
Candidate: ${session.name || "Candidate"}.
Resume Score: ${latest?.overallScore ?? "unscored"}/100 (${latest?.gradeLabel || "Pending"}) for ${latest?.targetRoleTitle || "General Engineering"}.
Detected Strengths/Keywords: ${(matchedKw as string[]).slice(0, 12).join(", ") || "none"}.
Critical Skill Gaps: ${(missingKw?.critical || []).slice(0, 8).join(", ") || "none"}.
STRICT HONESTY RULE: Never tell the candidate to invent metrics, fake experience, or copy keywords they haven't used. Ask practical clarifying questions about their real work to help them uncover real metrics and choose which missing skill to strengthen next. Keep answers crisp (2-4 spoken sentences).`;

  const openingLine = `Hi ${session.name || "there"} — I've reviewed your resume (${latest?.overallScore ?? "draft"}/100 overall). Ask me anything about your ATS gaps, weak bullets, or which skills to focus on next.`;

  const sessionCreatePayload = {
    type: "session_create",
    audio: { input_format: "pcm_16000", output_delivery: "speaking_pace" },
  };

  let token: string | undefined;
  let wsUrl: string | undefined;
  let callId: string | undefined;
  let requestId: string | undefined;

  const advisorSessionId = generateId("radv");
  const sessRes = await fetch(
    `${CARTESIA_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agentId)}/sessions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Cartesia-Version": CARTESIA_API_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        config_overrides: {
          language: { primary: "en" },
          instructions: instructionsOverride,
          initial_message: openingLine,
          audio: { output: { voice_id: voiceId, speed: 1.0 } },
        },
        dynamic_variables: {
          veyrai_resume_doc_id: docId,
          veyrai_resume_advisor_session_id: advisorSessionId,
          candidate_name: session.name || "Candidate",
        },
      }),
      signal: AbortSignal.timeout(7000),
    }
  ).catch(() => null);

  if (sessRes) requestId = sessRes.headers.get("x-request-id") || undefined;
  if (sessRes?.ok) {
    const sData: any = await sessRes.json();
    token = sData.token || sData.access_token;
    callId = sData.call_id;
    wsUrl = sData.url
      ? `${sData.url}${sData.url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(String(token || ""))}&cartesia_version=${encodeURIComponent(CARTESIA_API_VERSION)}`
      : undefined;
  }

  if (!token) {
    const tRes = await fetch(`${CARTESIA_BASE_URL}/access-token`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Cartesia-Version": CARTESIA_API_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ grants: { agent: true }, expires_in: 180 }),
      signal: AbortSignal.timeout(6000),
    });
    if (tRes.ok) {
      const tData: any = await tRes.json();
      token = tData.token;
    }
  }

  if (!token) {
    return jsonResponse(
      { advisorAvailable: false, reason: "Failed to mint scoped Cartesia voice token." },
      502,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  if (!wsUrl) {
    wsUrl = `${CARTESIA_WS_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agentId)}?access_token=${encodeURIComponent(token)}&cartesia_version=${encodeURIComponent(CARTESIA_API_VERSION)}`;
  }

  await sql(
    `INSERT INTO "ResumeAdvisorSession" (
      "id", "documentId", "analysisId", "userId", "orgId", "agentId", "agentName", "callId",
      "llmModel", "transportMode", "consentAccepted", "redactionMode", "status", "startedAt"
    ) VALUES ($1, $2, $3, $4, $5, $6, 'Veyrai Resume Advisor', $7, $8, 'CARTESIA_MANAGED_AGENT', true, true, 'ACTIVE', NOW())`,
    [
      advisorSessionId,
      docId,
      body.analysisId || latest?.id || null,
      session.userId,
      session.orgId || null,
      agentId,
      callId || null,
      modelSel.model.id,
    ]
  );

  const tracePromise = recordExecutionTraceSql(sql, {
    traceId: requestId ? `adv_${requestId.slice(0, 16)}` : createTraceId("adv"),
    taskType: "RESUME_ADVISOR_VOICE",
    workflow: "TALK_TO_YOUR_RESUME_ADVISOR",
    userId: session.userId,
    orgId: session.orgId || null,
    entityId: advisorSessionId,
    requestedProvider: "cartesia_managed_agent",
    actualProvider: "Cartesia Managed Agents",
    actualModel: modelSel.model.id,
    evaluationSource: "CARTESIA_MANAGED_AGENT",
    policyOutcome: "ALLOWED_CARTESIA",
    latencyMs: 120,
    estimatedCostUsd: modelSel.model.estimated30MinTotalUsd / 6,
  });
  if (ctx?.waitUntil) ctx.waitUntil(tracePromise);

  return jsonResponse(
    {
      advisorAvailable: true,
      sessionId: advisorSessionId,
      agentId,
      callId: callId || null,
      requestId: requestId || null,
      wsUrl,
      modelId: modelSel.model.id,
      modelDisplayName: modelSel.model.displayName,
      voiceId,
      openingLine,
      sessionCreatePayload,
      recordingDisclosure:
        "Voice dialogue streams securely through Cartesia Managed Agents and auto-redacts external audio recordings upon completion.",
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleResumeAdvisorPatch(
  docId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const owned = await loadOwnedDocument(sql, docId, session);
  if (owned.errorStatus || !owned.doc) {
    return jsonResponse(
      { error: owned.errorStatus === 404 ? "Resume document not found" : "Forbidden" },
      owned.errorStatus || 403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    sessionId?: string;
    callId?: string;
    transcript?: Array<{ role: string; text: string }>;
    durationSeconds?: number;
  };
  if (!body.sessionId) {
    return jsonResponse({ error: "sessionId is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const advisorRows = await sql(
    `SELECT "id", "callId", "agentId" FROM "ResumeAdvisorSession"
     WHERE "id" = $1 AND "documentId" = $2 AND "userId" = $3 LIMIT 1`,
    [body.sessionId, docId, session.userId]
  );
  const advisor = advisorRows[0];
  if (!advisor) {
    return jsonResponse({ error: "Advisor session not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  const requestedCallId = body.callId || advisor.callId || null;
  if (body.callId && advisor.callId && body.callId !== advisor.callId) {
    return jsonResponse({ error: "Call is not associated with this advisor session." }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const storedCallMatches = Boolean(requestedCallId && advisor.callId === requestedCallId);
  let verifiedCall = false;

  let cartesiaSummary: Record<string, any> = {};
  let mergedTranscript = Array.isArray(body.transcript) ? body.transcript.slice(0, 100) : [];
  let redactedRemoteCall = false;
  const apiKey = getEnvVar(env, "CARTESIA_API_KEY");
  const shouldRedact = getEnvVar(env, "CARTESIA_AGENT_RECORDING_REDACT_ON_COMPLETE") !== "false";

  if (requestedCallId && apiKey) {
    try {
      // Retrieve Cartesia Managed Agent native post-call summary & transcript BEFORE redacting
      const callRes = await fetch(
        `${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(requestedCallId)}`,
        {
          headers: { Authorization: `Bearer ${apiKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (callRes.status === 404 && storedCallMatches) {
        verifiedCall = true;
        redactedRemoteCall = true;
      } else if (callRes.ok) {
        const callJson: any = await callRes.json();
        const variables = callJson.dynamic_variables || {};
        const matchesSession = variables.veyrai_resume_advisor_session_id === body.sessionId;
        const matchesLegacySession = storedCallMatches && !variables.veyrai_resume_advisor_session_id;
        verifiedCall =
          variables.veyrai_resume_doc_id === docId &&
          (matchesSession || matchesLegacySession) &&
          callJson.agent_id === advisor.agentId;
        if (!verifiedCall) {
          return jsonResponse({ error: "Call is not associated with this advisor session." }, 403, PRIVATE_NO_STORE_HEADERS);
        }
        cartesiaSummary = {
          provider: "Cartesia Managed Agents",
          callId: requestedCallId,
          summary: callJson.summary || null,
          status: callJson.status || null,
          startTime: callJson.start_time || null,
          endTime: callJson.end_time || null,
        };
        if (Array.isArray(callJson.transcript) && callJson.transcript.length > mergedTranscript.length) {
          mergedTranscript = callJson.transcript.slice(0, 100).map((t: any) => ({
            role: String(t.role || "assistant"),
            text: String(t.text || ""),
          }));
        }
      }
    } catch {}
  }

  if (requestedCallId && !verifiedCall && !(storedCallMatches && !apiKey)) {
    return jsonResponse({ error: "Unable to verify the advisor call association." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  await sql(
    `UPDATE "ResumeAdvisorSession"
     SET "status" = 'COMPLETED',
         "callId" = COALESCE($1, "callId"),
         "transcriptJson" = $2,
         "summaryJson" = $3,
         "durationSeconds" = GREATEST(0, $4::int),
         "endedAt" = NOW()
     WHERE "id" = $5 AND "documentId" = $6 AND "userId" = $7`,
    [
      requestedCallId,
      JSON.stringify(mergedTranscript),
      JSON.stringify(cartesiaSummary),
      Math.round(body.durationSeconds || 0),
      body.sessionId,
      docId,
      session.userId,
    ]
  );

  if (requestedCallId && verifiedCall && apiKey && shouldRedact && !redactedRemoteCall) {
    try {
      const delRes = await fetch(
        `${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(requestedCallId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${apiKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
          signal: AbortSignal.timeout(5000),
        }
      );
      redactedRemoteCall = delRes.ok || delRes.status === 404;
    } catch {}
  }

  return jsonResponse(
    { completed: true, redactedRemoteCall, cartesiaSummary },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}
