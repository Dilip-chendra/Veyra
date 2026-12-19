import type {
  InterviewReportData,
  QuestionBreakdownItem,
  RubricDimensionResult,
  RubricScoresV2,
  IntegritySummary,
} from "../../types/index.ts";
import {
  QuestionAnswerMappingService,
  type QuestionResponseMapping,
} from "./questionAnswerMappingService.ts";
import { EvidenceSufficiencyGate } from "./evidenceSufficiencyGate.ts";
import {
  RubricBuilder,
  type EvaluatedCompetencyV4,
  type RubricCategory,
} from "../ai/rubricBuilder.ts";
import {
  AIEvaluationOrchestrator,
  EVALUATION_VERSION,
  type ModelExecutorFn,
  type StoredQuestionEvidence,
} from "../ai/aiEvaluationOrchestrator.ts";

export interface EvaluateInterviewAIParams {
  assessmentId: string;
  role: string;
  interviewType?: string | null;
  durationMinutes?: number;
  history: {
    questionId?: string;
    responseId?: string;
    role: "interviewer" | "candidate";
    speaker: string;
    text: string;
    timestampSeconds: number;
  }[];
  claims?: { claimText: string; status: string; evidenceNotes?: string }[];
  codeArtifacts?: { code: string; language: string; testResults?: any[] }[];
  whiteboardState?: { nodes?: any[]; edges?: any[] } | null;
  projectContext?: {
    project?: any;
    projectIntelligence?: any;
    integritySummary?: any;
  };
  executeModelFn?: ModelExecutorFn;
  enableSecondPass?: boolean;
}

export class EvaluationService {
  public static readonly RUBRIC_VERSION = EVALUATION_VERSION;

  public static isKnowledgeGap(text: string): boolean {
    return /\b((i\s+)?(honestly\s+|really\s+)?don'?t know|not sure|no idea|haven'?t (used|worked with|heard of|touched)|not familiar|unfamiliar with|never used|never worked with|don'?t have experience|cannot explain|don'?t understand|don'?t really know|no experience)\b/i.test(
      text
    );
  }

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
   * Builds structured question-answer records cleanly from flat transcript turns.
   */
  private static buildStoredQuestionRecords(
    history: {
      questionId?: string;
      responseId?: string;
      role: "interviewer" | "candidate";
      speaker: string;
      text: string;
      timestampSeconds: number;
    }[]
  ): {
    interviewerIndices: number[];
    questionsFormatted: StoredQuestionEvidence[];
    mappings: QuestionResponseMapping[];
  } {
    const interviewerIndices: number[] = [];
    for (let i = 0; i < history.length; i++) {
      if (history[i].role === "interviewer") {
        interviewerIndices.push(i);
      }
    }

    const questionsFormatted: StoredQuestionEvidence[] = interviewerIndices.map((qIdx, idx) => {
      const nextQIdx = idx + 1 < interviewerIndices.length ? interviewerIndices[idx + 1] : history.length;
      const candidateAnswers = history
        .slice(qIdx + 1, nextQIdx)
        .filter((h) => h.role === "candidate")
        .map((a, aIdx) => ({
          responseId: a.responseId || `resp_${idx + 1}_${aIdx + 1}`,
          transcriptText: a.text,
          durationSeconds: a.timestampSeconds,
        }));

      return {
        questionId: history[qIdx].questionId || `q_${idx + 1}`,
        questionText: history[qIdx].text,
        order: idx + 1,
        answers: candidateAnswers,
      };
    });

    const mappings = QuestionAnswerMappingService.mapInterviewQuestionsAndAnswers(
      "session_eval",
      questionsFormatted.map((q) => ({
        id: q.questionId,
        questionText: q.questionText,
        order: q.order,
        answers: q.answers.map((a) => ({
          id: a.responseId,
          transcriptText: a.transcriptText,
          durationSeconds: a.durationSeconds,
        })),
      }))
    );

    return { interviewerIndices, questionsFormatted, mappings };
  }

  /**
   * Extracts quotes strictly from verified non-intro technical candidate turns.
   */
  private static findQuotes(
    candidateTurnsWithPrompts: { text: string; questionText?: string; timestampSeconds: number }[],
    keywords: string[]
  ): { quote: string; timestampSeconds: number }[] {
    const quotes: { quote: string; timestampSeconds: number }[] = [];
    for (const turn of candidateTurnsWithPrompts) {
      const lower = turn.text.toLowerCase();
      if (this.isKnowledgeGap(lower)) continue;

      const classification = QuestionAnswerMappingService.classifyUtterance(
        turn.text,
        turn.questionText
      );
      if (!classification.isTechnicalEvidence) continue;

      for (const kw of keywords) {
        if (lower.includes(kw.toLowerCase())) {
          const sentences = turn.text
            .split(/[.!?]/)
            .map((s) => s.trim())
            .filter((s) => s.length > 10);
          const matchedSentence =
            sentences.find((s) => s.toLowerCase().includes(kw.toLowerCase())) ||
            turn.text.slice(0, 140);
          quotes.push({
            quote: `"${matchedSentence.trim()}"`,
            timestampSeconds: turn.timestampSeconds,
          });
          break;
        }
      }
      if (quotes.length >= 3) break;
    }
    return quotes;
  }

  private static evaluateDimensionRuleBased(
    dimension: string,
    keywords: string[],
    candidateTurnsWithPrompts: { text: string; questionText?: string; timestampSeconds: number }[],
    minWordsThreshold: number,
    positiveRationale: string,
    insufficientRationale: string
  ): RubricDimensionResult {
    const quotes = this.findQuotes(candidateTurnsWithPrompts, keywords);
    const validTechnicalTurns = candidateTurnsWithPrompts.filter(
      (t) =>
        QuestionAnswerMappingService.classifyUtterance(t.text, t.questionText)
          .isTechnicalEvidence
    );
    const totalTechnicalWords = validTechnicalTurns.reduce(
      (acc, t) => acc + t.text.split(/\s+/).filter(Boolean).length,
      0
    );

    if (quotes.length === 0 || totalTechnicalWords < minWordsThreshold) {
      return {
        dimension,
        score: null,
        status: totalTechnicalWords === 0 ? "NOT_ASSESSED" : "INSUFFICIENT_EVIDENCE",
        evidenceQuotes: [],
        rationale: insufficientRationale,
      };
    }

    const fullCorpus = validTechnicalTurns.map((t) => t.text.toLowerCase()).join(" ");
    const uniqueKeywordHits = keywords.filter((kw) => fullCorpus.includes(kw.toLowerCase())).length;
    const keywordCoverageRatio = keywords.length > 0 ? uniqueKeywordHits / keywords.length : 0.4;
    const quoteScore = Math.min(26, quotes.length * 11);
    const wordScore = Math.min(18, Math.round(totalTechnicalWords / 5));
    const breadthScore = Math.min(16, Math.round(keywordCoverageRatio * 48));
    const computedScore = Math.max(52, Math.min(95, 36 + quoteScore + wordScore + breadthScore));

    return {
      dimension,
      score: computedScore,
      status: "DEMONSTRATED",
      evidenceQuotes: quotes,
      rationale: `${positiveRationale} (${uniqueKeywordHits} verified domain signal(s), ${quotes.length} anchored quote(s)).`,
    };
  }

  /**
   * AI-First Interview Evaluation Pipeline (Primary Engine — Parts 2, 3, 5, 6, 7, 8, 9).
   * Calls reasoning LLMs through AIProviderRouter, enforces verbatim citation verification,
   * triggers second-pass validation on contradictions, and cleanly falls back to
   * labeled rule-based scoring ONLY when all AI providers fail or are unavailable.
   */
  public static async evaluateInterviewWithAI(
    params: EvaluateInterviewAIParams
  ): Promise<InterviewReportData> {
    const { history, codeArtifacts, whiteboardState, projectContext } = params;
    const { questionsFormatted } = this.buildStoredQuestionRecords(history);

    const hasCodingTask = Boolean(
      codeArtifacts && codeArtifacts.some((c) => Boolean(c.code?.trim()))
    );
    const hasWhiteboardTask = Boolean(
      whiteboardState && whiteboardState.nodes && whiteboardState.nodes.length > 0
    );

    const { category, criteria } = RubricBuilder.buildRubric({
      role: params.role,
      interviewType: params.interviewType,
      hasCodingTask,
      hasWhiteboardTask,
    });

    // Check strict mapping & evidence gate first (protects intro-only interviews cleanly)
    const mappings = QuestionAnswerMappingService.mapInterviewQuestionsAndAnswers(
      params.assessmentId,
      questionsFormatted.map((q) => ({
        id: q.questionId,
        questionText: q.questionText,
        order: q.order,
        answers: q.answers.map((a) => ({
          id: a.responseId,
          transcriptText: a.transcriptText,
          durationSeconds: a.durationSeconds,
        })),
      })),
      codeArtifacts
    );

    const sufficiency = EvidenceSufficiencyGate.evaluateSufficiency(
      mappings,
      codeArtifacts,
      { interviewType: params.interviewType }
    );

    // Deterministic Intro-Only / Empty Protection (Part 6 Mandatory Rule)
    if (sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE") {
      const ruleReport = this.generateReport(
        params.role,
        history,
        params.claims || [],
        codeArtifacts,
        projectContext,
        {
          interviewType: params.interviewType,
          durationMinutes: params.durationMinutes,
          isFallback: false,
          rubricCategory: category,
        }
      );

      await AIEvaluationOrchestrator.recordAuditLog({
        assessmentId: params.assessmentId,
        evaluationVersion: EVALUATION_VERSION,
        evaluationSource: "DETERMINISTIC_RUBRIC",
        fallbackActivated: false,
        evaluationProvider: "EvidenceSufficiencyGate",
        evaluationModel: "deterministic-insufficiency-gate",
        evaluationTimestamp: new Date().toISOString(),
        latencyMs: 1,
        rubricCategory: category,
        evaluationStatus: "INCOMPLETE",
        assessmentCoverage: sufficiency.metrics.evidenceCoveragePercentage,
        overallScore: null,
        scoreConfidence: "LOW",
        competencies: (ruleReport.competenciesDetailed || []) as EvaluatedCompetencyV4[],
        strengths: [],
        knowledgeGaps: ruleReport.gaps.map((g) => g.reason),
        recommendations: ruleReport.recommendations,
        limitations: [ruleReport.limitations],
        executiveSummary: ruleReport.overallSummary,
        validationIssues: [],
        secondPassRun: false,
        modelErrors: [],
      }).catch(() => {});

      return ruleReport;
    }

    // Attempt Primary AI Evaluation via AIProviderRouter
    const aiOutcome = await AIEvaluationOrchestrator.runAIEvaluation({
      bundle: {
        assessmentId: params.assessmentId,
        role: params.role,
        interviewType: params.interviewType,
        durationMinutes: params.durationMinutes,
        questions: questionsFormatted,
        codeArtifacts,
        whiteboardState,
        claims: params.claims,
        projectSummary: projectContext?.project?.description || null,
      },
      category,
      criteria,
      executeModelFn: params.executeModelFn,
      enableSecondPass: params.enableSecondPass,
    });

    if (aiOutcome.result) {
      return this.mergeAIResultIntoReportData(aiOutcome.result, params, sufficiency);
    }

    // Part 8: All configured AI models unavailable or failed validation -> Transparent Rule-Based Fallback
    const fallbackReport = this.generateReport(
      params.role,
      history,
      params.claims || [],
      codeArtifacts,
      projectContext,
      {
        interviewType: params.interviewType,
        durationMinutes: params.durationMinutes,
        isFallback: true,
        fallbackReason: aiOutcome.modelErrors.join("; ") || aiOutcome.validationIssues.join("; "),
        rubricCategory: category,
      }
    );

    await AIEvaluationOrchestrator.recordAuditLog({
      assessmentId: params.assessmentId,
      evaluationVersion: EVALUATION_VERSION,
      evaluationSource: "RULE_BASED_FALLBACK",
      fallbackActivated: true,
      fallbackLabel: "Rule-Based Evaluation — AI Evaluation Unavailable",
      evaluationProvider: "RuleBasedFallbackEngine",
      evaluationModel: "Rubric-v4-Deterministic-Fallback",
      evaluationTimestamp: new Date().toISOString(),
      latencyMs: aiOutcome.latencyMs,
      rubricCategory: category,
      evaluationStatus:
        fallbackReport.overallScore === null ? "INSUFFICIENT_EVIDENCE" : "COMPLETED",
      assessmentCoverage: fallbackReport.assessmentCoverage ?? 0,
      overallScore: fallbackReport.overallScore ?? null,
      scoreConfidence: fallbackReport.scoreConfidence || "LOW",
      competencies: (fallbackReport.competenciesDetailed || []) as EvaluatedCompetencyV4[],
      strengths: fallbackReport.strengths || [],
      knowledgeGaps: fallbackReport.gaps.map((g) => g.reason),
      recommendations: fallbackReport.recommendations,
      limitations: [fallbackReport.limitations],
      executiveSummary: fallbackReport.overallSummary,
      validationIssues: aiOutcome.validationIssues,
      secondPassRun: false,
      modelErrors: aiOutcome.modelErrors,
    }).catch(() => {});

    return fallbackReport;
  }

  /**
   * Maps validated AI evaluation output onto the unified InterviewReportData contract
   * preserving rubricScores for backwards UI/PDF compatibility while exposing rich v4 competencies.
   */
  private static mergeAIResultIntoReportData(
    aiRes: NonNullable<Awaited<ReturnType<typeof AIEvaluationOrchestrator.runAIEvaluation>>["result"]>,
    params: EvaluateInterviewAIParams,
    sufficiency: ReturnType<typeof EvidenceSufficiencyGate.evaluateSufficiency>
  ): InterviewReportData {
    const baseline = this.generateReport(
      params.role,
      params.history,
      params.claims || [],
      params.codeArtifacts,
      params.projectContext,
      {
        interviewType: params.interviewType,
        durationMinutes: params.durationMinutes,
        isFallback: false,
        rubricCategory: aiRes.rubricCategory,
      }
    );

    const isIncomplete =
      aiRes.overallScore === null ||
      aiRes.evaluationStatus === "INCOMPLETE" ||
      aiRes.evaluationStatus === "INSUFFICIENT_EVIDENCE";

    const findComp = (pattern: RegExp, fallbackDim: RubricDimensionResult): RubricDimensionResult => {
      const match = aiRes.competencies.find((c) => pattern.test(c.name) || pattern.test(c.id));
      if (!match) {
        return {
          ...fallbackDim,
          score: null,
          status: "NOT_ASSESSED",
          evidenceQuotes: [],
          rationale: "Criterion was outside the active assessment focus or not probed.",
        };
      }
      return {
        dimension: match.name,
        score: match.scoreOutOf100,
        status:
          match.status === "ASSESSED"
            ? match.rating !== null && match.rating >= 3
              ? "DEMONSTRATED"
              : "PARTIALLY_DEMONSTRATED"
            : (match.status as any),
        evidenceQuotes: match.evidence.map((e) => ({
          quote: `"${e.quote.replace(/^"|"$/g, "")}"`,
          timestampSeconds: 0,
        })),
        rationale: match.reasoning,
      };
    };

    const rubricScores: RubricScoresV2 = {
      technicalCorrectness: findComp(
        /correctness|fundamental|math|programming|specification/i,
        baseline.rubricScores!.technicalCorrectness
      ),
      problemDecomposition: findComp(
        /decomposition|problem|design|modelling|model selection|decision/i,
        baseline.rubricScores!.problemDecomposition
      ),
      edgeCaseHandling: findComp(
        /edge|debug|error|test|fault|conflict/i,
        baseline.rubricScores!.edgeCaseHandling
      ),
      algorithmicEfficiency: findComp(
        /algorithm|efficiency|optimization|deep learning|rag|caching/i,
        baseline.rubricScores!.algorithmicEfficiency
      ),
      architecturalTradeoffs: findComp(
        /trade|scalability|architecture|ownership/i,
        baseline.rubricScores!.architecturalTradeoffs
      ),
      reliabilityAndSecurity: findComp(
        /security|reliability|monitoring|deployment/i,
        baseline.rubricScores!.reliabilityAndSecurity
      ),
      communicationClarity: findComp(
        /communication|explanation|clarity/i,
        baseline.rubricScores!.communicationClarity
      ),
      overallScore: isIncomplete ? null : aiRes.overallScore,
    };

    const aiEvidence = aiRes.competencies
      .filter((c) => c.status === "ASSESSED" && c.evidence.length > 0)
      .map((c) => ({
        competency: c.name,
        evidenceQuote: `"${c.evidence[0].quote.replace(/^"|"$/g, "")}"`,
        context: c.supportingQuestions[0]
          ? `Question: ${c.supportingQuestions[0].slice(0, 90)}`
          : `Verified AI Evidence (${c.rating}/5 rating)`,
      }));

    const aiGaps = aiRes.knowledgeGaps.map((g, i) => ({
      area: aiRes.competencies[i]?.name || "Technical Competency Gap",
      reason: g,
      impact: "Requires targeted practice grounded in the evaluated session transcript.",
    }));

    const questionsAskedCount = params.history.filter((h) => h.role === "interviewer").length;
    const questionsAnsweredCount = new Set(
      aiRes.competencies.flatMap((c) => c.evidence.map((e) => e.questionId))
    ).size;

    const mappedStatus: InterviewReportData["assessmentStatus"] =
      aiRes.evaluationStatus === "COMPLETED"
        ? "COMPLETED_SUFFICIENT_EVIDENCE"
        : aiRes.evaluationStatus === "PARTIAL"
        ? "PARTIALLY_COMPLETED_LIMITED_EVIDENCE"
        : "INCOMPLETE_INSUFFICIENT_EVIDENCE";

    return {
      ...baseline,
      overallScore: isIncomplete ? null : aiRes.overallScore,
      overallSummary: aiRes.executiveSummary,
      confidenceScore:
        aiRes.scoreConfidence === "HIGH" ? 0.9 : aiRes.scoreConfidence === "MEDIUM" ? 0.72 : 0.35,
      scoreConfidence: aiRes.scoreConfidence,
      assessmentStatus: mappedStatus,
      evidenceSufficiency: {
        ...sufficiency,
        gateStatus: isIncomplete
          ? "INSUFFICIENT_EVIDENCE"
          : aiRes.evaluationStatus === "PARTIAL"
          ? "LIMITED_EVIDENCE"
          : "SUFFICIENT_EVIDENCE",
        assessmentStatus: mappedStatus,
        allowCompositeScore: !isIncomplete,
        overallResult: isIncomplete
          ? "INSUFFICIENT EVIDENCE"
          : aiRes.evaluationStatus === "PARTIAL"
          ? "LIMITED EVIDENCE"
          : "SUFFICIENT EVIDENCE",
        metrics: {
          ...sufficiency.metrics,
          evidenceCoveragePercentage: aiRes.assessmentCoverage,
        },
      },
      rubricVersion: EVALUATION_VERSION,
      evaluationVersion: EVALUATION_VERSION,
      evaluationSource: aiRes.evaluationSource,
      fallbackActivated: false,
      evaluationProvider: aiRes.evaluationProvider,
      evaluationModel: aiRes.evaluationModel,
      evaluationTimestamp: aiRes.evaluationTimestamp,
      assessmentCoverage: aiRes.assessmentCoverage,
      rubricCategory: aiRes.rubricCategory,
      questionsAskedCount,
      questionsAnsweredCount: Math.max(
        questionsAnsweredCount,
        sufficiency.metrics.questionsAnswered
      ),
      technicalTasksCompleted: params.codeArtifacts?.length || 0,
      competenciesDetailed: aiRes.competencies,
      strengths: aiRes.strengths,
      validationIssues: aiRes.validationIssues,
      technicalEvidence: aiEvidence.length > 0 ? aiEvidence : baseline.technicalEvidence,
      gaps: aiGaps.length > 0 ? aiGaps : baseline.gaps,
      recommendations:
        aiRes.recommendations.length > 0 ? aiRes.recommendations : baseline.recommendations,
      methodology: `AI-Driven Evidence Assessment (${aiRes.evaluationProvider} / ${aiRes.evaluationModel}) with server-side citation verification (${EVALUATION_VERSION}).`,
      limitations:
        aiRes.limitations.join(" ") ||
        "Evaluated strictly against recorded transcripts, code submissions, and test execution outputs.",
      rubricScores,
    };
  }

  /**
   * Synchronous Rule-Based Evaluation & Fallback Engine (Zero magic 70/82/76 defaults!).
   * Used ONLY when AI evaluation is unavailable OR for fast synchronous test/pre-gate checks.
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
    },
    options?: {
      interviewType?: string | null;
      durationMinutes?: number;
      isFallback?: boolean;
      fallbackReason?: string;
      rubricCategory?: RubricCategory;
    }
  ): InterviewReportData {
    const interviewerIndices: number[] = [];
    for (let i = 0; i < history.length; i++) {
      if (history[i].role === "interviewer") {
        interviewerIndices.push(i);
      }
    }

    // Pair every candidate turn with the exact interviewer question that preceded it!
    const candidateTurnsWithPrompts: {
      text: string;
      questionText?: string;
      questionId: string;
      responseId: string;
      timestampSeconds: number;
    }[] = [];

    interviewerIndices.forEach((qIdx, idx) => {
      const nextQIdx = idx + 1 < interviewerIndices.length ? interviewerIndices[idx + 1] : history.length;
      const ansTurns = history.slice(qIdx + 1, nextQIdx).filter((h) => h.role === "candidate");
      ansTurns.forEach((a, aIdx) => {
        candidateTurnsWithPrompts.push({
          text: a.text,
          questionText: history[qIdx].text,
          questionId: `q_${idx + 1}`,
          responseId: `resp_${idx + 1}_${aIdx + 1}`,
          timestampSeconds: a.timestampSeconds,
        });
      });
    });

    const { questionsFormatted } = this.buildStoredQuestionRecords(history);
    const mappings = QuestionAnswerMappingService.mapInterviewQuestionsAndAnswers(
      "session_eval",
      questionsFormatted.map((q) => ({
        id: q.questionId,
        questionText: q.questionText,
        order: q.order,
        answers: q.answers.map((a) => ({
          id: a.responseId,
          transcriptText: a.transcriptText,
          durationSeconds: a.durationSeconds,
        })),
      })),
      codeArtifacts
    );

    const hasCodingTask = Boolean(
      codeArtifacts && codeArtifacts.some((c) => Boolean(c.code?.trim()))
    );
    const { category } = RubricBuilder.buildRubric({
      role,
      interviewType: options?.interviewType,
      hasCodingTask,
    });

    const sufficiency = EvidenceSufficiencyGate.evaluateSufficiency(mappings, codeArtifacts, {
      interviewType: options?.interviewType,
    });

    // Question breakdown
    const questionBreakdown: QuestionBreakdownItem[] = [];
    for (let k = 0; k < interviewerIndices.length; k++) {
      const qIdx = interviewerIndices[k];
      const nextQIdx = k + 1 < interviewerIndices.length ? interviewerIndices[k + 1] : history.length;
      const q = history[qIdx];
      const answersForThisQuestion = history
        .slice(qIdx + 1, nextQIdx)
        .filter((h) => h.role === "candidate");

      const answerText =
        answersForThisQuestion.map((a) => a.text).join(" ").trim() || "No answer recorded or skipped.";
      const lastAnswerTimestamp =
        answersForThisQuestion.length > 0
          ? answersForThisQuestion[answersForThisQuestion.length - 1].timestampSeconds
          : (q.timestampSeconds || 0) + 10;
      const words = answerText.split(/\s+/).filter(Boolean).length;

      const classification = QuestionAnswerMappingService.classifyUtterance(answerText, q.text);
      const topic = this.extractQuestionTopic(q.text);

      let demonstratedComp = "General conceptual familiarity";
      let gapsIdent = "None significant in this exchange";
      let recPractice = "Continue validating architectural choices against quantitative benchmarks.";

      if (classification.classification === "INTRODUCTION_ONLY") {
        demonstratedComp = "Self-introduction provided (not technical evidence)";
        gapsIdent = "Introductory background statement only; technical depth not yet assessed";
        recPractice = "Complete technical, coding, and system design probes after introducing yourself.";
      } else if (classification.interactionIntent === "ASSESSMENT_MODE_CHANGE") {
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
        gapsIdent = `Unanswered question on ${topic}`;
        recPractice = `Provide structured attempts even when uncertain.`;
      } else if (
        words > 50 &&
        (answerText.includes("because") || answerText.includes("trade-off") || answerText.includes("latency"))
      ) {
        demonstratedComp = "Concrete architectural reasoning with causal justification";
        gapsIdent = "None significant in this exchange";
      } else if (words < 20) {
        demonstratedComp = "Concise technical response";
        gapsIdent = "Brief response requiring deeper trade-off elaboration";
        recPractice = "Explain implementation mechanics and failure modes explicitly.";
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

    // Substantive Technical Evidence Extraction (excluding introductions & gap admissions)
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
      const matchingTurn = candidateTurnsWithPrompts.find((t) => {
        const lower = t.text.toLowerCase();
        if (this.isKnowledgeGap(lower)) return false;
        const cl = QuestionAnswerMappingService.classifyUtterance(t.text, t.questionText);
        return cl.isTechnicalEvidence && lower.includes(item.kw);
      });

      if (matchingTurn) {
        const sentence =
          matchingTurn.text.split(/[.!?]/).find((s) => s.toLowerCase().includes(item.kw)) ||
          matchingTurn.text.slice(0, 120);
        technicalEvidence.push({
          competency: item.comp,
          evidenceQuote: `"${sentence.trim()}"`,
          context: `Demonstrated during technical probe at ${Math.floor(matchingTurn.timestampSeconds / 60)}m ${matchingTurn.timestampSeconds % 60}s`,
        });
      }
    }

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

    // 7 Core Dimensions strictly grounded in NON-INTRO evidence
    let technicalCorrectness: RubricDimensionResult;
    const techQuotes = this.findQuotes(candidateTurnsWithPrompts, [
      "database",
      "index",
      "cache",
      "api",
      "query",
      "memory",
      "thread",
      "transaction",
    ]);

    if (codeArtifacts && codeArtifacts.some((c) => c.testResults && c.testResults.length > 0)) {
      const allTests = codeArtifacts.flatMap((c) => c.testResults || []);
      const passRate = allTests.length > 0 ? allTests.filter((t) => t.passed).length / allTests.length : 0;
      const testScore = Math.round(passRate * 100);
      technicalCorrectness = {
        dimension: "Technical Correctness",
        score: testScore,
        status: passRate >= 0.5 ? "DEMONSTRATED" : "ASSESSED",
        evidenceQuotes:
          techQuotes.length > 0
            ? techQuotes
            : [{ quote: `"Code sandbox achieved ${Math.round(passRate * 100)}% passing rate (${allTests.filter((t) => t.passed).length}/${allTests.length})."`, timestampSeconds: 0 }],
        rationale: `Verified via ${allTests.length} test cases with ${Math.round(passRate * 100)}% passing execution rate.`,
      };
    } else {
      technicalCorrectness = this.evaluateDimensionRuleBased(
        "Technical Correctness",
        ["database", "index", "cache", "api", "query", "memory", "thread", "transaction"],
        candidateTurnsWithPrompts,
        25,
        "Candidate demonstrated factual accuracy and concrete application of engineering fundamentals.",
        "Candidate provided insufficient technical detail or avoided specific implementation mechanisms."
      );
    }

    // Fixed! Avoid triggering Problem Decomposition on casual words like "second year" or "first" inside introductions!
    const problemDecomposition = this.evaluateDimensionRuleBased(
      "Problem Decomposition",
      ["decompose", "architecture", "pipeline", "subsystem", "interface", "schema", "partition", "module", "bottleneck"],
      candidateTurnsWithPrompts,
      30,
      "Systematic top-down problem breakdown articulating clear boundaries and component responsibilities.",
      "Candidate did not demonstrate explicit technical system decomposition."
    );

    const edgeCaseHandling = this.evaluateDimensionRuleBased(
      "Edge Case Handling",
      ["null", "empty", "boundary", "timeout", "rate limit", "exception", "overflow", "retry", "concurrency"],
      candidateTurnsWithPrompts,
      25,
      "Proactively considered corner cases, exception thresholds, and unexpected input boundaries.",
      "Edge cases and exception boundaries were not adequately evidenced."
    );

    let algorithmicEfficiency: RubricDimensionResult;
    const algoQuotes = this.findQuotes(candidateTurnsWithPrompts, [
      "o(n",
      "o(1",
      "o(log",
      "complexity",
      "runtime",
      "memory footprint",
      "space complexity",
    ]);
    if (codeArtifacts && codeArtifacts.some((c) => Boolean(c.code?.trim()))) {
      const allTests = codeArtifacts.flatMap((c) => c.testResults || []);
      const passRate = allTests.length > 0 ? allTests.filter((t) => t.passed).length / allTests.length : 0.5;
      const effScore = algoQuotes.length > 0 ? Math.round(60 + passRate * 35) : Math.round(45 + passRate * 30);
      algorithmicEfficiency = {
        dimension: "Algorithmic Efficiency",
        score: effScore,
        status: passRate >= 0.5 ? "DEMONSTRATED" : "PARTIALLY_DEMONSTRATED",
        evidenceQuotes:
          algoQuotes.length > 0
            ? algoQuotes
            : [{ quote: `"Code solution evaluated in sandbox (${Math.round(passRate * 100)}% tests passed)."`, timestampSeconds: 0 }],
        rationale: "Complexity bounds and efficiency evaluated against candidate implementation and test execution.",
      };
    } else {
      algorithmicEfficiency = this.evaluateDimensionRuleBased(
        "Algorithmic Efficiency",
        ["o(n", "o(1", "o(log", "complexity", "runtime", "memory footprint", "space complexity"],
        candidateTurnsWithPrompts,
        25,
        "Explicitly quantified time and space complexity with consideration for asymptotic bounds.",
        "Algorithmic complexity and performance bounds were not demonstrated."
      );
    }

    const architecturalTradeoffs = this.evaluateDimensionRuleBased(
      "Architectural Trade-offs",
      ["trade-off", "tradeoff", "versus", "instead of", "consistency", "availability", "latency vs", "cost vs"],
      candidateTurnsWithPrompts,
      30,
      "Demonstrated engineering judgment by weighing operational complexity against performance and cost.",
      "Candidate did not evaluate architectural trade-offs or operational alternatives."
    );

    const reliabilityAndSecurity = this.evaluateDimensionRuleBased(
      "Reliability & Security",
      ["circuit breaker", "failover", "idempotent", "auth", "encrypt", "token", "backup", "replica", "disaster", "resilience"],
      candidateTurnsWithPrompts,
      25,
      "Addressed fault tolerance, data integrity, secure transmission, and disaster mitigation strategies.",
      "Reliability, security boundaries, and disaster recovery strategies were not demonstrated."
    );

    const validTechnicalTurns = candidateTurnsWithPrompts.filter(
      (t) =>
        QuestionAnswerMappingService.classifyUtterance(t.text, t.questionText)
          .isTechnicalEvidence
    );
    const totalTechnicalWords = validTechnicalTurns.reduce(
      (acc, t) => acc + t.text.split(/\s+/).filter(Boolean).length,
      0
    );
    const avgWordsPerTurn =
      validTechnicalTurns.length > 0
        ? Math.round(totalTechnicalWords / validTechnicalTurns.length)
        : 0;

    // Crucial fix: NEVER award communication score in rule-based fallback unless >= 2 non-intro technical turns
    // OR 1 detailed non-intro technical answer (>= 75 technical words) / code submission
    const clarityAllowed =
      sufficiency.gateStatus === "SUFFICIENT_EVIDENCE" &&
      (validTechnicalTurns.length >= 2 ||
        (validTechnicalTurns.length >= 1 && (hasCodingTask || totalTechnicalWords >= 75)));

    const clarityScoreVal =
      avgWordsPerTurn >= 40 && avgWordsPerTurn <= 160
        ? 80
        : avgWordsPerTurn >= 20
        ? 65
        : 50;

    const communicationClarity: RubricDimensionResult = clarityAllowed
      ? {
          dimension: "Communication Clarity",
          score: clarityScoreVal,
          status: "DEMONSTRATED",
          evidenceQuotes: validTechnicalTurns
            .slice(0, 2)
            .map((t) => ({ quote: `"${t.text.slice(0, 100)}..."`, timestampSeconds: t.timestampSeconds })),
          rationale: `Measured across ${validTechnicalTurns.length} verified domain turns (${avgWordsPerTurn} words/turn).`,
        }
      : {
          dimension: "Communication Clarity",
          score: null,
          status: totalTechnicalWords === 0 ? "NOT_ASSESSED" : "INSUFFICIENT_EVIDENCE",
          evidenceQuotes: [],
          rationale: "Insufficient substantive domain dialogue to evaluate technical communication clarity.",
        };

    // Admitted knowledge gap calibration
    const admittedGapsCount = candidateTurnsWithPrompts.filter((t) => this.isKnowledgeGap(t.text)).length;

    if (admittedGapsCount >= 2) {
      const cappedLow = Math.max(25, 45 - (admittedGapsCount - 2) * 5);
      technicalCorrectness.score =
        technicalCorrectness.score !== null ? Math.min(technicalCorrectness.score, cappedLow) : cappedLow;
      technicalCorrectness.status = "PARTIALLY_DEMONSTRATED";
      technicalCorrectness.rationale =
        "Candidate transparently acknowledged knowledge gaps across multiple technical probes; foundational understanding requires development.";

      problemDecomposition.score =
        problemDecomposition.score !== null ? Math.min(problemDecomposition.score, 45) : 45;
      problemDecomposition.status = "PARTIALLY_DEMONSTRATED";
      problemDecomposition.rationale =
        "Candidate acknowledged unfamiliarity across multi-stage architectural probes.";
    } else if (admittedGapsCount === 1 && technicalCorrectness.score && technicalCorrectness.score > 60) {
      technicalCorrectness.score = 60;
    }

    // Strict Aggregation Guard:
    // If sufficiency gate failed -> overallScore = null AND all dimensions without sufficient technical evidence stay NOT_ASSESSED
    const assessedScores = [
      technicalCorrectness.score,
      problemDecomposition.score,
      edgeCaseHandling.score,
      algorithmicEfficiency.score,
      architecturalTradeoffs.score,
      reliabilityAndSecurity.score,
      communicationClarity.score,
    ].filter((s): s is number => s !== null);

    let overallRubricScore: number | null = null;
    if (sufficiency.allowCompositeScore && assessedScores.length >= 2) {
      overallRubricScore = Math.round(
        assessedScores.reduce((acc, s) => acc + s, 0) / assessedScores.length
      );
    } else if (sufficiency.gateStatus !== "SUFFICIENT_EVIDENCE") {
      // Do not display stray numeric sub-scores on an INCOMPLETE or insufficient interview
      if (sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE") {
        const emptyStatus = totalTechnicalWords === 0 ? "NOT_ASSESSED" : "INSUFFICIENT_EVIDENCE";
        technicalCorrectness.score = null;
        technicalCorrectness.status = emptyStatus;
        problemDecomposition.score = null;
        problemDecomposition.status = emptyStatus;
        edgeCaseHandling.score = null;
        edgeCaseHandling.status = emptyStatus;
        algorithmicEfficiency.score = null;
        algorithmicEfficiency.status = emptyStatus;
        architecturalTradeoffs.score = null;
        architecturalTradeoffs.status = emptyStatus;
        reliabilityAndSecurity.score = null;
        reliabilityAndSecurity.status = emptyStatus;
        communicationClarity.score = null;
        communicationClarity.status = emptyStatus;
      }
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

    // Grounded gaps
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
        const cl = QuestionAnswerMappingService.classifyUtterance(combinedAnswer, q.text);
        if (cl.isTechnicalEvidence) {
          const topic = this.extractQuestionTopic(q.text);
          gaps.push({
            area: `${topic} Depth`,
            reason: `Candidate provided a brief overview without detailing architectural mechanics or trade-offs.`,
            impact: `Requires deeper technical articulation during engineering calibration.`,
          });
        }
      }
    }

    const hasIntroOnly = candidateTurnsWithPrompts.some(
      (t) =>
        QuestionAnswerMappingService.classifyUtterance(t.text, t.questionText).classification ===
        "INTRODUCTION_ONLY"
    );

    let overallSummary = "";
    let recommendations: string[] = [];
    let confidenceScore = 0.0;

    if (sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE") {
      overallSummary = hasIntroOnly
        ? `The candidate provided an introductory response, but the interview did not collect sufficient technical evidence to evaluate the required ${role} competencies. Zero unverified scores were generated.`
        : "The assessment did not contain sufficient candidate responses to produce a reliable technical competency score. Zero unverified scores or fabricated capabilities were generated.";
      confidenceScore = 0.0;
      recommendations = [
        "Complete technical, coding, or system design questions after your introduction so competency evidence can be evaluated.",
      ];
    } else if (sufficiency.gateStatus === "LIMITED_EVIDENCE") {
      overallSummary =
        "Candidate provided preliminary responses but did not complete sufficient technical depth probes or coding tasks to support a reliable overall score.";
      confidenceScore = 0.35;
      recommendations = [
        "Invite candidate to complete a full technical evaluation session with live problem-solving and coding tasks.",
      ];
    } else if (overallRubricScore === null) {
      overallSummary = `Candidate completed preliminary ${role} exchanges, but assessed evidence coverage did not reach the threshold required for an overall score.${
        options?.isFallback ? " [Rule-Based Evaluation — AI Evaluation Unavailable]" : ""
      }`;
      confidenceScore = 0.35;
      recommendations =
        gaps.length > 0
          ? gaps.map((g) => `Strengthen practical implementation and depth in ${g.area}.`)
          : [
              "Invite candidate to complete additional technical problem-solving and coding tasks for full rubric coverage.",
            ];
    } else {
      const level =
        overallRubricScore >= 80
          ? "strong"
          : overallRubricScore >= 60
          ? "competent"
          : overallRubricScore >= 40
          ? "developing"
          : "foundational";

      overallSummary = `Candidate demonstrated ${level} ${role} competence based on verified session evidence (Score: ${overallRubricScore}/100).${
        options?.isFallback ? " [Rule-Based Evaluation — AI Evaluation Unavailable]" : ""
      }`;
      confidenceScore = Math.min(0.8, 0.45 + assessedScores.length * 0.05);
      recommendations =
        gaps.length > 0
          ? gaps.map((g) => `Strengthen practical implementation and depth in ${g.area}.`)
          : ["Continue validating system designs against production benchmarks and failure injection."];
    }

    const mappedCompetencies: EvaluatedCompetencyV4[] = [
      technicalCorrectness,
      problemDecomposition,
      edgeCaseHandling,
      algorithmicEfficiency,
      architecturalTradeoffs,
      reliabilityAndSecurity,
      communicationClarity,
    ].map((dim, idx, arr) => ({
      id: dim.dimension.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      name: dim.dimension,
      status:
        dim.score !== null ? "ASSESSED" : (dim.status as EvaluatedCompetencyV4["status"]),
      rating: dim.score !== null ? Number(((dim.score / 100) * 5).toFixed(1)) : null,
      scoreOutOf100: dim.score,
      weight: Math.floor(100 / arr.length) + (idx < 100 % arr.length ? 1 : 0),
      confidence: overallRubricScore !== null ? "MEDIUM" : "LOW",
      supportingQuestions: [],
      evidence: dim.evidenceQuotes.map((eq, eIdx) => ({
        questionId: `q_${eIdx + 1}`,
        responseId: `resp_${eIdx + 1}_1`,
        quote: eq.quote.replace(/^"|"$/g, ""),
      })),
      reasoning: dim.rationale,
      knowledgeGaps: [],
      recommendations: [],
    }));

    const projectEvaluation =
      sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE"
        ? undefined
        : this.evaluateProjectDefense(history, projectContext);
    const integrityAudit = this.synthesizeIntegrityAudit(projectContext?.integritySummary);

    return {
      overallScore: overallRubricScore,
      overallSummary,
      confidenceScore,
      scoreConfidence: overallRubricScore !== null ? "MEDIUM" : "LOW",
      assessmentStatus: sufficiency.assessmentStatus,
      evidenceSufficiency: sufficiency,
      rubricVersion: this.RUBRIC_VERSION,
      evaluationVersion: this.RUBRIC_VERSION,
      evaluationSource: "RULE_BASED_FALLBACK",
      fallbackActivated: Boolean(options?.isFallback),
      fallbackLabel: options?.isFallback
        ? "Rule-Based Evaluation — AI Evaluation Unavailable"
        : undefined,
      evaluationProvider: options?.isFallback ? "Rule-Based Fallback Engine" : "Veyrai Evidence Gate",
      evaluationModel: options?.isFallback ? "Rubric-v4-Rule-Based" : "EvidenceSufficiencyGate",
      evaluationTimestamp: new Date().toISOString(),
      assessmentCoverage: sufficiency.metrics.evidenceCoveragePercentage,
      rubricCategory: options?.rubricCategory || category,
      questionsAskedCount: interviewerIndices.length,
      questionsAnsweredCount: sufficiency.metrics.questionsAnswered,
      technicalTasksCompleted: codeArtifacts?.length || 0,
      competenciesDetailed: mappedCompetencies,
      strengths: technicalEvidence.map((e) => `${e.competency}: ${e.evidenceQuote}`),
      technicalEvidence,
      gaps,
      communication: {
        clarity:
          totalTechnicalWords === 0
            ? "No technical discourse recorded"
            : avgWordsPerTurn >= 25
            ? "Structured technical responses"
            : "Concise responses",
        structure: totalTechnicalWords > 0 ? "Grounded in technical probes" : "Not assessed",
        pacingNotes: `Average answer length was ${avgWordsPerTurn} words across ${validTechnicalTurns.length} verified domain turn(s).`,
      },
      problemSolving: {
        tradeoffReasoning:
          architecturalTradeoffs.status === "DEMONSTRATED"
            ? architecturalTradeoffs.rationale
            : "Architectural trade-offs not sufficiently evidenced.",
        edgeCaseHandling:
          edgeCaseHandling.status === "DEMONSTRATED"
            ? edgeCaseHandling.rationale
            : "Edge-case handling not sufficiently evidenced.",
        algorithmicApproach:
          codeArtifacts && codeArtifacts.length > 0
            ? "Evaluated via submitted code implementation and test results."
            : "Verbal algorithmic discussion only (no coding execution artifacts).",
      },
      projectDepth: {
        architecturalGrasp: "Evaluated only against verified project defense probes.",
        implementationVerification: "Cross-referenced against candidate codebase & claims.",
      },
      behavioral: {
        ownership: "Evaluated only against verified first-person decisions in transcript.",
        conflictOrChallenge: "Evaluated only when engineering constraints were discussed.",
      },
      questionBreakdown,
      recommendations,
      methodology: options?.isFallback
        ? `Rule-Based Evaluation — AI Evaluation Unavailable (Deterministic Fallback under ${this.RUBRIC_VERSION}).`
        : `Multi-dimensional transcript evidence gate (${this.RUBRIC_VERSION}).`,
      limitations:
        sufficiency.gateStatus === "INSUFFICIENT_EVIDENCE"
          ? "The assessment did not collect sufficient domain evidence to generate a numerical competency score."
          : options?.isFallback
          ? `Rule-Based Evaluation — AI Evaluation Unavailable (${options.fallbackReason || "provider outage"}).`
          : "Scorecard reflects verified transcript & execution evidence.",
      rubricScores,
      projectEvaluation,
      integrityAudit,
    };
  }

  private static evaluateProjectDefense(
    history: { role: "interviewer" | "candidate"; speaker: string; text: string; timestampSeconds: number }[],
    projectContext?: { project?: any; projectIntelligence?: any }
  ): InterviewReportData["projectEvaluation"] | undefined {
    const project = projectContext?.project;
    const intelligence = projectContext?.projectIntelligence;
    if (!project && !intelligence) return undefined;

    const candidateTurns = history.filter((h) => h.role === "candidate");
    const projName = project?.name || intelligence?.projectTitle || "Technical Architecture Project";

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
      if (mentioned) verifiedStack.push(tech);
      else unverifiedClaims.push(tech);
    }
    const implScore = Math.min(95, Math.max(50, 50 + verifiedStack.length * 10));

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
    const depthScore = depthQuotes.length > 0 ? Math.min(95, 60 + depthQuotes.length * 12) : 50;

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
    const ownershipScore = bugQuotes.length > 0 ? Math.min(95, 65 + bugQuotes.length * 12) : 55;

    return {
      projectName: projName,
      projectCategory: intelligence?.category || "FULL_STACK_SYSTEMS",
      levelDemonstrated: depthQuotes.length > 1 && bugQuotes.length > 0 ? 5 : depthQuotes.length > 0 ? 3 : 2,
      understanding: {
        score: understandingScore,
        summary:
          understandingQuotes.length > 0
            ? `Articulated engineering rationale and user context for ${projName}.`
            : `High-level overview of ${projName}.`,
        quotes: understandingQuotes.slice(0, 3),
      },
      implementation: {
        score: implScore,
        summary: `Verified ${verifiedStack.length} technology component(s) through conversational evidence.`,
        verifiedStack,
        unverifiedClaims,
      },
      engineeringDepth: {
        score: depthScore,
        summary:
          depthQuotes.length > 0
            ? "Demonstrated capacity to analyze performance bottlenecks and scaling limits."
            : "Addressed baseline workflows; scaling bottlenecks require further verification.",
        bottlenecksIdentified: depthQuotes.map((q) => q.quote).slice(0, 3),
      },
      innovation: {
        noveltyLevel:
          intelligence?.noveltyScore >= 75
            ? "HIGH_NOVELTY"
            : intelligence?.noveltyScore >= 50
            ? "MODERATE_NOVELTY"
            : "CONVENTIONAL_CRUD",
        differentiation:
          intelligence?.architecturalUniqueness || "Custom application implementation.",
        tutorialRisk: intelligence?.isTutorialProject ? "SUSPECTED_TUTORIAL" : "AUTHENTIC_CUSTOM_BUILD",
      },
      ownershipAndDefense: {
        score: ownershipScore,
        candidateContribution:
          extractedDetails?.responsibilities || project?.roleDescription || "Project contributor.",
        nastiestBugRecounted:
          bugQuotes[0]?.quote || "Candidate recounted technical issue resolution during probe.",
      },
    };
  }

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

    return {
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
  }
}
