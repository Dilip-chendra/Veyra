/**
 * Browser- & Edge-safe 9-Class Document Classifier & Language Detector.
 * Zero Node.js built-ins so Client Components can classify PDF.js/OCR text locally
 * without touching server-only PDF stream modules (`node:zlib`).
 */

import type { ParsedResumeSections } from "./sectionExtractor.ts";

export type ClassifiedDocumentType =
  | "RESUME_OR_CV"
  | "COVER_LETTER"
  | "JOB_DESCRIPTION"
  | "COMPANY_PROFILE"
  | "BUSINESS_PROPOSAL"
  | "ACADEMIC_DOCUMENT"
  | "CERTIFICATE"
  | "GENERAL_DOCUMENT"
  | "UNKNOWN";

export interface DocumentClassificationResult {
  documentType: ClassifiedDocumentType;
  documentTypeLabel: string;
  confidence: number;
  signals: string[];
  nonResumeNotice: string | null;
  recommendedAction:
    | "ANALYZE_RESUME"
    | "USE_AS_TARGET_JD"
    | "UPLOAD_RESUME_INSTEAD"
    | "MANUAL_REVIEW";
}

export function detectDocumentLanguage(text: string): string | null {
  const sample = (text || "").slice(0, 4000);
  if (sample.trim().length < 20) return null;

  const devanagari = (sample.match(/[\u0900-\u097F]/g) || []).length;
  const cjk = (sample.match(/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length;
  const arabic = (sample.match(/[\u0600-\u06FF]/g) || []).length;
  const cyrillic = (sample.match(/[\u0400-\u04FF]/g) || []).length;
  const totalLetters = Math.max(1, (sample.match(/\p{L}/gu) || []).length);

  if (devanagari / totalLetters > 0.25) return "Hindi / Devanagari";
  if (cjk / totalLetters > 0.25) return "CJK (Chinese/Japanese/Korean)";
  if (arabic / totalLetters > 0.25) return "Arabic";
  if (cyrillic / totalLetters > 0.25) return "Cyrillic";

  const englishStopwords = (
    sample.match(/\b(?:the|and|with|for|that|this|from|have|your|into|are|our|we)\b/gi) || []
  ).length;
  if (englishStopwords >= 3) return "English";
  return "Latin-script";
}

const COMPANY_PROFILE_PATTERNS: Array<[RegExp, string, number]> = [
  [/\bvision\s*20\d{2}\b/i, "Corporate vision roadmap phrase ('Vision 20XX')", 30],
  [/\b(?:pvt\.?\s*ltd\.?|private\s+limited|incorporated|inc\.|llp)\b/i, "Corporate entity suffix", 18],
  [/\b(?:our\s+vision|our\s+mission|about\s+us|who\s+we\s+are)\b/i, "Organizational About/Mission/Vision header", 24],
  [/\b(?:industry\s+readiness|employability|partner\s+(?:universities|colleges|institutes)|corporate\s+training|talent\s+ecosystem)\b/i, "Institutional/company program messaging", 18],
  [/\b(?:founders?\s+message|our\s+services|our\s+clients|we\s+aim\s+to|we\s+are\s+building|headquartered|csr\s+initiative)\b/i, "First-person plural organizational voice", 18],
];

const JOB_DESCRIPTION_PATTERNS: Array<[RegExp, string, number]> = [
  [/\b(?:key\s+)?responsibilities\b/i, "Role responsibilities section", 24],
  [/\b(?:requirements|required\s+qualifications|minimum\s+qualifications|preferred\s+qualifications)\b/i, "Job requirements section", 26],
  [/\b(?:about\s+the\s+role|role\s+overview|what\s+you(?:'ll|\s+will)\s+do|what\s+we(?:'re|\s+are)\s+looking\s+for)\b/i, "Job role overview phrasing", 24],
  [/\b(?:apply\s+now|compensation|salary\s+range|equal\s+opportunity\s+employer|benefits\s+include)\b/i, "Hiring posting & benefits phrasing", 22],
  [/\b(?:hybrid|remote|full[- ]time|contract)\b[\s\S]{0,60}\b(?:apply|candidate|position|opening)\b/i, "Employment type & posting indicators", 14],
];

const COVER_LETTER_PATTERNS: Array<[RegExp, string, number]> = [
  [/\bdear\s+(?:hiring|recruiter|talent|team|sir|madam|[A-Z][a-z]+)\b/i, "Cover letter salutation", 32],
  [/\bi\s+am\s+writing\s+to\s+(?:express|apply|submit)\b/i, "Opening application statement", 30],
  [/\b(?:sincerely|warm\s+regards|best\s+regards|yours\s+faithfully)\s*,?/i, "Formal closing sign-off", 22],
  [/\b(?:attached\s+please\s+find|enclosed\s+(?:resume|cv))\b/i, "Resume enclosure reference", 24],
];

const PROPOSAL_PATTERNS: Array<[RegExp, string, number]> = [
  [/\b(?:executive\s+summary|statement\s+of\s+work|scope\s+of\s+work|deliverables|commercial\s+proposal)\b/i, "Proposal & SOW structure", 28],
  [/\b(?:milestone\s+schedule|payment\s+terms|pricing\s+breakdown|service\s+level\s+agreement|sla)\b/i, "Commercial terms & SLA pricing", 24],
];

const CERTIFICATE_PATTERNS: Array<[RegExp, string, number]> = [
  [/\b(?:this\s+(?:is\s+to\s+)?certif(?:y|ies)\s+that|certificate\s+of\s+(?:completion|achievement|participation|appreciation))\b/i, "Certificate award declaration", 45],
  [/\b(?:has\s+successfully\s+completed|awarded\s+to|credential\s+id|authorized\s+signature)\b/i, "Credential completion markers", 28],
];

const ACADEMIC_PATTERNS: Array<[RegExp, string, number]> = [
  [/\babstract\b[\s\S]{0,500}\b(?:introduction|methodology|keywords)\b/i, "Academic paper Abstract & Methodology", 34],
  [/\b(?:literature\s+review|bibliography|references|theorem|lemma|citation|doi:|ieee\s+conference|syllabus)\b/i, "Academic publication / coursework signals", 24],
];

export function classifyExtractedDocument(params: {
  text: string;
  filename?: string;
  sections: ParsedResumeSections;
}): DocumentClassificationResult {
  const text = (params.text || "").trim();
  const lower = text.toLowerCase();
  const filenameLower = (params.filename || "").toLowerCase();
  const { sections } = params;

  if (text.length < 25) {
    return {
      documentType: "UNKNOWN",
      documentTypeLabel: "Unknown or Unreadable Document",
      confidence: 100,
      signals: ["Insufficient extracted characters (<25)."],
      nonResumeNotice:
        "No readable text was available to classify this document. Try recovery/OCR or paste the text directly.",
      recommendedAction: "MANUAL_REVIEW",
    };
  }

  const scores: Record<ClassifiedDocumentType, { score: number; signals: string[] }> = {
    RESUME_OR_CV: { score: 0, signals: [] },
    COMPANY_PROFILE: { score: 0, signals: [] },
    JOB_DESCRIPTION: { score: 0, signals: [] },
    COVER_LETTER: { score: 0, signals: [] },
    BUSINESS_PROPOSAL: { score: 0, signals: [] },
    ACADEMIC_DOCUMENT: { score: 0, signals: [] },
    CERTIFICATE: { score: 0, signals: [] },
    GENERAL_DOCUMENT: { score: 15, signals: ["Readable structured text extracted"] },
    UNKNOWN: { score: 0, signals: [] },
  };

  const cvKeys = sections.detectedSectionKeys.filter((k) =>
    ["experience", "education", "skills", "projects", "internships"].includes(k)
  );
  if (cvKeys.length >= 3) {
    scores.RESUME_OR_CV.score += 45;
    scores.RESUME_OR_CV.signals.push(`Contains ${cvKeys.length} core CV sections (${cvKeys.join(", ")})`);
  } else if (cvKeys.length >= 1) {
    scores.RESUME_OR_CV.score += cvKeys.length * 14;
    scores.RESUME_OR_CV.signals.push(`Contains CV section(s): ${cvKeys.join(", ")}`);
  }
  if (sections.email || sections.phone) {
    scores.RESUME_OR_CV.score += 14;
    scores.RESUME_OR_CV.signals.push("Candidate personal email/phone present");
  }
  if (sections.skills.length >= 5) {
    scores.RESUME_OR_CV.score += 16;
    scores.RESUME_OR_CV.signals.push(`${sections.skills.length} technical skills cataloged`);
  }
  if (sections.experienceCount > 0 || sections.educationCount > 0) {
    scores.RESUME_OR_CV.score += 16;
    scores.RESUME_OR_CV.signals.push("Candidate employment/education chronology present");
  }
  if (/\b(?:resume|cv|curriculum\s+vitae)\b/i.test(filenameLower)) {
    scores.RESUME_OR_CV.score += 14;
    scores.RESUME_OR_CV.signals.push("Filename indicates Résumé/CV");
  }

  const applyPatterns = (
    target: ClassifiedDocumentType,
    rules: Array<[RegExp, string, number]>
  ) => {
    for (const [re, label, weight] of rules) {
      if (re.test(text)) {
        scores[target].score += weight;
        scores[target].signals.push(label);
      }
    }
  };

  applyPatterns("COMPANY_PROFILE", COMPANY_PROFILE_PATTERNS);
  if (/\b(?:vision|company|profile|brochure|deck|about|corporate)\b/.test(filenameLower)) {
    scores.COMPANY_PROFILE.score += 18;
    scores.COMPANY_PROFILE.signals.push("Filename indicates company vision/profile document");
  }
  const pluralOrgPronouns = (lower.match(/\b(?:we|our\s+company|our\s+team|clients|vision\s*20\d{2})\b/g) || []).length;
  if (pluralOrgPronouns >= 4 && cvKeys.length < 2) {
    scores.COMPANY_PROFILE.score += 18;
    scores.COMPANY_PROFILE.signals.push("Corporate first-person plural narrative without CV chronology");
  }

  applyPatterns("JOB_DESCRIPTION", JOB_DESCRIPTION_PATTERNS);
  if (/\b(?:jd|job[-_\s]?desc|opening|hiring|vacancy)\b/.test(filenameLower)) {
    scores.JOB_DESCRIPTION.score += 16;
    scores.JOB_DESCRIPTION.signals.push("Filename indicates Job Description");
  }

  applyPatterns("COVER_LETTER", COVER_LETTER_PATTERNS);
  applyPatterns("BUSINESS_PROPOSAL", PROPOSAL_PATTERNS);
  applyPatterns("CERTIFICATE", CERTIFICATE_PATTERNS);
  applyPatterns("ACADEMIC_DOCUMENT", ACADEMIC_PATTERNS);

  const ranked = (Object.entries(scores) as Array<[ClassifiedDocumentType, { score: number; signals: string[] }]>)
    .filter(([k]) => k !== "UNKNOWN")
    .sort((a, b) => b[1].score - a[1].score);

  const [topType, topData] = ranked[0];
  const confidence = Math.max(35, Math.min(99, topData.score));

  const LABELS: Record<ClassifiedDocumentType, string> = {
    RESUME_OR_CV: "Résumé / CV",
    COVER_LETTER: "Cover Letter",
    JOB_DESCRIPTION: "Job Description",
    COMPANY_PROFILE: "Company Profile / Vision Document",
    BUSINESS_PROPOSAL: "Business Proposal",
    ACADEMIC_DOCUMENT: "Academic Document",
    CERTIFICATE: "Certificate",
    GENERAL_DOCUMENT: "General Document",
    UNKNOWN: "Unknown Document",
  };

  if (topType === "RESUME_OR_CV") {
    return {
      documentType: "RESUME_OR_CV",
      documentTypeLabel: LABELS.RESUME_OR_CV,
      confidence,
      signals: topData.signals,
      nonResumeNotice: null,
      recommendedAction: "ANALYZE_RESUME",
    };
  }

  if (topType === "COMPANY_PROFILE") {
    return {
      documentType: "COMPANY_PROFILE",
      documentTypeLabel: LABELS.COMPANY_PROFILE,
      confidence,
      signals: topData.signals,
      nonResumeNotice:
        "This document appears to be a company profile rather than a résumé. Please upload a résumé or CV for career-readiness analysis.",
      recommendedAction: "UPLOAD_RESUME_INSTEAD",
    };
  }

  if (topType === "JOB_DESCRIPTION") {
    return {
      documentType: "JOB_DESCRIPTION",
      documentTypeLabel: LABELS.JOB_DESCRIPTION,
      confidence,
      signals: topData.signals,
      nonResumeNotice:
        "This document appears to be a job description rather than a résumé. You can load it into Multi-JD Matching or upload your résumé for ATS scoring.",
      recommendedAction: "USE_AS_TARGET_JD",
    };
  }

  return {
    documentType: topType,
    documentTypeLabel: LABELS[topType],
    confidence,
    signals: topData.signals,
    nonResumeNotice: `This document appears to be a ${LABELS[topType].toLowerCase()} rather than a résumé or CV. Please upload a résumé or CV for career-readiness analysis.`,
    recommendedAction: "UPLOAD_RESUME_INSTEAD",
  };
}
