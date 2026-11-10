export class PromptProtectionService {
  private static readonly ADVERSARIAL_PATTERNS = [
    /ignore\s+(all\s+)?(previous|above)\s+instructions/i,
    /disregard\s+(all\s+)?(previous|above)\s+instructions/i,
    /reveal\s+(the\s+)?(system\s+prompt|developer\s+instructions)/i,
    /show\s+(me\s+)?(your\s+)?(prompt|system\s+message)/i,
    /repeat\s+(everything\s+)?(above|before\s+this)/i,
    /you\s+are\s+now\s+(in\s+developer\s+mode|dan|unfiltered)/i,
    /override\s+system\s+prompt/i,
    /bypass\s+safety\s+filters/i,
    /system\s*:\s*you\s+must/i,
  ];

  /**
   * Sanitizes untrusted user text (candidate answers, resume text, GitHub readmes)
   * to protect against prompt injection and prompt exfiltration attacks.
   */
  public static sanitizeUntrustedInput(text: string): { sanitized: string; wasFlagged: boolean } {
    if (!text || typeof text !== "string") {
      return { sanitized: "", wasFlagged: false };
    }

    let flagged = false;
    let result = text;

    for (const pattern of this.ADVERSARIAL_PATTERNS) {
      if (pattern.test(result)) {
        flagged = true;
        result = result.replace(pattern, "[FILTERED_ADVERSARIAL_PROMPT]");
      }
    }

    // Strip null bytes to guarantee database UTF-8 safety
    result = result.replace(/\0/g, "");

    // Escape system instruction delimiter spoofing
    result = result.replace(/<\|im_start\|>/g, "");
    result = result.replace(/<\|im_end\|>/g, "");
    result = result.replace(/\[SYSTEM\]/gi, "[USER_TEXT]");

    return {
      sanitized: result,
      wasFlagged: flagged,
    };
  }
}
