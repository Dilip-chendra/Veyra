import { ResumeService } from "../services/resumeService.ts";
import {
  extractStructuredSections,
  type ParsedResumeSections,
  type StructuredResumeSectionBuckets,
} from "./sectionExtractor.ts";
import { reconstructExtractedText } from "./textReconstructor.ts";

export { extractStructuredSections, type ParsedResumeSections, type StructuredResumeSectionBuckets };

export type ExtractionMethod =
  | "BROWSER_PDFJS"
  | "BROWSER_PDFJS_OCR"
  | "PDF_PARSE"
  | "DOCX_XML"
  | "TXT_PLAIN"
  | "MANUAL_PASTE";

export type ExtractionFailureReason =
  | "EMPTY_DOCUMENT"
  | "SCANNED_OR_IMAGE_ONLY"
  | "GARBLED_FONT_ENCODING"
  | "PASSWORD_PROTECTED"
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
  pageCount: number;
  pageTexts: string[];
  isEncrypted: boolean;
  recoveryApplied: string[];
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
  meta?: {
    extractionMethod?: ExtractionMethod;
    fileSizeBytes?: number;
    filename?: string;
    isEncrypted?: boolean;
  }
): ExtractionReadabilityDiagnostics {
  if (meta?.isEncrypted && (!text || text.trim().length < 30)) {
    return {
      valid: false,
      failureReason: "PASSWORD_PROTECTED",
      confidence: "LOW",
      userMessage:
        "This PDF is password-protected or encrypted. Unlock the PDF (Save/Print without password) and re-upload.",
      printableRatio: 0,
      alphaCharRatio: 0,
      readableWordRatio: 0,
      garbledTokenRatio: 0,
    };
  }

  const trimmed = (text || "").trim();
  const isPdf =
    meta?.extractionMethod === "PDF_PARSE" ||
    meta?.extractionMethod === "BROWSER_PDFJS" ||
    (meta?.filename || "").toLowerCase().endsWith(".pdf");

  if (trimmed.length < 25) {
    const isScanned = Boolean(isPdf && (meta?.fileSizeBytes ?? 0) > 1000);
    return {
      valid: false,
      failureReason: isScanned ? "SCANNED_OR_IMAGE_ONLY" : "EMPTY_DOCUMENT",
      confidence: "LOW",
      userMessage: isScanned
        ? "Could not extract selectable text from this PDF. It appears to be scanned or image-only; automatic client-side OCR or manual paste can recover it."
        : "No readable text was extracted from this document.",
      printableRatio: 0,
      alphaCharRatio: 0,
      readableWordRatio: 0,
      garbledTokenRatio: 1,
    };
  }

  const nonWsChars = trimmed.replace(/\s+/g, "");
  // Allow valid Unicode letters/punctuation while rejecting C0 controls & U+FFFD replacement chars
  const printableCount = (trimmed.match(/[^\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g) || []).length;
  const printableRatio = Number((printableCount / Math.max(1, trimmed.length)).toFixed(3));
  const alphaCount = (nonWsChars.match(/\p{L}/gu) || []).length;
  const alphaCharRatio = Number((alphaCount / Math.max(1, nonWsChars.length)).toFixed(3));

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  let readableWords = 0;
  let garbledTokens = 0;
  let singleLetterAlphaTokens = 0;

  for (const tok of tokens) {
    const stripped = tok.replace(/^[(["'`•▪*-]+|[.,:;!?)"'`]+$/g, "");
    if (!stripped) continue;

    const hasWeirdInternalNoise =
      /[$^~`|\\<>\uFFFD]/.test(stripped) ||
      /[A-Za-z0-9][$,'&*][A-Za-z0-9]/.test(stripped) ||
      (stripped.length >= 6 &&
        (/[0-9]{2,}[^0-9.,/%+\-:xX]{2,}/.test(stripped) ||
          /[^\p{L}\p{N}.+/#&-]{2,}/u.test(stripped)));

    if (hasWeirdInternalNoise) {
      garbledTokens++;
      continue;
    }

    if (/^\p{L}$/u.test(stripped)) {
      singleLetterAlphaTokens++;
    }

    const isKnownShortTech = /^(?:c|r|c\+\+|c#|go|\.net|ai|ml|ui|ux|qa|ci|cd|s3|ec2|k8s|sql|rag|llm)$/i.test(
      stripped
    );
    const hasUnicodeWord =
      /\p{L}{2,}/u.test(stripped) &&
      (/[aeiouyAEIOUY]/.test(stripped) || /[^\x00-\x7F]/.test(stripped) || /^[A-Z0-9+#./&-]{2,10}$/.test(stripped));

    if (isKnownShortTech || hasUnicodeWord || /^\d{1,4}(?:[-–]\d{2,4})?$/.test(stripped)) {
      readableWords++;
    }
  }

  const readableWordRatio = Number((readableWords / Math.max(1, tokens.length)).toFixed(3));
  const garbledTokenRatio = Number((garbledTokens / Math.max(1, tokens.length)).toFixed(3));

  if (garbledTokenRatio > 0.28 && tokens.length >= 1) {
    return {
      valid: false,
      failureReason: "GARBLED_FONT_ENCODING",
      confidence: "LOW",
      userMessage:
        "Font glyphs decoded into unreadable symbol codes. Try running browser PDF.js/OCR recovery or inspect the extraction preview.",
      printableRatio,
      alphaCharRatio,
      readableWordRatio,
      garbledTokenRatio,
    };
  }

  // Handle clean spaced single characters if any remain: NOT corrupted font encoding!
  const isCleanSpacedLetters =
    garbledTokenRatio <= 0.08 && alphaCharRatio >= 0.55 && singleLetterAlphaTokens >= 6;

  if (tokens.length < 4 && trimmed.length < 30) {
    return {
      valid: false,
      failureReason: isPdf && (meta?.fileSizeBytes ?? 0) > 1000 ? "SCANNED_OR_IMAGE_ONLY" : "EMPTY_DOCUMENT",
      confidence: "LOW",
      userMessage:
        "Extracted content is too short to inspect reliably. Run browser extraction/OCR or paste the text directly.",
      printableRatio,
      alphaCharRatio,
      readableWordRatio,
      garbledTokenRatio,
    };
  }

  if (
    !isCleanSpacedLetters &&
    (printableRatio < 0.72 || alphaCharRatio < 0.3 || (readableWordRatio < 0.24 && tokens.length >= 6))
  ) {
    return {
      valid: false,
      failureReason: "GARBLED_FONT_ENCODING",
      confidence: "LOW",
      userMessage:
        "Extracted PDF text had low readability. Automatic fallback extraction or OCR recovery is recommended.",
      printableRatio,
      alphaCharRatio,
      readableWordRatio,
      garbledTokenRatio,
    };
  }

  const confidence: ExtractionConfidence =
    !isCleanSpacedLetters && readableWordRatio >= 0.68 && garbledTokenRatio <= 0.05 && alphaCharRatio >= 0.52
      ? "HIGH"
      : isCleanSpacedLetters || (readableWordRatio >= 0.42 && garbledTokenRatio <= 0.14)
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
  clientPreExtractedText?: string;
  clientExtractionMethod?: ExtractionMethod;
  clientPageCount?: number;
  clientPageTexts?: string[];
  clientRecoveryApplied?: string[];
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

  let extractionMethod: ExtractionMethod = params.clientExtractionMethod || "MANUAL_PASTE";
  let extracted = "";
  let fileSizeBytes = 0;
  let pageCount = params.clientPageCount || 1;
  let pageTexts: string[] = Array.isArray(params.clientPageTexts) ? params.clientPageTexts : [];
  let isEncrypted = false;
  let recoveryApplied: string[] = Array.isArray(params.clientRecoveryApplied)
    ? [...params.clientRecoveryApplied]
    : [];

  if (params.rawBuffer && params.rawBuffer.byteLength > 0) {
    fileSizeBytes = params.rawBuffer.byteLength;
  } else if (params.clientPreExtractedText) {
    fileSizeBytes = new TextEncoder().encode(params.clientPreExtractedText).byteLength;
  } else {
    fileSizeBytes = new TextEncoder().encode(String(params.manualText || "")).byteLength;
  }

  if (params.clientPreExtractedText && params.clientPreExtractedText.trim().length > 0) {
    extracted = params.clientPreExtractedText;
    extractionMethod = params.clientExtractionMethod || "BROWSER_PDFJS";
  } else if (params.rawBuffer && params.rawBuffer.byteLength > 0) {
    const buf = Buffer.isBuffer(params.rawBuffer)
      ? params.rawBuffer
      : Buffer.from(params.rawBuffer);
    if (lowerName.endsWith(".pdf") || mimeType.includes("pdf")) {
      extractionMethod = "PDF_PARSE";
      const pdfDiag = ResumeService.extractPdfWithDiagnostics(buf);
      extracted = pdfDiag.text;
      pageCount = pdfDiag.pageCount || 1;
      pageTexts = pdfDiag.pageTexts;
      isEncrypted = pdfDiag.isEncrypted;
      recoveryApplied = Array.from(new Set([...recoveryApplied, ...pdfDiag.recoveryApplied]));
    } else if (lowerName.endsWith(".docx") || mimeType.includes("wordprocessingml")) {
      extractionMethod = "DOCX_XML";
      extracted = ResumeService.extractTextFromDocxBuffer(buf);
    } else {
      extractionMethod = "TXT_PLAIN";
      extracted = ResumeService.extractTextFromFileBuffer(filename, buf);
    }
  } else {
    extracted = String(params.manualText || "");
    extractionMethod = "MANUAL_PASTE";
  }

  // Stage B reconstruction guarantee on all paths
  const reconstructed = reconstructExtractedText({
    rawText: ResumeService.sanitizeResumeText(extracted),
    pageTexts: pageTexts.length > 0 ? pageTexts : undefined,
  });
  recoveryApplied = Array.from(new Set([...recoveryApplied, ...reconstructed.recoveryApplied]));

  const rawText = ResumeService.sanitizeResumeText(reconstructed.text);
  const diagnostics = evaluateExtractionReadability(rawText, {
    extractionMethod,
    fileSizeBytes,
    filename,
    isEncrypted,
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
    extractionPreview: (injection.sanitizedText || rawText).slice(0, 2400),
    pageCount,
    pageTexts: reconstructed.pageTexts,
    isEncrypted,
    recoveryApplied,
    rawText,
    sanitizedText: injection.sanitizedText,
    promptInjectionDetected: injection.detected,
    promptInjectionFlags: injection.flags,
    sourceHash,
    sections,
  };
}
