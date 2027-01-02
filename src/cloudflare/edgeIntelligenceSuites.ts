import { consumeRateLimit, verifyEdgeSession } from "./edgeAuth.ts";
import { authenticatePartnerBearerKey } from "./edgePartnerAndAdminAi.ts";
import { canAccessEdgeInterviewStrict } from "./edgeTenant.ts";
import {
  assertModuleEnabledOrResponse,
  resolveVeyraiModuleFlags,
} from "../lib/config/moduleFlags.ts";
import {
  applyLongitudinalRecallUpdate,
  evaluateRecallDrillAttempt,
  extractConceptSignalsFromEvidence,
  generateTargetedRecallDrill,
  type RecallEvidenceEntry,
} from "../lib/intelligence/recallEngine.ts";
import {
  evaluateShiftResponseWithAI,
  generateDynamicShiftScenarioWithAI,
} from "../lib/intelligence/shiftEngine.ts";
import {
  BOUNDED_FORK_TASKS,
  createRealAiForkGenerators,
  runForkCounterfactualExperiment,
  type ForkTaskSpec,
} from "../lib/intelligence/forkEngine.ts";
import { loadEdgeAIPolicyConfig } from "../lib/ai/cartesiaAIGateway.ts";
import { CodeExecutionService } from "../lib/services/codeExecutionService.ts";
import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  getSql,
  jsonResponse,
  generateId,
} from "./edgeShared.ts";

function parseJson<T>(raw: any, fallback: T): T {
  if (!raw) return fallback;
  if (typeof raw === "object") return raw as T;
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    return fallback;
  }
}

function isMissingTableErr(err: unknown): boolean {
  const m = err instanceof Error ? err.message : String(err || "");
  return m.includes("does not exist") || m.includes("42P01") || m.includes("42703");
}

function sanitizeRowForRecall(row: Record<string, any>) {
  return {
    id: String(row.id),
    userId: String(row.userId),
    conceptKey: String(row.conceptKey),
    subConcept: String(row.subConcept || "general"),
    misunderstandingType: String(row.misunderstandingType || "conceptual_gap"),
    masteryStatus: String(row.masteryStatus || "UNVERIFIED"),
    retentionScore: Number(row.retentionScore ?? 0.5),
    failureCount: Number(row.failureCount || 0),
    successCount: Number(row.successCount || 0),
    contradictionCount: Number(row.contradictionCount || 0),
    decayFactor: Number(row.decayFactor ?? 1),
    lastEvidenceAt: row.lastEvidenceAt,
    lastRetestedAt: row.lastRetestedAt || null,
    nextReviewDueAt: row.nextReviewDueAt || null,
    evidenceTimeline: parseJson<RecallEvidenceEntry[]>(row.evidenceTimelineJson, []),
    isPrivate: row.isPrivate !== false,
    shareWithOrgIds: parseJson<string[]>(row.shareWithOrgIdsJson, []),
    recommendedDrill: generateTargetedRecallDrill({
      conceptKey: String(row.conceptKey),
      subConcept: String(row.subConcept || "general"),
      misunderstandingType: String(row.misunderstandingType || "conceptual_gap"),
      failureCount: Number(row.failureCount || 0),
    }),
  };
}

/**
 * Background / on-demand RECALL ingestion helper invoked after interview evaluation finishes.
 * Silently no-ops if RECALL feature flag is off or additive migration has not run yet.
 */
export async function syncRecallFromCompletedInterview(
  sql: any,
  env: EdgeEnv,
  params: {
    userId: string;
    orgId?: string | null;
    interviewId: string;
    gaps?: Array<{ area?: string; reason?: string; impact?: string }>;
    competenciesDetailed?: Array<{ name?: string; id?: string; rating?: number | null; knowledgeGaps?: string[]; reasoning?: string }>;
    transcriptTexts?: string[];
    codingFailures?: Array<{ title?: string; error?: string }>;
  }
): Promise<number> {
  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  if (!flags.recall) return 0;

  const observations = extractConceptSignalsFromEvidence({
    sourceId: params.interviewId,
    gaps: params.gaps,
    competenciesDetailed: params.competenciesDetailed,
    transcriptTexts: params.transcriptTexts,
    codingFailures: params.codingFailures,
  });
  if (observations.length === 0) return 0;

  let updatedCount = 0;
  try {
    for (const obs of observations.slice(0, 12)) {
      const existingRows = (await sql(
        `SELECT * FROM "RecallConceptRecord"
         WHERE "userId" = $1 AND "conceptKey" = $2 AND "subConcept" = $3
         LIMIT 1`,
        [params.userId, obs.conceptKey, obs.subConcept]
      )) as Array<Record<string, any>>;

      const prevRow = existingRows[0];
      const nextState = applyLongitudinalRecallUpdate({
        existing: prevRow
          ? {
              conceptKey: prevRow.conceptKey,
              subConcept: prevRow.subConcept,
              misunderstandingType: prevRow.misunderstandingType,
              masteryStatus: prevRow.masteryStatus,
              retentionScore: Number(prevRow.retentionScore),
              failureCount: Number(prevRow.failureCount || 0),
              successCount: Number(prevRow.successCount || 0),
              contradictionCount: Number(prevRow.contradictionCount || 0),
              lastEvidenceAt: prevRow.lastEvidenceAt,
              lastRetestedAt: prevRow.lastRetestedAt,
              evidenceTimeline: parseJson(prevRow.evidenceTimelineJson, []),
              isPrivate: prevRow.isPrivate !== false,
              shareWithOrgIds: parseJson(prevRow.shareWithOrgIdsJson, []),
            }
          : null,
        observation: obs,
        sourceType: "INTERVIEW",
        sourceId: params.interviewId,
      });

      const id = prevRow?.id || generateId("rcr");
      await sql(
        `INSERT INTO "RecallConceptRecord" (
          "id", "userId", "orgId", "conceptKey", "subConcept", "misunderstandingType",
          "masteryStatus", "retentionScore", "failureCount", "successCount", "contradictionCount",
          "decayFactor", "lastEvidenceAt", "lastRetestedAt", "nextReviewDueAt",
          "evidenceTimelineJson", "isPrivate", "shareWithOrgIdsJson", "updatedAt"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW())
        ON CONFLICT ("userId", "conceptKey", "subConcept") DO UPDATE SET
          "misunderstandingType" = EXCLUDED."misunderstandingType",
          "masteryStatus" = EXCLUDED."masteryStatus",
          "retentionScore" = EXCLUDED."retentionScore",
          "failureCount" = EXCLUDED."failureCount",
          "successCount" = EXCLUDED."successCount",
          "contradictionCount" = EXCLUDED."contradictionCount",
          "decayFactor" = EXCLUDED."decayFactor",
          "lastEvidenceAt" = EXCLUDED."lastEvidenceAt",
          "nextReviewDueAt" = EXCLUDED."nextReviewDueAt",
          "evidenceTimelineJson" = EXCLUDED."evidenceTimelineJson",
          "updatedAt" = NOW()`,
        [
          id,
          params.userId,
          params.orgId || prevRow?.orgId || null,
          nextState.conceptKey,
          nextState.subConcept,
          nextState.misunderstandingType,
          nextState.masteryStatus,
          nextState.retentionScore,
          nextState.failureCount,
          nextState.successCount,
          nextState.contradictionCount,
          nextState.decayFactor,
          nextState.lastEvidenceAt,
          nextState.lastRetestedAt,
          nextState.nextReviewDueAt,
          JSON.stringify(nextState.evidenceTimeline),
          nextState.isPrivate,
          JSON.stringify(nextState.shareWithOrgIds),
        ]
      );
      updatedCount += 1;
    }
  } catch (err) {
    if (!isMissingTableErr(err)) throw err;
  }
  return updatedCount;
}

/** GET /api/admin/intelligence-flags & Unified Status */
export async function handleIntelligenceFlagsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  return jsonResponse(
    {
      flags,
      modules: {
        core: { enabled: true, status: "ACTIVE" },
        integrity: { enabled: flags.integrityV2, status: "ACTIVE" },
        recall: { enabled: flags.recall, status: flags.recall ? "ACTIVE" : "DISABLED_BY_FLAG" },
        shift: { enabled: flags.shift, status: flags.shift ? "ACTIVE" : "DISABLED_BY_FLAG" },
        fork: { enabled: flags.fork, status: flags.fork ? "ACTIVE" : "DISABLED_BY_FLAG" },
      },
      privacyNotice:
        "Personal RECALL learning patterns remain private to the learner by default and cannot be used for automated rejection.",
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

/** GET /api/recall/profile */
export async function handleRecallProfileGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "recall");
  if (!gate.enabled) {
    return jsonResponse({ error: gate.error, code: gate.code, enabled: false }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const url = new URL(req.url);
  const requestedUserId = url.searchParams.get("userId") || session.userId;
  const viewingOtherUser = requestedUserId !== session.userId;

  if (viewingOtherUser && session.role !== "EMPLOYER" && session.role !== "ADMIN" && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: RECALL histories are private to the individual learner." }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  try {
    const [conceptRows, drillRows] = await Promise.all([
      sql(`SELECT * FROM "RecallConceptRecord" WHERE "userId" = $1 ORDER BY "lastEvidenceAt" DESC LIMIT 40`, [requestedUserId]),
      sql(`SELECT * FROM "RecallDrillAttempt" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 20`, [requestedUserId]),
    ]);

    const visibleConcepts = (conceptRows as any[])
      .filter((r) => {
        if (!viewingOtherUser) return true;
        if (isFounderActor(session) || session.role === "ADMIN") return r.isPrivate === false;
        const sharedOrgs = parseJson<string[]>(r.shareWithOrgIdsJson, []);
        return r.isPrivate === false && session.orgId && sharedOrgs.includes(session.orgId);
      })
      .map(sanitizeRowForRecall);

    return jsonResponse(
      {
        enabled: true,
        userId: requestedUserId,
        viewerScope: viewingOtherUser ? "AUTHORIZED_ORG_SHARED" : "OWNER_PRIVATE",
        nonRejectionPolicy:
          "Veyrai RECALL measures longitudinal concept mastery and forgetting curves for growth. Do not use RECALL histories as automated hiring rejections.",
        records: visibleConcepts,
        recentDrills: viewingOtherUser ? [] : drillRows,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    if (isMissingTableErr(err)) {
      return jsonResponse({ error: "RECALL migration pending on this database", migrationPending: true }, 503, PRIVATE_NO_STORE_HEADERS);
    }
    throw err;
  }
}

/** POST /api/recall/sync (ingest user's completed interview reports into RECALL) */
export async function handleRecallSyncPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "recall");
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body: any = await req.json().catch(() => ({}));
  const targetInterviewId = typeof body.interviewId === "string" ? body.interviewId.trim() : "";

  const ivQuery = targetInterviewId
    ? await sql(`SELECT "id", "userId", "orgId" FROM "Interview" WHERE "id" = $1 LIMIT 1`, [targetInterviewId])
    : await sql(
        `SELECT "id", "userId", "orgId" FROM "Interview" WHERE "userId" = $1 AND "status" = 'COMPLETED' ORDER BY "completedAt" DESC NULLS LAST LIMIT 5`,
        [session.userId]
      );

  let syncedTotal = 0;
  for (const iv of ivQuery as Array<Record<string, any>>) {
    if (!(await canAccessEdgeInterviewStrict(sql, session, iv as any))) continue;
    const [repRows, ansRows] = await sql.transaction([
      sql(`SELECT "gaps", "problemSolvingObservations" FROM "InterviewReport" WHERE "interviewId" = $1 LIMIT 1`, [iv.id]),
      sql(`SELECT "transcriptText" FROM "InterviewAnswer" WHERE "interviewId" = $1 ORDER BY "createdAt" DESC LIMIT 20`, [iv.id]),
    ]);
    const rep = repRows[0] as Record<string, any> | undefined;
    const gaps = parseJson<any[]>(rep?.gaps, []);
    const prob = parseJson<Record<string, any>>(rep?.problemSolvingObservations, {});
    const comps = Array.isArray(prob?.competenciesDetailed) ? prob.competenciesDetailed : [];
    const transcriptTexts = (ansRows as any[]).map((a) => String(a.transcriptText || "")).filter(Boolean);

    syncedTotal += await syncRecallFromCompletedInterview(sql, env, {
      userId: String(iv.userId),
      orgId: iv.orgId || null,
      interviewId: String(iv.id),
      gaps,
      competenciesDetailed: comps,
      transcriptTexts,
    });
  }

  return jsonResponse({ success: true, syncedRecordsCount: syncedTotal }, 200, PRIVATE_NO_STORE_HEADERS);
}

/** POST /api/recall/drill (submit targeted remedial drill / retest) */
export async function handleRecallDrillPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "recall");
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body: any = await req.json().catch(() => ({}));
  const conceptKey = String(body.conceptKey || "").trim();
  const subConcept = String(body.subConcept || "general").trim();
  const candidateResponse = String(body.candidateResponse || "").trim();

  if (!conceptKey || !candidateResponse) {
    return jsonResponse({ error: "conceptKey and candidateResponse are required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const existingRows = (await sql(
    `SELECT * FROM "RecallConceptRecord" WHERE "userId" = $1 AND "conceptKey" = $2 AND "subConcept" = $3 LIMIT 1`,
    [session.userId, conceptKey, subConcept]
  )) as Array<Record<string, any>>;
  const existing = existingRows[0];

  const drill = generateTargetedRecallDrill({
    conceptKey,
    subConcept,
    misunderstandingType: existing?.misunderstandingType || "practical_application",
    failureCount: Number(existing?.failureCount || 0),
  });

  const evalRes = evaluateRecallDrillAttempt({
    conceptKey,
    subConcept,
    candidateResponse,
    previousRecord: existing
      ? {
          conceptKey: existing.conceptKey,
          subConcept: existing.subConcept,
          misunderstandingType: existing.misunderstandingType,
          masteryStatus: existing.masteryStatus,
          retentionScore: Number(existing.retentionScore),
          failureCount: Number(existing.failureCount || 0),
          successCount: Number(existing.successCount || 0),
          contradictionCount: Number(existing.contradictionCount || 0),
          lastEvidenceAt: existing.lastEvidenceAt,
          lastRetestedAt: existing.lastRetestedAt,
          evidenceTimeline: parseJson(existing.evidenceTimelineJson, []),
          isPrivate: existing.isPrivate !== false,
          shareWithOrgIds: parseJson(existing.shareWithOrgIdsJson, []),
        }
      : null,
    sourceId: `retest_${Date.now()}`,
  });
  const updatedState = applyLongitudinalRecallUpdate({
    existing: existing
      ? {
          conceptKey: existing.conceptKey,
          subConcept: existing.subConcept,
          misunderstandingType: existing.misunderstandingType,
          masteryStatus: existing.masteryStatus,
          retentionScore: Number(existing.retentionScore),
          failureCount: Number(existing.failureCount || 0),
          successCount: Number(existing.successCount || 0),
          contradictionCount: Number(existing.contradictionCount || 0),
          lastEvidenceAt: existing.lastEvidenceAt,
          lastRetestedAt: existing.lastRetestedAt,
          evidenceTimeline: parseJson(existing.evidenceTimelineJson, []),
          isPrivate: existing.isPrivate !== false,
          shareWithOrgIds: parseJson(existing.shareWithOrgIdsJson, []),
        }
      : null,
    observation: {
      conceptKey,
      subConcept,
      misunderstandingType: (existing?.misunderstandingType || "practical_application") as any,
      outcome: evalRes.passed ? "PASS" : "FAIL",
      evidenceNote: `${drill.exerciseTitle}: ${evalRes.note}`,
    },
    sourceType: "RETEST",
    sourceId: `retest_${Date.now()}`,
  });

  const recId = existing?.id || generateId("rcr");
  const drillId = generateId("rcd");
  await sql.transaction([
    sql(
      `INSERT INTO "RecallConceptRecord" (
        "id", "userId", "orgId", "conceptKey", "subConcept", "misunderstandingType",
        "masteryStatus", "retentionScore", "failureCount", "successCount", "contradictionCount",
        "decayFactor", "lastEvidenceAt", "lastRetestedAt", "nextReviewDueAt",
        "evidenceTimelineJson", "isPrivate", "shareWithOrgIdsJson", "updatedAt"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW())
      ON CONFLICT ("userId", "conceptKey", "subConcept") DO UPDATE SET
        "masteryStatus" = EXCLUDED."masteryStatus",
        "retentionScore" = EXCLUDED."retentionScore",
        "failureCount" = EXCLUDED."failureCount",
        "successCount" = EXCLUDED."successCount",
        "contradictionCount" = EXCLUDED."contradictionCount",
        "decayFactor" = EXCLUDED."decayFactor",
        "lastEvidenceAt" = EXCLUDED."lastEvidenceAt",
        "lastRetestedAt" = EXCLUDED."lastRetestedAt",
        "nextReviewDueAt" = EXCLUDED."nextReviewDueAt",
        "evidenceTimelineJson" = EXCLUDED."evidenceTimelineJson",
        "updatedAt" = NOW()`,
      [
        recId,
        session.userId,
        session.orgId || null,
        conceptKey,
        subConcept,
        updatedState.misunderstandingType,
        updatedState.masteryStatus,
        updatedState.retentionScore,
        updatedState.failureCount,
        updatedState.successCount,
        updatedState.contradictionCount,
        updatedState.decayFactor,
        updatedState.lastEvidenceAt,
        updatedState.lastRetestedAt,
        updatedState.nextReviewDueAt,
        JSON.stringify(updatedState.evidenceTimeline),
        updatedState.isPrivate,
        JSON.stringify(updatedState.shareWithOrgIds),
      ]
    ),
    sql(
      `INSERT INTO "RecallDrillAttempt" ("id", "conceptRecordId", "userId", "exerciseTitle", "problemContext", "candidateResponseSummary", "passed", "evidenceNote")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [drillId, recId, session.userId, drill.exerciseTitle, drill.problemContext, candidateResponse.slice(0, 600), evalRes.passed, evalRes.note]
    ),
  ]);

  return jsonResponse({ success: true, drill, evaluation: evalRes, record: updatedState }, 200, PRIVATE_NO_STORE_HEADERS);
}

/** PATCH /api/recall/privacy */
export async function handleRecallPrivacyPatch(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "recall");
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body: any = await req.json().catch(() => ({}));
  const isPrivate = body.isPrivate !== false;
  const shareWithOrgIds = Array.isArray(body.shareWithOrgIds) ? body.shareWithOrgIds.map(String).slice(0, 20) : [];
  const conceptKey = typeof body.conceptKey === "string" ? body.conceptKey.trim() : "";

  if (conceptKey) {
    await sql(
      `UPDATE "RecallConceptRecord" SET "isPrivate" = $1, "shareWithOrgIdsJson" = $2, "updatedAt" = NOW()
       WHERE "userId" = $3 AND "conceptKey" = $4`,
      [isPrivate, JSON.stringify(shareWithOrgIds), session.userId, conceptKey]
    );
  } else {
    await sql(
      `UPDATE "RecallConceptRecord" SET "isPrivate" = $1, "shareWithOrgIdsJson" = $2, "updatedAt" = NOW()
       WHERE "userId" = $3`,
      [isPrivate, JSON.stringify(shareWithOrgIds), session.userId]
    );
  }

  return jsonResponse({ success: true, isPrivate, shareWithOrgIds }, 200, PRIVATE_NO_STORE_HEADERS);
}

/** GET/POST /api/shift/scenarios */
export async function handleShiftScenariosGetOrPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "shift");
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code, enabled: false }, gate.status, PRIVATE_NO_STORE_HEADERS);

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  if (req.method === "GET") {
    try {
      const rows = await sql(
        `SELECT * FROM "ShiftScenarioSession" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 25`,
        [session.userId]
      );
      return jsonResponse({
        enabled: true,
        scenarios: (rows as any[]).map((r) => ({
          id: r.id,
          targetCompetency: r.targetCompetency,
          sourceDomain: r.sourceDomain,
          transformedDomain: r.transformedDomain,
          extractedConcepts: parseJson(r.extractedConceptsJson, []),
          scenarioSpec: parseJson(r.scenarioSpecJson, {}),
          constraints: parseJson(r.constraintsJson, []),
          adaptiveProbes: parseJson(r.adaptiveProbesJson, []),
          transferScore: r.transferScore ?? null,
          transferVerdict: r.transferVerdict,
          evidenceSummary: parseJson(r.evidenceSummaryJson, {}),
          status: r.status,
          createdAt: r.createdAt,
        })),
      }, 200, PRIVATE_NO_STORE_HEADERS);
    } catch (err) {
      if (isMissingTableErr(err)) {
        return jsonResponse({ error: "SHIFT migration pending", migrationPending: true }, 503, PRIVATE_NO_STORE_HEADERS);
      }
      throw err;
    }
  }

  const allowedRate =
    isFounderActor(session) || (await consumeRateLimit(sql, `shift_gen:${session.userId}`, 20, 3600));
  if (!allowedRate) {
    return jsonResponse({ error: "SHIFT scenario generation limit reached." }, 429, PRIVATE_NO_STORE_HEADERS);
  }

  const body: any = await req.json().catch(() => ({}));
  const [resumeRows, projRows, repoRows, profileRows, pastShiftRows] = await sql.transaction([
    sql(`SELECT "rawText" FROM "Resume" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [session.userId]),
    sql(`SELECT "name", "description", "techStack", "architectureSummary" FROM "Project" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [session.userId]),
    sql(`SELECT "owner", "repoName", "readmeContent", "languages", "structureSummary" FROM "Repository" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [session.userId]),
    sql(`SELECT "targetRole" FROM "CandidateProfile" WHERE "userId" = $1 LIMIT 1`, [session.userId]),
    sql(`SELECT "transformedDomain", "scenarioSpecJson" FROM "ShiftScenarioSession" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 6`, [session.userId]),
  ]);
  const resText = (resumeRows[0] as any)?.rawText || null;
  const proj = projRows[0] as Record<string, any> | undefined;
  const repo = repoRows[0] as Record<string, any> | undefined;
  const profileRole = (profileRows[0] as any)?.targetRole || null;
  const prevDomains = ((pastShiftRows as any[]) || []).map((r) => String(r.transformedDomain || "")).filter(Boolean);
  const prevPrompts = ((pastShiftRows as any[]) || [])
    .map((r) => parseJson<any>(r.scenarioSpecJson, {})?.scenarioPrompt)
    .filter((p): p is string => typeof p === "string" && p.length > 10);

  const policy = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, session.orgId || null);

  const built = await generateDynamicShiftScenarioWithAI({
    bundle: {
      targetRole: body.targetRole || profileRole || "Software Engineer",
      resumeText: body.resumeText || resText,
      projectName: body.projectName || proj?.name || (repo ? `${repo.owner}/${repo.repoName}` : null),
      projectDescription: body.projectDescription || proj?.description || (repo?.readmeContent ? String(repo.readmeContent).slice(0, 600) : null),
      projectStack: Array.isArray(body.projectStack)
        ? body.projectStack
        : proj?.techStack
          ? String(proj.techStack).split(/[,\s]+/).filter(Boolean)
          : repo?.languages
            ? Object.keys(parseJson<Record<string, any>>(repo.languages, {}))
            : null,
      githubArchitectureSummary: body.githubArchitectureSummary || proj?.architectureSummary || repo?.structureSummary || null,
      candidateExplanations: Array.isArray(body.candidateExplanations) ? body.candidateExplanations : null,
      jobDescriptionText: body.jobDescriptionText || null,
      orgCompetencies: Array.isArray(body.orgCompetencies) ? body.orgCompetencies : null,
      previousTransformedDomains: prevDomains,
      previousScenarioPrompts: prevPrompts,
    },
    env: env as Record<string, string | undefined>,
    policy,
    targetCompetencyId: body.targetCompetencyId,
    preferredTargetDomain: body.preferredTargetDomain,
  });

  const scenarioId = generateId("shf");
  await sql(
    `INSERT INTO "ShiftScenarioSession" (
      "id", "userId", "orgId", "sourceInterviewId", "targetCompetency", "sourceDomain",
      "transformedDomain", "extractedConceptsJson", "scenarioSpecJson", "constraintsJson",
      "adaptiveProbesJson", "transferVerdict", "status"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'NOT_ASSESSED', 'ACTIVE')`,
    [
      scenarioId,
      session.userId,
      session.orgId || null,
      body.sourceInterviewId || null,
      built.scenario.preservedCompetencyId,
      built.scenario.sourceDomain,
      built.scenario.transformedDomain,
      JSON.stringify(built.extractedConcepts),
      JSON.stringify(built.scenario),
      JSON.stringify(built.scenario.constraints),
      JSON.stringify(built.scenario.adaptiveProbes),
    ]
  );

  return jsonResponse({ success: true, id: scenarioId, ...built }, 201, PRIVATE_NO_STORE_HEADERS);
}

/** POST /api/shift/scenarios/:id/respond */
export async function handleShiftScenarioRespondPost(
  scenarioId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "shift");
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = (await sql(`SELECT * FROM "ShiftScenarioSession" WHERE "id" = $1 LIMIT 1`, [scenarioId])) as Array<Record<string, any>>;
  const row = rows[0];
  if (!row) return jsonResponse({ error: "SHIFT scenario not found" }, 404, PRIVATE_NO_STORE_HEADERS);
  if (row.userId !== session.userId && session.role !== "ADMIN" && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const body: any = await req.json().catch(() => ({}));
  const candidateResponse = String(body.candidateResponse || "").trim();
  if (!candidateResponse) {
    return jsonResponse({ error: "candidateResponse is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const scenario = parseJson(row.scenarioSpecJson, {
    sourceProjectTitle: "Project",
    sourceDomain: row.sourceDomain,
    transformedDomain: row.transformedDomain,
    transformedTitle: "Shifted Scenario",
    scenarioPrompt: "",
    preservedCompetencyId: row.targetCompetency,
    preservedCompetencyLabel: row.targetCompetency,
    roleFocusApplied: row.targetRole || "Software Engineer",
    difficultyFairnessNote: "",
    constraints: parseJson<string[]>(row.constraintsJson, []),
    adaptiveProbes: parseJson<string[]>(row.adaptiveProbesJson, []),
    generationMode: "DETERMINISTIC_FALLBACK" as const,
  });

  const policy = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, session.orgId || null);
  const evidence = await evaluateShiftResponseWithAI({
    scenario,
    candidateResponse,
    env: env as Record<string, string | undefined>,
    policy,
  });
  await sql(
    `UPDATE "ShiftScenarioSession"
     SET "transferScore" = $2, "transferVerdict" = $3, "evidenceSummaryJson" = $4, "status" = 'COMPLETED', "completedAt" = NOW()
     WHERE "id" = $1`,
    [scenarioId, evidence.transferScore, evidence.verdict, JSON.stringify({ ...evidence, candidateResponseExcerpt: candidateResponse.slice(0, 600) })]
  );

  return jsonResponse({ success: true, scenarioId, evidence }, 200, PRIVATE_NO_STORE_HEADERS);
}

/** GET/POST /api/fork/experiments */
export async function handleForkExperimentsGetOrPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  sqlOverride?: any
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx, sqlOverride);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(env as Record<string, string | undefined>);
  const gate = assertModuleEnabledOrResponse(flags, "fork");
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code, enabled: false }, gate.status, PRIVATE_NO_STORE_HEADERS);

  const sql = sqlOverride || getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  if (req.method === "GET") {
    try {
      const rows = await sql(
        `SELECT * FROM "ForkExperiment" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 20`,
        [session.userId]
      );
      return jsonResponse({
        enabled: true,
        availableTasks: Object.values(BOUNDED_FORK_TASKS),
        experiments: (rows as any[]).map((r) => ({
          id: r.id,
          taskTitle: r.taskTitle,
          taskSpec: parseJson(r.taskSpecJson, {}),
          humanIntervention: parseJson(r.humanInterventionJson, {}),
          branchAResult: parseJson(r.branchAResultJson, {}),
          branchBResult: parseJson(r.branchBResultJson, {}),
          contributionOutcome: r.contributionOutcome,
          outcomeDeltaSummary: r.outcomeDeltaSummary,
          modelConfig: parseJson(r.modelConfigJson, {}),
          reproducibleSeed: r.reproducibleSeed,
          status: r.status,
          createdAt: r.createdAt,
        })),
      }, 200, PRIVATE_NO_STORE_HEADERS);
    } catch (err) {
      if (isMissingTableErr(err)) {
        return jsonResponse({ error: "FORK migration pending", migrationPending: true }, 503, PRIVATE_NO_STORE_HEADERS);
      }
      throw err;
    }
  }

  const allowedRate =
    isFounderActor(session) || (await consumeRateLimit(sql, `fork_exp:${session.userId}`, 15, 3600));
  if (!allowedRate) {
    return jsonResponse({ error: "FORK experiment rate limit reached." }, 429, PRIVATE_NO_STORE_HEADERS);
  }

  const body: any = await req.json().catch(() => ({}));
  const taskId = String(body.taskId || "revenue_aggregation_cancelled_orders").trim();
  const baseTask: ForkTaskSpec =
    BOUNDED_FORK_TASKS[taskId] ||
    (body.customTask && typeof body.customTask === "object" && Array.isArray(body.customTask.validationTests)
      ? {
          taskId: "custom_bounded_task",
          title: String(body.customTask.title || "Custom Bounded Coding Task").slice(0, 100),
          language: String(body.customTask.language || "javascript").toLowerCase(),
          requirementSummary: String(body.customTask.requirementSummary || "").slice(0, 600),
          starterCode: String(body.customTask.starterCode || ""),
          validationTests: body.customTask.validationTests.slice(0, 8),
        }
      : BOUNDED_FORK_TASKS.revenue_aggregation_cancelled_orders);

  const interventionDesc = String(body.interventionDescription || body.humanHint || "").trim();
  if (!interventionDesc) {
    return jsonResponse(
      { error: "Provide an explicit human intervention instruction or correction (FORK compares AI alone vs AI guided by your instruction)." },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const policy = await loadEdgeAIPolicyConfig(sql, env as Record<string, string | undefined>, session.orgId || null);
  const aiGenerators = createRealAiForkGenerators({
    env: env as Record<string, string | undefined>,
    policy,
  });

  const evaluation = await runForkCounterfactualExperiment({
    task: baseTask,
    intervention: {
      interventionType: body.interventionType || "BUSINESS_LOGIC_CORRECTION",
      description: interventionDesc,
      hintOrConstraint: typeof body.hintOrConstraint === "string" ? body.hintOrConstraint : undefined,
      recordedAtIso: new Date().toISOString(),
    },
    seed: body.seed ? String(body.seed) : "42",
    deps: {
      requireRealAiExecution: true,
      generateBaselineAiCode: aiGenerators.generateBaselineAiCode,
      generateAssistedAiCode: aiGenerators.generateAssistedAiCode,
      executeIsolatedCode: async ({ language, code, testCases }) => {
        const res = await CodeExecutionService.executeCode(language, code, "", testCases);
        return {
          exitCode: res.exitCode,
          stderr: res.stderr || "",
          executionTimeMs: res.executionTimeMs,
          testResults: res.testResults,
        };
      },
    },
  });

  if (evaluation.outcome === "UNAVAILABLE") {
    return jsonResponse(
      {
        error: evaluation.summary,
        code: "FORK_EXECUTION_UNAVAILABLE",
        aiUnavailableReason: evaluation.aiUnavailableReason,
        evaluation,
      },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const expId = generateId("frk");
  await sql(
    `INSERT INTO "ForkExperiment" (
      "id", "userId", "orgId", "interviewId", "taskTitle", "taskSpecJson", "workspaceSnapshotJson",
      "humanInterventionJson", "branchAResultJson", "branchBResultJson", "validationTestsJson",
      "contributionOutcome", "outcomeDeltaSummary", "modelConfigJson", "executionBudgetJson",
      "runsCount", "reproducibleSeed", "status", "completedAt"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'COMPLETED', NOW())`,
    [
      expId,
      session.userId,
      session.orgId || null,
      body.interviewId || null,
      baseTask.title,
      JSON.stringify({ taskId: baseTask.taskId, language: baseTask.language, requirementSummary: baseTask.requirementSummary }),
      JSON.stringify({ starterCode: baseTask.starterCode }),
      JSON.stringify({ description: interventionDesc, type: body.interventionType || "BUSINESS_LOGIC_CORRECTION" }),
      JSON.stringify(evaluation.branchA),
      JSON.stringify(evaluation.branchB),
      JSON.stringify(baseTask.validationTests),
      evaluation.outcome,
      evaluation.summary,
      JSON.stringify({
        branchA: { provider: evaluation.branchA.provider, model: evaluation.branchA.model },
        branchB: { provider: evaluation.branchB.provider, model: evaluation.branchB.model },
        temperature: 0,
      }),
      JSON.stringify({ equalTestBudget: baseTask.validationTests.length, equalMaxTokens: 1400, isolatedSandbox: true }),
      evaluation.runsCount,
      evaluation.reproducibleSeed,
    ]
  );

  return jsonResponse({ success: true, id: expId, evaluation }, 201, PRIVATE_NO_STORE_HEADERS);
}

/** Partner API v1 READ endpoint for RECALL (privacy enforced), SHIFT, and FORK */
export async function handlePartnerV1IntelligenceGet(
  req: Request,
  env: EdgeEnv,
  moduleName: "recall" | "shift" | "fork",
  sqlOverride?: ReturnType<typeof getSql>
): Promise<Response> {
  const sql = sqlOverride ?? getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const auth = await authenticatePartnerBearerKey(req, sql, ["results:read", "interviews:read"]);
  if ("error" in auth) return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);

  const flags = resolveVeyraiModuleFlags(
    env as Record<string, string | undefined>,
    auth.keyRec.orgEnabledFeaturesJson
  );
  const gate = assertModuleEnabledOrResponse(flags, moduleName);
  if (!gate.enabled) return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);

  try {
    if (moduleName === "recall") {
      // Strictly filter by non-private AND explicitly authorized org sharing
      const rows = await sql(
        `SELECT * FROM "RecallConceptRecord" WHERE "isPrivate" = false ORDER BY "lastEvidenceAt" DESC LIMIT 50`
      );
      const scoped = (rows as any[])
        .filter((r) => parseJson<string[]>(r.shareWithOrgIdsJson, []).includes(auth.keyRec.orgId))
        .map(sanitizeRowForRecall);
      return jsonResponse({ module: "RECALL", records: scoped }, 200, PRIVATE_NO_STORE_HEADERS);
    }
    if (moduleName === "shift") {
      const rows = await sql(
        `SELECT * FROM "ShiftScenarioSession" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 50`,
        [auth.keyRec.orgId]
      );
      return jsonResponse({ module: "SHIFT", scenarios: rows }, 200, PRIVATE_NO_STORE_HEADERS);
    }
    const rows = await sql(
      `SELECT * FROM "ForkExperiment" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 50`,
      [auth.keyRec.orgId]
    );
    return jsonResponse({ module: "FORK", experiments: rows }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch (err) {
    if (isMissingTableErr(err)) {
      return jsonResponse({ error: "Module migration pending", migrationPending: true }, 503, PRIVATE_NO_STORE_HEADERS);
    }
    throw err;
  }
}
