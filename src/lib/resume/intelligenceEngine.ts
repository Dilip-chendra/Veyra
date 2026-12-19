/**
 * Veyrai Resume Intelligence Engine — Hybrid 4-Layer Deterministic ATS & Career Engine
 *
 * Architectural Policy Guarantees:
 * - Zero silent external LLM calls (Groq/Gemini/OpenRouter never invoked here).
 * - Transparent attribution (`evaluationSource: "DETERMINISTIC_RUBRIC"`).
 * - Honest bullet & cover letter synthesis: flags missing metrics explicitly (`[ADD REAL METRIC]`)
 *   and NEVER invents fake employer achievements, percentages, or titles.
 * - Symbol-preserving technical skill matching & semantic capability evidence extraction.
 * - Role-switch invariance: document Parseability, Structure, Impact, Timeline, and Clarity
 *   remain strictly invariant across target role selections, while Role Fit & Keyword Coverage
 *   recompute accurately per target profile or job description.
 */

import {
  DEFAULT_ROLE_TAXONOMY,
  TECHNICAL_SKILL_CATALOG,
  extractSemanticCapabilitiesFromText,
  getCombinedRoleTaxonomy,
  matchTechnicalToken,
  normalizeResumeTextForMatching,
  resolveExplicitSkillsFromText,
  type RoleTaxonomyProfile,
} from "./taxonomyRegistry.ts";
import { extractStructuredSections } from "./sectionExtractor.ts";

export type ResumeAnalysisMode = "GENERAL" | "TARGET_ROLE" | "MULTI_JD";

export interface TargetRoleProfile {
  key: string;
  title: string;
  category: string;
  requiredSkills: string[];
  bonusSkills: string[];
  expectedCapabilities?: string[];
  recommendedInterviewType: "TECHNICAL" | "CODING" | "SYSTEM_DESIGN" | "BEHAVIORAL";
  keyExpectation: string;
  isCustom?: boolean;
}

export const RESUME_TARGET_ROLES: readonly TargetRoleProfile[] = DEFAULT_ROLE_TAXONOMY.map((role) => ({
  key: role.key,
  title: role.title,
  category: role.category,
  requiredSkills: [...role.requiredSkills],
  bonusSkills: [...role.preferredSkills],
  expectedCapabilities: [...role.expectedCapabilities],
  recommendedInterviewType: role.recommendedInterviewType,
  keyExpectation: role.keyExpectation,
  isCustom: role.isCustom,
}));

export interface DimensionScoreItem {
  key:
    | "atsStructureAndParseability"
    | "keywordAndSkillAlignment"
    | "impactAndQuantification"
    | "projectAndEngineeringDepth"
    | "experienceAndProgression"
    | "clarityAndConciseness";
  label: string;
  weightPercent: number;
  score: number;
  status: "STRONG" | "COMPETITIVE" | "NEEDS_IMPROVEMENT";
  evidence: string[];
  guidance: string;
}

export interface BulletRewriteSuggestion {
  original: string;
  issue: string;
  suggestedTemplate: string;
  placeholdersRequired: string[];
}

export interface MultiJdComparisonRow {
  index: number;
  jobTitle: string;
  companyName: string;
  matchScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
}

export interface RoadmapMilestone {
  horizon: "7_DAYS" | "30_DAYS" | "90_DAYS";
  title: string;
  actions: string[];
}

export interface DetectedRoleCandidate {
  key: string;
  title: string;
  category: string;
  confidencePercent: number;
  matchedSkills: string[];
  missingTopSkills: string[];
  demonstratedCapabilities: string[];
  recommendedInterviewType: string;
  keyExpectation: string;
}

export interface DemonstratedCapabilityItem {
  id: string;
  capabilityName: string;
  category: string;
  evidenceQuote: string;
  summaryDescription: string;
}

export interface ResumeSubMetricsBreakdown {
  parseabilityScore: number;
  structureCompletenessScore: number;
  keywordCoverageScore: number;
  semanticSkillAlignmentScore: number;
  quantifiedImpactScore: number;
  actionVerbStrengthScore: number;
  readabilityAndFormattingScore: number;
  roleSpecificFitScore: number;
}

export interface ResumeIntelligenceReport {
  overallScore: number;
  gradeLabel: "Executive Ready" | "Strong" | "Competitive" | "Developing" | "Needs Work";
  atsCompatibilityScore: number;
  roleFitScore: number;
  mode: ResumeAnalysisMode;
  targetRoleKey: string | null;
  targetRoleTitle: string | null;
  parseability: {
    score: number;
    status: "STRONG" | "COMPETITIVE" | "NEEDS_IMPROVEMENT" | "INSUFFICIENT_EVIDENCE";
    signals: string[];
  };
  subMetrics: ResumeSubMetricsBreakdown;
  detectedRoles: DetectedRoleCandidate[];
  autoSelectedRole: {
    key: string;
    title: string;
    confidencePercent: number;
  } | null;
  explicitSkillsByCategory: Record<string, string[]>;
  demonstratedCapabilities: DemonstratedCapabilityItem[];
  insufficientEvidenceFlags: string[];
  coverLetterDraft: string;
  dimensionScores: DimensionScoreItem[];
  matchedKeywords: string[];
  missingKeywords: {
    critical: string[];
    bonus: string[];
  };
  weakBulletRewrites: BulletRewriteSuggestion[];
  verificationSummary: {
    verifiedClaimsCount: number;
    unquantifiedBulletsCount: number;
    skillsDetected: string[];
    warnings: string[];
  };
  multiJdComparisons: MultiJdComparisonRow[];
  roadmap: {
    days7: RoadmapMilestone;
    days30: RoadmapMilestone;
    days90: RoadmapMilestone;
  };
  recommendedRoles: Array<{
    key: string;
    title: string;
    fitScore: number;
    recommendedInterviewType: string;
    missingTopSkills: string[];
  }>;
  attribution: {
    evaluationSource: "DETERMINISTIC_RUBRIC";
    evaluationProvider: "VeyraiResumeEngine";
    evaluationModel: "hybrid-4layer-taxonomy-rubric-v3";
    rubricVersion: "2026-12-18-v3";
    externalLlmUsed: false;
  };
}

const CANONICAL_ALIAS_LOOKUP = new Map<string, string[]>(
  TECHNICAL_SKILL_CATALOG.map((item) => [item.canonical.toLowerCase(), item.aliases])
);

const STOP_WORDS = new Set([
  "and", "the", "with", "for", "that", "this", "from", "will", "have", "your", "team",
  "work", "years", "year", "experience", "strong", "ability", "skills", "using", "across",
  "build", "building", "role", "looking", "candidate", "requirements", "preferred", "plus",
  "including", "knowledge", "understanding", "development", "software", "engineering",
  "solutions", "systems", "design", "good", "must", "should", "into", "more", "than",
  "their", "about", "would", "could", "which", "where", "other", "such", "well", "also",
]);

function skillMatchesText(normalizedText: string, term: string): boolean {
  const aliases = CANONICAL_ALIAS_LOOKUP.get(term.toLowerCase());
  if (aliases && aliases.length > 0) {
    return aliases.some((alias) => matchTechnicalToken(normalizedText, alias));
  }
  return matchTechnicalToken(normalizedText, term);
}

function extractKeywordsFromJdText(jdText: string): string[] {
  const normalized = normalizeResumeTextForMatching(jdText || "");
  const explicit = resolveExplicitSkillsFromText(normalized).map((s) => s.canonical);
  const hits = new Set<string>(explicit);

  // Also check any skill aliases from default/custom roles and frequent meaningful JD terms
  const tokens = normalized.toLowerCase().match(/[a-z][a-z0-9+#./-]{2,24}/g) || [];
  const freq = new Map<string, number>();
  for (const t of tokens) {
    if (STOP_WORDS.has(t)) continue;
    freq.set(t, (freq.get(t) || 0) + 1);
  }
  const frequentExtras = Array.from(freq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  return Array.from(new Set([...hits, ...frequentExtras])).slice(0, 28);
}

function classifyScoreStatus(score: number): "STRONG" | "COMPETITIVE" | "NEEDS_IMPROVEMENT" {
  if (score >= 78) return "STRONG";
  if (score >= 58) return "COMPETITIVE";
  return "NEEDS_IMPROVEMENT";
}

function buildHonestBulletRewrite(original: string, targetKeywords: string[]): BulletRewriteSuggestion {
  const trimmed = original.replace(/^[-*•▪▫▸‣]\s*/, "").trim();
  const lower = trimmed.toLowerCase();
  let issue = "Lacks measurable outcome and verifiable engineering scope.";
  if (/^(?:worked on|helped with|responsible for|assisted)/i.test(lower)) {
    issue = "Starts with passive phrasing ('worked on' / 'responsible for') instead of ownership verb.";
  } else if (!/\d/.test(trimmed)) {
    issue = "Missing quantified latency, cost, scale, reliability, or adoption metrics.";
  }

  const missingTech = targetKeywords.find((kw) => !lower.includes(kw.toLowerCase()));
  const cleanedCore = trimmed
    .replace(/^(?:worked on|helped with|responsible for|assisted in|assisted with|involved in)\s+/i, "")
    .replace(/\.$/, "");

  const techHint = missingTech ? ` using [ONLY IF VERIFIED: ${missingTech}]` : "";

  return {
    original: trimmed,
    issue,
    suggestedTemplate: `Engineered and shipped ${cleanedCore}${techHint}, achieving [ADD REAL METRIC: e.g., X% latency reduction / Y req/s throughput / Z hours saved] for [SYSTEM / USER SCOPE].`,
    placeholdersRequired: [
      "[ADD REAL METRIC: verifiable % or volume]",
      ...(missingTech ? [`Confirm real hands-on experience with ${missingTech} before keeping`] : []),
    ],
  };
}

function buildHonestCoverLetterDraft(params: {
  candidateName: string | null;
  targetTitle: string;
  matchedSkills: string[];
  capabilities: DemonstratedCapabilityItem[];
  experienceCount: number;
  projectCount: number;
}): string {
  const nameLine = params.candidateName || "[YOUR FULL NAME]";
  const topSkills = params.matchedSkills.slice(0, 6).join(", ") || "[ADD CORE VERIFIED SKILLS]";
  const capHighlights =
    params.capabilities.length > 0
      ? params.capabilities
          .slice(0, 2)
          .map((c) => `${c.capabilityName} ("${c.evidenceQuote.slice(0, 95)}")`)
          .join("; and ")
      : "[ADD ONE VERIFIED PROJECT OR INTERNSHIP OUTCOME FROM YOUR RESUME]";

  const backgroundSummary =
    params.experienceCount > 0 || params.projectCount > 0
      ? `Across ${params.experienceCount} experience/internship role(s) and ${params.projectCount} technical project(s), my hands-on work covers ${topSkills}.`
      : `My core technical foundation includes ${topSkills}.`;

  return [
    `Dear Hiring Team at [COMPANY NAME],`,
    ``,
    `I am applying for the ${params.targetTitle} role. ${backgroundSummary}`,
    ``,
    `Directly evidenced from my work, I have demonstrated ${capHighlights}. In this project/role, this contributed to [ADD VERIFIED OUTCOME METRIC: e.g., latency, reliability, accuracy, or user adoption], and I would welcome the opportunity to bring this execution discipline to [COMPANY NAME]'s ${params.targetTitle} roadmap.`,
    ``,
    `Thank you for your time and consideration.`,
    ``,
    `Sincerely,`,
    nameLine,
  ].join("\n");
}

function scoreRolesAgainstResume(
  roles: RoleTaxonomyProfile[],
  normalizedText: string,
  capabilityIds: Set<string>,
  metricCount: number,
  isVirtuallyEmpty: boolean
): DetectedRoleCandidate[] {
  return roles
    .map((role) => {
      const reqMatches = role.requiredSkills.filter((r) => skillMatchesText(normalizedText, r));
      const prefMatches = role.preferredSkills.filter((b) => skillMatchesText(normalizedText, b));
      const capMatches = role.expectedCapabilities.filter((c) => capabilityIds.has(c));
      const missingTop = role.requiredSkills.filter((r) => !skillMatchesText(normalizedText, r));

      const reqRatio = reqMatches.length / Math.max(1, role.requiredSkills.length);
      const prefRatio = prefMatches.length / Math.max(1, role.preferredSkills.length);
      const capRatio =
        role.expectedCapabilities.length > 0
          ? capMatches.length / role.expectedCapabilities.length
          : 0.4;

      // Boost accuracy when title terms appear directly in summary/header
      const titleHit = normalizedText.toLowerCase().includes(role.title.toLowerCase()) ? 8 : 0;

      const confidencePercent = isVirtuallyEmpty
        ? 8
        : Math.max(
            5,
            Math.min(
              98,
              Math.round(
                reqRatio * 56 +
                  prefRatio * 18 +
                  capRatio * 18 +
                  Math.min(8, metricCount * 2) +
                  titleHit
              )
            )
          );

      return {
        key: role.key,
        title: role.title,
        category: role.category,
        confidencePercent,
        matchedSkills: Array.from(new Set([...reqMatches, ...prefMatches])),
        missingTopSkills: missingTop.slice(0, 5),
        demonstratedCapabilities: capMatches,
        recommendedInterviewType: role.recommendedInterviewType,
        keyExpectation: role.keyExpectation,
      };
    })
    .sort((a, b) => b.confidencePercent - a.confidencePercent);
}

export function analyzeResumeIntelligence(params: {
  sanitizedText: string;
  extractionQuality?: number;
  mode?: ResumeAnalysisMode;
  targetRoleKey?: string | null;
  jdInputs?: Array<{ jobTitle?: string; companyName?: string; jdText: string }>;
  customRoles?: RoleTaxonomyProfile[] | null;
}): ResumeIntelligenceReport {
  const normalizedText = normalizeResumeTextForMatching(params.sanitizedText || "");
  const text = normalizedText.trim();
  const mode: ResumeAnalysisMode = params.mode || "GENERAL";
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const isVirtuallyEmpty = wordCount < 25;

  // Layer A & B: Structured sections + explicit skills + semantic capabilities
  const sections = extractStructuredSections(text);
  const explicitSkillEntries = resolveExplicitSkillsFromText(text);
  const explicitSkillsByCategory: Record<string, string[]> = {};
  for (const entry of explicitSkillEntries) {
    if (!explicitSkillsByCategory[entry.category]) explicitSkillsByCategory[entry.category] = [];
    if (!explicitSkillsByCategory[entry.category].includes(entry.canonical)) {
      explicitSkillsByCategory[entry.category].push(entry.canonical);
    }
  }

  const demonstratedCapabilities = extractSemanticCapabilitiesFromText(text);
  const capabilityIdSet = new Set(demonstratedCapabilities.map((c) => c.id));

  // Metric & ownership detection (Document-invariant)
  const metricMatches =
    text.match(
      /(?:\d+(?:\.\d+)?\s*(?:%|x|k|m|b|ms|s|sec|users|rps|tps|queries|requests|hours|hrs|tokens)|[$₹€]\s*\d+)/gi
    ) || [];
  const ownershipHits =
    text.match(
      /\b(?:architected|engineered|built|designed|reduced|increased|scaled|led|migrated|optimized|automated|launched|deployed|orchestrated|evaluated|integrated)\b/gi
    ) || [];

  // Layer C: Rank ALL taxonomy roles BEFORE selecting target profile
  const combinedRoles = getCombinedRoleTaxonomy(params.customRoles);
  const rankedRoles = scoreRolesAgainstResume(
    combinedRoles,
    text,
    capabilityIdSet,
    metricMatches.length,
    isVirtuallyEmpty
  );
  const detectedRoles = rankedRoles.slice(0, 5);
  const topAutoRole = rankedRoles[0]
    ? {
        key: rankedRoles[0].key,
        title: rankedRoles[0].title,
        confidencePercent: rankedRoles[0].confidencePercent,
      }
    : null;

  const explicitRequestedRole = params.targetRoleKey
    ? combinedRoles.find((r) => r.key === params.targetRoleKey) || null
    : null;
  const effectiveRoleProfile =
    explicitRequestedRole ||
    combinedRoles.find((r) => r.key === topAutoRole?.key) ||
    combinedRoles[0];

  const jdList = (params.jdInputs || []).filter((j) => j.jdText && j.jdText.trim().length > 15);

  let criticalTerms: string[] = [];
  let bonusTerms: string[] = [];

  if (mode === "MULTI_JD" && jdList.length > 0) {
    const combinedJdKeywords = Array.from(
      new Set(jdList.flatMap((j) => extractKeywordsFromJdText(`${j.jobTitle || ""} ${j.jdText}`)))
    );
    criticalTerms = combinedJdKeywords.slice(0, 14);
    bonusTerms = combinedJdKeywords.slice(14, 24);
  } else {
    // Both TARGET_ROLE (using chosen or auto-detected role) and GENERAL (using auto-detected best-fit role)
    // evaluate against the candidate's actual technical profile rather than forcing an unrelated default!
    criticalTerms = [...effectiveRoleProfile.requiredSkills];
    bonusTerms = [...effectiveRoleProfile.preferredSkills];
  }

  const matchedCritical = criticalTerms.filter((t) => skillMatchesText(text, t));
  const matchedBonus = bonusTerms.filter((t) => skillMatchesText(text, t));
  const matchedKeywords = Array.from(
    new Set([
      ...matchedCritical,
      ...matchedBonus,
      ...explicitSkillEntries.map((s) => s.canonical),
    ])
  );
  const missingCritical = criticalTerms.filter((t) => !skillMatchesText(text, t));
  const missingBonus = bonusTerms.filter((t) => !skillMatchesText(text, t));

  // ---------- Strictly Role-Invariant Document Dimensions (1, 3, 5, 6) ----------
  const hasEmail = Boolean(sections.email);
  const hasLinks = sections.links.length > 0;
  const sectionCount = sections.detectedSectionKeys.length;
  const extQual = params.extractionQuality ?? 85;

  const parseabilitySignals: string[] = [
    hasEmail ? "Contact email extracted cleanly" : "Missing contact email",
    hasLinks ? `${sections.links.length} clickable link(s) detected` : "No GitHub/LinkedIn portfolio links found",
    `${sectionCount} canonical ATS section(s) found (${sections.detectedSectionKeys.join(", ") || "none"})`,
    ...(sections.structuredSections.brokenOrDuplicateLinks.length > 0
      ? [`${sections.structuredSections.brokenOrDuplicateLinks.length} duplicate or incomplete link(s) flagged`]
      : []),
  ];

  const parseabilityScore = isVirtuallyEmpty
    ? 12
    : Math.min(
        98,
        Math.max(
          15,
          Math.round(
            extQual * 0.42 +
              (hasEmail ? 15 : 0) +
              (hasLinks ? 12 : 0) +
              Math.min(31, sectionCount * 6.5) -
              Math.min(10, sections.structuredSections.brokenOrDuplicateLinks.length * 4)
          )
        )
      );

  const structureCompletenessScore = isVirtuallyEmpty
    ? 10
    : Math.min(
        98,
        Math.round(
          (hasEmail ? 15 : 0) +
            (hasLinks ? 10 : 0) +
            (sections.detectedSectionKeys.includes("skills") ? 20 : 0) +
            (sections.experienceCount > 0 ? 20 : 0) +
            (sections.projectCount > 0 ? 20 : 0) +
            (sections.educationCount > 0 ? 15 : 0)
        )
      );

  const rawDim3 = isVirtuallyEmpty
    ? 4
    : Math.min(
        97,
        Math.round(
          14 +
            Math.min(48, metricMatches.length * 9) +
            Math.min(35, ownershipHits.length * 5)
        )
      );

  const yearMatches = text.match(/\b(?:20\d{2}|19\d{2})\b/g) || [];
  const seniorityTerms = [
    "senior", "lead", "staff", "principal", "intern", "engineer", "developer", "architect", "manager", "mentor",
  ].filter((s) => matchTechnicalToken(text, s));
  const rawDim5 = isVirtuallyEmpty
    ? 8
    : Math.min(
        95,
        Math.round(
          14 +
            Math.min(32, yearMatches.length * 7) +
            Math.min(35, seniorityTerms.length * 8) +
            Math.min(14, (sections.experienceCount + sections.educationCount) * 5)
        )
      );

  const bulletLines = sections.bulletLines;
  const weakLines = sections.weakBullets;
  const weakRatio = bulletLines.length > 0 ? weakLines.length / bulletLines.length : 1;
  const lengthFit =
    wordCount >= 220 && wordCount <= 950 ? 38 : wordCount >= 110 && wordCount <= 1250 ? 26 : 12;
  const rawDim6 = isVirtuallyEmpty
    ? 10
    : Math.min(96, Math.round(lengthFit + Math.max(8, (1 - weakRatio) * 54)));

  // ---------- Role-Dependent Dimensions (2 & 4) ----------
  const critRatio = criticalTerms.length > 0 ? matchedCritical.length / criticalTerms.length : 0;
  const bonusRatio = bonusTerms.length > 0 ? matchedBonus.length / bonusTerms.length : 0;
  const keywordCoverageScore = isVirtuallyEmpty
    ? 5
    : Math.min(98, Math.round(critRatio * 74 + bonusRatio * 24));

  const expectedCapIds = effectiveRoleProfile.expectedCapabilities || [];
  const matchedCapsForRole =
    expectedCapIds.length > 0
      ? expectedCapIds.filter((id) => capabilityIdSet.has(id)).length / expectedCapIds.length
      : Math.min(1, demonstratedCapabilities.length / 3);
  const semanticSkillAlignmentScore = isVirtuallyEmpty
    ? 5
    : Math.min(
        98,
        Math.round(matchedCapsForRole * 65 + Math.min(33, demonstratedCapabilities.length * 8))
      );

  const roleSpecificFitScore = isVirtuallyEmpty
    ? 5
    : Math.min(
        98,
        Math.round(keywordCoverageScore * 0.65 + semanticSkillAlignmentScore * 0.35)
      );

  const systemsSignals = [
    "latency", "throughput", "cache", "index", "transaction", "webhook", "queue",
    "schema", "auth", "pipeline", "test", "ci/cd", "failover", "observability",
    "security", "api", "database", "deployment", "rag", "embeddings", "eval", "agent",
  ].filter((s) => matchTechnicalToken(text, s));

  const rawDim4 = isVirtuallyEmpty
    ? 5
    : Math.min(
        96,
        Math.round(
          10 +
            Math.min(40, systemsSignals.length * 6) +
            Math.min(28, demonstratedCapabilities.length * 7) +
            Math.min(18, roleSpecificFitScore * 0.18)
        )
      );

  // Anti-stuffing penalty only on Impact/Depth
  const stuffingPenalty =
    explicitSkillEntries.length >= 6 && metricMatches.length === 0 && bulletLines.length < 3 ? 16 : 0;

  // Insufficient evidence guards (Layer C honesty)
  const insufficientEvidenceFlags: string[] = [];
  if (sections.experienceCount === 0 && sections.structuredSections.internships.length === 0) {
    insufficientEvidenceFlags.push(
      "No formal Experience or Internship entries detected — Experience score reflects absence of verified timeline items."
    );
  }
  if (sections.projectCount === 0) {
    insufficientEvidenceFlags.push(
      "No clearly delimited Projects section detected — engineering depth relies on general statements."
    );
  }
  if (metricMatches.length === 0) {
    insufficientEvidenceFlags.push(
      "Zero quantified metrics found (%, ms, req/s, users, accuracy, cost) — add verifiable measurements instead of estimates."
    );
  }
  if (!hasLinks) {
    insufficientEvidenceFlags.push(
      "No GitHub, LinkedIn, or deployed portfolio URLs extracted."
    );
  }
  if (sections.structuredSections.brokenOrDuplicateLinks.length > 0) {
    insufficientEvidenceFlags.push(...sections.structuredSections.brokenOrDuplicateLinks);
  }

  const dimensionScores: DimensionScoreItem[] = [
    {
      key: "atsStructureAndParseability",
      label: "ATS Structure & Parseability",
      weightPercent: 15,
      score: parseabilityScore,
      status: classifyScoreStatus(parseabilityScore),
      evidence: parseabilitySignals,
      guidance:
        parseabilityScore >= 75
          ? "Standard headings and contact links parse cleanly for Workday/Greenhouse ATS parsers."
          : "Add clear Experience, Projects, Technical Skills, and Education headings without multi-column tables.",
    },
    {
      key: "keywordAndSkillAlignment",
      label: "Keyword & Skill Alignment",
      weightPercent: 25,
      score: keywordCoverageScore,
      status: classifyScoreStatus(keywordCoverageScore),
      evidence: [
        `${matchedCritical.length}/${criticalTerms.length} core required skills matched for ${effectiveRoleProfile.title}`,
        `${matchedBonus.length}/${bonusTerms.length} supporting / preferred skills matched`,
        `${explicitSkillEntries.length} total canonical technical skills verified across resume`,
      ],
      guidance:
        missingCritical.length > 0
          ? `Close core gaps for ${effectiveRoleProfile.title} only via real work/projects: ${missingCritical.slice(0, 5).join(", ")}.`
          : `Strong keyword alignment with ${effectiveRoleProfile.title} requirements.`,
    },
    {
      key: "impactAndQuantification",
      label: "Impact & Quantification",
      weightPercent: 20,
      score: Math.max(0, Math.min(100, rawDim3 - stuffingPenalty)),
      status: classifyScoreStatus(rawDim3 - stuffingPenalty),
      evidence: [
        `${metricMatches.length} quantified metric(s) extracted (${metricMatches.slice(0, 4).join(", ") || "none"})`,
        `${ownershipHits.length} ownership engineering verb(s) detected`,
      ],
      guidance:
        metricMatches.length < 3
          ? "Replace passive duty lines with verifiable latency, accuracy, throughput, reliability, or cost metrics."
          : "Good density of measurable production impact statements.",
    },
    {
      key: "projectAndEngineeringDepth",
      label: "Project & Engineering Depth",
      weightPercent: 20,
      score: Math.max(0, rawDim4 - Math.round(stuffingPenalty * 0.5)),
      status: classifyScoreStatus(rawDim4),
      evidence: [
        `${demonstratedCapabilities.length} semantic capability pattern(s) evidenced (${demonstratedCapabilities.map((c) => c.capabilityName).slice(0, 4).join(", ") || "none"})`,
        `${systemsSignals.length} systems/architecture signals (${systemsSignals.slice(0, 5).join(", ") || "minimal"})`,
      ],
      guidance:
        demonstratedCapabilities.length < 2
          ? "Describe architecture choices, evaluation methodology, error handling, and deployment stack inside each project."
          : "Demonstrates credible applied engineering and system ownership.",
    },
    {
      key: "experienceAndProgression",
      label: "Experience & Progression",
      weightPercent: 10,
      score: rawDim5,
      status: classifyScoreStatus(rawDim5),
      evidence: [
        `${sections.experienceCount} experience/internship role(s), ${sections.educationCount} education entry, ${yearMatches.length} timeline marker(s)`,
      ],
      guidance:
        yearMatches.length < 2
          ? "Ensure reverse-chronological dates (YYYY) and clear role/internship titles appear clearly."
          : "Clear career timeline and role ownership markers present.",
    },
    {
      key: "clarityAndConciseness",
      label: "Clarity & Conciseness",
      weightPercent: 10,
      score: rawDim6,
      status: classifyScoreStatus(rawDim6),
      evidence: [
        `${wordCount} total words across ${bulletLines.length} structured bullet/statement lines`,
        `${weakLines.length} weak/unquantified bullet(s) flagged for honest rewrite`,
      ],
      guidance:
        weakLines.length > 0
          ? "Tighten weak bullets into 1–2 line Action + System + Measured Outcome statements."
          : "Concise, high-signal phrasing across bullets.",
    },
  ];

  const weightedSum = dimensionScores.reduce((acc, d) => acc + (d.score * d.weightPercent) / 100, 0);
  const overallScore = Math.max(0, Math.min(100, Math.round(weightedSum)));

  const gradeLabel: ResumeIntelligenceReport["gradeLabel"] =
    overallScore >= 85
      ? "Executive Ready"
      : overallScore >= 72
      ? "Strong"
      : overallScore >= 58
      ? "Competitive"
      : overallScore >= 40
      ? "Developing"
      : "Needs Work";

  const weakBulletRewrites = weakLines
    .slice(0, 6)
    .map((b) => buildHonestBulletRewrite(b, missingCritical));

  const multiJdComparisons: MultiJdComparisonRow[] = jdList.map((jd, idx) => {
    const jdKw = extractKeywordsFromJdText(`${jd.jobTitle || ""} ${jd.jdText}`);
    const jdMatched = jdKw.filter((k) => skillMatchesText(text, k));
    const jdMissing = jdKw.filter((k) => !skillMatchesText(text, k));
    const ratio = jdKw.length > 0 ? jdMatched.length / jdKw.length : 0;
    const jdScore = isVirtuallyEmpty
      ? 5
      : Math.max(10, Math.min(98, Math.round(ratio * 70 + parseabilityScore * 0.3)));
    return {
      index: idx + 1,
      jobTitle: jd.jobTitle?.trim() || `Target Role #${idx + 1}`,
      companyName: jd.companyName?.trim() || "Target Employer",
      matchScore: jdScore,
      matchedKeywords: jdMatched.slice(0, 12),
      missingKeywords: jdMissing.slice(0, 10),
    };
  });

  const recommendedRoles = detectedRoles.map((r) => ({
    key: r.key,
    title: r.title,
    fitScore: r.confidencePercent,
    recommendedInterviewType: r.recommendedInterviewType,
    missingTopSkills: r.missingTopSkills.slice(0, 4),
  }));

  const topMissing = missingCritical.slice(0, 4);
  const roadmap = {
    days7: {
      horizon: "7_DAYS" as const,
      title: "Days 1–7: Quantify & Clean ATS Structure",
      actions: [
        weakBulletRewrites.length > 0
          ? `Rewrite ${weakBulletRewrites.length} flagged bullet(s) using verifiable metrics without inflating claims.`
          : "Audit top 5 experience bullets so every line opens with a strong ownership verb.",
        hasLinks
          ? "Verify GitHub repositories have clear README architecture notes and demo links."
          : "Add clickable GitHub, LinkedIn, and live portfolio URLs in your resume header.",
        `Run one mock ${effectiveRoleProfile.recommendedInterviewType} interview for ${effectiveRoleProfile.title} to pressure-test every project claim.`,
      ],
    },
    days30: {
      horizon: "30_DAYS" as const,
      title: "Days 8–30: Close Critical Role & Architecture Gaps",
      actions: [
        topMissing.length > 0
          ? `Ship a measurable project or production PR demonstrating: ${topMissing.join(", ")}.`
          : `Deepen system-design defense across ${effectiveRoleProfile.title} scalability and failure modes.`,
        "Complete 3 timed coding + system-design sessions on Veyrai to attach verified evidence scorecards.",
      ],
    },
    days90: {
      horizon: "90_DAYS" as const,
      title: "Days 31–90: Target-Role Mastery & Multi-JD Conversion",
      actions: [
        "Maintain tailored role-specific snapshots for your top 3 target companies without diluting core evidence.",
        "Benchmark readiness score progression above 80/100 across resume ATS + live voice interview evaluations.",
      ],
    },
  };

  const actionVerbStrengthScore = isVirtuallyEmpty
    ? 5
    : Math.min(98, Math.round(20 + Math.min(50, ownershipHits.length * 7) + (1 - weakRatio) * 28));

  const subMetrics: ResumeSubMetricsBreakdown = {
    parseabilityScore,
    structureCompletenessScore,
    keywordCoverageScore,
    semanticSkillAlignmentScore,
    quantifiedImpactScore: Math.max(0, Math.min(100, rawDim3 - stuffingPenalty)),
    actionVerbStrengthScore,
    readabilityAndFormattingScore: rawDim6,
    roleSpecificFitScore,
  };

  const coverLetterDraft = buildHonestCoverLetterDraft({
    candidateName: sections.candidateName,
    targetTitle: effectiveRoleProfile.title,
    matchedSkills: matchedKeywords,
    capabilities: demonstratedCapabilities,
    experienceCount: sections.experienceCount,
    projectCount: sections.projectCount,
  });

  return {
    overallScore,
    gradeLabel,
    atsCompatibilityScore: parseabilityScore,
    roleFitScore: roleSpecificFitScore,
    mode,
    targetRoleKey: effectiveRoleProfile.key,
    targetRoleTitle: effectiveRoleProfile.title,
    parseability: {
      score: parseabilityScore,
      status: isVirtuallyEmpty ? "INSUFFICIENT_EVIDENCE" : classifyScoreStatus(parseabilityScore),
      signals: parseabilitySignals,
    },
    subMetrics,
    detectedRoles,
    autoSelectedRole: topAutoRole,
    explicitSkillsByCategory,
    demonstratedCapabilities,
    insufficientEvidenceFlags,
    coverLetterDraft,
    dimensionScores,
    matchedKeywords,
    missingKeywords: {
      critical: missingCritical,
      bonus: missingBonus,
    },
    weakBulletRewrites,
    verificationSummary: {
      verifiedClaimsCount: metricMatches.length + ownershipHits.length + demonstratedCapabilities.length,
      unquantifiedBulletsCount: weakLines.length,
      skillsDetected: explicitSkillEntries.map((s) => s.canonical),
      warnings: [
        ...(isVirtuallyEmpty ? ["Resume text is too short (<25 words) for meaningful evaluation."] : []),
        ...(stuffingPenalty > 0 ? ["High keyword density detected without supporting production metrics."] : []),
        ...(hasEmail ? [] : ["Contact email missing — add a professional email address at top of document."]),
        ...insufficientEvidenceFlags,
      ],
    },
    multiJdComparisons,
    roadmap,
    recommendedRoles,
    attribution: {
      evaluationSource: "DETERMINISTIC_RUBRIC",
      evaluationProvider: "VeyraiResumeEngine",
      evaluationModel: "hybrid-4layer-taxonomy-rubric-v3",
      rubricVersion: "2026-12-18-v3",
      externalLlmUsed: false,
    },
  };
}
