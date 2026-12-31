/**
 * VEYRAI CONTEXT GROUNDING ENGINE (Phase 1, Phase 2 & Phase 3)
 *
 * Central authoritative, session-isolated evidence classification, real-time candidate correction
 * detection, pre-question validation gate, and clean role/experience formatting.
 * Zero DB / Prisma / Node-only dependencies: runs uniformly on Cloudflare Workers & Node.
 */

export type GroundingSourceType =
  | "RESUME_STATEMENT"
  | "REPOSITORY_EVIDENCE"
  | "CONVERSATIONAL_EVIDENCE"
  | "UNCONFIRMED_INFERENCE"
  | "HYPOTHETICAL_SHIFT"
  | "GENERAL_KNOWLEDGE"
  | "REJECTED_CLAIM";

export interface GroundedFactEntry {
  id: string;
  sourceType: GroundingSourceType;
  label: string;
  excerpt: string;
  verifiedByCandidate?: boolean;
  invalidatedAtIso?: string;
  invalidationReason?: string;
}

export interface SessionGroundingLedger {
  sessionId: string;
  targetRole: string;
  experienceLevel: string | null;
  verifiedProjectNames: string[];
  verifiedTechnologies: string[];
  resumeFacts: GroundedFactEntry[];
  repositoryFacts: GroundedFactEntry[];
  conversationalFacts: string[];
  candidateCorrections: Array<{
    turnSeq: number;
    candidateText: string;
    rejectedTopics: string[];
    acknowledgedAtIso: string;
  }>;
  rejectedTopics: string[];
  shiftStatus: "NOT_APPLICABLE" | "DORMANT" | "HYPOTHETICAL_ACTIVE" | "REJECTED_BY_CANDIDATE";
  activeHypotheticalDomain?: string | null;
  activeHypotheticalTitle?: string | null;
  activeHypotheticalPrompt?: string | null;
}

/**
 * Canonical role & experience-level formatter that eliminates duplicated "level level" / "Mid-level, level"
 * artifacts and never invents an unspecified seniority level.
 */
export function formatRoleWithExperience(params: {
  role?: string | null;
  experienceLevel?: string | null;
}): {
  displayRoleWithExperience: string;
  cleanRole: string;
  cleanExperienceLabel: string | null;
} {
  let cleanRole = String(params.role || "Software Engineer")
    .replace(/\s+/g, " ")
    .replace(/\blevel[\s,-]+level\b/gi, "level")
    .replace(/,\s*level\b/gi, "")
    .trim();
  if (!cleanRole) cleanRole = "Software Engineer";

  const rawExp = String(params.experienceLevel || "").trim();
  if (
    !rawExp ||
    /^(not_specified|unspecified|none|n\/a|unknown|all|null|undefined)$/i.test(rawExp) ||
    /\b(?:adaptive|difficulty|easy|medium|hard)\b/i.test(rawExp)
  ) {
    return {
      displayRoleWithExperience: cleanRole,
      cleanRole,
      cleanExperienceLabel: null,
    };
  }

  let normalizedExp: string | null = null;
  const upper = rawExp.toUpperCase().replace(/[^A-Z0-9_+]/g, "_");
  if (/FRESHER|ENTRY/.test(upper)) normalizedExp = "Entry-level";
  else if (/ZERO_TO_ONE|JUNIOR/.test(upper)) normalizedExp = "Junior";
  else if (/ONE_TO_THREE|THREE_TO_FIVE|MID/.test(upper)) normalizedExp = "Mid-level";
  else if (/STAFF|PRINCIPAL/.test(upper)) normalizedExp = "Staff";
  else if (/SENIOR/.test(upper)) normalizedExp = "Senior";
  else if (/FIVE_PLUS|LEAD/.test(upper)) normalizedExp = "Senior";
  else {
    // Strip redundant `-level level` or duplicate trailing `level` tokens cleanly
    const stripped = rawExp
      .replace(/[,;]+/g, " ")
      .replace(/(\b\w+-level)(?:\s*-?\s*level)+\b/gi, "$1")
      .replace(/\blevel(?:\s+level)+\b/gi, "level")
      .replace(/\s+/g, " ")
      .trim();
    if (stripped && !/^(adaptive|unspecified|none)$/i.test(stripped)) {
      normalizedExp = stripped.charAt(0).toUpperCase() + stripped.slice(1);
    }
  }

  if (!normalizedExp) {
    return { displayRoleWithExperience: cleanRole, cleanRole, cleanExperienceLabel: null };
  }

  // Avoid repeating seniority if role already contains it (e.g. "Senior Software Engineer" + "Senior")
  const expCoreWord = normalizedExp.replace(/-level$/i, "").toLowerCase();
  if (cleanRole.toLowerCase().includes(expCoreWord)) {
    return {
      displayRoleWithExperience: cleanRole,
      cleanRole,
      cleanExperienceLabel: normalizedExp,
    };
  }

  return {
    displayRoleWithExperience: `${normalizedExp} ${cleanRole}`,
    cleanRole,
    cleanExperienceLabel: normalizedExp,
  };
}

/**
 * Removes duplicated experience-level phrasing and comma artifacts from any generated interviewer text.
 */
export function normalizeInterviewerRoleText(text: string): string {
  return String(text || "")
    .replace(/\b(Mid|Senior|Entry|Junior|Staff|Principal)-level\s*[,-]*\s*level\b/gi, "$1-level")
    .replace(/\b(Junior|Senior|Fresher)\s+(fresher-level|junior-level|senior-level)(?:\s+level)+\b/gi, (_, a) =>
      /fresher/i.test(a) ? "Entry-level" : a
    )
    .replace(/\bdifficulty\s+level\s+level\b/gi, "difficulty")
    .replace(/\blevel[\s,-]+level\b/gi, "level")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Builds or hydrates an isolated per-interview Grounding Ledger from authorized artifacts.
 */
export function buildSessionGroundingLedger(params: {
  sessionId: string;
  targetRole: string;
  experienceLevel?: string | null;
  projectName?: string | null;
  projectArchitecture?: string | null;
  technicalDomains?: string[] | null;
  resumeExcerpt?: string | null;
  existingLedger?: Partial<SessionGroundingLedger> | null;
  shiftScenario?: {
    transformedDomain?: string | null;
    transformedTitle?: string | null;
    scenarioPrompt?: string | null;
  } | null;
}): SessionGroundingLedger {
  const formattedRole = formatRoleWithExperience({
    role: params.targetRole,
    experienceLevel: params.experienceLevel,
  });

  const existing = params.existingLedger;
  const projectNames = new Set<string>();
  for (const p of existing?.verifiedProjectNames || []) {
    if (p && p.trim()) projectNames.add(p.trim());
  }
  const cleanProj = String(params.projectName || "").trim();
  if (
    cleanProj &&
    cleanProj.length >= 2 &&
    !/^(primary system architecture|untitled|test project|none)$/i.test(cleanProj)
  ) {
    projectNames.add(cleanProj);
    if (cleanProj.includes("/")) {
      const shortName = cleanProj.split("/").pop()?.trim();
      if (shortName) projectNames.add(shortName);
      projectNames.add(cleanProj.replace(/-/g, " "));
    }
  }

  const techSet = new Set<string>();
  for (const t of [...(existing?.verifiedTechnologies || []), ...(params.technicalDomains || [])]) {
    const clean = String(t || "").trim();
    if (clean.length >= 2) techSet.add(clean);
  }

  const repositoryFacts: GroundedFactEntry[] = [...(existing?.repositoryFacts || [])];
  if (repositoryFacts.length === 0 && (cleanProj || params.projectArchitecture)) {
    repositoryFacts.push({
      id: "repo_primary",
      sourceType: "REPOSITORY_EVIDENCE",
      label: cleanProj || "Selected Project",
      excerpt: String(params.projectArchitecture || cleanProj).slice(0, 600),
      verifiedByCandidate: true,
    });
  }

  const resumeFacts: GroundedFactEntry[] = [...(existing?.resumeFacts || [])];
  if (resumeFacts.length === 0 && params.resumeExcerpt && params.resumeExcerpt.trim().length >= 15) {
    resumeFacts.push({
      id: "resume_primary",
      sourceType: "RESUME_STATEMENT",
      label: "Candidate Resume Summary",
      excerpt: params.resumeExcerpt.trim().slice(0, 700),
      verifiedByCandidate: true,
    });
  }

  const rejectedTopics = Array.from(
    new Set((existing?.rejectedTopics || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean))
  );

  const shiftDomain = params.shiftScenario?.transformedDomain || existing?.activeHypotheticalDomain || null;
  const shiftRejected =
    existing?.shiftStatus === "REJECTED_BY_CANDIDATE" ||
    Boolean(
      shiftDomain &&
        rejectedTopics.some(
          (rej) =>
            shiftDomain.toLowerCase().includes(rej) ||
            rej.includes(shiftDomain.toLowerCase().replace(/_/g, " "))
        )
    );

  return {
    sessionId: params.sessionId,
    targetRole: formattedRole.cleanRole,
    experienceLevel: formattedRole.cleanExperienceLabel,
    verifiedProjectNames: Array.from(projectNames),
    verifiedTechnologies: Array.from(techSet),
    resumeFacts,
    repositoryFacts,
    conversationalFacts: [...(existing?.conversationalFacts || [])].slice(-12),
    candidateCorrections: [...(existing?.candidateCorrections || [])].slice(-8),
    rejectedTopics,
    shiftStatus: shiftRejected
      ? "REJECTED_BY_CANDIDATE"
      : existing?.shiftStatus || (params.shiftScenario?.scenarioPrompt ? "DORMANT" : "NOT_APPLICABLE"),
    activeHypotheticalDomain: shiftRejected ? null : shiftDomain,
    activeHypotheticalTitle: shiftRejected
      ? null
      : params.shiftScenario?.transformedTitle || existing?.activeHypotheticalTitle || null,
    activeHypotheticalPrompt: shiftRejected
      ? null
      : params.shiftScenario?.scenarioPrompt || existing?.activeHypotheticalPrompt || null,
  };
}

export interface CandidateCorrectionDetection {
  isCorrection: boolean;
  rejectedTerms: string[];
  correctionSummary: string;
}

const CORRECTION_PATTERNS: RegExp[] = [
  /\bi\s+(?:never|didn't|did not|have not|haven't)\s+(?:mention|build|built|create|created|work on|use|implement|say|make)\b/i,
  /\b(?:not in|isn't in|is not in|nowhere in)\s+(?:my|the)\s+(?:resume|cv|repo|repository|project|github)\b/i,
  /\bwrong\s+(?:project|repo|assumption|topic|premise|domain)\b/i,
  /\bthat'?s not\s+(?:my project|what i built|in my resume|in my repo|true|correct)\b/i,
  /\byou (?:made up|invented|hallucinated|assumed)\b/i,
  /\bplease\s+(?:stick to|return to|focus on|ask about)\s+(?:my|the actual)\b/i,
];

const STOP_NOUNS = new Set([
  "project", "system", "repo", "repository", "resume", "mention", "built", "build",
  "work", "working", "about", "anything", "something", "nothing", "kind", "thing",
  "which", "their", "there", "these", "those", "using", "based", "never", "didn",
  "haven", "would", "could", "should", "explain", "walk", "through", "existing",
]);

/**
 * Real-Time Correction Intelligence: detects when the candidate corrects an unsupported assumption
 * by the interviewer so the engine invalidates the false claim immediately and pivots cleanly.
 */
export function detectCandidateCorrection(params: {
  candidateText: string;
  previousInterviewerQuestion?: string | null;
  activeHypotheticalDomain?: string | null;
  verifiedCorpusText?: string;
}): CandidateCorrectionDetection {
  const clean = String(params.candidateText || "").trim();
  if (!clean) return { isCorrection: false, rejectedTerms: [], correctionSummary: "" };

  const matched = CORRECTION_PATTERNS.some((re) => re.test(clean));
  if (!matched) {
    return { isCorrection: false, rejectedTerms: [], correctionSummary: "" };
  }

  const verifiedLower = String(params.verifiedCorpusText || "").toLowerCase();
  const terms = new Set<string>();

  // Extract domain nouns mentioned specifically inside the denial ("drone monitoring system" -> "drone", "monitoring", etc.)
  const textTokens = clean
    .toLowerCase()
    .replace(/[^a-z0-9\-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_NOUNS.has(w));
  const prevTokens = String(params.previousInterviewerQuestion || "")
    .toLowerCase()
    .replace(/[^a-z0-9\-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_NOUNS.has(w));

  for (const t of textTokens) {
    if (prevTokens.includes(t) && !verifiedLower.includes(t)) {
      terms.add(t);
    }
  }

  // Also flag multi-word hyphenated phrases or domain nouns not found in verified corpus
  const phrases = clean.match(/\b[a-z]{4,}(?:-[a-z]{4,})+\b/gi) || [];
  for (const ph of phrases) {
    const lp = ph.toLowerCase();
    if (!verifiedLower.includes(lp)) terms.add(lp);
  }
  for (const t of prevTokens) {
    if (/drone|uav|aerial|flight|telemetry|anomaly|hospital|patient|kiosk|ambulance|maritime|vessel|crane|retail/i.test(t) && !verifiedLower.includes(t)) {
      terms.add(t);
    }
  }
  if (params.activeHypotheticalDomain) {
    for (const part of params.activeHypotheticalDomain.toLowerCase().split(/[_\s]+/)) {
      if (part.length >= 4 && !verifiedLower.includes(part)) {
        terms.add(part);
      }
    }
  }

  const rejectedTerms = Array.from(terms).slice(0, 12);
  return {
    isCorrection: true,
    rejectedTerms,
    correctionSummary:
      rejectedTerms.length > 0
        ? `Candidate clarified they never built or mentioned: ${rejectedTerms.join(", ")}.`
        : "Candidate corrected an unsupported interviewer assumption.",
  };
}

/**
 * Generates an honest, respectful acknowledgment + pivot directly back to verified evidence.
 */
export function buildGroundedCorrectionRecoveryPrompt(params: {
  ledger: SessionGroundingLedger;
  correction: CandidateCorrectionDetection;
}): string {
  const proj = params.ledger.verifiedProjectNames[0];
  const techs = params.ledger.verifiedTechnologies.slice(0, 3).join(", ");

  if (proj) {
    return `You're right—I introduced an unrelated assumption there and removed it from our session context. Let's return directly to your ${proj}${techs ? ` (${techs})` : ""}: could you walk me through how its core components communicate end to end?`;
  }
  return `You're completely right—I introduced an unsupported assumption there, and I've discarded it. Focusing strictly on your ${params.ledger.targetRole} experience${techs ? ` (${techs})` : ""}, what was the most challenging architectural decision you made in a system you actually built?`;
}

export interface QuestionValidationResult {
  valid: boolean;
  reasons: string[];
}

const UNSUPPORTED_OWNERSHIP_CUES: Array<{ pattern: RegExp; domainLabel: string }> = [
  { pattern: /\byour\s+drone[\s\-a-z]*\b|\bdrones?\b.*\b(?:you\s+built|your\s+project|your\s+system|image\s+streams)\b/i, domainLabel: "drone" },
  { pattern: /\b(?:for|in)\s+the\s+drone[- ]?monitoring\s+(?:use\s+case|project|system)\b/i, domainLabel: "drone" },
  { pattern: /\byour\s+(?:hospital|clinical|patient|triage|ambulance|maritime|vessel|crane)\b/i, domainLabel: "unverified domain" },
];

/**
 * Pre-Question Validation Gate (Phase 1 Section 5):
 * Checks every candidate question BEFORE display or TTS speech synthesis.
 */
export function validateQuestionBeforeOutput(params: {
  questionText: string;
  ledger: SessionGroundingLedger;
  allowHypotheticalShift?: boolean;
  previousQuestions?: string[];
}): QuestionValidationResult {
  const q = String(params.questionText || "").trim();
  const qLower = q.toLowerCase();
  const reasons: string[] = [];

  if (q.length < 15) {
    reasons.push("Question is too short or empty.");
  }

  if (/\blevel[\s,-]+level\b/i.test(q) || /\b(?:mid|senior|entry|junior)-level,\s*level\b/i.test(q)) {
    reasons.push("Contains duplicated seniority/level phrasing.");
  }

  if (/\b(?:provide|give me|enter|share)\s+(?:your\s+)?interview\s*id\b/i.test(q)) {
    reasons.push("Requested internal interview ID from candidate.");
  }

  // Build verified corpus text to distinguish genuine evidence from hallucinated attribution
  const verifiedCorpus = [
    params.ledger.targetRole,
    ...params.ledger.verifiedProjectNames,
    ...params.ledger.verifiedTechnologies,
    ...params.ledger.resumeFacts.map((f) => `${f.label} ${f.excerpt}`),
    ...params.ledger.repositoryFacts.map((f) => `${f.label} ${f.excerpt}`),
    ...params.ledger.conversationalFacts,
  ]
    .join(" ")
    .toLowerCase();

  // Check explicitly invalidated/rejected topics (NEVER bring back a rejected assumption!)
  for (const rej of params.ledger.rejectedTopics) {
    if (rej.length >= 4 && qLower.includes(rej) && !verifiedCorpus.includes(rej)) {
      reasons.push(`Referenced candidate-rejected topic "${rej}".`);
    }
  }

  // Check ownership attribution hallucinations ("your drone project", "for the drone-monitoring use case")
  for (const cue of UNSUPPORTED_OWNERSHIP_CUES) {
    if (cue.pattern.test(q) && !verifiedCorpus.includes(cue.domainLabel)) {
      reasons.push(`Attributed unverified ownership of "${cue.domainLabel}" to candidate.`);
    }
  }

  // Check whether question introduces an unverified hypothetical SHIFT domain without explicitly labeling it hypothetical
  if (params.ledger.activeHypotheticalDomain) {
    const shiftWords = params.ledger.activeHypotheticalDomain
      .toLowerCase()
      .split(/[_\s]+/)
      .filter((w) => w.length >= 4 && !verifiedCorpus.includes(w));
    const mentionsShift = shiftWords.some((w) => qLower.includes(w));
    if (mentionsShift) {
      if (!params.allowHypotheticalShift || params.ledger.shiftStatus === "REJECTED_BY_CANDIDATE") {
        reasons.push("Referenced blocked/unsolicited SHIFT domain.");
      } else {
        const explicitlyHypothetical = /\b(?:hypothetical|hypothetically|suppose|imagine|what\s+if|transfer\s+scenario|unfamiliar\s+scenario|thought\s+experiment)\b/i.test(
          q
        );
        const falseAttribution = /\b(?:your\s+(?:drone|maritime|hospital|freight)|you\s+(?:mentioned|built|designed)\s+(?:a|the)\s+(?:drone|maritime|hospital))\b/i.test(
          q
        );
        if (!explicitlyHypothetical || falseAttribution) {
          reasons.push("Introduced SHIFT domain without explicit hypothetical framing or attributed it as candidate's project.");
        }
      }
    }
  }

  // Exact or near-exact repeat check
  if (params.previousQuestions?.some((prev) => prev.trim().toLowerCase() === qLower)) {
    reasons.push("Repeated an exact previous question.");
  }

  return {
    valid: reasons.length === 0,
    reasons,
  };
}

/**
 * Formats strict grounding rules for both LLM orchestrator AND Cartesia Managed Agent instructions.
 */
export function buildAuthoritativeGroundingPromptSection(ledger: SessionGroundingLedger): string {
  const lines: string[] = [
    "AUTHORITATIVE SESSION GROUNDING LEDGER (STRICT FACTUAL BOUNDARY):",
    `- Target Role: ${ledger.experienceLevel ? `${ledger.experienceLevel} ${ledger.targetRole}` : ledger.targetRole}`,
    ledger.verifiedProjectNames.length > 0
      ? `- VERIFIED PROJECTS (ONLY project work candidate built): ${ledger.verifiedProjectNames.join(", ")}`
      : "- VERIFIED PROJECTS: None explicitly supplied — ask candidate about systems they actually built rather than inventing projects.",
    ledger.verifiedTechnologies.length > 0
      ? `- VERIFIED TECH/SKILLS: ${ledger.verifiedTechnologies.slice(0, 14).join(", ")}`
      : "",
    ledger.repositoryFacts.length > 0
      ? `- OBSERVED REPO EVIDENCE: ${ledger.repositoryFacts.map((f) => f.excerpt).join(" | ").slice(0, 500)}`
      : "",
    ledger.rejectedTopics.length > 0
      ? `- FORBIDDEN / REJECTED ASSUMPTIONS (CANDIDATE EXPLICITLY DENIED THESE — NEVER MENTION OR ASK ABOUT THEM AGAIN): ${ledger.rejectedTopics.join(", ")}`
      : "",
    "- RULE 1 (NO FABRICATED WORK): NEVER say 'you mentioned', 'in your [X] project', or assume any technology, use case, or project unless it appears in VERIFIED PROJECTS, OBSERVED REPO EVIDENCE, resume, or actual candidate transcript.",
    "- RULE 2 (CORRECTION HANDLING): If candidate says they did not build/mention something, immediately apologize concisely, drop that line of questioning permanently, and pivot back to their verified project or general role fundamentals.",
    ledger.shiftStatus !== "REJECTED_BY_CANDIDATE" && ledger.activeHypotheticalPrompt
      ? `- OPTIONAL HYPOTHETICAL SHIFT (STRICTLY HYPOTHETICAL — CANDIDATE NEVER BUILT THIS): ONLY if shifting to test cross-domain transfer later in the session, explicitly preface with 'Hypothetically, applying concepts from your actual work to an unfamiliar scenario...'. NEVER claim the candidate built '${ledger.activeHypotheticalTitle || ledger.activeHypotheticalDomain}'.`
      : "- SHIFT STATUS: No hypothetical transfer domain active; stick strictly to candidate's actual work and role fundamentals.",
  ];
  return lines.filter(Boolean).join("\n");
}
