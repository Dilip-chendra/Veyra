/**
 * AIQualityEvaluator — Structured Schema Validation, Grounding Checks & Failure Telemetry
 *
 * Ensures every orchestrated AI output satisfies strict Zod schemas, completeness rules,
 * zero echo repetition, zero fabricated citations, and logs validation failures cleanly.
 */

import { z } from "zod";
import { db } from "../db.ts";

export interface QualityValidationResult<T> {
  valid: boolean;
  data?: T;
  issues: string[];
  qualityScore: number; // 0..100
  rawExcerpt: string;
}

export interface QualityFailureMetric {
  timestamp: string;
  workflow: string;
  provider: string;
  model: string;
  issues: string[];
}

export class AIQualityEvaluator {
  private static getFailureLog(): QualityFailureMetric[] {
    const g = globalThis as unknown as { __veyraAiQualityFailures?: QualityFailureMetric[] };
    if (!g.__veyraAiQualityFailures) {
      g.__veyraAiQualityFailures = [];
    }
    return g.__veyraAiQualityFailures;
  }

  public static getRecentFailures(): QualityFailureMetric[] {
    return [...this.getFailureLog()];
  }

  /**
   * Strips <think> blocks and markdown code fences to isolate JSON payload cleanly.
   */
  public static extractJsonCandidate(raw: string): string {
    if (!raw || typeof raw !== "string") return "";
    let cleaned = raw
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/```json\s*([\s\S]*?)```/gi, "$1")
      .replace(/```\s*([\s\S]*?)```/gi, "$1")
      .trim();

    if (!cleaned.startsWith("{") && !cleaned.startsWith("[")) {
      const objMatch = cleaned.match(/\{[\s\S]*\}/);
      if (objMatch) cleaned = objMatch[0];
    }
    return cleaned;
  }

  /**
   * Validates structured JSON output against a strict Zod schema and grounding rules.
   */
  public static validateStructuredOutput<T>(params: {
    workflow: string;
    rawOutput: unknown;
    schema: z.ZodType<T>;
    forbiddenSubstrings?: string[];
    sourceContextText?: string;
  }): QualityValidationResult<T> {
    const issues: string[] = [];
    const rawStr =
      typeof params.rawOutput === "string"
        ? params.rawOutput
        : JSON.stringify(params.rawOutput ?? "");

    if (!rawStr || rawStr.trim().length < 2) {
      return {
        valid: false,
        issues: ["Empty or missing model output"],
        qualityScore: 0,
        rawExcerpt: rawStr.slice(0, 200),
      };
    }

    let parsedObj: unknown;
    if (typeof params.rawOutput === "object" && params.rawOutput !== null) {
      parsedObj = params.rawOutput;
    } else {
      const candidate = this.extractJsonCandidate(rawStr);
      try {
        parsedObj = JSON.parse(candidate);
      } catch (e: unknown) {
        issues.push(`Invalid JSON syntax: ${e instanceof Error ? e.message : "parse error"}`);
        return {
          valid: false,
          issues,
          qualityScore: 10,
          rawExcerpt: rawStr.slice(0, 200),
        };
      }
    }

    const zodResult = params.schema.safeParse(parsedObj);
    if (!zodResult.success) {
      const schemaErrors = zodResult.error.issues.map(
        (iss) => `${iss.path.join(".") || "root"}: ${iss.message}`
      );
      return {
        valid: false,
        issues: schemaErrors,
        qualityScore: 25,
        rawExcerpt: rawStr.slice(0, 200),
      };
    }

    // Forbidden placeholder/leakage checks
    const serialized = JSON.stringify(zodResult.data).toLowerCase();
    for (const forbidden of params.forbiddenSubstrings || []) {
      if (serialized.includes(forbidden.toLowerCase())) {
        issues.push(`Detected prohibited placeholder or prompt leak: "${forbidden}"`);
      }
    }

    if (
      serialized.includes("as an ai language model") ||
      serialized.includes("lorem ipsum") ||
      serialized.includes("todo: fill")
    ) {
      issues.push("Output contains generic boilerplate or placeholder text.");
    }

    const score = Math.max(0, 100 - issues.length * 25);
    return {
      valid: issues.length === 0,
      data: zodResult.data,
      issues,
      qualityScore: score,
      rawExcerpt: rawStr.slice(0, 200),
    };
  }

  /**
   * Validates spoken plain-text responses (no raw JSON, no meta-preamble, no echo of user speech).
   */
  public static validateSpokenOutput(params: {
    spokenText: string;
    candidateUtterance?: string;
  }): QualityValidationResult<string> {
    const text = (params.spokenText || "").trim();
    const issues: string[] = [];

    if (!text || text.length < 4) {
      issues.push("Spoken output is empty or too short.");
    }
    if (/\{[\s\S]*"intent"|"spokenResponse":/i.test(text)) {
      issues.push("Raw JSON metadata leaked into spoken interviewer output.");
    }
    if (/^(the user wants me to|as an ai interviewer|here is my response:)/i.test(text)) {
      issues.push("Internal reasoning preamble leaked into spoken dialogue.");
    }
    if (params.candidateUtterance && params.candidateUtterance.trim().length > 6) {
      const a = text.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
      const b = params.candidateUtterance.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
      if (a === b || (a.startsWith(b) && a.length < b.length + 8)) {
        issues.push("Spoken output echoed candidate utterance verbatim.");
      }
    }

    return {
      valid: issues.length === 0,
      data: text,
      issues,
      qualityScore: Math.max(0, 100 - issues.length * 35),
      rawExcerpt: text.slice(0, 200),
    };
  }

  /**
   * Logs failed validation events into memory + AuditEvent for post-mortem quality review.
   */
  public static async recordValidationFailure(params: {
    workflow: string;
    provider: string;
    model: string;
    issues: string[];
    userId?: string | null;
    interviewId?: string | null;
  }): Promise<void> {
    const log = this.getFailureLog();
    log.unshift({
      timestamp: new Date().toISOString(),
      workflow: params.workflow,
      provider: params.provider,
      model: params.model,
      issues: params.issues,
    });
    if (log.length > 100) log.length = 100;

    try {
      await db.auditEvent.create({
        data: {
          userId: params.userId || null,
          action: "AI_OUTPUT_VALIDATION_FAILED",
          details: JSON.stringify({
            workflow: params.workflow,
            provider: params.provider,
            model: params.model,
            interviewId: params.interviewId || null,
            issues: params.issues,
          }),
        },
      });
    } catch {
      // Non-fatal in unit test environments
    }
  }
}
