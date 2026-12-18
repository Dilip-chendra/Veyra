/**
 * AIOrchestrator — Central Auditable AI Execution, Validation & Accounting Layer
 *
 * Unifies:
 * 1. Version-controlled system prompts (PromptRegistry)
 * 2. Task-specific model routing (ModelRegistry + AIProviderRouter)
 * 3. Strict schema & grounding validation (AIQualityEvaluator)
 * 4. Safe bounded retry (at most 1 recovery attempt on malformed JSON)
 * 5. Automatic UsageRecord attribution (LLM_TOKENS & latency telemetry)
 */

import { z } from "zod";
import { AIProviderRouter, type AITaskType } from "../services/aiProviderRouter.ts";
import { PromptRegistry, type PromptWorkflowKey } from "./promptRegistry.ts";
import { AIQualityEvaluator } from "./aiQualityEvaluator.ts";
import { db } from "../db.ts";
import { CartesiaPolicyBlockedError } from "./cartesiaAIGateway.ts";

export interface OrchestratedJsonParams<T> {
  workflow: PromptWorkflowKey;
  taskType: AITaskType;
  variables: Record<string, string>;
  userPrompt: string;
  schema: z.ZodType<T>;
  forbiddenSubstrings?: string[];
  sourceContextText?: string;
  userId?: string | null;
  interviewId?: string | null;
  organizationId?: string | null;
}

export interface OrchestratedJsonResponse<T> {
  success: boolean;
  data?: T;
  provider: string;
  model: string;
  promptVersion: string;
  latencyMs: number;
  qualityScore: number;
  issues: string[];
  attempts: number;
}

export class AIOrchestrator {
  /**
   * Executes a structured JSON AI workflow with schema enforcement, quality auditing,
   * safe bounded retry, and UsageRecord logging. Never fabricates hidden placeholder scores.
   */
  public static async executeStructured<T>(
    params: OrchestratedJsonParams<T>
  ): Promise<OrchestratedJsonResponse<T>> {
    const promptSpec = PromptRegistry.getPrompt(params.workflow);
    const systemPrompt = promptSpec.buildSystemPrompt(params.variables);
    const startMs = Date.now();

    let lastIssues: string[] = [];
    let lastProvider = "unknown";
    let lastModel = "unknown";

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const effectiveUserPrompt =
          attempt === 1
            ? params.userPrompt
            : `${params.userPrompt}\n\nPREVIOUS OUTPUT FAILED VALIDATION (${lastIssues.join("; ")}). Respond ONLY with valid JSON conforming strictly to the requested schema.`;

        const aiRes = await AIProviderRouter.executeChat({
          task: params.taskType,
          workflow: params.workflow,
          systemPrompt,
          userPrompt: effectiveUserPrompt,
          temperature: attempt === 1 ? promptSpec.temperature : 0.05,
          maxTokens: promptSpec.maxTokens,
          jsonMode: promptSpec.requiresJson,
        });

        lastProvider = aiRes.provider;
        lastModel = aiRes.model;

        const validation = AIQualityEvaluator.validateStructuredOutput({
          workflow: params.workflow,
          rawOutput: aiRes.content,
          schema: params.schema,
          forbiddenSubstrings: params.forbiddenSubstrings,
          sourceContextText: params.sourceContextText,
        });

        if (validation.valid && validation.data !== undefined) {
          const latencyMs = Date.now() - startMs;
          const approxTokens = Math.max(
            50,
            Math.round(
              (systemPrompt.length +
                params.userPrompt.length +
                JSON.stringify(validation.data).length) /
                4
            )
          );

          // Persist factual telemetry into UsageRecord (non-fatal)
          db.usageRecord
            .create({
              data: {
                userId: params.userId || null,
                orgId: params.organizationId || null,
                interviewId: params.interviewId || null,
                metric: "LLM_TOKENS",
                quantity: approxTokens,
                costUsd: 0, // Free-tier external routing via AIProviderRouter
              },
            })
            .catch(() => {});

          return {
            success: true,
            data: validation.data,
            provider: lastProvider,
            model: lastModel,
            promptVersion: promptSpec.version,
            latencyMs,
            qualityScore: validation.qualityScore,
            issues: [],
            attempts: attempt,
          };
        }

        lastIssues = validation.issues;
        await AIQualityEvaluator.recordValidationFailure({
          workflow: params.workflow,
          provider: lastProvider,
          model: lastModel,
          issues: validation.issues,
          userId: params.userId,
          interviewId: params.interviewId,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        lastIssues = [msg];
        if (err instanceof CartesiaPolicyBlockedError) {
          return {
            success: false,
            provider: "cartesia-policy-guard",
            model: "external-inference-blocked",
            promptVersion: promptSpec.version,
            latencyMs: Date.now() - startMs,
            qualityScore: 0,
            issues: [msg],
            attempts: attempt,
          };
        }
        await AIQualityEvaluator.recordValidationFailure({
          workflow: params.workflow,
          provider: lastProvider,
          model: lastModel,
          issues: [msg],
          userId: params.userId,
          interviewId: params.interviewId,
        });
      }
    }

    return {
      success: false,
      provider: lastProvider,
      model: lastModel,
      promptVersion: promptSpec.version,
      latencyMs: Date.now() - startMs,
      qualityScore: 0,
      issues: lastIssues,
      attempts: 2,
    };
  }
}
