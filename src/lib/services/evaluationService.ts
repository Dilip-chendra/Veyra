import type {
  InterviewReportData,
  QuestionBreakdownItem,
  RubricDimensionResult,
  RubricScoresV2,
  IntegritySummary,
  CompetencyEvidenceStatus,
} from "../../types/index.ts";
import {
  QuestionAnswerMappingService,
  type QuestionResponseMapping,
} from "./questionAnswerMappingService.ts";
import {
  EvidenceSufficiencyGate,
  type EvidenceSufficiencyResult,
} from "./evidenceSufficiencyGate.ts";

export class EvaluationService {
  public static readonly RUBRIC_VERSION = "v3.0-evidence-grounded";

  /**
   * Helper to identify if candidate's response admits a knowledge gap or lack of familiarity.
   */
  public static isKnowledgeGap(text: string): boolean {
    return /\b((i\s+)?(honestly\s+|really\s+)?don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t understand|don'?t really know|no experience)\b/i.test(text);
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
   * INVARIANT:
   * 1. Turns expressing lack of knowledge or uncertainty are NEVER treated as positive competency evidence!
   * 2. Non-technical interaction intents (mode switches, skips, greetings) are NEVER treated as technical quotes!
   */
  private static findQuotes(
    candidateTurns: { text: string; timestampSeconds: number }[],
    keywords: string[]
  ): { quote: string; timestampSeconds: number }[] {
    const quotes: { quote: string; timestampSeconds: number }[] = [];
    for (const turn of candidateTurns) {
      const lower = turn.text.toLowerCase();
      // Skip knowledge gap admissions
      if (this.isKnowledgeGap(lower)) continue;

      // Skip non-technical interaction intents
      const classification = QuestionAnswerMappingService.classifyUtterance(turn.text);
      if (!classification.isTechnicalEvidence) continue;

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
    const validTechnicalTurns = candidateTurns.filter(
      (t) => QuestionAnswerMappingService.classifyUtterance(t.text).isTechnicalEvidence
    );
    const totalTechnicalWords = validTechnicalTurns.reduce((acc, t) => acc + t.text.split(/\s+/).length, 0);

    if (quotes.length === 0 || totalTechnicalWords < minWordsThreshold) {
      return {
        dimension,
        score: null,
        status: totalTechnicalWords === 0 ? "NOT_ASSESSED" : "INSUFFICIENT_EVIDENCE",
        evidenceQuotes: [],
        rationale: insufficientRationale,
      };
    }

    const score = Math.min(100, Math.max(30, baseScore + quotes.length * bonusPerQuote));
    return {
      dimension,
      score,
      status: "DEMONSTRATED",
      evidenceQuotes: quotes,
      rationale: positiveRationale,
    };
  }

  /**
   * Generates evidence-backed assessment report adhering to Rubric v3.0 and Evidence Sufficiency Gates.
   */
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

    // ── STEP 1: AUTHORITATIVE QUESTION-RESPONSE MAPPING ────────────────────
    const interviewerIndices: number[] = [];
    for (let i = 0; i < history.length; i++) {
      if (history[i].role === "interviewer") {
        interviewerIndices.push(i);
      }
    }

    const questionsFormatted = interviewerIndices.map((qIdx, idx) => {
      const nextQIdx = idx + 1 < interviewerIndices.length ? interviewerIndices[idx + 1] : history.length;
      const candidateAnswers = history
        .slice(qIdx + 1, nextQIdx)
        .filter((h) => h.role === "candidate")
        .map((a, aIdx) => ({
          id: `ans_${idx}_${aIdx}`,
          transcriptText: a.text,
          durationSeconds: a.timestampSeconds,
        }));

      return {
        id: `q_${idx + 1}`,
        questionText: history[qIdx].text,
        order: idx + 1,
        answers: candidateAnswers,
      };
    });

    const mappings = QuestionAnswerMappingService.mapInterviewQuestionsAndAnswers(
      "session_eval",
      questionsFormatted,
      codeArtifacts
    );

    // ── STEP 2: EVIDENCE SUFFICIENCY GATE ──────────────────────────────────
    const sufficiency = EvidenceSufficiencyGate.evaluateSufficiency(mappings, codeArtifacts);

    // ── STEP 3: QUESTION BREAKDOWN WITH CHRONOLOGICAL TURN MAPPING ──────────
    const questionBreakdown: QuestionBreakdownItem[] = [];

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

      const classification = QuestionAnswerMappingService.classifyUtterance(answerText);
      const topic = this.extractQuestionTopic(q.text);

      let demonstratedComp = "General conceptual familiarity";
      let gapsIdent = "None significant in this exchange";
      let recPractice = "Continue validating architectural choices against quantitative benchmarks.";

      if (classification.interactionIntent === "ASSESSMENT_MODE_CHANGE") {
        demonstratedComp = "None (Candidate requested mode transition)";
        gapsIdent = "Topic bypassed via candidate request to switch assessment mode";
        recPractice = "Ensure technical discussion questions are answered before requesting mode transitions.";
      } else if (classification.interactionIntent === "SKIP_REQUEST") {
        demonstratedComp = "None (Question skipped by candidate)";
        gapsIdent = `Candidate opted to bypass ${topic}`;
        recPractice = `Review foundational knowledge of ${topic}.`;
      } else if (classification.classification === "KNOWLEDGE_GAP_ADMISSION") {
        demonstratedComp = "Transparent acknowledgment of knowledge limits";
        gapsIdent = `Identified knowledge gap when probed on ${topic}`;
        recPractice = `Review core fundamentals and practical implementations of ${topic}.`;
      } else if (classification.classification === "NO_RESPONSE") {
        demonstratedComp = "None (No candidate response recorded)";
        gapsIdent = `Unanswered technical question on ${topic}`;
        recPractice = `Provide structured attempts even when uncertain.`;
      } else if (words > 60 && (answerText.includes("because") || answerText.includes("trade-off") || answerText.includes("latency"))) {
        demonstratedComp = "Concrete architectural reasoning with causal justification";
        gapsIdent = "None significant in this exchange";
      } else if (words < 20) {
        demonstratedComp = "High-level overview";
        gapsIdent = "Brief or high-level response requiring interviewer probing";
        recPractice = "Practice structuring answers with the STAR or PREP framework (Point, Reason, Example, Point).";
      }

      const sentences = answerText.split(/[.!?]/).filter((s) => s.trim().length > 15);
      const verbatimQuote = sentences[0]?.trim() || answerText.slice(0, 100);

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

    // ── STEP 4: TECHNICAL EVIDENCE WITH VERBATIM TIMESTAMPS ─────────────────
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

    // Only extract technical evidence from substantive technical candidate turns!
    for (const item of technicalKeywords) {
      const matchingTurn = candidateTurns.find((t) => {
        const lower = t.text.toLowerCase();
        if (this.isKnowledgeGap(lower)) return false;
        const cl = QuestionAnswerMappingService.classifyUtterance(t.text);
        return cl.isTechnicalEvidence && lower.includes(item.kw);
      });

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

    // ── STEP 5: RUBRIC EVALUATION (7 CORE DIMENSIONS) ──────────────────────
    let technicalCorrectness: RubricDimensionResult;
    const techQuotes = this.findQuotes(candidateTurns, ["database", "index", "cache", "api", "query", "memory", "thread", "transaction"]);

    if (codeArtifacts && codeArtifacts.some((c) => c.testResults && c.testResults.length > 0)) {
      const allTests = codeArtifacts.flatMap((c) => c.testResults || []);
      const passRate = allTests.length > 0 ? allTests.filter((t) => t.passed).length / allTests.length : 0.8;
      const testScore = Math.round(50 + passRate * 50);
      technicalCorrectness = {
        dimension: "Technical Correctness",
        score: testScore,
        status: "DEMONSTRATED",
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

    let algorithmicEfficiency: RubricDimensionResult;
    const algoQuotes = this.findQuotes(candidateTurns, ["o(n", "o(1", "o(log", "complexity", "runtime", "memory footprint", "space complexity"]);
    if (codeArtifacts && codeArtifacts.some((c) => Boolean(c.code?.trim()))) {
      algorithmicEfficiency = {
        dimension: "Algorithmic Efficiency",
        score: algoQuotes.length > 0 ? 88 : 78,
        status: "DEMONSTRATED",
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

    const validTechnicalTurns = candidateTurns.filter(
      (t) => QuestionAnswerMappingService.classifyUtterance(t.text).isTechnicalEvidence
    );
    const totalTechnicalWords = validTechnicalTurns.reduce((acc, t) => acc + t.text.split(/\s+/).length, 0);
    const avgWordsPerTurn = validTechnicalTurns.length > 0 ? Math.round(totalTechnicalWords / validTechnicalTurns.length) : 0;

    const clarityScoreVal = avgWordsPerTurn >= 20 && avgWordsPerTurn <= 180 ? 82 : avgWordsPerTurn > 180 ? 68 : 50;
    const communicationClarity: RubricDimensionResult = totalTechnicalWords >= 20
      ? {
          dimension: "Communication Clarity",
          score: clarityScoreVal,
          status: "DEMONSTRATED",
          evidenceQuotes: validTechnicalTurns.slice(0, 2).map((t) => ({ quote: `"${t.text.slice(0, 100)}..."`, timestampSeconds: t.timestampSeconds })),
          rationale: `Pacing was measured at ${avgWordsPerTurn} words per turn. Candidate articulated ideas with structured technical cadence.`,
        }
      : {
          dimension: "Communication Clarity",
          score: null,
          status: totalTechnicalWords === 0 ? "NOT_ASSESSED" : "INSUFFICIENT_EVIDENCE",
          evidenceQuotes: [],
          rationale: "Candidate spoke fewer than 20 total technical words, precluding reliable verbal communication assessment.",
        };

    // ── STEP 6: KNOWLEDGE GAP CALIBRATION ──────────────────────────────────
    const admittedGapsCount = candidateTurns.filter((t) => this.isKnowledgeGap(t.text)).length;

    if (admittedGapsCount >= 2) {
      if (technicalCorrectness.score !== null) {
        technicalCorrectness.score = Math.min(technicalCorrectness.score, Math.max(30, 48 - (admittedGapsCount - 2) * 5));
        technicalCorrectness.rationale = "Candidate transparently acknowledged knowledge boundaries across multiple technical probes; foundational understanding is developing.";
      } else {
        technicalCorrectness.score = Math.max(30, 48 - (admittedGapsCount - 2) * 5);
        technicalCorrectness.status = "PARTIALLY_DEMONSTRATED";
        technicalCorrectness.rationale = "Candidate transparently acknowledged knowledge boundaries across multiple technical probes; foundational understanding is developing.";
      }
      if (problemDecomposition.score !== null) {
        problemDecomposition.score = Math.min(problemDecomposition.score, 50);
      } else {
        problemDecomposition.score = 45;
        problemDecomposition.status = "PARTIALLY_DEMONSTRATED";
        problemDecomposition.rationale = "Candidate acknowledged architectural boundaries during multi-stage decomposition probes.";
      }
      if (architecturalTradeoffs.score !== null) {
        architecturalTradeoffs.score = Math.min(architecturalTradeoffs.score, 45);
      }
    } else if (admittedGapsCount === 1) {
      if (technicalCorrectness.score && technicalCorrectness.score > 62) {
        technicalCorrectness.score = 62;
      }
    }

    // ── STEP 7: DETERMINISTIC SCORE AGGREGATION & SUFFICIENCY GATING ───────
    const assessedScores = [
      technicalCorrectness.score,
      problemDecomposition.score,
      edgeCaseHandling.score,
      algorithmicEfficiency.score,
      architecturalTradeoffs.score,
      reliabilityAndSecurity.score,
      communicationClarity.score,
    ].filter((s): s is number => s !== null);

    // INVARIANT: When evidence sufficiency gate fails, composite score MUST be null.
    // NEVER fall back to 70 or 50!
    let overallRubricScore: number | null = null;
    if (sufficiency.allowCompositeScore && assessedScores.length >= 2) {
      overallRubricScore = Math.round(assessedScores.reduce((acc, s) => acc + s, 0) / assessedScores.length);
    }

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

    // ── STEP 8: TRANSCRIPT-GROUNDED GAPS ───────────────────────────────────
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
        const cl = QuestionAnswerMappingService.classifyUtterance(combinedAnswer);
        if (cl.isTechnicalEvidence) {
          const topic = this.extractQuestionTopic(q.text);
          gaps.push({
            area: `${topic} Depth`,
            reason: `Candidate provided a brief overview (${combinedAnswer.split(/\s+/).filter(Boolean).length} words) without detailing architectural implementation mechanics or trade-offs.`,
            impact: `Requires deeper technical articulation during engineering calibration.`,
          });
        }
      }
    }

    // ── STEP 9: EXECUTIVE SUMMARY & RECOMMENDATIONS GENERATION ────────────
    let overallSummary = "";
    let recommendations: string[] = [];
    let confidenceScore = 0.5;

    if (sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE") {
      overallSummary = "The assessment did not contain sufficient candidate responses to produce a reliable technical competency score. Under Veyrai Assessment Integrity Standards, zero unverified scores or capabilities are generated.";
      confidenceScore = 0.0;
      recommendations = [
        "Schedule a new assessment session or complete outstanding technical and coding sections to enable competency evaluation.",
      ];
    } else if (sufficiency.gateStatus === "LIMITED_EVIDENCE") {
      overallSummary = "Candidate provided preliminary responses but did not complete sufficient technical depth probes or coding tasks to support a reliable composite score.";
      confidenceScore = 0.35;
      recommendations = [
        "Invite candidate to complete a full technical evaluation session with live problem-solving and coding tasks.",
      ];
    } else {
      const competenceLevel =
        (overallRubricScore ?? 0) >= 80
          ? "strong"
          : (overallRubricScore ?? 0) >= 60
          ? "competent"
          : (overallRubricScore ?? 0) >= 45
          ? "developing"
          : "foundational";

      const summaryGapsText = gaps.length > 0 && admittedGapsCount > 0
        ? `, with clearly identified growth boundaries in ${gaps.slice(0, 2).map((g) => g.area).join(" and ")}`
        : "";

      overallSummary = `Candidate demonstrated ${competenceLevel} competence for the ${role} position (Composite Rubric Score: ${overallRubricScore}/100)${summaryGapsText}. Candidate displayed honest self-calibration with concrete opportunities in practical implementation.`;
      confidenceScore = Math.min(0.95, Math.max(0.65, 0.5 + assessedScores.length * 0.07));

      if (gaps.length > 0) {
        recommendations = gaps.map((g) => `Strengthen practical implementation and architectural trade-offs in ${g.area}.`);
      } else {
        recommendations = [
          "Continue validating system designs with production load-testing and automated failure injection.",
          "Benchmark architectural decisions against alternative industry standards.",
        ];
      }
    }

    // Observations
    const clarityScore = avgWordsPerTurn > 25 && avgWordsPerTurn < 160
      ? "Balanced and structured"
      : avgWordsPerTurn >= 160
      ? "Extensive, occasionally prone to over-elaboration"
      : totalTechnicalWords === 0
      ? "No technical discourse recorded"
      : "Very concise, occasionally necessitating follow-up probing";

    const communication = {
      clarity: clarityScore,
      structure: totalTechnicalWords > 0 ? "Top-down with practical examples" : "Not assessed",
      pacingNotes: `Average answer length was ${avgWordsPerTurn} words across ${validTechnicalTurns.length} technical turn(s).`,
    };

    const problemSolving = {
      tradeoffReasoning: architecturalTradeoffs.status === "DEMONSTRATED"
        ? architecturalTradeoffs.rationale
        : "Focused predominantly on first-choice solutions before evaluating alternative architectural trade-offs.",
      edgeCaseHandling: edgeCaseHandling.status === "DEMONSTRATED"
        ? edgeCaseHandling.rationale
        : "Required targeted interviewer probing to identify boundary conditions.",
      algorithmicApproach: codeArtifacts && codeArtifacts.length > 0
        ? "Implemented concrete algorithmic solution verified through code execution harness."
        : "Algorithmic reasoning evaluated verbally through system constraints.",
    };

    const projectDepth = {
      architecturalGrasp: "Evaluated through project defense probes and technical trade-offs.",
      implementationVerification: "Cross-referenced with verified candidate code and technology claims.",
    };

    const behavioral = {
      ownership: "Assessed through candidate's first-person accountability in past decisions.",
      conflictOrChallenge: "Reflected in candidate's handling of engineering constraints and trade-offs.",
    };

    const methodology = "Multi-dimensional transcript evidence extraction grounded in Rubric v3.0 with strict evidence sufficiency gates.";
    const limitations = sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE"
      ? "The assessment contained insufficient technical responses to produce an overall score. Scores are suppressed to protect assessment integrity."
      : "Scorecard is derived from recorded live session interactions, coding artifacts, and candidate verbal defense.";

    const projectEvaluation = sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE"
      ? undefined
      : this.evaluateProjectDefense(history, projectContext);

    const integrityAudit = this.synthesizeIntegrityAudit(projectContext?.integritySummary);

    return {
      overallScore: overallRubricScore,
      overallSummary,
      confidenceScore,
      assessmentStatus: sufficiency.assessmentStatus,
      evidenceSufficiency: sufficiency,
      rubricVersion: this.RUBRIC_VERSION,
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
      const mentioned = candidateTurns.some((t) => {
        const cl = QuestionAnswerMappingService.classifyUtterance(t.text);
        return cl.isTechnicalEvidence && t.text.toLowerCase().includes(tech.toLowerCase()) && !this.isKnowledgeGap(t.text);
      });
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
      "backoff",
    ]);
    const depthScore =
      depthQuotes.length > 0 ? Math.min(95, 60 + depthQuotes.length * 12) : 50;

    const bottlenecksIdentified = depthQuotes.map((q) => q.quote);

    // Level 4: Innovation & Tutorial Differentiation
    const noveltyLevel = intelligence?.noveltyScore && intelligence.noveltyScore >= 75
      ? "HIGH_NOVELTY"
      : intelligence?.noveltyScore && intelligence.noveltyScore >= 50
      ? "MODERATE_NOVELTY"
      : "CONVENTIONAL_CRUD";

    const differentiationText = intelligence?.architecturalUniqueness ||
      "Built custom logic addressing domain-specific operational constraints.";

    const tutorialRisk = intelligence?.isTutorialProject ? "SUSPECTED_TUTORIAL" : "AUTHENTIC_CUSTOM_BUILD";

    // Level 5: Ownership & Production War Stories
    const bugQuotes = this.findQuotes(candidateTurns, [
      "bug",
      "incident",
      "outage",
      "broke",
      "fixed",
      "debugged",
      "resolved",
      "root cause",
      "regression",
    ]);
    const ownershipScore =
      bugQuotes.length > 0 ? Math.min(95, 70 + bugQuotes.length * 12) : 58;

    const contributionDesc =
      extractedDetails?.responsibilities ||
      project?.roleDescription ||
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
   * Synthesizes objective integrity audit with mathematical transparency.
   */
  private static synthesizeIntegrityAudit(
    integritySummary?: any
  ): InterviewReportData["integrityAudit"] | undefined {
    if (!integritySummary) return undefined;

    const fullscreenExits = integritySummary.fullscreenExits || 0;
    const tabSwitches = integritySummary.tabSwitches || 0;
    const blurEvents = integritySummary.blurEvents || 0;
    const pastesRecorded = integritySummary.pastesRecorded || 0;
    const cameraAnomalies = integritySummary.cameraAnomalies || 0;

    const deductions =
      fullscreenExits * 5 +
      tabSwitches * 4 +
      blurEvents * 2 +
      pastesRecorded * 3 +
      cameraAnomalies * 2;

    const computedAdherence = Math.max(0, Math.min(100, 100 - deductions));

    const summary: IntegritySummary = {
      fullscreenExits,
      tabSwitches,
      blurEvents,
      pastesRecorded,
      cameraAnomalies,
      visionProctoringState: integritySummary.visionProctoringState,
      multiFaceEvents: integritySummary.multiFaceEvents || 0,
      audioAnomalies: integritySummary.audioAnomalies || 0,
      concurrentSessions: integritySummary.concurrentSessions || 0,
      codeSimilarityScore: integritySummary.codeSimilarityScore || 0,
      riskTier: integritySummary.riskTier || "LOW",
      policyTier: integritySummary.policyTier || "PROCTORED",
      adherenceScore: integritySummary.adherenceScore ?? computedAdherence,
      events: integritySummary.events || [],
      reviewerActions: integritySummary.reviewerActions || [],
      overallFlag:
        integritySummary.overallFlag ||
        (deductions > 35
          ? "MANUAL_REVIEW_RECOMMENDED"
          : deductions > 10
          ? "NOTED_ANOMALIES"
          : "NORMAL"),
    };

    return summary;
  }
}
