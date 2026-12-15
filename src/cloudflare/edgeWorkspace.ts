import { resolveOAuthOrigin } from "../lib/config/origin.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import { loadShellHtml } from "./edgeJobs.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  getSql,
  getEnvVar,
  hmacSha256Hex,
  constantTimeEqualHex,
  jsonResponse,
  generateId,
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

  if (pathname.startsWith("/admin") && session.role !== "ADMIN" && session.role !== "COFOUNDER") {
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

  const [ivRows, reportRows, planRows] = await sql.transaction([
    sql(
      `SELECT i.*, row_to_json(p.*) AS "project"
       FROM "Interview" i
       LEFT JOIN "Project" p ON p."id" = i."projectId"
       WHERE i."id" = $1
       LIMIT 1`,
      [interviewId]
    ),
    sql(`SELECT * FROM "InterviewReport" WHERE "interviewId" = $1 LIMIT 1`, [interviewId]),
    sql(`SELECT * FROM "TrainingPlan" WHERE "interviewId" = $1 ORDER BY "createdAt" ASC LIMIT 1`, [interviewId]),
  ]);

  const interview = ivRows[0] as Record<string, any> | undefined;
  if (!interview) {
    return jsonResponse({ error: "Interview not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const canAccess =
    session.role === "ADMIN" ||
    session.role === "COFOUNDER" ||
    interview.userId === session.userId ||
    (session.role === "EMPLOYER" && Boolean(session.orgId) && session.orgId === interview.orgId);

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
    const exRows = await sql(
      `SELECT * FROM "TrainingExercise" WHERE "trainingPlanId" = $1 ORDER BY "createdAt" ASC`,
      [trainingPlan.id]
    );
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

  return jsonResponse(
    {
      interview: enrichedInterview,
      report: reportRow
        ? {
            ...reportRow,
            ...evalMeta,
            projectEvaluation,
            integrityAudit,
            rubricScores,
            evidenceSufficiency,
            assessmentStatus,
          }
        : null,
      trainingPlan,
      viewerRole: session.role,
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
      `SELECT "id", "filename", "createdAt" FROM "Resume" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 20`,
      [session.userId]
    ),
    sql(`SELECT * FROM "Project" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 50`, [session.userId]),
  ]);

  return jsonResponse(
    {
      profile: profileRows[0] || {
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
  const experienceLevel = String(body.experienceLevel || "Mid-Level");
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

export async function handleCreateOrderEdgePost(req: Request, env: EdgeEnv): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const { amount, currency = "INR", receipt, notes = {} } = body;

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
      notes,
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

  return jsonResponse(
    {
      order_id: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      key_id: keyId,
      receipt: order.receipt || undefined,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleVerifyPaymentEdgePost(req: Request, env: EdgeEnv): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const order_id = String(body.razorpay_order_id || body.order_id || "");
  const payment_id = String(body.razorpay_payment_id || body.payment_id || "");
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

  return jsonResponse(
    { success: true, message: "Payment signature verified successfully.", order_id, payment_id },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}
