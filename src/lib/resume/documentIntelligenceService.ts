/**
 * Veyrai Centralized Document Intelligence Service (Pipeline v2026-12-18)
 *
 * Shared reusable foundation for:
 *  - Resume Intelligence
 *  - Resume-Based AI Interviews
 *  - Job Description Analysis & Matching
 *  - Employer Recruitment & Institutional Assessments
 *  - Partner API & White-Label Workspaces
 *
 * Strictly separates Document Extraction & Validation from Document Classification:
 * readable non-résumé documents (such as Company Profiles, Vision Documents, or Job Descriptions)
 * succeed extraction and receive accurate classification guidance instead of failing as corrupted
 * or receiving bogus ATS résumé scores.
 */

import {
  parseResumeDocumentInput,
  type ExtractionConfidence,
  type ExtractionMethod,
  type ParsedResumeDocumentResult,
  type ParsedResumeSections,
} from "./documentParser.ts";
import {
  classifyExtractedDocument,
  detectDocumentLanguage,
  type ClassifiedDocumentType,
  type DocumentClassificationResult,
} from "./documentClassifier.ts";

export {
  classifyExtractedDocument,
  detectDocumentLanguage,
  type ClassifiedDocumentType,
  type DocumentClassificationResult,
};

export const DOCUMENT_INTELLIGENCE_PIPELINE_VERSION = "2026-12-18-docintel-v1";

export type DocumentValidationStatus =
  | "VALID"
  | "PASSWORD_PROTECTED"
  | "SCANNED_IMAGE_ONLY"
  | "GARBLED_ENCODING"
  | "EMPTY"
  | "CORRUPT";

export interface PageExtractionResult {
  pageNumber: number;
  characterCount: number;
  wordCount: number;
  method: string;
  ocrUsed: boolean;
}

export interface DocumentIntelligenceResult {
  pipelineVersion: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText: string;
  sanitizedText: string;
  extractionPreview: string;
  documentType: ClassifiedDocumentType;
  documentTypeLabel: string;
  classificationConfidence: number;
  classificationSignals: string[];
  nonResumeNotice: string | null;
  recommendedAction: DocumentClassificationResult["recommendedAction"];
  pageCount: number;
  detectedLanguage: string | null;
  extractionMethod: ExtractionMethod;
  extractionConfidence: ExtractionConfidence;
  extractionQuality: number;
  pageResults: PageExtractionResult[];
  warnings: string[];
  recoveryAttempted: string[];
  processingDurationMs: number;
  validationStatus: DocumentValidationStatus;
  isEncrypted: boolean;
  ocrUsed: boolean;
  promptInjectionDetected: boolean;
  promptInjectionFlags: string[];
  sourceHash: string;
  sections: ParsedResumeSections;
}

export async function processDocumentIntelligence(params: {
  filename?: string;
  mimeType?: string;
  rawBuffer?: Buffer | Uint8Array | null;
  manualText?: string;
  clientPreExtractedText?: string;
  clientExtractionMethod?: ExtractionMethod;
  clientPageCount?: number;
  clientPageTexts?: string[];
  clientRecoveryApplied?: string[];
  clientOcrUsed?: boolean;
  clientProcessingMs?: number;
}): Promise<DocumentIntelligenceResult> {
  const startedAt = Date.now();
  const parsed: ParsedResumeDocumentResult = await parseResumeDocumentInput(params);

  let validationStatus: DocumentValidationStatus = "VALID";
  if (!parsed.extractionValid) {
    if (parsed.extractionFailureReason === "PASSWORD_PROTECTED") validationStatus = "PASSWORD_PROTECTED";
    else if (parsed.extractionFailureReason === "SCANNED_OR_IMAGE_ONLY") validationStatus = "SCANNED_IMAGE_ONLY";
    else if (parsed.extractionFailureReason === "GARBLED_FONT_ENCODING") validationStatus = "GARBLED_ENCODING";
    else if (parsed.extractionFailureReason === "CORRUPT_BINARY") validationStatus = "CORRUPT";
    else validationStatus = "EMPTY";
  }

  const classification =
    validationStatus === "VALID"
      ? classifyExtractedDocument({
          text: parsed.sanitizedText,
          filename: parsed.filename,
          sections: parsed.sections,
        })
      : {
          documentType: "UNKNOWN" as const,
          documentTypeLabel: "Unreadable Document",
          confidence: 0,
          signals: [parsed.extractionDiagnostics.userMessage || "Extraction failed"],
          nonResumeNotice: parsed.extractionDiagnostics.userMessage,
          recommendedAction: "MANUAL_REVIEW" as const,
        };

  const pageResults: PageExtractionResult[] =
    parsed.pageTexts.length > 0
      ? parsed.pageTexts.map((txt, idx) => ({
          pageNumber: idx + 1,
          characterCount: txt.length,
          wordCount: txt.split(/\s+/).filter(Boolean).length,
          method: parsed.extractionMethod,
          ocrUsed: Boolean(params.clientOcrUsed),
        }))
      : [
          {
            pageNumber: 1,
            characterCount: parsed.sanitizedText.length,
            wordCount: parsed.sections.wordCount,
            method: parsed.extractionMethod,
            ocrUsed: Boolean(params.clientOcrUsed),
          },
        ];

  const warnings: string[] = [];
  if (parsed.promptInjectionDetected) {
    warnings.push(`Prompt-injection directives sanitized (${parsed.promptInjectionFlags.join(", ")})`);
  }
  if (params.clientOcrUsed) {
    warnings.push("Text was recovered using local client-side OCR; verify technical terms before scoring.");
  }
  if (parsed.extractionConfidence === "LOW" && validationStatus === "VALID") {
    warnings.push("Low extraction confidence — review or edit extracted preview before scoring.");
  }
  if (parsed.pageCount > 25) {
    warnings.push(`Large document (${parsed.pageCount} pages processed).`);
  }

  const elapsed = (params.clientProcessingMs || 0) + (Date.now() - startedAt);

  return {
    pipelineVersion: DOCUMENT_INTELLIGENCE_PIPELINE_VERSION,
    filename: parsed.filename,
    mimeType: parsed.mimeType,
    fileSizeBytes: parsed.fileSizeBytes,
    extractedText: parsed.rawText,
    sanitizedText: parsed.sanitizedText,
    extractionPreview: parsed.extractionPreview,
    documentType: classification.documentType,
    documentTypeLabel: classification.documentTypeLabel,
    classificationConfidence: classification.confidence,
    classificationSignals: classification.signals,
    nonResumeNotice: classification.nonResumeNotice,
    recommendedAction: classification.recommendedAction,
    pageCount: parsed.pageCount,
    detectedLanguage: detectDocumentLanguage(parsed.sanitizedText),
    extractionMethod: parsed.extractionMethod,
    extractionConfidence: parsed.extractionConfidence,
    extractionQuality: parsed.extractionQuality,
    pageResults,
    warnings,
    recoveryAttempted: parsed.recoveryApplied,
    processingDurationMs: elapsed,
    validationStatus,
    isEncrypted: parsed.isEncrypted,
    ocrUsed: Boolean(params.clientOcrUsed),
    promptInjectionDetected: parsed.promptInjectionDetected,
    promptInjectionFlags: parsed.promptInjectionFlags,
    sourceHash: parsed.sourceHash,
    sections: parsed.sections,
  };
}
