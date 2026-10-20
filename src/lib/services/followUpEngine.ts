import type { TurnEvaluation, InterviewDifficulty, InterviewerStyle } from "../../types/index.ts";

export type FollowUpCategory =
  | "CLARIFICATION"
  | "DEPTH"
  | "WHY"
  | "TRADE_OFF"
  | "EVIDENCE"
  | "FAILURE"
  | "SCALE"
  | "OWNERSHIP"
  | "ALTERNATIVE"
  | "DEBUGGING";

export interface GeneratedFollowUp {
  followUpQuestion: string;
  objective: string;
  category: FollowUpCategory;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  followUpReason: string;
  expectedEvidence: string[];
  isChallenging: boolean;
}

export class FollowUpEngine {
  public static evaluateAnswer(
    question: string,
    answer: string,
    history: { question: string; answer: string }[] = []
  ): TurnEvaluation {
    const trimmed = answer.trim();
    const wordCount = trimmed.split(/\s+/).length;
    const lower = trimmed.toLowerCase();

    // Detect candidate asking for clarification
    const clarificationDetected =
      /^(before I answer|could you clarify|are we assuming|what is the (scale|throughput|latency)|is this (read|write) heavy|do we need to support)/i.test(trimmed) ||
      (trimmed.includes("?") && wordCount < 30);

    // Detect candidate proposing an alternative design
    const alternativeDesignArgued =
      /instead of|i would (actually )?(choose|recommend|opt for|prefer)|trade-off|alternative|i disagree with/i.test(trimmed);

    // Claims detected
    const claimsDetected: string[] = [];
    const claimMatches = trimmed.match(/(?:built|implemented|reduced|scaled|deployed|architected|used)\s+[^.!?]{10,80}/gi);
    if (claimMatches) {
      claimsDetected.push(...claimMatches.map(c => c.trim()).slice(0, 3));
    }

    // Depth assessment
    let depth: TurnEvaluation["depth"] = "adequate";
    if (wordCount < 18 && !clarificationDetected) {
      depth = "shallow";
    } else if (
      (wordCount > 60 || (wordCount > 20 && lower.includes("because") && (lower.includes("guarantee") || lower.includes("minimize") || lower.includes("trade-off") || lower.includes("partition")))) &&
      (lower.includes("because") || lower.includes("trade-off") || lower.includes("specifically"))
    ) {
      depth = "deep";
    } else if (wordCount > 180 && lower.includes("for example") && lower.includes("limitation")) {
      depth = "exceptional";
    }

    // Correctness assessment
    let correctness: TurnEvaluation["correctness"] = "mostly_correct";
    if (clarificationDetected || alternativeDesignArgued) {
      correctness = "technically_arguable";
    } else if (depth === "shallow" && !lower.includes("depends")) {
      correctness = "incomplete";
    } else if (depth === "deep" || depth === "exceptional") {
      correctness = "clearly_correct";
    }

    // Evidence extracted
    const evidenceExtracted: string[] = [];
    if (lower.includes("latency") || lower.includes("ms") || lower.includes("seconds")) {
      evidenceExtracted.push("Demonstrated latency awareness");
    }
    if (lower.includes("cache") || lower.includes("redis") || lower.includes("memcached")) {
      evidenceExtracted.push("Applied caching layer strategy");
    }
    if (lower.includes("index") || lower.includes("b-tree") || lower.includes("partition")) {
      evidenceExtracted.push("Database indexing and storage mechanics");
    }
    if (lower.includes("test") || lower.includes("mock") || lower.includes("benchmark")) {
      evidenceExtracted.push("Verification & testing methodology");
    }

    // Unresolved gaps
    const unresolvedGaps: string[] = [];
    if (!lower.includes("failure") && !lower.includes("error") && !lower.includes("fallback") && wordCount > 40) {
      unresolvedGaps.push("Failure modes & disaster recovery unaddressed");
    }
    if (!lower.includes("metric") && !lower.includes("monitor") && !lower.includes("alert") && wordCount > 50) {
      unresolvedGaps.push("Observability and evaluation criteria not specified");
    }

    return {
      correctness,
      depth,
      clarificationDetected,
      alternativeDesignArgued,
      claimsDetected,
      evidenceExtracted,
      unresolvedGaps,
    };
  }

  /**
   * Generates a context-aware follow-up question selecting from the 10 specialized categories.
   */
  public static generateFollowUp(
    question: string,
    answer: string,
    evaluation: TurnEvaluation,
    difficulty: InterviewDifficulty = "ADAPTIVE",
    style: InterviewerStyle = "PROFESSIONAL",
    priorClaims: string[] = [],
    history: Array<{ question?: string; answer?: string; text?: string; role?: string }> = []
  ): GeneratedFollowUp {
    const trimmed = answer.trim();
    const lower = trimmed.toLowerCase();

    // 0. Candidate openly admitted a knowledge gap or unfamiliarity
    const isKnowledgeGap = /\b(i don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t understand|don'?t really know|no experience)\b/i.test(trimmed);

    if (isKnowledgeGap) {
      const wasAskedBefore = history.some(h => {
        const itemText = (h.question || h.text || "").toLowerCase();
        const currentQ = question.toLowerCase();
        return (
          (itemText.includes("chunk") || itemText.includes("embedding") || itemText.includes("rag")) &&
          (currentQ.includes("chunk") || currentQ.includes("embedding") || currentQ.includes("rag"))
        );
      });

      if (wasAskedBefore || history.length >= 2) {
        return {
          followUpQuestion:
            "Understood, and I appreciate your transparency. Let's pivot to your data architecture: how did you organize your primary database tables, and how did you approach indexing for your main read queries?",
          objective: "pivot_to_database_and_indexing",
          category: "ALTERNATIVE",
          difficulty: "EASY",
          followUpReason: "Candidate transparently acknowledged knowledge gap; adapting and pivoting to data modeling",
          expectedEvidence: ["Data modeling", "Primary/foreign keys", "Query patterns"],
          isChallenging: false,
        };
      }

      return {
        followUpQuestion:
          "No worries at all — let's break it down to first principles. At a high level, how do you think about breaking up large texts so that a search algorithm can retrieve the most relevant sections?",
        objective: "scaffold_high_level_concept",
        category: "CLARIFICATION",
        difficulty: "EASY",
        followUpReason: "Candidate expressed unfamiliarity; adapting difficulty down to introductory principles",
        expectedEvidence: ["Basic document segmentation", "Relevance intuition"],
        isChallenging: false,
      };
    }

    // 1. Candidate asked a legitimate clarification
    if (evaluation.clarificationDetected) {
      return {
        followUpQuestion:
          "Good question to clarify. Assume a write-heavy workload with approximately 50,000 requests per second at peak, with p99 latency target under 50 milliseconds. With those constraints, how does that shape your architectural choice?",
        objective: "clarification_response_and_constraint_handling",
        category: "CLARIFICATION",
        difficulty: "MEDIUM",
        followUpReason: "Candidate correctly asked for architectural constraints before answering",
        expectedEvidence: ["Constraint acknowledgment", "Targeted architecture", "Throughput estimation"],
        isChallenging: false,
      };
    }

    // 2. Candidate proposed an alternative design or challenged interviewer assumption
    if (evaluation.alternativeDesignArgued) {
      return {
        followUpQuestion:
          "Fair point — challenging standard assumptions is sound engineering. Walk me through the specific trade-offs: what makes your proposed approach preferable here, and under what conditions does it break down?",
        objective: "evaluate_tradeoff_defense",
        category: "TRADE_OFF",
        difficulty: "HARD",
        followUpReason: "Candidate argued an alternative design; testing technical depth and boundary conditions",
        expectedEvidence: ["Trade-off analysis", "Failure threshold", "Cost vs complexity"],
        isChallenging: true,
      };
    }

    const adaptiveDifficulty = difficulty === "ADAPTIVE"
      ? (evaluation.depth === "deep" || evaluation.depth === "exceptional" ? "HARD" : "MEDIUM")
      : (difficulty as "EASY" | "MEDIUM" | "HARD");

    const alreadyAsked = (phrase: string) =>
      question.toLowerCase().includes(phrase.toLowerCase()) ||
      history.some((h) => (h.question || h.text || "").toLowerCase().includes(phrase.toLowerCase()));

    // 3. Category: EVIDENCE / WHY — Candidate mentioned RAG, Embeddings, or Vector Retrieval
    if ((lower.includes("rag") || lower.includes("retrieval") || lower.includes("embedding")) && !alreadyAsked("retrieval quality")) {
      return {
        followUpQuestion:
          "In your retrieval pipeline, how do you measure retrieval quality? What embedding model did you evaluate, and how do you prevent hallucinations or stale chunk contamination?",
        objective: "test_rag_evaluation_and_chunking",
        category: "EVIDENCE",
        difficulty: adaptiveDifficulty,
        followUpReason: "Candidate discussed RAG retrieval; probing evaluation and failure prevention",
        expectedEvidence: ["Hit rate / MRR metrics", "Chunking strategy", "Reranking"],
        isChallenging: adaptiveDifficulty === "HARD",
      };
    }

    // 4. Category: TRADE_OFF / FAILURE — Candidate introduced Redis or Caching
    if ((lower.includes("redis") || lower.includes("cache")) && !alreadyAsked("cache stampede")) {
      return {
        followUpQuestion:
          "When relying on Redis as a cache, how do you mitigate cache stampede (thundering herd) and ensure data consistency during database updates?",
        objective: "test_caching_concurrency_and_invalidation",
        category: "TRADE_OFF",
        difficulty: adaptiveDifficulty,
        followUpReason: "Candidate introduced caching layer; testing concurrency and invalidation",
        expectedEvidence: ["Mutual exclusion locks / probabilistic early expiration", "Write-through vs Cache-aside consistency"],
        isChallenging: adaptiveDifficulty === "HARD",
      };
    }

    // 5. Category: FAILURE / DEBUGGING — Candidate utilized Event Queue / Kafka
    if ((lower.includes("kafka") || lower.includes("queue") || lower.includes("event")) && !alreadyAsked("idempotent processing")) {
      return {
        followUpQuestion:
          "With an asynchronous event queue, how do you guarantee idempotent processing and handle poison pill messages that repeatedly fail consumer processing?",
        objective: "test_event_driven_resilience",
        category: "FAILURE",
        difficulty: adaptiveDifficulty,
        followUpReason: "Candidate utilized event queue; probing idempotency and dead-letter queue mechanics",
        expectedEvidence: ["Idempotency keys", "Dead letter queue (DLQ)", "At-least-once delivery handling"],
        isChallenging: adaptiveDifficulty === "HARD",
      };
    }

    // 6. Category: DEPTH — Candidate gave a shallow or high-level answer
    if (evaluation.depth === "shallow") {
      const detail = extractSpecificDetail(trimmed) || extractCoreTopic(trimmed);
      return {
        followUpQuestion: `You touched on ${detail}, but let's go a layer deeper. Walk me through the exact implementation mechanics: what happens under the hood when that executes?`,
        objective: "probe_implementation_depth",
        category: "DEPTH",
        difficulty: "MEDIUM",
        followUpReason: "Candidate provided high-level overview without concrete implementation mechanics",
        expectedEvidence: ["Low-level mechanics", "Data flow", "Error handling"],
        isChallenging: true,
      };
    }

    // 7. Category: SCALE — Deep / Exceptional performance requires stress-testing
    if (evaluation.depth === "deep" || evaluation.depth === "exceptional") {
      const topic = extractCoreTopic(trimmed);
      return {
        followUpQuestion: `Strong explanation. Now let's stress-test that: suppose your ${topic} scales by 10x overnight and your primary database region suffers a complete network partition. How does your system respond, and what specific degradation or fallback behavior does the user see?`,
        objective: "stress_test_extreme_scale_and_partition",
        category: "SCALE",
        difficulty: "HARD",
        followUpReason: "Candidate demonstrated solid baseline competency; introducing advanced distributed failure scenario",
        expectedEvidence: ["CAP theorem trade-offs", "Failover automation", "Graceful degradation"],
        isChallenging: true,
      };
    }

    // 8. Category: DEBUGGING / FAILURE — Default adaptive inquiry
    const topic = extractCoreTopic(trimmed);
    const specificDetail = extractSpecificDetail(trimmed);

    return {
      followUpQuestion: specificDetail
        ? `You mentioned ${specificDetail} — what failure modes have you encountered with that in production, and how did your monitoring detect them before users were impacted?`
        : `What were the most significant production failure modes you observed with ${topic}, and how did your alerting or tracing identify them before they escalated?`,
      objective: "probe_production_resilience",
      category: "DEBUGGING",
      difficulty: "MEDIUM",
      followUpReason: "Testing production operational readiness and observability based on candidate's specific answer",
      expectedEvidence: ["Monitoring metrics", "Alert thresholds", "Post-mortem insight"],
      isChallenging: false,
    };
  }
}

/**
 * Extracts the dominant technical topic from a candidate answer for contextual follow-up
 */
function extractCoreTopic(answer: string): string {
  const lower = answer.toLowerCase();
  const topics: [RegExp, string][] = [
    [/microservice|service mesh|istio|envoy/i, "microservices architecture"],
    [/kubernetes|k8s|helm|pod|deployment/i, "Kubernetes cluster"],
    [/docker|container|image|registry/i, "containerized deployment"],
    [/database|postgres|mysql|sql|mongo/i, "database layer"],
    [/api|rest|graphql|grpc|endpoint/i, "API layer"],
    [/auth|oauth|jwt|session|token/i, "authentication system"],
    [/ci\/?cd|pipeline|jenkins|github action|deploy/i, "deployment pipeline"],
    [/machine learning|ml|model|inference|training/i, "ML inference pipeline"],
    [/search|elastic|solr|opensearch/i, "search infrastructure"],
    [/message|pubsub|sns|sqs|rabbitmq/i, "message queue"],
    [/storage|s3|blob|gcs|file/i, "storage layer"],
    [/frontend|react|next|angular|vue/i, "frontend application"],
  ];

  for (const [pattern, label] of topics) {
    if (pattern.test(lower)) return label;
  }

  // Extract the first noun-like phrase from the answer as fallback
  const words = answer.trim().split(/\s+/).slice(0, 8).join(" ");
  return `the approach you described (${words}...)`;
}

/**
 * Extracts a specific detail the candidate mentioned (tech name, metric, method name)
 */
function extractSpecificDetail(answer: string): string | null {
  // Extract technology names, metrics, or specific methods mentioned
  const techMatch = answer.match(/\b(Redis|Kafka|Postgres|MySQL|MongoDB|DynamoDB|Cassandra|Elasticsearch|Nginx|HAProxy|gRPC|GraphQL|Terraform|Pulumi|Prometheus|Grafana|Datadog|PagerDuty|Sentry|OpenTelemetry|RabbitMQ|Celery|Airflow|dbt|Spark|Flink|Hadoop)\b/i);
  if (techMatch) return techMatch[1];

  // Extract metric patterns like "99th percentile", "50ms latency", "10k RPS"
  const metricMatch = answer.match(/\b(\d+(?:\.\d+)?(?:ms|s|%|k|M|GB|TB|RPS|QPS|TPS|rpm))\b/);
  if (metricMatch) return `the ${metricMatch[1]} metric you cited`;

  return null;
}
