import type { GitHubAnalysis, ExtractedProject, ProjectIntelligence } from "../../types/index.ts";

export type DefenseDifficultyLevel = 1 | 2 | 3 | 4 | 5;

export interface ProjectDefenseItem {
  id: string;
  level: DefenseDifficultyLevel;
  levelName:
    | "LEVEL 1 — PROJECT UNDERSTANDING"
    | "LEVEL 2 — TECHNICAL IMPLEMENTATION"
    | "LEVEL 3 — ENGINEERING DEPTH"
    | "LEVEL 4 — INNOVATION"
    | "LEVEL 5 — OWNERSHIP AND DEFENCE";
  topic:
    | "project_understanding"
    | "technical_implementation"
    | "engineering_depth"
    | "innovation_differentiation"
    | "ownership_and_defense"
    | "missing_info_probe";
  question: string;
  reason: string;
  expectedEvidence: string[];
  targetedFileOrConcept: string;
}

export class ProjectDefenseService {
  /**
   * Generates a progressive 5-level, repo-grounded Project Defense plan from real GitHub analysis,
   * extracted resume projects, and ProjectIntelligence.
   * Grounding invariant: If details are missing, it asks to verify missing info rather than assuming it!
   */
  public static generateDefensePlan(
    projectName: string,
    analysis?: GitHubAnalysis | null,
    techStack: string[] = [],
    projectIntelligence?: ProjectIntelligence | null,
    extractedProject?: ExtractedProject | null
  ): ProjectDefenseItem[] {
    const items: ProjectDefenseItem[] = [];
    const frameworks = analysis?.detectedFrameworks || extractedProject?.technologies || techStack;
    const lang = analysis?.primaryLanguage || "TypeScript";
    const isML =
      analysis?.projectCategory === "MACHINE_LEARNING" ||
      frameworks.some((f) => /torch|tensorflow|scikit|xgboost|learning|model/i.test(f)) ||
      /fraud|credit card|detection|classification|prediction|nlp|vision/i.test(projectName);

    // ─────────────────────────────────────────────────────────────────────────────
    // LEVEL 1 — PROJECT UNDERSTANDING
    // ─────────────────────────────────────────────────────────────────────────────
    const problemSummary = projectIntelligence?.problemStatement || extractedProject?.problemStatement;
    items.push({
      id: "defense_lvl1_understanding",
      level: 1,
      levelName: "LEVEL 1 — PROJECT UNDERSTANDING",
      topic: "project_understanding",
      question: problemSummary
        ? `Walk me through ${projectName}. What real-world problem motivated you to build it, and what was your specific individual role on the project?`
        : `Let's dive into ${projectName}. Could you describe the core problem this project addresses, why you decided to build it, and what your exact role was?`,
      reason: "Establish the genuine problem context, motivation, and isolate the candidate's initial ownership scope.",
      expectedEvidence: [
        "Clear articulation of the business or technical problem",
        "Understanding of user or system requirements",
        "Clear boundary of candidate's individual role vs team",
      ],
      targetedFileOrConcept: "System motivation and problem statement",
    });

    // ─────────────────────────────────────────────────────────────────────────────
    // LEVEL 2 — TECHNICAL IMPLEMENTATION & ALGORITHMS
    // ─────────────────────────────────────────────────────────────────────────────
    if (isML) {
      const mlModels = analysis?.mlEvidence?.models || extractedProject?.algorithms || [];
      if (mlModels.length > 0) {
        items.push({
          id: "defense_lvl2_ml_implementation",
          level: 2,
          levelName: "LEVEL 2 — TECHNICAL IMPLEMENTATION",
          topic: "technical_implementation",
          question: `In ${projectName}, you selected ${mlModels.join(" and ")}. What specific feature engineering and preprocessing steps did you apply before training, and how did you split and validate your data?`,
          reason: "Verify real hands-on implementation details and prevent data leakage.",
          expectedEvidence: [
            "Data preprocessing and feature scaling methodology",
            "Handling of missing values or categorical encodings",
            "Train/validation/test split isolation without leakage",
          ],
          targetedFileOrConcept: mlModels.join(", "),
        });
      } else {
        // Grounding Rule: If algorithms were not established in resume, DO NOT assume them!
        items.push({
          id: "defense_lvl2_ml_unverified_probe",
          level: 2,
          levelName: "LEVEL 2 — TECHNICAL IMPLEMENTATION",
          topic: "missing_info_probe",
          question: `For ${projectName}, which specific machine learning algorithms did you evaluate during experimentation, and what technical criteria led you to choose your final model architecture?`,
          reason: "Probe unverified algorithm choices without hallucinating methods like Random Forest or SMOTE.",
          expectedEvidence: [
            "Factual explanation of evaluated models",
            "Clear technical justification for model selection",
            "Understanding of algorithmic trade-offs",
          ],
          targetedFileOrConcept: "Algorithm and Model Selection",
        });
      }
    } else {
      const primaryFramework = frameworks[0] || (lang === "Python" ? "FastAPI" : "Express");
      items.push({
        id: "defense_lvl2_web_implementation",
        level: 2,
        levelName: "LEVEL 2 — TECHNICAL IMPLEMENTATION",
        topic: "technical_implementation",
        question: `In your ${primaryFramework} architecture, walk me through how you decoupled business logic from data access and external network dependencies. Where does this boundary live in your code?`,
        reason: "Confirm structural familiarity with architectural modularity and dependency decoupling.",
        expectedEvidence: [
          "Layered architecture (controllers, services, repositories)",
          "Clean interface boundaries",
          "Separation of concerns",
        ],
        targetedFileOrConcept: primaryFramework,
      });
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // LEVEL 3 — ENGINEERING DEPTH & FAILURE MODES
    // ─────────────────────────────────────────────────────────────────────────────
    const persistenceTarget = frameworks.find((f) => /postgres|mongo|prisma|redis|mysql|sql/i.test(f)) || "your database or cache layer";
    items.push({
      id: "defense_lvl3_engineering_depth",
      level: 3,
      levelName: "LEVEL 3 — ENGINEERING DEPTH",
      topic: "engineering_depth",
      question: `What happens if ${persistenceTarget} experiences a sudden connection timeout or thread pool exhaustion under heavy traffic? How does ${projectName} degrade or recover gracefully without dropping critical state?`,
      reason: "Probe resilience, circuit breaking, idempotency, and operational disaster recovery.",
      expectedEvidence: [
        "Circuit breakers, backoff retry mechanisms, or fallback caches",
        "Connection pool tuning and timeout bounds",
        "Transaction isolation and graceful error reporting",
      ],
      targetedFileOrConcept: persistenceTarget,
    });

    items.push({
      id: "defense_lvl3_concurrency_scale",
      level: 3,
      levelName: "LEVEL 3 — ENGINEERING DEPTH",
      topic: "engineering_depth",
      question: `If traffic or throughput to ${projectName} increased 50-fold tomorrow, where would the system break first, and what concrete architectural changes would you implement to sustain that load?`,
      reason: "Test architectural intuition, bottleneck identification, and capacity scaling.",
      expectedEvidence: [
        "Accurate bottleneck identification (I/O, CPU, lock contention, memory)",
        "Horizontal scaling, sharding, or asynchronous worker pipelines",
        "Caching and partition strategies",
      ],
      targetedFileOrConcept: "High-concurrency bottlenecks",
    });

    // ─────────────────────────────────────────────────────────────────────────────
    // LEVEL 4 — INNOVATION & DIFFERENTIATION
    // ─────────────────────────────────────────────────────────────────────────────
    items.push({
      id: "defense_lvl4_innovation",
      level: 4,
      levelName: "LEVEL 4 — INNOVATION",
      topic: "innovation_differentiation",
      question: `Many developers build similar solutions using standard boilerplate or tutorial templates. What was technically innovative, unconventional, or genuinely challenging about your implementation of ${projectName}?`,
      reason: "Differentiate genuine original problem-solving from standard CRUD scaffolding or off-the-shelf tutorials.",
      expectedEvidence: [
        "Concrete technical challenges overcome",
        "Novel architectural or algorithmic decisions",
        "Measurable performance or efficiency gains backed by evidence",
      ],
      targetedFileOrConcept: "Technical differentiation & innovation",
    });

    // ─────────────────────────────────────────────────────────────────────────────
    // LEVEL 5 — OWNERSHIP AND DEFENCE
    // ─────────────────────────────────────────────────────────────────────────────
    items.push({
      id: "defense_lvl5_ownership_and_bug",
      level: 5,
      levelName: "LEVEL 5 — OWNERSHIP AND DEFENCE",
      topic: "ownership_and_defense",
      question: `Which specific component or subsystem of ${projectName} did you personally implement completely from scratch, and what was the single nastiest bug or edge case you had to debug and solve?`,
      reason: "Verify personal hands-on ownership and evaluate debugging rigor with root cause analysis.",
      expectedEvidence: [
        "Unambiguous personal ownership boundary",
        "Detailed debugging narrative (root cause, symptoms, fix)",
        "Lessons learned and defensive design improvements",
      ],
      targetedFileOrConcept: "Personal ownership and hardest bug",
    });

    items.push({
      id: "defense_lvl5_retrospective",
      level: 5,
      levelName: "LEVEL 5 — OWNERSHIP AND DEFENCE",
      topic: "ownership_and_defense",
      question: `Knowing what you know now after running ${projectName}, what architectural decisions would you change if you were to redesign the system today?`,
      reason: "Evaluate engineering maturity, reflective self-calibration, and forward-looking system design.",
      expectedEvidence: [
        "Honest acknowledgment of architectural limitations",
        "Concrete evolutionary design proposal",
        "Maturity in weighing simplicity against future scalability",
      ],
      targetedFileOrConcept: "Architectural evolution & lessons learned",
    });

    return items;
  }
}
