/**
 * Extensible Technical Skill, Semantic Capability & Role Taxonomy Registry
 *
 * Guarantees:
 * - Preserves technical punctuation & symbols cleanly (C++, C#, .NET, ASP.NET, Node.js,
 *   Next.js, CI/CD, AI/ML, GPT-4.1, OAuth 2.0, Hugging Face, LangGraph, FastAPI).
 * - Blocks substring false positives ("Java" inside "JavaScript", "C" inside "architecture",
 *   "Go" inside "Google").
 * - Distinguishes EXPLICITLY STATED skills from SEMANTICALLY DEMONSTRATED capabilities.
 * - Supports custom runtime role definitions without modifying frontend UI components.
 */

export interface SkillDefinition {
  canonical: string;
  aliases: string[];
  category:
    | "AI_LLM"
    | "BACKEND"
    | "FRONTEND"
    | "DATA_ML"
    | "CLOUD_DEVOPS"
    | "LANGUAGES"
    | "SECURITY"
    | "PRODUCT";
  /** For ultra-short tokens like C, Go, R, Java: disallow substring collisions */
  strictCaseOrToken?: boolean;
}

export interface SemanticCapabilityRule {
  id: string;
  capabilityName: string;
  category: string;
  patterns: RegExp[];
  summaryDescription: string;
}

export interface RoleTaxonomyProfile {
  key: string;
  title: string;
  category: string;
  experienceLevels: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  expectedCapabilities: string[];
  recommendedInterviewType: "TECHNICAL" | "CODING" | "SYSTEM_DESIGN" | "BEHAVIORAL";
  keyExpectation: string;
  isCustom?: boolean;
}

export function normalizeResumeTextForMatching(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .normalize("NFKC")
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/([a-zA-Z])-\r?\n([a-zA-Z])/g, "$1$2")
    .replace(/\r\n/g, "\n");
}

function escapeRegexLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Symbol-safe token-boundary matcher that works cleanly for punctuation tokens
 * like `C++`, `C#`, `.NET`, `ASP.NET`, `Node.js`, `Next.js`, `CI/CD`, `AI/ML`, `OAuth 2.0`,
 * while blocking false positives (`Java` inside `JavaScript`, `C` inside `architecture`).
 */
export function matchTechnicalToken(text: string, token: string): boolean {
  if (!text || !token) return false;
  const trimmed = token.trim();
  if (!trimmed) return false;

  const escaped = escapeRegexLiteral(trimmed).replace(/\s+/g, "\\s+");
  const leftBoundary = "(?:^|[\\s,;|()\\[\\]{}<>\"':•\\-*])";
  const rightBoundary = "(?:$|[\\s,.;:!?)(\\[\\]{}<>\"'•\\-*])";

  // Allow trailing punctuation like `C++.` only when `trimmed` itself doesn't require word char
  const pattern = new RegExp(`${leftBoundary}${escaped}${rightBoundary}`, "i");
  if (!pattern.test(text)) return false;

  // Guard ultra-ambiguous tokens
  if (trimmed === "C" || trimmed === "c") {
    return /(?:^|[\s,;/|•])C(?:$|[\s,.;:/|•])/m.test(text) && !/\bC\+\+|\bC#/.test(trimmed);
  }
  if (trimmed.toLowerCase() === "go") {
    return /(?:^|[\s,;/|•])(?:Go|Golang)(?:$|[\s,.;:/|•])/m.test(text);
  }
  if (trimmed.toLowerCase() === "java") {
    // Strip JavaScript / TypeScript first so `Java` inside `JavaScript` never matches
    const withoutJs = text.replace(/javascript/gi, " ");
    return new RegExp(`${leftBoundary}java${rightBoundary}`, "i").test(withoutJs);
  }
  return true;
}

export const TECHNICAL_SKILL_CATALOG: readonly SkillDefinition[] = [
  // AI & LLM Engineering
  { canonical: "LLMs", aliases: ["LLM", "LLMs", "Large Language Models", "Large Language Model", "GPT-4", "GPT-4.1", "GPT-4o", "GPT-5"], category: "AI_LLM" },
  { canonical: "RAG", aliases: ["RAG", "Retrieval-Augmented Generation", "Retrieval Augmented Generation"], category: "AI_LLM" },
  { canonical: "LangChain", aliases: ["LangChain", "Lang Chain"], category: "AI_LLM" },
  { canonical: "LangGraph", aliases: ["LangGraph", "Lang Graph"], category: "AI_LLM" },
  { canonical: "LlamaIndex", aliases: ["LlamaIndex", "Llama Index"], category: "AI_LLM" },
  { canonical: "Agentic AI", aliases: ["Agentic AI", "Agentic Workflows", "AI Agents", "Multi-Agent", "Tool Calling", "Function Calling"], category: "AI_LLM" },
  { canonical: "Prompt Engineering", aliases: ["Prompt Engineering", "Structured Prompting", "System Prompts"], category: "AI_LLM" },
  { canonical: "LLMOps", aliases: ["LLMOps", "LLM Evaluation", "Evals", "Guardrails"], category: "AI_LLM" },
  { canonical: "MLOps", aliases: ["MLOps", "ML Ops", "Model Serving", "Feature Store"], category: "DATA_ML" },
  { canonical: "AI/ML", aliases: ["AI/ML", "Artificial Intelligence", "Machine Learning", "Deep Learning"], category: "AI_LLM" },
  { canonical: "Hugging Face", aliases: ["Hugging Face", "HuggingFace", "Transformers"], category: "AI_LLM" },
  { canonical: "Vector Databases", aliases: ["Vector DB", "Vector Database", "Vector Databases", "Embeddings", "pgvector", "Pinecone", "Qdrant", "Chroma", "Weaviate", "Milvus", "FAISS"], category: "AI_LLM" },
  { canonical: "OpenAI API", aliases: ["GPT-4", "GPT-4.1", "GPT-4o", "GPT-5", "GPT-5.4", "OpenAI API", "OpenAI"], category: "AI_LLM" },
  { canonical: "Anthropic Claude", aliases: ["Claude", "Anthropic Claude", "Claude Sonnet", "Claude Haiku"], category: "AI_LLM" },
  { canonical: "Google Gemini", aliases: ["Gemini", "Google Gemini", "Gemini Flash"], category: "AI_LLM" },
  { canonical: "Voice AI", aliases: ["Cartesia", "STT", "TTS", "Speech-to-Text", "Text-to-Speech", "Voice Agents", "LiveKit", "WebRTC"], category: "AI_LLM" },
  { canonical: "PyTorch", aliases: ["PyTorch"], category: "DATA_ML" },
  { canonical: "TensorFlow", aliases: ["TensorFlow", "Keras"], category: "DATA_ML" },
  { canonical: "Scikit-Learn", aliases: ["Scikit-Learn", "scikit learn", "sklearn", "XGBoost"], category: "DATA_ML" },
  { canonical: "Pandas", aliases: ["Pandas", "NumPy", "SciPy"], category: "DATA_ML" },

  // Languages (Symbol-Safe!)
  { canonical: "Python", aliases: ["Python", "Python 3"], category: "LANGUAGES" },
  { canonical: "TypeScript", aliases: ["TypeScript", "TS"], category: "LANGUAGES" },
  { canonical: "JavaScript", aliases: ["JavaScript", "ES6", "ECMAScript"], category: "LANGUAGES" },
  { canonical: "C++", aliases: ["C++", "C++17", "C++20", "CPP"], category: "LANGUAGES" },
  { canonical: "C#", aliases: ["C#", "CSharp"], category: "LANGUAGES" },
  { canonical: ".NET", aliases: [".NET", "ASP.NET", "ASP.NET Core", ".NET Core", "dotnet"], category: "BACKEND" },
  { canonical: "C", aliases: ["C"], category: "LANGUAGES", strictCaseOrToken: true },
  { canonical: "Java", aliases: ["Java", "Java 17", "Java 21", "Java 22"], category: "LANGUAGES", strictCaseOrToken: true },
  { canonical: "Go", aliases: ["Go", "Golang"], category: "LANGUAGES", strictCaseOrToken: true },
  { canonical: "Rust", aliases: ["Rust"], category: "LANGUAGES" },
  { canonical: "SQL", aliases: ["SQL", "PL/SQL", "T-SQL"], category: "LANGUAGES" },

  // Backend, APIs & Databases
  { canonical: "FastAPI", aliases: ["FastAPI", "Fast API"], category: "BACKEND" },
  { canonical: "Node.js", aliases: ["Node.js", "NodeJS", "Express", "Express.js", "NestJS"], category: "BACKEND" },
  { canonical: "Django", aliases: ["Django", "Flask"], category: "BACKEND" },
  { canonical: "Spring Boot", aliases: ["Spring Boot", "Spring"], category: "BACKEND" },
  { canonical: "REST APIs", aliases: ["REST", "REST API", "REST APIs", "RESTful", "RESTful APIs"], category: "BACKEND" },
  { canonical: "GraphQL", aliases: ["GraphQL"], category: "BACKEND" },
  { canonical: "gRPC", aliases: ["gRPC"], category: "BACKEND" },
  { canonical: "WebSocket", aliases: ["WebSocket", "WebSockets", "Socket.IO"], category: "BACKEND" },
  { canonical: "PostgreSQL", aliases: ["PostgreSQL", "Postgres", "Neon"], category: "BACKEND" },
  { canonical: "MongoDB", aliases: ["MongoDB", "Mongo"], category: "BACKEND" },
  { canonical: "MySQL", aliases: ["MySQL"], category: "BACKEND" },
  { canonical: "Redis", aliases: ["Redis"], category: "BACKEND" },
  { canonical: "Kafka", aliases: ["Kafka", "Apache Kafka", "RabbitMQ"], category: "BACKEND" },

  // Frontend
  { canonical: "React.js", aliases: ["React", "React.js", "ReactJS"], category: "FRONTEND" },
  { canonical: "Next.js", aliases: ["Next.js", "NextJS"], category: "FRONTEND" },
  { canonical: "Vue.js", aliases: ["Vue.js", "VueJS", "Vue"], category: "FRONTEND" },
  { canonical: "Tailwind CSS", aliases: ["Tailwind", "Tailwind CSS", "CSS", "HTML"], category: "FRONTEND" },

  // Cloud, DevOps & Security
  { canonical: "AWS", aliases: ["AWS", "Amazon Web Services", "EC2", "S3", "Lambda"], category: "CLOUD_DEVOPS" },
  { canonical: "GCP", aliases: ["GCP", "Google Cloud", "Google Cloud Platform"], category: "CLOUD_DEVOPS" },
  { canonical: "Azure", aliases: ["Azure", "Microsoft Azure"], category: "CLOUD_DEVOPS" },
  { canonical: "Docker", aliases: ["Docker", "Containers"], category: "CLOUD_DEVOPS" },
  { canonical: "Kubernetes", aliases: ["Kubernetes", "K8s"], category: "CLOUD_DEVOPS" },
  { canonical: "CI/CD", aliases: ["CI/CD", "GitHub Actions", "GitLab CI", "Jenkins"], category: "CLOUD_DEVOPS" },
  { canonical: "Terraform", aliases: ["Terraform", "IaC"], category: "CLOUD_DEVOPS" },
  { canonical: "Cloudflare", aliases: ["Cloudflare", "Cloudflare Workers", "OpenNext"], category: "CLOUD_DEVOPS" },
  { canonical: "Git", aliases: ["Git", "GitHub", "GitLab"], category: "CLOUD_DEVOPS" },
  { canonical: "OAuth 2.0", aliases: ["OAuth", "OAuth 2.0", "OAuth2", "OIDC", "JWT", "RBAC"], category: "SECURITY" },
  { canonical: "Playwright", aliases: ["Playwright", "Cypress", "Selenium", "Jest", "Pytest"], category: "CLOUD_DEVOPS" },

  // Product
  { canonical: "Product Strategy", aliases: ["Roadmap", "PRD", "Go-To-Market", "Prioritization", "A/B Testing", "KPI", "User Research"], category: "PRODUCT" },
] as const;

export const SEMANTIC_CAPABILITY_RULES: readonly SemanticCapabilityRule[] = [
  {
    id: "backend_api_development",
    capabilityName: "Backend API Development",
    category: "Backend & Systems",
    patterns: [
      /\b(?:built|designed|developed|engineered|implemented)\s+[^.\n]{0,60}(?:rest(?:ful)?\s*apis?|fastapi|express|endpoints?|microservices?|webhooks?)/i,
    ],
    summaryDescription: "Demonstrated experience building production HTTP/REST APIs and backend services.",
  },
  {
    id: "rag_architecture",
    capabilityName: "RAG Architecture & Semantic Retrieval",
    category: "Applied AI & LLMs",
    patterns: [
      /\b(?:retrieval[-\s]augmented\s+generation|\brag\b|vector\s+(?:store|database|search|embeddings?)|semantic\s+search|chunking|rerank)/i,
    ],
    summaryDescription: "Demonstrated implementation of grounded retrieval pipelines and vector indexing.",
  },
  {
    id: "llm_integration",
    capabilityName: "LLM Integration & Structured Reasoning",
    category: "Applied AI & LLMs",
    patterns: [
      /\b(?:integrated|orchestrated|built\s+with|prompt\s+engineering|structured\s+output|function\s+calling)\b[^.\n]{0,70}\b(?:gpt|claude|gemini|llm|openai|anthropic|langchain|langgraph|huggingface|hugging\s+face)/i,
      /\b(?:llm\s+application|genai|generative\s+ai)\b/i,
    ],
    summaryDescription: "Demonstrated multi-provider LLM orchestration, prompting, and reliability controls.",
  },
  {
    id: "agentic_ai_systems",
    capabilityName: "Agentic AI Workflows & Tool Use",
    category: "Applied AI & LLMs",
    patterns: [
      /\b(?:agentic|autonomous\s+agents?|multi[-\s]agent|tool\s+calling|langgraph|crewai|autogen)\b/i,
    ],
    summaryDescription: "Demonstrated stateful agent workflows, tool calling, and bounded execution loops.",
  },
  {
    id: "serverless_cloud_deployment",
    capabilityName: "Serverless & Edge Deployment",
    category: "Cloud & Infrastructure",
    patterns: [
      /\b(?:deployed|hosted|migrated)\s+[^.\n]{0,60}(?:serverless|cloudflare\s+workers?|aws\s+lambda|vercel|edge\s+functions?|cloud\s+run)/i,
    ],
    summaryDescription: "Demonstrated cloud/serverless runtime deployment and edge optimization.",
  },
  {
    id: "frontend_ui_engineering",
    capabilityName: "Frontend UI Systems & Responsiveness",
    category: "Frontend",
    patterns: [
      /\b(?:built|created|implemented)\s+[^.\n]{0,60}(?:responsive\s+(?:ui|interfaces?)|react|next\.js|vue\.js|frontend|design\s+system)/i,
    ],
    summaryDescription: "Demonstrated interactive UI architecture and cross-device responsiveness.",
  },
  {
    id: "cicd_automation",
    capabilityName: "CI/CD & Automated Release Pipelines",
    category: "DevOps",
    patterns: [
      /\b(?:ci\/cd|github\s+actions|automated\s+(?:testing|deployment|pipeline)|dockerized|containerized)\b/i,
    ],
    summaryDescription: "Demonstrated automated build, containerization, and deployment hygiene.",
  },
  {
    id: "database_reliability",
    capabilityName: "Relational Data Integrity & Query Tuning",
    category: "Data & Persistence",
    patterns: [
      /\b(?:postgresql|postgres|mysql|mongodb|redis|indexing|schema\s+design|idempoten(?:t|cy)|latency\s+reduction|caching)\b/i,
    ],
    summaryDescription: "Demonstrated database schema design, caching, and latency/integrity engineering.",
  },
] as const;

export const DEFAULT_ROLE_TAXONOMY: readonly RoleTaxonomyProfile[] = [
  {
    key: "llm_application_engineer",
    title: "LLM Application Engineer",
    category: "Applied AI & LLMs",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "LLMs", "RAG", "Prompt Engineering", "FastAPI", "REST APIs", "Vector Databases"],
    preferredSkills: ["LangChain", "LangGraph", "OpenAI API", "Anthropic Claude", "Google Gemini", "TypeScript", "Docker", "LLMOps"],
    expectedCapabilities: ["rag_architecture", "llm_integration", "backend_api_development"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Production LLM applications with RAG, structured outputs, latency/cost controls, and evaluation suites.",
  },
  {
    key: "agentic_ai_engineer",
    title: "Agentic AI & Voice Systems Engineer",
    category: "Applied AI & LLMs",
    experienceLevels: ["Intern", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "Agentic AI", "LLMs", "LangGraph", "REST APIs", "Prompt Engineering"],
    preferredSkills: ["WebSocket", "Voice AI", "LangChain", "TypeScript", "RAG", "PostgreSQL", "Docker", "LLMOps"],
    expectedCapabilities: ["agentic_ai_systems", "llm_integration", "backend_api_development"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Stateful multi-step agent loops, tool calling schemas, guardrails, and streaming execution.",
  },
  {
    key: "generative_ai_engineer",
    title: "Generative AI Engineer",
    category: "Applied AI & LLMs",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "AI/ML", "LLMs", "PyTorch", "Hugging Face", "RAG"],
    preferredSkills: ["Vector Databases", "LangChain", "FastAPI", "Docker", "OpenAI API", "LLMOps", "MLOps"],
    expectedCapabilities: ["llm_integration", "rag_architecture"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Fine-tuning, embeddings, evaluation metrics, and multimodal/text generation APIs.",
  },
  {
    key: "ai_engineer",
    title: "Applied AI Engineer",
    category: "Applied AI & LLMs",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "AI/ML", "LLMs", "REST APIs", "SQL", "Git"],
    preferredSkills: ["TypeScript", "RAG", "FastAPI", "PyTorch", "Docker", "Hugging Face", "Vector Databases"],
    expectedCapabilities: ["llm_integration", "backend_api_development"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "End-to-end applied AI product delivery connecting models cleanly to user workflows.",
  },
  {
    key: "ml_engineer",
    title: "Machine Learning Engineer",
    category: "Data & AI",
    experienceLevels: ["New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "PyTorch", "TensorFlow", "Scikit-Learn", "SQL", "Docker"],
    preferredSkills: ["MLOps", "Pandas", "FastAPI", "Kubernetes", "Hugging Face", "AWS"],
    expectedCapabilities: ["backend_api_development", "cicd_automation"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Reproducible model training pipelines, evaluation benchmarks, and scalable model serving.",
  },
  {
    key: "data_scientist",
    title: "Data Scientist",
    category: "Data & AI",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "SQL", "Pandas", "Scikit-Learn", "AI/ML"],
    preferredSkills: ["PyTorch", "TensorFlow", "Product Strategy", "Docker", "AWS"],
    expectedCapabilities: [],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Statistical modeling, hypothesis experimentation, and predictive feature engineering.",
  },
  {
    key: "fullstack",
    title: "Full-Stack Software Engineer",
    category: "Software Engineering",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["TypeScript", "JavaScript", "React.js", "Next.js", "Node.js", "PostgreSQL", "REST APIs", "Git"],
    preferredSkills: ["Docker", "Redis", "GraphQL", "Tailwind CSS", "CI/CD", "AWS", "Cloudflare"],
    expectedCapabilities: ["frontend_ui_engineering", "backend_api_development", "database_reliability"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "End-to-end delivery across frontend state, typed APIs, relational data integrity, and deployment.",
  },
  {
    key: "backend",
    title: "Backend Distributed Systems Engineer",
    category: "Software Engineering",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Node.js", "Python", "PostgreSQL", "Redis", "REST APIs", "Docker"],
    preferredSkills: ["Go", "Java", "FastAPI", "Kafka", "gRPC", "Kubernetes", "CI/CD", "C#", ".NET"],
    expectedCapabilities: ["backend_api_development", "database_reliability"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "High-throughput APIs, concurrency safety, indexing, caching, and fault-tolerant messaging.",
  },
  {
    key: "frontend",
    title: "Frontend & UI Systems Engineer",
    category: "Software Engineering",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["TypeScript", "JavaScript", "React.js", "Next.js", "Tailwind CSS", "Git"],
    preferredSkills: ["Vue.js", "Playwright", "WebSocket", "GraphQL", "REST APIs"],
    expectedCapabilities: ["frontend_ui_engineering"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Responsive accessible interfaces, state management, and performance optimization.",
  },
  {
    key: "devops_sre",
    title: "DevOps & Site Reliability Engineer",
    category: "Infrastructure & Cloud",
    experienceLevels: ["Mid-Level", "Senior"],
    requiredSkills: ["Docker", "Kubernetes", "Terraform", "AWS", "CI/CD", "Git"],
    preferredSkills: ["Python", "Go", "GCP", "Azure", "Cloudflare"],
    expectedCapabilities: ["cicd_automation", "serverless_cloud_deployment"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Infrastructure as code, SLO observability, automated rollbacks, and reliability engineering.",
  },
  {
    key: "cloud_architect",
    title: "Cloud Solutions Architect",
    category: "Infrastructure & Cloud",
    experienceLevels: ["Senior", "Lead"],
    requiredSkills: ["AWS", "Docker", "Kubernetes", "Terraform", "OAuth 2.0", "REST APIs"],
    preferredSkills: ["GCP", "Azure", "Cloudflare", "PostgreSQL", "Redis", "CI/CD"],
    expectedCapabilities: ["serverless_cloud_deployment", "database_reliability"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Multi-region availability, tenant isolation, cost control, and cloud migrations.",
  },
  {
    key: "data_engineer",
    title: "Data & Pipeline Engineer",
    category: "Data & AI",
    experienceLevels: ["New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Python", "SQL", "PostgreSQL", "Docker", "Kafka"],
    preferredSkills: ["AWS", "GCP", "Pandas", "CI/CD", "Redis"],
    expectedCapabilities: ["database_reliability", "cicd_automation"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Fault-tolerant batch & streaming data pipelines, warehouse schemas, and SLA lineage.",
  },
  {
    key: "systems_cpp_rust",
    title: "Systems Software Engineer (C++ / Rust / .NET)",
    category: "Systems",
    experienceLevels: ["New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["C++", "C", "Git"],
    preferredSkills: ["Rust", "Go", "C#", ".NET", "Docker", "Python"],
    expectedCapabilities: ["database_reliability"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Memory determinism, low-latency I/O, lock contention control, and systems benchmarking.",
  },
  {
    key: "dotnet_enterprise",
    title: ".NET & Enterprise C# Backend Engineer",
    category: "Software Engineering",
    experienceLevels: ["New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["C#", ".NET", "SQL", "REST APIs", "Git"],
    preferredSkills: ["Azure", "PostgreSQL", "Docker", "OAuth 2.0", "CI/CD", "TypeScript"],
    expectedCapabilities: ["backend_api_development", "database_reliability"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Robust ASP.NET Core APIs, entity persistence, identity isolation, and enterprise deployment.",
  },
  {
    key: "security_engineer",
    title: "Application & Cloud Security Engineer",
    category: "Security",
    experienceLevels: ["Mid-Level", "Senior"],
    requiredSkills: ["OAuth 2.0", "REST APIs", "AWS", "Docker", "Python"],
    preferredSkills: ["Kubernetes", "Terraform", "Cloudflare", "PostgreSQL", "CI/CD"],
    expectedCapabilities: ["backend_api_development"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Authentication integrity, multi-tenant isolation, threat modeling, and secure SDLC.",
  },
  {
    key: "qa_automation",
    title: "SDET & QA Automation Engineer",
    category: "Quality Engineering",
    experienceLevels: ["New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["Playwright", "TypeScript", "Python", "REST APIs", "CI/CD", "Git"],
    preferredSkills: ["Docker", "Java", "JavaScript", "SQL"],
    expectedCapabilities: ["cicd_automation"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Deterministic end-to-end harnesses, API contract checks, and CI release gates.",
  },
  {
    key: "ai_product_manager",
    title: "AI Product Manager",
    category: "Product & Leadership",
    experienceLevels: ["Mid-Level", "Senior"],
    requiredSkills: ["Product Strategy", "LLMs", "AI/ML", "SQL"],
    preferredSkills: ["RAG", "Prompt Engineering", "Python", "LLMOps", "REST APIs"],
    expectedCapabilities: ["llm_integration"],
    recommendedInterviewType: "BEHAVIORAL",
    keyExpectation: "Scoping measurable AI features, model evaluation metrics, latency/margin economics, and launch alignment.",
  },
  {
    key: "product_manager",
    title: "Technical Product Manager",
    category: "Product & Leadership",
    experienceLevels: ["Mid-Level", "Senior"],
    requiredSkills: ["Product Strategy", "SQL", "REST APIs"],
    preferredSkills: ["Python", "OAuth 2.0", "AI/ML", "Next.js"],
    expectedCapabilities: [],
    recommendedInterviewType: "BEHAVIORAL",
    keyExpectation: "Outcome-driven prioritization, funnel metrics, and clear engineering trade-off execution.",
  },
  {
    key: "mobile_engineer",
    title: "Mobile Engineer (iOS / Android / React Native)",
    category: "Software Engineering",
    experienceLevels: ["Intern", "New Grad", "Mid-Level", "Senior"],
    requiredSkills: ["TypeScript", "JavaScript", "React.js", "REST APIs", "Git"],
    preferredSkills: ["Docker", "GraphQL", "OAuth 2.0", "WebSocket", "CI/CD"],
    expectedCapabilities: ["frontend_ui_engineering", "backend_api_development"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Responsive 60fps mobile views, offline state resilience, and safe API sync.",
  },
  {
    key: "campus_sde",
    title: "Software Engineer (New Grad / Intern)",
    category: "Early Career",
    experienceLevels: ["Intern", "New Grad"],
    requiredSkills: ["Python", "JavaScript", "SQL", "Git"],
    preferredSkills: ["TypeScript", "React.js", "Node.js", "Java", "C++", "FastAPI", "Docker", "PostgreSQL"],
    expectedCapabilities: ["backend_api_development", "frontend_ui_engineering"],
    recommendedInterviewType: "CODING",
    keyExpectation: "CS fundamentals, deployed project ownership, clean APIs, and verifiable impact.",
  },
] as const;

export function resolveExplicitSkillsFromText(normalizedText: string): Array<{
  canonical: string;
  category: SkillDefinition["category"];
}> {
  const hits: Array<{ canonical: string; category: SkillDefinition["category"] }> = [];
  for (const spec of TECHNICAL_SKILL_CATALOG) {
    if (spec.aliases.some((alias) => matchTechnicalToken(normalizedText, alias))) {
      hits.push({ canonical: spec.canonical, category: spec.category });
    }
  }
  return hits;
}

export function extractSemanticCapabilitiesFromText(normalizedText: string): Array<{
  id: string;
  capabilityName: string;
  category: string;
  evidenceQuote: string;
  summaryDescription: string;
}> {
  const sentences = normalizedText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);

  const out: Array<{
    id: string;
    capabilityName: string;
    category: string;
    evidenceQuote: string;
    summaryDescription: string;
  }> = [];

  for (const rule of SEMANTIC_CAPABILITY_RULES) {
    let matchedQuote = "";
    for (const s of sentences) {
      if (rule.patterns.some((p) => p.test(s))) {
        matchedQuote = s.slice(0, 180);
        break;
      }
    }
    if (matchedQuote) {
      out.push({
        id: rule.id,
        capabilityName: rule.capabilityName,
        category: rule.category,
        evidenceQuote: matchedQuote,
        summaryDescription: rule.summaryDescription,
      });
    }
  }
  return out;
}

export function getCombinedRoleTaxonomy(
  customRoles?: RoleTaxonomyProfile[] | null
): RoleTaxonomyProfile[] {
  if (!customRoles || customRoles.length === 0) return [...DEFAULT_ROLE_TAXONOMY];
  const map = new Map<string, RoleTaxonomyProfile>();
  for (const r of DEFAULT_ROLE_TAXONOMY) map.set(r.key, r);
  for (const c of customRoles) {
    if (c?.key && c?.title) map.set(c.key, { ...c, isCustom: true });
  }
  return Array.from(map.values());
}
