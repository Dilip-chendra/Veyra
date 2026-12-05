/**
 * RubricBuilder — Dynamic Assessment-Specific Competency Rubrics & Fair Score Calculation
 *
 * Implements:
 * - Role & interview-type tailored rubrics (Software Engineering, ML/AI, System Design, Behavioral/HR, Coding)
 * - Conditional coding criterion gating (never penalizes or evaluates coding if no coding task was presented)
 * - Standardized 0-5 competency rating scale with weights summing strictly to 100%
 * - Fair Score = Sum(rating / 5 * weight) with minimum coverage guard (never inflates incomplete assessments)
 */

export type RubricCategory =
  | "SOFTWARE_ENGINEERING"
  | "ML_AI"
  | "SYSTEM_DESIGN"
  | "BEHAVIORAL"
  | "CODING";

export interface RubricCriterion {
  id: string;
  name: string;
  weight: number; // Percentage points summing to 100 across active rubric
  description: string;
  requiresCodingTask?: boolean;
  requiresSystemDesign?: boolean;
}

export interface EvaluatedCompetencyV4 {
  id: string;
  name: string;
  status:
    | "ASSESSED"
    | "NOT_ASSESSED"
    | "SKIPPED"
    | "INSUFFICIENT_EVIDENCE"
    | "CAPTURE_FAILED"
    | "NOT_DEMONSTRATED";
  rating: number | null; // 0..5 integer or half-step, or null when NOT_ASSESSED
  scoreOutOf100: number | null; // (rating / 5) * 100, or null when NOT_ASSESSED
  weight: number;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  supportingQuestions: string[];
  evidence: Array<{
    questionId: string;
    responseId: string;
    quote: string;
    timestampSeconds?: number;
  }>;
  reasoning: string;
  knowledgeGaps: string[];
  recommendations: string[];
}

const SOFTWARE_ENGINEERING_CRITERIA: Omit<RubricCriterion, "weight">[] = [
  { id: "programming_fundamentals", name: "Programming Fundamentals & Code Quality", description: "Language fluency, clean abstractions, error handling, and idiomatic practices." },
  { id: "problem_solving_algorithms", name: "Problem Solving & Algorithmic Reasoning", description: "Decomposition, data structures selection, algorithmic complexity, and boundary cases.", requiresCodingTask: false },
  { id: "api_and_database_design", name: "API Design & Database Knowledge", description: "Contract design, SQL/NoSQL modeling, indexing, transactions, and consistency." },
  { id: "debugging_and_testing", name: "Debugging, Error Handling & Testing", description: "Root-cause isolation, resilience, observability, unit/integration testing." },
  { id: "scalability_architecture", name: "Scalability & Architecture Trade-Offs", description: "Latency vs throughput vs cost trade-offs, caching, queues, and fault tolerance." },
  { id: "technical_communication", name: "Communication of Technical Decisions", description: "Clarity explaining reasoning, assumptions, and operational trade-offs." },
];

const ML_AI_CRITERIA: Omit<RubricCriterion, "weight">[] = [
  { id: "ml_math_fundamentals", name: "Mathematics, Statistics & ML Fundamentals", description: "Loss functions, bias-variance, generalization, feature engineering, and optimization." },
  { id: "model_selection_evaluation", name: "Model Selection, Preprocessing & Evaluation", description: "Choosing appropriate models, validation splits, calibration, and offline/online metrics." },
  { id: "deep_learning_nlp", name: "Deep Learning, Neural Networks & NLP", description: "Transformers, attention, embeddings, tokenization, fine-tuning vs prompting." },
  { id: "llm_rag_architecture", name: "LLM Architecture & Retrieval-Augmented Generation", description: "Chunking, vector retrieval, reranking, grounding, and hallucination mitigation." },
  { id: "inference_deployment_monitoring", name: "Inference Optimization, Deployment & Monitoring", description: "Quantization, KV caching, latency/throughput serving, drift detection, and eval loops." },
];

const SYSTEM_DESIGN_CRITERIA: Omit<RubricCriterion, "weight">[] = [
  { id: "requirements_estimation", name: "Requirement Clarification & Workload Estimation", description: "Functional/non-functional scope, QPS, storage, bandwidth, and SLA targets." },
  { id: "architecture_data_modeling", name: "Architecture Selection & Data Modelling", description: "Service boundaries, API contracts, schemas, partitioning, and replication." },
  { id: "scalability_caching_db", name: "Scalability, Caching & Database Trade-Offs", description: "Read/write paths, cache invalidation, sharding, indexing, and CAP trade-offs." },
  { id: "fault_tolerance_reliability", name: "Reliability & Fault Tolerance", description: "Retries, circuit breakers, dead-letter queues, multi-zone failover, and graceful degradation." },
  { id: "security_cost_optimization", name: "Security & Cost Optimization", description: "AuthZ/authN boundaries, rate limiting, PII protection, and unit economics." },
];

const BEHAVIORAL_CRITERIA: Omit<RubricCriterion, "weight">[] = [
  { id: "communication_specificity", name: "Communication & Specificity of Examples", description: "Structured storytelling (STAR) with concrete personal actions rather than vague generalities." },
  { id: "ownership_accountability", name: "Ownership & Accountability", description: "Taking direct responsibility for outcomes, post-mortems, and follow-through." },
  { id: "decision_making_problem_solving", name: "Decision-Making & Problem-Solving", description: "Weighing stakeholder constraints, ambiguity navigation, and pragmatic trade-offs." },
  { id: "conflict_self_awareness", name: "Conflict Resolution, Self-Awareness & Relevant Experience", description: "Constructive disagreement, empathy, learning from mistakes, and role fit." },
];

const CODING_CRITERIA: Omit<RubricCriterion, "weight">[] = [
  { id: "coding_correctness", name: "Correctness & Functional Completeness", description: "Passing execution test cases and solving core problem requirements accurately." },
  { id: "algorithm_efficiency", name: "Algorithm Selection, Efficiency & Complexity", description: "Optimal time/space asymptotic bounds and scalable data structures." },
  { id: "code_quality_edge_cases", name: "Code Quality, Edge Cases & Testing", description: "Readable modular code handling empty/null/overflow boundaries cleanly." },
  { id: "implementation_explanation", name: "Explanation of Implementation", description: "Clear verbal/written walkthrough of code logic and debugging trade-offs." },
];

export class RubricBuilder {
  public static resolveCategory(params: {
    role: string;
    interviewType?: string | null;
    hasCodingTask?: boolean;
    hasWhiteboardTask?: boolean;
  }): RubricCategory {
    const roleLower = (params.role || "").toLowerCase();
    const typeLower = (params.interviewType || "").toLowerCase();

    if (typeLower.includes("behavior") || typeLower === "hr") {
      return "BEHAVIORAL";
    }
    if (typeLower.includes("system_design") || typeLower.includes("whiteboard")) {
      return "SYSTEM_DESIGN";
    }
    if (typeLower === "coding" || (params.hasCodingTask && roleLower.includes("coding"))) {
      return "CODING";
    }
    if (
      /\b(ml|machine learning|ai engineer|genai|llm|data scientist|deep learning|nlp|ai agent)\b/i.test(
        roleLower
      )
    ) {
      return "ML_AI";
    }
    return "SOFTWARE_ENGINEERING";
  }

  /**
   * Builds normalized integer-weighted criteria summing strictly to 100%.
   */
  public static buildRubric(params: {
    role: string;
    interviewType?: string | null;
    hasCodingTask?: boolean;
    hasWhiteboardTask?: boolean;
  }): { category: RubricCategory; criteria: RubricCriterion[] } {
    const category = this.resolveCategory(params);

    let rawList: Omit<RubricCriterion, "weight">[];
    switch (category) {
      case "ML_AI":
        rawList = [...ML_AI_CRITERIA];
        if (params.hasCodingTask) {
          rawList.push({
            id: "coding_implementation",
            name: "Coding Implementation & Correctness",
            description: "Correctness, algorithmic complexity, and edge cases on executed code.",
            requiresCodingTask: true,
          });
        }
        break;
      case "SYSTEM_DESIGN":
        rawList = [...SYSTEM_DESIGN_CRITERIA];
        break;
      case "BEHAVIORAL":
        rawList = [...BEHAVIORAL_CRITERIA];
        break;
      case "CODING":
        rawList = [...CODING_CRITERIA];
        break;
      case "SOFTWARE_ENGINEERING":
      default:
        rawList = [...SOFTWARE_ENGINEERING_CRITERIA];
        if (params.hasCodingTask) {
          rawList.push({
            id: "coding_execution",
            name: "Coding Correctness & Execution Efficiency",
            description: "Code correctness, test case pass rate, edge cases, and asymptotic complexity.",
            requiresCodingTask: true,
          });
        }
        break;
    }

    // Assign clean integer weights summing exactly to 100
    const count = rawList.length;
    const baseWeight = Math.floor(100 / count);
    const remainder = 100 - baseWeight * count;

    const criteria: RubricCriterion[] = rawList.map((item, idx) => ({
      ...item,
      weight: baseWeight + (idx < remainder ? 1 : 0),
    }));

    return { category, criteria };
  }

  /**
   * Fair mathematical aggregation from validated 0-5 competency ratings:
   *   Final Score = Sum(rating / 5 * weight) across applicable criteria
   * Returns null if assessed coverage is below minimum reliability threshold (< 50% or < 2 assessed criteria),
   * or if introduction-only / no technical assessment completed.
   * Unanswered asked questions / failed criteria have rating = 0 and STAY in the denominator (do NOT normalize skipped away!).
   */
  public static computeFairScore(params: {
    competencies: EvaluatedCompetencyV4[];
    minCoveragePct?: number;
    minAssessedCount?: number;
  }): {
    overallScore: number | null;
    assessedWeightPct: number;
    askedWeightPct: number;
    assessedCount: number;
    skippedOrFailedCount: number;
    insufficientCoverage: boolean;
    scoreConfidence: "HIGH" | "MEDIUM" | "LOW";
  } {
    const minCoverage = params.minCoveragePct ?? 50;
    const minCount = params.minAssessedCount ?? 2;

    const totalWeight = params.competencies.reduce((s, c) => s + c.weight, 0) || 100;

    // Criteria that entered assessment either through demonstrated evidence OR asked/failed/skipped
    const assessed = params.competencies.filter(
      (c) => c.status === "ASSESSED" && c.rating !== null
    );
    const failedOrSkipped = params.competencies.filter(
      (c) =>
        (c.status === "SKIPPED" || c.status === "NOT_DEMONSTRATED") &&
        (c.rating === 0 || c.rating === null)
    );

    const assessedWeight = assessed.reduce((s, c) => s + c.weight, 0);
    const failedOrSkippedWeight = failedOrSkipped.reduce((s, c) => s + c.weight, 0);

    const assessedWeightPct = Math.round((assessedWeight / totalWeight) * 100);
    const askedWeightPct = Math.round(((assessedWeight + failedOrSkippedWeight) / totalWeight) * 100);

    // If too little of the rubric was actually assessed, NEVER artificially normalize to 100!
    if (assessed.length < minCount || assessedWeightPct < minCoverage) {
      return {
        overallScore: null,
        assessedWeightPct,
        askedWeightPct,
        assessedCount: assessed.length,
        skippedOrFailedCount: failedOrSkipped.length,
        insufficientCoverage: true,
        scoreConfidence: "LOW",
      };
    }

    // Denominator is assessed + failed/skipped (criteria for which questions WERE asked).
    // Never divide by unasked criteria (which remain NOT_ASSESSED), and never inflate partial interviews!
    const denominatorWeight = assessedWeight + failedOrSkippedWeight;
    const earnedPoints = assessed.reduce((sum, c) => {
      const clampedRating = Math.max(0, Math.min(5, Number(c.rating)));
      return sum + (clampedRating / 5) * c.weight;
    }, 0);

    const rawPercentage =
      denominatorWeight > 0 ? Math.round((earnedPoints / denominatorWeight) * 100) : null;

    const scoreConfidence: "HIGH" | "MEDIUM" | "LOW" =
      assessedWeightPct >= 80 && assessed.length >= 4
        ? "HIGH"
        : assessedWeightPct >= 60
        ? "MEDIUM"
        : "LOW";

    return {
      overallScore: rawPercentage !== null ? Math.max(0, Math.min(100, rawPercentage)) : null,
      assessedWeightPct,
      askedWeightPct,
      assessedCount: assessed.length,
      skippedOrFailedCount: failedOrSkipped.length,
      insufficientCoverage: false,
      scoreConfidence,
    };
  }
}
