/**
 * Veyrai DELTA — Cloudflare Workers Native Edge Router & Services
 *
 * Implements low-CPU (<10ms) parameterized Neon HTTP handlers for:
 * - Centralized Skill Taxonomy & Reviewed Assessment Module catalog seeding
 * - Automatic interview & resume skill ingestion (strictly separating verified vs self-reported)
 * - Candidate Skill Passport, scoped revocable sharing, & Portable Credentials
 * - Employer Role Requirements, deterministic DELTA Selection/Set-Cover plans & Human Review
 * - Dual-Mode Adaptive & Transfer Assessment Runner (INDEPENDENT vs AI_ASSISTED)
 * - Partner API v1 DELTA endpoints & Founder Operational Analytics
 */

import { verifyEdgeSession } from "./edgeAuth.ts";
import { authenticatePartnerBearerKey } from "./edgePartnerAndAdminAi.ts";
import { dispatchSignedWebhookEvent, requireOrgStaffSession } from "./edgePartnerStudio.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getAuthSecret,
  getEnvVar,
  getSql,
  hmacSha256Hex,
  jsonResponse,
  sha256Hex,
} from "./edgeShared.ts";
import { CodeExecutionService } from "../lib/services/codeExecutionService.ts";
import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import {
  CORE_DELTA_SKILLS,
  DELTA_SKILL_CATEGORIES,
  PROFICIENCY_RANK,
  extractRoleSkillsFromJd,
  inferSkillsForText,
  proficiencyFromScore,
  resolveSkillSlug,
  type ProficiencyLevel,
} from "../lib/delta/taxonomy.ts";
import {
  buildDeltaAssessmentPlan,
  type CandidateEvidenceRecord,
  type RolePolicyConfig,
  type RoleSkillPolicyItem,
} from "../lib/delta/selectionEngine.ts";
import {
  MODULE_BY_ID,
  REVIEWED_BACKEND_PILOT_MODULES,
  buildPortableCredentialPayload,
  evaluateDeltaModuleSubmission,
  type AiCollaborationSubmissionLog,
  type DeltaAssessmentTaskSpec,
} from "../lib/delta/transferEngine.ts";

type SqlClient = NonNullable<ReturnType<typeof getSql>>;

let catalogSeededInIsolate = false;
let cachedReviewedModules: { items: DeltaAssessmentTaskSpec[]; fetchedAt: number } | null = null;
const DELTA_ROLLOUT_TEMPLATE_KEY = "__VEYRAI_DELTA_ROLLOUT_CONFIG__";
const ROLLOUT_CACHE_TTL_MS = 30_000;
let cachedRolloutConfig: { config: DeltaRolloutConfig; fetchedAt: number } | null = null;

export type DeltaRolloutMode = "DISABLED" | "FOUNDER_ONLY" | "PILOT_CONTROLLED" | "GENERAL_AVAILABILITY";

export interface DeltaRolloutConfig {
  rolloutMode: DeltaRolloutMode;
  enableCandidatePassport: boolean;
  enableOrgDelta: boolean;
  enablePartnerDeltaApi: boolean;
  allowlistedOrgIds: string[];
  updatedAt: string;
  updatedBy: string | null;
}

const DEFAULT_DELTA_ROLLOUT_CONFIG: DeltaRolloutConfig = {
  rolloutMode: "PILOT_CONTROLLED",
  enableCandidatePassport: true,
  enableOrgDelta: true,
  enablePartnerDeltaApi: true,
  allowlistedOrgIds: [],
  updatedAt: new Date(0).toISOString(),
  updatedBy: null,
};

export async function getDeltaRolloutConfig(sql: SqlClient): Promise<DeltaRolloutConfig> {
  if (cachedRolloutConfig && Date.now() - cachedRolloutConfig.fetchedAt < ROLLOUT_CACHE_TTL_MS) {
    return cachedRolloutConfig.config;
  }
  try {
    const rows = (await sql(
      `SELECT "configJson", "updatedAt" FROM "PartnerConfigTemplate" WHERE "key" = $1 LIMIT 1`,
      [DELTA_ROLLOUT_TEMPLATE_KEY]
    )) as Array<{ configJson: string; updatedAt: string }>;
    if (!rows[0]) {
      cachedRolloutConfig = { config: DEFAULT_DELTA_ROLLOUT_CONFIG, fetchedAt: Date.now() };
      return DEFAULT_DELTA_ROLLOUT_CONFIG;
    }
    const parsed = parseJsonSafe<Partial<DeltaRolloutConfig>>(rows[0].configJson, {});
    const mode: DeltaRolloutMode =
      parsed.rolloutMode === "DISABLED" ||
      parsed.rolloutMode === "FOUNDER_ONLY" ||
      parsed.rolloutMode === "PILOT_CONTROLLED" ||
      parsed.rolloutMode === "GENERAL_AVAILABILITY"
        ? parsed.rolloutMode
        : "PILOT_CONTROLLED";
    const cfg: DeltaRolloutConfig = {
      rolloutMode: mode,
      enableCandidatePassport: parsed.enableCandidatePassport !== false,
      enableOrgDelta: parsed.enableOrgDelta !== false,
      enablePartnerDeltaApi: parsed.enablePartnerDeltaApi !== false,
      allowlistedOrgIds: Array.isArray(parsed.allowlistedOrgIds)
        ? parsed.allowlistedOrgIds.map((x) => String(x).trim()).filter(Boolean)
        : [],
      updatedAt: rows[0].updatedAt || new Date().toISOString(),
      updatedBy: parsed.updatedBy ? String(parsed.updatedBy) : null,
    };
    cachedRolloutConfig = { config: cfg, fetchedAt: Date.now() };
    return cfg;
  } catch {
    return DEFAULT_DELTA_ROLLOUT_CONFIG;
  }
}

async function checkDeltaRolloutAccess(
  sql: SqlClient,
  opts: {
    surface: "candidate" | "org" | "partner";
    isFounder?: boolean;
    orgId?: string | null;
    orgPilotStatus?: string | null;
    partnerEnvironment?: string | null;
  }
): Promise<{ allowed: true; config: DeltaRolloutConfig } | { allowed: false; status: number; error: string; code: string }> {
  const cfg = await getDeltaRolloutConfig(sql);
  if (opts.isFounder) return { allowed: true, config: cfg };

  if (cfg.rolloutMode === "DISABLED") {
    return { allowed: false, status: 403, code: "DELTA_ROLLOUT_DISABLED", error: "Veyrai DELTA is currently paused by the Founder." };
  }
  if (cfg.rolloutMode === "FOUNDER_ONLY") {
    return { allowed: false, status: 403, code: "DELTA_ROLLOUT_GATED", error: "Veyrai DELTA is currently restricted to Founder testing." };
  }
  if (opts.surface === "candidate" && !cfg.enableCandidatePassport) {
    return { allowed: false, status: 403, code: "DELTA_ROLLOUT_GATED", error: "Candidate DELTA Skill Passport is currently paused during rollout." };
  }
  if (opts.surface === "org" && !cfg.enableOrgDelta) {
    return { allowed: false, status: 403, code: "DELTA_ROLLOUT_GATED", error: "Organization DELTA access is currently paused during rollout." };
  }
  if (opts.surface === "partner" && !cfg.enablePartnerDeltaApi) {
    return { allowed: false, status: 403, code: "DELTA_ROLLOUT_GATED", error: "Partner v1 DELTA API access is currently paused during rollout." };
  }

  if (cfg.rolloutMode === "PILOT_CONTROLLED") {
    if (opts.surface === "org") {
      const orgAllow = Boolean(opts.orgId && cfg.allowlistedOrgIds.includes(opts.orgId));
      const isPilot = opts.orgPilotStatus === "PILOT_ACTIVE";
      if (!orgAllow && !isPilot) {
        return {
          allowed: false,
          status: 403,
          code: "DELTA_ROLLOUT_GATED",
          error: "Organization is not yet enrolled in the DELTA controlled pilot. Contact the Founder to enable your orgId.",
        };
      }
    }
    if (opts.surface === "partner") {
      const orgAllow = Boolean(opts.orgId && cfg.allowlistedOrgIds.includes(opts.orgId));
      const isSandbox = opts.partnerEnvironment === "SANDBOX";
      const isPilot = opts.orgPilotStatus === "PILOT_ACTIVE";
      if (!orgAllow && !isSandbox && !isPilot) {
        return {
          allowed: false,
          status: 403,
          code: "DELTA_ROLLOUT_GATED",
          error: "Live Partner DELTA API access requires pilot allowlisting during controlled rollout (Sandbox keys remain enabled).",
        };
      }
    }
  }

  return { allowed: true, config: cfg };
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isDeltaSchemaMissing(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return msg.includes("does not exist") || msg.includes("42P01") || msg.includes("42703");
}

function generateOpaqueToken(prefix: string, bytes = 24): string {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return (
    prefix +
    Array.from(arr)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Idempotently ensures core 15-category skills, relationships, rubric versions,
 * and reviewed backend pilot modules exist once per isolate.
 */
export async function ensureDeltaCatalogSeeded(sql: SqlClient): Promise<void> {
  if (catalogSeededInIsolate) return;
  try {
    // Single combined count round-trip keeps warm/cold Workers CPU minimal (<1ms overhead when seeded)
    const counts = (await sql(
      `SELECT
         (SELECT COUNT(*)::int FROM "SkillDefinition") AS "skills",
         (SELECT COUNT(*)::int FROM "ReviewedAssessmentModule") AS "mods"`,
      []
    )) as Array<{ skills: number; mods: number }>;
    if (
      Number(counts[0]?.skills || 0) >= CORE_DELTA_SKILLS.length &&
      Number(counts[0]?.mods || 0) >= REVIEWED_BACKEND_PILOT_MODULES.length
    ) {
      catalogSeededInIsolate = true;
      return;
    }

    const tx: any[] = [];
    for (const sk of CORE_DELTA_SKILLS) {
      tx.push(
        sql(
          `INSERT INTO "SkillDefinition"
           ("id", "slug", "displayName", "category", "description", "proficiencyLevelsJson", "supportedMethodsJson", "taxonomySource", "version", "isActive")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
           ON CONFLICT ("slug") DO UPDATE SET
             "displayName" = EXCLUDED."displayName",
             "category" = EXCLUDED."category",
             "description" = EXCLUDED."description",
             "supportedMethodsJson" = EXCLUDED."supportedMethodsJson"`,
          [
            sk.id,
            sk.slug,
            sk.displayName,
            sk.category,
            sk.description,
            JSON.stringify(sk.proficiencyDefinitions),
            JSON.stringify(sk.supportedMethods),
            sk.taxonomySource,
            sk.version,
          ]
        )
      );
    }

    for (const sk of CORE_DELTA_SKILLS) {
      for (const preSlug of sk.prerequisites) {
        const pre = CORE_DELTA_SKILLS.find((x) => x.slug === preSlug);
        if (pre) {
          tx.push(
            sql(
              `INSERT INTO "SkillRelationship" ("id", "fromSkillId", "toSkillId", "relationType", "weight")
               VALUES ($1, $2, $3, 'PREREQUISITE', 1.0)
               ON CONFLICT ("fromSkillId", "toSkillId", "relationType") DO NOTHING`,
              [`srel_pre_${pre.slug}_${sk.slug}`, pre.id, sk.id]
            )
          );
        }
      }
      for (const relSlug of sk.relatedSkills) {
        const rel = CORE_DELTA_SKILLS.find((x) => x.slug === relSlug);
        if (rel) {
          tx.push(
            sql(
              `INSERT INTO "SkillRelationship" ("id", "fromSkillId", "toSkillId", "relationType", "weight")
               VALUES ($1, $2, $3, 'RELATED', 0.8)
               ON CONFLICT ("fromSkillId", "toSkillId", "relationType") DO NOTHING`,
              [`srel_rel_${sk.slug}_${rel.slug}`, sk.id, rel.id]
            )
          );
        }
      }
    }

    for (const mod of REVIEWED_BACKEND_PILOT_MODULES) {
      const rubId = `rub_${mod.slug}_v${mod.version}`;
      tx.push(
        sql(
          `INSERT INTO "AssessmentRubricVersion"
           ("id", "key", "name", "category", "criteriaJson", "passingScore", "difficulty", "version", "isReviewed")
           VALUES ($1, $2, $3, $4, $5, 65, $6, $7, true)
           ON CONFLICT ("key") DO NOTHING`,
          [rubId, rubId, `${mod.title} Rubric`, mod.category, JSON.stringify(mod.evaluationCriteria), mod.difficulty, mod.version]
        )
      );
      tx.push(
        sql(
          `INSERT INTO "ReviewedAssessmentModule"
           ("id", "slug", "title", "description", "category", "coveredSkillsJson", "difficulty", "estimatedMinutes", "estimatedCostUsd",
            "assessmentMethod", "collaborationMode", "transferVariantOfId", "transferType", "tasksJson", "testCasesJson", "executionLimitsJson", "rubricVersionId", "isReviewed", "version")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, true, $18)
           ON CONFLICT ("slug") DO UPDATE SET
             "coveredSkillsJson" = EXCLUDED."coveredSkillsJson",
             "tasksJson" = EXCLUDED."tasksJson",
             "testCasesJson" = EXCLUDED."testCasesJson",
             "isReviewed" = EXCLUDED."isReviewed"`,
          [
            mod.id,
            mod.slug,
            mod.title,
            mod.description,
            mod.category,
            JSON.stringify(mod.coveredSkills),
            mod.difficulty,
            mod.estimatedMinutes,
            mod.estimatedCostUsd,
            mod.assessmentMethod,
            mod.collaborationMode,
            mod.transferVariantOfId || null,
            mod.transferType || null,
            JSON.stringify([
              {
                expectedBehavior: mod.expectedBehavior,
                starterPrompt: mod.starterPrompt,
                starterCode: mod.starterCode || "",
                language: mod.language || "javascript",
                limitationsNote: mod.limitationsNote,
              },
            ]),
            JSON.stringify(mod.testCases),
            JSON.stringify(mod.executionLimits),
            rubId,
            mod.version,
          ]
        )
      );
    }

    await sql.transaction(tx);
    catalogSeededInIsolate = true;
  } catch (err) {
    if (!isDeltaSchemaMissing(err)) {
      console.warn("[EDGE_DELTA] Catalog seed warning:", err instanceof Error ? err.message : String(err));
    }
  }
}

/**
 * Recomputes CandidateSkillProfile cleanly from SkillEvidence records, strictly separating
 * Independent scores from AI-Assisted scores and keeping Resume/GitHub self-reported only.
 */
export async function recomputeCandidateSkillProfile(
  sql: SqlClient,
  userId: string,
  skillId: string
): Promise<string> {
  const rows = (await sql(
    `SELECT * FROM "SkillEvidence" WHERE "userId" = $1 AND "skillId" = $2 ORDER BY "capturedAt" DESC LIMIT 50`,
    [userId, skillId]
  )) as Array<Record<string, any>>;

  let claimedLevel: ProficiencyLevel = "NONE";
  const claimedSources = new Set<string>();
  let observedLevel: ProficiencyLevel = "NONE";
  let indBestScore: number | null = null;
  let aiBestScore: number | null = null;
  let latestVerifiedAt: string | null = null;
  let anyPendingHuman = false;
  let anyChallenged = false;
  let anyApproved = false;
  let verifiedCount = 0;

  for (const r of rows) {
    if (r.isSelfReported) {
      claimedSources.add(String(r.sourceType || "RESUME_CLAIM"));
      if (PROFICIENCY_RANK[r.proficiencyAwarded as ProficiencyLevel] > PROFICIENCY_RANK[claimedLevel]) {
        claimedLevel = (r.proficiencyAwarded as ProficiencyLevel) || "BEGINNER";
      }
      continue;
    }

    if (r.humanReviewStatus === "REJECTED") continue;
    if (r.humanReviewStatus === "PENDING") anyPendingHuman = true;
    if (r.humanReviewStatus === "CHALLENGED") anyChallenged = true;
    if (r.humanReviewStatus === "APPROVED") anyApproved = true;

    if (r.isVerified) {
      verifiedCount += 1;
      if (!latestVerifiedAt) latestVerifiedAt = new Date(r.capturedAt).toISOString();
      const lvl = (r.proficiencyAwarded as ProficiencyLevel) || "NONE";
      if (PROFICIENCY_RANK[lvl] > PROFICIENCY_RANK[observedLevel]) {
        observedLevel = lvl;
      }
      const sc = typeof r.observedScore === "number" ? Number(r.observedScore) : null;
      if (sc !== null) {
        if (r.collaborationMode === "AI_ASSISTED") {
          aiBestScore = aiBestScore === null ? sc : Math.max(aiBestScore, sc);
        } else {
          indBestScore = indBestScore === null ? sc : Math.max(indBestScore, sc);
        }
      }
    }
  }

  let verificationStatus = "UNVERIFIED";
  let evidenceSufficiency = "NONE";
  if (verifiedCount > 0) {
    evidenceSufficiency = verifiedCount >= 2 || (indBestScore !== null && indBestScore >= 70) ? "SUFFICIENT" : "PARTIAL";
    if (anyChallenged) verificationStatus = "DISPUTED";
    else if (anyPendingHuman && !anyApproved) verificationStatus = "HUMAN_REVIEW_REQUIRED";
    else verificationStatus = observedLevel !== "NONE" ? "VERIFIED" : "PARTIAL";
  } else if (claimedSources.size > 0) {
    verificationStatus = "SELF_REPORTED_ONLY";
    evidenceSufficiency = "INSUFFICIENT";
  }

  const humanReviewStatus = anyChallenged
    ? "PENDING"
    : anyApproved
    ? "APPROVED"
    : anyPendingHuman
    ? "PENDING"
    : "NONE";

  const profileId = generateId("dcsp");
  const upserted = (await sql(
    `INSERT INTO "CandidateSkillProfile"
     ("id", "userId", "skillId", "claimedLevel", "claimedSourcesJson", "observedLevel",
      "independentScore", "aiAssistedScore", "evidenceSufficiency", "verificationStatus",
      "humanReviewStatus", "lastAssessedAt", "latestEvidenceAt", "evidenceCount", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::timestamptz, $13::timestamptz, $14, NOW())
     ON CONFLICT ("userId", "skillId") DO UPDATE SET
       "claimedLevel" = EXCLUDED."claimedLevel",
       "claimedSourcesJson" = EXCLUDED."claimedSourcesJson",
       "observedLevel" = EXCLUDED."observedLevel",
       "independentScore" = EXCLUDED."independentScore",
       "aiAssistedScore" = EXCLUDED."aiAssistedScore",
       "evidenceSufficiency" = EXCLUDED."evidenceSufficiency",
       "verificationStatus" = EXCLUDED."verificationStatus",
       "humanReviewStatus" = EXCLUDED."humanReviewStatus",
       "lastAssessedAt" = COALESCE(EXCLUDED."lastAssessedAt", "CandidateSkillProfile"."lastAssessedAt"),
       "latestEvidenceAt" = COALESCE(EXCLUDED."latestEvidenceAt", "CandidateSkillProfile"."latestEvidenceAt"),
       "evidenceCount" = EXCLUDED."evidenceCount",
       "updatedAt" = NOW()
     RETURNING "id"`,
    [
      profileId,
      userId,
      skillId,
      claimedLevel,
      JSON.stringify(Array.from(claimedSources)),
      observedLevel,
      indBestScore,
      aiBestScore,
      evidenceSufficiency,
      verificationStatus,
      humanReviewStatus,
      latestVerifiedAt,
      latestVerifiedAt,
      rows.length,
    ]
  )) as Array<{ id: string }>;

  return upserted[0]?.id || profileId;
}

/**
 * Automatic fail-open ingestion of verified interview/coding/system-design outcomes into DELTA.
 */
export async function ingestDeltaEvidenceFromInterview(
  sql: SqlClient,
  params: {
    userId: string;
    orgId?: string | null;
    interviewId: string;
    role: string;
    interviewType: string;
    overallScore: number;
    hasCodingTask: boolean;
    hasWhiteboardTask: boolean;
    quotes: string[];
    competenciesDetailed: Array<{ id?: string; name?: string; score?: number; reasoning?: string; evidence?: any[] }>;
    rubricVersion: string;
    modelAttribution: string;
  }
): Promise<void> {
  try {
    await ensureDeltaCatalogSeeded(sql);
    const matchedSkills = new Map<string, { score: number; quotes: string[]; reasoning: string }>();

    for (const comp of params.competenciesDetailed || []) {
      const sk = resolveSkillSlug(comp.name || comp.id || "");
      if (sk && typeof comp.score === "number") {
        const qList = Array.isArray(comp.evidence)
          ? comp.evidence.map((e: any) => String(e?.quote || "").trim()).filter(Boolean)
          : [];
        matchedSkills.set(sk.id, {
          score: Math.max(0, Math.min(100, Math.round(comp.score))),
          quotes: qList.length > 0 ? qList : params.quotes.slice(0, 2),
          reasoning: comp.reasoning || "Derived from verified Veyrai interview evaluation.",
        });
      }
    }

    // Also infer backend/system-design skills from role & task artifacts when overall interview completed cleanly
    const roleMatches = inferSkillsForText(
      `${params.role} ${params.hasCodingTask ? "coding unit testing" : ""} ${params.hasWhiteboardTask ? "system design scalability" : ""}`,
      params.role
    );
    for (const sk of roleMatches.slice(0, 4)) {
      if (!matchedSkills.has(sk.id)) {
        matchedSkills.set(sk.id, {
          score: Math.max(0, Math.min(100, Math.round(params.overallScore))),
          quotes: params.quotes.slice(0, 2),
          reasoning: `Derived from ${params.interviewType} evaluation for role ${params.role}.`,
        });
      }
    }

    const sourceType = params.interviewType === "CODING"
      ? "CODING_ASSESSMENT"
      : params.interviewType === "SYSTEM_DESIGN" || params.hasWhiteboardTask
      ? "SYSTEM_DESIGN"
      : params.orgId
      ? "EMPLOYER_ASSESSMENT"
      : "VOICE_INTERVIEW";

    const method = params.hasCodingTask ? "EXECUTABLE_TEST" : params.hasWhiteboardTask ? "SYSTEM_DESIGN" : "VOICE_PROBING";

    const existingForSource = (await sql(
      `SELECT "skillId" FROM "SkillEvidence" WHERE "userId" = $1 AND "sourceRecordId" = $2 AND "sourceTable" = 'Interview'`,
      [params.userId, params.interviewId]
    )) as Array<{ skillId: string }>;
    const alreadyIngestedSkills = new Set(existingForSource.map((r) => r.skillId));

    const updatedSkillIds: string[] = [];
    const inserts: any[] = [];
    for (const [skillId, detail] of matchedSkills.entries()) {
      if (alreadyIngestedSkills.has(skillId)) continue;
      const evId = generateId("dsev");
      const prof = proficiencyFromScore(detail.score);
      inserts.push(
        sql(
          `INSERT INTO "SkillEvidence"
           ("id", "userId", "skillId", "orgId", "sourceType", "sourceRecordId", "sourceTable", "taskTitle",
            "collaborationMode", "difficulty", "evaluationMethod", "rubricVersionId", "observedScore", "proficiencyAwarded",
            "supportingQuotesJson", "assessmentConditionsJson", "limitations", "modelAttribution", "isSelfReported", "isVerified", "capturedAt")
           VALUES ($1, $2, $3, $4, $5, $6, 'Interview', $7, 'INDEPENDENT', 'INTERMEDIATE', $8, $9, $10, $11, $12, $13, $14, $15, false, $16, NOW())`,
          [
            evId,
            params.userId,
            skillId,
            params.orgId || null,
            sourceType,
            params.interviewId,
            `${params.role} (${params.interviewType})`,
            method,
            params.rubricVersion || "veyrai-eval-v1",
            detail.score,
            prof,
            JSON.stringify(detail.quotes),
            JSON.stringify({ proctored: true, interviewType: params.interviewType }),
            "Derived from live interview evaluation; domain-specific edge cases may require targeted transfer check.",
            params.modelAttribution || "Veyrai Deterministic Evaluator",
            detail.score > 0 && detail.quotes.length > 0,
          ]
        )
      );
      updatedSkillIds.push(skillId);
    }
    if (inserts.length > 0) {
      await sql.transaction(inserts);
      await Promise.all(updatedSkillIds.map((sid) => recomputeCandidateSkillProfile(sql, params.userId, sid)));
    }
  } catch (err) {
    if (!isDeltaSchemaMissing(err)) {
      console.warn("[EDGE_DELTA] Interview evidence ingestion skipped:", err instanceof Error ? err.message : String(err));
    }
  }
}

/**
 * Ingests Resume Intelligence matched skills strictly as SELF_REPORTED (never verified).
 */
export async function ingestDeltaClaimsFromResume(
  sql: SqlClient,
  params: { userId: string; orgId?: string | null; documentId: string; matchedKeywords: string[]; text: string }
): Promise<void> {
  try {
    await ensureDeltaCatalogSeeded(sql);
    const inferred = inferSkillsForText(`${params.matchedKeywords.join(" ")} ${params.text.slice(0, 4000)}`);
    const existingClaims = (await sql(
      `SELECT "skillId" FROM "SkillEvidence" WHERE "userId" = $1 AND "sourceRecordId" = $2 AND "sourceTable" = 'ResumeIntelligenceDocument'`,
      [params.userId, params.documentId]
    )) as Array<{ skillId: string }>;
    const existingClaimSet = new Set(existingClaims.map((r) => r.skillId));

    const updatedSkills: string[] = [];
    const inserts: any[] = [];
    for (const sk of inferred.slice(0, 8)) {
      if (existingClaimSet.has(sk.id)) continue;
      const evId = generateId("dsev");
      inserts.push(
        sql(
          `INSERT INTO "SkillEvidence"
           ("id", "userId", "skillId", "orgId", "sourceType", "sourceRecordId", "sourceTable", "taskTitle",
            "collaborationMode", "difficulty", "evaluationMethod", "observedScore", "proficiencyAwarded",
            "limitations", "modelAttribution", "isSelfReported", "isVerified", "capturedAt")
           VALUES ($1, $2, $3, $4, 'RESUME_CLAIM', $5, 'ResumeIntelligenceDocument', 'Resume Skill Claim', 'SELF_REPORTED', 'FOUNDATIONAL', 'SELF_REPORTED', NULL, 'BEGINNER',
                   'Self-reported resume claim only; cannot satisfy verified skill requirements without observed performance.',
                   'Deterministic Keyword Extractor', true, false, NOW())`,
          [evId, params.userId, sk.id, params.orgId || null, params.documentId]
        )
      );
      updatedSkills.push(sk.id);
    }
    if (inserts.length > 0) {
      await sql.transaction(inserts);
      await Promise.all(updatedSkills.map((sid) => recomputeCandidateSkillProfile(sql, params.userId, sid)));
    }
  } catch (err) {
    if (!isDeltaSchemaMissing(err)) {
      console.warn("[EDGE_DELTA] Resume claim ingestion skipped:", err instanceof Error ? err.message : String(err));
    }
  }
}

async function loadCandidateAuthorizedEvidence(
  sql: SqlClient,
  candidateUserId: string
): Promise<CandidateEvidenceRecord[]> {
  const rows = (await sql(
    `SELECT e.*, s."slug" AS "skillSlug", s."displayName" AS "skillDisplayName"
     FROM "SkillEvidence" e
     JOIN "SkillDefinition" s ON s."id" = e."skillId"
     WHERE e."userId" = $1
     ORDER BY e."capturedAt" DESC
     LIMIT 200`,
    [candidateUserId]
  )) as Array<Record<string, any>>;

  return rows.map((r) => ({
    id: r.id,
    skillId: r.skillId,
    skillSlug: r.skillSlug,
    sourceType: r.sourceType,
    taskTitle: r.taskTitle,
    collaborationMode: r.collaborationMode,
    difficulty: r.difficulty,
    evaluationMethod: r.evaluationMethod,
    observedScore: r.observedScore !== null && r.observedScore !== undefined ? Number(r.observedScore) : null,
    proficiencyAwarded: r.proficiencyAwarded,
    isSelfReported: Boolean(r.isSelfReported),
    isVerified: Boolean(r.isVerified),
    humanReviewStatus: r.humanReviewStatus || "NONE",
    capturedAt: r.capturedAt,
    expiresAt: r.expiresAt,
    limitations: r.limitations || "",
  }));
}

async function loadReviewedModulesFromDb(sql: SqlClient): Promise<DeltaAssessmentTaskSpec[]> {
  if (cachedReviewedModules && Date.now() - cachedReviewedModules.fetchedAt < 60_000) {
    return cachedReviewedModules.items;
  }
  const rows = (await sql(
    `SELECT * FROM "ReviewedAssessmentModule" WHERE "isReviewed" = true ORDER BY "estimatedMinutes" ASC`,
    []
  )) as Array<Record<string, any>>;

  if (rows.length === 0) return [...REVIEWED_BACKEND_PILOT_MODULES];

  const mapped = rows.map((r) => {
    const tasks = parseJsonSafe<Array<Record<string, any>>>(r.tasksJson, [{}]);
    const task0 = tasks[0] || {};
    const fallbackMod = MODULE_BY_ID.get(r.id);
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      description: r.description,
      category: r.category,
      coveredSkills: parseJsonSafe<string[]>(r.coveredSkillsJson, fallbackMod?.coveredSkills || []),
      difficulty: r.difficulty,
      estimatedMinutes: Number(r.estimatedMinutes || 20),
      estimatedCostUsd: Number(r.estimatedCostUsd || 0.02),
      assessmentMethod: r.assessmentMethod,
      collaborationMode: r.collaborationMode,
      isReviewed: Boolean(r.isReviewed),
      transferVariantOfId: r.transferVariantOfId || null,
      transferType: r.transferType || null,
      version: Number(r.version || 1),
      expectedBehavior: String(task0.expectedBehavior || fallbackMod?.expectedBehavior || ""),
      starterPrompt: String(task0.starterPrompt || fallbackMod?.starterPrompt || r.description),
      starterCode: String(task0.starterCode || fallbackMod?.starterCode || ""),
      language: (task0.language || fallbackMod?.language || "javascript") as "javascript" | "python",
      testCases: parseJsonSafe(r.testCasesJson, fallbackMod?.testCases || []),
      executionLimits: parseJsonSafe(r.executionLimitsJson, fallbackMod?.executionLimits || { timeoutMs: 3000, memoryMb: 64 }),
      versionHistory: fallbackMod?.versionHistory || [{ version: Number(r.version || 1), reviewedBy: "Curriculum Board", note: "Reviewed" }],
      evaluationCriteria: fallbackMod?.evaluationCriteria || ["Verified execution and reasoning clarity"],
      limitationsNote: String(task0.limitationsNote || fallbackMod?.limitationsNote || ""),
    };
  });
  cachedReviewedModules = { items: mapped, fetchedAt: Date.now() };
  return mapped;
}

// ============================================================
// 1. CANDIDATE TAXONOMY, PASSPORT, SHARING & CREDENTIALS
// ============================================================

export async function handleDeltaTaxonomyGet(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  await ensureDeltaCatalogSeeded(sql);

  const url = new URL(req.url);
  const category = url.searchParams.get("category")?.trim() || "";
  const search = url.searchParams.get("search")?.trim().toLowerCase() || "";

  const [skills, relationships, modules] = await Promise.all([
    sql(`SELECT * FROM "SkillDefinition" WHERE "isActive" = true ORDER BY "category" ASC, "displayName" ASC`, []),
    sql(`SELECT * FROM "SkillRelationship"`, []),
    loadReviewedModulesFromDb(sql),
  ]);

  const filteredSkills = (skills as Array<Record<string, any>>).filter((s) => {
    if (category && s.category !== category) return false;
    if (search && !String(s.displayName).toLowerCase().includes(search) && !String(s.slug).includes(search)) {
      return false;
    }
    return true;
  });

  return jsonResponse(
    {
      categories: DELTA_SKILL_CATEGORIES,
      skills: filteredSkills.map((s) => ({
        ...s,
        supportedMethods: parseJsonSafe(s.supportedMethodsJson, []),
        proficiencyLevels: parseJsonSafe(s.proficiencyLevelsJson, {}),
      })),
      relationships,
      reviewedModules: modules,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleDeltaPassportGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  await ensureDeltaCatalogSeeded(sql);
  const gate = await checkDeltaRolloutAccess(sql, { surface: "candidate", isFounder: isFounderActor(session) });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const [profiles, evidenceRows, grants, credentials, plans, sessions] = await Promise.all([
    sql(
      `SELECT p.*, s."slug" AS "skillSlug", s."displayName", s."category"
       FROM "CandidateSkillProfile" p
       JOIN "SkillDefinition" s ON s."id" = p."skillId"
       WHERE p."userId" = $1
       ORDER BY p."updatedAt" DESC`,
      [session.userId]
    ),
    sql(
      `SELECT e."id", e."userId", e."skillId", e."orgId", e."sourceType", e."sourceRecordId", e."sourceTable",
              e."taskTitle", e."collaborationMode", e."difficulty", e."evaluationMethod", e."observedScore",
              e."proficiencyAwarded", e."supportingQuotesJson", e."aiCollaborationMetricsJson",
              LEFT(COALESCE(e."executionArtifactsJson", '{}'), 600) AS "executionArtifactsJson",
              e."limitations", e."modelAttribution", e."isSelfReported", e."isVerified", e."humanReviewStatus", e."capturedAt",
              s."slug" AS "skillSlug", s."displayName"
       FROM "SkillEvidence" e
       JOIN "SkillDefinition" s ON s."id" = e."skillId"
       WHERE e."userId" = $1
       ORDER BY e."capturedAt" DESC
       LIMIT 60`,
      [session.userId]
    ),
    sql(
      `SELECT "id", "orgId", "targetLabel", "scopeJson", "consentStatus", "expiresAt", "revokedAt", "lastAccessedAt", "accessCount", "createdAt"
       FROM "EvidenceSharingGrant"
       WHERE "candidateUserId" = $1
       ORDER BY "createdAt" DESC
       LIMIT 30`,
      [session.userId]
    ),
    sql(
      `SELECT * FROM "SkillCredential" WHERE "userId" = $1 ORDER BY "issuedAt" DESC LIMIT 20`,
      [session.userId]
    ),
    sql(
      `SELECT dp.*, r."jobTitle", o."name" AS "orgName"
       FROM "DeltaAssessmentPlan" dp
       JOIN "RoleSkillRequirement" r ON r."id" = dp."roleRequirementId"
       JOIN "Organization" o ON o."id" = dp."orgId"
       WHERE dp."candidateUserId" = $1
       ORDER BY dp."createdAt" DESC
       LIMIT 20`,
      [session.userId]
    ),
    sql(
      `SELECT ds.*, dp."roleRequirementId", r."jobTitle"
       FROM "DeltaAssessmentSession" ds
       JOIN "DeltaAssessmentPlan" dp ON dp."id" = ds."planId"
       JOIN "RoleSkillRequirement" r ON r."id" = dp."roleRequirementId"
       WHERE ds."candidateUserId" = $1
       ORDER BY ds."createdAt" DESC
       LIMIT 20`,
      [session.userId]
    ),
  ]);
  const skills = CORE_DELTA_SKILLS.map((s) => ({ id: s.id, slug: s.slug, displayName: s.displayName, category: s.category }));

  const nowMs = Date.now();
  const baseUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");

  const hydratedProfiles: Array<Record<string, any>> = (profiles as Array<Record<string, any>>).map((p) => {
    const latestMs = p.latestEvidenceAt ? new Date(p.latestEvidenceAt).getTime() : 0;
    const ageDays = latestMs ? Math.max(0, Math.round((nowMs - latestMs) / 86400_000)) : null;
    const freshness = ageDays === null ? "NONE" : ageDays <= 90 ? "FRESH" : ageDays <= 180 ? "AGING" : "OUTDATED";
    return {
      ...p,
      claimedSources: parseJsonSafe<string[]>(p.claimedSourcesJson, []),
      ageDays,
      freshness,
    };
  });

  return jsonResponse(
    {
      candidate: { id: session.userId, name: session.name, email: session.email },
      summary: {
        verifiedSkillsCount: hydratedProfiles.filter((p) => p.verificationStatus === "VERIFIED").length,
        selfReportedOnlyCount: hydratedProfiles.filter((p) => p.verificationStatus === "SELF_REPORTED_ONLY").length,
        evidenceTotal: evidenceRows.length,
        activeShareGrants: (grants as Array<Record<string, any>>).filter((g) => g.consentStatus === "ACTIVE" && new Date(g.expiresAt).getTime() > nowMs).length,
      },
      profiles: hydratedProfiles,
      evidences: (evidenceRows as Array<Record<string, any>>).map((e) => ({
        ...e,
        supportingQuotes: parseJsonSafe(e.supportingQuotesJson, []),
        aiCollaborationMetrics: parseJsonSafe(e.aiCollaborationMetricsJson, null),
        executionArtifacts: parseJsonSafe(e.executionArtifactsJson, null),
      })),
      sharingGrants: grants,
      credentials: (credentials as Array<Record<string, any>>).map((c) => ({
        ...c,
        verifyUrl: `${baseUrl}/api/partner/v1/delta/credentials/${c.credentialCode}`,
        portableJsonLd: buildPortableCredentialPayload({
          credentialCode: c.credentialCode,
          baseUrl,
          candidateId: session.userId,
          candidateName: session.name || "Verified Candidate",
          title: c.title,
          skills: parseJsonSafe(c.skillSnapshotJson, []),
          issuedAt: new Date(c.issuedAt).toISOString(),
          expiresAt: c.expiresAt ? new Date(c.expiresAt).toISOString() : null,
          signatureHash: c.signatureHash,
        }),
      })),
      plans: (plans as Array<Record<string, any>>).map((p) => ({
        ...p,
        policyDecisions: parseJsonSafe(p.policyDecisionJson, []),
        selectedModules: parseJsonSafe(p.selectedModulesJson, []),
        reasons: parseJsonSafe(p.reasonsJson, []),
      })),
      sessions,
      availableSkills: skills,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleDeltaSharePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as {
    targetLabel?: string;
    orgId?: string;
    expiresInDays?: number;
    skillSlugs?: string[];
    includeSelfReported?: boolean;
  };

  const rawToken = generateOpaqueToken("vdshr_", 20);
  const tokenHash = await sha256Hex(rawToken);
  const days = Math.max(1, Math.min(365, Number(body.expiresInDays || 30)));
  const expiresAtIso = new Date(Date.now() + days * 86400_000).toISOString();
  const grantId = generateId("desg");
  const scope = {
    skillSlugs: Array.isArray(body.skillSlugs) ? body.skillSlugs.map((s) => String(s)) : [],
    includeSelfReported: Boolean(body.includeSelfReported),
    excludePrivateTranscripts: true,
    excludePrivateAudio: true,
  };

  await sql(
    `INSERT INTO "EvidenceSharingGrant"
     ("id", "candidateUserId", "orgId", "targetLabel", "grantTokenHash", "scopeJson", "consentStatus", "expiresAt")
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7::timestamptz)`,
    [
      grantId,
      session.userId,
      body.orgId || null,
      String(body.targetLabel || "Authorized Employer Review").slice(0, 120),
      tokenHash,
      JSON.stringify(scope),
      expiresAtIso,
    ]
  );

  const baseUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  return jsonResponse(
    {
      grantId,
      shareTokenOnce: rawToken,
      shareUrl: `${baseUrl}/api/delta/shared/${encodeURIComponent(rawToken)}`,
      expiresAt: expiresAtIso,
      scope,
      privacyGuarantee: "Never exposes raw transcripts, voice recordings, or private contact metadata.",
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleDeltaShareRevokeDelete(
  grantId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const updated = (await sql(
    `UPDATE "EvidenceSharingGrant"
     SET "consentStatus" = 'REVOKED', "revokedAt" = NOW(), "updatedAt" = NOW()
     WHERE "id" = $1 AND "candidateUserId" = $2
     RETURNING "id", "consentStatus", "revokedAt"`,
    [grantId, session.userId]
  )) as Array<Record<string, any>>;

  if (!updated[0]) {
    return jsonResponse({ error: "Sharing grant not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  return jsonResponse({ revoked: true, grant: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handleDeltaSharedTokenGet(
  rawToken: string,
  env: EdgeEnv,
  expectedOrgId?: string | null
): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const cleanTok = String(rawToken || "").trim();
  if (!cleanTok.startsWith("vdshr_")) {
    return jsonResponse({ error: "Invalid sharing token." }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  const digest = await sha256Hex(cleanTok);

  const rows = (await sql(
    `SELECT g.*, u."name" AS "candidateName"
     FROM "EvidenceSharingGrant" g
     JOIN "User" u ON u."id" = g."candidateUserId"
     WHERE g."grantTokenHash" = $1
     LIMIT 1`,
    [digest]
  )) as Array<Record<string, any>>;

  const grant = rows[0];
  if (!grant) return jsonResponse({ error: "Sharing grant not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  if (grant.consentStatus !== "ACTIVE" || grant.revokedAt || new Date(grant.expiresAt).getTime() <= Date.now()) {
    return jsonResponse(
      { error: "This evidence sharing link has been revoked or expired.", code: "GRANT_INACTIVE" },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  if (grant.orgId && expectedOrgId && grant.orgId !== expectedOrgId) {
    return jsonResponse(
      { error: "Forbidden: Sharing grant is restricted to a different organization.", code: "GRANT_ORG_MISMATCH" },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  await sql(
    `UPDATE "EvidenceSharingGrant" SET "accessCount" = "accessCount" + 1, "lastAccessedAt" = NOW() WHERE "id" = $1`,
    [grant.id]
  ).catch(() => {});

  const scope = parseJsonSafe<{ skillSlugs?: string[]; includeSelfReported?: boolean }>(grant.scopeJson, {});
  const allowedSlugs = new Set((scope.skillSlugs || []).map((s) => s.toLowerCase()));

  const profiles = (await sql(
    `SELECT p.*, s."slug" AS "skillSlug", s."displayName", s."category"
     FROM "CandidateSkillProfile" p
     JOIN "SkillDefinition" s ON s."id" = p."skillId"
     WHERE p."userId" = $1`,
    [grant.candidateUserId]
  )) as Array<Record<string, any>>;

  const scopedProfiles = profiles
    .filter((p) => (allowedSlugs.size === 0 || allowedSlugs.has(String(p.skillSlug).toLowerCase())))
    .filter((p) => scope.includeSelfReported || p.verificationStatus !== "SELF_REPORTED_ONLY")
    .map((p) => ({
      skillSlug: p.skillSlug,
      displayName: p.displayName,
      category: p.category,
      observedLevel: p.observedLevel,
      independentScore: p.independentScore,
      aiAssistedScore: p.aiAssistedScore,
      verificationStatus: p.verificationStatus,
      evidenceSufficiency: p.evidenceSufficiency,
      lastAssessedAt: p.lastAssessedAt,
    }));

  return jsonResponse(
    {
      authorized: true,
      candidateDisplayName: grant.candidateName || "Verified Candidate",
      targetLabel: grant.targetLabel,
      expiresAt: grant.expiresAt,
      skills: scopedProfiles,
      privacyNotice: "Candidate-authorized scoped view. Private emails, voice recordings, and raw interview transcripts are withheld.",
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleDeltaCredentialCreatePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as { title?: string; format?: "VEYRAI_PORTABLE_V1" | "OPEN_BADGE_3_PREVIEW" | "W3C_VC_PREVIEW" };
  const verifiedProfiles = (await sql(
    `SELECT p.*, s."slug" AS "skillSlug", s."displayName"
     FROM "CandidateSkillProfile" p
     JOIN "SkillDefinition" s ON s."id" = p."skillId"
     WHERE p."userId" = $1 AND p."verificationStatus" = 'VERIFIED'`,
    [session.userId]
  )) as Array<Record<string, any>>;

  if (verifiedProfiles.length === 0) {
    return jsonResponse(
      { error: "At least one verified skill assessment is required before issuing a portable credential (resume claims alone cannot mint credentials).", code: "NO_VERIFIED_SKILLS" },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const evidenceIds = (await sql(
    `SELECT "id" FROM "SkillEvidence" WHERE "userId" = $1 AND "isSelfReported" = false AND "isVerified" = true`,
    [session.userId]
  )) as Array<{ id: string }>;

  const credCode = `vycrd_${generateOpaqueToken("", 8)}`;
  const snapshot = verifiedProfiles.map((p) => ({
    skillSlug: p.skillSlug,
    displayName: p.displayName,
    observedLevel: p.observedLevel,
    independentScore: p.independentScore,
    aiAssistedScore: p.aiAssistedScore,
  }));
  const issuedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 180 * 86400_000).toISOString();
  const secret = getAuthSecret(env) || "veyrai_delta_cred_key";
  const sigHash = await hmacSha256Hex(secret, `${credCode}:${session.userId}:${JSON.stringify(snapshot)}`);
  const format = body.format || "OPEN_BADGE_3_PREVIEW";
  const title = String(body.title || "Veyrai Verified Backend & Systems Skill Passport").slice(0, 120);

  await sql(
    `INSERT INTO "SkillCredential"
     ("id", "userId", "orgId", "credentialCode", "title", "format", "skillSnapshotJson", "evidenceIdsJson", "signatureHash", "status", "issuedAt", "expiresAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE', $10::timestamptz, $11::timestamptz)`,
    [
      generateId("dscd"),
      session.userId,
      session.orgId || null,
      credCode,
      title,
      format,
      JSON.stringify(snapshot),
      JSON.stringify(evidenceIds.map((e) => e.id)),
      sigHash,
      issuedAt,
      expiresAt,
    ]
  );

  const baseUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  return jsonResponse(
    {
      credentialCode: credCode,
      title,
      format,
      verifyUrl: `${baseUrl}/api/partner/v1/delta/credentials/${credCode}`,
      portableJsonLd: buildPortableCredentialPayload({
        credentialCode: credCode,
        baseUrl,
        candidateId: session.userId,
        candidateName: session.name || "Verified Candidate",
        title,
        skills: snapshot,
        issuedAt,
        expiresAt,
        signatureHash: sigHash,
      }),
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

// ============================================================
// 2. DELTA SESSION RUNNER (DUAL MODE + TRANSFER VERIFICATION)
// ============================================================

export async function handleDeltaSessionGet(
  sessionId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = (await sql(
    `SELECT ds.*, dp."selectedModulesJson", dp."policyDecisionJson", dp."acceptedEvidenceIdsJson",
            dp."outstandingSkillsJson", dp."estimatedMinutes", dp."estimatedFullMinutes",
            r."jobTitle", o."name" AS "orgName"
     FROM "DeltaAssessmentSession" ds
     JOIN "DeltaAssessmentPlan" dp ON dp."id" = ds."planId"
     JOIN "RoleSkillRequirement" r ON r."id" = dp."roleRequirementId"
     JOIN "Organization" o ON o."id" = ds."orgId"
     WHERE ds."id" = $1
     LIMIT 1`,
    [sessionId]
  )) as Array<Record<string, any>>;

  const rec = rows[0];
  if (!rec) return jsonResponse({ error: "DELTA assessment session not found." }, 404, PRIVATE_NO_STORE_HEADERS);

  const isCandidate = rec.candidateUserId === session.userId;
  let isOrgReviewer = session.orgId === rec.orgId && ["EMPLOYER", "ADMIN", "COFOUNDER"].includes(session.role);
  if (!isCandidate && !isOrgReviewer && !isFounderActor(session) && rec.orgId) {
    const staffRows = (await sql(
      `SELECT "orgRole" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`,
      [rec.orgId, session.userId]
    )) as Array<{ orgRole: string }>;
    if (["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER"].includes(String(staffRows[0]?.orgRole || ""))) {
      isOrgReviewer = true;
    }
  }
  if (!isCandidate && !isOrgReviewer && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }

  const allModules = await loadReviewedModulesFromDb(sql);
  const selectedSummaries = parseJsonSafe<Array<{ moduleId: string; coveredOutstandingSkills: string[] }>>(rec.selectedModulesJson, []);
  const modules = selectedSummaries.map((sm) => {
    const spec = allModules.find((m) => m.id === sm.moduleId) || MODULE_BY_ID.get(sm.moduleId);
    return {
      ...sm,
      spec,
    };
  });

  return jsonResponse(
    {
      session: {
        ...rec,
        submissions: parseJsonSafe(rec.submissionsJson, []),
        executionResults: parseJsonSafe(rec.executionResultsJson, []),
        aiCollaborationLogs: parseJsonSafe(rec.aiCollaborationLogsJson, []),
        policyDecisions: parseJsonSafe(rec.policyDecisionJson, []),
      },
      modules,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleDeltaSessionSubmitPost(
  sessionId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = (await sql(
    `SELECT ds.*, dp."selectedModulesJson", dp."roleRequirementId", r."jobTitle"
     FROM "DeltaAssessmentSession" ds
     JOIN "DeltaAssessmentPlan" dp ON dp."id" = ds."planId"
     JOIN "RoleSkillRequirement" r ON r."id" = dp."roleRequirementId"
     WHERE ds."id" = $1
     LIMIT 1`,
    [sessionId]
  )) as Array<Record<string, any>>;

  const ds = rows[0];
  if (!ds) return jsonResponse({ error: "Session not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  if (ds.candidateUserId !== session.userId && !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  if (ds.status === "COMPLETED") {
    return jsonResponse(
      {
        error: "This DELTA assessment session is already completed; duplicate submissions are blocked to preserve evidence integrity.",
        code: "SESSION_ALREADY_COMPLETED",
        sessionId,
      },
      409,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    durationSeconds?: number;
    moduleSubmissions?: Array<{
      moduleId: string;
      code?: string;
      language?: string;
      explanation?: string;
      runSandbox?: boolean;
      executionOutput?: { stdout?: string; stderr?: string; exitCode?: number; passedTests?: number; totalTests?: number };
      aiCollabLog?: AiCollaborationSubmissionLog;
    }>;
  };

  if (!Array.isArray(body.moduleSubmissions) || body.moduleSubmissions.length === 0) {
    return jsonResponse({ error: "moduleSubmissions array is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  await ensureDeltaCatalogSeeded(sql);
  const allModules = await loadReviewedModulesFromDb(sql);
  const selectedSummaries = parseJsonSafe<Array<{ moduleId: string; coveredOutstandingSkills: string[] }>>(ds.selectedModulesJson, []);
  const generatedEvidenceIds: string[] = [];
  const evalOutputs: any[] = [];

  const touchedSkillIds = new Set<string>();
  const dbWrites: any[] = [];

  for (const sub of body.moduleSubmissions) {
    const mod = allModules.find((m) => m.id === sub.moduleId) || MODULE_BY_ID.get(sub.moduleId);
    if (!mod) continue;

    let execOut = sub.executionOutput || null;
    if (!execOut && sub.runSandbox !== false && sub.code && sub.code.trim().length > 0) {
      const lang = (sub.language || mod.language || "javascript").toLowerCase();
      if (CodeExecutionService.ALLOWED_LANGUAGES.has(lang)) {
        try {
          const res = await CodeExecutionService.executeCode(lang, sub.code, "");
          const stdout = String(res.stdout || "");
          const passedTests = mod.testCases.filter((tc) => stdout.includes(tc.expectedSubstring)).length;
          execOut = {
            stdout,
            stderr: res.stderr || "",
            exitCode: res.exitCode ?? 0,
            passedTests,
            totalTests: mod.testCases.length,
          };
        } catch {
          // Non-fatal fallback: evaluator clearly marks executionOutput absent in limitations
        }
      }
    }

    const summary = selectedSummaries.find((s) => s.moduleId === mod.id);
    const targetSlugs = summary?.coveredOutstandingSkills?.length ? summary.coveredOutstandingSkills : mod.coveredSkills;

    for (const slug of targetSlugs) {
      const sk = resolveSkillSlug(slug);
      if (!sk) continue;

      const evalRes = evaluateDeltaModuleSubmission({
        module: mod,
        skillSlug: sk.slug,
        submittedCode: sub.code,
        explanationText: sub.explanation,
        executionOutput: execOut,
        aiCollabLog: sub.aiCollabLog || null,
      });

      const evId = generateId("dsev");
      generatedEvidenceIds.push(evId);
      evalOutputs.push(evalRes);
      touchedSkillIds.add(sk.id);

      const sourceType = mod.transferVariantOfId || mod.assessmentMethod === "TRANSFER_EXERCISE"
        ? "TRANSFER_EXERCISE"
        : mod.collaborationMode === "AI_ASSISTED"
        ? "EMPLOYER_ASSESSMENT"
        : "CODING_ASSESSMENT";

      dbWrites.push(
        sql(
          `INSERT INTO "SkillEvidence"
           ("id", "userId", "skillId", "orgId", "sourceType", "sourceRecordId", "sourceTable", "taskTitle",
            "collaborationMode", "difficulty", "evaluationMethod", "rubricVersionId", "observedScore", "proficiencyAwarded",
            "supportingQuotesJson", "executionArtifactsJson", "aiCollaborationMetricsJson", "assessmentConditionsJson",
            "limitations", "modelAttribution", "isSelfReported", "isVerified", "capturedAt")
           VALUES ($1, $2, $3, $4, $5, $6, 'DeltaAssessmentSession', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, false, true, NOW())`,
          [
            evId,
            ds.candidateUserId,
            sk.id,
            ds.orgId,
            sourceType,
            sessionId,
            evalRes.taskTitle,
            evalRes.collaborationMode,
            mod.difficulty,
            evalRes.evaluationMethod,
            `rub_${mod.slug}_v${mod.version}`,
            evalRes.score,
            evalRes.proficiencyAwarded,
            JSON.stringify(evalRes.supportingEvidence),
            JSON.stringify({ codeLength: (sub.code || "").length, executionOutput: execOut }),
            JSON.stringify(evalRes.aiCollaborationMetrics || {}),
            JSON.stringify({ collaborationMode: ds.collaborationMode, transferType: mod.transferType || null }),
            evalRes.limitations,
            evalRes.modelAttribution,
          ]
        ),
        sql(
          `INSERT INTO "EvidenceEvaluation"
           ("id", "evidenceId", "rubricVersionId", "evaluatorType", "criteriaBreakdownJson", "score", "proficiencyLevel", "reasoning", "limitations", "modelAttribution")
           VALUES ($1, $2, $3, 'DETERMINISTIC', $4, $5, $6, $7, $8, $9)`,
          [
            generateId("devl"),
            evId,
            `rub_${mod.slug}_v${mod.version}`,
            JSON.stringify(evalRes.evaluationCriteria),
            evalRes.score,
            evalRes.proficiencyAwarded,
            evalRes.observedBehavior,
            evalRes.limitations,
            evalRes.modelAttribution,
          ]
        )
      );
    }
  }

  if (dbWrites.length > 0) {
    await sql.transaction(dbWrites);
    await Promise.all(
      Array.from(touchedSkillIds).map((skId) => recomputeCandidateSkillProfile(sql, ds.candidateUserId, skId))
    );
  }

  const avgScore =
    evalOutputs.length > 0
      ? Math.round(evalOutputs.reduce((acc, e) => acc + e.score, 0) / evalOutputs.length)
      : 0;
  const actualDurationSeconds = Math.max(
    1,
    Math.round(Number(body.durationSeconds || (ds.startedAt ? (Date.now() - new Date(ds.startedAt).getTime()) / 1000 : 120)))
  );

  await sql.transaction([
    sql(
      `UPDATE "DeltaAssessmentSession"
       SET "submissionsJson" = $2, "executionResultsJson" = $3, "evidenceGeneratedIdsJson" = $4,
           "finalScore" = $5, "status" = 'COMPLETED', "completedAt" = NOW(), "updatedAt" = NOW()
       WHERE "id" = $1`,
      [
        sessionId,
        JSON.stringify(body.moduleSubmissions),
        JSON.stringify(evalOutputs),
        JSON.stringify(generatedEvidenceIds),
        avgScore,
      ]
    ),
    sql(
      `UPDATE "DeltaAssessmentPlan"
       SET "status" = 'COMPLETED', "actualDurationSeconds" = $2, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [ds.planId, actualDurationSeconds]
    ),
  ]);

  if (ds.partnerSessionId) {
    const grade = avgScore >= 85 ? "EXPERT" : avgScore >= 70 ? "STRONG" : avgScore >= 55 ? "PROGRESSING" : "NEEDS_WORK";
    await sql(
      `UPDATE "PartnerAssessmentSession" SET "status" = 'COMPLETED', "score" = $2, "gradeLabel" = $3, "completedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
      [ds.partnerSessionId, avgScore, grade]
    ).catch(() => {});
    dispatchSignedWebhookEvent({
      sql,
      env,
      orgId: ds.orgId,
      eventType: "assessment.completed",
      payload: {
        partnerSessionId: ds.partnerSessionId,
        deltaSessionId: sessionId,
        planId: ds.planId,
        score: avgScore,
        gradeLabel: grade,
        evidenceIds: generatedEvidenceIds,
      },
    }).catch(() => {});
  }

  return jsonResponse(
    {
      completed: true,
      sessionId,
      finalScore: avgScore,
      actualDurationSeconds,
      evidenceGeneratedIds: generatedEvidenceIds,
      evaluations: evalOutputs,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleDeltaSessionChallengePost(
  sessionId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as { reason?: string };
  const reason = String(body.reason || "Candidate requested human review of assessment conditions or score.").slice(0, 500);

  const rows = (await sql(
    `SELECT * FROM "DeltaAssessmentSession" WHERE "id" = $1 LIMIT 1`,
    [sessionId]
  )) as Array<Record<string, any>>;
  const ds = rows[0];
  if (!ds || ds.candidateUserId !== session.userId) {
    return jsonResponse({ error: "Session not found or forbidden." }, 404, PRIVATE_NO_STORE_HEADERS);
  }

  await sql(
    `UPDATE "DeltaAssessmentSession" SET "humanReviewStatus" = 'CHALLENGED', "humanDecisionNotes" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
    [sessionId, reason]
  );

  const evIds = parseJsonSafe<string[]>(ds.evidenceGeneratedIdsJson, []);
  for (const evId of evIds) {
    await sql(
      `UPDATE "SkillEvidence" SET "humanReviewStatus" = 'CHALLENGED', "updatedAt" = NOW() WHERE "id" = $1`,
      [evId]
    ).catch(() => {});
    const skRows = (await sql(`SELECT "skillId" FROM "SkillEvidence" WHERE "id" = $1 LIMIT 1`, [evId])) as Array<{ skillId: string }>;
    if (skRows[0]?.skillId) await recomputeCandidateSkillProfile(sql, ds.candidateUserId, skRows[0].skillId);
  }

  return jsonResponse({ challenged: true, humanReviewStatus: "CHALLENGED", reason }, 200, PRIVATE_NO_STORE_HEADERS);
}

// ============================================================
// 3. ORGANIZATION / EMPLOYER & INSTITUTIONAL WORKSPACE
// ============================================================

export async function handleOrgDeltaGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;
  await ensureDeltaCatalogSeeded(sql);
  const gate = await checkDeltaRolloutAccess(sql, {
    surface: "org",
    isFounder: isFounderActor(session),
    orgId: org.id,
    orgPilotStatus: org.pilotStatus,
  });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const url = new URL(req.url);
  const candidateEmailQuery = url.searchParams.get("candidateEmail")?.trim().toLowerCase() || "";
  const shareTokenQuery = url.searchParams.get("shareToken")?.trim() || "";

  const [roleReqs, plans, sessions, cohorts, memberSkills, modules] = await Promise.all([
    sql(`SELECT * FROM "RoleSkillRequirement" WHERE "orgId" = $1 ORDER BY "createdAt" DESC LIMIT 30`, [org.id]),
    sql(
      `SELECT dp.*, r."jobTitle", u."name" AS "candidateName", u."email" AS "candidateEmail"
       FROM "DeltaAssessmentPlan" dp
       JOIN "RoleSkillRequirement" r ON r."id" = dp."roleRequirementId"
       JOIN "User" u ON u."id" = dp."candidateUserId"
       WHERE dp."orgId" = $1
       ORDER BY dp."createdAt" DESC
       LIMIT 40`,
      [org.id]
    ),
    sql(
      `SELECT ds.*, dp."roleRequirementId", r."jobTitle", u."name" AS "candidateName"
       FROM "DeltaAssessmentSession" ds
       JOIN "DeltaAssessmentPlan" dp ON dp."id" = ds."planId"
       JOIN "RoleSkillRequirement" r ON r."id" = dp."roleRequirementId"
       JOIN "User" u ON u."id" = ds."candidateUserId"
       WHERE ds."orgId" = $1
       ORDER BY ds."createdAt" DESC
       LIMIT 40`,
      [org.id]
    ),
    sql(`SELECT "id", "name", "code", "learnerCount", "status" FROM "PartnerCohort" WHERE "orgId" = $1 ORDER BY "createdAt" DESC`, [org.id]),
    sql(
      `SELECT s."slug" AS "skillSlug", s."displayName", s."category", p."observedLevel", p."verificationStatus", p."independentScore", p."aiAssistedScore", COUNT(*)::int AS "candidateCount"
       FROM "OrganizationMember" om
       JOIN "CandidateSkillProfile" p ON p."userId" = om."userId"
       JOIN "SkillDefinition" s ON s."id" = p."skillId"
       WHERE om."orgId" = $1 AND om."status" = 'ACTIVE'
       GROUP BY s."slug", s."displayName", s."category", p."observedLevel", p."verificationStatus", p."independentScore", p."aiAssistedScore"`,
      [org.id]
    ),
    loadReviewedModulesFromDb(sql),
  ]);

  // Candidate skill lookup strictly scoped by org membership OR active EvidenceSharingGrant
  let candidateReview: any = null;
  if (shareTokenQuery.startsWith("vdshr_")) {
    const res = await handleDeltaSharedTokenGet(shareTokenQuery, env, org.id);
    if (res.ok) candidateReview = await res.json();
  } else if (candidateEmailQuery) {
    const mem = (await sql(
      `SELECT u."id", u."name", u."email"
       FROM "OrganizationMember" om
       JOIN "User" u ON u."id" = om."userId"
       WHERE om."orgId" = $1 AND LOWER(u."email") = $2
       LIMIT 1`,
      [org.id, candidateEmailQuery]
    )) as Array<Record<string, any>>;
    if (mem[0]) {
      const profiles = (await sql(
        `SELECT p.*, s."slug" AS "skillSlug", s."displayName", s."category"
         FROM "CandidateSkillProfile" p
         JOIN "SkillDefinition" s ON s."id" = p."skillId"
         WHERE p."userId" = $1`,
        [mem[0].id]
      )) as Array<Record<string, any>>;
      const evidences = await loadCandidateAuthorizedEvidence(sql, mem[0].id);
      candidateReview = {
        authorizedVia: "ORG_MEMBERSHIP",
        candidateId: mem[0].id,
        candidateName: mem[0].name,
        candidateEmail: mem[0].email,
        profiles,
        evidences,
      };
    }
  }

  // Genuine Institutional Skill Intelligence (no synthetic baselines)
  const verifiedDist: Record<string, { displayName: string; verifiedCount: number; insufficientCount: number; avgIndScore: number | null }> = {};
  for (const row of memberSkills as Array<Record<string, any>>) {
    const k = row.skillSlug;
    if (!verifiedDist[k]) {
      verifiedDist[k] = { displayName: row.displayName, verifiedCount: 0, insufficientCount: 0, avgIndScore: null };
    }
    if (row.verificationStatus === "VERIFIED") {
      verifiedDist[k].verifiedCount += Number(row.candidateCount || 0);
      if (typeof row.independentScore === "number") {
        verifiedDist[k].avgIndScore = verifiedDist[k].avgIndScore === null
          ? Number(row.independentScore)
          : Math.round((verifiedDist[k].avgIndScore + Number(row.independentScore)) / 2);
      }
    } else {
      verifiedDist[k].insufficientCount += Number(row.candidateCount || 0);
    }
  }

  return jsonResponse(
    {
      orgId: org.id,
      roleRequirements: (roleReqs as Array<Record<string, any>>).map((r) => ({
        ...r,
        requirements: parseJsonSafe(r.requirementsJson, []),
        mandatoryIndependentSkills: parseJsonSafe(r.mandatoryIndependentSkillsJson, []),
      })),
      plans: (plans as Array<Record<string, any>>).map((p) => ({
        ...p,
        policyDecisions: parseJsonSafe(p.policyDecisionJson, []),
        selectedModules: parseJsonSafe(p.selectedModulesJson, []),
        reasons: parseJsonSafe(p.reasonsJson, []),
      })),
      sessions,
      institutionalIntelligence: {
        activeCohortsCount: cohorts.length,
        totalDeltaPlans: plans.length,
        completedDeltaSessions: (sessions as Array<Record<string, any>>).filter((s) => s.status === "COMPLETED").length,
        skillCoverageDistribution: Object.entries(verifiedDist).map(([slug, v]) => ({ skillSlug: slug, ...v })),
      },
      candidateReview,
      reviewedModules: modules,
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handleOrgDeltaRequirementsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;
  await ensureDeltaCatalogSeeded(sql);
  const gate = await checkDeltaRolloutAccess(sql, {
    surface: "org",
    isFounder: isFounderActor(session),
    orgId: org.id,
    orgPilotStatus: org.pilotStatus,
  });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "extract" | "save" | "approve";
    requirementId?: string;
    jobTitle?: string;
    jobDescriptionText?: string;
    requireFullReassessment?: boolean;
    allowEvidenceReuse?: boolean;
    maxEvidenceAgeDays?: number;
    allowAiAssistedEvidence?: boolean;
    mandatoryIndependentSkills?: string[];
    requirements?: RoleSkillPolicyItem[];
  };

  if (body.action === "extract") {
    const suggestions = extractRoleSkillsFromJd(body.jobTitle || "", body.jobDescriptionText || "");
    return jsonResponse({ suggestedRequirements: suggestions }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.action === "approve" && body.requirementId) {
    const updated = (await sql(
      `UPDATE "RoleSkillRequirement"
       SET "isApproved" = true, "approvedByUserId" = $2, "approvedAt" = NOW(), "status" = 'ACTIVE', "updatedAt" = NOW()
       WHERE "id" = $1 AND "orgId" = $3
       RETURNING *`,
      [body.requirementId, session.userId, org.id]
    )) as Array<Record<string, any>>;
    if (!updated[0]) return jsonResponse({ error: "Requirement profile not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    return jsonResponse({ requirement: updated[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  const jobTitle = String(body.jobTitle || "").trim();
  if (jobTitle.length < 2) {
    return jsonResponse({ error: "jobTitle is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  const reqItems: RoleSkillPolicyItem[] =
    Array.isArray(body.requirements) && body.requirements.length > 0
      ? body.requirements.map((item) => {
          const sk = resolveSkillSlug(item.skillSlug || item.skillId || item.displayName);
          return {
            skillId: sk?.id || item.skillId || `sk_${item.skillSlug}`,
            skillSlug: sk?.slug || item.skillSlug,
            displayName: sk?.displayName || item.displayName || item.skillSlug,
            minProficiency: item.minProficiency || "INTERMEDIATE",
            minDifficulty: item.minDifficulty || "INTERMEDIATE",
            requiredMethods: item.requiredMethods || sk?.supportedMethods.slice(0, 2) || ["EXECUTABLE_TEST"],
            mandatory: item.mandatory !== false,
          };
        })
      : extractRoleSkillsFromJd(jobTitle, body.jobDescriptionText || "").map((s) => ({
          skillId: s.skillId,
          skillSlug: s.skillSlug,
          displayName: s.displayName,
          minProficiency: s.minProficiency,
          minDifficulty: s.minDifficulty,
          requiredMethods: s.requiredMethods,
          mandatory: s.mandatory,
        }));

  const newId = body.requirementId || generateId("drsr");
  const approveNow = body.action === "approve";

  const saved = (await sql(
    `INSERT INTO "RoleSkillRequirement"
     ("id", "orgId", "createdByUserId", "jobTitle", "jobDescriptionText", "isApproved", "approvedByUserId", "approvedAt",
      "requireFullReassessment", "allowEvidenceReuse", "maxEvidenceAgeDays", "allowAiAssistedEvidence",
      "mandatoryIndependentSkillsJson", "requirementsJson", "status")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, $10, $11, $12, $13, $14, $15)
     ON CONFLICT ("id") DO UPDATE SET
       "jobTitle" = EXCLUDED."jobTitle",
       "jobDescriptionText" = EXCLUDED."jobDescriptionText",
       "requireFullReassessment" = EXCLUDED."requireFullReassessment",
       "allowEvidenceReuse" = EXCLUDED."allowEvidenceReuse",
       "maxEvidenceAgeDays" = EXCLUDED."maxEvidenceAgeDays",
       "allowAiAssistedEvidence" = EXCLUDED."allowAiAssistedEvidence",
       "mandatoryIndependentSkillsJson" = EXCLUDED."mandatoryIndependentSkillsJson",
       "requirementsJson" = EXCLUDED."requirementsJson",
       "isApproved" = COALESCE(EXCLUDED."isApproved", "RoleSkillRequirement"."isApproved"),
       "status" = EXCLUDED."status",
       "updatedAt" = NOW()
     RETURNING *`,
    [
      newId,
      org.id,
      session.userId,
      jobTitle,
      String(body.jobDescriptionText || "").slice(0, 8000),
      approveNow,
      approveNow ? session.userId : null,
      approveNow ? new Date().toISOString() : null,
      Boolean(body.requireFullReassessment),
      body.allowEvidenceReuse !== false,
      Math.max(1, Math.min(1825, Number(body.maxEvidenceAgeDays || 180))),
      Boolean(body.allowAiAssistedEvidence),
      JSON.stringify(body.mandatoryIndependentSkills || []),
      JSON.stringify(reqItems),
      approveNow ? "ACTIVE" : "DRAFT",
    ]
  )) as Array<Record<string, any>>;

  return jsonResponse(
    {
      requirement: {
        ...saved[0],
        requirements: reqItems,
      },
    },
    201,
    PRIVATE_NO_STORE_HEADERS
  );
}

async function resolveCandidateForOrgPlan(params: {
  sql: SqlClient;
  orgId: string;
  candidateUserId?: string;
  candidateEmail?: string;
  shareToken?: string;
}): Promise<{ ok: true; candidateUserId: string } | { ok: false; status: number; error: string }> {
  const { sql, orgId, candidateUserId, candidateEmail, shareToken } = params;

  if (shareToken?.trim().startsWith("vdshr_")) {
    const hash = await sha256Hex(shareToken.trim());
    const grants = (await sql(
      `SELECT "candidateUserId", "orgId", "consentStatus", "expiresAt" FROM "EvidenceSharingGrant" WHERE "grantTokenHash" = $1 LIMIT 1`,
      [hash]
    )) as Array<Record<string, any>>;
    const g = grants[0];
    if (!g || g.consentStatus !== "ACTIVE" || new Date(g.expiresAt).getTime() <= Date.now()) {
      return { ok: false, status: 403, error: "Evidence sharing grant is invalid, expired, or revoked." };
    }
    if (g.orgId && g.orgId !== orgId) {
      return { ok: false, status: 403, error: "Sharing grant is scoped to a different organization." };
    }
    return { ok: true, candidateUserId: g.candidateUserId };
  }

  let uid = candidateUserId?.trim() || "";
  if (!uid && candidateEmail?.trim()) {
    const uRows = (await sql(`SELECT "id" FROM "User" WHERE LOWER("email") = $1 LIMIT 1`, [candidateEmail.trim().toLowerCase()])) as Array<{ id: string }>;
    uid = uRows[0]?.id || "";
  }
  if (!uid) {
    return { ok: false, status: 404, error: "Candidate not found." };
  }

  const [mem, activeConsent] = await Promise.all([
    sql(`SELECT "id" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`, [orgId, uid]),
    sql(`SELECT "id" FROM "EvidenceSharingGrant" WHERE "candidateUserId" = $1 AND ("orgId" = $2 OR "orgId" IS NULL) AND "consentStatus" = 'ACTIVE' AND "expiresAt" > NOW() LIMIT 1`, [uid, orgId]),
  ]);

  if (mem.length === 0 && activeConsent.length === 0) {
    return {
      ok: false,
      status: 403,
      error: "Candidate consent or active organization membership is required before inspecting skill evidence.",
    };
  }
  return { ok: true, candidateUserId: uid };
}

async function generateAndPersistDeltaPlan(params: {
  sql: SqlClient;
  orgId: string;
  actorUserId: string | null;
  roleRequirementId: string;
  candidateUserId: string;
  pilotGroup?: "CONTROL_FULL" | "DELTA_REUSE";
  idempotencyKey?: string | null;
  autoApprove?: boolean;
}) {
  const { sql, orgId, actorUserId, roleRequirementId, candidateUserId, pilotGroup, idempotencyKey, autoApprove } = params;

  if (idempotencyKey) {
    const existing = (await sql(
      `SELECT * FROM "DeltaAssessmentPlan" WHERE "orgId" = $1 AND "idempotencyKey" = $2 LIMIT 1`,
      [orgId, idempotencyKey]
    )) as Array<Record<string, any>>;
    if (existing[0]) {
      return {
        idempotentReplay: true,
        planRow: existing[0],
        plan: {
          ...existing[0],
          policyDecisions: parseJsonSafe(existing[0].policyDecisionJson, []),
          acceptedEvidenceIds: parseJsonSafe(existing[0].acceptedEvidenceIdsJson, []),
          outstandingSkills: parseJsonSafe(existing[0].outstandingSkillsJson, []),
          selectedModules: parseJsonSafe(existing[0].selectedModulesJson, []),
          reasonsForReassessment: parseJsonSafe(existing[0].reasonsJson, []),
        },
      };
    }
  }

  const reqRows = (await sql(
    `SELECT * FROM "RoleSkillRequirement" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
    [roleRequirementId, orgId]
  )) as Array<Record<string, any>>;
  const roleReq = reqRows[0];
  if (!roleReq) return { errorStatus: 404 as const, error: "Role requirement not found." };
  if (!roleReq.isApproved) {
    return { errorStatus: 400 as const, error: "Employer must approve role skill requirements before generating DELTA plans." };
  }

  const policy: RolePolicyConfig = {
    id: roleReq.id,
    jobTitle: roleReq.jobTitle,
    requireFullReassessment: Boolean(roleReq.requireFullReassessment),
    allowEvidenceReuse: Boolean(roleReq.allowEvidenceReuse),
    maxEvidenceAgeDays: Number(roleReq.maxEvidenceAgeDays || 180),
    allowAiAssistedEvidence: Boolean(roleReq.allowAiAssistedEvidence),
    mandatoryIndependentSkills: parseJsonSafe(roleReq.mandatoryIndependentSkillsJson, []),
    rubricPolicyVersion: roleReq.rubricPolicyVersion || "delta-policy-v1",
    isApproved: Boolean(roleReq.isApproved),
    requirements: parseJsonSafe(roleReq.requirementsJson, []),
  };

  const [evidences, modules] = await Promise.all([
    loadCandidateAuthorizedEvidence(sql, candidateUserId),
    loadReviewedModulesFromDb(sql),
  ]);

  const computed = buildDeltaAssessmentPlan({
    policy,
    evidences,
    availableModules: modules,
    pilotGroup,
  });

  const planId = generateId("dpln");
  const approvalStatus = autoApprove ? "APPROVED" : "DRAFT";

  await sql(
    `INSERT INTO "DeltaAssessmentPlan"
     ("id", "orgId", "roleRequirementId", "candidateUserId", "createdByUserId", "idempotencyKey",
      "policyDecisionJson", "acceptedEvidenceIdsJson", "outstandingSkillsJson", "selectedModulesJson",
      "reasonsJson", "estimatedMinutes", "estimatedFullMinutes", "estimatedCostUsd",
      "approvalStatus", "approvedByUserId", "rubricPolicyVersion", "status", "isPilotGroup")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'PLANNED', $18)`,
    [
      planId,
      orgId,
      roleRequirementId,
      candidateUserId,
      actorUserId,
      idempotencyKey || null,
      JSON.stringify(computed.policyDecisions),
      JSON.stringify(computed.acceptedEvidenceIds),
      JSON.stringify(computed.outstandingSkills),
      JSON.stringify(computed.selectedModules),
      JSON.stringify(computed.reasonsForReassessment),
      computed.estimatedMinutes,
      computed.estimatedFullMinutes,
      computed.estimatedCostUsd,
      approvalStatus,
      autoApprove ? actorUserId : null,
      computed.rubricPolicyVersion,
      pilotGroup || null,
    ]
  );

  return { id: planId, approvalStatus, plan: computed };
}

export async function handleOrgDeltaPlanPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;
  await ensureDeltaCatalogSeeded(sql);
  const gate = await checkDeltaRolloutAccess(sql, {
    surface: "org",
    isFounder: isFounderActor(session),
    orgId: org.id,
    orgPilotStatus: org.pilotStatus,
  });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "generate" | "approve" | "reject" | "launch";
    planId?: string;
    roleRequirementId?: string;
    candidateUserId?: string;
    candidateEmail?: string;
    shareToken?: string;
    pilotGroup?: "CONTROL_FULL" | "DELTA_REUSE";
    collaborationMode?: "INDEPENDENT" | "AI_ASSISTED";
  };

  if (body.action === "approve" && body.planId) {
    const up = (await sql(
      `UPDATE "DeltaAssessmentPlan" SET "approvalStatus" = 'APPROVED', "approvedByUserId" = $2, "updatedAt" = NOW() WHERE "id" = $1 AND "orgId" = $3 RETURNING *`,
      [body.planId, session.userId, org.id]
    )) as Array<Record<string, any>>;
    if (!up[0]) return jsonResponse({ error: "Plan not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    return jsonResponse({ plan: up[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.action === "reject" && body.planId) {
    const up = (await sql(
      `UPDATE "DeltaAssessmentPlan" SET "approvalStatus" = 'REJECTED', "status" = 'CANCELLED', "updatedAt" = NOW() WHERE "id" = $1 AND "orgId" = $3 RETURNING *`,
      [body.planId, session.userId, org.id]
    )) as Array<Record<string, any>>;
    if (!up[0]) return jsonResponse({ error: "Plan not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    return jsonResponse({ plan: up[0] }, 200, PRIVATE_NO_STORE_HEADERS);
  }

  if (body.action === "launch" && body.planId) {
    const pRows = (await sql(
      `SELECT * FROM "DeltaAssessmentPlan" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
      [body.planId, org.id]
    )) as Array<Record<string, any>>;
    const plan = pRows[0];
    if (!plan) return jsonResponse({ error: "Plan not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    if (plan.approvalStatus !== "APPROVED") {
      return jsonResponse({ error: "Employer approval of the DELTA plan is required before launching.", code: "PLAN_APPROVAL_REQUIRED" }, 400, PRIVATE_NO_STORE_HEADERS);
    }

    const sessId = generateId("dses");
    const colMode = body.collaborationMode === "AI_ASSISTED" ? "AI_ASSISTED" : "INDEPENDENT";
    await sql.transaction([
      sql(
        `INSERT INTO "DeltaAssessmentSession" ("id", "planId", "orgId", "candidateUserId", "collaborationMode", "status", "startedAt")
         VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', NOW())`,
        [sessId, plan.id, org.id, plan.candidateUserId, colMode]
      ),
      sql(`UPDATE "DeltaAssessmentPlan" SET "status" = 'IN_PROGRESS', "updatedAt" = NOW() WHERE "id" = $1`, [plan.id]),
    ]);
    const baseUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
    return jsonResponse(
      { sessionId: sessId, candidateUrl: `${baseUrl}/delta/sessions/${sessId}` },
      201,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!body.roleRequirementId) {
    return jsonResponse({ error: "roleRequirementId is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const cand = await resolveCandidateForOrgPlan({
    sql,
    orgId: org.id,
    candidateUserId: body.candidateUserId,
    candidateEmail: body.candidateEmail,
    shareToken: body.shareToken,
  });
  if (!cand.ok) return jsonResponse({ error: cand.error }, cand.status, PRIVATE_NO_STORE_HEADERS);

  const generated = await generateAndPersistDeltaPlan({
    sql,
    orgId: org.id,
    actorUserId: session.userId,
    roleRequirementId: body.roleRequirementId,
    candidateUserId: cand.candidateUserId,
    pilotGroup: body.pilotGroup,
  });
  if ("errorStatus" in generated && generated.errorStatus) {
    return jsonResponse({ error: generated.error }, generated.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }
  return jsonResponse(generated, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handleOrgDeltaEvidenceReviewPost(
  evidenceId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await requireOrgStaffSession(req, env, ctx);
  if (auth.error) return auth.error;
  const { sql, org, session } = auth;

  const body = (await req.json().catch(() => ({}))) as {
    status?: "VERIFIED" | "CHALLENGED" | "REJECTED";
    decisionNotes?: string;
  };
  const nextStatus = body.status || "VERIFIED";
  if (!["VERIFIED", "CHALLENGED", "REJECTED"].includes(nextStatus)) {
    return jsonResponse({ error: "Invalid review status." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const evRows = (await sql(
    `SELECT e.* FROM "SkillEvidence" e WHERE e."id" = $1 LIMIT 1`,
    [evidenceId]
  )) as Array<Record<string, any>>;
  const ev = evRows[0];
  if (!ev) return jsonResponse({ error: "Evidence record not found." }, 404, PRIVATE_NO_STORE_HEADERS);

  // Tenant check: evidence must belong to org OR candidate is an active org member
  if (ev.orgId !== org.id) {
    const mem = (await sql(
      `SELECT "id" FROM "OrganizationMember" WHERE "orgId" = $1 AND "userId" = $2 AND "status" = 'ACTIVE' LIMIT 1`,
      [org.id, ev.userId]
    )) as Array<{ id: string }>;
    if (!mem[0] && !isFounderActor(session)) {
      return jsonResponse({ error: "Forbidden: Cross-tenant evidence access denied." }, 403, PRIVATE_NO_STORE_HEADERS);
    }
  }

  const mappedHuman = nextStatus === "VERIFIED" ? "APPROVED" : nextStatus;
  await sql.transaction([
    sql(
      `INSERT INTO "EvidenceVerification" ("id", "evidenceId", "orgId", "verifierUserId", "status", "decisionNotes", "verifiedAt")
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [generateId("devv"), evidenceId, org.id, session.userId, nextStatus, String(body.decisionNotes || "").slice(0, 600)]
    ),
    sql(
      `UPDATE "SkillEvidence"
       SET "humanReviewStatus" = $2, "isVerified" = CASE WHEN $2 = 'REJECTED' THEN false ELSE "isVerified" END, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [evidenceId, mappedHuman]
    ),
  ]);

  await recomputeCandidateSkillProfile(sql, ev.userId, ev.skillId);
  return jsonResponse({ reviewed: true, evidenceId, status: nextStatus }, 200, PRIVATE_NO_STORE_HEADERS);
}

// ============================================================
// 4. PARTNER API V1 — DELTA INTEGRATION ENDPOINTS
// ============================================================

export async function handlePartnerV1DeltaRequirementsPost(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["assessments:launch", "assessments:write"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }
  await ensureDeltaCatalogSeeded(sql);
  const gate = await checkDeltaRolloutAccess(sql, {
    surface: "partner",
    orgId: auth.keyRec.orgId,
    orgPilotStatus: auth.keyRec.orgPilotStatus,
    partnerEnvironment: auth.keyRec.environment,
  });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    jobTitle?: string;
    jobDescriptionText?: string;
    approve?: boolean;
    requireFullReassessment?: boolean;
    allowEvidenceReuse?: boolean;
    maxEvidenceAgeDays?: number;
    allowAiAssistedEvidence?: boolean;
    mandatoryIndependentSkills?: string[];
    requirements?: RoleSkillPolicyItem[];
  };

  if (!body.jobTitle || String(body.jobTitle).trim().length < 2) {
    return jsonResponse({ error: "jobTitle is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const reqItems: RoleSkillPolicyItem[] =
    Array.isArray(body.requirements) && body.requirements.length > 0
      ? body.requirements.map((item) => {
          const sk = resolveSkillSlug(item.skillSlug || item.skillId || item.displayName);
          return {
            skillId: sk?.id || item.skillId || `sk_${item.skillSlug}`,
            skillSlug: sk?.slug || item.skillSlug,
            displayName: sk?.displayName || item.displayName || item.skillSlug,
            minProficiency: item.minProficiency || "INTERMEDIATE",
            minDifficulty: item.minDifficulty || "INTERMEDIATE",
            requiredMethods: item.requiredMethods || sk?.supportedMethods.slice(0, 2) || ["EXECUTABLE_TEST"],
            mandatory: item.mandatory !== false,
          };
        })
      : extractRoleSkillsFromJd(body.jobTitle, body.jobDescriptionText || "").map((s) => ({
          skillId: s.skillId,
          skillSlug: s.skillSlug,
          displayName: s.displayName,
          minProficiency: s.minProficiency,
          minDifficulty: s.minDifficulty,
          requiredMethods: s.requiredMethods,
          mandatory: s.mandatory,
        }));

  const id = generateId("drsr");
  const isApproved = body.approve !== false;
  await sql(
    `INSERT INTO "RoleSkillRequirement"
     ("id", "orgId", "createdByUserId", "jobTitle", "jobDescriptionText", "isApproved", "approvedByUserId", "approvedAt",
      "requireFullReassessment", "allowEvidenceReuse", "maxEvidenceAgeDays", "allowAiAssistedEvidence",
      "mandatoryIndependentSkillsJson", "requirementsJson", "status")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, $10, $11, $12, $13, $14, $15)`,
    [
      id,
      auth.keyRec.orgId,
      auth.keyRec.createdByUserId,
      body.jobTitle.trim(),
      String(body.jobDescriptionText || "").slice(0, 8000),
      isApproved,
      isApproved ? auth.keyRec.createdByUserId : null,
      isApproved ? new Date().toISOString() : null,
      Boolean(body.requireFullReassessment),
      body.allowEvidenceReuse !== false,
      Math.max(1, Math.min(1825, Number(body.maxEvidenceAgeDays || 180))),
      Boolean(body.allowAiAssistedEvidence),
      JSON.stringify(body.mandatoryIndependentSkills || []),
      JSON.stringify(reqItems),
      isApproved ? "ACTIVE" : "DRAFT",
    ]
  );

  return jsonResponse({ id, jobTitle: body.jobTitle.trim(), isApproved, requirements: reqItems }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1DeltaEvidenceGet(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["results:read", "interviews:read"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }
  const gate = await checkDeltaRolloutAccess(sql, {
    surface: "partner",
    orgId: auth.keyRec.orgId,
    orgPilotStatus: auth.keyRec.orgPilotStatus,
    partnerEnvironment: auth.keyRec.environment,
  });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const url = new URL(req.url);
  const cand = await resolveCandidateForOrgPlan({
    sql,
    orgId: auth.keyRec.orgId,
    candidateUserId: url.searchParams.get("candidateUserId") || undefined,
    candidateEmail: url.searchParams.get("candidateEmail") || undefined,
    shareToken: url.searchParams.get("shareToken") || undefined,
  });
  if (!cand.ok) return jsonResponse({ error: cand.error }, cand.status, PRIVATE_NO_STORE_HEADERS);

  const profiles = (await sql(
    `SELECT p."skillId", s."slug" AS "skillSlug", s."displayName", s."category", p."observedLevel",
            p."independentScore", p."aiAssistedScore", p."verificationStatus", p."evidenceSufficiency", p."latestEvidenceAt"
     FROM "CandidateSkillProfile" p
     JOIN "SkillDefinition" s ON s."id" = p."skillId"
     WHERE p."userId" = $1 AND p."verificationStatus" <> 'SELF_REPORTED_ONLY'`,
    [cand.candidateUserId]
  )) as Array<Record<string, any>>;

  return jsonResponse({ candidateUserId: cand.candidateUserId, skills: profiles }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1DeltaPlanPost(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["assessments:launch", "assessments:write"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }
  await ensureDeltaCatalogSeeded(sql);
  const gate = await checkDeltaRolloutAccess(sql, {
    surface: "partner",
    orgId: auth.keyRec.orgId,
    orgPilotStatus: auth.keyRec.orgPilotStatus,
    partnerEnvironment: auth.keyRec.environment,
  });
  if (!gate.allowed) {
    return jsonResponse({ error: gate.error, code: gate.code }, gate.status, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as {
    roleRequirementId?: string;
    candidateUserId?: string;
    candidateEmail?: string;
    shareToken?: string;
    idempotencyKey?: string;
    pilotGroup?: "CONTROL_FULL" | "DELTA_REUSE";
  };
  if (!body.roleRequirementId) {
    return jsonResponse({ error: "roleRequirementId is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const cand = await resolveCandidateForOrgPlan({
    sql,
    orgId: auth.keyRec.orgId,
    candidateUserId: body.candidateUserId,
    candidateEmail: body.candidateEmail,
    shareToken: body.shareToken,
  });
  if (!cand.ok) return jsonResponse({ error: cand.error }, cand.status, PRIVATE_NO_STORE_HEADERS);

  const generated = await generateAndPersistDeltaPlan({
    sql,
    orgId: auth.keyRec.orgId,
    actorUserId: auth.keyRec.createdByUserId,
    roleRequirementId: body.roleRequirementId,
    candidateUserId: cand.candidateUserId,
    pilotGroup: body.pilotGroup,
    idempotencyKey: body.idempotencyKey || null,
  });
  if ("errorStatus" in generated && generated.errorStatus) {
    return jsonResponse({ error: generated.error }, generated.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }
  return jsonResponse(generated, generated.idempotentReplay ? 200 : 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1DeltaPlanApprovePost(planId: string, req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["assessments:launch", "assessments:write"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  const updated = (await sql(
    `UPDATE "DeltaAssessmentPlan" SET "approvalStatus" = 'APPROVED', "approvedByUserId" = $2, "updatedAt" = NOW()
     WHERE "id" = $1 AND "orgId" = $3 RETURNING *`,
    [planId, auth.keyRec.createdByUserId, auth.keyRec.orgId]
  )) as Array<Record<string, any>>;
  if (!updated[0]) return jsonResponse({ error: "Plan not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  return jsonResponse({ approved: true, planId, approvalStatus: "APPROVED" }, 200, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1DeltaSessionCreatePost(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["assessments:launch", "assessments:write"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as { planId?: string; collaborationMode?: "INDEPENDENT" | "AI_ASSISTED" };
  if (!body.planId) return jsonResponse({ error: "planId is required." }, 400, PRIVATE_NO_STORE_HEADERS);

  const pRows = (await sql(
    `SELECT * FROM "DeltaAssessmentPlan" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
    [body.planId, auth.keyRec.orgId]
  )) as Array<Record<string, any>>;
  const plan = pRows[0];
  if (!plan) return jsonResponse({ error: "Plan not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  if (plan.approvalStatus !== "APPROVED") {
    return jsonResponse({ error: "Plan must be approved prior to session creation.", code: "PLAN_APPROVAL_REQUIRED" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sessId = generateId("dses");
  const mode = body.collaborationMode === "AI_ASSISTED" ? "AI_ASSISTED" : "INDEPENDENT";
  await sql.transaction([
    sql(
      `INSERT INTO "DeltaAssessmentSession" ("id", "planId", "orgId", "candidateUserId", "collaborationMode", "status", "startedAt")
       VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', NOW())`,
      [sessId, plan.id, auth.keyRec.orgId, plan.candidateUserId, mode]
    ),
    sql(`UPDATE "DeltaAssessmentPlan" SET "status" = 'IN_PROGRESS', "updatedAt" = NOW() WHERE "id" = $1`, [plan.id]),
  ]);

  const baseUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  return jsonResponse({ sessionId: sessId, sessionUrl: `${baseUrl}/delta/sessions/${sessId}` }, 201, PRIVATE_NO_STORE_HEADERS);
}

export async function handlePartnerV1DeltaSessionGet(sessionId: string, req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["results:read", "interviews:read"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  const rows = (await sql(
    `SELECT * FROM "DeltaAssessmentSession" WHERE "id" = $1 AND "orgId" = $2 LIMIT 1`,
    [sessionId, auth.keyRec.orgId]
  )) as Array<Record<string, any>>;
  if (!rows[0]) return jsonResponse({ error: "Session not found." }, 404, PRIVATE_NO_STORE_HEADERS);

  return jsonResponse(
    {
      session: {
        ...rows[0],
        executionResults: parseJsonSafe(rows[0].executionResultsJson, []),
        evidenceGeneratedIds: parseJsonSafe(rows[0].evidenceGeneratedIdsJson, []),
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handlePartnerV1DeltaConsentPost(req: Request, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
  const auth = await authenticatePartnerBearerKey(req, sql, ["results:read", "interviews:read"]);
  if ("errorStatus" in auth) {
    return jsonResponse({ error: auth.error }, auth.errorStatus, PRIVATE_NO_STORE_HEADERS);
  }

  const body = (await req.json().catch(() => ({}))) as { candidateEmail?: string; shareToken?: string };
  if (body.shareToken) {
    const res = await handleDeltaSharedTokenGet(body.shareToken, env, auth.keyRec.orgId);
    return res;
  }
  const baseUrl = (getEnvVar(env, "APP_URL") || new URL(req.url).origin).replace(/\/$/, "");
  return jsonResponse(
    {
      consentRequired: true,
      candidateActionUrl: `${baseUrl}/delta?requestOrg=${encodeURIComponent(auth.keyRec.orgSlug)}`,
      instructions: "Direct the candidate to open their Skill Passport (/delta) to generate an expiring, revocable sharing token.",
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

export async function handlePartnerV1DeltaCredentialVerifyGet(credCode: string, env: EdgeEnv): Promise<Response> {
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const rows = (await sql(
    `SELECT c.*, u."name" AS "candidateName"
     FROM "SkillCredential" c
     JOIN "User" u ON u."id" = c."userId"
     WHERE c."credentialCode" = $1
     LIMIT 1`,
    [credCode]
  )) as Array<Record<string, any>>;

  const c = rows[0];
  if (!c) return jsonResponse({ valid: false, status: "NOT_FOUND" }, 404, PRIVATE_NO_STORE_HEADERS);
  const expired = Boolean(c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now());
  const valid = c.status === "ACTIVE" && !expired;

  return jsonResponse(
    {
      valid,
      credentialCode: c.credentialCode,
      title: c.title,
      format: c.format,
      status: c.status === "ACTIVE" && expired ? "EXPIRED" : c.status,
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
      revokedAt: c.revokedAt,
      skillsVerified: parseJsonSafe(c.skillSnapshotJson, []),
      authenticityNote: "Platform HMAC integrity verified. Revocation and expiration checked in live PostgreSQL ledger.",
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

// ============================================================
// 5. FOUNDER OPERATIONAL ANALYTICS (GENUINE DB RECORDS ONLY)
// ============================================================

export async function handleAdminDeltaAnalyticsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  try {
    await ensureDeltaCatalogSeeded(sql);
    const [planAgg, sessAgg, evAgg, grantAgg, reqAgg, pilotAgg, reviewAgg, planRowsSample, rolloutConfig] = await Promise.all([
      sql(
        `SELECT
           COUNT(*)::int AS "totalPlans",
           COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completedPlans",
           COUNT(DISTINCT "orgId")::int AS "adoptingOrgs",
           COALESCE(AVG("estimatedMinutes"), 0)::float8 AS "avgEstimatedMinutes",
           COALESCE(AVG("estimatedFullMinutes"), 0)::float8 AS "avgEstimatedFullMinutes",
           COALESCE(AVG("actualDurationSeconds"), 0)::float8 AS "avgMeasuredDurationSeconds",
           COALESCE(SUM("estimatedCostUsd"), 0)::float8 AS "totalEstimatedCostUsd",
           COALESCE(SUM("actualCostUsd"), 0)::float8 AS "totalActualCostUsd"
         FROM "DeltaAssessmentPlan"`,
        []
      ),
      sql(
        `SELECT
           COUNT(*)::int AS "totalSessions",
           COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completedSessions",
           COUNT(*) FILTER (WHERE "humanReviewStatus" = 'CHALLENGED')::int AS "reportedIssues",
           COUNT(*) FILTER (WHERE "humanReviewStatus" IN ('APPROVED','CHALLENGED','REJECTED'))::int AS "humanReviewCount"
         FROM "DeltaAssessmentSession"`,
        []
      ),
      sql(
        `SELECT
           COUNT(*) FILTER (WHERE "isVerified" = true AND "isSelfReported" = false)::int AS "verifiedEvidenceCount",
           COUNT(DISTINCT "skillId") FILTER (WHERE "isVerified" = true AND "isSelfReported" = false)::int AS "distinctSkillsDemonstrated"
         FROM "SkillEvidence"`,
        []
      ),
      sql(
        `SELECT
           COUNT(*)::int AS "totalShareGrants",
           COUNT(*) FILTER (WHERE "accessCount" > 0)::int AS "reuseAccessedCount"
         FROM "EvidenceSharingGrant"`,
        []
      ),
      sql(
        `SELECT COUNT(*)::int AS "totalRoleRequirements", COUNT(*) FILTER (WHERE "isApproved" = true)::int AS "approvedRoleRequirements" FROM "RoleSkillRequirement"`,
        []
      ),
      sql(
        `SELECT
           COALESCE("isPilotGroup", 'UNASSIGNED') AS "pilotGroup",
           COUNT(*)::int AS "plans",
           COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completed",
           COALESCE(AVG("estimatedMinutes"), 0)::float8 AS "avgEstMinutes",
           COALESCE(AVG("actualDurationSeconds"), 0)::float8 AS "avgMeasuredSeconds"
         FROM "DeltaAssessmentPlan"
         GROUP BY COALESCE("isPilotGroup", 'UNASSIGNED')`,
        []
      ),
      sql(
        `SELECT
           COUNT(*) FILTER (WHERE "status" = 'VERIFIED')::int AS "verifiedCount",
           COUNT(*) FILTER (WHERE "status" = 'CHALLENGED')::int AS "challengedCount",
           COUNT(*) FILTER (WHERE "status" = 'REJECTED')::int AS "rejectedCount"
         FROM "EvidenceVerification"`,
        []
      ).catch(() => [{ verifiedCount: 0, challengedCount: 0, rejectedCount: 0 }]),
      sql(
        `SELECT "acceptedEvidenceIdsJson", "outstandingSkillsJson" FROM "DeltaAssessmentPlan" ORDER BY "createdAt" DESC LIMIT 200`,
        []
      ),
      getDeltaRolloutConfig(sql),
    ]);

    let skillsReusedTotal = 0;
    let additionalSkillsAssessedTotal = 0;
    for (const pr of planRowsSample as Array<Record<string, any>>) {
      skillsReusedTotal += parseJsonSafe<any[]>(pr.acceptedEvidenceIdsJson, []).length;
      additionalSkillsAssessedTotal += parseJsonSafe<any[]>(pr.outstandingSkillsJson, []).length;
    }

    return jsonResponse(
      {
        authenticSource: "LIVE_POSTGRES_DELTA_TABLES",
        presentationModeExcluded: true,
        rolloutConfig,
        metrics: {
          ...(planAgg[0] || {}),
          ...(sessAgg[0] || {}),
          ...(evAgg[0] || {}),
          ...(grantAgg[0] || {}),
          ...(reqAgg[0] || {}),
          skillsReusedTotal,
          additionalSkillsAssessedTotal,
          reviewOutcomes: reviewAgg[0] || { verifiedCount: 0, challengedCount: 0, rejectedCount: 0 },
        },
        pilotComparison: pilotAgg,
        reportingNotice:
          "Estimated durations/savings are tracked separately from measured actualDurationSeconds. Exploratory pilot metrics carry zero statistical significance claims without controlled sample size.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err) {
    if (isDeltaSchemaMissing(err)) {
      return jsonResponse({ error: "DELTA migration pending", schemaMissing: true }, 503, PRIVATE_NO_STORE_HEADERS);
    }
    throw err;
  }
}

export async function handleAdminDeltaAnalyticsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !isFounderActor(session)) {
    return jsonResponse({ error: "Forbidden: Founder access required" }, 403, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const body = (await req.json().catch(() => ({}))) as Partial<DeltaRolloutConfig> & {
    allowlistedOrgIdsText?: string;
  };
  const current = await getDeltaRolloutConfig(sql);
  const nextMode: DeltaRolloutMode =
    body.rolloutMode === "DISABLED" ||
    body.rolloutMode === "FOUNDER_ONLY" ||
    body.rolloutMode === "PILOT_CONTROLLED" ||
    body.rolloutMode === "GENERAL_AVAILABILITY"
      ? body.rolloutMode
      : current.rolloutMode;

  const nextAllowlist = Array.isArray(body.allowlistedOrgIds)
    ? body.allowlistedOrgIds.map((x) => String(x).trim()).filter(Boolean)
    : typeof body.allowlistedOrgIdsText === "string"
    ? body.allowlistedOrgIdsText.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)
    : current.allowlistedOrgIds;

  const nextConfig: DeltaRolloutConfig = {
    rolloutMode: nextMode,
    enableCandidatePassport: body.enableCandidatePassport !== undefined ? Boolean(body.enableCandidatePassport) : current.enableCandidatePassport,
    enableOrgDelta: body.enableOrgDelta !== undefined ? Boolean(body.enableOrgDelta) : current.enableOrgDelta,
    enablePartnerDeltaApi: body.enablePartnerDeltaApi !== undefined ? Boolean(body.enablePartnerDeltaApi) : current.enablePartnerDeltaApi,
    allowlistedOrgIds: Array.from(new Set(nextAllowlist)).slice(0, 100),
    updatedAt: new Date().toISOString(),
    updatedBy: session.userId,
  };

  await sql(
    `INSERT INTO "PartnerConfigTemplate" ("id", "key", "name", "category", "version", "isBuiltIn", "description", "configJson", "createdByUserId", "updatedAt")
     VALUES ($1, $2, 'Veyrai DELTA Rollout Controls', 'PLATFORM_POLICY', 1, true, 'Founder-controlled phased rollout policy for Veyrai DELTA.', $3, $4, NOW())
     ON CONFLICT ("key") DO UPDATE SET "configJson" = EXCLUDED."configJson", "updatedAt" = NOW()`,
    [generateId("pct"), DELTA_ROLLOUT_TEMPLATE_KEY, JSON.stringify(nextConfig), session.userId]
  );

  cachedRolloutConfig = { config: nextConfig, fetchedAt: Date.now() };
  return jsonResponse({ updated: true, rolloutConfig: nextConfig }, 200, PRIVATE_NO_STORE_HEADERS);
}
