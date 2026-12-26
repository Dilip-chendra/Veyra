/**
 * VEYRAI DETERMINISTIC CATEGORY MATCHER
 *
 * 100% Rule-Based, Zero AI.
 * Maps explicit JD categories (comma/semicolon/pipe/bullet/newline separated) AND content cues
 * to canonical database category IDs without ever inventing non-existent DB IDs.
 */

import {
  CANONICAL_JOB_CATEGORIES,
  normalizeCategoryLabel,
} from "../jobs/canonicalCategories.ts";

export interface DatabaseCategory {
  id: string;
  name: string;
  slug: string;
}

export interface CategoryMatchResult {
  matchedCategoryIds: string[];
  matchedCategories: DatabaseCategory[];
  primaryCategoryId: string | null;
  matchReasons: Record<string, string>;
  explicitCategoriesDetected: string[];
  unmatchedCategories: string[];
  explicitMatchCount: number;
  inferredMatchCount: number;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

interface AliasEntry {
  slug: string;
  aliasNorm: string;
}

const CANONICAL_ALIAS_ENTRIES: AliasEntry[] = (() => {
  const entries: AliasEntry[] = [];
  for (const spec of CANONICAL_JOB_CATEGORIES) {
    entries.push({ slug: spec.slug, aliasNorm: normalizeCategoryLabel(spec.name) });
    entries.push({ slug: spec.slug, aliasNorm: normalizeCategoryLabel(spec.slug.replace(/-/g, " ")) });
    for (const alias of spec.aliases) {
      entries.push({ slug: spec.slug, aliasNorm: normalizeCategoryLabel(alias) });
    }
  }
  return entries;
})();

const EXTRA_CROSS_ALIASES: Record<string, string[]> = {
  "llm engineer": ["generative-ai-jobs", "ai-ml-jobs"],
  "ai engineer": ["ai-ml-jobs", "generative-ai-jobs"],
  "ai/ml intern": ["ai-ml-jobs", "internships"],
  "ai ml intern": ["ai-ml-jobs", "internships"],
  "software engineer intern": ["software-engineering", "internships"],
  "sde intern": ["software-engineering", "internships"],
  "ml intern": ["ai-ml-jobs", "internships"],
  "data science intern": ["data-science-jobs", "internships"],
};

const CATEGORY_CONTENT_RULES: Array<{
  slugs: string[];
  strong: RegExp[];
  keywords: string[];
  minKeywordMatches: number;
}> = CANONICAL_JOB_CATEGORIES.map((spec) => ({
  slugs: [spec.slug],
  strong: [new RegExp(spec.contentRegex, "i")],
  keywords: spec.aliases.slice(0, 6),
  minKeywordMatches: spec.slug === "software-engineering" || spec.slug === "remote-jobs" ? 1 : 2,
}));

function compactToken(s: string): string {
  return normalizeCategoryLabel(s)
    .replace(/\b(jobs?|positions?|roles?|tracks?|openings?|opportunities?)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Split explicit category string on delimiters while keeping hyphenated terms
 * (`AI-ML`, `Front-End`, `Full-Stack`) and `Cloud & DevOps` intact.
 */
export function splitExplicitCategoryList(rawInput: string | string[] | undefined): string[] {
  if (!rawInput) return [];
  const rawList = Array.isArray(rawInput) ? rawInput : [rawInput];
  const out: string[] = [];

  for (const item of rawList) {
    const text = String(item || "").trim();
    if (!text) continue;

    // Split by newlines, commas, semicolons, pipes, or bullet symbols (NOT internal hyphens!)
    const parts = text
      .split(/[\n\r,;|•·✔➤▸▹►]+|\s+[-–—]\s+/g)
      .map((part) =>
        part
          .replace(/^[\s\-*•·✔➤▸▹►\d.)]+/, "")
          .replace(/&amp;/g, "&")
          .trim()
      )
      .filter((part) => part.length > 0 && part.length <= 80);

    for (const part of parts) {
      if (!out.includes(part)) out.push(part);
    }
  }
  return out;
}

function findMatchingDbCategories(
  candidateRaw: string,
  availableCategories: DatabaseCategory[]
): DatabaseCategory[] {
  const norm = normalizeCategoryLabel(candidateRaw);
  const compacted = compactToken(candidateRaw);
  if (!norm) return [];

  const matched: DatabaseCategory[] = [];
  const pushIfNew = (cat: DatabaseCategory | undefined) => {
    if (cat && !matched.some((m) => m.id === cat.id)) {
      matched.push(cat);
    }
  };

  // 1. Cross-category exact aliases (e.g. "LLM Engineer" -> GenAI + AI/ML)
  const crossSlugs = EXTRA_CROSS_ALIASES[norm] || EXTRA_CROSS_ALIASES[compacted];
  if (crossSlugs) {
    for (const s of crossSlugs) {
      pushIfNew(availableCategories.find((c) => c.slug.toLowerCase() === s));
    }
    if (matched.length > 0) return matched;
  }

  // 2. Direct DB slug or exact/compact name match
  for (const cat of availableCategories) {
    const dbSlug = (cat.slug || "").toLowerCase().trim();
    const dbName = normalizeCategoryLabel(cat.name || "");
    const dbNameCompact = compactToken(cat.name || "");
    const dbSlugCompact = compactToken(dbSlug.replace(/-/g, " "));

    if (
      dbSlug === norm ||
      dbSlug === norm.replace(/\s+/g, "-") ||
      dbName === norm ||
      (compacted && (dbNameCompact === compacted || dbSlugCompact === compacted))
    ) {
      pushIfNew(cat);
    }
  }
  if (matched.length > 0) return matched;

  // 3. Canonical alias dictionary lookup
  for (const entry of CANONICAL_ALIAS_ENTRIES) {
    if (
      entry.aliasNorm === norm ||
      (compacted && compactToken(entry.aliasNorm) === compacted)
    ) {
      const dbCat = availableCategories.find((c) => c.slug.toLowerCase() === entry.slug);
      pushIfNew(dbCat);
    }
  }
  if (matched.length > 0) return matched;

  // 4. Careful normalized boundary substring lookup against DB category names/aliases
  // Only match multi-word canonical names inside longer explicit labels like "AI/ML Software Engineer"
  for (const entry of CANONICAL_ALIAS_ENTRIES) {
    if (entry.aliasNorm.length < 4) continue;
    const escaped = entry.aliasNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const boundaryRe = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
    if (boundaryRe.test(norm)) {
      const dbCat = availableCategories.find((c) => c.slug.toLowerCase() === entry.slug);
      pushIfNew(dbCat);
    }
  }

  return matched;
}

/**
 * Match categories from explicit category text and job description content
 */
export function matchJobCategories(
  explicitCategoriesText: string | string[] | undefined,
  fullTextContent: string,
  availableCategories: DatabaseCategory[]
): CategoryMatchResult {
  const matchedCategoriesMap = new Map<string, DatabaseCategory>();
  const matchReasons: Record<string, string> = {};
  let primaryId: string | null = null;

  const explicitCandidates = splitExplicitCategoryList(explicitCategoriesText);
  const unmatchedCategories: string[] = [];
  let explicitMatchCount = 0;
  let inferredMatchCount = 0;

  if (!availableCategories || availableCategories.length === 0) {
    return {
      matchedCategoryIds: [],
      matchedCategories: [],
      primaryCategoryId: null,
      matchReasons: {},
      explicitCategoriesDetected: explicitCandidates,
      unmatchedCategories: explicitCandidates,
      explicitMatchCount: 0,
      inferredMatchCount: 0,
      confidence: "LOW",
    };
  }

  // 1. Explicit header/category token mapping
  for (const cand of explicitCandidates) {
    const dbMatches = findMatchingDbCategories(cand, availableCategories);
    if (dbMatches.length > 0) {
      for (const found of dbMatches) {
        if (!matchedCategoriesMap.has(found.id)) {
          matchedCategoriesMap.set(found.id, found);
          matchReasons[found.id] = `Matched explicit category: "${cand}"`;
          if (!primaryId) primaryId = found.id;
          explicitMatchCount++;
        }
      }
    } else {
      unmatchedCategories.push(cand);
    }
  }

  // 2. Content-based rule inference when explicit header categories did not match any DB taxonomy
  if (explicitMatchCount === 0) {
    const textLower = String(fullTextContent || "").toLowerCase();
    for (const cat of availableCategories) {
      if (matchedCategoriesMap.has(cat.id)) continue;

      // Look up matching content rule (support alias slug variants like ai-ml vs ai-ml-jobs)
      const rule = CATEGORY_CONTENT_RULES.find(
        (r) => r.slugs.includes(cat.slug) || r.slugs.some((s) => compactToken(s) === compactToken(cat.slug))
      );
      if (!rule) continue;

      let matched = false;
      let reason = "";

      for (const regex of rule.strong) {
        const m = textLower.match(regex);
        if (m) {
          matched = true;
          reason = `Detected role signal in content: "${m[0]}"`;
          break;
        }
      }

      if (!matched && rule.keywords.length > 0) {
        let hits = 0;
        const matchedWords: string[] = [];
        for (const kw of rule.keywords) {
          if (kw.length >= 3 && textLower.includes(kw.toLowerCase())) {
            hits++;
            matchedWords.push(kw);
          }
        }
        if (hits >= rule.minKeywordMatches) {
          matched = true;
          reason = `Matched ${hits} domain keywords: ${matchedWords.slice(0, 3).join(", ")}`;
        }
      }

      if (matched) {
        matchedCategoriesMap.set(cat.id, cat);
        matchReasons[cat.id] = reason;
        if (!primaryId) primaryId = cat.id;
        inferredMatchCount++;
      }
    }
  }

  const matchedCategories = Array.from(matchedCategoriesMap.values());
  const confidence: CategoryMatchResult["confidence"] =
    explicitMatchCount > 0 && unmatchedCategories.length === 0
      ? "HIGH"
      : matchedCategories.length > 0
      ? "MEDIUM"
      : "LOW";

  return {
    matchedCategoryIds: matchedCategories.map((c) => c.id),
    matchedCategories,
    primaryCategoryId: primaryId,
    matchReasons,
    explicitCategoriesDetected: explicitCandidates,
    unmatchedCategories,
    explicitMatchCount,
    inferredMatchCount,
    confidence,
  };
}
