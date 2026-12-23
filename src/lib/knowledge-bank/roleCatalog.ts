/**
 * Canonical Veyrai Role Catalog (Client- & Server-safe lightweight metadata)
 *
 * Unifies interview UI role selector, resume taxonomy mapping, and the
 * validated server-only Knowledge Bank across all 22 supported Veyrai roles.
 */

export type RoleSlug =
  | "software-engineer"
  | "frontend-developer"
  | "backend-developer"
  | "full-stack-developer"
  | "python-developer"
  | "java-developer"
  | "ai-engineer"
  | "machine-learning-engineer"
  | "llm-engineer"
  | "data-scientist"
  | "data-analyst"
  | "data-engineer"
  | "cloud-engineer"
  | "devops-engineer"
  | "cybersecurity-engineer"
  | "qa-engineer"
  | "embedded-systems-engineer"
  | "mobile-engineer"
  | "dotnet-enterprise-engineer"
  | "systems-software-engineer"
  | "product-manager"
  | "business-analyst";

export interface CanonicalRoleDefinition {
  slug: RoleSlug;
  displayName: string;
  aliases: string[];
  category:
    | "ENGINEERING"
    | "AI_DATA"
    | "CLOUD_SEC"
    | "SPECIALIZED_ENG"
    | "PRODUCT_ANALYSIS";
  isCodingRole: boolean;
  isSystemDesignRole: boolean;
  primaryDomains: string[];
  preferredCodingFocus: string[];
  preferredDesignDomains: string[];
}

export const ROLE_CATALOG: readonly CanonicalRoleDefinition[] = [
  {
    slug: "software-engineer",
    displayName: "Software Engineer",
    aliases: ["swe", "sde", "software developer", "general software engineer"],
    category: "ENGINEERING",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["algorithms", "data structures", "oop", "concurrency", "testing", "apis"],
    preferredCodingFocus: ["sliding window", "graphs", "trees", "dynamic programming", "lru cache"],
    preferredDesignDomains: ["distributed caching", "rate limiting", "url shortener", "notification systems", "search"],
  },
  {
    slug: "frontend-developer",
    displayName: "Frontend Developer",
    aliases: ["frontend engineer", "ui engineer", "react developer", "web frontend developer"],
    category: "ENGINEERING",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["dom", "react", "browser rendering", "state management", "accessibility", "web performance"],
    preferredCodingFocus: ["trees", "event scheduler", "debounce", "virtual dom diff", "lru cache"],
    preferredDesignDomains: ["cdn", "real-time messaging", "typeahead search", "video streaming", "analytics telemetry"],
  },
  {
    slug: "backend-developer",
    displayName: "Backend Developer",
    aliases: ["backend engineer", "api engineer", "server engineer", "platform backend"],
    category: "ENGINEERING",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["distributed systems", "databases", "caching", "message queues", "concurrency", "security"],
    preferredCodingFocus: ["rate limiting", "graphs", "heaps", "intervals", "transactions"],
    preferredDesignDomains: ["payment ledger", "rate limiting", "event streaming", "ha failover", "multi-tenant saas"],
  },
  {
    slug: "full-stack-developer",
    displayName: "Full Stack Developer",
    aliases: ["full stack engineer", "fullstack developer", "fullstack engineer"],
    category: "ENGINEERING",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["http", "react", "databases", "auth", "caching", "deployment"],
    preferredCodingFocus: ["hashing", "intervals", "trees", "rate limiting", "async scheduling"],
    preferredDesignDomains: ["multi-tenant saas", "booking inventory", "authentication", "notification systems", "url shortener"],
  },
  {
    slug: "python-developer",
    displayName: "Python Developer",
    aliases: ["python engineer", "django developer", "fastapi developer", "python backend"],
    category: "ENGINEERING",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["python internals", "asyncio", "gil", "memory management", "fastapi", "testing"],
    preferredCodingFocus: ["generators", "sliding window", "hashing", "heaps", "graph traversal"],
    preferredDesignDomains: ["task queues", "etl streaming", "api rate limiting", "distributed caching", "telemetry"],
  },
  {
    slug: "java-developer",
    displayName: "Java Developer",
    aliases: ["java engineer", "spring boot developer", "jvm engineer", "backend java"],
    category: "ENGINEERING",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["jvm", "gc tuning", "concurrency", "spring boot", "transactions", "kafka"],
    preferredCodingFocus: ["lru/lfu cache", "priority queues", "graphs", "intervals", "dp"],
    preferredDesignDomains: ["payment ledger", "event streaming", "high-availability db", "booking inventory", "multi-tenant"],
  },
  {
    slug: "ai-engineer",
    displayName: "AI Engineer",
    aliases: ["genai engineer", "ai agent developer", "applied ai engineer", "generative ai engineer"],
    category: "AI_DATA",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["rag", "embeddings", "agent orchestration", "evaluation", "inference latency", "safety"],
    preferredCodingFocus: ["cosine similarity", "token windowing", "vector top-k", "rate limiter", "dag topological sort"],
    preferredDesignDomains: ["ai inference routing", "rag pipelines", "vector retrieval", "rate limiting", "telemetry"],
  },
  {
    slug: "machine-learning-engineer",
    displayName: "Machine Learning Engineer",
    aliases: ["ml engineer", "mlops engineer", "machine learning", "applied scientist"],
    category: "AI_DATA",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["training pipelines", "feature stores", "optimization", "drift", "inference serving", "evaluation"],
    preferredCodingFocus: ["matrix operations", "softmax", "reservoir sampling", "knn top-k", "precision-recall"],
    preferredDesignDomains: ["feature stores", "model serving", "rag pipelines", "event streaming", "telemetry pipelines"],
  },
  {
    slug: "llm-engineer",
    displayName: "LLM Engineer",
    aliases: ["large language model engineer", "prompt & eval engineer", "foundation model engineer"],
    category: "AI_DATA",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["transformers", "kv cache", "tokenization", "lora", "rag", "structured outputs"],
    preferredCodingFocus: ["bpe merge", "attention mask", "beam pruning", "token rate limiter", "json repair"],
    preferredDesignDomains: ["ai inference routing", "rag pipelines", "vector retrieval", "distributed caching", "telemetry"],
  },
  {
    slug: "data-scientist",
    displayName: "Data Scientist",
    aliases: ["ds", "applied data scientist", "research data scientist", "product data scientist"],
    category: "AI_DATA",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["statistics", "a/b testing", "causal inference", "modeling", "bias-variance", "metrics"],
    preferredCodingFocus: ["roc auc", "moving z-score", "reservoir sampling", "confusion metrics", "stratified split"],
    preferredDesignDomains: ["analytics & feature stores", "experimentation platform", "telemetry pipelines", "recommendation", "rag"],
  },
  {
    slug: "data-analyst",
    displayName: "Data Analyst",
    aliases: ["bi analyst", "analytics engineer", "reporting analyst", "sql analyst"],
    category: "AI_DATA",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["sql analytics", "cohort retention", "funnel analysis", "data modeling", "anomaly detection", "visualization"],
    preferredCodingFocus: ["rolling metrics", "funnel conversion", "cohort retention", "dedup records", "anomaly z-score"],
    preferredDesignDomains: ["telemetry pipelines", "analytics & feature stores", "event streaming", "search analytics", "saas reporting"],
  },
  {
    slug: "data-engineer",
    displayName: "Data Engineer",
    aliases: ["etl engineer", "analytics data engineer", "big data engineer", "streaming data engineer"],
    category: "AI_DATA",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["lakehouse", "spark", "kafka", "cdc", "partitioning", "exactly-once"],
    preferredCodingFocus: ["interval merge", "external sort merge", "dedup pipeline", "dag topological sort", "sliding window"],
    preferredDesignDomains: ["event streaming", "telemetry pipelines", "analytics & feature stores", "ha db failover", "distributed file storage"],
  },
  {
    slug: "cloud-engineer",
    displayName: "Cloud Engineer",
    aliases: ["aws engineer", "gcp engineer", "azure engineer", "cloud infrastructure engineer"],
    category: "CLOUD_SEC",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["vpc networking", "iam", "serverless", "storage replication", "auto-scaling", "finops"],
    preferredCodingFocus: ["consistent hashing", "cidr matching", "token bucket", "health quorum", "dag scheduling"],
    preferredDesignDomains: ["ha database failover", "distributed file storage & cdn", "multi-tenant saas", "api rate limiting", "telemetry"],
  },
  {
    slug: "devops-engineer",
    displayName: "DevOps Engineer",
    aliases: ["sre", "site reliability engineer", "platform engineer", "release engineer"],
    category: "CLOUD_SEC",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["ci/cd", "kubernetes", "observability", "slo/sla", "incident response", "terraform"],
    preferredCodingFocus: ["log window alert", "semver comparator", "backoff retry", "circuit breaker", "dependency order"],
    preferredDesignDomains: ["telemetry & metrics pipelines", "ha db failover", "rate limiting", "notification systems", "event streaming"],
  },
  {
    slug: "cybersecurity-engineer",
    displayName: "Cybersecurity Engineer",
    aliases: ["security engineer", "appsec engineer", "infosec engineer", "soc engineer"],
    category: "CLOUD_SEC",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["cryptography", "oauth/oidc", "ssrf/xss/sqli", "zero trust", "threat modeling", "key rotation"],
    preferredCodingFocus: ["constant time compare", "cidr firewall", "rate limiter", "merkle proof", "log anomaly"],
    preferredDesignDomains: ["authentication & authorization", "api rate limiting", "multi-tenant saas isolation", "telemetry", "payment ledger"],
  },
  {
    slug: "qa-engineer",
    displayName: "QA Engineer",
    aliases: ["sdet", "quality assurance engineer", "test automation engineer", "qa automation"],
    category: "SPECIALIZED_ENG",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["test pyramid", "contract testing", "flakiness", "performance testing", "ci gates", "accessibility testing"],
    preferredCodingFocus: ["interval coverage", "flaky test streak", "json structural diff", "dependency sort", "sliding window"],
    preferredDesignDomains: ["telemetry pipelines", "event streaming", "notification systems", "multi-tenant isolation", "search indexing"],
  },
  {
    slug: "embedded-systems-engineer",
    displayName: "Embedded Systems Engineer",
    aliases: ["firmware engineer", "rtos engineer", "iot firmware developer", "embedded c engineer"],
    category: "SPECIALIZED_ENG",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["rtos", "interrupts", "dma", "spi/i2c/can", "memory constraints", "watchdog"],
    preferredCodingFocus: ["ring buffer", "bitmask", "crc checksum", "frame parser", "fixed memory pool"],
    preferredDesignDomains: ["telemetry pipelines", "notification systems", "event streaming", "distributed file storage", "authentication"],
  },
  {
    slug: "mobile-engineer",
    displayName: "Mobile Engineer",
    aliases: ["ios engineer", "android engineer", "react native developer", "flutter developer"],
    category: "SPECIALIZED_ENG",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["offline sync", "ui frame budget", "battery/network", "deep linking", "push notifications", "memory lifecycle"],
    preferredCodingFocus: ["lru cache", "offline op merge", "debounce", "trie autocomplete", "priority queue"],
    preferredDesignDomains: ["real-time messaging", "notification systems", "video streaming", "distributed file storage & cdn", "authentication"],
  },
  {
    slug: "dotnet-enterprise-engineer",
    displayName: ".NET Enterprise Engineer",
    aliases: ["dotnet engineer", "c# developer", ".net core developer", "asp.net developer"],
    category: "SPECIALIZED_ENG",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["clr memory", "async/await tasks", "entity framework", "ddd", "microservices", "iis/kestrel"],
    preferredCodingFocus: ["lru cache", "graphs", "intervals", "rate limiter", "transactions"],
    preferredDesignDomains: ["multi-tenant saas", "payment ledger", "event streaming", "authentication", "ha failover"],
  },
  {
    slug: "systems-software-engineer",
    displayName: "Systems Software Engineer",
    aliases: ["systems engineer", "kernel/runtime engineer", "c++ systems engineer", "rust systems engineer"],
    category: "SPECIALIZED_ENG",
    isCodingRole: true,
    isSystemDesignRole: true,
    primaryDomains: ["virtual memory", "lock-free concurrency", "io multiplexing", "storage engines", "compilers", "networking"],
    preferredCodingFocus: ["ring buffer", "trie", "lru/lfu cache", "interval allocator", "graph topological sort"],
    preferredDesignDomains: ["distributed caching", "event streaming", "ha database failover", "distributed file storage", "search indexing"],
  },
  {
    slug: "product-manager",
    displayName: "Product Manager",
    aliases: ["technical product manager", "pm", "ai product manager", "senior product manager"],
    category: "PRODUCT_ANALYSIS",
    isCodingRole: false,
    isSystemDesignRole: true,
    primaryDomains: ["product strategy", "experimentation", "north star metrics", "prioritization", "system trade-offs", "pricing"],
    preferredCodingFocus: ["funnel conversion", "cohort retention", "rolling metrics"],
    preferredDesignDomains: ["notification systems", "search & typeahead", "ai inference routing", "multi-tenant saas", "booking inventory"],
  },
  {
    slug: "business-analyst",
    displayName: "Business Analyst",
    aliases: ["technical business analyst", "ba", "product analyst", "operations analyst"],
    category: "PRODUCT_ANALYSIS",
    isCodingRole: false,
    isSystemDesignRole: true,
    primaryDomains: ["requirements", "process modeling", "kpi trees", "sql reporting", "stakeholder alignment", "risk controls"],
    preferredCodingFocus: ["funnel conversion", "cohort retention", "dedup records"],
    preferredDesignDomains: ["payment ledger", "telemetry pipelines", "booking inventory", "multi-tenant saas", "analytics"],
  },
];

export const STANDARD_ROLES: string[] = ROLE_CATALOG.map((r) => r.displayName);

export function resolveCanonicalRole(input: string): CanonicalRoleDefinition {
  const clean = (input || "").trim().toLowerCase();
  if (!clean) return ROLE_CATALOG[0];

  for (const role of ROLE_CATALOG) {
    if (
      role.displayName.toLowerCase() === clean ||
      role.slug === clean ||
      role.aliases.some((a) => a.toLowerCase() === clean)
    ) {
      return role;
    }
  }

  for (const role of ROLE_CATALOG) {
    if (
      clean.includes(role.displayName.toLowerCase()) ||
      role.aliases.some((a) => clean.includes(a.toLowerCase()))
    ) {
      return role;
    }
  }

  if (/\b(?:llm|genai|generative ai|agent)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "llm-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:ml|machine learning)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "machine-learning-engineer") || ROLE_CATALOG[0];
  }
  if (/\bai\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "ai-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:frontend|react|ui|next\.?js|angular|vue)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "frontend-developer") || ROLE_CATALOG[0];
  }
  if (/\b(?:backend|server|api|microservice)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "backend-developer") || ROLE_CATALOG[0];
  }
  if (/\bfull\s*stack\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "full-stack-developer") || ROLE_CATALOG[0];
  }
  if (/\bpython\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "python-developer") || ROLE_CATALOG[0];
  }
  if (/\bjava\b/.test(clean) && !clean.includes("javascript")) {
    return ROLE_CATALOG.find((r) => r.slug === "java-developer") || ROLE_CATALOG[0];
  }
  if (/\b(?:data scientist|statistics|ml research)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "data-scientist") || ROLE_CATALOG[0];
  }
  if (/\b(?:data engineer|etl|spark|kafka|warehouse)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "data-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:data analyst|bi|tableau|analytics)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "data-analyst") || ROLE_CATALOG[0];
  }
  if (/\b(?:devops|sre|reliability|kubernetes)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "devops-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:cloud|aws|gcp|azure)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "cloud-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:security|appsec|cyber|infosec)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "cybersecurity-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:qa|sdet|quality|test)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "qa-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:embedded|firmware|rtos|iot)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "embedded-systems-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:mobile|ios|android|flutter|react native)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "mobile-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:\.net|dotnet|c#|asp\.net)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "dotnet-enterprise-engineer") || ROLE_CATALOG[0];
  }
  if (/\b(?:systems|kernel|c\+\+|rust|compiler)\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "systems-software-engineer") || ROLE_CATALOG[0];
  }
  if (/\bproduct\s*manager\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "product-manager") || ROLE_CATALOG[0];
  }
  if (/\bbusiness\s*analyst\b/.test(clean)) {
    return ROLE_CATALOG.find((r) => r.slug === "business-analyst") || ROLE_CATALOG[0];
  }

  return ROLE_CATALOG[0];
}
