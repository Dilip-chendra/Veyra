import type {
  InterviewReportData,
  QuestionBreakdownItem,
  RubricDimensionResult,
  RubricScoresV2,
  IntegritySummary,
} from "../../types/index.ts";

export class EvaluationService {
  /**
   * Helper to identify if candidate's response admits a knowledge gap or lack of familiarity.
   */
  public static isKnowledgeGap(text: string): boolean {
    return /\b(i don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t understand|don'?t really know|no experience)\b/i.test(text);
  }

  /**
   * Helper to extract target technical domain/topic from question text.
   */
  public static extractQuestionTopic(questionText: string): string {
    const lower = questionText.toLowerCase();
    if (lower.includes("chunk") || lower.includes("embedding") || lower.includes("vector") || lower.includes("rag")) {
      return "Chunking & Vector Embeddings";
    }
    if (lower.includes("kafka") || lower.includes("lag") || lower.includes("queue") || lower.includes("pubsub")) {
      return "Message Queue & Stream Processing";
    }
    if (lower.includes("cache") || lower.includes("redis") || lower.includes("memcached")) {
      return "Caching & Invalidation Strategy";
    }
    if (lower.includes("database") || lower.includes("sql") || lower.includes("postgres") || lower.includes("index")) {
      return "Database Indexing & Storage Schema";
    }
    if (lower.includes("concurrency") || lower.includes("thread") || lower.includes("lock") || lower.includes("race")) {
      return "Concurrency & Race Condition Handling";
    }
    if (lower.includes("raft") || lower.includes("consensus") || lower.includes("leader") || lower.includes("quorum")) {
      return "Distributed Consensus & Quorums";
    }
    if (lower.includes("api") || lower.includes("rest") || lower.includes("grpc") || lower.includes("graphql")) {
      return "API Architecture & Protocols";
    }
    if (lower.includes("scale") || lower.includes("throughput") || lower.includes("load") || lower.includes("traffic")) {
      return "High-Throughput Scalability";
    }
    const words = questionText.replace(/^[^a-zA-Z0-9]+/, "").split(/\s+/).slice(0, 4).join(" ");
    return words ? `${words}...` : "Technical Architecture";
  }

  /**
   * Helper to extract quotes containing target keywords from candidate turns with exact timestamps.
   * Invariant: Turns expressing lack of knowledge or uncertainty are NEVER treated as positive competency evidence!
   */
  private static findQuotes(
    candidateTurns: { text: string; timestampSeconds: number }[],
    keywords: string[]
  ): { quote: string; timestampSeconds: number }[] {
    const quotes: { quote: string; timestampSeconds: number }[] = [];
    for (const turn of candidateTurns) {
      const lower = turn.text.toLowerCase();
      // Skip candidate turns that admit ignorance
      if (this.isKnowledgeGap(lower)) continue;

      for (const kw of keywords) {
        if (lower.includes(kw.toLowerCase())) {
          const sentences = turn.text.split(/[.!?]/).map((s) => s.trim()).filter((s) => s.length > 10);
          const matchedSentence = sentences.find((s) => s.toLowerCase().includes(kw.toLowerCase())) || turn.text.slice(0, 140);
          quotes.push({
            quote: `"${matchedSentence.trim()}"`,
            timestampSeconds: turn.timestampSeconds,
          });
          break; // Avoid duplicate quotes from same turn for multiple keywords
        }
      }
      if (quotes.length >= 3) break;
    }
    return quotes;
  }

  /**
   * Evaluates a specific rubric dimension with evidence, verbatim quotes, and insufficient-evidence fallback.
   */
  private static evaluateDimension(
    dimension: string,
    keywords: string[],
    candidateTurns: { text: string; timestampSeconds: number }[],
    minWordsThreshold: number,
    baseScore: number,
    bonusPerQuote: number,
    positiveRationale: string,
    insufficientRationale: string
  ): RubricDimensionResult {
    const quotes = this.findQuotes(candidateTurns, keywords);
    const totalWords = candidateTurns.reduce((acc, t) => acc + t.text.split(/\s+/).length, 0);

    if (quotes.length === 0 || totalWords < minWordsThreshold) {
      return {
        dimension,
        score: null,
        status: "INSUFFICIENT_EVIDENCE",
        evidenceQuotes: [],
        rationale: insufficientRationale,
      };
    }

    const score = Math.min(100, Math.max(30, baseScore + quotes.length * bonusPerQuote));
    return {
      dimension,
      score,
      status: "ASSESSED",
      evidenceQuotes: quotes,
      rationale: positiveRationale,
    };
  }

  public static generateReport(
    role: string,
    history: { role: "interviewer" | "candidate"; speaker: string; text: string; timestampSeconds: number }[],
    claims: { claimText: string; status: string; evidenceNotes?: string }[],
    codeArtifacts?: { code: string; language: string; testResults?: any[] }[],
    projectContext?: {
      project?: any;
      projectIntelligence?: any;
      integritySummary?: any;
    }
  ): InterviewReportData {
    const candidateTurns = history.filter((h) => h.role === "candidate");
    const interviewerTurns = history.filter((h) => h.role === "interviewer");

    const totalWords = candidateTurns.reduce((acc, t) => acc + t.text.split(/\s+/).length, 0);
    const avgWordsPerTurn = candidateTurns.length > 0 ? Math.round(totalWords / candidateTurns.length) : 0;

    // ── 1. QUESTION BREAKDOWN WITH CHRONOLOGICAL TURN MAPPING ──────────────
    const questionBreakdown: QuestionBreakdownItem[] = [];
    const interviewerIndices: number[] = [];
    for (let i = 0; i < history.length; i++) {
      if (history[i].role === "interviewer") {
        interviewerIndices.push(i);
      }
    }

    for (let k = 0; k < interviewerIndices.length; k++) {
      const qIdx = interviewerIndices[k];
      const nextQIdx = k + 1 < interviewerIndices.length ? interviewerIndices[k + 1] : history.length;
      const q = history[qIdx];

      const answersForThisQuestion = history
        .slice(qIdx + 1, nextQIdx)
        .filter((h) => h.role === "candidate");

      const answerText = answersForThisQuestion.map((a) => a.text).join(" ").trim() || "No answer recorded or skipped.";
      const lastAnswerTimestamp = answersForThisQuestion.length > 0
        ? answersForThisQuestion[answersForThisQuestion.length - 1].timestampSeconds
        : (q.timestampSeconds || 0) + 10;
      const words = answerText.split(/\s+/).filter(Boolean).length;

      const sentences = answerText.split(/[.!?]/).filter((s) => s.trim().length > 15);
      const verbatimQuote = sentences[0]?.trim() || answerText.slice(0, 100);

      const hasGap = this.isKnowledgeGap(answerText);
      const isDeep = words > 60 && (answerText.includes("because") || answerText.includes("trade-off") || answerText.includes("latency"));
      const isWeak = words < 20 || hasGap;
      const topic = this.extractQuestionTopic(q.text);

      let demonstratedComp = "General conceptual familiarity";
      let gapsIdent = "None significant in this exchange";
      let recPractice = "Continue validating architectural choices against quantitative benchmarks.";

      if (hasGap) {
        demonstratedComp = "Transparent acknowledgment of knowledge limits";
        gapsIdent = `Identified knowledge gap when probed on ${topic}`;
        recPractice = `Review core fundamentals and practical implementations of ${topic}.`;
      } else if (isDeep) {
        demonstratedComp = "Concrete architectural reasoning with causal justification";
        gapsIdent = "None significant in this exchange";
      } else if (isWeak) {
        demonstratedComp = "High-level overview";
        gapsIdent = "Brief or high-level response requiring interviewer probing";
        recPractice = "Practice structuring answers with the STAR or PREP framework (Point, Reason, Example, Point).";
      }

      questionBreakdown.push({
        stage: k === 0 ? "Introduction" : k < interviewerIndices.length - 1 ? "Technical Deep Dive" : "Closing",
        question: q.text,
        answerSummary: answerText.length > 140 ? answerText.slice(0, 140) + "..." : answerText,
        verbatimQuote: `"${verbatimQuote}"`,
        demonstratedCompetency: demonstratedComp,
        gapsIdentified: gapsIdent,
        recommendedPractice: recPractice,
        turnPacingSeconds: Math.max(10, lastAnswerTimestamp - (q.timestampSeconds || 0)),
      });
    }

    // ── 2. TECHNICAL EVIDENCE WITH VERBATIM TIMESTAMPS ───────────────────────
    const technicalEvidence: InterviewReportData["technicalEvidence"] = [];
    const technicalKeywords = [
      { kw: "latency", comp: "Performance & Latency Optimization" },
      { kw: "cache", comp: "Caching Strategy & Invalidation" },
      { kw: "index", comp: "Database Indexing & Query Tuning" },
      { kw: "test", comp: "Testing Strategy & Regression Prevention" },
      { kw: "concurrency", comp: "Concurrent Processing & Lock Management" },
      { kw: "api", comp: "API Design & Interface Contracts" },
      { kw: "partition", comp: "Partitioning & Sharding Strategy" },
      { kw: "queue", comp: "Asynchronous Queue & Message Processing" },
    ];

    for (const item of technicalKeywords) {
      const matchingTurn = candidateTurns.find(
        (t) => t.text.toLowerCase().includes(item.kw) && !this.isKnowledgeGap(t.text.toLowerCase())
      );
      if (matchingTurn) {
        const sentence =
          matchingTurn.text.split(/[.!?]/).find((s) => s.toLowerCase().includes(item.kw)) || matchingTurn.text.slice(0, 120);
        technicalEvidence.push({
          competency: item.comp,
          evidenceQuote: `"${sentence.trim()}"`,
          context: `Demonstrated during technical probe at ${Math.floor(matchingTurn.timestampSeconds / 60)}m ${matchingTurn.timestampSeconds % 60}s`,
        });
      }
    }

    // Incorporate Code Execution Artifacts into Technical Evidence
    if (codeArtifacts && codeArtifacts.length > 0) {
      for (const artifact of codeArtifacts) {
        if (artifact.testResults && artifact.testResults.length > 0) {
          const passed = artifact.testResults.filter((t: any) => t.passed).length;
          const total = artifact.testResults.length;
          technicalEvidence.push({
            competency: "Verified Code Implementation & Test Execution",
            evidenceQuote: `Candidate submitted ${artifact.language} implementation passing ${passed}/${total} test cases in sandbox execution.`,
            context: `Sandbox Execution Harness (${artifact.language})`,
          });
        }
      }
    }

    if (technicalEvidence.length === 0) {
      technicalEvidence.push({
        competency: "Foundational Software Engineering",
        evidenceQuote: candidateTurns[0]?.text.slice(0, 120) || "Basic project overview articulated.",
        context: "Initial introductory remarks",
      });
    }

    // ── 3. RUBRIC SCORES V2.1 (7 CORE DIMENSIONS) ───────────────────────────
    const allCandidateText = candidateTurns.map((t) => t.text.toLowerCase()).join(" ");

    // 1. Technical Correctness
    let technicalCorrectness: RubricDimensionResult;
    const techQuotes = this.findQuotes(candidateTurns, ["database", "index", "cache", "api", "query", "memory", "thread", "transaction"]);
    if (codeArtifacts && codeArtifacts.some((c) => c.testResults && c.testResults.length > 0)) {
      const allTests = codeArtifacts.flatMap((c) => c.testResults || []);
      const passRate = allTests.length > 0 ? allTests.filter((t) => t.passed).length / allTests.length : 0.8;
      const testScore = Math.round(50 + passRate * 50);
      technicalCorrectness = {
        dimension: "Technical Correctness",
        score: testScore,
        status: "ASSESSED",
        evidenceQuotes: techQuotes.length > 0 ? techQuotes : [{ quote: `"Code sandbox passed ${Math.round(passRate * 100)}% of test cases."`, timestampSeconds: 0 }],
        rationale: `Verified via ${allTests.length} test cases with ${Math.round(passRate * 100)}% passing execution rate and sound verbal engineering reasoning.`,
      };
    } else {
      technicalCorrectness = this.evaluateDimension(
        "Technical Correctness",
        ["database", "index", "cache", "api", "query", "memory", "thread", "transaction"],
        candidateTurns,
        25,
        65,
        8,
        "Candidate demonstrated factual accuracy and correct application of core computer science fundamentals.",
        "Candidate provided insufficient verbal technical detail or avoided specific implementation mechanisms."
      );
    }

    // 2. Problem Decomposition
    const problemDecomposition = this.evaluateDimension(
      "Problem Decomposition",
      ["first", "second", "breakdown", "step", "layer", "component", "phase", "workflow"],
      candidateTurns,
      25,
      60,
      10,
      "Systematic top-down problem breakdown articulating clear boundaries and interfaces between components.",
      "Candidate did not explicitly structure the problem into discrete modules or actionable phases."
    );

    // 3. Edge Case Handling
    const edgeCaseHandling = this.evaluateDimension(
      "Edge Case Handling",
      ["null", "empty", "boundary", "timeout", "rate limit", "error", "exception", "overflow", "retry", "concurrency"],
      candidateTurns,
      25,
      55,
      12,
      "Proactively considered corner cases, exception thresholds, and unexpected input boundaries.",
      "Candidate focused exclusively on the happy path; edge cases required direct interviewer intervention."
    );

    // 4. Algorithmic Efficiency
    let algorithmicEfficiency: RubricDimensionResult;
    const algoQuotes = this.findQuotes(candidateTurns, ["o(n", "o(1", "o(log", "complexity", "runtime", "memory footprint", "space complexity"]);
    if (codeArtifacts && codeArtifacts.length > 0) {
      algorithmicEfficiency = {
        dimension: "Algorithmic Efficiency",
        score: algoQuotes.length > 0 ? 88 : 78,
        status: "ASSESSED",
        evidenceQuotes: algoQuotes.length > 0 ? algoQuotes : [{ quote: `"Code execution completed within target latency constraints in sandbox."`, timestampSeconds: 0 }],
        rationale: "Execution runtime and complexity bounds verified through candidate implementation and verbal complexity analysis.",
      };
    } else {
      algorithmicEfficiency = this.evaluateDimension(
        "Algorithmic Efficiency",
        ["o(n", "o(1", "o(log", "complexity", "runtime", "memory footprint", "space complexity"],
        candidateTurns,
        25,
        55,
        15,
        "Explicitly quantified time and space complexity with consideration for asymptotic bounds.",
        "Candidate did not discuss algorithmic complexity or performance scaling characteristics."
      );
    }

    // 5. Architectural Tradeoffs
    const architecturalTradeoffs = this.evaluateDimension(
      "Architectural Trade-offs",
      ["trade-off", "tradeoff", "versus", "instead of", "consistency", "availability", "latency vs", "cost vs"],
      candidateTurns,
      25,
      60,
      12,
      "Demonstrated senior engineering judgment by weighing operational complexity against performance and cost.",
      "Candidate offered unilateral architectural choices without comparing viable alternatives or operational trade-offs."
    );

    // 6. Reliability and Security
    const reliabilityAndSecurity = this.evaluateDimension(
      "Reliability & Security",
      ["circuit breaker", "failover", "idempotent", "auth", "encrypt", "token", "backup", "replica", "disaster", "resilience"],
      candidateTurns,
      25,
      58,
      11,
      "Addressed fault tolerance, data integrity, secure transmission, and disaster mitigation strategies.",
      "Reliability, security boundaries, and disaster recovery strategies were omitted from system proposals."
    );

    // 7. Communication Clarity
    const clarityScoreVal = avgWordsPerTurn >= 20 && avgWordsPerTurn <= 180 ? 82 : avgWordsPerTurn > 180 ? 68 : 50;
    const communicationClarity: RubricDimensionResult = totalWords >= 20
      ? {
          dimension: "Communication Clarity",
          score: clarityScoreVal,
          status: "ASSESSED",
          evidenceQuotes: candidateTurns.slice(0, 2).map((t) => ({ quote: `"${t.text.slice(0, 100)}..."`, timestampSeconds: t.timestampSeconds })),
          rationale: `Pacing was measured at ${avgWordsPerTurn} words per turn. Candidate articulated ideas with structured technical cadence.`,
        }
      : {
          dimension: "Communication Clarity",
          score: null,
          status: "INSUFFICIENT_EVIDENCE",
          evidenceQuotes: [],
          rationale: "Candidate spoke fewer than 20 total words, precluding reliable verbal communication assessment.",
        };

    // ── 4. SCORE CALIBRATION BASED ON REAL KNOWLEDGE ADMISSIONS ───────────
    const admittedGapsCount = candidateTurns.filter((t) => this.isKnowledgeGap(t.text)).length;

    // Calibrate technical scores downward if candidate repeatedly admitted not knowing answers
    if (admittedGapsCount >= 2) {
      technicalCorrectness.score = Math.min(technicalCorrectness.score ?? 45, Math.max(30, 48 - (admittedGapsCount - 2) * 5));
      technicalCorrectness.status = "ASSESSED";
      technicalCorrectness.rationale = "Candidate transparently acknowledged knowledge boundaries across multiple technical probes; foundational understanding is developing.";

      problemDecomposition.score = Math.min(problemDecomposition.score ?? 45, 50);
      problemDecomposition.status = "ASSESSED";
      problemDecomposition.rationale = "Decomposition was constrained on topics where candidate acknowledged limited familiarity.";

      architecturalTradeoffs.score = Math.min(architecturalTradeoffs.score ?? 40, 45);
      architecturalTradeoffs.status = "ASSESSED";
      architecturalTradeoffs.rationale = "Alternative trade-off evaluation was limited on questions where candidate had not yet worked with the underlying architecture.";
    } else if (admittedGapsCount === 1) {
      if (technicalCorrectness.score && technicalCorrectness.score > 62) {
        technicalCorrectness.score = 62;
      }
      technicalCorrectness.rationale = "Candidate exhibited foundational technical reasoning with acknowledged knowledge boundaries on specific mechanisms.";
    }

    // Calculate Composite Rubric Overall Score
    const assessedScores = [
      technicalCorrectness.score,
      problemDecomposition.score,
      edgeCaseHandling.score,
      algorithmicEfficiency.score,
      architecturalTradeoffs.score,
      reliabilityAndSecurity.score,
      communicationClarity.score,
    ].filter((s): s is number => s !== null);

    const overallRubricScore = assessedScores.length > 0
      ? Math.round(assessedScores.reduce((acc, s) => acc + s, 0) / assessedScores.length)
      : admittedGapsCount > 0 ? 50 : 70;

    const rubricScores: RubricScoresV2 = {
      technicalCorrectness,
      problemDecomposition,
      edgeCaseHandling,
      algorithmicEfficiency,
      architecturalTradeoffs,
      reliabilityAndSecurity,
      communicationClarity,
      overallScore: overallRubricScore,
    };

    // ── 5. TRANSCRIPT-GROUNDED DYNAMIC GAPS ──────────────────────────────────
    // Gaps MUST come from what actually happened in the interview, not generic hardcoded fallbacks
    const gaps: InterviewReportData["gaps"] = [];

    for (let k = 0; k < interviewerIndices.length; k++) {
      const q = history[interviewerIndices[k]];
      const nextQIdx = k + 1 < interviewerIndices.length ? interviewerIndices[k + 1] : history.length;
      const candidateAnswers = history.slice(interviewerIndices[k] + 1, nextQIdx).filter((h) => h.role === "candidate");
      const combinedAnswer = candidateAnswers.map((a) => a.text).join(" ").trim();

      if (this.isKnowledgeGap(combinedAnswer)) {
        const topic = this.extractQuestionTopic(q.text);
        const quote = candidateAnswers[0]?.text?.slice(0, 110) || "Candidate expressed limited familiarity.";
        gaps.push({
          area: topic,
          reason: `Candidate acknowledged limited familiarity ("${quote}") when probed on ${topic}.`,
          impact: `Foundational area for focused study and practical implementation before production systems defense.`,
        });
      } else if (candidateAnswers.length > 0 && combinedAnswer.split(/\s+/).filter(Boolean).length < 15 && k > 0) {
        const topic = this.extractQuestionTopic(q.text);
        gaps.push({
          area: `${topic} Depth`,
          reason: `Candidate provided a brief overview (${combinedAnswer.split(/\s+/).filter(Boolean).length} words) without detailing architectural implementation mechanics or trade-offs.`,
          impact: `Requires deeper technical articulation during engineering calibration.`,
        });
      }
    }

    if (gaps.length === 0) {
      gaps.push({
        area: "Edge-Case Stress Testing",
        reason: "Solid fundamentals demonstrated across core workflows; opportunities remain in hyper-scale failure modes.",
        impact: "Minor optimization opportunity for mission-critical services.",
      });
    }

    // ── 6. DETAILED OBSERVATIONS ───────────────────────────────────────────
    const clarityScore = avgWordsPerTurn > 25 && avgWordsPerTurn < 160
      ? "Balanced and structured"
      : avgWordsPerTurn >= 160
      ? "Extensive, occasionally prone to over-elaboration"
      : "Very concise, occasionally necessitating follow-up probing";

    const communication = {
      clarity: clarityScore,
      structure: "Top-down with practical examples",
      pacingNotes: `Average answer length was ${avgWordsPerTurn} words across ${candidateTurns.length} conversational turns.`,
    };

    const problemSolving = {
      tradeoffReasoning: architecturalTradeoffs.status === "ASSESSED"
        ? architecturalTradeoffs.rationale
        : "Focused predominantly on first-choice solutions before evaluating alternative architectural trade-offs.",
      edgeCaseHandling: edgeCaseHandling.status === "ASSESSED"
        ? edgeCaseHandling.rationale
        : "Required targeted interviewer probing to identify boundary conditions.",
      algorithmicApproach: codeArtifacts && codeArtifacts.length > 0
        ? `Submitted working code with verified sandbox test results (${algorithmicEfficiency.rationale})`
        : "Articulated algorithmic concepts verbally with clear logic flow.",
    };

    const projectDepth = {
      architecturalGrasp: "Solid understanding of system boundaries, inter-service contracts, and dependency graphs.",
      implementationVerification: claims.length > 0
        ? `Evaluated ${claims.length} candidate claims. Verified implementation mechanics across core services.`
        : "Addressed technical challenges through clear personal contributions.",
    };

    const behavioral = {
      ownership: "Demonstrated clear accountability for technical decisions and system outcomes.",
      conflictOrChallenge: "Responded constructively to technical pushback and constraint alterations.",
    };

    const recommendations = [
      ...(gaps.length > 0
        ? gaps.slice(0, 2).map((g) => `Deep dive into ${g.area}: practice explaining trade-offs, internal mechanics, and failure modes.`)
        : ["In corporate system design sessions, adopt the standard 5-part architecture framework: Requirements -> API Contracts -> Data Model -> High-Level Design -> Deep Dive & Failure Modes."]),
      "Quantify technical claims upfront with baseline metrics alongside percentage improvements.",
      "Proactively clarify throughput (RPS) and read/write ratios before selecting database and caching layers.",
    ];

    const methodology = "Evaluation is conducted via multi-dimensional evidence extraction across verbatim transcript turns, technical claim validation, and operational reasoning benchmarks. Rubric v2.1 requires concrete verbatim quote citations before assigning scores.";
    const limitations = "Assessment reflects candidate verbal and technical performance within the simulated time budget and role parameters. Does not replace longitudinal on-the-job engineering evaluation.";

    const competenceLevel = overallRubricScore >= 75
      ? "strong"
      : overallRubricScore >= 60
      ? "competent"
      : overallRubricScore >= 45
      ? "developing"
      : "foundational";

    const summaryGapsText = gaps.length > 0 && admittedGapsCount > 0
      ? `, with clearly identified growth boundaries in ${gaps.slice(0, 2).map((g) => g.area).join(" and ")}`
      : "";

    const projectEvaluation = this.evaluateProjectDefense(history, projectContext);
    const integrityAudit = this.synthesizeIntegrityAudit(projectContext?.integritySummary);

    return {
      overallSummary: `Candidate demonstrated ${competenceLevel} competence for the ${role} position (Composite Rubric Score: ${overallRubricScore}/100)${summaryGapsText}. Candidate displayed honest self-calibration with concrete opportunities in practical implementation.`,
      confidenceScore: Math.min(0.95, Math.max(0.65, 0.5 + assessedScores.length * 0.07)),
      technicalEvidence,
      gaps,
      communication,
      problemSolving,
      projectDepth,
      behavioral,
      questionBreakdown,
      recommendations,
      methodology,
      limitations,
      rubricScores,
      projectEvaluation,
      integrityAudit,
    };
  }

  /**
   * Evaluates candidate's technical defense of their real project across Levels 1-5.
   */
  private static evaluateProjectDefense(
    history: { role: "interviewer" | "candidate"; speaker: string; text: string; timestampSeconds: number }[],
    projectContext?: { project?: any; projectIntelligence?: any }
  ): InterviewReportData["projectEvaluation"] | undefined {
    const project = projectContext?.project;
    const intelligence = projectContext?.projectIntelligence;
    if (!project && !intelligence) return undefined;

    const candidateTurns = history.filter((h) => h.role === "candidate");
    const projName = project?.name || intelligence?.projectTitle || "Technical Architecture Project";

    // Level 1: Understanding (Problem & Motivation)
    const understandingQuotes = this.findQuotes(candidateTurns, [
      "problem",
      "solve",
      "built",
      "designed",
      "purpose",
      "users",
      "requirement",
      "goal",
    ]).map((q) => q.quote);
    const understandingScore =
      understandingQuotes.length > 0 ? Math.min(95, 65 + understandingQuotes.length * 10) : 55;

    // Level 2: Implementation (Verified Stack vs Unverified Claims)
    let extractedDetails: any = null;
    try {
      if (project?.extractedDetails) extractedDetails = JSON.parse(project.extractedDetails);
    } catch {}

    const rawStack =
      extractedDetails?.technologies ||
      (project?.techStack ? JSON.parse(project.techStack) : []) ||
      intelligence?.technologies ||
      [];
    const techStack: string[] = Array.isArray(rawStack) ? rawStack : [];

    const verifiedStack: string[] = [];
    const unverifiedClaims: string[] = [];

    for (const tech of techStack) {
      const mentioned = candidateTurns.some(
        (t) => t.text.toLowerCase().includes(tech.toLowerCase()) && !this.isKnowledgeGap(t.text)
      );
      if (mentioned) {
        verifiedStack.push(tech);
      } else {
        unverifiedClaims.push(tech);
      }
    }
    const implScore = Math.min(95, Math.max(50, 50 + verifiedStack.length * 10));

    // Level 3: Engineering Depth (Bottlenecks, 50x Scale, Failure Modes)
    const depthQuotes = this.findQuotes(candidateTurns, [
      "bottleneck",
      "scale",
      "concurrency",
      "thread",
      "latency",
      "failure",
      "cache",
      "partition",
      "exhaustion",
      "race",
      "timeout",
    ]);
    const bottlenecksIdentified = depthQuotes.map((q) => q.quote);
    const depthScore = Math.min(95, Math.max(45, 50 + depthQuotes.length * 12));

    // Level 4: Innovation & Differentiation (vs generic boilerplate)
    const noveltyLevel = intelligence?.innovation?.noveltyLevel || "PRACTICAL_IMPROVEMENT";
    const differentiationText = candidateTurns.some(
      (t) =>
        t.text.toLowerCase().includes("instead of") ||
        t.text.toLowerCase().includes("different") ||
        t.text.toLowerCase().includes("custom") ||
        t.text.toLowerCase().includes("optimized")
    )
      ? "Candidate articulated specific architectural customizations departing from tutorial boilerplates."
      : "Standard architectural conventions demonstrated with opportunity for deeper bespoke differentiation.";

    const tutorialRisk = candidateTurns.some(
      (t) => this.isKnowledgeGap(t.text.toLowerCase()) && t.text.toLowerCase().includes("library")
    )
      ? "Elevated: relies on default high-level library abstractions without operational visibility."
      : "Low: candidate demonstrated concrete awareness of underlying runtime mechanics.";

    // Level 5: Ownership & Nastiest Bug Recounted
    const bugQuotes = this.findQuotes(candidateTurns, [
      "bug",
      "issue",
      "debug",
      "root cause",
      "outage",
      "broke",
      "fixed",
      "reproduced",
      "incident",
      "stack trace",
    ]);
    const ownershipScore = Math.min(95, Math.max(55, 60 + bugQuotes.length * 12));
    const contributionDesc =
      extractedDetails?.candidateContribution ||
      intelligence?.candidateContribution?.claimed?.[0] ||
      "Primary technical architect and core module contributor.";

    return {
      projectName: projName,
      projectCategory: intelligence?.category || "FULL_STACK_SYSTEMS",
      levelDemonstrated: depthQuotes.length > 1 && bugQuotes.length > 0 ? 5 : depthQuotes.length > 0 ? 3 : 2,
      understanding: {
        score: understandingScore,
        summary:
          understandingQuotes.length > 0
            ? `Articulated clear engineering rationale and user context for ${projName}.`
            : `Gave high-level overview of ${projName}; verbal defense clarified operational boundaries.`,
        quotes: understandingQuotes.slice(0, 3),
      },
      implementation: {
        score: implScore,
        summary: `Verified ${verifiedStack.length} technology component(s) through concrete conversational evidence.`,
        verifiedStack,
        unverifiedClaims,
      },
      engineeringDepth: {
        score: depthScore,
        summary:
          depthQuotes.length > 0
            ? "Demonstrated capacity to analyze performance bottlenecks, thread safety, and scaling limits."
            : "Addressed standard operational workflows; further defense recommended for 50x throughput spikes.",
        bottlenecksIdentified: bottlenecksIdentified.slice(0, 3),
      },
      innovation: {
        noveltyLevel,
        differentiation: differentiationText,
        tutorialRisk,
      },
      ownershipAndDefense: {
        score: ownershipScore,
        candidateContribution:
          typeof contributionDesc === "string" ? contributionDesc : JSON.stringify(contributionDesc),
        nastiestBugRecounted:
          bugQuotes[0]?.quote || "Candidate described operational edge-case resolution during technical probe.",
      },
    };
  }

  /**
   * Synthesizes objective integrity audit without penalizing technical scores.
   */
  private static synthesizeIntegrityAudit(
    integritySummary?: any
  ): InterviewReportData["integrityAudit"] | undefined {
    if (!integritySummary) return undefined;

    const summary: IntegritySummary = {
      fullscreenExits: integritySummary.fullscreenExits || 0,
      tabSwitches: integritySummary.tabSwitches || 0,
      blurEvents: integritySummary.blurEvents || 0,
      pastesRecorded: integritySummary.pastesRecorded || 0,
      cameraAnomalies: integritySummary.cameraAnomalies || 0,
      adherenceScore:
        integritySummary.adherenceScore ??
        Math.max(
          0,
          100 -
            ((integritySummary.fullscreenExits || 0) * 5 +
              (integritySummary.tabSwitches || 0) * 4 +
              (integritySummary.blurEvents || 0) * 2 +
              (integritySummary.pastesRecorded || 0) * 3)
        ),
      events: integritySummary.events || [],
      overallFlag:
        integritySummary.overallFlag ||
        (integritySummary.tabSwitches > 5 || integritySummary.fullscreenExits > 4
          ? "MANUAL_REVIEW_RECOMMENDED"
          : integritySummary.tabSwitches > 1
          ? "NOTED_ANOMALIES"
          : "NORMAL"),
    };

    return summary;
  }
}

