/**
 * AIEvaluationOrchestrator — Evidence-Grounded AI Interview Assessment & Quality Control Engine
 *
 * Replaces heuristic keyword averages with real AI reasoning evaluation,
 * independent server-side quotation/ID verification, fair weighted 0-5 scoring,
 * optional second-pass contradiction checking, and transparent rule-based fallback.
 */

import crypto from "crypto";
import { z } from "zod";
import { db } from "../db.ts";
import { AIProviderRouter, type AITaskType } from "../services/aiProviderRouter.ts";
import { AIQualityEvaluator } from "./aiQualityEvaluator.ts";
import {
  RubricBuilder,
  type RubricCategory,
  type RubricCriterion,
  type EvaluatedCompetencyV4,
} from "./rubricBuilder.ts";

export const EVALUATION_VERSION = "v4.0-ai-evidence-grounded";

export interface StoredQuestionEvidence {
  questionId: string;
  order: number;
  questionText: string;
  answers: Array<{
    responseId: string;
    transcriptText: string;
    durationSeconds: number;
  }>;
}

export interface EvaluationEvidenceBundle {
  assessmentId: string;
  role: string;
  interviewType?: string | null;
  durationMinutes?: number;
  questions: StoredQuestionEvidence[];
  codeArtifacts?: Array<{ code: string; language: string; testResults?: any[] }>;
  whiteboardState?: { nodes?: any[]; edges?: any[] } | null;
  claims?: Array<{ claimText: string; status: string; evidenceNotes?: string }>;
  projectSummary?: string | null;
}

export interface EvidenceVerificationResult {
  valid: boolean;
  issues: string[];
  contradictionWarnings: string[];
  verifiedCompetencies: EvaluatedCompetencyV4[];
  highRiskNeedsSecondPass: boolean;
}

export interface StructuredAIEvaluationResult {
  assessmentId: string;
  evaluationVersion: string;
  evaluationSource:
    | "AI_PRIMARY"
    | "AI_SECOND_PASS_VERIFIED"
    | "RULE_BASED_FALLBACK"
    | "DETERMINISTIC_RUBRIC"
    | "CARTESIA_MANAGED_AGENT";
  fallbackActivated: boolean;
  fallbackLabel?: string;
  evaluationProvider: string;
  evaluationModel: string;
  evaluationTimestamp: string;
  latencyMs: number;
  rubricCategory: RubricCategory;
  evaluationStatus: "COMPLETED" | "PARTIAL" | "INCOMPLETE" | "INSUFFICIENT_EVIDENCE";
  assessmentCoverage: number;
  overallScore: number | null;
  scoreConfidence: "HIGH" | "MEDIUM" | "LOW";
  competencies: EvaluatedCompetencyV4[];
  strengths: string[];
  knowledgeGaps: string[];
  recommendations: string[];
  limitations: string[];
  executiveSummary: string;
  validationIssues: string[];
  secondPassRun: boolean;
  modelErrors: string[];
}

export type ModelExecutorFn = (params: {
  task: AITaskType;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
}) => Promise<{ content: string; provider: string; model: string; latencyMs?: number }>;

const RawEvidenceSchema = z.object({
  questionId: z.string().min(1),
  responseId: z.string().min(1),
  quote: z.string().min(3),
});

const RawCompetencySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2),
  status: z.enum([
    "ASSESSED",
    "NOT_ASSESSED",
    "SKIPPED",
    "INSUFFICIENT_EVIDENCE",
    "CAPTURE_FAILED",
    "NOT_DEMONSTRATED",
  ]),
  rating: z.number().min(0).max(5).nullable(),
  weight: z.number().min(0).max(100),
  confidence: z.enum(["HIGH", "MEDIUM", "LOW"]).optional().default("MEDIUM"),
  supportingQuestions: z.array(z.string()).optional().default([]),
  evidence: z.array(RawEvidenceSchema).optional().default([]),
  reasoning: z.string().min(4),
  knowledgeGaps: z.array(z.string()).optional().default([]),
  recommendations: z.array(z.string()).optional().default([]),
});

export const AIEvaluationOutputSchema = z.object({
  assessmentId: z.string().optional(),
  evaluationStatus: z.enum(["COMPLETED", "PARTIAL", "INCOMPLETE", "INSUFFICIENT_EVIDENCE"]),
  assessmentCoverage: z.number().min(0).max(100).optional(),
  overallScore: z.number().min(0).max(100).nullable().optional(),
  scoreConfidence: z.enum(["HIGH", "MEDIUM", "LOW"]).optional().default("MEDIUM"),
  competencies: z.array(RawCompetencySchema).min(1),
  strengths: z.array(z.string()).optional().default([]),
  knowledgeGaps: z.array(z.string()).optional().default([]),
  recommendations: z.array(z.string()).optional().default([]),
  limitations: z.array(z.string()).optional().default([]),
  executiveSummary: z.string().min(10),
});

function normalizeForMatch(str: string): string {
  return (str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export class AIEvaluationOrchestrator {
  /**
   * Checks whether a quote exists genuinely inside candidate transcripts or code artifacts.
   */
  public static quoteMatchesStoredEvidence(
    quote: string,
    storedTexts: string[]
  ): boolean {
    const cleanQuote = normalizeForMatch(quote);
    if (!cleanQuote || cleanQuote.length < 6) return false;

    for (const raw of storedTexts) {
      const cleanSource = normalizeForMatch(raw);
      if (!cleanSource) continue;
      if (cleanSource.includes(cleanQuote)) return true;

      // Partial multi-word overlap check (handles sentence ellipsis truncation)
      const qWords = cleanQuote.split(" ").filter((w) => w.length > 2);
      if (qWords.length >= 4) {
        const sWords = new Set(cleanSource.split(" "));
        const matched = qWords.filter((w) => sWords.has(w)).length;
        if (matched / qWords.length >= 0.8) return true;
      }
    }
    return false;
  }

  /**
   * Independent Quality Control Gate (Part 9):
   * Rejects nonexistent IDs, fabricated quotations, ungrounded ASSESSED ratings, and contradictions.
   */
  public static verifyAIOutputAgainstBundle(params: {
    parsed: z.input<typeof AIEvaluationOutputSchema> | z.infer<typeof AIEvaluationOutputSchema>;
    criteria: RubricCriterion[];
    bundle: EvaluationEvidenceBundle;
  }): EvidenceVerificationResult {
    const issues: string[] = [];
    const contradictionWarnings: string[] = [];

    const validQuestionIds = new Set(params.bundle.questions.map((q) => q.questionId));
    const responseTextById = new Map<string, string>();
    const allCandidateTexts: string[] = [];

    for (const q of params.bundle.questions) {
      for (const a of q.answers) {
        responseTextById.set(a.responseId, a.transcriptText);
        if (a.transcriptText?.trim()) {
          allCandidateTexts.push(a.transcriptText);
        }
      }
    }

    (params.bundle.codeArtifacts || []).forEach((c, idx) => {
      const codeId = `code_task_${idx + 1}`;
      const combined = `${c.code || ""}\n${JSON.stringify(c.testResults || [])}`;
      validQuestionIds.add(codeId);
      responseTextById.set(codeId, combined);
      responseTextById.set(`code_res_${idx + 1}`, combined);
      allCandidateTexts.push(combined);
    });

    if (params.bundle.whiteboardState?.nodes?.length) {
      validQuestionIds.add("whiteboard_task_1");
      const wbText = JSON.stringify(params.bundle.whiteboardState);
      responseTextById.set("whiteboard_res_1", wbText);
      allCandidateTexts.push(wbText);
    }

    const totalCandidateWords = allCandidateTexts
      .join(" ")
      .split(/\s+/)
      .filter(Boolean).length;

    const totalFailedTests = (params.bundle.codeArtifacts || [])
      .flatMap((c) => c.testResults || [])
      .filter((t: any) => t && t.passed === false).length;
    const totalTests = (params.bundle.codeArtifacts || []).flatMap(
      (c) => c.testResults || []
    ).length;

    const criteriaById = new Map(params.criteria.map((c) => [c.id, c]));
    const criteriaByName = new Map(
      params.criteria.map((c) => [c.name.toLowerCase(), c])
    );

    const verifiedCompetencies: EvaluatedCompetencyV4[] = [];

    for (const rawComp of params.parsed.competencies) {
      const matchedSpec =
        (rawComp.id && criteriaById.get(rawComp.id)) ||
        criteriaByName.get(rawComp.name.toLowerCase());

      const weight = matchedSpec ? matchedSpec.weight : rawComp.weight;
      const compId =
        matchedSpec?.id ||
        rawComp.id ||
        rawComp.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");

      const verifiedEvidence: EvaluatedCompetencyV4["evidence"] = [];

      for (const ev of rawComp.evidence || []) {
        if (!validQuestionIds.has(ev.questionId)) {
          issues.push(
            `Competency "${rawComp.name}" cited nonexistent questionId "${ev.questionId}".`
          );
          continue;
        }
        if (!responseTextById.has(ev.responseId)) {
          issues.push(
            `Competency "${rawComp.name}" cited nonexistent responseId "${ev.responseId}".`
          );
          continue;
        }

        const specificSource = responseTextById.get(ev.responseId) || "";
        const quoteValid = this.quoteMatchesStoredEvidence(ev.quote, [specificSource]);
        if (!quoteValid) {
          issues.push(
            `Fabricated or unverified quotation detected for "${rawComp.name}": "${ev.quote.slice(0, 80)}"`
          );
          continue;
        }

        verifiedEvidence.push({
          questionId: ev.questionId,
          responseId: ev.responseId,
          quote: ev.quote,
        });
      }

      if (rawComp.status === "ASSESSED") {
        if (rawComp.rating === null || rawComp.rating < 0 || rawComp.rating > 5) {
          issues.push(`Competency "${rawComp.name}" marked ASSESSED with invalid rating.`);
        } else if (rawComp.rating > 0 && verifiedEvidence.length === 0) {
          issues.push(
            `Competency "${rawComp.name}" rated ${rawComp.rating}/5 without any verified stored transcript/code evidence.`
          );
        }

        // Contradiction / high-risk anomalies
        if ((rawComp.rating ?? 0) >= 4 && totalCandidateWords < 20) {
          contradictionWarnings.push(
            `High rating (${rawComp.rating}/5) assigned for "${rawComp.name}" despite sparse candidate evidence.`
          );
        }
        if (
          matchedSpec?.requiresCodingTask &&
          totalTests > 0 &&
          totalFailedTests === totalTests &&
          (rawComp.rating ?? 0) >= 4
        ) {
          contradictionWarnings.push(
            `Coding correctness rated ${rawComp.rating}/5 even though 0/${totalTests} test cases passed.`
          );
        }
      }

      const rating = rawComp.status === "ASSESSED" ? rawComp.rating : rawComp.status === "SKIPPED" || rawComp.status === "NOT_DEMONSTRATED" ? 0 : null;

      verifiedCompetencies.push({
        id: compId,
        name: matchedSpec?.name || rawComp.name,
        status: rawComp.status,
        rating,
        scoreOutOf100: rating !== null ? Math.round((rating / 5) * 100) : null,
        weight,
        confidence: rawComp.confidence || "MEDIUM",
        supportingQuestions:
          rawComp.supportingQuestions && rawComp.supportingQuestions.length > 0
            ? rawComp.supportingQuestions
            : verifiedEvidence
                .map(
                  (e) =>
                    params.bundle.questions.find((q) => q.questionId === e.questionId)
                      ?.questionText || ""
                )
                .filter(Boolean),
        evidence: verifiedEvidence,
        reasoning: rawComp.reasoning,
        knowledgeGaps: rawComp.knowledgeGaps || [],
        recommendations: rawComp.recommendations || [],
      });
    }

    return {
      valid: issues.length === 0,
      issues,
      contradictionWarnings,
      verifiedCompetencies,
      highRiskNeedsSecondPass: contradictionWarnings.length > 0,
    };
  }

  /**
   * Builds the structured evaluation prompt enforcing strict evidence citation and rubric adherence.
   */
  public static buildEvaluationPrompt(params: {
    bundle: EvaluationEvidenceBundle;
    category: RubricCategory;
    criteria: RubricCriterion[];
    critique?: string;
  }): { systemPrompt: string; userPrompt: string } {
    const systemPrompt = `You are a Principal Assessment Scientist & Technical Hiring Bar-Raiser for Veyrai.
Your task is to perform a strictly evidence-grounded competency evaluation of a candidate interview.

ROLE: ${params.bundle.role}
INTERVIEW TYPE: ${params.bundle.interviewType || "TECHNICAL"}
RUBRIC CATEGORY: ${params.category}
DURATION (MINS): ${params.bundle.durationMinutes ?? "Unknown"}

COMPETENCY RATING SCALE (0-5):
0 = No demonstrated evidence or explicitly failed asked criterion
1 = Very limited understanding with critical errors
2 = Basic understanding with significant gaps
3 = Competent understanding meeting role expectations
4 = Strong understanding and practical application
5 = Exceptional depth verified by concrete technical/code/STAR evidence

STRICT GROUNDING RULES (VIOLATIONS CAUSE HARD REJECTION):
- NEVER invent candidate answers, questions, metrics, or achievements not present below.
- NEVER quote text that does not appear verbatim inside the candidate's responseId record.
- An introduction ("Hello, I'm Dilip. I'm studying engineering.") is NOT technical, coding, or system-design evidence. Mark unassessed technical competencies as "NOT_ASSESSED" with rating null.
- Do NOT reward confident-sounding statements that are technically wrong; explicitly point out mistakes and score accurately (0, 1, or 2).
- Short concise answers that are technically accurate deserve fair credit without penalizing brevity.
- If a question was never asked for a rubric criterion, set status = "NOT_ASSESSED", rating = null.
- If a question WAS asked and the candidate skipped or gave zero answer, set status = "SKIPPED" or "NOT_DEMONSTRATED", rating = 0.
- Proctoring integrity flags are completely separate — NEVER mention or penalize technical score for camera or fullscreen events.
- Evaluate coding criteria ONLY if coding artifacts/tests exist in the bundle.

REQUIRED RUBRIC CRITERIA (weights sum to 100%):
${params.criteria
  .map((c) => `- id: "${c.id}", name: "${c.name}", weight: ${c.weight}%, desc: ${c.description}`)
  .join("\n")}

Return STRICT JSON ONLY conforming to:
{
  "assessmentId": "${params.bundle.assessmentId}",
  "evaluationStatus": "COMPLETED" | "PARTIAL" | "INCOMPLETE" | "INSUFFICIENT_EVIDENCE",
  "competencies": [
    {
      "id": string,
      "name": string,
      "status": "ASSESSED" | "NOT_ASSESSED" | "SKIPPED" | "NOT_DEMONSTRATED" | "INSUFFICIENT_EVIDENCE",
      "rating": number (0..5) | null,
      "weight": number,
      "confidence": "HIGH" | "MEDIUM" | "LOW",
      "supportingQuestions": [string],
      "evidence": [{ "questionId": string, "responseId": string, "quote": "exact verbatim substring from responseId" }],
      "reasoning": string,
      "knowledgeGaps": [string],
      "recommendations": [string]
    }
  ],
  "strengths": [string],
  "knowledgeGaps": [string],
  "recommendations": [string],
  "limitations": [string],
  "executiveSummary": string
}`;

    const serializedEvidence = {
      assessmentId: params.bundle.assessmentId,
      questionsAndAnswers: params.bundle.questions,
      codeArtifacts: (params.bundle.codeArtifacts || []).map((c, idx) => ({
        questionId: `code_task_${idx + 1}`,
        responseId: `code_res_${idx + 1}`,
        language: c.language,
        code: c.code,
        testResults: c.testResults || [],
      })),
      whiteboardState: params.bundle.whiteboardState || null,
      resumeClaims: params.bundle.claims || [],
      projectSummary: params.bundle.projectSummary || null,
    };

    const userPrompt = `${
      params.critique
        ? `PREVIOUS VALIDATION FAILED:\n${params.critique}\nFix every citation and return ONLY valid JSON with verbatim quotes.\n\n`
        : ""
    }STORED INTERVIEW EVIDENCE:\n${JSON.stringify(serializedEvidence, null, 2)}`;

    return { systemPrompt, userPrompt };
  }

  /**
   * Executes primary AI evaluation + quality validation + optional second-pass check + audit logging.
   * Returns null when AI evaluation is unavailable or repeatedly fails validation so caller can
   * invoke the transparent Rule-Based Fallback explicitly.
   */
  public static async runAIEvaluation(params: {
    bundle: EvaluationEvidenceBundle;
    category: RubricCategory;
    criteria: RubricCriterion[];
    executeModelFn?: ModelExecutorFn;
    enableSecondPass?: boolean;
  }): Promise<{
    result: StructuredAIEvaluationResult | null;
    modelErrors: string[];
    validationIssues: string[];
    latencyMs: number;
  }> {
    const startMs = Date.now();
    const modelErrors: string[] = [];
    const allValidationIssues: string[] = [];

    const execFn: ModelExecutorFn =
      params.executeModelFn ||
      (async (req) => {
        const { authorizeExternalLlmExecution, CartesiaPolicyBlockedError } = await import(
          "./cartesiaAIGateway.ts"
        );
        const policyCheck = authorizeExternalLlmExecution({
          workflow: "EMPLOYER_CANDIDATE_SUMMARY",
          requestedProvider: "groq",
        });
        if (!policyCheck.allowed) {
          throw new CartesiaPolicyBlockedError({
            code: policyCheck.code || "EXTERNAL_AI_BLOCKED_BY_CARTESIA_POLICY",
            message: policyCheck.reason,
            workflow: "EMPLOYER_CANDIDATE_SUMMARY",
            requestedProvider: "groq",
            traceId: policyCheck.traceId,
          });
        }
        const { executeMultiModelIntelligence } = await import("./multiModelOrchestrator.ts");
        const mmTask =
          req.task === "DEEP_EVALUATION"
            ? "SCORECARD_EVALUATION"
            : req.task === "FALLBACK_INFERENCE" || req.task === "STANDARD_INTERVIEW_TURN"
            ? "SCORECARD_SECOND_PASS"
            : "SCORECARD_EVALUATION";
        const mmRes = await executeMultiModelIntelligence({
          taskType: mmTask,
          systemPrompt: req.systemPrompt,
          userPrompt: req.userPrompt,
          temperature: req.temperature,
          maxTokens: req.maxTokens,
          requireJson: req.jsonMode ?? true,
        });
        if (mmRes.ok && mmRes.content) {
          return {
            content: mmRes.content,
            provider: mmRes.provider,
            model: mmRes.model,
            latencyMs: mmRes.latencyMs,
            isFree: true,
          };
        }
        return AIProviderRouter.executeChat({
          task: req.task,
          systemPrompt: req.systemPrompt,
          userPrompt: req.userPrompt,
          temperature: req.temperature,
          maxTokens: req.maxTokens,
          jsonMode: req.jsonMode,
        });
      });

    let lastCritique: string | undefined;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const { systemPrompt, userPrompt } = this.buildEvaluationPrompt({
        bundle: params.bundle,
        category: params.category,
        criteria: params.criteria,
        critique: lastCritique,
      });

      try {
        const aiRes = await execFn({
          task: attempt === 1 ? "DEEP_EVALUATION" : "FALLBACK_INFERENCE",
          systemPrompt,
          userPrompt,
          temperature: 0.1,
          maxTokens: 2200,
          jsonMode: true,
        });

        const schemaValidation = AIQualityEvaluator.validateStructuredOutput({
          workflow: "EMPLOYER_CANDIDATE_SUMMARY",
          rawOutput: aiRes.content,
          schema: AIEvaluationOutputSchema,
        });

        if (!schemaValidation.valid || !schemaValidation.data) {
          allValidationIssues.push(...schemaValidation.issues);
          lastCritique = schemaValidation.issues.join("; ");
          continue;
        }

        const evidenceCheck = this.verifyAIOutputAgainstBundle({
          parsed: schemaValidation.data,
          criteria: params.criteria,
          bundle: params.bundle,
        });

        if (!evidenceCheck.valid) {
          allValidationIssues.push(...evidenceCheck.issues);
          lastCritique = evidenceCheck.issues.join("; ");
          continue;
        }

        let finalCompetencies = evidenceCheck.verifiedCompetencies;
        let secondPassRun = false;
        let evalSource: StructuredAIEvaluationResult["evaluationSource"] = "AI_PRIMARY";
        let finalModel = aiRes.model;
        let finalProvider = aiRes.provider;

        // Second-Pass Validation on high-risk contradictions if requested/triggered
        if (
          (params.enableSecondPass ?? true) &&
          evidenceCheck.highRiskNeedsSecondPass &&
          attempt === 1
        ) {
          secondPassRun = true;
          try {
            const verifyPrompt = this.buildEvaluationPrompt({
              bundle: params.bundle,
              category: params.category,
              criteria: params.criteria,
              critique: `SECOND-PASS AUDIT REQUIRED DUE TO CONTRADICTIONS: ${evidenceCheck.contradictionWarnings.join(
                "; "
              )}. Verify ratings strictly match code tests & evidence.`,
            });
            const secondRes = await execFn({
              task: "STANDARD_INTERVIEW_TURN",
              systemPrompt: verifyPrompt.systemPrompt,
              userPrompt: verifyPrompt.userPrompt,
              temperature: 0.05,
              maxTokens: 2000,
              jsonMode: true,
            });
            const secondSchema = AIQualityEvaluator.validateStructuredOutput({
              workflow: "EMPLOYER_CANDIDATE_SUMMARY",
              rawOutput: secondRes.content,
              schema: AIEvaluationOutputSchema,
            });
            if (secondSchema.valid && secondSchema.data) {
              const secondEvidence = this.verifyAIOutputAgainstBundle({
                parsed: secondSchema.data,
                criteria: params.criteria,
                bundle: params.bundle,
              });
              if (secondEvidence.valid) {
                finalCompetencies = secondEvidence.verifiedCompetencies;
                evalSource = "AI_SECOND_PASS_VERIFIED";
                finalModel = `${aiRes.model} -> ${secondRes.model}`;
                finalProvider = `${aiRes.provider} + ${secondRes.provider}`;
              }
            }
          } catch (spErr: any) {
            modelErrors.push(`Second pass skipped: ${spErr?.message || "error"}`);
          }
        }

        // Deterministic Server-Side Fair Aggregation (never trust raw arithmetic from LLM)
        const fairMath = RubricBuilder.computeFairScore({
          competencies: finalCompetencies,
        });

        const resolvedStatus: StructuredAIEvaluationResult["evaluationStatus"] =
          fairMath.insufficientCoverage
            ? fairMath.assessedCount === 0
              ? "INCOMPLETE"
              : "INSUFFICIENT_EVIDENCE"
            : schemaValidation.data.evaluationStatus === "INCOMPLETE" ||
              schemaValidation.data.evaluationStatus === "INSUFFICIENT_EVIDENCE"
            ? schemaValidation.data.evaluationStatus
            : fairMath.assessedWeightPct < 75
            ? "PARTIAL"
            : "COMPLETED";

        const resolvedScore =
          resolvedStatus === "INCOMPLETE" || resolvedStatus === "INSUFFICIENT_EVIDENCE"
            ? null
            : fairMath.overallScore;

        const latencyMs = Date.now() - startMs;
        const output: StructuredAIEvaluationResult = {
          assessmentId: params.bundle.assessmentId,
          evaluationVersion: EVALUATION_VERSION,
          evaluationSource: evalSource,
          fallbackActivated: false,
          evaluationProvider: finalProvider,
          evaluationModel: finalModel,
          evaluationTimestamp: new Date().toISOString(),
          latencyMs,
          rubricCategory: params.category,
          evaluationStatus: resolvedStatus,
          assessmentCoverage: fairMath.assessedWeightPct,
          overallScore: resolvedScore,
          scoreConfidence: fairMath.scoreConfidence,
          competencies: finalCompetencies,
          strengths: schemaValidation.data.strengths || [],
          knowledgeGaps: schemaValidation.data.knowledgeGaps || [],
          recommendations: schemaValidation.data.recommendations || [],
          limitations: [
            ...(schemaValidation.data.limitations || []),
            ...evidenceCheck.contradictionWarnings,
          ],
          executiveSummary: schemaValidation.data.executiveSummary,
          validationIssues: allValidationIssues,
          secondPassRun,
          modelErrors,
        };

        await this.recordAuditLog(output).catch(() => {});
        return {
          result: output,
          modelErrors,
          validationIssues: allValidationIssues,
          latencyMs,
        };
      } catch (err: any) {
        modelErrors.push(err?.message || "AI provider failed");
        lastCritique = err?.message;
      }
    }

    const totalLatency = Date.now() - startMs;
    await AIQualityEvaluator.recordValidationFailure({
      workflow: "EMPLOYER_CANDIDATE_SUMMARY",
      provider: "AIProviderRouter",
      model: "deep-eval",
      issues: [...modelErrors, ...allValidationIssues],
      interviewId: params.bundle.assessmentId,
    }).catch(() => {});

    return {
      result: null,
      modelErrors,
      validationIssues: allValidationIssues,
      latencyMs: totalLatency,
    };
  }

  public static async recordAuditLog(res: StructuredAIEvaluationResult): Promise<void> {
    try {
      const id = `evlog_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
      await db.$executeRawUnsafe(
        `INSERT INTO "AIEvaluationAuditLog" (
          "id", "interviewId", "evaluationVersion", "evaluationSource", "evaluationStatus",
          "provider", "modelId", "overallScore", "evidenceCoveragePct", "scoreConfidence",
          "latencyMs", "validationPassed", "validationIssues", "secondPassRun", "fallbackReason"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        id,
        res.assessmentId,
        res.evaluationVersion,
        res.evaluationSource,
        res.evaluationStatus,
        res.evaluationProvider,
        res.evaluationModel,
        res.overallScore,
        res.assessmentCoverage,
        res.scoreConfidence,
        res.latencyMs,
        res.validationIssues.length === 0,
        JSON.stringify(res.validationIssues),
        res.secondPassRun,
        res.fallbackActivated ? res.fallbackLabel || "AI_UNAVAILABLE" : null
      );
    } catch {
      // Non-blocking telemetry
    }
  }
}
