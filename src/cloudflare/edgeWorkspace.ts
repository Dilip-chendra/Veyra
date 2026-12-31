import { isFounderEmail } from "../lib/auth/rbac.ts";
import { filterOutLegacyAutoExtractedProjects } from "../lib/services/resumeProjectCleanupService.ts";
import { AudioIsolationService } from "../lib/services/audioIsolationService.ts";
import { resolveOAuthOrigin } from "../lib/config/origin.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import { canAccessEdgeInterviewStrict } from "./edgeTenant.ts";
import { loadShellHtml } from "./edgeJobs.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  getSql,
  getCookie,
  getEnvVar,
  hmacSha256Hex,
  constantTimeEqualHex,
  jsonResponse,
  generateId,
  recordEdgeServerMilestone,
} from "./edgeShared.ts";

const AUTH_SHELL_ROUTES: Readonly<Record<string, string>> = {
  "/dashboard": "/_auth_shells/dashboard.html",
  "/profile": "/_auth_shells/profile.html",
  "/progress": "/_auth_shells/progress.html",
  "/projects": "/_auth_shells/projects.html",
  "/resumes": "/_auth_shells/resumes.html",
  "/sessions": "/_auth_shells/sessions.html",
  "/onboarding": "/_auth_shells/onboarding.html",
  "/settings": "/_auth_shells/settings.html",
  "/interviews": "/_auth_shells/interviews.html",
  "/interviews/new": "/_auth_shells/interviews/new.html",
  "/admin": "/_auth_shells/admin.html",
  "/admin/campaigns": "/_auth_shells/admin/campaigns.html",
  "/admin/jobs": "/_auth_shells/admin/jobs.html",
  "/admin/referrals": "/_auth_shells/admin/referrals.html",
  "/admin/organisations": "/_auth_shells/admin/organisations.html",
  "/admin/partner-studio": "/_auth_shells/admin/partner-studio.html",
  "/org": "/_auth_shells/org.html",
  "/delta": "/_auth_shells/delta.html",
};

export async function handleAuthenticatedShellGet(
  pathname: string,
  url: URL,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  let shellPath = AUTH_SHELL_ROUTES[pathname];
  if (!shellPath && /^\/interviews\/[^/]+\/report$/.test(pathname)) {
    shellPath = "/_edge_shells/interview-report.html";
  }
  if (!shellPath) return null;

  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    const returnUrl = encodeURIComponent(`${pathname}${url.search}`);
    return new Response(null, {
      status: 307,
      headers: { Location: `/login?returnUrl=${returnUrl}`, ...PRIVATE_NO_STORE_HEADERS },
    });
  }

  if (
    (pathname === "/admin/organisations" || pathname === "/admin/partner-studio") &&
    (!isFounderEmail(session.email) || session.role !== "ADMIN")
  ) {
    return new Response(null, {
      status: 307,
      headers: { Location: "/dashboard", ...PRIVATE_NO_STORE_HEADERS },
    });
  }

  if (pathname.startsWith("/admin") && session.role !== "ADMIN") {
    return new Response(null, {
      status: 307,
      headers: { Location: "/dashboard", ...PRIVATE_NO_STORE_HEADERS },
    });
  }

  const shellHtml = await loadShellHtml(env, req.url, shellPath);
  if (!shellHtml) return null;

  return new Response(shellHtml, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", ...PRIVATE_NO_STORE_HEADERS },
  });
}

export async function handleInterviewsListGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = await sql(
    `SELECT i."id", i."userId", i."title", i."role", i."interviewType", i."difficulty", i."status",
            i."durationMinutes", i."startedAt", i."completedAt", i."createdAt",
            r."id" AS "reportId"
     FROM "Interview" i
     LEFT JOIN "InterviewReport" r ON r."interviewId" = i."id"
     WHERE i."userId" = $1
     ORDER BY i."createdAt" DESC
     LIMIT 50`,
    [session.userId]
  );

  const interviews = (rows as any[]).map((row) => ({
    id: row.id,
    userId: row.userId,
    title: row.title,
    role: row.role,
    interviewType: row.interviewType,
    difficulty: row.difficulty,
    status: row.status,
    durationMinutes: row.durationMinutes,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    report: row.reportId ? { id: row.reportId } : null,
  }));

  return jsonResponse({ interviews }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleInterviewReportDataGet(
  interviewId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const [ivRows, reportRows, planRows, exRows, auditQRows, auditAnsRows] = await sql.transaction([
    sql(
      `SELECT i.*, row_to_json(p.*) AS "project", u."name" AS "candidateName", u."email" AS "candidateEmail"
       FROM "Interview" i
       LEFT JOIN "Project" p ON p."id" = i."projectId"
       LEFT JOIN "User" u ON u."id" = i."userId"
       WHERE i."id" = $1
       LIMIT 1`,
      [interviewId]
    ),
    sql(
      `SELECT "id", "interviewId", "overallSummary", "technicalEvidence", "gaps",
              "communicationObservations", "problemSolvingObservations",
              "projectDepthObservations", "behavioralObservations",
              "questionBreakdown", "recommendations", "methodology", "limitations", "createdAt"
       FROM "InterviewReport" WHERE "interviewId" = $1 LIMIT 1`,
      [interviewId]
    ),
    sql(
      `SELECT "id", "userId", "interviewId", "title", "summary", "targetGaps", "status", "createdAt"
       FROM "TrainingPlan" WHERE "interviewId" = $1 ORDER BY "createdAt" ASC LIMIT 1`,
      [interviewId]
    ),
    sql(
      `SELECT e."id", e."trainingPlanId", e."title", e."exerciseType", e."content", e."completed", e."completedAt"
       FROM "TrainingExercise" e
       INNER JOIN "TrainingPlan" tp ON tp."id" = e."trainingPlanId"
       WHERE tp."interviewId" = $1
       ORDER BY e."id" ASC`,
      [interviewId]
    ),
    sql(
      `SELECT "questionText" FROM "InterviewQuestion" WHERE "interviewId" = $1`,
      [interviewId]
    ),
    sql(
      `SELECT "id", "transcriptText" FROM "InterviewAnswer" WHERE "interviewId" = $1`,
      [interviewId]
    ),
  ]);

  const interview = ivRows[0] as Record<string, any> | undefined;
  if (!interview) {
    return jsonResponse({ error: "Interview not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const canAccess = await canAccessEdgeInterviewStrict(sql, session, {
    userId: String(interview.userId || ""),
    orgId: interview.orgId ? String(interview.orgId) : null,
    blueprint: interview.blueprint ? String(interview.blueprint) : null,
  });

  if (!canAccess) {
    return jsonResponse(
      { error: "Forbidden: You cannot access another candidate's report" },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const reportRow = (reportRows[0] as Record<string, any>) || null;
  let trainingPlan = (planRows[0] as Record<string, any>) || null;
  if (trainingPlan?.id) {
    trainingPlan = { ...trainingPlan, exercises: exRows };
  }

  let projectEvaluation = null;
  let integrityAudit = null;
  let rubricScores = null;
  let evidenceSufficiency = null;
  let assessmentStatus = null;
  const evalMeta: Record<string, any> = {};

  if (reportRow) {
    try {
      const depth = JSON.parse(reportRow.projectDepthObservations || "{}");
      if (depth.projectEvaluation) projectEvaluation = depth.projectEvaluation;
    } catch {}
    try {
      const prob = JSON.parse(reportRow.problemSolvingObservations || "{}");
      if (prob.rubricScores) rubricScores = prob.rubricScores;
      if (prob.evidenceSufficiency) evidenceSufficiency = prob.evidenceSufficiency;
      if (prob.competenciesDetailed) evalMeta.competenciesDetailed = prob.competenciesDetailed;
      if (prob.strengths) evalMeta.strengths = prob.strengths;
      if (prob.scoreConfidence) evalMeta.scoreConfidence = prob.scoreConfidence;
      if (prob.assessmentCoverage !== undefined) evalMeta.assessmentCoverage = prob.assessmentCoverage;
      if (prob.rubricCategory) evalMeta.rubricCategory = prob.rubricCategory;
      if (prob.questionsAskedCount !== undefined) evalMeta.questionsAskedCount = prob.questionsAskedCount;
      if (prob.questionsAnsweredCount !== undefined) evalMeta.questionsAnsweredCount = prob.questionsAnsweredCount;
      if (prob.technicalTasksCompleted !== undefined) evalMeta.technicalTasksCompleted = prob.technicalTasksCompleted;
      if (prob.validationIssues) evalMeta.validationIssues = prob.validationIssues;
    } catch {}
    try {
      const comm = JSON.parse(reportRow.communicationObservations || "{}");
      if (comm.integrityAudit) integrityAudit = comm.integrityAudit;
      if (comm.evidenceSufficiency && !evidenceSufficiency) evidenceSufficiency = comm.evidenceSufficiency;
      if (comm.assessmentStatus) assessmentStatus = comm.assessmentStatus;
      if (comm.rubricVersion) evalMeta.rubricVersion = comm.rubricVersion;
      if (comm.evaluationSource) evalMeta.evaluationSource = comm.evaluationSource;
      if (comm.evaluationProvider) evalMeta.evaluationProvider = comm.evaluationProvider;
      if (comm.evaluationModel) evalMeta.evaluationModel = comm.evaluationModel;
      if (comm.evaluationTimestamp) evalMeta.evaluationTimestamp = comm.evaluationTimestamp;
      if (comm.fallbackActivated !== undefined) evalMeta.fallbackActivated = comm.fallbackActivated;
      if (comm.fallbackLabel) evalMeta.fallbackLabel = comm.fallbackLabel;
      if (comm.wasRegenerated !== undefined) evalMeta.wasRegenerated = comm.wasRegenerated;
      if (comm.lastRegeneratedAt) evalMeta.lastRegeneratedAt = comm.lastRegeneratedAt;
      if (Array.isArray(comm.regenerationHistory)) evalMeta.regenerationHistory = comm.regenerationHistory;
    } catch {}
  }

  if (!integrityAudit) {
    try {
      if (interview.integritySummary) {
        integrityAudit = JSON.parse(interview.integritySummary);
      } else if (interview.blueprint) {
        const bp = JSON.parse(interview.blueprint);
        if (bp.integritySummary) integrityAudit = bp.integritySummary;
      }
    } catch {}
  }

  const enrichedInterview = {
    ...interview,
    report: reportRow,
    trainingPlans: trainingPlan ? [trainingPlan] : [],
  };

  let organizationBrand: {
    displayName: string;
    slug: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    enabledFeaturesJson?: string | null;
    partnerTier?: string | null;
    commercialModel?: string | null;
  } | null = null;
  if (interview.orgId) {
    try {
      const oRows = (await sql(
        `SELECT "name", "slug", "displayName", "logoUrl", "primaryColor", "secondaryColor",
                "enabledFeaturesJson", "partnerTier", "commercialModel"
         FROM "Organization" WHERE "id" = $1 LIMIT 1`,
        [interview.orgId]
      )) as Array<Record<string, any>>;
      if (oRows[0]) {
        organizationBrand = {
          displayName: String(oRows[0].displayName || oRows[0].name),
          slug: String(oRows[0].slug),
          logoUrl: oRows[0].logoUrl ?? null,
          primaryColor: oRows[0].primaryColor || "#D4AF37",
          secondaryColor: oRows[0].secondaryColor || "#4F46E5",
          enabledFeaturesJson: oRows[0].enabledFeaturesJson ?? null,
          partnerTier: oRows[0].partnerTier ?? null,
          commercialModel: oRows[0].commercialModel ?? null,
        };
      }
    } catch {}
  }

  let deltaLinkedSkills: Array<{
    skillSlug: string;
    displayName: string;
    relationState:
      | "EVIDENCE_ACCEPTED"
      | "ASSESSMENT_OBSERVED"
      | "ADDITIONAL_EVIDENCE_REQUIRED"
      | "HUMAN_REVIEW_REQUIRED"
      | "SELF_REPORTED_SKILL"
      | "NOT_LINKED_INCOMPLETE";
    observedLevel: string;
    independentScore: number | null;
  }> = [];

  try {
    const seRows = (await sql(
      `SELECT sd."slug" AS "skillSlug", sd."displayName", se."isVerified", se."isSelfReported",
              se."humanReviewStatus", se."proficiencyAwarded", se."observedScore",
              csp."verificationStatus", csp."observedLevel", csp."independentScore"
       FROM "SkillEvidence" se
       JOIN "SkillDefinition" sd ON sd."id" = se."skillId"
       LEFT JOIN "CandidateSkillProfile" csp ON csp."userId" = se."userId" AND csp."skillId" = se."skillId"
       WHERE se."userId" = $1 AND se."sourceRecordId" = $2
       ORDER BY se."capturedAt" DESC
       LIMIT 24`,
      [String(interview.userId || ""), interviewId]
    ).catch(() => [])) as Array<Record<string, any>>;

    const seenSlugs = new Set<string>();
    for (const row of seRows) {
      const slug = String(row.skillSlug || "");
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);
      let relationState:
        | "EVIDENCE_ACCEPTED"
        | "ASSESSMENT_OBSERVED"
        | "ADDITIONAL_EVIDENCE_REQUIRED"
        | "HUMAN_REVIEW_REQUIRED"
        | "SELF_REPORTED_SKILL"
        | "NOT_LINKED_INCOMPLETE" = "ASSESSMENT_OBSERVED";

      const hrStatus = String(row.humanReviewStatus || "NONE").toUpperCase();
      const verStatus = String(row.verificationStatus || "").toUpperCase();
      if (hrStatus === "PENDING" || hrStatus === "CHALLENGED" || verStatus === "HUMAN_REVIEW_REQUIRED" || verStatus === "DISPUTED") {
        relationState = "HUMAN_REVIEW_REQUIRED";
      } else if (row.isSelfReported || verStatus === "SELF_REPORTED_ONLY") {
        relationState = "SELF_REPORTED_SKILL";
      } else if (row.isVerified && verStatus === "VERIFIED") {
        relationState = "EVIDENCE_ACCEPTED";
      } else if (verStatus === "PARTIAL" || verStatus === "INSUFFICIENT" || verStatus === "OUTDATED") {
        relationState = "ADDITIONAL_EVIDENCE_REQUIRED";
      }

      deltaLinkedSkills.push({
        skillSlug: slug,
        displayName: String(row.displayName || slug),
        relationState,
        observedLevel: String(row.observedLevel || row.proficiencyAwarded || "NONE"),
        independentScore:
          typeof row.independentScore === "number"
            ? row.independentScore
            : typeof row.observedScore === "number"
            ? row.observedScore
            : null,
      });
    }
  } catch {}

  const rawCandEmail = String(interview.candidateEmail || "");
  const emailParts = rawCandEmail.split("@");
  const maskedEmail =
    emailParts.length === 2 && emailParts[0] && emailParts[1]
      ? `${emailParts[0].charAt(0)}••••@${emailParts[1]}`
      : null;

  const selfEchoAudit = AudioIsolationService.auditAnswersForSelfEcho(
    (auditQRows as any[]).map((q) => String(q.questionText || "")),
    auditAnsRows as any[]
  );

  return jsonResponse(
    {
      interview: enrichedInterview,
      candidateSummary: {
        name: interview.candidateName ? String(interview.candidateName) : "Candidate",
        maskedEmail,
      },
      report: reportRow
        ? {
            ...reportRow,
            ...evalMeta,
            projectEvaluation,
            integrityAudit,
            rubricScores,
            evidenceSufficiency,
            assessmentStatus,
            dataIntegrityWarning: selfEchoAudit.flagged
              ? "Potential interviewer self-transcription detected in historical responses; flagged for manual review."
              : null,
            selfEchoAudit: {
              flagged: selfEchoAudit.flagged,
              contaminatedCount: selfEchoAudit.contaminatedCount,
              reason: selfEchoAudit.reason,
              recommendedAction: selfEchoAudit.flagged ? "MANUAL_REVIEW_REQUIRED" : "VERIFIED",
            },
          }
        : null,
      trainingPlan,
      viewerRole: session.role,
      organizationBrand,
      deltaLinkedSkills,
      evaluationLifecycleState: (() => {
        if (reportRow) {
          return assessmentStatus === "ASSESSMENT_PENDING_REVIEW" || evalMeta.fallbackActivated
            ? "DEGRADED_RETRYABLE"
            : "READY";
        }
        try {
          const bp = JSON.parse(String(interview.blueprint || "{}"));
          if (bp?.evaluationState?.status) return String(bp.evaluationState.status);
        } catch {}
        return String(interview.status || "").toUpperCase() === "COMPLETED"
          ? "COMPLETED_AWAITING_EVALUATION"
          : "IN_PROGRESS";
      })(),
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleProfileGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const [profileRows, claims, skillAssessments, resumes, projects] = await sql.transaction([
    sql(`SELECT * FROM "CandidateProfile" WHERE "userId" = $1 LIMIT 1`, [session.userId]),
    sql(`SELECT * FROM "CandidateClaim" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 100`, [session.userId]),
    sql(
      `SELECT sa.*, row_to_json(s.*) AS "skill"
       FROM "SkillAssessment" sa
       INNER JOIN "Skill" s ON s."id" = sa."skillId"
       WHERE sa."userId" = $1
       LIMIT 100`,
      [session.userId]
    ),
    sql(
      `SELECT "id", "filename", "parsedData", "createdAt" FROM "Resume" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 20`,
      [session.userId]
    ),
    sql(`SELECT * FROM "Project" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 50`, [session.userId]),
  ]);

  const { projects: safeProjects } = filterOutLegacyAutoExtractedProjects(
    (projects as any[]) || []
  );

  const enrichedResumes = ((resumes as any[]) || []).map((r: any) => {
    let parsed: any = {};
    try {
      parsed = typeof r.parsedData === "string" ? JSON.parse(r.parsedData) : r.parsedData || {};
    } catch {}
    return {
      id: r.id,
      filename: r.filename,
      createdAt: r.createdAt,
      parsedSummary: {
        skills: Array.isArray(parsed.skills) ? parsed.skills.slice(0, 18) : [],
        experience: Array.isArray(parsed.experience)
          ? parsed.experience.map((e: any) => (typeof e === "string" ? e : e?.summary || e?.title || "")).filter(Boolean).slice(0, 6)
          : [],
        education: Array.isArray(parsed.education)
          ? parsed.education.map((e: any) => (typeof e === "string" ? e : e?.degree || e?.school || "")).filter(Boolean).slice(0, 4)
          : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        claims: Array.isArray(parsed.claims) ? parsed.claims.slice(0, 10) : [],
        extractionMethod: parsed.extractionMethod || null,
        ocrUsed: Boolean(parsed.ocrUsed),
        summary: typeof parsed.summary === "string" ? parsed.summary : "",
      },
    };
  });

  return jsonResponse(
    {
      profile: profileRows[0] || {
        targetRole: "Software Engineer",
        experienceLevel: "",
        preferredLanguage: "en-US",
        technicalDomains: "[]",
        interviewerStyle: "PROFESSIONAL",
        targetCompanies: "",
        interviewGoals: "",
        confidenceLevel: "Moderate",
      },
      claims,
      skillAssessments,
      resumes: enrichedResumes,
      projects: safeProjects,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleProfilePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const targetRole = String(body.targetRole || "Software Engineer");
  const experienceLevel = body.experienceLevel ? String(body.experienceLevel) : "";
  const preferredLanguage = String(body.preferredLanguage || "en-US");
  const technicalDomains = JSON.stringify(body.technicalDomains || []);
  const interviewerStyle = String(body.interviewerStyle || "PROFESSIONAL");
  const targetCompanies = String(body.targetCompanies || "");
  const interviewGoals = String(body.interviewGoals || "");
  const confidenceLevel = String(body.confidenceLevel || "Moderate");
  const githubHandle = String(body.githubHandle || "");
  const linkedinUrl = String(body.linkedinUrl || "");
  const preferredInterviewer = String(body.preferredInterviewer || "Elena Rostova");
  const defaultDuration = Number(body.defaultDuration) || 30;
  const defaultDifficulty = String(body.defaultDifficulty || "ADAPTIVE");

  const rows = (await sql(
    `INSERT INTO "CandidateProfile" (
       "id", "userId", "targetRole", "experienceLevel", "preferredLanguage", "technicalDomains",
       "interviewerStyle", "targetCompanies", "interviewGoals", "confidenceLevel",
       "githubHandle", "linkedinUrl", "preferredInterviewer", "defaultDuration", "defaultDifficulty",
       "createdAt", "updatedAt"
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW(), NOW())
     ON CONFLICT ("userId") DO UPDATE SET
       "targetRole" = EXCLUDED."targetRole",
       "experienceLevel" = EXCLUDED."experienceLevel",
       "preferredLanguage" = EXCLUDED."preferredLanguage",
       "technicalDomains" = EXCLUDED."technicalDomains",
       "interviewerStyle" = EXCLUDED."interviewerStyle",
       "targetCompanies" = EXCLUDED."targetCompanies",
       "interviewGoals" = EXCLUDED."interviewGoals",
       "confidenceLevel" = EXCLUDED."confidenceLevel",
       "githubHandle" = EXCLUDED."githubHandle",
       "linkedinUrl" = EXCLUDED."linkedinUrl",
       "preferredInterviewer" = EXCLUDED."preferredInterviewer",
       "defaultDuration" = EXCLUDED."defaultDuration",
       "defaultDifficulty" = EXCLUDED."defaultDifficulty",
       "updatedAt" = NOW()
     RETURNING *`,
    [
      generateId("prof"),
      session.userId,
      targetRole,
      experienceLevel,
      preferredLanguage,
      technicalDomains,
      interviewerStyle,
      targetCompanies,
      interviewGoals,
      confidenceLevel,
      githubHandle,
      linkedinUrl,
      preferredInterviewer,
      defaultDuration,
      defaultDifficulty,
    ]
  )) as any[];

  return jsonResponse({ success: true, profile: rows[0] }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePaymentsHistoryGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const orders = await sql(
    `SELECT "id", "razorpayOrderId", "amount", "currency", "status", "purpose",
            "productId", "credits", "paidAt", "createdAt"
     FROM "PaymentOrder"
     WHERE "userId" = $1
     ORDER BY "createdAt" DESC
     LIMIT 50`,
    [session.userId]
  );

  return jsonResponse({ success: true, orders }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleReferralsStudentGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized: Sign in required" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const userRows = (await sql(
    `SELECT "id", "name", "referralCode" FROM "User" WHERE "id" = $1 LIMIT 1`,
    [session.userId]
  )) as any[];
  const user = userRows[0];
  if (!user) {
    return jsonResponse({ error: "User not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  let referralCode = String(user.referralCode || "").trim();
  if (!referralCode) {
    const cleanPrefix = String(user.name || "VEY").replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase() || "VEY";
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
    referralCode = `${cleanPrefix}${suffix}`;
    await sql(`UPDATE "User" SET "referralCode" = $1 WHERE "id" = $2 AND "referralCode" IS NULL`, [referralCode, user.id]).catch(() => {});
  }

  const [attributions, milestones, earnedRows, consumedRows, rewardTxs, clickRows, receivedRows] =
    await sql.transaction([
      sql(
        `SELECT ra."id", ra."status", ra."rewardGranted", ra."createdAt", ra."qualifiedAt",
                u."name" AS "referredName"
         FROM "ReferralAttribution" ra
         LEFT JOIN "User" u ON u."id" = ra."referredUserId"
         WHERE ra."referrerUserId" = $1
         ORDER BY ra."createdAt" DESC
         LIMIT 50`,
        [session.userId]
      ),
      sql(`SELECT * FROM "ReferralMilestoneConfig" WHERE "isActive" = true ORDER BY "milestoneCount" ASC`),
      sql(
        `SELECT COUNT(*)::int AS cnt FROM "InterviewEntitlement" WHERE "userId" = $1 AND "source" = 'REFERRAL'`,
        [session.userId]
      ),
      sql(
        `SELECT COUNT(*)::int AS cnt FROM "InterviewEntitlement" WHERE "userId" = $1 AND "source" = 'REFERRAL' AND "status" = 'CONSUMED'`,
        [session.userId]
      ),
      sql(
        `SELECT rt.*, u."name" AS "referredName"
         FROM "ReferralRewardTransaction" rt
         LEFT JOIN "User" u ON u."id" = rt."referredUserId"
         WHERE rt."referrerUserId" = $1
         ORDER BY rt."createdAt" DESC
         LIMIT 50`,
        [session.userId]
      ),
      sql(`SELECT COUNT(*)::int AS cnt FROM "ReferralClick" WHERE "referralCode" = $1`, [referralCode]),
      sql(
        `SELECT rt.*, u."name" AS "referrerName"
         FROM "ReferralRewardTransaction" rt
         LEFT JOIN "User" u ON u."id" = rt."referrerUserId"
         WHERE rt."referredUserId" = $1
         LIMIT 1`,
        [session.userId]
      ),
    ]);

  const origin = resolveOAuthOrigin({ headers: req.headers, nextUrl: new URL(req.url) });
  const baseUrl = getEnvVar(env, "NEXT_PUBLIC_APP_URL") || origin || "https://veyrai.world";
  const referralLink = `${baseUrl}/referral/${referralCode}`;

  const successfulReferrals =
    (rewardTxs as any[]).filter((r) => r.status === "ISSUED").length ||
    (attributions as any[]).filter((a) => a.rewardGranted || a.status === "QUALIFIED").length;
  const pendingReferrals =
    (rewardTxs as any[]).filter((r) => r.status === "FLAGGED_REVIEW" || r.status === "PENDING").length ||
    (attributions as any[]).filter((a) => a.status === "PENDING").length;

  const history =
    rewardTxs.length > 0
      ? (rewardTxs as any[]).map((tx) => ({
          id: tx.id,
          status: tx.status,
          creditsGranted: tx.referrerCreditsGranted,
          createdAt: tx.createdAt,
          referredName: `${String(tx.referredName || "Student Friend").split(" ")[0]} ••••`,
        }))
      : (attributions as any[]).map((a) => ({
          id: a.id,
          status: a.status === "QUALIFIED" || a.rewardGranted ? "ISSUED" : a.status,
          creditsGranted: 1,
          createdAt: a.createdAt,
          referredName: `${String(a.referredName || "Student Friend").split(" ")[0]} ••••`,
        }));

  const shareMessage = `I've joined Veyrai to prepare for technical interviews with AI. Join through my invitation and get a FREE AI mock interview too! ${referralLink}`;
  const myReceivedReward = receivedRows[0] as Record<string, any> | undefined;

  return jsonResponse(
    {
      referralCode,
      referralLink,
      shareMessage,
      whatsappUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`,
      twitterUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}`,
      linkedinUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`,
      stats: {
        totalVisits: Number((clickRows[0] as any)?.cnt || 0),
        totalInvited: Math.max(attributions.length, rewardTxs.length),
        successfulReferrals,
        pendingReferrals,
        earnedInterviewCredits: Number((earnedRows[0] as any)?.cnt || 0),
        usedInterviewCredits: Number((consumedRows[0] as any)?.cnt || 0),
      },
      milestones: (milestones as any[]).map((m) => ({
        milestoneCount: m.milestoneCount,
        rewardCredits: m.rewardCredits,
        rewardTitle: m.rewardTitle,
        description: m.description,
        achieved: successfulReferrals >= m.milestoneCount,
        progress: Math.min(100, Math.round((successfulReferrals / m.milestoneCount) * 100)),
      })),
      history,
      receivedReward: myReceivedReward
        ? {
            hasReceived: true,
            referrerName: myReceivedReward.referrerName
              ? String(myReceivedReward.referrerName).split(" ")[0]
              : "Your Friend",
            creditsGranted: myReceivedReward.welcomeCreditsGranted,
            status: myReceivedReward.status,
          }
        : null,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleCreateOrderEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext,
  opts: { requireAuth?: boolean } = {}
): Promise<Response> {
  const session = ctx ? await verifyEdgeSession(req, env, ctx) : null;
  if (opts.requireAuth && !session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const productIdRaw = body.productId || body.planId || body.notes?.productId;
  let amount = body.amount;
  const currency = body.currency || "INR";
  const receipt = body.receipt;
  const notes: Record<string, any> = body.notes || {};

  let resolvedProductId = "single";
  let credits = 1;
  if (productIdRaw === "pack") {
    resolvedProductId = "pack";
    credits = 4;
    if (amount === undefined || amount === null) amount = 30000;
  } else if (productIdRaw === "single") {
    resolvedProductId = "single";
    credits = 1;
    if (amount === undefined || amount === null) amount = 10000;
  } else if (amount === 30000) {
    resolvedProductId = "pack";
    credits = 4;
  }

  if (amount === undefined || amount === null || typeof amount !== "number" || isNaN(amount)) {
    return jsonResponse({ error: "Amount is required and must be a valid number in paise." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  if (amount < 100) {
    return jsonResponse({ error: "Amount must be at least 100 paise (1 INR)." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const keyId = (getEnvVar(env, "RAZORPAY_KEY_ID") || getEnvVar(env, "NEXT_PUBLIC_RAZORPAY_KEY_ID") || "").trim();
  const keySecret = (getEnvVar(env, "RAZORPAY_KEY_SECRET") || "").trim();
  if (!keyId || !keySecret) {
    return jsonResponse({ error: "Razorpay credentials not configured." }, 401, PRIVATE_NO_STORE_HEADERS);
  }

  const sanitizedReceipt = receipt || `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const authHeader = `Basic ${btoa(`${keyId}:${keySecret}`)}`;

  const apiRes = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: authHeader },
    body: JSON.stringify({
      amount: Math.round(amount),
      currency: String(currency).toUpperCase(),
      receipt: sanitizedReceipt,
      notes: {
        ...notes,
        productId: resolvedProductId,
        credits: String(credits),
        ...(session?.userId ? { userId: session.userId } : {}),
      },
    }),
  });

  const order = (await apiRes.json().catch(() => ({}))) as Record<string, any>;
  if (!apiRes.ok || !order?.id) {
    return jsonResponse(
      { error: order?.error?.description || order?.message || `Razorpay API returned HTTP ${apiRes.status}` },
      apiRes.status || 500,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  let paymentOrderId: string | undefined;
  const sql = getSql(env);
  if (sql && session?.userId) {
    paymentOrderId = generateId("ord");
    await sql(
      `INSERT INTO "PaymentOrder" ("id", "userId", "razorpayOrderId", "amount", "currency", "status", "purpose", "productId", "credits", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, 'CREATED', 'INTERVIEW_CREDIT', $6, $7, NOW(), NOW())
       ON CONFLICT ("razorpayOrderId") DO NOTHING`,
      [paymentOrderId, session.userId, order.id, Number(order.amount), String(order.currency || "INR"), resolvedProductId, credits]
    ).catch(() => {});
  }

  return jsonResponse(
    {
      success: true,
      order_id: order.id,
      orderId: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      key_id: keyId,
      keyId,
      paymentOrderId,
      productId: resolvedProductId,
      credits,
      receipt: order.receipt || undefined,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleVerifyPaymentEdgePost(
  req: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext,
  opts: { requireAuth?: boolean } = {}
): Promise<Response> {
  const session = ctx ? await verifyEdgeSession(req, env, ctx) : null;
  if (opts.requireAuth && !session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const order_id = String(body.razorpay_order_id || body.orderId || body.order_id || "");
  const payment_id = String(body.razorpay_payment_id || body.paymentId || body.payment_id || "");
  const signature = String(body.razorpay_signature || body.signature || "");

  if (!order_id || !payment_id || !signature) {
    return jsonResponse(
      { error: "Missing required payment verification fields (order_id, payment_id, signature).", success: false },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const secret = (getEnvVar(env, "RAZORPAY_KEY_SECRET") || "").trim();
  if (!secret) {
    return jsonResponse({ error: "Razorpay secret not configured", success: false }, 500, PRIVATE_NO_STORE_HEADERS);
  }

  const expected = await hmacSha256Hex(secret, `${order_id}|${payment_id}`);
  if (!constantTimeEqualHex(expected, signature)) {
    return jsonResponse({ error: "Invalid payment signature. Verification failed.", success: false }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql || !session?.userId) {
    return jsonResponse(
      { success: true, message: "Payment signature verified successfully.", order_id, payment_id },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  // Cross-isolate atomic payment verification & idempotent credit minting
  const existingOrders = (await sql(
    `SELECT * FROM "PaymentOrder" WHERE "razorpayOrderId" = $1 LIMIT 1`,
    [order_id]
  )) as any[];
  let order = existingOrders[0] as Record<string, any> | undefined;

  if (!order) {
    const newId = generateId("ord");
    const inserted = (await sql(
      `INSERT INTO "PaymentOrder" ("id", "userId", "razorpayOrderId", "amount", "currency", "status", "purpose", "productId", "credits", "razorpayPaymentId", "paidAt", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, 10000, 'INR', 'PAID', 'INTERVIEW_CREDIT', 'single', 1, $4, NOW(), NOW(), NOW())
       ON CONFLICT ("razorpayOrderId") DO NOTHING
       RETURNING *`,
      [newId, session.userId, order_id, payment_id]
    )) as any[];
    const createdOrder = inserted[0] as Record<string, any> | undefined;
    if (createdOrder) {
      await sql.transaction([
        sql(
          `INSERT INTO "InterviewEntitlement" ("id", "userId", "source", "status", "paymentOrderId", "razorpayPaymentId", "createdAt")
           VALUES ($1, $2, 'PURCHASE', 'AVAILABLE', $3, $4, NOW())`,
          [generateId("ent"), session.userId, createdOrder.id, payment_id]
        ),
        sql(
          `INSERT INTO "InterviewEntitlementEvent" ("id", "userId", "eventType", "source", "quantity", "idempotencyKey", "details")
           VALUES ($1, $2, 'GRANTED', 'PURCHASE', 1, $3, $4)
           ON CONFLICT ("idempotencyKey") DO NOTHING`,
          [generateId("evt"), session.userId, `purchase_${createdOrder.id}`, JSON.stringify({ razorpayPaymentId: payment_id, credits: 1 })]
        ),
      ]);
      return jsonResponse(
        {
          success: true,
          message: "Payment verified successfully. 1 interview credit has been added to your account.",
          granted: true,
          creditsGranted: 1,
          order: createdOrder,
        },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    const retryRows = (await sql(`SELECT * FROM "PaymentOrder" WHERE "razorpayOrderId" = $1 LIMIT 1`, [order_id])) as any[];
    order = retryRows[0];
  }

  if (!order) {
    return jsonResponse({ error: "Payment order record unavailable.", success: false }, 500, PRIVATE_NO_STORE_HEADERS);
  }

  if (order.userId !== session.userId) {
    return jsonResponse({ error: "Order does not belong to the authenticated user.", success: false }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  // Atomic claim: only ONE concurrent isolate can transition status -> PAID
  const claimedRows = (await sql(
    `UPDATE "PaymentOrder"
     SET "status" = 'PAID', "razorpayPaymentId" = $2, "paidAt" = NOW(), "updatedAt" = NOW()
     WHERE "id" = $1 AND "status" <> 'PAID'
     RETURNING *`,
    [order.id, payment_id]
  )) as any[];

  if (claimedRows.length === 0) {
    const existingEnts = (await sql(
      `SELECT "id" FROM "InterviewEntitlement" WHERE "paymentOrderId" = $1`,
      [order.id]
    )) as any[];
    const count = existingEnts.length || Number(order.credits || 1);
    return jsonResponse(
      {
        success: true,
        message: `Payment verified successfully. ${count} interview credit${count > 1 ? "s have" : " has"} been added to your account.`,
        granted: false,
        creditsGranted: count,
        order,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const paidOrder = claimedRows[0];
  const creditsToGrant = Number(paidOrder.credits) || (Number(paidOrder.amount) === 30000 ? 4 : 1);
  const mintTx: any[] = [];
  for (let i = 0; i < creditsToGrant; i++) {
    mintTx.push(
      sql(
        `INSERT INTO "InterviewEntitlement" ("id", "userId", "source", "status", "paymentOrderId", "razorpayPaymentId", "createdAt")
         VALUES ($1, $2, 'PURCHASE', 'AVAILABLE', $3, $4, NOW())`,
        [generateId("ent"), session.userId, paidOrder.id, payment_id]
      )
    );
  }
  mintTx.push(
    sql(
      `INSERT INTO "InterviewEntitlementEvent" ("id", "userId", "eventType", "source", "quantity", "idempotencyKey", "details")
       VALUES ($1, $2, 'GRANTED', 'PURCHASE', $3, $4, $5)
       ON CONFLICT ("idempotencyKey") DO NOTHING`,
      [
        generateId("evt"),
        session.userId,
        creditsToGrant,
        `purchase_${paidOrder.id}`,
        JSON.stringify({ razorpayPaymentId: payment_id, productId: paidOrder.productId, credits: creditsToGrant }),
      ]
    )
  );
  await sql.transaction(mintTx);
  await recordEdgeServerMilestone(sql, "purchase", ctx);

  return jsonResponse(
    {
      success: true,
      message: `Payment verified successfully. ${creditsToGrant} interview credit${creditsToGrant > 1 ? "s have" : " has"} been added to your account.`,
      granted: true,
      creditsGranted: creditsToGrant,
      order: {
        id: paidOrder.id,
        amount: paidOrder.amount,
        currency: paidOrder.currency,
        status: paidOrder.status,
        productId: paidOrder.productId,
        credits: paidOrder.credits,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

const EDGE_ONE_TIME_PRODUCTS = {
  single: {
    id: "single",
    name: "Single Interview",
    priceInr: 100,
    pricePaise: 10000,
    credits: 1,
    effectivePricePerInterviewInr: 100,
    savingsInr: 0,
    description: "1 full-length adaptive AI interview session with instant diagnostic scorecard.",
  },
  pack: {
    id: "pack",
    name: "Interview Pack",
    priceInr: 300,
    pricePaise: 30000,
    credits: 4,
    effectivePricePerInterviewInr: 75,
    savingsInr: 100,
    badge: "Save \u20B9100",
    description: "4 full-length adaptive AI interview sessions (\u20B975/interview). No expiration.",
  },
} as const;

export async function handleBillingEntitlementsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) {
    return jsonResponse({ error: "Database service unavailable" }, 503, PRIVATE_NO_STORE_HEADERS);
  }

  const secret = (
    getEnvVar(env, "AUTH_SECRET") ||
    getEnvVar(env, "JWT_SECRET") ||
    "fallback_veyra_device_security_key_32_characters_minimum"
  ).trim();

  const rawHeaderToken =
    getCookie(req, "veyra_device_id") ||
    getCookie(req, "veyra_inst_id") ||
    req.headers.get("x-veyra-device-id") ||
    req.headers.get("x-veyra-installation-id") ||
    "";

  let installationId = "";
  let signedDeviceToken = "";
  const trimmed = rawHeaderToken.trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx > 0) {
    const rawId = trimmed.slice(0, dotIdx);
    const sig = trimmed.slice(dotIdx + 1);
    if (rawId.startsWith("inst_") && rawId.length >= 16) {
      const expectedSig = (await hmacSha256Hex(secret, rawId)).slice(0, 32);
      if (sig.length === expectedSig.length && constantTimeEqualHex(sig, expectedSig)) {
        installationId = rawId;
        signedDeviceToken = trimmed;
      }
    }
  } else if (trimmed.startsWith("inst_") && trimmed.length >= 16 && !trimmed.includes(".")) {
    installationId = trimmed;
    const sig = (await hmacSha256Hex(secret, installationId)).slice(0, 32);
    signedDeviceToken = `${installationId}.${sig}`;
  }

  if (!installationId) {
    const rnd = new Uint8Array(18);
    crypto.getRandomValues(rnd);
    const hex = Array.from(rnd, (b) => b.toString(16).padStart(2, "0")).join("");
    installationId = `inst_${hex}`;
    const sig = (await hmacSha256Hex(secret, installationId)).slice(0, 32);
    signedDeviceToken = `${installationId}.${sig}`;
  }

  const [userRows, subRows, grantRows, entRows, interviewRows, devRows] = await Promise.all([
    sql(`SELECT "id", "email", "trustState", "role" FROM "User" WHERE "id" = $1 LIMIT 1`, [session.userId]).catch(() => []),
    sql(
      `SELECT "plan", "interval", "status", "interviewsIncluded", "interviewsUsed", "currentPeriodEnd", "cancelAtPeriodEnd"
       FROM "Subscription"
       WHERE "userId" = $1 AND "status" = 'ACTIVE' AND "currentPeriodEnd" > NOW()
       ORDER BY "createdAt" DESC
       LIMIT 1`,
      [session.userId]
    ).catch(() => []),
    sql(
      `SELECT "id", "status", "expiresAt", "monthlyFairUseCap", "totalInterviewsUsed"
       FROM "FoundingAccessGrant"
       WHERE "userId" = $1 AND "status" = 'ACTIVE' AND "expiresAt" > NOW()
       LIMIT 1`,
      [session.userId]
    ).catch(() => []),
    sql(
      `SELECT "source", "status", COUNT(*)::int AS cnt
       FROM "InterviewEntitlement"
       WHERE "userId" = $1
       GROUP BY "source", "status"`,
      [session.userId]
    ).catch(() => []),
    sql(
      `SELECT "id", "status", "createdAt"
       FROM "Interview"
       WHERE "userId" = $1
       ORDER BY "createdAt" DESC
       LIMIT 40`,
      [session.userId]
    ).catch(() => []),
    sql(
      `SELECT "hasConsumedTrial" FROM "DeviceInstance" WHERE "installationId" = $1 LIMIT 1`,
      [installationId]
    ).catch(() => []),
  ]);

  const user = (userRows[0] || {}) as Record<string, any>;
  const founderEmail = (getEnvVar(env, "FOUNDER_ADMIN_EMAIL") || "dilip.madagari@gmail.com").trim().toLowerCase();
  const userEmailNorm = String(user.email || session.email || "").trim().toLowerCase();
  const userRole = user.role || session.role;
  const isLeadershipDemo =
    isFounderEmail(userEmailNorm) ||
    userEmailNorm === founderEmail ||
    (isFounderEmail(userEmailNorm) && userRole === "ADMIN");

  const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
  const activeStatuses = new Set(["IN_PROGRESS", "SCHEDULED", "READY", "WAITING_FOR_INPUT", "PROCESSING_INPUT"]);
  const activeInterview = (interviewRows as Record<string, any>[]).find(
    (iv) => activeStatuses.has(iv.status) && new Date(iv.createdAt).getTime() >= dayAgoMs
  );

  let accessStatus: Record<string, any>;

  if (isLeadershipDemo) {
    accessStatus = {
      statusCode: "FOUNDER_UNLIMITED",
      canStartInterview: true,
      accessType: "FOUNDER_UNLIMITED",
      freeRemaining: 9999,
      referralRemaining: 0,
      paidRemaining: 9999,
      subscriptionRemaining: 9999,
      totalRemaining: 9999,
      freeConsumed: 0,
      paidConsumed: 0,
      subscriptionConsumed: 0,
      headline: "Founder & Leadership Unrestricted Access",
      subtext: "Unlimited adaptive AI interviews and full executive diagnostics active.",
      ctaLabel: "Start Interview",
      ctaAction: "START_FREE",
      isDeviceLimit: false,
      deviceTrialAlreadyUsed: false,
      activeSubscription: null,
      activeInterviewId: activeInterview?.id || null,
      pricePaise: 10000,
      priceInr: 100,
      currency: "INR",
    };
  } else {
    let freeTrialRemaining = 0;
    let freeTrialReserved = 0;
    let freeTrialConsumed = 0;
    let referralRemaining = 0;
    let referralConsumed = 0;
    let promoRemaining = 0;
    let promoConsumed = 0;
    let paidRemaining = 0;
    let paidConsumed = 0;
    let demoRemaining = 0;
    let demoConsumed = 0;

    for (const row of entRows as Record<string, any>[]) {
      const cnt = Number(row.cnt || 0);
      if (row.source === "FREE") {
        if (row.status === "AVAILABLE") freeTrialRemaining += cnt;
        else if (row.status === "CONSUMED") freeTrialConsumed += cnt;
        else if (row.status === "RESERVED") freeTrialReserved += cnt;
      } else if (row.source === "REFERRAL") {
        if (row.status === "AVAILABLE") referralRemaining += cnt;
        else if (row.status === "CONSUMED") referralConsumed += cnt;
      } else if (row.source === "PROMO") {
        if (row.status === "AVAILABLE") promoRemaining += cnt;
        else if (row.status === "CONSUMED") promoConsumed += cnt;
      } else if (row.source === "PURCHASE") {
        if (row.status === "AVAILABLE") paidRemaining += cnt;
        else if (row.status === "CONSUMED") paidConsumed += cnt;
      } else if (row.source === "LIFETIME_DEMO_GRANT" || row.source === "DEMO_GRANT") {
        if (row.status === "AVAILABLE") demoRemaining += cnt;
        else if (row.status === "CONSUMED") demoConsumed += cnt;
      }
    }

    const completedCount = (interviewRows as Record<string, any>[]).filter((iv) => iv.status === "COMPLETED").length;
    const hasAccountUsedFreeTrial = freeTrialConsumed > 0 || completedCount > 0 || freeTrialReserved > 0;
    if (hasAccountUsedFreeTrial) {
      freeTrialRemaining = 0;
    }

    const activeSub = (subRows as Record<string, any>[])[0] || null;
    const subIncluded = activeSub ? Number(activeSub.interviewsIncluded || 0) : 0;
    const subUsed = activeSub ? Number(activeSub.interviewsUsed || 0) : 0;
    const subscriptionRemaining = activeSub ? Math.max(0, subIncluded - subUsed) : 0;
    const subscriptionConsumed = subUsed;
    const activeSubscriptionData = activeSub
      ? {
          plan: activeSub.plan,
          interval: activeSub.interval,
          status: activeSub.status,
          interviewsIncluded: subIncluded,
          interviewsUsed: subUsed,
          interviewsRemaining: subscriptionRemaining,
          currentPeriodEnd: new Date(activeSub.currentPeriodEnd).toISOString(),
          cancelAtPeriodEnd: Boolean(activeSub.cancelAtPeriodEnd),
        }
      : null;

    const freeRemaining = freeTrialRemaining + referralRemaining + promoRemaining;
    const freeConsumed = freeTrialConsumed + referralConsumed + promoConsumed;
    const totalRemaining = freeRemaining + paidRemaining + subscriptionRemaining + demoRemaining;
    const devConsumed = Boolean((devRows[0] as any)?.hasConsumedTrial);
    const deviceTrialAlreadyUsed =
      devConsumed && (hasAccountUsedFreeTrial || (freeTrialRemaining === 0 && referralRemaining === 0 && paidRemaining === 0 && demoRemaining === 0));

    const grant = (grantRows as Record<string, any>[])[0] || null;
    const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const used30d = (interviewRows as Record<string, any>[]).filter(
      (iv) => new Date(iv.createdAt).getTime() >= thirtyDaysAgoMs
    ).length;

    if (subscriptionRemaining > 0 && activeSubscriptionData) {
      accessStatus = {
        statusCode: "ACTIVE_SUBSCRIPTION",
        canStartInterview: true,
        accessType: "SUBSCRIPTION",
        freeRemaining,
        paidRemaining,
        subscriptionRemaining,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: "Active Subscription Allowance Available",
        subtext: `You have ${subscriptionRemaining} of ${subIncluded} interviews remaining under your ${activeSub.plan} plan.`,
        ctaLabel: `Start Interview (${subscriptionRemaining} Left)`,
        ctaAction: "START_SUBSCRIPTION",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: activeSubscriptionData,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else if (grant) {
      const cap = Number(grant.monthlyFairUseCap || 20);
      const rem30d = Math.max(0, cap - used30d);
      if (rem30d > 0) {
        accessStatus = {
          statusCode: "ACTIVE_SUBSCRIPTION",
          canStartInterview: true,
          accessType: "SUBSCRIPTION",
          freeRemaining,
          paidRemaining,
          subscriptionRemaining: rem30d,
          totalRemaining: rem30d + paidRemaining,
          freeConsumed,
          paidConsumed,
          subscriptionConsumed: used30d,
          headline: "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
          subtext: `${rem30d} of ${cap} fair-use interviews remaining this 30-day cycle • No card required & zero auto-renewal.`,
          ctaLabel: `Start Founding Access Interview (${rem30d} Left This Cycle)`,
          ctaAction: "START_SUBSCRIPTION",
          isDeviceLimit: false,
          deviceTrialAlreadyUsed: false,
          activeSubscription: {
            plan: "FOUNDING_ACCESS_8M",
            interval: "8_months_free",
            status: "ACTIVE",
            interviewsIncluded: cap,
            interviewsUsed: used30d,
            interviewsRemaining: rem30d,
            currentPeriodEnd: new Date(grant.expiresAt).toISOString(),
            cancelAtPeriodEnd: true,
          },
          activeInterviewId: activeInterview?.id || null,
          pricePaise: 10000,
          priceInr: 100,
          currency: "INR",
        };
      } else {
        accessStatus = {
          statusCode: "FREE_TRIAL_EXHAUSTED",
          canStartInterview: false,
          accessType: "NONE",
          freeRemaining: 0,
          paidRemaining: 0,
          subscriptionRemaining: 0,
          totalRemaining: 0,
          freeConsumed,
          paidConsumed,
          subscriptionConsumed: used30d,
          headline: "Monthly Fair-Use Cap Reached (VEYRAI FOUNDING ACCESS)",
          subtext: `You have completed ${used30d} of ${cap} interviews in this 30-day Founding Access cycle.`,
          ctaLabel: "Fair-Use Cap Reached",
          ctaAction: "UNLOCK_INTERVIEW",
          isDeviceLimit: false,
          deviceTrialAlreadyUsed: false,
          activeSubscription: {
            plan: "FOUNDING_ACCESS_8M",
            interval: "8_months_free",
            status: "CAP_REACHED",
            interviewsIncluded: cap,
            interviewsUsed: used30d,
            interviewsRemaining: 0,
            currentPeriodEnd: new Date(grant.expiresAt).toISOString(),
            cancelAtPeriodEnd: true,
          },
          activeInterviewId: activeInterview?.id || null,
          pricePaise: 10000,
          priceInr: 100,
          currency: "INR",
        };
      }
    } else if (demoRemaining > 0) {
      accessStatus = {
        statusCode: "DEMO_CREDITS_AVAILABLE",
        canStartInterview: true,
        accessType: "PURCHASE",
        isDemoAccount: true,
        demoRemaining,
        freeRemaining,
        referralRemaining,
        paidRemaining: paidRemaining + demoRemaining,
        subscriptionRemaining: 0,
        totalRemaining,
        freeConsumed,
        paidConsumed: paidConsumed + demoConsumed,
        subscriptionConsumed,
        headline: `Lifetime Demo Account (${demoRemaining} Session${demoRemaining > 1 ? "s" : ""} Available)`,
        subtext: "Platform demonstration privileges active with full AI evaluation and rubrics.",
        ctaLabel: `Start Demo Interview (${demoRemaining} Left)`,
        ctaAction: "START_PAID",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else if (paidRemaining > 0) {
      accessStatus = {
        statusCode: "PURCHASED_CREDITS_AVAILABLE",
        canStartInterview: true,
        accessType: "PURCHASE",
        freeRemaining,
        referralRemaining,
        paidRemaining,
        subscriptionRemaining: 0,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: `${paidRemaining} Interview Credit${paidRemaining > 1 ? "s" : ""} Available`,
        subtext: "You can start your full-length adaptive interview with your purchased credits.",
        ctaLabel: `Start Interview (${paidRemaining} Available)`,
        ctaAction: "START_PAID",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else if (referralRemaining > 0) {
      accessStatus = {
        statusCode: "REFERRAL_CREDITS_AVAILABLE",
        canStartInterview: true,
        accessType: "FREE",
        freeRemaining,
        referralRemaining,
        paidRemaining,
        subscriptionRemaining: 0,
        totalRemaining,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: `${referralRemaining} Free Referral Interview${referralRemaining > 1 ? "s" : ""} Available`,
        subtext: "Complimentary mock interview session earned through the Veyrai Refer & Earn program.",
        ctaLabel: referralRemaining === 1 ? "Start 1 Free Interview" : `Start Interview (${referralRemaining} Available)`,
        ctaAction: "START_FREE",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        activeInterviewId: activeInterview?.id || null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else if (activeInterview) {
      const isScheduled = activeInterview.status === "SCHEDULED";
      accessStatus = {
        statusCode: "INTERVIEW_IN_PROGRESS",
        canStartInterview: true,
        accessType: "RESUME",
        freeRemaining: Math.max(1, freeRemaining),
        paidRemaining,
        subscriptionRemaining,
        totalRemaining: Math.max(1, totalRemaining),
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: isScheduled ? "Interview Session Ready" : "Interview Session in Progress",
        subtext: isScheduled
          ? "You have a scheduled interview session ready to launch. You can enter now without using additional credits."
          : "You have an active interview session in progress. You can resume it now.",
        ctaLabel: isScheduled ? "Enter Interview Room" : "Resume Active Interview",
        ctaAction: "RESUME",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeInterviewId: activeInterview.id,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else if (deviceTrialAlreadyUsed) {
      accessStatus = {
        statusCode: "DEVICE_TRIAL_ALREADY_USED",
        canStartInterview: false,
        accessType: "NONE",
        freeRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed,
        paidConsumed,
        subscriptionConsumed,
        headline: "Free interview limit reached",
        subtext: "You've already used your free interview. You can purchase additional interview credits or choose a subscription to continue.",
        supportingText: "You've reached the free-trial limit on this device.",
        ctaLabel: "Unlock Interview",
        ctaAction: "UNLOCK_INTERVIEW",
        isDeviceLimit: true,
        deviceTrialAlreadyUsed: true,
        deviceTrialMessage: "You've reached the free-trial limit on this account.",
        activeSubscription: null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else if (hasAccountUsedFreeTrial) {
      accessStatus = {
        statusCode: "FREE_TRIAL_EXHAUSTED",
        canStartInterview: false,
        accessType: "NONE",
        freeRemaining: 0,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 0,
        freeConsumed: Math.max(1, freeConsumed),
        paidConsumed,
        subscriptionConsumed,
        headline: "Free interview limit reached",
        subtext: "You've already used your free interview. You can purchase additional interview credits or choose a subscription to continue.",
        ctaLabel: "Unlock Interview",
        ctaAction: "UNLOCK_INTERVIEW",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    } else {
      accessStatus = {
        statusCode: "FREE_TRIAL_AVAILABLE",
        canStartInterview: true,
        accessType: "FREE",
        freeRemaining: 1,
        paidRemaining: 0,
        subscriptionRemaining: 0,
        totalRemaining: 1,
        freeConsumed: 0,
        paidConsumed: 0,
        subscriptionConsumed: 0,
        headline: "1 free interview available",
        subtext: "1 Free Lifetime Calibration Session Available (100% Free • No Credit Card Required)",
        ctaLabel: "Start 1 Free Interview",
        ctaAction: "START_FREE",
        isDeviceLimit: false,
        deviceTrialAlreadyUsed: false,
        activeSubscription: null,
        pricePaise: 10000,
        priceInr: 100,
        currency: "INR",
      };
    }
  }

  const secureFlag = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  const headers = new Headers(PRIVATE_NO_STORE_HEADERS);
  headers.set("Content-Type", "application/json");
  headers.append(
    "Set-Cookie",
    `veyra_device_id=${signedDeviceToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secureFlag}`
  );
  headers.append(
    "Set-Cookie",
    `veyra_inst_id=${installationId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secureFlag}`
  );

  return new Response(
    JSON.stringify({
      success: true,
      accessStatus,
      freeRemaining: accessStatus.freeRemaining,
      referralRemaining: accessStatus.referralRemaining ?? 0,
      paidRemaining: accessStatus.paidRemaining,
      subscriptionRemaining: accessStatus.subscriptionRemaining,
      totalRemaining: accessStatus.totalRemaining,
      freeConsumed: accessStatus.freeConsumed,
      paidConsumed: accessStatus.paidConsumed,
      subscriptionConsumed: accessStatus.subscriptionConsumed,
      requiresPayment: !accessStatus.canStartInterview,
      deviceTrialAlreadyUsed: accessStatus.deviceTrialAlreadyUsed,
      deviceTrialMessage: accessStatus.deviceTrialMessage,
      isDemoAccount: accessStatus.isDemoAccount,
      demoRemaining: accessStatus.demoRemaining,
      activeSubscription: accessStatus.activeSubscription,
      statusCode: accessStatus.statusCode,
      canStartInterview: accessStatus.canStartInterview,
      accessType: accessStatus.accessType,
      headline: accessStatus.headline,
      subtext: accessStatus.subtext,
      supportingText: accessStatus.supportingText,
      ctaLabel: accessStatus.ctaLabel,
      ctaAction: accessStatus.ctaAction,
      isDeviceLimit: accessStatus.isDeviceLimit,
      activeInterviewId: accessStatus.activeInterviewId ?? null,
      oneTimeProducts: EDGE_ONE_TIME_PRODUCTS,
      pricePaise: 10000,
      priceInr: 100,
      currency: "INR",
    }),
    { status: 200, headers }
  );
}

/**
 * Process BOTH invalid and verified Razorpay webhooks completely at the Edge (<3ms CPU),
 * with cross-isolate atomic deduplication on PaymentWebhookEvent("eventId").
 */
export async function handleRazorpayWebhookEdgePost(
  req: Request,
  env: EdgeEnv,
  sqlOverride?: any
): Promise<Response> {
  const signature = req.headers.get("x-razorpay-signature")?.trim();
  if (!signature) {
    return jsonResponse({ error: "Missing x-razorpay-signature header" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const rawBody = await req.text().catch(() => "");
  if (!rawBody) {
    return jsonResponse({ error: "Missing webhook payload" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const secret = (getEnvVar(env, "RAZORPAY_WEBHOOK_SECRET") || "").trim();
  if (!secret) {
    return jsonResponse({ error: "Webhook secret not configured" }, 500, PRIVATE_NO_STORE_HEADERS);
  }

  const expected = await hmacSha256Hex(secret, rawBody);
  if (!constantTimeEqualHex(expected, signature)) {
    return jsonResponse({ error: "Invalid webhook signature." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Invalid webhook JSON payload." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const eventType = String(payload?.event || "unknown");
  const eventId = String(payload?.event_id || payload?.id || `evt_${await hmacSha256Hex(secret, rawBody)}`.slice(0, 48));

  const sql = sqlOverride || getSql(env);
  if (!sql) {
    return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  }

  // Atomic cross-isolate claim on PaymentWebhookEvent
  const claimedEvent = (await sql(
    `INSERT INTO "PaymentWebhookEvent" ("id", "eventId", "eventType", "processedAt", "createdAt")
     VALUES ($1, $2, $3, NOW(), NOW())
     ON CONFLICT ("eventId") DO NOTHING
     RETURNING "id"`,
    [generateId("whevt"), eventId, eventType]
  )) as any[];

  if (claimedEvent.length === 0) {
    return jsonResponse(
      { success: true, message: "Webhook processed successfully", duplicate: true, eventId, eventType },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const paymentEntity = payload?.payload?.payment?.entity;
  const orderEntity = payload?.payload?.order?.entity;
  const refundEntity = payload?.payload?.refund?.entity;
  const subEntity = payload?.payload?.subscription?.entity;

  if (eventType === "payment.authorized") {
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id;
    if (orderId) {
      // Authorized funds are NOT captured yet: mark AUTHORIZED only and NEVER grant credits or revenue
      await sql(
        `UPDATE "PaymentOrder"
         SET "status" = 'AUTHORIZED', "razorpayPaymentId" = COALESCE("razorpayPaymentId", $2), "updatedAt" = NOW()
         WHERE "razorpayOrderId" = $1 AND "status" IN ('CREATED', 'PENDING')`,
        [orderId, paymentId || null]
      ).catch(() => {});
    }
  } else if (eventType === "payment.captured" || eventType === "order.paid") {
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id;
    if (orderId && paymentId) {
      const existingOrderRows = (await sql(
        `SELECT * FROM "PaymentOrder" WHERE "razorpayOrderId" = $1 LIMIT 1`,
        [orderId]
      )) as any[];
      const targetOrder = existingOrderRows[0];
      if (targetOrder) {
        const payAmt = paymentEntity?.amount !== undefined ? Number(paymentEntity.amount) : Number(targetOrder.amount);
        const payCurrency = String(paymentEntity?.currency || targetOrder.currency || "INR").toUpperCase();
        const orderCurrency = String(targetOrder.currency || "INR").toUpperCase();
        if (payAmt !== Number(targetOrder.amount) || payCurrency !== orderCurrency) {
          await sql(
            `INSERT INTO "AuditEvent" ("id", "userId", "action", "details")
             VALUES ($1, $2, 'RAZORPAY_AMOUNT_OR_CURRENCY_MISMATCH', $3)`,
            [
              generateId("aud"),
              targetOrder.userId,
              JSON.stringify({
                orderId,
                paymentId,
                expectedAmount: targetOrder.amount,
                receivedAmount: payAmt,
                expectedCurrency: orderCurrency,
                receivedCurrency: payCurrency,
              }),
            ]
          ).catch(() => {});
          return jsonResponse(
            { success: false, error: "Payment amount or currency mismatch rejected." },
            400,
            PRIVATE_NO_STORE_HEADERS
          );
        }

        const paidRows = (await sql(
          `UPDATE "PaymentOrder"
           SET "status" = 'PAID', "razorpayPaymentId" = $2, "paidAt" = COALESCE("paidAt", NOW()), "updatedAt" = NOW()
           WHERE "razorpayOrderId" = $1 AND "status" IN ('CREATED', 'PENDING', 'AUTHORIZED', 'FAILED')
           RETURNING *`,
          [orderId, paymentId]
        )) as any[];
        const order = paidRows[0];
        if (order) {
          const existingEnts = (await sql(
            `SELECT COUNT(*)::int AS cnt FROM "InterviewEntitlement" WHERE "paymentOrderId" = $1`,
            [order.id]
          )) as any[];
          const remaining = Math.max(
            0,
            (Number(order.credits) || (Number(order.amount) === 30000 ? 4 : 1)) - Number(existingEnts[0]?.cnt || 0)
          );
          if (remaining > 0) {
            const tx: any[] = [];
            for (let i = 0; i < remaining; i++) {
              tx.push(
                sql(
                  `INSERT INTO "InterviewEntitlement" ("id", "userId", "source", "status", "paymentOrderId", "razorpayPaymentId", "createdAt")
                   VALUES ($1, $2, 'PURCHASE', 'AVAILABLE', $3, $4, NOW())`,
                  [generateId("ent"), order.userId, order.id, paymentId]
                )
              );
            }
            tx.push(
              sql(
                `INSERT INTO "InterviewEntitlementEvent" ("id", "userId", "eventType", "source", "quantity", "idempotencyKey", "details")
                 VALUES ($1, $2, 'GRANTED', 'PURCHASE', $3, $4, $5)
                 ON CONFLICT ("idempotencyKey") DO NOTHING`,
                [generateId("evt"), order.userId, remaining, `webhook_${order.id}`, JSON.stringify({ eventType, paymentId })]
              )
            );
            await sql.transaction(tx);
          }
          await recordEdgeServerMilestone(sql, "purchase");
        }
      }
    }
  } else if (eventType === "payment.failed") {
    const orderId = paymentEntity?.order_id;
    if (orderId) {
      await sql(
        `UPDATE "PaymentOrder" SET "status" = 'FAILED', "updatedAt" = NOW()
         WHERE "razorpayOrderId" = $1 AND "status" IN ('CREATED', 'PENDING', 'AUTHORIZED')`,
        [orderId]
      ).catch(() => {});
    }
  } else if (eventType === "refund.processed" || eventType === "refund.created" || eventType === "payment.refunded") {
    const paymentId = paymentEntity?.id || refundEntity?.payment_id;
    if (paymentId) {
      const orderRows = (await sql(
        `SELECT "id", "userId", "amount" FROM "PaymentOrder" WHERE "razorpayPaymentId" = $1 LIMIT 1`,
        [paymentId]
      )) as any[];
      const ord = orderRows[0];
      const refundedAmt = refundEntity?.amount !== undefined ? Number(refundEntity.amount) : ord ? Number(ord.amount) : 0;
      const isPartial = Boolean(ord && refundedAmt > 0 && refundedAmt < Number(ord.amount));
      if (isPartial) {
        await sql(
          `UPDATE "PaymentOrder" SET "status" = 'PARTIALLY_REFUNDED', "updatedAt" = NOW() WHERE "id" = $1 AND "status" = 'PAID'`,
          [ord.id]
        ).catch(() => {});
      } else {
        await sql.transaction([
          sql(
            `UPDATE "PaymentOrder" SET "status" = 'REFUNDED', "updatedAt" = NOW() WHERE "razorpayPaymentId" = $1`,
            [paymentId]
          ),
          sql(
            `UPDATE "InterviewEntitlement" SET "status" = 'REVOKED'
             WHERE "razorpayPaymentId" = $1 AND "status" = 'AVAILABLE'`,
            [paymentId]
          ),
        ]).catch(() => {});
      }
    }
  } else if (eventType === "subscription.activated" || eventType === "subscription.charged") {
    const notes = subEntity?.notes || paymentEntity?.notes || {};
    const userId = notes.userId;
    const planId = String(notes.planId || "starter").toLowerCase();
    const interval = notes.interval === "yearly" ? "yearly" : "monthly";
    if (userId) {
      const planTable: Record<string, { name: string; monthly: number; annual: number }> = {
        starter: { name: "STARTER", monthly: 8, annual: 96 },
        pro: { name: "PRO", monthly: 25, annual: 300 },
        premium: { name: "PREMIUM", monthly: 60, annual: 720 },
      };
      const cfg = planTable[planId] || planTable.starter;
      const included = interval === "yearly" ? cfg.annual : cfg.monthly;
      const periodEnd = new Date(Date.now() + (interval === "yearly" ? 365 : 30) * 86400_000).toISOString();
      const existingSubs = (await sql(
        `SELECT "id" FROM "Subscription" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
        [userId]
      )) as any[];
      if (existingSubs[0]) {
        await sql(
          `UPDATE "Subscription"
           SET "plan" = $2, "interval" = $3, "status" = 'ACTIVE', "interviewsIncluded" = $4, "interviewsUsed" = 0,
               "currentPeriodStart" = NOW(), "currentPeriodEnd" = $5::timestamptz, "cancelAtPeriodEnd" = false,
               "razorpaySubscriptionId" = $6, "razorpayPaymentId" = $7, "updatedAt" = NOW()
           WHERE "id" = $1`,
          [existingSubs[0].id, cfg.name, interval, included, periodEnd, subEntity?.id || null, paymentEntity?.id || null]
        );
      } else {
        await sql(
          `INSERT INTO "Subscription" ("id", "userId", "plan", "interval", "status", "interviewsIncluded", "interviewsUsed", "currentPeriodStart", "currentPeriodEnd", "cancelAtPeriodEnd", "razorpaySubscriptionId", "razorpayPaymentId", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, 'ACTIVE', $5, 0, NOW(), $6::timestamptz, false, $7, $8, NOW(), NOW())`,
          [generateId("sub"), userId, cfg.name, interval, included, periodEnd, subEntity?.id || null, paymentEntity?.id || null]
        );
      }
    }
  } else if (
    eventType === "subscription.cancelled" ||
    eventType === "subscription.halted" ||
    eventType === "subscription.completed" ||
    eventType === "subscription.expired" ||
    eventType === "subscription.pending" ||
    eventType === "subscription.paused"
  ) {
    if (subEntity?.id) {
      const nextSubStatus =
        eventType === "subscription.expired"
          ? "EXPIRED"
          : eventType === "subscription.pending"
            ? "PENDING"
            : eventType === "subscription.paused"
              ? "PAUSED"
              : "CANCELLED";
      const cancelAtEnd = eventType === "subscription.cancelled" || eventType === "subscription.completed";
      await sql(
        `UPDATE "Subscription" SET "status" = $2, "cancelAtPeriodEnd" = $3, "updatedAt" = NOW()
         WHERE "razorpaySubscriptionId" = $1`,
        [subEntity.id, nextSubStatus, cancelAtEnd]
      ).catch(() => {});
    }
  }

  return jsonResponse(
    { success: true, message: "Webhook processed successfully", duplicate: false, eventId, eventType },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}
