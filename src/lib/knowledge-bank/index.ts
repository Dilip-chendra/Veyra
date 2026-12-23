/**
 * Veyrai Verified Knowledge Bank Engine (Server-Only)
 *
 * Provides role-indexed Technical Q&As (1,100 across 22 roles), Python-validated
 * Coding Challenges (135 across 20 coding roles, 675 executable test cases), and
 * System Design Prompts (90 across 18 domains / 22 roles) for:
 *   1. Topic diversity & novelty grounding during real-time LLM generation
 *   2. Deterministic, zero-crash production failover ONLY when all live LLM providers fail
 *   3. Server-side evaluation rubrics (never leaking hidden tests or answers to clients)
 */

import codingCoreData from "./codingCoreData.json" with { type: "json" };
import codingDomainData from "./codingDomainData.json" with { type: "json" };
import systemDesignData from "./systemDesignData.json" with { type: "json" };
import qaEngCore from "./qaEngCore.json" with { type: "json" };
import qaEngStacks from "./qaEngStacks.json" with { type: "json" };
import qaAiLlm from "./qaAiLlm.json" with { type: "json" };
import qaDataEng from "./qaDataEng.json" with { type: "json" };
import qaCloudInfra from "./qaCloudInfra.json" with { type: "json" };
import qaSpecSystems from "./qaSpecSystems.json" with { type: "json" };
import qaSystemsNet from "./qaSystemsNet.json" with { type: "json" };
import qaProductBiz from "./qaProductBiz.json" with { type: "json" };
import { ROLE_CATALOG, resolveCanonicalRole, type RoleSlug } from "./roleCatalog.ts";
import type {
  CodingProblemSpec,
  CodingTestCaseSpec,
  SystemDesignProblemSpec,
} from "../services/interviewRoundService.ts";

export interface RawCodingBankParam {
  name: string;
  py: string;
  ts: string;
  go: string;
}

export interface RawCodingBankEntry {
  id: string;
  title: string;
  difficulty: string;
  focusArea: string;
  concepts: string[];
  roleSlugs: string[];
  statement: string;
  constraints: string[];
  examples: { input: string; output: string; explanation?: string }[];
  entryFunctionName: string;
  params: RawCodingBankParam[];
  returnType: { py: string; ts: string; go: string };
  publicTestCases: { name: string; inputArgsPython: string; expectedJson: string }[];
  hiddenTestCases: { name: string; inputArgsPython: string; expectedJson: string }[];
  referenceSolutionPython: string;
  expectedTimeComplexity: string;
  expectedSpaceComplexity: string;
  evaluationCriteria: string[];
  followUps?: string[];
}

export interface RawSystemDesignBankEntry {
  id: string;
  domain: string;
  title: string;
  difficulty: string;
  focusArea: string;
  roleSlugs: string[];
  prompt: string;
  requirements: string[];
  nonFunctionalRequirements: string[];
  scaleTargets: string[];
  storageRequirements?: string;
  latencyExpectations?: string;
  availabilityRequirements?: string;
  securityConsiderations?: string[];
  evaluationFocus: string[];
  potentialFollowUps?: string[];
}

export interface CompactQaEntry {
  id: string;
  roleSlug: string;
  topic: string;
  difficulty: string;
  q: string;
  a: string;
  f: string[];
  s: string[];
}

export interface TechnicalQaItem {
  id: string;
  roleSlug: string;
  topic: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  question: string;
  referenceAnswer: string;
  followUps: string[];
  rubricSignals: string[];
}

const RAW_CODING_BANK: RawCodingBankEntry[] = [
  ...(codingCoreData as RawCodingBankEntry[]),
  ...(codingDomainData as RawCodingBankEntry[]),
];

const RAW_SD_BANK: RawSystemDesignBankEntry[] =
  systemDesignData as RawSystemDesignBankEntry[];

const RAW_QA_BANK: CompactQaEntry[] = [
  ...(qaEngCore as CompactQaEntry[]),
  ...(qaEngStacks as CompactQaEntry[]),
  ...(qaAiLlm as CompactQaEntry[]),
  ...(qaDataEng as CompactQaEntry[]),
  ...(qaCloudInfra as CompactQaEntry[]),
  ...(qaSpecSystems as CompactQaEntry[]),
  ...(qaSystemsNet as CompactQaEntry[]),
  ...(qaProductBiz as CompactQaEntry[]),
];

function snakeToCamel(name: string): string {
  return name.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

function defaultJsTsReturn(tsType: string): string {
  const t = tsType.toLowerCase();
  if (t.includes("[]")) return "[]";
  if (t === "boolean") return "false";
  if (t === "number") return "0";
  if (t === "string") return '""';
  return "{}";
}

function defaultGoReturn(goType: string): string {
  const t = goType.toLowerCase();
  if (t.startsWith("[]") || t.startsWith("map[")) return "nil";
  if (t === "bool") return "false";
  if (t === "int" || t === "int64" || t === "float64") return "0";
  if (t === "string") return '""';
  return `${goType}{}`;
}

export function synthesizeStarterCode(
  entry: Pick<RawCodingBankEntry, "entryFunctionName" | "params" | "returnType" | "title">
): Record<"python" | "javascript" | "typescript" | "go", string> {
  const fnPy = entry.entryFunctionName;
  const fnJs = snakeToCamel(fnPy);
  const pyArgs = entry.params.map((p) => `${p.name}: ${p.py}`).join(", ");
  const jsArgs = entry.params.map((p) => p.name).join(", ");
  const tsArgs = entry.params.map((p) => `${p.name}: ${p.ts}`).join(", ");
  const goArgs = entry.params.map((p) => `${p.name} ${p.go}`).join(", ");

  return {
    python: `def ${fnPy}(${pyArgs}) -> ${entry.returnType.py}:\n    # TODO: Implement ${entry.title}\n    pass`,
    javascript: `function ${fnJs}(${jsArgs}) {\n  // TODO: Implement ${entry.title}\n  return ${defaultJsTsReturn(entry.returnType.ts)};\n}`,
    typescript: `export function ${fnJs}(${tsArgs}): ${entry.returnType.ts} {\n  // TODO: Implement ${entry.title}\n  return ${defaultJsTsReturn(entry.returnType.ts)};\n}`,
    go: `package main\n\nfunc ${fnJs}(${goArgs}) ${entry.returnType.go} {\n\t// TODO: Implement ${entry.title}\n\treturn ${defaultGoReturn(entry.returnType.go)}\n}`,
  };
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function computeSimpleFingerprint(value: string): string {
  const tokens = normalizeText(value).split(" ").filter((w) => w.length > 2);
  return Array.from(new Set(tokens)).sort().slice(0, 14).join("_");
}

function normalizeDifficulty(diff?: string): "EASY" | "MEDIUM" | "HARD" | undefined {
  if (!diff) return undefined;
  const upper = diff.toUpperCase();
  if (upper.includes("HARD") || upper.includes("SENIOR") || upper.includes("STAFF") || upper.includes("EXPERT")) {
    return "HARD";
  }
  if (upper.includes("EASY") || upper.includes("JUNIOR") || upper.includes("ENTRY")) {
    return "EASY";
  }
  if (upper.includes("MED") || upper.includes("MID") || upper.includes("INTERMEDIATE")) {
    return "MEDIUM";
  }
  return undefined;
}

function mapRawCodingToSpec(entry: RawCodingBankEntry): CodingProblemSpec {
  const publicTests: CodingTestCaseSpec[] = entry.publicTestCases.map((tc) => ({
    name: tc.name,
    input: `${entry.entryFunctionName}(${tc.inputArgsPython})`,
    expected: tc.expectedJson,
    isHidden: false,
  }));
  const hiddenTests: CodingTestCaseSpec[] = entry.hiddenTestCases.map((tc) => ({
    name: tc.name,
    input: `${entry.entryFunctionName}(${tc.inputArgsPython})`,
    expected: tc.expectedJson,
    isHidden: true,
  }));
  const normalizedDiff = normalizeDifficulty(entry.difficulty) || "MEDIUM";

  return {
    id: entry.id,
    title: entry.title,
    difficulty: normalizedDiff,
    focusArea: entry.focusArea,
    concepts: entry.concepts,
    statement: entry.statement,
    constraints: entry.constraints,
    examples: entry.examples.map((ex) => ({
      input: ex.input,
      output: ex.output,
      explanation: ex.explanation,
    })),
    starterCode: synthesizeStarterCode(entry),
    testCases: publicTests,
    hiddenTestCases: hiddenTests,
    hiddenTestCount: hiddenTests.length,
    referenceSolutionPython: entry.referenceSolutionPython,
    expectedTimeComplexity: entry.expectedTimeComplexity,
    expectedSpaceComplexity: entry.expectedSpaceComplexity,
    evaluationCriteria: entry.evaluationCriteria,
    entryFunctionName: entry.entryFunctionName,
    source: "knowledge_bank",
    generatedByProvider: "knowledge_bank",
    generatedByModel: "verified-bank-v1",
    generatedAt: new Date().toISOString(),
    contentFingerprint: computeSimpleFingerprint(`${entry.title} ${entry.focusArea}`),
  };
}

function mapRawSdToSpec(entry: RawSystemDesignBankEntry): SystemDesignProblemSpec {
  return {
    id: entry.id,
    title: entry.title,
    difficulty: normalizeDifficulty(entry.difficulty) || "MEDIUM",
    focusArea: entry.focusArea,
    prompt: entry.prompt,
    requirements: entry.requirements,
    nonFunctionalRequirements: entry.nonFunctionalRequirements,
    scaleTargets: entry.scaleTargets,
    storageRequirements: entry.storageRequirements,
    latencyExpectations: entry.latencyExpectations,
    availabilityRequirements: entry.availabilityRequirements,
    securityConsiderations: entry.securityConsiderations,
    evaluationFocus: entry.evaluationFocus,
    potentialFollowUps: entry.potentialFollowUps,
    source: "knowledge_bank",
    generatedByProvider: "knowledge_bank",
    generatedByModel: "verified-bank-v1",
    generatedAt: new Date().toISOString(),
    contentFingerprint: computeSimpleFingerprint(`${entry.title} ${entry.domain}`),
  };
}

function scoreMatchAndPick<T extends { id: string; title?: string; topic?: string; focusArea?: string; difficulty?: string; roleSlugs?: string[]; roleSlug?: string }>(
  pool: T[],
  options: {
    roleSlug: RoleSlug;
    focusArea?: string;
    difficulty?: string;
    excludeIds?: string[];
    excludeFingerprints?: string[];
    excludeTitles?: string[];
    seedOffset?: number;
  }
): T | null {
  const excludedIds = new Set(options.excludeIds || []);
  const excludedFps = new Set(options.excludeFingerprints || []);
  const excludedNormTitles = new Set((options.excludeTitles || []).map(normalizeText));
  const targetDiff = normalizeDifficulty(options.difficulty);
  const focusTokens = options.focusArea ? normalizeText(options.focusArea).split(" ").filter((w) => w.length > 2) : [];

  const available = pool.filter((item) => {
    if (excludedIds.has(item.id)) return false;
    const titleStr = String(item.title || (item as any).q || "");
    if (excludedNormTitles.has(normalizeText(titleStr))) return false;
    const fp = computeSimpleFingerprint(`${titleStr} ${item.focusArea || item.topic || ""}`);
    if (excludedFps.has(fp)) return false;
    return true;
  });

  const candidates = available.length > 0 ? available : pool;
  if (candidates.length === 0) return null;

  const scored = candidates.map((item) => {
    let score = 0;
    if (item.roleSlug === options.roleSlug || (item.roleSlugs || []).includes(options.roleSlug)) {
      score += 40;
    }
    if (targetDiff && normalizeDifficulty(item.difficulty) === targetDiff) {
      score += 18;
    }
    if (focusTokens.length > 0) {
      const hay = normalizeText(`${item.title || ""} ${item.focusArea || ""} ${item.topic || ""}`);
      for (const tok of focusTokens) {
        if (hay.includes(tok)) score += 15;
      }
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const bestScore = scored[0].score;
  const topBand = scored.filter((s) => s.score >= Math.max(0, bestScore - 10));
  const idx = Math.abs(options.seedOffset ?? Math.floor(Date.now() / 1000)) % topBand.length;
  return topBand[idx].item;
}

/**
 * Selects diverse, role-specific Knowledge Bank topic suggestions as LLM novelty grounding
 * hints (never repeating titles or fingerprints already used in the interview).
 */
export function selectGroundingTopics(params: {
  role: string;
  kind: "technical_qa" | "coding" | "system_design";
  excludeTitles?: string[];
  limit?: number;
}): {
  roleSlug: RoleSlug;
  roleDisplayName: string;
  suggestedTopics: string[];
} {
  const canonical = resolveCanonicalRole(params.role);
  const limit = Math.min(8, Math.max(2, params.limit ?? 5));
  const excluded = new Set((params.excludeTitles || []).map(normalizeText));

  const topicPool = new Set<string>();
  if (params.kind === "coding") {
    for (const c of RAW_CODING_BANK) {
      if (c.roleSlugs.includes(canonical.slug) && !excluded.has(normalizeText(c.title))) {
        topicPool.add(c.focusArea);
      }
    }
  } else if (params.kind === "system_design") {
    for (const s of RAW_SD_BANK) {
      if (s.roleSlugs.includes(canonical.slug) && !excluded.has(normalizeText(s.title))) {
        topicPool.add(`${s.domain} (${s.focusArea})`);
      }
    }
  } else {
    for (const q of RAW_QA_BANK) {
      if (q.roleSlug === canonical.slug && !excluded.has(normalizeText(q.q))) {
        topicPool.add(q.topic);
      }
    }
  }

  return {
    roleSlug: canonical.slug,
    roleDisplayName: canonical.displayName,
    suggestedTopics: Array.from(topicPool).slice(0, limit),
  };
}

/**
 * Returns a verified Technical Q&A entry for the given role (failover when live LLM is unavailable).
 */
export function getFallbackTechnicalQuestion(params: {
  role: string;
  focusArea?: string;
  difficulty?: string;
  excludeIds?: string[];
  excludeTitles?: string[];
}): TechnicalQaItem {
  const canonical = resolveCanonicalRole(params.role);
  const rolePool = RAW_QA_BANK.filter((q) => q.roleSlug === canonical.slug);
  const picked =
    scoreMatchAndPick(rolePool.length > 0 ? rolePool : RAW_QA_BANK, {
      roleSlug: canonical.slug,
      focusArea: params.focusArea,
      difficulty: params.difficulty,
      excludeIds: params.excludeIds,
      excludeTitles: params.excludeTitles,
    }) || RAW_QA_BANK[0];

  return {
    id: picked.id,
    roleSlug: picked.roleSlug,
    topic: picked.topic,
    difficulty: normalizeDifficulty(picked.difficulty) || "MEDIUM",
    question: picked.q,
    referenceAnswer: picked.a,
    followUps: picked.f,
    rubricSignals: picked.s,
  };
}

/**
 * Returns a Python-verified CodingProblemSpec from the Knowledge Bank (retaining hidden tests
 * server-side until sanitized by `sanitizeCodingProblemForClient`).
 */
export function getFallbackCodingProblem(params: {
  role: string;
  focusArea?: string;
  difficulty?: string;
  excludeIds?: string[];
  excludeFingerprints?: string[];
  excludeTitles?: string[];
}): CodingProblemSpec {
  const canonical = resolveCanonicalRole(params.role);
  const picked =
    scoreMatchAndPick(RAW_CODING_BANK, {
      roleSlug: canonical.slug,
      focusArea: params.focusArea,
      difficulty: params.difficulty,
      excludeIds: params.excludeIds,
      excludeFingerprints: params.excludeFingerprints,
      excludeTitles: params.excludeTitles,
    }) || RAW_CODING_BANK[0];

  return mapRawCodingToSpec(picked);
}

/**
 * Returns a domain-specific SystemDesignProblemSpec from the Knowledge Bank.
 */
export function getFallbackSystemDesignProblem(params: {
  role: string;
  focusArea?: string;
  difficulty?: string;
  excludeIds?: string[];
  excludeFingerprints?: string[];
  excludeTitles?: string[];
}): SystemDesignProblemSpec {
  const canonical = resolveCanonicalRole(params.role);
  const picked =
    scoreMatchAndPick(RAW_SD_BANK, {
      roleSlug: canonical.slug,
      focusArea: params.focusArea,
      difficulty: params.difficulty,
      excludeIds: params.excludeIds,
      excludeFingerprints: params.excludeFingerprints,
      excludeTitles: params.excludeTitles,
    }) || RAW_SD_BANK[0];

  return mapRawSdToSpec(picked);
}

/**
 * Retrieves an exact verified coding problem by Knowledge Bank ID (server-only).
 */
export function getCodingProblemById(id: string): CodingProblemSpec | null {
  const entry = RAW_CODING_BANK.find((c) => c.id === id);
  return entry ? mapRawCodingToSpec(entry) : null;
}

/**
 * Retrieves an exact verified system design problem by Knowledge Bank ID (server-only).
 */
export function getSystemDesignProblemById(id: string): SystemDesignProblemSpec | null {
  const entry = RAW_SD_BANK.find((s) => s.id === id);
  return entry ? mapRawSdToSpec(entry) : null;
}

/**
 * Selects a compact, role-aligned & difficulty-balanced set of Knowledge Bank IDs
 * when an interview initializes so subsequent round transitions load instantaneously
 * (< 5ms) without blocking on external LLM generation.
 */
export function preloadCandidateIdsForRole(
  role: string,
  excludeIds: string[] = []
): {
  roleSlug: RoleSlug;
  codingIds: string[];
  systemDesignIds: string[];
} {
  const canonical = resolveCanonicalRole(role);
  const excluded = new Set(excludeIds);

  const roleCoding = RAW_CODING_BANK.filter(
    (c) => !excluded.has(c.id) && c.roleSlugs.includes(canonical.slug)
  );
  const codingPool = roleCoding.length > 0 ? roleCoding : RAW_CODING_BANK;
  const pickBalanced = <T extends { id: string; difficulty?: string }>(pool: T[], limit: number): string[] => {
    const out: string[] = [];
    for (const diff of ["MEDIUM", "EASY", "HARD"]) {
      for (const item of pool) {
        if (out.length >= limit) break;
        if (normalizeDifficulty(item.difficulty) === diff && !out.includes(item.id)) {
          out.push(item.id);
          break;
        }
      }
    }
    for (const item of pool) {
      if (out.length >= limit) break;
      if (!out.includes(item.id)) out.push(item.id);
    }
    return out;
  };

  const roleSd = RAW_SD_BANK.filter(
    (s) => !excluded.has(s.id) && s.roleSlugs.includes(canonical.slug)
  );
  const sdPool = roleSd.length > 0 ? roleSd : RAW_SD_BANK;

  return {
    roleSlug: canonical.slug,
    codingIds: pickBalanced(codingPool, 8),
    systemDesignIds: pickBalanced(sdPool, 8),
  };
}

/**
 * Returns aggregate verified Knowledge Bank counts & domain distribution (for Founder AI Hub
 * and unit/integration health verification). Never exposes secrets or full hidden test payloads.
 */
export function getKnowledgeBankStats(): {
  totalRoles: number;
  codingRolesCount: number;
  totalCodingProblems: number;
  totalSystemDesignProblems: number;
  systemDesignDomainsCount: number;
  totalTechnicalQAs: number;
  totalItems: number;
  perRoleCounts: Record<
    string,
    { qa: number; coding: number; systemDesign: number; displayName: string }
  >;
} {
  const perRoleCounts: Record<
    string,
    { qa: number; coding: number; systemDesign: number; displayName: string }
  > = {};

  for (const r of ROLE_CATALOG) {
    perRoleCounts[r.slug] = {
      displayName: r.displayName,
      qa: 0,
      coding: 0,
      systemDesign: 0,
    };
  }

  for (const q of RAW_QA_BANK) {
    if (perRoleCounts[q.roleSlug]) perRoleCounts[q.roleSlug].qa += 1;
  }
  for (const c of RAW_CODING_BANK) {
    for (const r of c.roleSlugs) {
      if (perRoleCounts[r]) perRoleCounts[r].coding += 1;
    }
  }
  const sdDomains = new Set<string>();
  for (const s of RAW_SD_BANK) {
    sdDomains.add(s.domain);
    for (const r of s.roleSlugs) {
      if (perRoleCounts[r]) perRoleCounts[r].systemDesign += 1;
    }
  }

  return {
    totalRoles: ROLE_CATALOG.length,
    codingRolesCount: ROLE_CATALOG.filter((r) => r.isCodingRole).length,
    totalCodingProblems: RAW_CODING_BANK.length,
    totalSystemDesignProblems: RAW_SD_BANK.length,
    systemDesignDomainsCount: sdDomains.size,
    totalTechnicalQAs: RAW_QA_BANK.length,
    totalItems:
      RAW_CODING_BANK.length + RAW_SD_BANK.length + RAW_QA_BANK.length,
    perRoleCounts,
  };
}
