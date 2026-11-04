/**
 * VEYRAI INTELLIGENT CATEGORY MATCHER
 *
 * 100% Deterministic, Rule-Based, Zero AI.
 * Maps explicit and contextual job content to verified existing database category IDs.
 */

export interface DatabaseCategory {
  id: string;
  name: string;
  slug: string;
}

export interface CategoryMatchResult {
  matchedCategoryIds: string[];
  matchedCategories: DatabaseCategory[];
  primaryCategoryId: string | null;
  matchReasons: Record<string, string>; // categoryId -> reason
}

/**
 * Deterministic keyword dictionary mapped to normalized category slugs.
 * Requires genuine technical evidence before triggering a match.
 */
const CATEGORY_KEYWORD_RULES: Record<string, { strong: RegExp[]; keywords: string[]; minKeywordMatches: number }> = {
  // Internships
  "internships": {
    strong: [
      /\bintern(?:ship)?\b/i,
      /\bgrad(?:uate)?\s+intern(?:ship)?\b/i,
      /\bsummer\s+intern(?:ship)?\b/i,
      /\bwinter\s+intern(?:ship)?\b/i,
      /\bstipend\b/i,
      /\bmonths?\s+internship\b/i,
    ],
    keywords: ["intern", "internship", "trainee", "stipend"],
    minKeywordMatches: 1,
  },

  // Frontend Developer Jobs
  "frontend-developer-jobs": {
    strong: [
      /\bfront[- ]?end\b/i,
      /\bui\s+developer\b/i,
      /\breact(?:\.js)?\b/i,
      /\bnext(?:\.js)?\b/i,
      /\bvue(?:\.js)?\b/i,
      /\bangular\b/i,
      /\btailwind(?:css)?\b/i,
      /\bweb\s+developer\b/i,
    ],
    keywords: ["javascript", "typescript", "html5", "css3", "sass", "redux", "ui/ux", "dom"],
    minKeywordMatches: 2,
  },

  // Backend Developer Jobs
  "backend-developer-jobs": {
    strong: [
      /\bback[- ]?end\b/i,
      /\bnode(?:\.js)?\b/i,
      /\bexpress(?:\.js)?\b/i,
      /\bspring\s+boot\b/i,
      /\bdjango\b/i,
      /\bfastapi\b/i,
      /\bgolang\b/i,
      /\bmicroservices\b/i,
    ],
    keywords: ["rest api", "graphql", "sql", "postgresql", "mongodb", "redis", "kafka", "grpc"],
    minKeywordMatches: 2,
  },

  // Full Stack Developer Jobs
  "full-stack-developer-jobs": {
    strong: [
      /\bfull[- ]?stack\b/i,
      /\bmern\b/i,
      /\bmean\s+stack\b/i,
    ],
    keywords: ["react", "node", "frontend and backend", "apis", "full stack"],
    minKeywordMatches: 2,
  },

  // Software Engineering Jobs
  "software-engineering": {
    strong: [
      /\bsoftware\s+engineer(?:ing)?\b/i,
      /\bsde\b/i,
      /\bsoftware\s+development\b/i,
      /\bswe\b/i,
      /\bsystems?\s+engineer\b/i,
    ],
    keywords: ["c++", "java", "python", "data structures", "algorithms", "oop", "git"],
    minKeywordMatches: 2,
  },

  // AI/ML Jobs
  "ai-ml-jobs": {
    strong: [
      /\bmachine\s+learning\b/i,
      /\bdeep\s+learning\b/i,
      /\bartificial\s+intelligence\b/i,
      /\bnlp\b/i,
      /\bllm[s]?\b/i,
      /\bcomputer\s+vision\b/i,
      /\bai(?:\/|\s+)ml\b/i,
      /\bgenerative\s+ai\b/i,
      /\bgenai\b/i,
      /\bpytorch\b/i,
      /\btensorflow\b/i,
    ],
    keywords: ["neural networks", "scikit-learn", "transformers", "langchain", "huggingface"],
    minKeywordMatches: 1,
  },

  // Data Science Jobs
  "data-science-jobs": {
    strong: [
      /\bdata\s+scien(?:ce|tist)\b/i,
      /\bdata\s+analyst\b/i,
      /\bdata\s+analytics\b/i,
      /\bbig\s+data\b/i,
      /\bbi\s+developer\b/i,
    ],
    keywords: ["pandas", "numpy", "power bi", "tableau", "statistics", "data modeling"],
    minKeywordMatches: 2,
  },

  // Remote Jobs
  "remote-jobs": {
    strong: [
      /\bremote\b/i,
      /\bwork\s+from\s+home\b/i,
      /\bwfh\b/i,
      /\bwork\s+from\s+anywhere\b/i,
      /\bvirtual\s+office\b/i,
    ],
    keywords: ["remote-first", "anywhere in india", "remote work"],
    minKeywordMatches: 1,
  },

  // Fresher Jobs
  "fresher-jobs": {
    strong: [
      /\bfresher[s]?\b/i,
      /\bentry[- ]level\b/i,
      /\b0(?:\s*-\s*1|\+)?\s+years?(?:\s+of)?\s+exp/i,
      /\bno\s+experience\s+required\b/i,
      /\b2025\s+batch\b/i,
      /\b2026\s+batch\b/i,
      /\b2024\s+batch\b/i,
      /\bcampus\s+hiring\b/i,
    ],
    keywords: ["new graduate", "recent graduate", "college passout", "early career"],
    minKeywordMatches: 1,
  },

  // Graduate Trainee Jobs
  "graduate-trainee-jobs": {
    strong: [
      /\bgraduate\s+(?:engineer\s+)?trainee\b/i,
      /\bget\b/i,
      /\bmanagement\s+trainee\b/i,
      /\btrainee\s+engineer\b/i,
    ],
    keywords: ["trainee", "apprenticeship", "graduate program"],
    minKeywordMatches: 1,
  },
};

/**
 * Match categories from explicit category text or whole job content
 */
export function matchJobCategories(
  explicitCategoriesText: string | string[] | undefined,
  fullTextContent: string,
  availableCategories: DatabaseCategory[]
): CategoryMatchResult {
  const matchedCategoriesMap = new Map<string, DatabaseCategory>();
  const matchReasons: Record<string, string> = {};
  let primaryId: string | null = null;

  if (!availableCategories || availableCategories.length === 0) {
    return {
      matchedCategoryIds: [],
      matchedCategories: [],
      primaryCategoryId: null,
      matchReasons: {},
    };
  }

  // 1. Process explicit categories if provided
  const explicitCandidates: string[] = [];
  if (Array.isArray(explicitCategoriesText)) {
    explicitCandidates.push(...explicitCategoriesText);
  } else if (typeof explicitCategoriesText === "string" && explicitCategoriesText.trim()) {
    // Split by comma, newlines, or bullets
    const rawParts = explicitCategoriesText
      .split(/[\n,;•\-*|]+/)
      .map((p) => p.replace(/^[\s-*•·]+/, "").trim())
      .filter(Boolean);
    explicitCandidates.push(...rawParts);
  }

  for (const cand of explicitCandidates) {
    const norm = cand.toLowerCase().trim();
    if (!norm) continue;

    // Direct match by slug or exact name
    const found = availableCategories.find(
      (c) =>
        (c?.slug && c.slug.toLowerCase() === norm) ||
        (c?.name && c.name.toLowerCase() === norm) ||
        (c?.name && c.name.toLowerCase().replace(/\s+jobs$/i, "") === norm.replace(/\s+jobs$/i, "")) ||
        (c?.slug && norm.includes(c.slug.toLowerCase())) ||
        (c?.name && norm.includes(c.name.toLowerCase()))
    );

    if (found && !matchedCategoriesMap.has(found.id)) {
      matchedCategoriesMap.set(found.id, found);
      matchReasons[found.id] = `Explicitly provided in job description: "${cand}"`;
      if (!primaryId) primaryId = found.id;
    }
  }

  // 2. Keyword & Rule-Based Detection from Full Content
  const textLower = fullTextContent.toLowerCase();

  for (const cat of availableCategories) {
    if (matchedCategoriesMap.has(cat.id)) continue;

    const rule = CATEGORY_KEYWORD_RULES[cat.slug];
    if (!rule) continue;

    let matched = false;
    let reason = "";

    // Check strong regex
    for (const regex of rule.strong) {
      const match = textLower.match(regex);
      if (match) {
        matched = true;
        reason = `Matched keyword pattern: "${match[0]}"`;
        break;
      }
    }

    // Check keyword count
    if (!matched && rule.keywords.length > 0) {
      let hits = 0;
      const matchedWords: string[] = [];
      for (const kw of rule.keywords) {
        if (textLower.includes(kw.toLowerCase())) {
          hits++;
          matchedWords.push(kw);
        }
      }
      if (hits >= rule.minKeywordMatches) {
        matched = true;
        reason = `Matched ${hits} technical keywords: ${matchedWords.slice(0, 3).join(", ")}`;
      }
    }

    if (matched) {
      matchedCategoriesMap.set(cat.id, cat);
      matchReasons[cat.id] = reason;
      if (!primaryId) primaryId = cat.id;
    }
  }

  const matchedCategories = Array.from(matchedCategoriesMap.values());
  const matchedCategoryIds = matchedCategories.map((c) => c.id);

  return {
    matchedCategoryIds,
    matchedCategories,
    primaryCategoryId: primaryId || (matchedCategoryIds.length > 0 ? matchedCategoryIds[0] : null),
    matchReasons,
  };
}
