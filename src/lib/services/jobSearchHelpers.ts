import { Prisma } from "@prisma/client";

const INSENSITIVE: Prisma.QueryMode = "insensitive";

export interface NormalizedJobFilters {
  search?: string;
  category?: string;
  workMode?: "ALL" | "REMOTE" | "HYBRID" | "ONSITE";
  employmentType?: "ALL" | "FULL_TIME" | "INTERNSHIP" | "CONTRACT" | "PART_TIME";
  experienceLevel?: "ALL" | "FRESHER" | "ZERO_TO_ONE" | "ONE_TO_THREE" | "THREE_TO_FIVE" | "ZERO_TO_FIVE" | "FIVE_PLUS";
  location?: string;
  companySlug?: string;
  hasReferral?: boolean;
  sortBy: "newest" | "deadline" | "popular";
  page: number;
  limit: number;
}

/**
 * Normalizes filter inputs from URL searchParams or API payloads into strongly-typed canonical values.
 */
export function normalizeJobFilters(input: any = {}): NormalizedJobFilters {
  // Search text
  const rawSearch = typeof input.search === "string" ? input.search : typeof input.q === "string" ? input.q : "";
  const search = rawSearch.trim() || undefined;

  // Location text
  const rawLocation = typeof input.location === "string" ? input.location : typeof input.loc === "string" ? input.loc : "";
  const location = rawLocation.trim() || undefined;

  // Category slug
  const rawCategory = typeof input.category === "string" ? input.category.trim().toLowerCase() : "";
  const category = rawCategory || undefined;

  // Company slug
  const rawCompany = typeof input.companySlug === "string" ? input.companySlug : typeof input.company === "string" ? input.company : "";
  const companySlug = rawCompany.trim() || undefined;

  // Work Mode
  const rawWorkMode = (typeof input.workMode === "string" ? input.workMode : "").trim().toUpperCase();
  let workMode: NormalizedJobFilters["workMode"] = "ALL";
  if (rawWorkMode === "REMOTE" || rawWorkMode.includes("REMOTE") || rawWorkMode.includes("ANYWHERE") || rawWorkMode === "WFH") {
    workMode = "REMOTE";
  } else if (rawWorkMode === "HYBRID") {
    workMode = "HYBRID";
  } else if (rawWorkMode === "ONSITE" || rawWorkMode === "ON-SITE" || rawWorkMode === "ON_SITE") {
    workMode = "ONSITE";
  }

  // Employment Type
  const rawEmpType = (typeof input.employmentType === "string" ? input.employmentType : typeof input.type === "string" ? input.type : "")
    .trim()
    .toUpperCase()
    .replace(/-/g, "_");
  let employmentType: NormalizedJobFilters["employmentType"] = "ALL";
  if (rawEmpType === "INTERNSHIP" || rawEmpType === "INTERN") {
    employmentType = "INTERNSHIP";
  } else if (rawEmpType === "FULL_TIME" || rawEmpType === "FULLTIME") {
    employmentType = "FULL_TIME";
  } else if (rawEmpType === "CONTRACT") {
    employmentType = "CONTRACT";
  } else if (rawEmpType === "PART_TIME" || rawEmpType === "PARTTIME") {
    employmentType = "PART_TIME";
  }

  // Experience Level
  const rawExp = (typeof input.experienceLevel === "string" ? input.experienceLevel : typeof input.experience === "string" ? input.experience : typeof input.exp === "string" ? input.exp : "")
    .trim()
    .toUpperCase()
    .replace(/-/g, "_")
    .replace(/\+/g, "_PLUS");
  let experienceLevel: NormalizedJobFilters["experienceLevel"] = "ALL";
  if (rawExp === "FRESHER" || rawExp === "0" || rawExp === "FRESHER_2025" || rawExp === "FRESHER_2026") {
    experienceLevel = "FRESHER";
  } else if (rawExp === "ZERO_TO_ONE" || rawExp === "0_1" || rawExp === "0_TO_1") {
    experienceLevel = "ZERO_TO_ONE";
  } else if (rawExp === "ONE_TO_THREE" || rawExp === "1_3" || rawExp === "1_TO_3") {
    experienceLevel = "ONE_TO_THREE";
  } else if (rawExp === "THREE_TO_FIVE" || rawExp === "3_5" || rawExp === "3_TO_5") {
    experienceLevel = "THREE_TO_FIVE";
  } else if (rawExp === "ZERO_TO_FIVE" || rawExp === "0_5" || rawExp === "0_TO_5") {
    experienceLevel = "ZERO_TO_FIVE";
  } else if (rawExp === "FIVE_PLUS" || rawExp === "5_PLUS" || rawExp === "5_") {
    experienceLevel = "FIVE_PLUS";
  }

  // Referral availability
  const hasReferral =
    input.hasReferral === true ||
    input.hasReferral === "true" ||
    input.referral === true ||
    input.referral === "true"
      ? true
      : undefined;

  // Sorting
  const rawSort = (typeof input.sortBy === "string" ? input.sortBy : typeof input.sort === "string" ? input.sort : "")
    .trim()
    .toLowerCase();
  let sortBy: NormalizedJobFilters["sortBy"] = "newest";
  if (rawSort === "deadline") sortBy = "deadline";
  else if (rawSort === "popular" || rawSort === "views") sortBy = "popular";

  // Pagination
  const page = Math.max(1, Number(input.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(input.limit) || 12));

  return {
    search,
    category,
    workMode,
    employmentType,
    experienceLevel,
    location,
    companySlug,
    hasReferral,
    sortBy,
    page,
    limit,
  };
}

/**
 * Builds a flexible, multi-keyword search filter with phrase synthesis and typo-tolerant field containment.
 */
export function buildSearchCondition(searchRaw: string): {
  where: Prisma.JobWhereInput;
  tokens: string[];
  raw: string;
} {
  const trimmed = searchRaw.trim();
  const lower = trimmed.toLowerCase();
  const tokens = lower
    .split(/[\s,+/_-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  // Generate sensible search phrase variations
  const phrases = [trimmed];
  if (lower.includes("full") && lower.includes("stack")) {
    phrases.push("fullstack", "full-stack", "full stack");
  }
  if ((lower.includes("ai") && lower.includes("ml")) || lower.includes("ai/ml") || lower.includes("aiml")) {
    phrases.push("ai/ml", "ai ml", "aiml", "artificial intelligence", "machine learning");
  }
  if (lower.includes("front") && lower.includes("end")) {
    phrases.push("frontend", "front-end", "front end");
  }
  if (lower.includes("back") && lower.includes("end")) {
    phrases.push("backend", "back-end", "back end");
  }
  if (lower === "sde" || lower.includes("sde")) {
    phrases.push("software development engineer", "software engineer", "sde");
  }

  const matchFieldsForTerm = (term: string): Prisma.JobWhereInput => {
    const fields: Prisma.JobWhereInput[] = [
      { title: { contains: term, mode: INSENSITIVE } },
      { aboutRole: { contains: term, mode: INSENSITIVE } },
      { aboutCompany: { contains: term, mode: INSENSITIVE } },
      { requiredSkills: { contains: term, mode: INSENSITIVE } },
      { toolsAndTechnologies: { contains: term, mode: INSENSITIVE } },
      { responsibilities: { contains: term, mode: INSENSITIVE } },
      { requiredQualifications: { contains: term, mode: INSENSITIVE } },
      { preferredQualifications: { contains: term, mode: INSENSITIVE } },
      { company: { name: { contains: term, mode: INSENSITIVE } } },
      { category: { name: { contains: term, mode: INSENSITIVE } } },
    ];

    // Semantic query handling: match boolean and enum attributes when keywords are typed
    if (term === "referral" || term === "referrals" || term === "refer") {
      fields.push({ hasReferral: true });
    }
    if (term === "remote") {
      fields.push({ workMode: "REMOTE" });
    }
    if (term === "intern" || term === "internship" || term === "internships") {
      fields.push({ employmentType: "INTERNSHIP" });
    }
    if (term === "fresher" || term === "freshers") {
      fields.push({ experienceLevel: "FRESHER" });
    }

    return { OR: fields };
  };

  const phraseConditions = phrases.map((p) => matchFieldsForTerm(p));
  const allTokensCondition: Prisma.JobWhereInput = {
    AND: tokens.map((t) => matchFieldsForTerm(t)),
  };
  const anyTokenConditions = tokens.map((t) => matchFieldsForTerm(t));

  return {
    where: {
      OR: [...phraseConditions, allTokensCondition, ...anyTokenConditions],
    },
    tokens,
    raw: trimmed,
  };
}

/**
 * Calculates a relevance score for a job given the user's search query and tokens.
 */
export function calculateJobRelevance(job: any, searchRaw: string, tokens: string[]): number {
  let score = 0;
  const rawLower = searchRaw.toLowerCase();
  const titleLower = (job.title || "").toLowerCase();
  const companyLower = (job.company?.name || "").toLowerCase();
  const skillsLower = (job.requiredSkills || "").toLowerCase();
  const techLower = (job.toolsAndTechnologies || "").toLowerCase();
  const categoryLower = (job.category?.name || "").toLowerCase();
  const roleLower = (job.aboutRole || "").toLowerCase();

  // 1. Exact or near-exact title match
  if (titleLower === rawLower) score += 100;
  else if (titleLower.includes(rawLower)) score += 60;

  // 2. Exact company match
  if (companyLower === rawLower) score += 50;
  else if (companyLower.includes(rawLower)) score += 30;

  // 3. Exact skills match
  if (skillsLower.includes(rawLower)) score += 40;

  // 4. Token matches across key dimensions
  let matchedTokenCount = 0;
  for (const token of tokens) {
    let tokenMatched = false;
    if (titleLower.includes(token)) {
      score += 30;
      tokenMatched = true;
    }
    if (companyLower.includes(token)) {
      score += 15;
      tokenMatched = true;
    }
    if (skillsLower.includes(token)) {
      score += 20;
      tokenMatched = true;
    }
    if (techLower.includes(token)) {
      score += 10;
      tokenMatched = true;
    }
    if (categoryLower.includes(token)) {
      score += 15;
      tokenMatched = true;
    }
    if (roleLower.includes(token)) {
      score += 5;
      tokenMatched = true;
    }
    if (tokenMatched) matchedTokenCount++;
  }

  // High bonus if every supplied term matched across the job listing
  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 50;
  }

  return score;
}

/**
 * Location search condition supporting cities, aliases, states, regions, countries, and remote.
 */
export function buildLocationCondition(locationRaw: string): Prisma.JobWhereInput {
  const loc = locationRaw.trim().toLowerCase();
  if (!loc) return {};

  const isRemoteQuery =
    loc.includes("remote") ||
    loc.includes("anywhere") ||
    loc.includes("wfh") ||
    loc.includes("home");

  if (isRemoteQuery) {
    return {
      OR: [
        { workMode: "REMOTE" },
        { location: { contains: "remote", mode: INSENSITIVE } },
        { applicantLocationRequirements: { contains: "remote", mode: INSENSITIVE } },
      ],
    };
  }

  // City and region aliases
  const terms = [locationRaw.trim()];
  if (loc === "bangalore" || loc === "bengaluru") {
    terms.push("bengaluru", "bangalore");
  } else if (loc === "bombay" || loc === "mumbai") {
    terms.push("mumbai", "bombay");
  } else if (loc === "gurgaon" || loc === "gurugram") {
    terms.push("gurgaon", "gurugram");
  } else if (loc === "calcutta" || loc === "kolkata") {
    terms.push("kolkata", "calcutta");
  } else if (loc === "madras" || loc === "chennai") {
    terms.push("chennai", "madras");
  }

  const termConditions: Prisma.JobWhereInput[] = terms.flatMap((term) => [
    { location: { contains: term, mode: INSENSITIVE } },
    { addressLocality: { contains: term, mode: INSENSITIVE } },
    { addressRegion: { contains: term, mode: INSENSITIVE } },
    { addressCountry: { contains: term, mode: INSENSITIVE } },
    { applicantLocationRequirements: { contains: term, mode: INSENSITIVE } },
  ]);

  return {
    OR: termConditions,
  };
}

/**
 * Experience filter matching using mathematical interval overlap [Jmin, Jmax] ∩ [Fmin, Fmax] != ∅
 * adhering strictly to the Google Search & Job discovery inclusive boundary rules.
 */
export function buildExperienceCondition(expLevel: NormalizedJobFilters["experienceLevel"]): Prisma.JobWhereInput {
  switch (expLevel) {
    case "FRESHER":
      return {
        OR: [
          { experienceLevel: "FRESHER" },
          { experienceLevel: "ZERO_TO_ONE" },
          { employmentType: "INTERNSHIP" },
          { experienceRequirement: { contains: "fresher", mode: INSENSITIVE } },
          { experienceRequirement: { contains: "graduate", mode: INSENSITIVE } },
          { experienceRequirement: { contains: "intern", mode: INSENSITIVE } },
        ],
      };

    case "ZERO_TO_ONE":
      // [0, 1] overlaps FRESHER [0,0], ZERO_TO_ONE [0,1], ZERO_TO_FIVE [0,5]
      return {
        experienceLevel: {
          in: ["FRESHER", "ZERO_TO_ONE", "ZERO_TO_FIVE"],
        },
      };

    case "ONE_TO_THREE":
      // [1, 3] overlaps ONE_TO_THREE [1,3], ZERO_TO_FIVE [0,5], ZERO_TO_ONE [0,1] (boundary 1 / Amazon 0-2), THREE_TO_FIVE [3,5] (boundary 3)
      return {
        experienceLevel: {
          in: ["ONE_TO_THREE", "ZERO_TO_FIVE", "ZERO_TO_ONE", "THREE_TO_FIVE", "MID"],
        },
      };

    case "THREE_TO_FIVE":
      // [3, 5] overlaps THREE_TO_FIVE [3,5], ZERO_TO_FIVE [0,5], ONE_TO_THREE [1,3] (boundary 3), FIVE_PLUS [5,99] (boundary 5)
      return {
        experienceLevel: {
          in: ["THREE_TO_FIVE", "ZERO_TO_FIVE", "ONE_TO_THREE", "FIVE_PLUS", "SENIOR"],
        },
      };

    case "ZERO_TO_FIVE":
      // [0, 5] overlaps all levels from 0 to 5 years
      return {
        experienceLevel: {
          in: ["FRESHER", "ZERO_TO_ONE", "ONE_TO_THREE", "THREE_TO_FIVE", "ZERO_TO_FIVE", "MID"],
        },
      };

    case "FIVE_PLUS":
      // [5, 99] overlaps FIVE_PLUS, ZERO_TO_FIVE (boundary 5), THREE_TO_FIVE (boundary 5)
      return {
        experienceLevel: {
          in: ["FIVE_PLUS", "ZERO_TO_FIVE", "THREE_TO_FIVE", "SENIOR"],
        },
      };

    default:
      return {};
  }
}

/**
 * Category matching condition ensuring cross-cutting categories (e.g. Software Engineering Intern)
 * are discoverable without polluting unrelated categories with false positives.
 */
export function buildCategoryCondition(categorySlug: string): Prisma.JobWhereInput {
  const slug = categorySlug.toLowerCase().trim();

  if (slug === "software-engineering" || slug === "software-engineering-jobs") {
    return {
      OR: [
        { category: { slug: { in: ["software-engineering", "software-engineering-jobs"] } } },
        { categories: { contains: "software-engineering", mode: INSENSITIVE } },
        { title: { contains: "Software Engineer", mode: INSENSITIVE } },
        { title: { contains: "Software Development Engineer", mode: INSENSITIVE } },
        { title: { contains: "SDE", mode: INSENSITIVE } },
      ],
    };
  }

  if (slug === "ai-ml-jobs" || slug === "ai-ml") {
    return {
      OR: [
        { category: { slug: { in: ["ai-ml-jobs", "ai-ml"] } } },
        { categories: { contains: "ai-ml", mode: INSENSITIVE } },
        { title: { contains: "AI/", mode: INSENSITIVE } },
        { title: { contains: "/AI", mode: INSENSITIVE } },
        { title: { contains: " AI ", mode: INSENSITIVE } },
        { title: { startsWith: "AI ", mode: INSENSITIVE } },
        { title: { endsWith: " AI", mode: INSENSITIVE } },
        { title: { contains: "Artificial Intelligence", mode: INSENSITIVE } },
        { title: { contains: "Machine Learning", mode: INSENSITIVE } },
        { title: { contains: "Deep Learning", mode: INSENSITIVE } },
      ],
    };
  }

  if (slug === "internships" || slug === "internship") {
    return {
      OR: [
        { category: { slug: { in: ["internships", "internship"] } } },
        { categories: { contains: "internship", mode: INSENSITIVE } },
        { employmentType: "INTERNSHIP" },
        { title: { contains: "Intern", mode: INSENSITIVE } },
      ],
    };
  }

  if (slug === "fresher-jobs" || slug === "fresher") {
    return {
      OR: [
        { category: { slug: { in: ["fresher-jobs", "fresher"] } } },
        { categories: { contains: "fresher", mode: INSENSITIVE } },
        {
          AND: [
            { experienceLevel: "FRESHER" },
            { employmentType: { not: "INTERNSHIP" } },
          ],
          NOT: [
            { title: { contains: "Intern", mode: INSENSITIVE } },
          ],
        },
      ],
    };
  }

  if (slug === "backend-developer-jobs" || slug === "backend") {
    return {
      OR: [
        { category: { slug: { in: ["backend-developer-jobs", "backend"] } } },
        { categories: { contains: "backend", mode: INSENSITIVE } },
        { title: { contains: "Backend", mode: INSENSITIVE } },
      ],
    };
  }

  if (slug === "frontend-developer-jobs" || slug === "frontend") {
    return {
      OR: [
        { category: { slug: { in: ["frontend-developer-jobs", "frontend"] } } },
        { categories: { contains: "frontend", mode: INSENSITIVE } },
        { title: { contains: "Frontend", mode: INSENSITIVE } },
        { title: { contains: "Front-End", mode: INSENSITIVE } },
      ],
    };
  }

  if (slug === "full-stack-developer-jobs" || slug === "full-stack" || slug === "fullstack") {
    return {
      OR: [
        { category: { slug: { in: ["full-stack-developer-jobs", "fullstack"] } } },
        { categories: { contains: "full-stack", mode: INSENSITIVE } },
        { categories: { contains: "fullstack", mode: INSENSITIVE } },
        { title: { contains: "FullStack", mode: INSENSITIVE } },
        { title: { contains: "Full Stack", mode: INSENSITIVE } },
      ],
    };
  }

  if (slug === "remote-jobs" || slug === "remote") {
    return {
      OR: [
        { category: { slug: { in: ["remote-jobs", "remote"] } } },
        { categories: { contains: "remote", mode: INSENSITIVE } },
        { workMode: "REMOTE" },
      ],
    };
  }

  if (slug === "data-science-jobs" || slug === "data-science") {
    return {
      OR: [
        { category: { slug: { in: ["data-science-jobs", "data-science"] } } },
        { categories: { contains: "data-science", mode: INSENSITIVE } },
        { title: { contains: "Data Scientist", mode: INSENSITIVE } },
        { title: { contains: "Data Science", mode: INSENSITIVE } },
        { title: { contains: "Data Analyst", mode: INSENSITIVE } },
      ],
    };
  }

  return {
    OR: [
      { category: { slug } },
      { categories: { contains: slug, mode: INSENSITIVE } },
    ],
  };
}

/**
 * Employment type condition strictly distinguishing position type (Internship vs Full-time role)
 * from work schedule.
 */
export function buildEmploymentTypeCondition(
  empType: NormalizedJobFilters["employmentType"]
): Prisma.JobWhereInput {
  if (empType === "INTERNSHIP") {
    return {
      OR: [
        { employmentType: "INTERNSHIP" },
        { category: { slug: "internships" } },
        { title: { contains: "Intern", mode: INSENSITIVE } },
      ],
    };
  }

  if (empType === "FULL_TIME") {
    return {
      employmentType: "FULL_TIME",
      NOT: [
        { category: { slug: "internships" } },
        { title: { contains: "Intern", mode: INSENSITIVE } },
      ],
    };
  }

  if (empType === "CONTRACT") {
    return { employmentType: "CONTRACT" };
  }

  if (empType === "PART_TIME") {
    return { employmentType: "PART_TIME" };
  }

  return {};
}
