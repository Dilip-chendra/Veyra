/**
 * Veyrai Question Distribution & Dynamic Personalized Greeting Engine
 *
 * Pure zero-Node-dependency module shared safely across Cloudflare Edge Workers,
 * Next.js Node routes, and test suites.
 *
 * Guarantees:
 * - True Web Crypto unbiased Fisher-Yates shuffling (`crypto.getRandomValues` + monotonic counter)
 *   so repeated interview starts within the same second/session receive distinct selections.
 * - Cross-session per-user question history exclusion + global least-recently-used exposure decay.
 * - Stratified topic and difficulty balancing for coding, system design, technical, and behavioral Q&A.
 * - Semantic similarity / duplicate detection to prevent paraphrased repeats inside an interview.
 * - Dynamic, context-aware interview greetings spoken ONLY once inside LiveRoom entry
 *   with recent per-user greeting deduplication and diverse fallback templates.
 */

import { formatRoleWithExperience, normalizeInterviewerRoleText } from "../ai/contextGroundingEngine.ts";
import { resolveCanonicalRole, type RoleSlug } from "../knowledge-bank/roleCatalog.ts";

export function extractRecentUserInterviewHistory(
  rawBlueprints: ReadonlyArray<string | Record<string, any> | null | undefined>
): {
  recentGreetings: string[];
  recentQuestionIds: string[];
  exposureCounts: Record<string, number>;
} {
  const recentGreetings: string[] = [];
  const recentQuestionIds: string[] = [];
  const exposureCounts: Record<string, number> = {};

  for (const raw of rawBlueprints) {
    if (!raw) continue;
    let bp: Record<string, any> = {};
    if (typeof raw === "string") {
      try {
        bp = JSON.parse(raw);
      } catch {
        continue;
      }
    } else if (typeof raw === "object") {
      bp = raw;
    }

    if (typeof bp.initialQuestion === "string" && bp.initialQuestion.trim()) {
      recentGreetings.push(bp.initialQuestion.trim());
    }

    const qHistory = Array.isArray(bp.roundState?.questionHistory)
      ? bp.roundState.questionHistory
      : [];
    for (const q of qHistory) {
      const qid = typeof q?.id === "string" ? q.id.trim() : "";
      if (qid) {
        recentQuestionIds.push(qid);
        exposureCounts[qid] = (exposureCounts[qid] || 0) + 1;
      }
    }

    const preloadedCoding = Array.isArray(bp.roundState?.preloadedCodingIds)
      ? bp.roundState.preloadedCodingIds
      : [];
    const preloadedDesign = Array.isArray(bp.roundState?.preloadedDesignIds)
      ? bp.roundState.preloadedDesignIds
      : [];
    // Softly count the head preloaded item only if history was empty
    if (qHistory.length === 0) {
      for (const hid of [...preloadedCoding.slice(0, 1), ...preloadedDesign.slice(0, 1)]) {
        if (typeof hid === "string" && hid.trim()) {
          exposureCounts[hid] = (exposureCounts[hid] || 0) + 1;
        }
      }
    }
  }

  return {
    recentGreetings: Array.from(new Set(recentGreetings)).slice(0, 10),
    recentQuestionIds: Array.from(new Set(recentQuestionIds)).slice(0, 40),
    exposureCounts,
  };
}

export interface GreetingGenerationInput {
  candidateName?: string | null;
  role: string;
  interviewType: string;
  experienceLevel?: string | null;
  interviewerName?: string | null;
  skills?: string[];
  projectName?: string | null;
  recentGreetings?: string[];
  sessionSalt?: string;
}

export interface GreetingGenerationResult {
  greeting: string;
  templateId: string;
  personalizedWith: {
    hasCandidateName: boolean;
    hasProject: boolean;
    hasSkills: boolean;
    interviewType: string;
  };
}

let entropyCounter = 0;

/**
 * Generates an unbiased float in [0, 1) using Web Crypto when available, falling
 * back cleanly to mixed monotonic counter + Math.random().
 */
export function nextSecureRandomFloat(seedSalt = ""): number {
  entropyCounter = (entropyCounter + 1) >>> 0;
  try {
    const gCrypto = globalThis?.crypto;
    if (gCrypto && typeof gCrypto.getRandomValues === "function") {
      const buf = new Uint32Array(2);
      gCrypto.getRandomValues(buf);
      let mix = buf[0] ^ ((buf[1] + entropyCounter * 2654435761) >>> 0);
      if (seedSalt) {
        for (let i = 0; i < seedSalt.length; i++) {
          mix = (mix ^ seedSalt.charCodeAt(i)) * 16777619;
        }
      }
      return ((mix >>> 0) % 0x10000000) / 0x10000000;
    }
  } catch {}
  return Math.random();
}

export function nextSecureRandomInt(maxExclusive: number, seedSalt = ""): number {
  if (maxExclusive <= 1) return 0;
  return Math.floor(nextSecureRandomFloat(seedSalt) * maxExclusive) % maxExclusive;
}

/**
 * Cryptographically unbiased Fisher-Yates shuffle. Does not mutate the input array.
 */
export function fisherYatesShuffle<T>(items: readonly T[], seedSalt = ""): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = nextSecureRandomInt(i + 1, `${seedSalt}_${i}`);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function normalizeComparisonText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "to", "for", "of", "in", "on", "with", "your",
  "you", "what", "how", "why", "walk", "me", "through", "tell", "about", "can",
  "explain", "describe", "design", "would", "have", "that", "this", "is", "are",
]);

function extractMeaningfulTokens(text: string): Set<string> {
  const norm = normalizeComparisonText(text);
  const out = new Set<string>();
  for (const tok of norm.split(" ")) {
    if (tok.length >= 3 && !STOPWORDS.has(tok)) out.add(tok);
  }
  return out;
}

/**
 * Computes token Jaccard similarity in [0, 1] between two questions or greetings.
 */
export function computeSemanticSimilarity(a: string, b: string): number {
  const normA = normalizeComparisonText(a);
  const normB = normalizeComparisonText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  const tokA = extractMeaningfulTokens(normA);
  const tokB = extractMeaningfulTokens(normB);
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let inter = 0;
  for (const t of tokA) {
    if (tokB.has(t)) inter += 1;
  }
  const union = tokA.size + tokB.size - inter;
  return union > 0 ? inter / union : 0;
}

export function areQuestionsSemanticallySimilar(
  candidateText: string,
  previousTexts: readonly string[],
  threshold = 0.62
): boolean {
  const normCand = normalizeComparisonText(candidateText);
  if (!normCand) return false;
  for (const prev of previousTexts) {
    const normPrev = normalizeComparisonText(prev);
    if (!normPrev) continue;
    if (normCand === normPrev) return true;
    if (normCand.length >= 24 && normPrev.includes(normCand)) return true;
    if (normPrev.length >= 24 && normCand.includes(normPrev)) return true;
    if (computeSemanticSimilarity(normCand, normPrev) >= threshold) return true;
  }
  return false;
}

function resolveCandidateFirstName(rawName?: string | null): string | null {
  const clean = String(rawName || "").trim();
  if (!clean) return null;
  if (clean.includes("@")) return null;
  const first = clean.split(/\s+/)[0]?.replace(/[^a-zA-Z'-]/g, "") || "";
  if (!first || first.length < 2) return null;
  if (/^(candidate|user|test|admin|guest|member|anonymous|demo)$/i.test(first)) return null;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/**
 * Generates a fresh, natural, personalized interview greeting that avoids repeating
 * recent greetings shown to the same candidate while staying concise (2-3 spoken sentences).
 */
export function generatePersonalizedGreeting(
  input: GreetingGenerationInput
): GreetingGenerationResult {
  const firstName = resolveCandidateFirstName(input.candidateName);
  const formattedRole = formatRoleWithExperience({
    role: input.role,
    experienceLevel: input.experienceLevel,
  });
  const role = formattedRole.displayRoleWithExperience;
  const interviewTypeUpper = String(input.interviewType || "TECHNICAL").trim().toUpperCase();
  const expPhrase = "";
  const cleanSkills = (input.skills || [])
    .map((s) => String(s || "").trim())
    .filter((s) => s.length >= 2 && s.length <= 36)
    .slice(0, 3);
  const cleanProject =
    input.projectName &&
    String(input.projectName).trim().length >= 3 &&
    !/^(primary system architecture|untitled|test project)$/i.test(String(input.projectName).trim())
      ? String(input.projectName).trim()
      : null;

  const hiPrefix = firstName ? `Hi ${firstName}, glad you could join today.` : `Thanks for joining today.`;
  const hiShort = firstName ? `Good to meet you, ${firstName}.` : `Good to meet you.`;
  const hiWarm = firstName ? `Welcome in, ${firstName}.` : `Welcome in.`;

  interface CandidateTemplate {
    id: string;
    score: number;
    text: string;
  }

  const templates: CandidateTemplate[] = [];

  if (cleanProject && cleanSkills.length >= 2) {
    const sk = cleanSkills.slice(0, 2).join(" and ");
    templates.push(
      {
        id: "proj_skills_arch",
        score: 95,
        text: `${hiShort} For this ${expPhrase}${role} conversation, I'd love to start with ${cleanProject} and your work around ${sk}. Walk me through the hardest architectural constraint you had to solve there and how it turned out in practice.`,
      },
      {
        id: "proj_skills_scale",
        score: 94,
        text: `${hiPrefix} Since we're focusing on ${expPhrase}${role}, let's dig straight into ${cleanProject} alongside your ${sk} experience. Which design decision carried the highest risk, and what would you change if you rebuilt it today?`,
      }
    );
  }

  if (cleanProject) {
    templates.push(
      {
        id: "proj_bottleneck",
        score: 88,
        text: `${hiWarm} To kick off our ${expPhrase}${role} discussion, take me inside ${cleanProject}. What was the trickiest bottleneck or failure mode you encountered, and how did you reason through the trade-offs?`,
      },
      {
        id: "proj_ownership",
        score: 87,
        text: `${hiShort} Let's start with ${cleanProject} as our anchor for this ${expPhrase}${role} session. Give me a quick mental model of the architecture and the specific piece you personally owned end to end.`,
      }
    );
  }

  if (cleanSkills.length > 0) {
    const skList = cleanSkills.slice(0, 3).join(", ");
    templates.push(
      {
        id: "skills_deep_dive",
        score: 82,
        text: `${hiPrefix} Looking at your background in ${skList} for this ${expPhrase}${role} track, tell me about a recent production challenge where getting those fundamentals right really mattered.`,
      },
      {
        id: "skills_tradeoff",
        score: 81,
        text: `${hiShort} We'll explore several core areas for the ${expPhrase}${role} role, starting with your hands-on experience in ${cleanSkills[0]}. What is one subtle engineering trade-off you learned the hard way recently?`,
      }
    );
  }

  if (interviewTypeUpper.includes("CODING")) {
    templates.push(
      {
        id: "coding_warmup_1",
        score: 76,
        text: `${hiShort} This ${expPhrase}${role} session will blend live implementation with clear algorithmic reasoning. Before we open the editor, tell me briefly about a performance-critical bug or complexity bottleneck you solved recently.`,
      },
      {
        id: "coding_warmup_2",
        score: 75,
        text: `${hiWarm} Glad to work through this ${expPhrase}${role} coding round with you. Give me a thirty-second snapshot of the codebase you've spent the most time in lately, then we'll jump right into a problem.`,
      },
      {
        id: "coding_warmup_3",
        score: 74,
        text: `${hiPrefix} Today we're evaluating problem solving, edge-case rigor, and clean code for the ${expPhrase}${role} bar. To warm up, what data structure or optimization pattern has saved you the most latency in recent work?`,
      }
    );
  } else if (interviewTypeUpper.includes("SYSTEM") || interviewTypeUpper.includes("DESIGN")) {
    templates.push(
      {
        id: "sd_warmup_1",
        score: 76,
        text: `${hiShort} Today's ${expPhrase}${role} session centers on distributed architecture, reliability, and clear trade-offs. Before we sketch on the canvas, tell me about the highest-throughput or trickiest service you've helped design.`,
      },
      {
        id: "sd_warmup_2",
        score: 75,
        text: `${hiWarm} In this ${expPhrase}${role} architecture round, I care most about how you reason under scale and failure constraints. What production system have you built or evolved that you're most proud of—or learned the most from?`,
      },
      {
        id: "sd_warmup_3",
        score: 74,
        text: `${hiPrefix} Let's dive into systems thinking for the ${expPhrase}${role} level. Briefly walk me through a real architecture change where consistency, caching, or fault isolation was a deciding factor.`,
      }
    );
  } else if (interviewTypeUpper.includes("BEHAVIORAL")) {
    templates.push(
      {
        id: "beh_1",
        score: 76,
        text: `${hiWarm} In this ${expPhrase}${role} conversation, I'd like to understand how you collaborate and handle ambiguity under real deadlines. Start by telling me about a high-stakes disagreement on technical direction and how you resolved it.`,
      },
      {
        id: "beh_2",
        score: 75,
        text: `${hiShort} Thanks for making time for this ${expPhrase}${role} conversation. Tell me about a project where requirements shifted mid-flight—how did you align stakeholders and still ship cleanly?`,
      },
      {
        id: "beh_3",
        score: 74,
        text: `${hiPrefix} Today let's look closely at engineering judgment, ownership, and impact for ${expPhrase}${role}. Walk me through a mistake or outage you took ownership of and what systemic fix came out of it.`,
      }
    );
  }

  // Diverse general technical & fallback greeting library (so 20+ sessions stay distinct)
  templates.push(
    {
      id: "gen_real_problem",
      score: 70,
      text: `${hiPrefix} For this ${expPhrase}${role} discussion, skip the rehearsed bio and tell me about the most interesting engineering problem on your plate over the past year—what broke, what surprised you, and how you fixed it.`,
    },
    {
      id: "gen_scale_lesson",
      score: 69,
      text: `${hiWarm} Let's keep this ${expPhrase}${role} interview grounded in real engineering depth. Tell me about a system you owned that hit an unexpected scaling or reliability wall, and how you diagnosed the root cause.`,
    },
    {
      id: "gen_pride_build",
      score: 68,
      text: `${hiShort} We'll explore how you think through architecture, debugging, and trade-offs for the ${expPhrase}${role} track. To get us moving, which system or feature best represents your engineering judgment right now?`,
    },
    {
      id: "gen_refactor_story",
      score: 67,
      text: `${hiPrefix} Great to connect for this ${expPhrase}${role} session. Walk me through a legacy bottleneck or complex component you personally re-architected—and how you verified the improvement without breaking callers.`,
    },
    {
      id: "gen_constraint_choice",
      score: 66,
      text: `${hiWarm} Let's jump right into technical specifics for this ${expPhrase}${role} conversation. Describe a time you had to choose between shipping fast and paying down structural debt—what signals guided your call?`,
    },
    {
      id: "gen_end_to_end",
      score: 65,
      text: `${hiShort} Looking forward to learning how you build for this ${expPhrase}${role} role. Pick one non-trivial system you drove from design through production and break down its critical path for me.`,
    },
    {
      id: "gen_reliability",
      score: 64,
      text: `${hiPrefix} To kick off our ${expPhrase}${role} interview, walk me through the toughest production incident or data-integrity issue you've debugged recently and what safeguards you put in afterward.`,
    }
  );

  const recent = (input.recentGreetings || []).filter(Boolean);
  const nonRepeated = templates.filter(
    (t) => !areQuestionsSemanticallySimilar(t.text, recent, 0.48)
  );
  const pool = nonRepeated.length > 0 ? nonRepeated : templates;

  const maxScore = Math.max(...pool.map((t) => t.score));
  // Take high-affinity band (within 18 pts of best match) and randomize fairly using Web Crypto Fisher-Yates
  const topBand = pool.filter((t) => t.score >= maxScore - 18);
  const shuffled = fisherYatesShuffle(topBand, `${input.sessionSalt || ""}_${role}_${Date.now()}`);
  const chosen = shuffled[0] || templates[0];

  return {
    greeting: normalizeInterviewerRoleText(chosen.text),
    templateId: chosen.id,
    personalizedWith: {
      hasCandidateName: Boolean(firstName),
      hasProject: Boolean(cleanProject),
      hasSkills: cleanSkills.length > 0,
      interviewType: interviewTypeUpper,
    },
  };
}

export interface DistributableItem {
  id: string;
  title?: string;
  q?: string;
  topic?: string;
  focusArea?: string;
  domain?: string;
  difficulty?: string;
  roleSlug?: string;
  roleSlugs?: string[];
}

export interface StratifiedSelectionOptions<T extends DistributableItem> {
  pool: readonly T[];
  roleSlug: string;
  count: number;
  recentQuestionIds?: readonly string[];
  excludeIds?: readonly string[];
  excludeTitles?: readonly string[];
  exposureCounts?: Record<string, number>;
  difficultyBias?: string;
  focusArea?: string;
  seedSalt?: string;
}

export interface StratifiedSelectionResult<T extends DistributableItem> {
  selected: T[];
  exhaustedUnseenReset: boolean;
  topicBreakdown: Record<string, number>;
  difficultyBreakdown: Record<string, number>;
}

function normDiff(d?: string): "EASY" | "MEDIUM" | "HARD" {
  const up = String(d || "").trim().toUpperCase();
  if (up === "EASY" || up === "JUNIOR" || up === "FOUNDATIONAL") return "EASY";
  if (up === "HARD" || up === "SENIOR" || up === "STAFF" || up === "PRINCIPAL") return "HARD";
  return "MEDIUM";
}

/**
 * Selects a diverse, role-matched, non-repetitive batch of questions/problems using:
 * 1. Hard exclusion of current-session IDs/titles.
 * 2. Cross-session recent-question avoidance with automatic least-recently-used cycle reset.
 * 3. Cryptographically unbiased Fisher-Yates shuffling within exposure/affinity tiers.
 * 4. Stratified topic & difficulty balancing so consecutive picks span subtopics & levels.
 */
export function selectStratifiedQuestions<T extends DistributableItem>(
  opts: StratifiedSelectionOptions<T>
): StratifiedSelectionResult<T> {
  const hardExcludeIds = new Set(opts.excludeIds || []);
  const hardExcludeTitles = (opts.excludeTitles || []).filter(Boolean);
  const recentOrderMap = new Map<string, number>();
  (opts.recentQuestionIds || []).forEach((id, idx) => recentOrderMap.set(id, idx));

  const getItemTitle = (item: T) => String(item.title || item.q || "");
  const getItemTopic = (item: T) =>
    String(item.topic || item.focusArea || item.domain || "general").trim();

  // Step 1: Hard exclusions (current session never duplicates)
  const hardEligible = opts.pool.filter((item) => {
    if (hardExcludeIds.has(item.id)) return false;
    const t = getItemTitle(item);
    if (hardExcludeTitles.length > 0 && areQuestionsSemanticallySimilar(t, hardExcludeTitles, 0.72)) {
      return false;
    }
    return true;
  });

  const baseCandidates = hardEligible.length > 0 ? hardEligible : opts.pool.slice();
  if (baseCandidates.length === 0 || opts.count <= 0) {
    return {
      selected: [],
      exhaustedUnseenReset: false,
      topicBreakdown: {},
      difficultyBreakdown: {},
    };
  }

  // Step 2: Check unseen pool vs recent user exposure
  const unseen = baseCandidates.filter((item) => !recentOrderMap.has(item.id));
  let exhaustedUnseenReset = false;
  let candidatePool: T[];

  if (unseen.length >= opts.count) {
    candidatePool = unseen;
  } else {
    // Pool smaller than desired or user saw most items -> rotate LRU cleanly
    exhaustedUnseenReset = unseen.length < baseCandidates.length;
    candidatePool = [...unseen];
    const seenSorted = baseCandidates
      .filter((item) => recentOrderMap.has(item.id))
      .sort((a, b) => {
        const expA = opts.exposureCounts?.[a.id] ?? 1;
        const expB = opts.exposureCounts?.[b.id] ?? 1;
        if (expA !== expB) return expA - expB;
        // Higher index in recentOrderMap means older exposure if newest-first? Support oldest-first index ascending
        return (recentOrderMap.get(a.id) ?? 0) - (recentOrderMap.get(b.id) ?? 0);
      });
    candidatePool.push(...seenSorted);
  }

  // Step 3: Compute role affinity + focus match + low exposure bonus, shuffle within tiers
  const focusTokens = opts.focusArea
    ? normalizeComparisonText(opts.focusArea).split(" ").filter((w) => w.length > 2)
    : [];
  const shuffledBase = fisherYatesShuffle(candidatePool, `${opts.seedSalt || ""}_${opts.roleSlug}`);

  const ranked = shuffledBase
    .map((item, shuffleIdx) => {
      let score = 0;
      const roleMatch =
        item.roleSlug === opts.roleSlug ||
        (Array.isArray(item.roleSlugs) && item.roleSlugs.includes(opts.roleSlug));
      if (roleMatch) score += 40;
      const isUnseen = !recentOrderMap.has(item.id);
      if (isUnseen) score += 25;
      const exp = opts.exposureCounts?.[item.id] ?? 0;
      score -= Math.min(18, exp * 3);
      if (focusTokens.length > 0) {
        const hay = normalizeComparisonText(
          `${getItemTitle(item)} ${item.focusArea || ""} ${item.topic || ""}`
        );
        for (const tok of focusTokens) {
          if (hay.includes(tok)) score += 16;
        }
      }
      if (opts.difficultyBias && normDiff(opts.difficultyBias) === normDiff(item.difficulty)) {
        score += 10;
      }
      return { item, score, shuffleIdx };
    })
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.shuffleIdx - b.shuffleIdx));

  // Step 4: Stratified greedy pick balancing distinct topics & difficulties across top affinity strata
  const selected: T[] = [];
  const selectedIds = new Set<string>();
  const topicCounts: Record<string, number> = {};
  const diffCounts: Record<string, number> = {};
  const desiredDiffOrder: Array<"MEDIUM" | "EASY" | "HARD"> = ["MEDIUM", "EASY", "HARD"];

  // Limit candidate window to items within 18 pts of best score first so we stay role-relevant, then widen
  const bestScore = ranked[0]?.score ?? 0;
  const primarySlice = ranked.filter((r) => r.score >= bestScore - 18).map((r) => r.item);
  const secondarySlice = ranked.filter((r) => r.score < bestScore - 18).map((r) => r.item);
  const orderedTiers = [primarySlice, secondarySlice];

  for (const tier of orderedTiers) {
    while (selected.length < opts.count && tier.some((it) => !selectedIds.has(it.id))) {
      const targetDiff = desiredDiffOrder[selected.length % desiredDiffOrder.length];
      let bestPick: T | null = null;
      let bestDiversityRank = Number.POSITIVE_INFINITY;

      for (const cand of tier) {
        if (selectedIds.has(cand.id)) continue;
        const topic = getItemTopic(cand);
        const diff = normDiff(cand.difficulty);
        const topicFreq = topicCounts[topic] || 0;
        const diffFreq = diffCounts[diff] || 0;
        const diffMismatchPenalty = opts.difficultyBias
          ? diff === normDiff(opts.difficultyBias)
            ? 0
            : 0.4
          : diff === targetDiff
            ? 0
            : 0.35;
        const rank = topicFreq * 4 + diffFreq * 1.5 + diffMismatchPenalty;
        if (rank < bestDiversityRank) {
          bestDiversityRank = rank;
          bestPick = cand;
        }
      }

      if (!bestPick) break;
      selected.push(bestPick);
      selectedIds.add(bestPick.id);
      const tKey = getItemTopic(bestPick);
      const dKey = normDiff(bestPick.difficulty);
      topicCounts[tKey] = (topicCounts[tKey] || 0) + 1;
      diffCounts[dKey] = (diffCounts[dKey] || 0) + 1;
    }
  }

  return {
    selected,
    exhaustedUnseenReset,
    topicBreakdown: topicCounts,
    difficultyBreakdown: diffCounts,
  };
}
