/**
 * Veyrai Resume Intelligence Engine (Deterministic 6-Dimension ATS & Career Engine)
 *
 * Architectural Policy Guarantees:
 * - Zero silent external LLM calls (Groq/Gemini/OpenRouter never invoked here).
 * - Transparent attribution (`evaluationSource: "DETERMINISTIC_RUBRIC"`).
 * - Honest bullet rewriting: flags missing metrics explicitly (`[ADD VERIFIED METRIC]`)
 *   and NEVER invents fake employer achievements or statistics.
 * - Supports 3 Evaluation Modes:
 *   1. GENERAL
 *   2. TARGET_ROLE (20 curated technical & product role profiles)
 *   3. MULTI_JD (single or multiple pasted Job Descriptions compared side-by-side)
 */

export type ResumeAnalysisMode = "GENERAL" | "TARGET_ROLE" | "MULTI_JD";

export interface TargetRoleProfile {
  key: string;
  title: string;
  category: string;
  requiredSkills: string[];
  bonusSkills: string[];
  recommendedInterviewType: "TECHNICAL" | "CODING" | "SYSTEM_DESIGN" | "BEHAVIORAL";
  keyExpectation: string;
}

export const RESUME_TARGET_ROLES: readonly TargetRoleProfile[] = [
  {
    key: "fullstack",
    title: "Full-Stack Software Engineer",
    category: "Software Engineering",
    requiredSkills: ["typescript", "javascript", "react", "next.js", "node.js", "postgresql", "rest", "git", "docker"],
    bonusSkills: ["redis", "graphql", "aws", "playwright", "ci/cd", "tailwind", "prisma", "cloudflare"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "End-to-end delivery across frontend state, typed APIs, relational data integrity, and deployment.",
  },
  {
    key: "backend",
    title: "Backend Distributed Systems Engineer",
    category: "Software Engineering",
    requiredSkills: ["node.js", "go", "python", "java", "postgresql", "redis", "kafka", "docker", "rest"],
    bonusSkills: ["grpc", "kubernetes", "rabbitmq", "prometheus", "opentelemetry", "terraform", "sharding", "idempotency"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "High-throughput APIs, concurrency safety, database indexing, caching, and fault-tolerant messaging.",
  },
  {
    key: "frontend",
    title: "Frontend & UI Systems Engineer",
    category: "Software Engineering",
    requiredSkills: ["typescript", "javascript", "react", "next.js", "css", "html", "accessibility", "state management"],
    bonusSkills: ["tailwind", "playwright", "web vitals", "webpack", "vite", "testing library", "ssr", "websocket"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Responsive accessible interfaces, Core Web Vitals optimization, and clean state orchestration.",
  },
  {
    key: "devops_sre",
    title: "DevOps & Site Reliability Engineer",
    category: "Infrastructure & Cloud",
    requiredSkills: ["docker", "kubernetes", "terraform", "aws", "linux", "ci/cd", "prometheus", "monitoring"],
    bonusSkills: ["grafana", "ansible", "helm", "slo", "incident", "cloudflare", "nginx", "python"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Infrastructure as code, SLO observability, automated rollbacks, and reliability automation.",
  },
  {
    key: "data_engineer",
    title: "Data & Pipeline Engineer",
    category: "Data & AI",
    requiredSkills: ["python", "sql", "spark", "airflow", "postgresql", "etl", "dbt", "snowflake"],
    bonusSkills: ["kafka", "flink", "bigquery", "parquet", "redshift", "aws", "docker", "data quality"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Fault-tolerant batch & streaming ETL pipelines, warehouse modeling, and SLA lineage.",
  },
  {
    key: "ml_engineer",
    title: "Machine Learning Engineer",
    category: "Data & AI",
    requiredSkills: ["python", "pytorch", "tensorflow", "scikit-learn", "sql", "docker", "mlops", "evaluation"],
    bonusSkills: ["onnx", "fastapi", "kubernetes", "feature store", "xgboost", "distributed training", "ray"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Production model training, reproducible offline evaluation, serving latency, and drift monitoring.",
  },
  {
    key: "ai_engineer",
    title: "Applied AI & Voice Agents Engineer",
    category: "Data & AI",
    requiredSkills: ["python", "typescript", "llm", "rag", "embeddings", "vector", "evaluation", "api"],
    bonusSkills: ["websocket", "stt", "tts", "streaming", "guardrails", "prompt", "structured output", "redis"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Grounded retrieval/agent architectures, latency budgeting, schema enforcement, and safety guardrails.",
  },
  {
    key: "cloud_architect",
    title: "Cloud Solutions Architect",
    category: "Infrastructure & Cloud",
    requiredSkills: ["aws", "gcp", "azure", "terraform", "kubernetes", "networking", "iam", "architecture"],
    bonusSkills: ["multi-region", "finops", "cloudflare", "vpc", "disaster recovery", "zero trust", "serverless"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Multi-region availability, security boundary isolation, cost optimization, and migration roadmaps.",
  },
  {
    key: "security_engineer",
    title: "Application & Cloud Security Engineer",
    category: "Security",
    requiredSkills: ["owasp", "oauth", "jwt", "rbac", "iam", "tls", "penetration", "vulnerability"],
    bonusSkills: ["siem", "zero trust", "kms", "soc2", "csp", "csrf", "xss", "threat modeling"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Authentication integrity, tenant isolation, secure SDLC verification, and cryptographic controls.",
  },
  {
    key: "mobile_engineer",
    title: "Mobile Engineer (iOS / Android / React Native)",
    category: "Software Engineering",
    requiredSkills: ["react native", "swift", "kotlin", "flutter", "typescript", "mobile", "rest", "offline"],
    bonusSkills: ["graphql", "push notifications", "sqlite", "profiling", "app store", "ci/cd", "webrtc"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Smooth 60fps UI threads, offline sync persistence, memory profiling, and release reliability.",
  },
  {
    key: "qa_automation",
    title: "SDET & QA Automation Engineer",
    category: "Quality Engineering",
    requiredSkills: ["playwright", "cypress", "selenium", "typescript", "python", "ci/cd", "api testing", "regression"],
    bonusSkills: ["k6", "jmeter", "contract testing", "docker", "github actions", "accessibility", "fuzzing"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Deterministic end-to-end test harnesses, flake elimination, and automated release gates.",
  },
  {
    key: "systems_cpp_rust",
    title: "Systems Software Engineer (C++ / Rust / Go)",
    category: "Systems",
    requiredSkills: ["c++", "rust", "go", "concurrency", "memory", "linux", "tcp", "profiling"],
    bonusSkills: ["lock-free", "ebpf", "simd", "grpc", "llvm", "asio", "embedded"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Predictable memory safety, zero-copy I/O, lock contention control, and systems benchmarking.",
  },
  {
    key: "platform_engineer",
    title: "Developer Platform Engineer",
    category: "Infrastructure & Cloud",
    requiredSkills: ["kubernetes", "terraform", "go", "typescript", "ci/cd", "docker", "observability", "github actions"],
    bonusSkills: ["backstage", "argocd", "opentelemetry", "service mesh", "helm", "cloudflare workers"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Self-service internal tooling, golden deployment paths, and ephemeral environment automation.",
  },
  {
    key: "data_analyst",
    title: "Product & Business Data Analyst",
    category: "Data & AI",
    requiredSkills: ["sql", "python", "tableau", "power bi", "excel", "a/b testing", "funnel", "metrics"],
    bonusSkills: ["dbt", "snowflake", "pandas", "statistics", "cohort", "looker", "experimentation"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Decision-grade funnel attribution, experiment rigor, and clear executive metric storytelling.",
  },
  {
    key: "product_manager",
    title: "Technical Product Manager",
    category: "Product & Leadership",
    requiredSkills: ["roadmap", "prd", "metrics", "kpi", "experimentation", "stakeholder", "prioritization", "user research"],
    bonusSkills: ["sql", "b2b saas", "pricing", "retention", "activation", "go-to-market", "api"],
    recommendedInterviewType: "BEHAVIORAL",
    keyExpectation: "Outcome-driven prioritization, measurable adoption metrics, and clear engineering trade-off alignment.",
  },
  {
    key: "engineering_manager",
    title: "Engineering Manager",
    category: "Product & Leadership",
    requiredSkills: ["leadership", "mentoring", "architecture", "hiring", "delivery", "roadmap", "incident", "agile"],
    bonusSkills: ["okr", "cross-functional", "cost optimization", "sre", "retention", "performance reviews"],
    recommendedInterviewType: "BEHAVIORAL",
    keyExpectation: "Team velocity, technical bar-raising, incident accountability, and career mentorship outcomes.",
  },
  {
    key: "solutions_architect",
    title: "Enterprise Solutions Architect",
    category: "Infrastructure & Cloud",
    requiredSkills: ["architecture", "api", "cloud", "sso", "security", "integration", "stakeholder", "enterprise"],
    bonusSkills: ["multi-tenant", "saml", "oauth", "aws", "sla", "webhook", "migration"],
    recommendedInterviewType: "SYSTEM_DESIGN",
    keyExpectation: "Enterprise customer discovery, secure integration topology, and executive technical workshops.",
  },
  {
    key: "campus_sde",
    title: "Software Engineer (New Grad / Internship)",
    category: "Early Career",
    requiredSkills: ["data structures", "algorithms", "python", "java", "c++", "javascript", "git", "sql"],
    bonusSkills: ["react", "node.js", "typescript", "docker", "hackathon", "open source", "projects"],
    recommendedInterviewType: "CODING",
    keyExpectation: "Solid CS fundamentals, deployed project ownership, clean coding style, and measurable internship impact.",
  },
  {
    key: "blockchain_web3",
    title: "Protocol & Smart Contract Engineer",
    category: "Systems",
    requiredSkills: ["solidity", "rust", "typescript", "ethereum", "cryptography", "security", "testing", "foundry"],
    bonusSkills: ["zero-knowledge", "evm", "audit", "gas optimization", "slither", "subgraphs"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Invariant testing, reentrancy/overflow defense, gas profiling, and deterministic state guarantees.",
  },
  {
    key: "embedded_iot",
    title: "Embedded & Firmware Engineer",
    category: "Systems",
    requiredSkills: ["c", "c++", "rtos", "spi", "i2c", "uart", "firmware", "debugging"],
    bonusSkills: ["rust", "ble", "mqtt", "oscilloscope", "can", "dma", "bootloader"],
    recommendedInterviewType: "TECHNICAL",
    keyExpectation: "Real-time interrupt determinism, hardware protocol reliability, and low-power memory discipline.",
  },
] as const;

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

export interface ResumeIntelligenceReport {
  overallScore: number;
  gradeLabel: "Executive Ready" | "Strong" | "Competitive" | "Developing" | "Needs Work";
  atsCompatibilityScore: number;
  mode: ResumeAnalysisMode;
  targetRoleKey: string | null;
  targetRoleTitle: string | null;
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
    evaluationModel: "deterministic-ats-rubric-v2";
    rubricVersion: "2026-12-18-v2";
    externalLlmUsed: false;
  };
}

const STOP_WORDS = new Set([
  "and", "the", "with", "for", "that", "this", "from", "will", "have", "your", "team",
  "work", "years", "year", "experience", "strong", "ability", "skills", "using", "across",
  "build", "building", "role", "looking", "candidate", "requirements", "preferred", "plus",
  "including", "knowledge", "understanding", "development", "software", "engineering",
  "solutions", "systems", "design", "good", "must", "should", "into", "more", "than",
]);

function extractKeywordsFromText(text: string): string[] {
  const normalized = (text || "").toLowerCase();
  const knownVocabulary = new Set<string>();
  for (const role of RESUME_TARGET_ROLES) {
    for (const s of role.requiredSkills) knownVocabulary.add(s);
    for (const s of role.bonusSkills) knownVocabulary.add(s);
  }

  const hits: string[] = [];
  for (const term of knownVocabulary) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(?:^|[^a-z0-9+#.])${escaped}(?:$|[^a-z0-9+#.])`, "i").test(normalized)) {
      hits.push(term);
    }
  }

  // Also harvest capitalized / technical tokens from JD text
  const tokens = normalized.match(/[a-z][a-z0-9+#./-]{2,24}/g) || [];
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
  const trimmed = original.replace(/^[-*•]\s*/, "").trim();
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

  const techHint = missingTech ? ` using [ONLY IF TRUE: ${missingTech}]` : "";

  return {
    original: trimmed,
    issue,
    suggestedTemplate: `Engineered and shipped ${cleanedCore}${techHint}, achieving [ADD REAL METRIC: e.g., X% latency reduction / Y req/s throughput / Z hours saved per week] across [TEAM / SYSTEM SCOPE].`,
    placeholdersRequired: [
      "[ADD REAL METRIC: verifiable % or volume]",
      ...(missingTech ? [`Confirm real experience with ${missingTech} before keeping`] : []),
    ],
  };
}

export function analyzeResumeIntelligence(params: {
  sanitizedText: string;
  extractionQuality?: number;
  mode?: ResumeAnalysisMode;
  targetRoleKey?: string | null;
  jdInputs?: Array<{ jobTitle?: string; companyName?: string; jdText: string }>;
}): ResumeIntelligenceReport {
  const text = (params.sanitizedText || "").trim();
  const lower = text.toLowerCase();
  const mode: ResumeAnalysisMode = params.mode || "GENERAL";
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);

  // Guard ultra-short / empty resumes cleanly
  const isVirtuallyEmpty = wordCount < 25;

  const targetProfile =
    RESUME_TARGET_ROLES.find((r) => r.key === params.targetRoleKey) ||
    RESUME_TARGET_ROLES[0];

  const jdList = (params.jdInputs || []).filter((j) => j.jdText && j.jdText.trim().length > 15);

  // Determine keyword benchmark set
  let criticalTerms: string[] = [];
  let bonusTerms: string[] = [];

  if (mode === "MULTI_JD" && jdList.length > 0) {
    const combinedJdKeywords = Array.from(
      new Set(jdList.flatMap((j) => extractKeywordsFromText(`${j.jobTitle || ""} ${j.jdText}`)))
    );
    criticalTerms = combinedJdKeywords.slice(0, 14);
    bonusTerms = combinedJdKeywords.slice(14, 24);
  } else if (mode === "TARGET_ROLE") {
    criticalTerms = [...targetProfile.requiredSkills];
    bonusTerms = [...targetProfile.bonusSkills];
  } else {
    // GENERAL mode blends core engineering & cross-role standards
    criticalTerms = ["typescript", "python", "sql", "git", "api", "testing", "architecture", "docker"];
    bonusTerms = ["react", "node.js", "aws", "kubernetes", "redis", "ci/cd", "monitoring", "security"];
  }

  const hasTerm = (term: string): boolean => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9+#.])${escaped}(?:$|[^a-z0-9+#.])`, "i").test(lower);
  };

  const matchedCritical = criticalTerms.filter(hasTerm);
  const matchedBonus = bonusTerms.filter(hasTerm);
  const matchedKeywords = Array.from(new Set([...matchedCritical, ...matchedBonus]));
  const missingCritical = criticalTerms.filter((t) => !hasTerm(t));
  const missingBonus = bonusTerms.filter((t) => !hasTerm(t));

  // Dimension 1: ATS Structure & Parseability (15%)
  const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text);
  const hasLinks = /https?:\/\/|github\.com|linkedin\.com/i.test(text);
  const sectionHits = ["experience", "project", "skill", "education", "summary"].filter((h) =>
    new RegExp(`\\b${h}s?\\b`, "i").test(text)
  );
  const extQual = params.extractionQuality ?? 85;
  const rawDim1 = isVirtuallyEmpty
    ? 12
    : Math.min(
        98,
        Math.round(
          extQual * 0.42 +
            (hasEmail ? 16 : 0) +
            (hasLinks ? 12 : 0) +
            Math.min(30, sectionHits.length * 7)
        )
      );

  // Dimension 2: Keyword & Skill Alignment (25%)
  const critRatio = criticalTerms.length > 0 ? matchedCritical.length / criticalTerms.length : 0;
  const bonusRatio = bonusTerms.length > 0 ? matchedBonus.length / bonusTerms.length : 0;
  const rawDim2 = isVirtuallyEmpty
    ? 5
    : Math.min(98, Math.round(critRatio * 74 + bonusRatio * 24));

  // Dimension 3: Impact & Quantification (20%)
  const metricMatches =
    text.match(
      /(?:\d+(?:\.\d+)?\s*(?:%|x|k|m|b|ms|s|sec|users|rps|tps|queries|requests|hours|hrs)|[$₹€]\s*\d+)/gi
    ) || [];
  const ownershipHits =
    text.match(/\b(?:architected|engineered|built|designed|reduced|increased|scaled|led|migrated|optimized|automated|launched)\b/gi) || [];
  const rawDim3 = isVirtuallyEmpty
    ? 4
    : Math.min(
        97,
        Math.round(14 + Math.min(48, metricMatches.length * 9) + Math.min(35, ownershipHits.length * 5))
      );

  // Dimension 4: Project & Engineering Depth (20%)
  const systemsSignals = [
    "latency", "throughput", "cache", "index", "transaction", "webhook", "queue",
    "schema", "auth", "pipeline", "test", "ci/cd", "failover", "observability",
    "security", "api", "database", "deployment",
  ].filter((s) => lower.includes(s));
  const rawDim4 = isVirtuallyEmpty
    ? 5
    : Math.min(96, Math.round(12 + Math.min(54, systemsSignals.length * 7) + Math.min(30, matchedKeywords.length * 3)));

  // Dimension 5: Experience & Progression (10%)
  const yearMatches = text.match(/\b(?:20\d{2}|19\d{2})\b/g) || [];
  const seniorityTerms = ["senior", "lead", "staff", "principal", "intern", "engineer", "developer", "architect", "manager", "mentor"].filter((s) =>
    lower.includes(s)
  );
  const rawDim5 = isVirtuallyEmpty
    ? 8
    : Math.min(95, Math.round(16 + Math.min(35, yearMatches.length * 8) + Math.min(44, seniorityTerms.length * 10)));

  // Dimension 6: Clarity & Conciseness (10%)
  const bulletLines = lines
    .filter((l) => /^[-*•▪▫▸‣]/.test(l) || (l.split(/\s+/).length >= 6 && l.length <= 220))
    .map((l) => l.replace(/^[-*•▪▫▸‣]\s*/, "").trim());
  const weakLines = bulletLines.filter(
    (b) =>
      /^(?:worked on|helped with|responsible for|assisted|participated|did )/i.test(b) ||
      (!/\d/.test(b) && b.split(/\s+/).length < 11)
  );
  const weakRatio = bulletLines.length > 0 ? weakLines.length / bulletLines.length : 1;
  const lengthFit =
    wordCount >= 220 && wordCount <= 900 ? 38 : wordCount >= 120 && wordCount <= 1250 ? 26 : 10;
  const rawDim6 = isVirtuallyEmpty
    ? 10
    : Math.min(96, Math.round(lengthFit + Math.max(8, (1 - weakRatio) * 54)));

  // Keyword-stuffing anti-gaming penalty: lots of keywords with almost zero metrics or bullets
  const stuffingPenalty =
    matchedKeywords.length >= 6 && metricMatches.length === 0 && bulletLines.length < 3 ? 16 : 0;

  const dimensionScores: DimensionScoreItem[] = [
    {
      key: "atsStructureAndParseability",
      label: "ATS Structure & Parseability",
      weightPercent: 15,
      score: Math.max(0, rawDim1),
      status: classifyScoreStatus(rawDim1),
      evidence: [
        hasEmail ? "Contact email detected cleanly" : "Missing clear contact email",
        hasLinks ? "Portfolio / GitHub / LinkedIn URL extracted" : "No GitHub/LinkedIn portfolio links found",
        `${sectionHits.length} standard ATS section headers identified (${sectionHits.join(", ") || "none"})`,
      ],
      guidance:
        rawDim1 >= 75
          ? "Standard headings and contact links parse cleanly for Workday/Greenhouse ATS parsers."
          : "Add clear Experience, Projects, Technical Skills, and Education headings without multi-column tables.",
    },
    {
      key: "keywordAndSkillAlignment",
      label: "Keyword & Skill Alignment",
      weightPercent: 25,
      score: Math.max(0, rawDim2),
      status: classifyScoreStatus(rawDim2),
      evidence: [
        `${matchedCritical.length}/${criticalTerms.length} core required skills matched`,
        `${matchedBonus.length}/${bonusTerms.length} supporting / bonus skills matched`,
      ],
      guidance:
        missingCritical.length > 0
          ? `Close core skill gaps honestly via projects or drills: ${missingCritical.slice(0, 5).join(", ")}.`
          : "Strong keyword coverage for the selected benchmark.",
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
          ? "Replace duty-based lines with verifiable latency, reliability, scale, or cost numbers."
          : "Good density of measurable production impact statements.",
    },
    {
      key: "projectAndEngineeringDepth",
      label: "Project & Engineering Depth",
      weightPercent: 20,
      score: Math.max(0, rawDim4 - Math.round(stuffingPenalty * 0.5)),
      status: classifyScoreStatus(rawDim4),
      evidence: [
        `${systemsSignals.length} systems/architecture signals (${systemsSignals.slice(0, 6).join(", ") || "minimal"})`,
      ],
      guidance:
        systemsSignals.length < 5
          ? "Surface database schema decisions, caching, testing, and failure-handling trade-offs."
          : "Demonstrates credible production architecture and systems reasoning.",
    },
    {
      key: "experienceAndProgression",
      label: "Experience & Progression",
      weightPercent: 10,
      score: rawDim5,
      status: classifyScoreStatus(rawDim5),
      evidence: [
        `${yearMatches.length} timeline marker(s) and ${seniorityTerms.length} role progression term(s)`,
      ],
      guidance:
        yearMatches.length < 2
          ? "Ensure reverse-chronological dates (YYYY) and role titles appear clearly."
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
        `${weakLines.length} weak/unquantified bullet(s) flagged for rewrite`,
      ],
      guidance:
        weakLines.length > 0
          ? "Tighten weak bullets into 1–2 line Action + System + Measured Outcome statements."
          : "Concise, high-signal phrasing across bullets.",
    },
  ];

  const weightedSum = dimensionScores.reduce(
    (acc, d) => acc + (d.score * d.weightPercent) / 100,
    0
  );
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

  // Rewrite weak bullets honestly without fabricating numbers
  const weakBulletRewrites = weakLines
    .slice(0, 5)
    .map((b) => buildHonestBulletRewrite(b, missingCritical));

  // Multi-JD side-by-side matrix
  const multiJdComparisons: MultiJdComparisonRow[] = jdList.map((jd, idx) => {
    const jdKw = extractKeywordsFromText(`${jd.jobTitle || ""} ${jd.jdText}`);
    const jdMatched = jdKw.filter(hasTerm);
    const jdMissing = jdKw.filter((k) => !hasTerm(k));
    const ratio = jdKw.length > 0 ? jdMatched.length / jdKw.length : 0;
    const jdScore = isVirtuallyEmpty
      ? 5
      : Math.max(10, Math.min(98, Math.round(ratio * 65 + overallScore * 0.35)));
    return {
      index: idx + 1,
      jobTitle: jd.jobTitle?.trim() || `Target Role #${idx + 1}`,
      companyName: jd.companyName?.trim() || "Target Employer",
      matchScore: jdScore,
      matchedKeywords: jdMatched.slice(0, 12),
      missingKeywords: jdMissing.slice(0, 10),
    };
  });

  // Fit ranking across all 20 target roles
  const recommendedRoles = RESUME_TARGET_ROLES.map((role) => {
    const reqMatches = role.requiredSkills.filter(hasTerm);
    const bonMatches = role.bonusSkills.filter(hasTerm);
    const roleMissing = role.requiredSkills.filter((r) => !hasTerm(r));
    const score = isVirtuallyEmpty
      ? 10
      : Math.min(
          97,
          Math.round(
            (reqMatches.length / role.requiredSkills.length) * 65 +
              (bonMatches.length / Math.max(1, role.bonusSkills.length)) * 15 +
              Math.min(20, metricMatches.length * 4)
          )
        );
    return {
      key: role.key,
      title: role.title,
      fitScore: score,
      recommendedInterviewType: role.recommendedInterviewType,
      missingTopSkills: roleMissing.slice(0, 4),
    };
  })
    .sort((a, b) => b.fitScore - a.fitScore)
    .slice(0, 5);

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
          ? "Verify GitHub repositories have clear README architecture notes."
          : "Add clickable GitHub, LinkedIn, and live portfolio URLs in your resume header.",
        `Run one mock ${targetProfile.recommendedInterviewType} interview for ${targetProfile.title} to pressure-test every project claim.`,
      ],
    },
    days30: {
      horizon: "30_DAYS" as const,
      title: "Days 8–30: Close Critical Role & Architecture Gaps",
      actions: [
        topMissing.length > 0
          ? `Ship a measurable project or production PR demonstrating: ${topMissing.join(", ")}.`
          : `Deepen system-design defense across ${targetProfile.title} scalability and failure modes.`,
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

  return {
    overallScore,
    gradeLabel,
    atsCompatibilityScore: rawDim1,
    mode,
    targetRoleKey: mode === "TARGET_ROLE" ? targetProfile.key : params.targetRoleKey || null,
    targetRoleTitle: mode === "TARGET_ROLE" ? targetProfile.title : recommendedRoles[0]?.title || null,
    dimensionScores,
    matchedKeywords,
    missingKeywords: {
      critical: missingCritical,
      bonus: missingBonus,
    },
    weakBulletRewrites,
    verificationSummary: {
      verifiedClaimsCount: metricMatches.length + ownershipHits.length,
      unquantifiedBulletsCount: weakLines.length,
      skillsDetected: matchedKeywords,
      warnings: [
        ...(isVirtuallyEmpty ? ["Resume text is too short (<25 words) for meaningful evaluation."] : []),
        ...(stuffingPenalty > 0 ? ["High keyword density detected without supporting production metrics."] : []),
        ...(hasEmail ? [] : ["Contact email missing — add a professional email address at top of document."]),
      ],
    },
    multiJdComparisons,
    roadmap,
    recommendedRoles,
    attribution: {
      evaluationSource: "DETERMINISTIC_RUBRIC",
      evaluationProvider: "VeyraiResumeEngine",
      evaluationModel: "deterministic-ats-rubric-v2",
      rubricVersion: "2026-12-18-v2",
      externalLlmUsed: false,
    },
  };
}
