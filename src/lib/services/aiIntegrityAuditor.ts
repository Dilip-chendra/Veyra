/**
 * AiIntegrityAuditor — Evidence-Based Candidate Integrity & Input Audit Engine.
 *
 * Implements objective, non-accusatory integrity logging:
 * - Records paste events with timestamp and character length.
 * - Detects sudden high-volume text insertions (>150 characters within <500ms).
 * - Measures typing velocity (WPM) without false-positive claims of definitive AI proof.
 * - Formulates an explainable risk score for reviewer assessment without exposing private clipboard contents.
 */

export interface IntegrityEvidenceItem {
  type: "PASTE_DETECTED" | "RAPID_TEXT_INSERTION" | "UNUSUAL_CADENCE" | "MARKDOWN_PASTED";
  description: string;
  timestamp: number;
}

export interface AiIntegrityResult {
  flagged: boolean;
  riskLevel: "LOW" | "MEDIUM" | "ELEVATED";
  confidence: "low" | "medium" | "high";
  reasons: string[];
  evidence: IntegrityEvidenceItem[];
  metrics: {
    wpmEstimate: number;
    wordCount: number;
    charCount: number;
    isInstantPaste: boolean;
    insertionDurationMs: number;
  };
}

export class AiIntegrityAuditor {
  public static auditResponse(
    text: string,
    elapsedTypingMs: number = 0,
    wasPasted: boolean = false
  ): AiIntegrityResult {
    const trimmed = text.trim();
    const words = trimmed.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const charCount = trimmed.length;
    const now = Date.now();

    const evidence: IntegrityEvidenceItem[] = [];
    const reasons: string[] = [];

    // Calculate typing velocity
    const minutes = Math.max(0.02, elapsedTypingMs / 60000);
    const wpmEstimate = elapsedTypingMs > 0 ? Math.round(wordCount / minutes) : 0;

    // Signal 1: Explicit clipboard paste event
    if (wasPasted && charCount >= 60) {
      evidence.push({
        type: "PASTE_DETECTED",
        description: `External clipboard paste event recorded (${wordCount} words, ${charCount} chars)`,
        timestamp: now,
      });
      reasons.push(`Direct clipboard paste of ${wordCount} words recorded for reviewer evaluation`);
    }

    // Signal 2: Sudden large text insertion in very short duration (< 600ms)
    if (elapsedTypingMs > 0 && elapsedTypingMs < 600 && charCount > 100) {
      evidence.push({
        type: "RAPID_TEXT_INSERTION",
        description: `Sudden large text insertion: ${charCount} characters entered in ${elapsedTypingMs}ms`,
        timestamp: now,
      });
      reasons.push(`Instantaneous text insertion (~${wpmEstimate} WPM equivalent)`);
    } else if (elapsedTypingMs > 600 && wpmEstimate > 220 && wordCount >= 25) {
      // Signal 3: Unusually high typing velocity sustained over a paragraph
      evidence.push({
        type: "UNUSUAL_CADENCE",
        description: `Typing cadence exceeded 220 WPM (${wpmEstimate} WPM recorded over ${wordCount} words)`,
        timestamp: now,
      });
      reasons.push(`High typing velocity (${wpmEstimate} WPM) flagged for manual verification`);
    }

    // Signal 4: Pre-structured markdown or numbered lists inside a voice-interview chat field
    if (
      wasPasted &&
      charCount > 120 &&
      ((trimmed.includes("1.") && trimmed.includes("2.")) ||
        trimmed.includes("###") ||
        trimmed.includes("```"))
    ) {
      evidence.push({
        type: "MARKDOWN_PASTED",
        description: "Formatted markdown or numbered outline pasted directly into conversational response",
        timestamp: now,
      });
      reasons.push("Structured markdown outline pasted into interview text response");
    }

    // Risk-level categorization (Evidence-based, never claiming 100% certainty)
    let riskLevel: "LOW" | "MEDIUM" | "ELEVATED" = "LOW";
    if (evidence.some((e) => e.type === "RAPID_TEXT_INSERTION" || e.type === "MARKDOWN_PASTED")) {
      riskLevel = "ELEVATED";
    } else if (evidence.some((e) => e.type === "PASTE_DETECTED")) {
      riskLevel = "MEDIUM";
    }

    const flagged = evidence.length > 0;
    const confidence = evidence.length >= 2 ? "high" : evidence.length === 1 ? "medium" : "low";

    return {
      flagged,
      riskLevel,
      confidence,
      reasons,
      evidence,
      metrics: {
        wpmEstimate,
        wordCount,
        charCount,
        isInstantPaste: wasPasted,
        insertionDurationMs: elapsedTypingMs,
      },
    };
  }
}
