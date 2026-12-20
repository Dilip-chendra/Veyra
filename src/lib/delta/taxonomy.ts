/**
 * Veyrai DELTA — Centralized Skill Taxonomy & Competency Mapping
 *
 * Expandable across 15 engineering & AI collaboration categories with an initial
 * production-reviewed pilot anchored in Backend Engineering competencies.
 * Zero hardcoded language lock-in; new skills persist into `SkillDefinition`
 * and `SkillRelationship` tables without UI or engine rewrites.
 */

export const DELTA_SKILL_CATEGORIES = [
  "Software Engineering",
  "Frontend Development",
  "Backend Development",
  "Full-Stack Development",
  "Data Science",
  "Artificial Intelligence",
  "Machine Learning",
  "Data Engineering",
  "Cloud Computing",
  "DevOps",
  "Cybersecurity",
  "Database Engineering",
  "System Design",
  "Software Testing",
  "AI Tool Collaboration",
] as const;

export type DeltaSkillCategory = (typeof DELTA_SKILL_CATEGORIES)[number];

export type ProficiencyLevel = "NONE" | "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
export type DifficultyLevel = "FOUNDATIONAL" | "INTERMEDIATE" | "ADVANCED" | "PRINCIPAL";
export type AssessmentMethod =
  | "EXECUTABLE_TEST"
  | "TRANSFER_EXERCISE"
  | "VOICE_PROBING"
  | "SYSTEM_DESIGN"
  | "AI_COLLAB_REVIEW"
  | "DETERMINISTIC_RUBRIC"
  | "HUMAN_REVIEW"
  | "SELF_REPORTED";

export const PROFICIENCY_RANK: Record<ProficiencyLevel, number> = {
  NONE: 0,
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  EXPERT: 4,
};

export const DIFFICULTY_RANK: Record<DifficultyLevel, number> = {
  FOUNDATIONAL: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  PRINCIPAL: 4,
};

export interface DeltaSkillDefinition {
  id: string;
  slug: string;
  displayName: string;
  category: DeltaSkillCategory;
  description: string;
  keywords: string[];
  prerequisites: string[];
  relatedSkills: string[];
  proficiencyDefinitions: Record<Exclude<ProficiencyLevel, "NONE">, string>;
  supportedMethods: AssessmentMethod[];
  taxonomySource: string;
  version: number;
}

const DEFAULT_PROFICIENCY_DEFS: Record<Exclude<ProficiencyLevel, "NONE">, string> = {
  BEGINNER: "Recognizes core concepts and completes guided tasks with explicit scaffolding.",
  INTERMEDIATE: "Implements reliable production patterns independently and handles common edge cases.",
  ADVANCED: "Architects resilient, concurrent, observable systems with explicit trade-off analysis.",
  EXPERT: "Solves novel failure modes, scales multi-region bottlenecks, and mentors engineering standards.",
};

export const CORE_DELTA_SKILLS: readonly DeltaSkillDefinition[] = [
  // Pilot Core: Backend Engineering
  {
    id: "sk_python",
    slug: "python",
    displayName: "Python",
    category: "Backend Development",
    description: "Idiomatic Python 3 runtime design, data structures, async I/O, and error handling.",
    keywords: ["python", "fastapi", "django", "flask", "asyncio", "pydantic", "pytest"],
    prerequisites: [],
    relatedSkills: ["rest-apis", "sql", "unit-integration-testing"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "TRANSFER_EXERCISE", "AI_COLLAB_REVIEW"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_node_ts",
    slug: "node-typescript-backend",
    displayName: "Node.js & TypeScript Backend",
    category: "Backend Development",
    description: "Type-safe API handlers, event loop non-blocking I/O, streaming, and runtime validation.",
    keywords: ["node.js", "nodejs", "typescript", "express", "nestjs", "nextjs api", "workers"],
    prerequisites: [],
    relatedSkills: ["rest-apis", "api-idempotency-concurrency", "unit-integration-testing"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "TRANSFER_EXERCISE", "AI_COLLAB_REVIEW"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_sql",
    slug: "sql",
    displayName: "SQL & Relational Modeling",
    category: "Database Engineering",
    description: "Relational schema normalization, joins, aggregations, window functions, and parameterized queries.",
    keywords: ["sql", "postgres", "postgresql", "mysql", "relational", "cte", "window function"],
    prerequisites: [],
    relatedSkills: ["database-transactions", "postgresql-indexing"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "TRANSFER_EXERCISE"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_rest_apis",
    slug: "rest-apis",
    displayName: "REST API Design & Contracts",
    category: "Backend Development",
    description: "Resource modeling, status codes, pagination, schema validation, and backward compatibility.",
    keywords: ["rest", "restful", "http api", "openapi", "endpoint", "status codes", "api design"],
    prerequisites: [],
    relatedSkills: ["api-idempotency-concurrency", "auth-security-owasp", "rate-limiting-backpressure"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "TRANSFER_EXERCISE", "SYSTEM_DESIGN"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_db_tx",
    slug: "database-transactions",
    displayName: "Database Transactions & Concurrency Control",
    category: "Database Engineering",
    description: "ACID guarantees, isolation levels, row locking, optimistic concurrency, and deadlock avoidance.",
    keywords: ["transaction", "transactions", "database transactions", "acid", "isolation level", "for update", "optimistic lock", "deadlock", "concurrent writes"],
    prerequisites: ["sql"],
    relatedSkills: ["api-idempotency-concurrency", "postgresql-indexing"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "TRANSFER_EXERCISE", "VOICE_PROBING"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_dist_cache",
    slug: "distributed-caching",
    displayName: "Distributed Caching & Consistency",
    category: "System Design",
    description: "Cache-aside, write-through, TTL jitter, stampede protection, eviction policies, and Redis clustering.",
    keywords: ["redis", "cache", "caching", "distributed cache", "memcached", "cache invalidation", "stampede"],
    prerequisites: ["rest-apis"],
    relatedSkills: ["system-design-scalability", "rate-limiting-backpressure"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "TRANSFER_EXERCISE", "SYSTEM_DESIGN", "VOICE_PROBING"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_idempotency",
    slug: "api-idempotency-concurrency",
    displayName: "API Idempotency & Duplicate Request Handling",
    category: "Backend Development",
    description: "Idempotency keys, atomic deduplication ledgers, retry safety, and webhook replay protection.",
    keywords: ["idempotency", "idempotent", "duplicate request", "retry", "deduplication", "concurrency"],
    prerequisites: ["rest-apis", "database-transactions"],
    relatedSkills: ["database-transactions", "rate-limiting-backpressure"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["TRANSFER_EXERCISE", "EXECUTABLE_TEST", "VOICE_PROBING"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_pg_indexing",
    slug: "postgresql-indexing",
    displayName: "Query Optimization & Indexing",
    category: "Database Engineering",
    description: "B-Tree, composite, partial indexes, EXPLAIN ANALYZE plan diagnosis, and N+1 elimination.",
    keywords: ["index", "indexing", "explain analyze", "query plan", "n+1", "latency optimization"],
    prerequisites: ["sql"],
    relatedSkills: ["database-transactions", "distributed-caching"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "SYSTEM_DESIGN"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_rate_limit",
    slug: "rate-limiting-backpressure",
    displayName: "Rate Limiting & Backpressure",
    category: "System Design",
    description: "Token bucket, sliding window counters, circuit breakers, and graceful degradation under load.",
    keywords: ["rate limit", "token bucket", "throttle", "backpressure", "circuit breaker", "quota"],
    prerequisites: ["rest-apis"],
    relatedSkills: ["distributed-caching", "system-design-scalability"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "TRANSFER_EXERCISE", "SYSTEM_DESIGN"],
    taxonomySource: "SFIA-9 / VEYRAI_BACKEND_PILOT",
    version: 1,
  },
  {
    id: "sk_sys_design",
    slug: "system-design-scalability",
    displayName: "System Design & Fault Tolerance",
    category: "System Design",
    description: "Horizontal scaling, asynchronous queues, partitioning, SLA trade-offs, and multi-AZ resilience.",
    keywords: ["system design", "scalability", "message queue", "kafka", "load balancer", "sharding", "fault tolerance"],
    prerequisites: ["rest-apis", "distributed-caching"],
    relatedSkills: ["rate-limiting-backpressure", "cloud-architecture"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["SYSTEM_DESIGN", "VOICE_PROBING", "TRANSFER_EXERCISE"],
    taxonomySource: "SFIA-9 / VEYRAI_CORE",
    version: 1,
  },
  {
    id: "sk_testing",
    slug: "unit-integration-testing",
    displayName: "Automated Testing & Verification",
    category: "Software Testing",
    description: "Deterministic unit tests, contract/integration testing, boundary coverage, and regression locks.",
    keywords: ["unit test", "integration test", "testing", "pytest", "jest", "playwright", "regression"],
    prerequisites: [],
    relatedSkills: ["python", "node-typescript-backend", "ai-output-verification"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "TRANSFER_EXERCISE", "AI_COLLAB_REVIEW"],
    taxonomySource: "SFIA-9 / VEYRAI_CORE",
    version: 1,
  },
  {
    id: "sk_security",
    slug: "auth-security-owasp",
    displayName: "Application Security, Auth & RBAC",
    category: "Cybersecurity",
    description: "JWT/session validation, RBAC/multi-tenant isolation, SSRF/XSS/SQLi defense, and secret hygiene.",
    keywords: ["security", "oauth", "jwt", "rbac", "owasp", "ssrf", "encryption", "hmac", "tenant isolation"],
    prerequisites: ["rest-apis"],
    relatedSkills: ["rest-apis", "node-typescript-backend"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "TRANSFER_EXERCISE", "VOICE_PROBING"],
    taxonomySource: "SFIA-9 / OWASP_ASVS",
    version: 1,
  },
  {
    id: "sk_devops",
    slug: "ci-cd-containers",
    displayName: "Containers, CI/CD & Observability",
    category: "DevOps",
    description: "Docker containerization, reproducible builds, structured telemetry, and safe zero-downtime rollbacks.",
    keywords: ["docker", "kubernetes", "ci/cd", "github actions", "terraform", "observability", "deployment"],
    prerequisites: [],
    relatedSkills: ["cloud-architecture", "system-design-scalability"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["VOICE_PROBING", "SYSTEM_DESIGN", "TRANSFER_EXERCISE"],
    taxonomySource: "SFIA-9 / VEYRAI_CORE",
    version: 1,
  },
  {
    id: "sk_cloud",
    slug: "cloud-architecture",
    displayName: "Cloud Serverless & Edge Infrastructure",
    category: "Cloud Computing",
    description: "Stateless edge compute, object storage, managed databases, cold-start tuning, and cost boundaries.",
    keywords: ["aws", "gcp", "azure", "cloudflare workers", "serverless", "edge compute", "s3", "cdn"],
    prerequisites: ["rest-apis"],
    relatedSkills: ["system-design-scalability", "ci-cd-containers"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["SYSTEM_DESIGN", "VOICE_PROBING", "TRANSFER_EXERCISE"],
    taxonomySource: "SFIA-9 / VEYRAI_CORE",
    version: 1,
  },
  {
    id: "sk_frontend",
    slug: "react-nextjs-frontend",
    displayName: "React & Next.js Frontend Engineering",
    category: "Frontend Development",
    description: "App Router hydration, accessible responsive UI, client state synchronization, and Web Vitals.",
    keywords: ["react", "next.js", "nextjs", "frontend", "tailwind", "accessibility", "typescript ui"],
    prerequisites: [],
    relatedSkills: ["node-typescript-backend", "unit-integration-testing"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "TRANSFER_EXERCISE"],
    taxonomySource: "VEYRAI_CORE",
    version: 1,
  },
  {
    id: "sk_data_eng",
    slug: "etl-data-pipelines",
    displayName: "Data Pipelines & Streaming Ingestion",
    category: "Data Engineering",
    description: "Idempotent batch/streaming ETL, schema evolution, partitioning, and data quality assertions.",
    keywords: ["etl", "data pipeline", "spark", "airflow", "kafka", "warehouse", "bigquery", "snowflake"],
    prerequisites: ["sql", "python"],
    relatedSkills: ["python", "sql"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "SYSTEM_DESIGN", "VOICE_PROBING"],
    taxonomySource: "VEYRAI_CORE",
    version: 1,
  },
  {
    id: "sk_ml_ai",
    slug: "applied-ml-evaluation",
    displayName: "Applied AI/ML Systems & Evaluation",
    category: "Machine Learning",
    description: "Feature pipelines, deterministic guardrails, retrieval evaluation, hallucination checks, and latency cost control.",
    keywords: ["machine learning", "llm", "rag", "embeddings", "pytorch", "model evaluation", "ai engineering"],
    prerequisites: ["python"],
    relatedSkills: ["python", "ai-output-verification"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["EXECUTABLE_TEST", "VOICE_PROBING", "SYSTEM_DESIGN"],
    taxonomySource: "VEYRAI_CORE",
    version: 1,
  },
  // Section D: Human-AI Collaboration Intelligence
  {
    id: "sk_ai_verify",
    slug: "ai-output-verification",
    displayName: "AI Output Verification & Hallucination Detection",
    category: "AI Tool Collaboration",
    description: "Formulating structured prompts, auditing AI-generated code for subtle bugs/security flaws, and proving correctness with tests.",
    keywords: ["ai collaboration", "copilot", "prompt engineering", "code review ai", "verification"],
    prerequisites: ["unit-integration-testing"],
    relatedSkills: ["ai-debugging-judgment", "unit-integration-testing"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["AI_COLLAB_REVIEW", "TRANSFER_EXERCISE", "EXECUTABLE_TEST"],
    taxonomySource: "VEYRAI_DELTA_AI_COLLAB",
    version: 1,
  },
  {
    id: "sk_ai_debug",
    slug: "ai-debugging-judgment",
    displayName: "Debugging & Technical Judgment with AI Tools",
    category: "AI Tool Collaboration",
    description: "Diagnosing root causes beyond surface AI suggestions and applying sound architectural fixes.",
    keywords: ["debugging", "root cause analysis", "ai debugging", "technical judgment"],
    prerequisites: ["ai-output-verification"],
    relatedSkills: ["ai-output-verification", "api-idempotency-concurrency"],
    proficiencyDefinitions: DEFAULT_PROFICIENCY_DEFS,
    supportedMethods: ["AI_COLLAB_REVIEW", "TRANSFER_EXERCISE"],
    taxonomySource: "VEYRAI_DELTA_AI_COLLAB",
    version: 1,
  },
];

export const SKILL_BY_SLUG = new Map<string, DeltaSkillDefinition>(
  CORE_DELTA_SKILLS.map((s) => [s.slug, s])
);

export const SKILL_BY_ID = new Map<string, DeltaSkillDefinition>(
  CORE_DELTA_SKILLS.map((s) => [s.id, s])
);

export function resolveSkillSlug(raw: string): DeltaSkillDefinition | null {
  const norm = String(raw || "").trim().toLowerCase();
  if (!norm) return null;
  if (SKILL_BY_SLUG.has(norm)) return SKILL_BY_SLUG.get(norm)!;
  if (SKILL_BY_ID.has(raw.trim())) return SKILL_BY_ID.get(raw.trim())!;

  for (const skill of CORE_DELTA_SKILLS) {
    if (skill.displayName.toLowerCase() === norm) return skill;
    if (skill.keywords.some((k) => k === norm || (norm.length >= 3 && k.includes(norm)))) {
      return skill;
    }
  }
  return null;
}

export function proficiencyFromScore(score: number | null | undefined): ProficiencyLevel {
  if (score === null || score === undefined || !Number.isFinite(score)) return "NONE";
  if (score >= 88) return "EXPERT";
  if (score >= 74) return "ADVANCED";
  if (score >= 56) return "INTERMEDIATE";
  if (score >= 30) return "BEGINNER";
  return "NONE";
}

export interface ExtractedRequirementSuggestion {
  skillSlug: string;
  skillId: string;
  displayName: string;
  category: string;
  minProficiency: Exclude<ProficiencyLevel, "NONE">;
  minDifficulty: DifficultyLevel;
  requiredMethods: AssessmentMethod[];
  mandatory: boolean;
  rationale: string;
}

/**
 * Deterministically extracts suggested competencies from a Job Title & Job Description.
 * Employers always review, edit, and explicitly approve these before activation.
 */
export function extractRoleSkillsFromJd(
  jobTitle: string,
  jobDescriptionText: string
): ExtractedRequirementSuggestion[] {
  const haystack = `${jobTitle || ""}\n${jobDescriptionText || ""}`.toLowerCase();
  const isSenior = /\b(senior|staff|principal|lead|architect)\b/.test(haystack);
  const found: ExtractedRequirementSuggestion[] = [];
  const seen = new Set<string>();

  for (const skill of CORE_DELTA_SKILLS) {
    const matchedKw = skill.keywords.find((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(haystack);
    });
    if (!matchedKw) continue;
    seen.add(skill.slug);
    found.push({
      skillSlug: skill.slug,
      skillId: skill.id,
      displayName: skill.displayName,
      category: skill.category,
      minProficiency: isSenior ? "ADVANCED" : "INTERMEDIATE",
      minDifficulty: isSenior ? "ADVANCED" : "INTERMEDIATE",
      requiredMethods: skill.supportedMethods.slice(0, 2),
      mandatory: true,
      rationale: `Matched job description keyword "${matchedKw}".`,
    });
  }

  // Fallback for backend role titles when brief JD omits explicit keywords
  if (found.length === 0 && /\b(backend|api|server|platform)\b/i.test(haystack)) {
    for (const slug of ["python", "sql", "rest-apis", "distributed-caching", "database-transactions"]) {
      const skill = SKILL_BY_SLUG.get(slug);
      if (skill && !seen.has(slug)) {
        found.push({
          skillSlug: skill.slug,
          skillId: skill.id,
          displayName: skill.displayName,
          category: skill.category,
          minProficiency: isSenior ? "ADVANCED" : "INTERMEDIATE",
          minDifficulty: isSenior ? "ADVANCED" : "INTERMEDIATE",
          requiredMethods: skill.supportedMethods.slice(0, 2),
          mandatory: true,
          rationale: "Default Backend Engineering pilot competency derived from role title.",
        });
      }
    }
  }

  return found;
}

/**
 * Maps interview/code/system-design/resume text & competencies to standardized DELTA skills.
 */
export function inferSkillsForText(text: string, fallbackRole = ""): DeltaSkillDefinition[] {
  const haystack = `${fallbackRole} ${text}`.toLowerCase();
  const matched: DeltaSkillDefinition[] = [];
  for (const skill of CORE_DELTA_SKILLS) {
    if (
      skill.keywords.some((kw) => haystack.includes(kw)) ||
      haystack.includes(skill.displayName.toLowerCase())
    ) {
      matched.push(skill);
    }
  }
  return matched;
}
