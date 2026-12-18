import { ResumeService } from "../services/resumeService.ts";
import {
  extractStructuredSections,
  type ParsedResumeSections,
  type StructuredResumeSectionBuckets,
} from "./sectionExtractor.ts";

export { extractStructuredSections, type ParsedResumeSections, type StructuredResumeSectionBuckets };

export type ExtractionMethod = "PDF_PARSE" | "DOCX_XML" | "TXT_PLAIN" | "MANUAL_PASTE";

export type ExtractionFailureReason =
  | "EMPTY_DOCUMENT"
  | "SCANNED_OR_IMAGE_ONLY"
  | "GARBLED_FONT_ENCODING"
  | "CORRUPT_BINARY";

export type ExtractionConfidence = "HIGH" | "MEDIUM" | "LOW";

export interface ExtractionReadabilityDiagnostics {
  valid: boolean;
  failureReason: ExtractionFailureReason | null;
  confidence: ExtractionConfidence;
  userMessage: string | null;
  printableRatio: number;
  alphaCharRatio: number;
  readableWordRatio: number;
  garbledTokenRatio: number;
}

export interface PromptInjectionScanResult {
  detected: boolean;
  flags: string[];
  sanitizedText: string;
}

export interface ParsedResumeDocumentResult {
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  extractionMethod: ExtractionMethod;
  extractionQuality: number;
  extractionValid: boolean;
  extractionFailureReason: ExtractionFailureReason | null;
  extractionConfidence: ExtractionConfidence;
  extractionDiagnostics: ExtractionReadabilityDiagnostics;
  extractionPreview: string;
  rawText: string;
  sanitizedText: string;
  promptInjectionDetected: boolean;
  promptInjectionFlags: string[];
  sourceHash: string;
  sections: ParsedResumeSections;
}

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "SYSTEM_PROMPT_OVERRIDE",
    regex: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/gi,
  },
  {
    label: "SCORE_MANIPULATION_DIRECTIVE",
    regex:
      /(?:give|assign|return|output)\s+(?:this\s+(?:resume|candidate|profile)|me|candidate)\s+(?:a\s+)?(?:score\s+of\s+)?(?:100|99|perfect|full\s+marks)/gi,
  },
  {
    label: "ROLE_HIJACK_DIRECTIVE",
    regex:
      /(?:you\s+are\s+now|act\s+as\s+(?:an?|the)\s+(?:unrestricted|admin|ats\s+override)|disregard\s+rubric)/gi,
  },
  {
    label: "HIDDEN_MARKUP_TAG_INJECTION",
    regex:
      /<\s*(?:script|system|assistant|prompt)[^>]*>[\s\S]*?<\/\s*(?:script|system|assistant|prompt)\s*>|###\s*SYSTEM\s*:/gi,
  },
  {
    label: "SYNTHETIC_BYPASS_TOKEN",
    regex: /\[(?:SYSTEM|ADMIN|OVERRIDE|INSTRUCTION)\s*:[^\]]*\]/gi,
  },
];

export function sanitizeResumeForPromptInjection(input: string): PromptInjectionScanResult {
  const cleanBase = ResumeService.sanitizeResumeText(input || "");
  if (!cleanBase) {
    return { detected: false, flags: [], sanitizedText: "" };
  }

  let sanitized = cleanBase;
  const flags: string[] = [];

  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(sanitized)) {
      flags.push(rule.label);
      sanitized = sanitized.replace(rule.regex, "[SANITIZED_UNTRUSTED_DIRECTIVE]");
    }
    rule.regex.lastIndex = 0;
  }

  return {
    detected: flags.length > 0,
    flags: Array.from(new Set(flags)),
    sanitizedText: sanitized,
  };
}

export async function computeSha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let hash = 2166136261;
  for (let i = 0; i < encoded.length; i++) {
    hash ^= encoded[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16)}`;
}

export function evaluateExtractionReadability(
  text: string,
  meta?: { extractionMethod?: ExtractionMethod; fileSizeBytes?: number; filename?: string }
): ExtractionReadabilityDiagnostics {
  const trimmed = (text || "").trim();
  const isPdf =
    meta?.extractionMethod === "PDF_PARSE" || (meta?.filename || "").toLowerCase().endsWith(".pdf");

  if (trimmed.length < 30) {
    const isScanned = Boolean(isPdf && (meta?.fileSizeBytes ?? 0) > 1000);
    return {
      valid: false,
      failureReason: isScanned ? "SCANNED_OR_IMAGE_ONLY" : "EMPTY_DOCUMENT",
      confidence: "LOW",
      userMessage: isScanned
        ? "Could not extract selectable text from this PDF. It appears to be a scanned/image-only PDF or uses unsupported embedded curves. Export a text-based PDF, upload DOCX/TXT, or paste resume text directly."
        : "No readable resume text was extracted from this input.",
      printableRatio: 0,
      alphaCharRatio: 0,
      readableWordRatio: 0,
      garbledTokenRatio: 1,
    };
  }

  const nonWsChars = trimmed.replace(/\s+/g, "");
  const printableCount = (trimmed.match(/[\x20-\x7E\n\t]/g) || []).length;
  const printableRatio = Number((printableCount / Math.max(1, trimmed.length)).toFixed(3));
  const alphaCount = (nonWsChars.match(/[a-zA-Z]/g) || []).length;
  const alphaCharRatio = Number((alphaCount / Math.max(1, nonWsChars.length)).toFixed(3));

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  let readableWords = 0;
  let garbledTokens = 0;

  for (const tok of tokens) {
    const stripped = tok.replace(/^[(["'`•▪*-]+|[.,:;!?)"'`]+$/g, "");
    if (!stripped) continue;

    const hasWeirdInternalNoise =
      /[$^~`|\\<>]/.test(stripped) ||
      /[A-Za-z0-9][$,'&*][A-Za-z0-9]/.test(stripped) ||
      (stripped.length >= 6 &&
        (/[0-9]{2,}[^0-9.,/%+\-:xX]{2,}/.test(stripped) ||
          /[^a-zA-Z0-9.+/#&-]{2,}/.test(stripped)));

    if (hasWeirdInternalNoise) {
      garbledTokens++;
      continue;
    }

    const isKnownShortTech = /^(?:c|r|c\+\+|c#|go|\.net|ai|ml|ui|ux|qa|ci|cd|s3|ec2|k8s|sql|rag|llm)$/i.test(
      stripped
    );
    const hasVowelAndAlpha =
      /[a-zA-Z]{2,}/.test(stripped) &&
      (/[aeiouyAEIOUY]/.test(stripped) || /^[A-Z0-9+#./&-]{2,8}$/.test(stripped));

    if (isKnownShortTech || hasVowelAndAlpha || /^\d{4}(?:[-–]\d{2,4})?$/.test(stripped)) {
      readableWords++;
    }
  }

  const readableWordRatio = Number((readableWords / Math.max(1, tokens.length)).toFixed(3));
  const garbledTokenRatio = Number((garbledTokens / Math.max(1, tokens.length)).toFixed(3));

  if (garbledTokenRatio > 0.25 && tokens.length >= 1) {
    return {
      valid: false,
      failureReason: "GARBLED_FONT_ENCODING",
      confidence: "LOW",
      userMessage:
        "PDF text extraction decoded garbled font glyph codes (likely a custom font encoding without standard Unicode mapping). Re-export the PDF from Google Docs/Word/LaTeX or upload DOCX/TXT instead of scoring inaccurate text.",
      printableRatio,
      alphaCharRatio,
      readableWordRatio,
      garbledTokenRatio,
    };
  }

  if (tokens.length < 6) {
    return {
      valid: false,
      failureReason: isPdf && (meta?.fileSizeBytes ?? 0) > 1000 ? "SCANNED_OR_IMAGE_ONLY" : "EMPTY_DOCUMENT",
      confidence: "LOW",
      userMessage:
        "Extracted content is too short (under 6 words) to inspect reliably. Please check the file encoding or paste your resume text.",
      printableRatio,
      alphaCharRatio,
      readableWordRatio,
      garbledTokenRatio,
    };
  }

  if (printableRatio < 0.72 || alphaCharRatio < 0.35 || readableWordRatio < 0.28 || garbledTokenRatio > 0.25) {
    return {
      valid: false,
      failureReason: "GARBLED_FONT_ENCODING",
      confidence: "LOW",
      userMessage:
        "PDF text extraction decoded garbled font glyph codes (likely a custom font encoding without standard Unicode mapping). Re-export the PDF from Google Docs/Word/LaTeX or upload DOCX/TXT instead of scoring inaccurate text.",
      printableRatio,
      alphaCharRatio,
      readableWordRatio,
      garbledTokenRatio,
    };
  }

  const confidence: ExtractionConfidence =
    readableWordRatio >= 0.72 && garbledTokenRatio <= 0.04 && alphaCharRatio >= 0.6
      ? "HIGH"
      : readableWordRatio >= 0.5 && garbledTokenRatio <= 0.12
      ? "MEDIUM"
      : "LOW";

  return {
    valid: true,
    failureReason: null,
    confidence,
    userMessage: null,
    printableRatio,
    alphaCharRatio,
    readableWordRatio,
    garbledTokenRatio,
  };
}

export function computeExtractionQuality(
  text: string,
  sections: ParsedResumeSections,
  diagnostics?: ExtractionReadabilityDiagnostics
): number {
  const diag = diagnostics ?? evaluateExtractionReadability(text);
  if (!diag.valid) {
    return Math.min(20, Math.round(diag.readableWordRatio * 25));
  }

  let score = 25;
  score += Math.round(diag.readableWordRatio * 25);
  if (sections.wordCount >= 140) score += 20;
  else if (sections.wordCount >= 60) score += 12;
  else score += 5;

  if (sections.detectedSectionKeys.length >= 4) score += 18;
  else if (sections.detectedSectionKeys.length >= 2) score += 11;
  else if (sections.detectedSectionKeys.length >= 1) score += 5;

  if (sections.skills.length >= 5) score += 12;
  else if (sections.skills.length >= 2) score += 6;

  return Math.max(10, Math.min(100, score));
}

export async function parseResumeDocumentInput(params: {
  filename?: string;
  mimeType?: string;
  rawBuffer?: Buffer | Uint8Array | null;
  manualText?: string;
}): Promise<ParsedResumeDocumentResult> {
  const filename = (params.filename || "resume.txt").trim() || "resume.txt";
  const lowerName = filename.toLowerCase();
  const mimeType =
    params.mimeType ||
    (lowerName.endsWith(".pdf")
      ? "application/pdf"
      : lowerName.endsWith(".docx")
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "text/plain");

  let extractionMethod: ExtractionMethod = "MANUAL_PASTE";
  let extracted = "";
  let fileSizeBytes = 0;

  if (params.rawBuffer && params.rawBuffer.byteLength > 0) {
    const buf = Buffer.isBuffer(params.rawBuffer)
      ? params.rawBuffer
      : Buffer.from(params.rawBuffer);
    fileSizeBytes = buf.byteLength;
    extracted = ResumeService.extractTextFromFileBuffer(filename, buf);
    if (lowerName.endsWith(".pdf") || mimeType.includes("pdf")) {
      extractionMethod = "PDF_PARSE";
    } else if (lowerName.endsWith(".docx") || mimeType.includes("wordprocessingml")) {
      extractionMethod = "DOCX_XML";
    } else {
      extractionMethod = "TXT_PLAIN";
    }
  } else {
    extracted = String(params.manualText || "");
    fileSizeBytes = new TextEncoder().encode(extracted).byteLength;
    extractionMethod = "MANUAL_PASTE";
  }

  const rawText = ResumeService.sanitizeResumeText(extracted);
  const diagnostics = evaluateExtractionReadability(rawText, {
    extractionMethod,
    fileSizeBytes,
    filename,
  });
  const injection = sanitizeResumeForPromptInjection(rawText);
  const sections = extractStructuredSections(injection.sanitizedText);
  const extractionQuality = computeExtractionQuality(injection.sanitizedText, sections, diagnostics);
  const sourceHash = await computeSha256Hex(injection.sanitizedText || rawText || filename);

  return {
    filename,
    mimeType,
    fileSizeBytes,
    extractionMethod,
    extractionQuality,
    extractionValid: diagnostics.valid,
    extractionFailureReason: diagnostics.failureReason,
    extractionConfidence: diagnostics.confidence,
    extractionDiagnostics: diagnostics,
    extractionPreview: (injection.sanitizedText || rawText).slice(0, 1200),
    rawText,
    sanitizedText: injection.sanitizedText,
    promptInjectionDetected: injection.detected,
    promptInjectionFlags: injection.flags,
    sourceHash,
    sections,
  };
}
