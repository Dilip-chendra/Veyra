import { isFounderEmail } from "../lib/auth/rbac.ts";
import {
  buildAssessmentReportViewModel,
  buildPublicReportReference,
  type DeltaSkillLinkageItem,
} from "../lib/reports/assessmentReportViewModel.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import { loadShellHtml } from "./edgeJobs.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getAssessmentsSql,
  getEnvVar,
  getSql,
  jsonResponse,
  sha256Hex,
} from "./edgeShared.ts";
import { canAccessEdgeInterviewStrict } from "./edgeTenant.ts";

const NOINDEX_HEADERS: Record<string, string> = {
  ...PRIVATE_NO_STORE_HEADERS,
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

interface ReportShareScope {
  grantType: "INTERVIEW_REPORT";
  interviewId: string;
  orgId: string | null;
  publicReportRef: string;
  discloseName: boolean;
  discloseScores: boolean;
  discloseCompetencies: boolean;
  discloseSummary: boolean;
  excludeTranscripts: true;
  excludeEmail: true;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== "string") return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildRandomShareToken(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `vrpt_${hex}`;
}

export async function handlePublicVerifyReportHtmlGet(
  _rawToken: string,
  req: Request,
  env: EdgeEnv
): Promise<Response | null> {
  const shellHtml = await loadShellHtml(env, req.url, "/_edge_shells/verify-report.html");
  if (!shellHtml) return null;
  return new Response(shellHtml, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...NOINDEX_HEADERS,
    },
  });
}

export async function handleInterviewReportShareGet(
  interviewId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const coreSql = getSql(env);
  const assSql = getAssessmentsSql(env);
  if (!coreSql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  if (!assSql) return jsonResponse({ error: "Assessments database unavailable", code: "ASSESSMENTS_UNAVAILABLE" }, 503, PRIVATE_NO_STORE_HEADERS);

  const ivRows = (await assSql(
    `SELECT "id", "userId", "orgId", "blueprint" FROM "Interview" WHERE "id" = $1 LIMIT 1`,
    [interviewId]
  )) as Array<Record<string, any>>;
  const interview = ivRows[0];
  if (!interview) {
    return jsonResponse({ error: "Interview not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const canAccess = await canAccessEdgeInterviewStrict(coreSql, session, {
    userId: String(interview.userId || ""),
    orgId: interview.orgId ? String(interview.orgId) : null,
    blueprint: interview.blueprint ? String(interview.blueprint) : null,
  });
  if (!canAccess) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const rows = (await assSql(
    `SELECT "id", "targetLabel", "scopeJson", "consentStatus", "expiresAt", "revokedAt",
            "lastAccessedAt", "accessCount", "createdAt"
     FROM "EvidenceSharingGrant"
     WHERE "candidateUserId" = $1
     ORDER BY "createdAt" DESC
     LIMIT 40`,
    [String(interview.userId || "")]
  ).catch(() => [])) as Array<Record<string, any>>;

  const grants = rows
    .map((r) => ({ row: r, scope: parseJsonSafe<Partial<ReportShareScope>>(r.scopeJson, {}) }))
    .filter(({ scope }) => scope.grantType === "INTERVIEW_REPORT" && scope.interviewId === interviewId)
    .map(({ row, scope }) => {
      const expired = row.expiresAt ? new Date(row.expiresAt).getTime() <= Date.now() : false;
      const effectiveStatus =
        row.consentStatus === "REVOKED" || row.revokedAt
          ? "REVOKED"
          : expired
          ? "EXPIRED"
          : "ACTIVE";
      return {
        id: String(row.id),
        targetLabel: String(row.targetLabel || "Shared Assessment Verification"),
        consentStatus: effectiveStatus,
        publicReportRef: scope.publicReportRef || buildPublicReportReference(interviewId),
        discloseName: scope.discloseName !== false,
        discloseScores: scope.discloseScores !== false,
        discloseCompetencies: scope.discloseCompetencies !== false,
        discloseSummary: scope.discloseSummary !== false,
        expiresAt: row.expiresAt,
        revokedAt: row.revokedAt,
        lastAccessedAt: row.lastAccessedAt,
        accessCount: Number(row.accessCount || 0),
        createdAt: row.createdAt,
      };
    });

  return jsonResponse({ grants }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleInterviewReportSharePost(
  interviewId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const assSql = getAssessmentsSql(env);
  if (!assSql) return jsonResponse({ error: "Assessments database unavailable", code: "ASSESSMENTS_UNAVAILABLE" }, 503, PRIVATE_NO_STORE_HEADERS);

  const [ivRows, rptRows] = await assSql.transaction([
    assSql(`SELECT "id", "userId", "orgId", "role" FROM "Interview" WHERE "id" = $1 LIMIT 1`, [interviewId]),
    assSql(`SELECT "id" FROM "InterviewReport" WHERE "interviewId" = $1 LIMIT 1`, [interviewId]),
  ]);

  const interview = ivRows[0] as Record<string, any> | undefined;
  if (!interview) {
    return jsonResponse({ error: "Interview not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const isFounder = isFounderEmail(session.email) && session.role === "ADMIN";
  const isOwner = String(interview.userId || "") === session.userId;
  if (!isOwner && !isFounder) {
    return jsonResponse(
      { error: "Only the assessed candidate can generate a shareable assessment verification link." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, any>;
  const expiresInDays = Math.min(365, Math.max(1, Number(body.expiresInDays) || 30));
  const expiresAtIso = new Date(Date.now() + expiresInDays * 86_400_000).toISOString();
  const reportId = (rptRows[0] as Record<string, any> | undefined)?.id || interviewId;
  const publicReportRef = buildPublicReportReference(String(reportId));

  const scope: ReportShareScope = {
    grantType: "INTERVIEW_REPORT",
    interviewId,
    orgId: interview.orgId ? String(interview.orgId) : null,
    publicReportRef,
    discloseName: body.discloseName !== false,
    discloseScores: body.discloseScores !== false,
    discloseCompetencies: body.discloseCompetencies !== false,
    discloseSummary: body.discloseSummary !== false,
    excludeTranscripts: true,
    excludeEmail: true,
  };

  const targetLabel = String(body.targetLabel || "Shared Assessment Verification")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, 120) || "Shared Assessment Verification";

  const grantId = generateId("vrptg");
  const rawToken = buildRandomShareToken();
  const tokenHash = await sha256Hex(rawToken);

  await assSql(
    `INSERT INTO "EvidenceSharingGrant"
     ("id", "candidateUserId", "orgId", "targetLabel", "grantTokenHash", "scopeJson", "consentStatus", "expiresAt")
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7::timestamptz)`,
    [
      grantId,
      String(interview.userId),
      interview.orgId ? String(interview.orgId) : null,
      targetLabel,
      tokenHash,
      JSON.stringify(scope),
      expiresAtIso,
    ]
  );

  const origin = (getEnvVar(env, "NEXT_PUBLIC_APP_URL") || getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(
    /\/$/,
    ""
  );

  return jsonResponse(
    {
      grantId,
      shareTokenOnce: rawToken,
      shareUrl: `${origin}/verify/report/${encodeURIComponent(rawToken)}`,
      publicReportRef,
      expiresAt: expiresAtIso,
      scope,
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleInterviewReportShareDelete(
  interviewId: string,
  grantId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const assSql = getAssessmentsSql(env);
  if (!assSql) return jsonResponse({ error: "Assessments database unavailable", code: "ASSESSMENTS_UNAVAILABLE" }, 503, PRIVATE_NO_STORE_HEADERS);

  const existing = (await assSql(
    `SELECT "id", "candidateUserId", "scopeJson" FROM "EvidenceSharingGrant" WHERE "id" = $1 LIMIT 1`,
    [grantId]
  )) as Array<Record<string, any>>;

  const grant = existing[0];
  if (!grant) {
    return jsonResponse({ error: "Sharing link not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const scope = parseJsonSafe<Partial<ReportShareScope>>(grant.scopeJson, {});
  if (scope.grantType !== "INTERVIEW_REPORT" || scope.interviewId !== interviewId) {
    return jsonResponse({ error: "Sharing link does not belong to this report" }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  const isFounder = isFounderEmail(session.email) && session.role === "ADMIN";
  if (String(grant.candidateUserId) !== session.userId && !isFounder) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const updated = (await assSql(
    `UPDATE "EvidenceSharingGrant"
     SET "consentStatus" = 'REVOKED', "revokedAt" = NOW(), "updatedAt" = NOW()
     WHERE "id" = $1
     RETURNING "id", "consentStatus", "revokedAt"`,
    [grantId]
  )) as Array<Record<string, any>>;

  return jsonResponse({ revoked: true, grant: updated[0] || { id: grantId, consentStatus: "REVOKED" } }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePublicReportSharedGet(
  rawToken: string,
  env: EdgeEnv
): Promise<Response> {
  const cleanTok = String(rawToken || "").trim();
  if (!cleanTok.startsWith("vrpt_") || cleanTok.length < 16 || cleanTok.length > 128) {
    return jsonResponse(
      {
        valid: false,
        status: "NOT_FOUND",
        error: "Invalid or unknown report verification link.",
      },
      404,
      NOINDEX_HEADERS
    );
  }

  const assSql = getAssessmentsSql(env);
  const coreSql = getSql(env);
  if (!assSql) return jsonResponse({ error: "Assessments database unavailable", code: "ASSESSMENTS_UNAVAILABLE" }, 503, NOINDEX_HEADERS);

  const tokenHash = await sha256Hex(cleanTok);
  const rows = (await assSql(
    `SELECT "id", "candidateUserId", "orgId", "targetLabel", "scopeJson", "consentStatus", "expiresAt", "revokedAt"
     FROM "EvidenceSharingGrant"
     WHERE "grantTokenHash" = $1
     LIMIT 1`,
    [tokenHash]
  )) as Array<Record<string, any>>;

  const grant = rows[0];
  if (!grant) {
    return jsonResponse(
      {
        valid: false,
        status: "NOT_FOUND",
        error: "Report verification link was not found.",
      },
      404,
      NOINDEX_HEADERS
    );
  }

  const scope = parseJsonSafe<Partial<ReportShareScope>>(grant.scopeJson, {});
  if (scope.grantType !== "INTERVIEW_REPORT" || !scope.interviewId) {
    return jsonResponse(
      {
        valid: false,
        status: "NOT_FOUND",
        error: "Report verification link was not found.",
      },
      404,
      NOINDEX_HEADERS
    );
  }

  if (grant.consentStatus === "REVOKED" || grant.revokedAt) {
    return jsonResponse(
      {
        valid: false,
        status: "REVOKED",
        code: "GRANT_REVOKED",
        revokedAt: grant.revokedAt,
        error: "This assessment report link has been revoked by the candidate.",
      },
      403,
      NOINDEX_HEADERS
    );
  }

  if (grant.consentStatus !== "ACTIVE" || (grant.expiresAt && new Date(grant.expiresAt).getTime() <= Date.now())) {
    return jsonResponse(
      {
        valid: false,
        status: "EXPIRED",
        code: "GRANT_EXPIRED",
        expiresAt: grant.expiresAt,
        error: "This assessment report verification link has expired.",
      },
      403,
      NOINDEX_HEADERS
    );
  }

  const interviewId = String(scope.interviewId);
  const [ivRows, rptRows] = await assSql.transaction([
    assSql(
      `SELECT "id", "userId", "orgId", "role", "title", "interviewType", "durationMinutes",
              "status", "blueprint", "createdAt", "completedAt"
       FROM "Interview" WHERE "id" = $1 LIMIT 1`,
      [interviewId]
    ),
    assSql(
      `SELECT "id", "interviewId", "overallSummary", "technicalEvidence", "gaps",
              "communicationObservations", "problemSolvingObservations", "projectDepthObservations",
              "behavioralObservations", "questionBreakdown", "recommendations", "methodology",
              "limitations", "createdAt"
       FROM "InterviewReport" WHERE "interviewId" = $1 LIMIT 1`,
      [interviewId]
    ),
  ]);

  const interviewRow = ivRows[0] as Record<string, any> | undefined;
  if (!interviewRow) {
    return jsonResponse(
      {
        valid: false,
        status: "NOT_FOUND",
        error: "Referenced assessment record is no longer available.",
      },
      404,
      NOINDEX_HEADERS
    );
  }
  const parsedBlueprint = parseJsonSafe<Record<string, any>>(interviewRow.blueprint, {});
  const interview: Record<string, any> = {
    ...interviewRow,
    integritySummary: parsedBlueprint.integritySummary ? JSON.stringify(parsedBlueprint.integritySummary) : null,
  };

  await assSql(
    `UPDATE "EvidenceSharingGrant" SET "accessCount" = "accessCount" + 1, "lastAccessedAt" = NOW() WHERE "id" = $1`,
    [grant.id]
  ).catch(() => null);

  let resolvedCandidateName = "Candidate";
  if (coreSql && scope.discloseName !== false) {
    const uRows = (await coreSql(
      `SELECT "name" FROM "User" WHERE "id" = $1 LIMIT 1`,
      [String(grant.candidateUserId || "")]
    ).catch(() => [])) as Array<Record<string, any>>;
    if (uRows[0]?.name) resolvedCandidateName = String(uRows[0].name);
  }

  const reportRow = (rptRows[0] as Record<string, any> | undefined) || null;
  let orgBrand: Record<string, any> | null = null;
  if (interview.orgId && coreSql) {
    const oRows = (await coreSql(
      `SELECT "name", "slug", "displayName", "logoUrl", "primaryColor", "secondaryColor",
              "enabledFeaturesJson", "partnerTier", "commercialModel"
       FROM "Organization" WHERE "id" = $1 LIMIT 1`,
      [interview.orgId]
    ).catch(() => [])) as Array<Record<string, any>>;
    if (oRows[0]) {
      orgBrand = {
        displayName: String(oRows[0].displayName || oRows[0].name),
        slug: String(oRows[0].slug),
        logoUrl: oRows[0].logoUrl ?? null,
        primaryColor: oRows[0].primaryColor || "#635BEE",
        secondaryColor: oRows[0].secondaryColor || "#B4A8FF",
        enabledFeaturesJson: oRows[0].enabledFeaturesJson ?? null,
        partnerTier: oRows[0].partnerTier ?? null,
        commercialModel: oRows[0].commercialModel ?? null,
      };
    }
  }

  let deltaLinkedSkills: DeltaSkillLinkageItem[] = [];
  const seRows = (await assSql(
    `SELECT sd."slug" AS "skillSlug", sd."displayName", se."isVerified", se."isSelfReported",
            se."humanReviewStatus", se."proficiencyAwarded", se."observedScore",
            csp."verificationStatus", csp."observedLevel", csp."independentScore"
     FROM "SkillEvidence" se
     JOIN "SkillDefinition" sd ON sd."id" = se."skillId"
     LEFT JOIN "CandidateSkillProfile" csp ON csp."userId" = se."userId" AND csp."skillId" = se."skillId"
     WHERE se."userId" = $1 AND se."sourceRecordId" = $2
     LIMIT 24`,
    [String(interview.userId || ""), interviewId]
  ).catch(() => [])) as Array<Record<string, any>>;

  const seen = new Set<string>();
  for (const row of seRows) {
    const slug = String(row.skillSlug || "");
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const hrStatus = String(row.humanReviewStatus || "NONE").toUpperCase();
    const verStatus = String(row.verificationStatus || "").toUpperCase();
    let relationState: DeltaSkillLinkageItem["relationState"] = "ASSESSMENT_OBSERVED";
    if (hrStatus === "PENDING" || hrStatus === "CHALLENGED" || verStatus === "HUMAN_REVIEW_REQUIRED") {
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

  const vm = buildAssessmentReportViewModel({
    interview,
    report: reportRow,
    candidateSummary: {
      name: scope.discloseName !== false ? resolvedCandidateName : "Veyrai Candidate",
      maskedEmail: null,
    },
    organizationBrand: orgBrand,
    deltaLinkedSkills,
    publicMode: true,
  });

  // Enforce candidate disclosure toggles strictly
  const sanitizedReport = {
    publicReportRef: vm.publicReportRef,
    candidateDisplayName: scope.discloseName !== false ? vm.candidateDisplayName : "Candidate Identity Withheld",
    roleTitle: vm.roleTitle,
    assessmentTypeLabel: vm.assessmentTypeLabel,
    assessedAtIso: vm.assessedAtIso,
    assessedAtFormatted: vm.assessedAtFormatted,
    durationMinutes: vm.durationMinutes,
    qualityState: vm.qualityState,
    statusBadgeLabel: vm.statusBadgeLabel,
    authenticityLabel: vm.authenticityLabel,
    hasVerifiedScore: scope.discloseScores !== false ? vm.hasVerifiedScore : false,
    overallScore: scope.discloseScores !== false ? vm.overallScore : null,
    overallScoreDisplay:
      scope.discloseScores !== false ? vm.overallScoreDisplay : "Withheld by Candidate",
    performanceBandLabel: scope.discloseScores !== false ? vm.performanceBandLabel : null,
    evidenceCoveragePct: scope.discloseScores !== false ? vm.evidenceCoveragePct : null,
    confidenceLabel: scope.discloseScores !== false ? vm.confidenceLabel : null,
    executiveSummary:
      scope.discloseSummary !== false
        ? vm.executiveSummary
        : "Executive narrative withheld per candidate privacy preferences.",
    competencies:
      scope.discloseCompetencies !== false
        ? vm.competencies.map((c) => ({
            id: c.id,
            name: c.name,
            status: c.status,
            isAssessed: c.isAssessed,
            score: scope.discloseScores !== false ? c.score : null,
            ratingOutOf5: scope.discloseScores !== false ? c.ratingOutOf5 : null,
            rationale: scope.discloseSummary !== false ? c.rationale : "",
          }))
        : [],
    strengths: scope.discloseSummary !== false ? vm.strengths : [],
    deltaIntegration: vm.deltaIntegration,
    branding: vm.branding,
    methodology: vm.methodology,
    limitations: vm.integrityAndLimitations.limitations,
    humanReviewRequired: vm.integrityAndLimitations.humanReviewRequired,
    disclosureFlags: {
      discloseName: scope.discloseName !== false,
      discloseScores: scope.discloseScores !== false,
      discloseCompetencies: scope.discloseCompetencies !== false,
      discloseSummary: scope.discloseSummary !== false,
    },
    expiresAt: grant.expiresAt,
    targetLabel: String(grant.targetLabel || "Shared Assessment Verification"),
  };

  return jsonResponse(
    {
      valid: true,
      status: "ACTIVE",
      report: sanitizedReport,
      verificationNotice:
        "Confirms authenticity of this Veyrai assessment report as recorded for the session scope. Does not constitute an external third-party credential or guarantee employment suitability.",
      privacyNotice:
        "Candidate-controlled verification link. Raw interview transcripts, candidate email addresses, audio/video recordings, and internal database identifiers are never shared on this endpoint.",
    },
    200,
    NOINDEX_HEADERS
  );
}
