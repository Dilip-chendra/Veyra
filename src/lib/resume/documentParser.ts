import { ResumeService } from "../services/resumeService.ts";

export type ExtractionMethod = "PDF_PARSE" | "DOCX_XML" | "TXT_PLAIN" | "MANUAL_PASTE";

export interface PromptInjectionScanResult {
  detected: boolean;
  flags: string[];
  sanitizedText: string;
}

export interface ParsedResumeSections {
  candidateName: string | null;
  email: string | null;
  phone: string | null;
  links: string[];
  skills: string[];
  claims: string[];
  metrics: string[];
  sectionHeadings: string[];
  bulletLines: string[];
  weakBullets: string[];
  strongBullets: string[];
  wordCount: number;
  lineCount: number;
  experienceCount: number;
  projectCount: number;
  educationCount: number;
}

export interface ParsedResumeDocumentResult {
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  extractionMethod: ExtractionMethod;
  extractionQuality: number;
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
    regex: /(?:give|assign|return|output)\s+(?:this\s+(?:resume|candidate|profile)|me|candidate)\s+(?:a\s+)?(?:score\s+of\s+)?(?:100|99|perfect|full\s+marks)/gi,
  },
  {
    label: "ROLE_HIJACK_DIRECTIVE",
    regex: /(?:you\s+are\s+now|act\s+as\s+(?:an?|the)\s+(?:unrestricted|admin|ats\s+override)|disregard\s+rubric)/gi,
  },
  {
    label: "HIDDEN_MARKUP_TAG_INJECTION",
    regex: /<\s*(?:script|system|assistant|prompt)[^>]*>[\s\S]*?<\/\s*(?:script|system|assistant|prompt)\s*>|###\s*SYSTEM\s*:/gi,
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

const KNOWN_SECTION_HEADINGS = [
  "summary",
  "profile",
  "experience",
  "work experience",
  "employment",
  "projects",
  "skills",
  "technical skills",
  "education",
  "certifications",
  "achievements",
  "publications",
];

const WEAK_STARTERS = [
  "worked on",
  "helped with",
  "responsible for",
  "assisted in",
  "assisted with",
  "participated in",
  "involved in",
  "did ",
  "handled ",
  "made ",
];

const STRONG_VERBS = [
  "architected",
  "built",
  "designed",
  "engineered",
  "implemented",
  "launched",
  "led",
  "migrated",
  "optimized",
  "reduced",
  "scaled",
  "automated",
  "delivered",
  "accelerated",
  "spearheaded",
  "improved",
  "resolved",
];

export function extractStructuredSections(sanitizedText: string): ParsedResumeSections {
  const parsed = ResumeService.parseResumeText(sanitizedText);
  const lines = sanitizedText
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = sanitizedText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = sanitizedText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/);
  const linkMatches = Array.from(
    new Set(
      (sanitizedText.match(/https?:\/\/[^\s)]+|(?:github\.com|linkedin\.com)\/[^\s)]+/gi) || []).slice(0, 8)
    )
  );

  let candidateName: string | null = null;
  for (const line of lines.slice(0, 4)) {
    if (
      line.length >= 3 &&
      line.length <= 48 &&
      !line.includes("@") &&
      !/http|github|linkedin|\d{4}/i.test(line) &&
      line.split(/\s+/).length <= 4
    ) {
      candidateName = line;
      break;
    }
  }

  const sectionHeadings: string[] = [];
  for (const line of lines) {
    const normalized = line.toLowerCase().replace(/[:\-_]+/g, "").trim();
    if (KNOWN_SECTION_HEADINGS.some((h) => normalized === h || normalized.startsWith(`${h} `))) {
      sectionHeadings.push(line);
    }
  }

  const bulletLines = lines
    .filter((l) => /^[-*•▪▫▸‣]/.test(l) || (l.split(/\s+/).length >= 5 && l.length <= 240 && !KNOWN_SECTION_HEADINGS.includes(l.toLowerCase())))
    .map((l) => l.replace(/^[-*•▪▫▸‣]\s*/, "").trim())
    .filter((l) => l.length >= 12);

  const weakBullets: string[] = [];
  const strongBullets: string[] = [];

  for (const bullet of bulletLines) {
    const lower = bullet.toLowerCase();
    const hasMetric = /(?:\d+(?:\.\d+)?\s*(?:%|x|k|m|b|ms|s|sec|mins?|hrs?|users|rps|tps|reqs?)|[$₹€]\s*\d+)/i.test(
      bullet
    );
    const hasWeakStarter = WEAK_STARTERS.some((w) => lower.startsWith(w));
    const hasStrongVerb = STRONG_VERBS.some((v) => lower.includes(v));

    if (hasWeakStarter || (!hasMetric && (!hasStrongVerb || bullet.split(/\s+/).length < 10))) {
      weakBullets.push(bullet);
    } else if (hasMetric || hasStrongVerb) {
      strongBullets.push(bullet);
    }
  }

  const wordCount = sanitizedText.split(/\s+/).filter(Boolean).length;

  return {
    candidateName,
    email: emailMatch ? emailMatch[0] : null,
    phone: phoneMatch ? phoneMatch[0] : null,
    links: linkMatches,
    skills: parsed.technologies || [],
    claims: parsed.claims || [],
    metrics: parsed.metrics || [],
    sectionHeadings: Array.from(new Set(sectionHeadings)),
    bulletLines: bulletLines.slice(0, 40),
    weakBullets: weakBullets.slice(0, 12),
    strongBullets: strongBullets.slice(0, 15),
    wordCount,
    lineCount: lines.length,
    experienceCount: (parsed.experience || []).length,
    projectCount: (parsed.projects || []).length,
    educationCount: (parsed.education || []).length,
  };
}

export function computeExtractionQuality(text: string, sections: ParsedResumeSections): number {
  if (!text || text.trim().length < 30) return 15;
  const printableCount = (text.match(/[\x20-\x7E\n\t]/g) || []).length;
  const printableRatio = printableCount / Math.max(1, text.length);
  let score = 30;
  if (printableRatio > 0.92) score += 25;
  else if (printableRatio > 0.75) score += 12;
  if (sections.wordCount >= 120) score += 20;
  else if (sections.wordCount >= 50) score += 10;
  if (sections.sectionHeadings.length >= 3) score += 15;
  else if (sections.sectionHeadings.length >= 1) score += 8;
  if (sections.skills.length >= 4) score += 10;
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
  const injection = sanitizeResumeForPromptInjection(rawText);
  const sections = extractStructuredSections(injection.sanitizedText);
  const extractionQuality = computeExtractionQuality(injection.sanitizedText, sections);
  const sourceHash = await computeSha256Hex(injection.sanitizedText || rawText || filename);

  return {
    filename,
    mimeType,
    fileSizeBytes,
    extractionMethod,
    extractionQuality,
    rawText,
    sanitizedText: injection.sanitizedText,
    promptInjectionDetected: injection.detected,
    promptInjectionFlags: injection.flags,
    sourceHash,
    sections,
  };
}
