"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  FileText,
  Upload,
  ShieldCheck,
  ShieldAlert,
  Download,
  Mic,
  MicOff,
  PhoneOff,
  Target,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Plus,
  Trash2,
  Save,
  Volume2,
  Lock,
} from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import {
  RESUME_TARGET_ROLES,
  analyzeResumeIntelligence,
  type ResumeAnalysisMode,
  type ResumeIntelligenceReport,
} from "@/lib/resume/intelligenceEngine";
import {
  renderResumePlainText,
  type ResumeBuilderDraft,
  type ResumeTemplateId,
} from "@/lib/resume/resumeExporter";
import { extractStructuredSections } from "@/lib/resume/sectionExtractor";
import {
  classifyExtractedDocument,
  detectDocumentLanguage,
} from "@/lib/resume/documentClassifier";
import { reconstructExtractedText } from "@/lib/resume/textReconstructor";
import type { BrowserExtractionProgress } from "@/lib/browser/browserDocumentExtractor";

type WorkspaceTab = "diagnostics" | "builder" | "multi_jd" | "advisor" | "roadmap";
type PipelineStage =
  | "IDLE"
  | "UPLOADING"
  | "EXTRACTING"
  | "EXTRACTION_FAILED"
  | "ANALYZING"
  | "ANALYSIS_COMPLETED"
  | "ANALYSIS_FAILED";

async function safeFetchJson(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(input, init);
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("application/json")) {
    const rawSnippet = (await res.text().catch(() => "")).slice(0, 120).trim();
    const isHtml = rawSnippet.startsWith("<");
    return {
      ok: false,
      status: res.status,
      data: {
        error: isHtml
          ? `Server returned an unexpected HTML response (HTTP ${res.status}). Please retry or verify the uploaded document format.`
          : rawSnippet || `Unexpected response format (HTTP ${res.status}).`,
        code: "NON_JSON_RESPONSE",
      },
    };
  }
  const data = await res.json().catch(() => ({
    error: `Malformed JSON response (HTTP ${res.status}).`,
    code: "INVALID_JSON",
  }));
  return { ok: res.ok, status: res.status, data };
}

const SAMPLE_RESUME_TEXT = `Aarav Mehta
Senior Full-Stack & Distributed Systems Engineer
aarav.mehta@example.test | +91 98765 43210 | https://github.com/aarav-systems | https://linkedin.com/in/aaravmehta

SUMMARY
Full-stack engineer with 4+ years building resilient TypeScript, Next.js, Node.js, and PostgreSQL web applications and real-time voice workflows.

EXPERIENCE
Senior Software Engineer — FinScale Cloud (2023 - Present)
- Architected idempotent webhook reconciliation ledger in PostgreSQL and Redis, reducing duplicate payment failures by 94% across 180k daily events.
- Optimized Next.js SSR API caching pipelines, lowering p99 response latency from 420ms to 38ms under 2,500 rps load.
- Worked on the notification microservice and helped with onboarding docs.

Software Engineer — NovaGrid Systems (2021 - 2023)
- Built real-time Docker + CI/CD deployment pipeline using GitHub Actions, cutting release rollback time by 65%.
- Responsible for customer analytics dashboards in React and TypeScript.

PROJECTS
Veyrai Voice Telemetry Proxy | TypeScript, WebSocket, PostgreSQL, Docker
- Engineered sub-200ms streaming transcript persistence layer with automated PII redaction.

TECHNICAL SKILLS
TypeScript, JavaScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, REST, Git, CI/CD

EDUCATION
B.Tech in Computer Science — NIT Surathkal (2017 - 2021)`;

function buildClientPreviewDraft(text: string): ResumeBuilderDraft {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const email = (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [])[0] || "";
  const phone = (text.match(/(?:\+?\d{1,3}[\s.-]?)?\d{5}[\s.-]?\d{5}/) || [])[0] || "";
  const links = text.match(/https?:\/\/[^\s)]+/gi) || [];
  const bullets = lines
    .filter((l) => /^[-*•]/.test(l))
    .map((l) => l.replace(/^[-*•]\s*/, "").trim());
  const detectedSkills = RESUME_TARGET_ROLES[0].requiredSkills
    .concat(RESUME_TARGET_ROLES[0].bonusSkills)
    .filter((s) => text.toLowerCase().includes(s));

  return {
    fullName: lines[0] && !lines[0].includes("@") ? lines[0] : "Candidate Preview",
    headline: lines[1] && !lines[1].includes("@") ? lines[1] : "Software Engineer",
    email,
    phone,
    links: Array.from(new Set(links)).slice(0, 4),
    summary: lines.find((l) => l.length > 40 && !/^[-*•]/.test(l)) || "",
    skills: Array.from(new Set(detectedSkills)),
    experience: [
      {
        role: "Engineering Experience",
        company: "Verified History",
        period: "",
        bullets: bullets.slice(0, 6),
      },
    ],
    projects: [],
    education: [],
  };
}

function base64ToInt16Array(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export default function ResumeIntelligenceWorkspace() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [roleOptions, setRoleOptions] = useState<Array<{ key: string; title: string }>>(
    RESUME_TARGET_ROLES.map((r) => ({ key: r.key, title: r.title }))
  );
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [activeDoc, setActiveDoc] = useState<any>(null);
  const [analysis, setAnalysis] = useState<(ResumeIntelligenceReport & { id?: string }) | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [matchedJobs, setMatchedJobs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("diagnostics");
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("IDLE");
  const [extractionFailure, setExtractionFailure] = useState<{
    error: string;
    code?: string;
    preview?: string;
    filename?: string;
  } | null>(null);
  const [nonResumeDoc, setNonResumeDoc] = useState<any>(null);
  const [extractionProgress, setExtractionProgress] = useState<BrowserExtractionProgress | null>(null);
  const [ocrLanguage, setOcrLanguage] = useState("eng");
  const [editableExtractedText, setEditableExtractedText] = useState("");
  const [showExtractionPreview, setShowExtractionPreview] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Upload & analysis inputs (Default AUTO detection instead of forcing Full-Stack!)
  const [uploadFilename, setUploadFilename] = useState("My_Resume.txt");
  const [pasteText, setPasteText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ResumeAnalysisMode>("GENERAL");
  const [targetRoleKey, setTargetRoleKey] = useState("AUTO");
  const [jdEntries, setJdEntries] = useState<Array<{ jobTitle: string; companyName: string; jdText: string }>>([
    { jobTitle: "Senior Backend Engineer", companyName: "Target Co.", jdText: "" },
  ]);

  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Resume Builder state
  const [templateId, setTemplateId] = useState<ResumeTemplateId>("EXECUTIVE_GOLD");
  const [builderDraft, setBuilderDraft] = useState<ResumeBuilderDraft | null>(null);
  const [savingVersion, setSavingVersion] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);

  // Talk to Your Resume (Cartesia Managed Agent Voice Advisor) state
  const [advisorConsent, setAdvisorConsent] = useState(false);
  const [advisorStatus, setAdvisorStatus] = useState<
    "idle" | "connecting" | "active" | "completed" | "error"
  >("idle");
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorModel, setAdvisorModel] = useState<string | null>(null);
  const [advisorSessionId, setAdvisorSessionId] = useState<string | null>(null);
  const [advisorCallId, setAdvisorCallId] = useState<string | null>(null);
  const [advisorTranscript, setAdvisorTranscript] = useState<Array<{ role: string; text: string }>>([]);
  const [advisorMuted, setAdvisorMuted] = useState(false);
  const [advisorAiSpeaking, setAdvisorAiSpeaking] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayRef = useRef<number>(0);
  const advisorMutedRef = useRef(false);
  const sessionStartRef = useRef<number>(0);

  useEffect(() => {
    advisorMutedRef.current = advisorMuted;
  }, [advisorMuted]);

  const runInstantPreview = useCallback(
    (
      rawText: string,
      previewTitle = "Instant Sample Benchmark",
      extraMeta?: {
        filename?: string;
        extractionMethod?: string;
        pageCount?: number;
        ocrUsed?: boolean;
        recoveryApplied?: string[];
        forceResumeScore?: boolean;
      }
    ) => {
      setExtractionFailure(null);
      setNonResumeDoc(null);
      const recon = reconstructExtractedText({ rawText });
      const cleanText = recon.text || rawText;
      const sections = extractStructuredSections(cleanText);
      const classification = classifyExtractedDocument({
        text: cleanText,
        filename: extraMeta?.filename || previewTitle,
        sections,
      });

      if (classification.documentType !== "RESUME_OR_CV" && !extraMeta?.forceResumeScore) {
        setActiveDoc(null);
        setAnalysis(null);
        setNonResumeDoc({
          filename: extraMeta?.filename || previewTitle,
          extractedText: cleanText,
          sanitizedText: cleanText,
          extractionPreview: cleanText.slice(0, 2400),
          documentType: classification.documentType,
          documentTypeLabel: classification.documentTypeLabel,
          classificationConfidence: classification.confidence,
          classificationSignals: classification.signals,
          nonResumeNotice: classification.nonResumeNotice,
          recommendedAction: classification.recommendedAction,
          pageCount: extraMeta?.pageCount || 1,
          detectedLanguage: detectDocumentLanguage(cleanText),
          extractionMethod: extraMeta?.extractionMethod || "MANUAL_PASTE",
          extractionConfidence: extraMeta?.ocrUsed ? "MEDIUM" : "HIGH",
          recoveryAttempted: Array.from(
            new Set([...(extraMeta?.recoveryApplied || []), ...recon.recoveryApplied])
          ),
          ocrUsed: Boolean(extraMeta?.ocrUsed),
        });
        setEditableExtractedText(cleanText);
        setPipelineStage("ANALYSIS_COMPLETED");
        return;
      }

      const report = analyzeResumeIntelligence({
        sanitizedText: cleanText,
        extractionQuality: extraMeta?.ocrUsed ? 78 : 96,
        mode,
        targetRoleKey: targetRoleKey && targetRoleKey !== "AUTO" ? targetRoleKey : null,
        jdInputs: mode === "MULTI_JD" ? jdEntries.filter((j) => j.jdText.trim()) : [],
      });
      setActiveDoc({
        id: "preview",
        title: previewTitle,
        extractionMethod: extraMeta?.extractionMethod || "PREVIEW",
        extractionQuality: extraMeta?.ocrUsed ? 78 : 96,
        extractionConfidence: extraMeta?.ocrUsed ? "MEDIUM" : "HIGH",
        extractionPreview: cleanText.slice(0, 2400),
        ocrUsed: Boolean(extraMeta?.ocrUsed),
        recoveryApplied: extraMeta?.recoveryApplied || recon.recoveryApplied,
        pageCount: extraMeta?.pageCount || 1,
        detectedLanguage: detectDocumentLanguage(cleanText),
        promptInjectionDetected: false,
        promptInjectionFlags: [],
        sanitizedText: cleanText,
      });
      setEditableExtractedText(cleanText);
      setAnalysis(report);
      if (report.targetRoleKey && mode === "GENERAL") {
        setTargetRoleKey(report.targetRoleKey);
      }
      setPipelineStage("ANALYSIS_COMPLETED");
      setBuilderDraft(buildClientPreviewDraft(cleanText));
      setVersions([]);
      setMatchedJobs([]);
    },
    [mode, targetRoleKey, jdEntries]
  );

  const loadDocumentList = useCallback(async () => {
    setLoadingList(true);
    try {
      const { ok, status, data } = await safeFetchJson("/api/resume-intelligence", {
        cache: "no-store",
      });
      if (status === 401) {
        setIsAuthenticated(false);
        return;
      }
      if (!ok) {
        const sessRes = await safeFetchJson("/api/auth/session", { cache: "no-store" }).catch(() => null);
        setIsAuthenticated(Boolean(sessRes?.ok && sessRes.data?.user));
        return;
      }
      setIsAuthenticated(true);
      if (Array.isArray(data.targetRoles) && data.targetRoles.length > 0) {
        setRoleOptions(data.targetRoles.map((r: any) => ({ key: r.key, title: r.title })));
      }
      const list = Array.isArray(data.documents) ? data.documents : [];
      setDocuments(list);
      if (list.length > 0 && !selectedDocId) {
        await loadDocumentDetail(list[0].id);
      }
    } catch {
      setIsAuthenticated(false);
    } finally {
      setLoadingList(false);
    }
  }, [selectedDocId]);

  useEffect(() => {
    loadDocumentList();
  }, [loadDocumentList]);

  const loadDocumentDetail = async (docId: string) => {
    setSelectedDocId(docId);
    setStatusError(null);
    setExtractionFailure(null);
    try {
      const { ok, data } = await safeFetchJson(
        `/api/resume-intelligence/${encodeURIComponent(docId)}`,
        { cache: "no-store" }
      );
      if (!ok) {
        throw new Error(data.error || "Failed to load resume workspace");
      }
      setActiveDoc(data.document);
      const latest = data.analyses?.[0] || null;
      if (latest) {
        setAnalysis({
          ...latest,
          attribution: {
            evaluationSource: latest.evaluationSource || "DETERMINISTIC_RUBRIC",
            evaluationProvider: latest.evaluationProvider || "VeyraiResumeEngine",
            evaluationModel: latest.evaluationModel || "hybrid-4layer-taxonomy-rubric-v3",
            rubricVersion: latest.rubricVersion || "2026-12-18-v3",
            externalLlmUsed: false,
          },
        });
        if (latest.targetRoleKey) setTargetRoleKey(latest.targetRoleKey);
        setPipelineStage("ANALYSIS_COMPLETED");
      }
      const verList = Array.isArray(data.versions) ? data.versions : [];
      setVersions(verList);
      if (verList[0]?.draft) {
        setBuilderDraft(verList[0].draft);
        setTemplateId(verList[0].templateId || "EXECUTIVE_GOLD");
      }
      setMatchedJobs(Array.isArray(data.matchedJobs) ? data.matchedJobs : []);
    } catch (err: any) {
      setStatusError(err?.message || "Could not load document.");
      setPipelineStage("ANALYSIS_FAILED");
    }
  };

  const handleCancelExtraction = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setSubmitting(false);
    setExtractionProgress(null);
    setPipelineStage("IDLE");
    setStatusNotice("Document processing cancelled cleanly.");
  };

  const handleUploadAnalyze = async (e?: React.FormEvent, overrideOptions?: { forceResumeScore?: boolean; customText?: string }) => {
    e?.preventDefault();
    const effectivePaste = overrideOptions?.customText ?? pasteText;
    if (!selectedFile && !effectivePaste.trim()) {
      setStatusError("Upload a PDF/DOCX/TXT file or paste text below to analyze.");
      return;
    }

    // Clear stale results immediately on new upload so an unrelated score never lingers
    setActiveDoc(null);
    setAnalysis(null);
    setSelectedDocId(null);
    setExtractionFailure(null);
    setNonResumeDoc(null);
    setStatusError(null);
    setStatusNotice(null);
    setPipelineStage("UPLOADING");
    setSubmitting(true);
    setExtractionProgress({
      stage: "READING_PDF",
      message: selectedFile ? `Inspecting "${selectedFile.name}"...` : "Preparing document pipeline...",
      percent: 5,
    });

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let browserExtractResult: any = null;
    const isPdfFile =
      selectedFile &&
      (selectedFile.name.toLowerCase().endsWith(".pdf") ||
        selectedFile.type.toLowerCase().includes("pdf"));
    const isPlainTextFile =
      selectedFile &&
      (selectedFile.name.toLowerCase().endsWith(".txt") ||
        selectedFile.name.toLowerCase().endsWith(".md"));

    try {
      // Stage A + B + D (Browser PDF.js + Intelligent Text Reconstruction + Lazy Tesseract OCR)
      if (isPdfFile && selectedFile && !overrideOptions?.customText) {
        const { extractDocumentInBrowser } = await import("@/lib/browser/browserDocumentExtractor");
        browserExtractResult = await extractDocumentInBrowser(selectedFile, {
          signal: controller.signal,
          ocrLanguage,
          onProgress: (p) => {
            setExtractionProgress(p);
            if (p.stage === "EXTRACTING_TEXT" || p.stage === "RECONSTRUCTING_TEXT" || p.stage === "OCR_FALLBACK") {
              setPipelineStage("EXTRACTING");
            }
          },
        });

        if (browserExtractResult?.cancelled) {
          setPipelineStage("IDLE");
          setExtractionProgress(null);
          return;
        }
        if (browserExtractResult?.isEncrypted) {
          setPipelineStage("EXTRACTION_FAILED");
          setExtractionFailure({
            error:
              browserExtractResult.errorMessage ||
              "This PDF is password-protected or encrypted. Export an unlocked PDF and re-upload.",
            code: "PASSWORD_PROTECTED",
            filename: selectedFile.name,
          });
          setStatusError("Password-protected PDF cannot be read without unlocking first.");
          return;
        }
      } else if (isPlainTextFile && selectedFile && isAuthenticated === false) {
        const txtContent = await selectedFile.text();
        runInstantPreview(txtContent, selectedFile.name, {
          filename: selectedFile.name,
          extractionMethod: "TXT_PLAIN",
          forceResumeScore: overrideOptions?.forceResumeScore,
        });
        setExtractionProgress(null);
        return;
      }

      // Unauthenticated instant client-side preview (works for BOTH PDF.js/OCR extracted PDFs and pasted text!)
      if (isAuthenticated === false) {
        if (browserExtractResult?.success && browserExtractResult.text) {
          runInstantPreview(browserExtractResult.text, selectedFile?.name || "PDF Document", {
            filename: selectedFile?.name,
            extractionMethod: browserExtractResult.method,
            pageCount: browserExtractResult.pageCount,
            ocrUsed: browserExtractResult.ocrUsed,
            recoveryApplied: browserExtractResult.recoveryApplied,
            forceResumeScore: overrideOptions?.forceResumeScore,
          });
          setExtractionProgress(null);
          return;
        }
        if (effectivePaste.trim()) {
          runInstantPreview(effectivePaste, uploadFilename.replace(/\.[^.]+$/, ""), {
            filename: uploadFilename,
            forceResumeScore: overrideOptions?.forceResumeScore,
          });
          setExtractionProgress(null);
          return;
        }
        setStatusNotice(
          "Sign in to parse DOCX files on the server and save snapshots, or upload PDF / paste text directly."
        );
        setPipelineStage("IDLE");
        setExtractionProgress(null);
        return;
      }

      setPipelineStage("ANALYZING");
      setExtractionProgress({
        stage: "VALIDATING",
        message: "Validating content, classifying document type, and running 4-layer analysis...",
        percent: 88,
      });

      const reqRoleKey =
        mode === "TARGET_ROLE" && targetRoleKey !== "AUTO" ? targetRoleKey : "";

      let result: { ok: boolean; status: number; data: any };
      if (selectedFile && !overrideOptions?.customText) {
        const form = new FormData();
        form.append("file", selectedFile);
        form.append("mode", mode);
        if (reqRoleKey) form.append("targetRoleKey", reqRoleKey);
        if (effectivePaste.trim()) form.append("text", effectivePaste);
        if (overrideOptions?.forceResumeScore) form.append("forceResumeScore", "true");
        if (browserExtractResult?.success && browserExtractResult.text) {
          form.append("clientExtractedText", browserExtractResult.text);
          form.append("clientExtractionMethod", browserExtractResult.method);
          form.append("clientPageCount", String(browserExtractResult.pageCount || 1));
          form.append("clientPageTexts", JSON.stringify(browserExtractResult.pageTexts || []));
          form.append("clientRecoveryApplied", JSON.stringify(browserExtractResult.recoveryApplied || []));
          form.append("clientOcrUsed", String(Boolean(browserExtractResult.ocrUsed)));
          form.append("clientProcessingMs", String(browserExtractResult.processingDurationMs || 0));
        }
        if (mode === "MULTI_JD") {
          form.append("jdInputs", JSON.stringify(jdEntries.filter((j) => j.jdText.trim())));
        }
        result = await safeFetchJson("/api/resume-intelligence", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
      } else {
        result = await safeFetchJson("/api/resume-intelligence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            filename: selectedFile?.name || uploadFilename,
            text: effectivePaste,
            mode,
            targetRoleKey: reqRoleKey || undefined,
            forceResumeScore: overrideOptions?.forceResumeScore,
            jdInputs: mode === "MULTI_JD" ? jdEntries.filter((j) => j.jdText.trim()) : [],
          }),
        });
      }

      if (result.status === 401) {
        setIsAuthenticated(false);
        setPipelineStage("IDLE");
        setExtractionProgress(null);
        const recovered = browserExtractResult?.text || effectivePaste;
        if (recovered.trim()) {
          runInstantPreview(recovered, selectedFile?.name || uploadFilename);
        }
        return;
      }

      if (!result.ok) {
        setPipelineStage("EXTRACTION_FAILED");
        setExtractionFailure({
          error: result.data?.error || "Document extraction could not decode readable text.",
          code: result.data?.code,
          preview: result.data?.extractionPreview || browserExtractResult?.text,
          filename: result.data?.filename || selectedFile?.name,
        });
        throw new Error(result.data?.error || "Document analysis failed.");
      }

      const data = result.data;
      if (data.isNonResumeDocument && data.documentIntelligence) {
        setNonResumeDoc(data.documentIntelligence);
        setEditableExtractedText(data.documentIntelligence.sanitizedText || "");
        setPipelineStage("ANALYSIS_COMPLETED");
        setExtractionProgress(null);
        setStatusNotice(
          `Extracted "${data.documentIntelligence.filename}" (${data.documentIntelligence.documentTypeLabel}).`
        );
        return;
      }

      setActiveDoc({
        ...data.document,
        documentIntelligence: data.documentIntelligence,
      });
      setEditableExtractedText(data.document?.sanitizedText || "");
      setSelectedDocId(data.document.id);
      setAnalysis(data.analysis);
      if (data.analysis?.targetRoleKey) setTargetRoleKey(data.analysis.targetRoleKey);
      setMatchedJobs(data.matchedJobs || []);
      if (data.initialVersion) {
        setVersions([data.initialVersion]);
        setBuilderDraft(data.initialVersion.draft);
        setTemplateId(data.initialVersion.templateId || "EXECUTIVE_GOLD");
      }
      setSelectedFile(null);
      setPasteText("");
      setPipelineStage("ANALYSIS_COMPLETED");
      setExtractionProgress(null);
      setStatusNotice(
        `Analyzed "${data.document.title}" as ${data.analysis.targetRoleTitle || "Auto-Detected Role"} — ${data.analysis.overallScore}/100 (${data.analysis.gradeLabel}).`
      );
      await loadDocumentList();
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setPipelineStage("IDLE");
      } else {
        setStatusError(err?.message || "Failed to process document.");
      }
    } finally {
      setSubmitting(false);
      setExtractionProgress(null);
      abortControllerRef.current = null;
    }
  };

  const handleReAnalyzeMode = async (overrideMode?: ResumeAnalysisMode, overrideRole?: string) => {
    const nextMode = overrideMode || mode;
    const nextRoleRaw = overrideRole ?? targetRoleKey;
    const nextRole = nextRoleRaw && nextRoleRaw !== "AUTO" ? nextRoleRaw : null;

    if (!selectedDocId || selectedDocId === "preview" || isAuthenticated === false) {
      if (activeDoc?.sanitizedText) {
        const rep = analyzeResumeIntelligence({
          sanitizedText: activeDoc.sanitizedText,
          extractionQuality: activeDoc.extractionQuality ?? 96,
          mode: nextMode,
          targetRoleKey: nextRole,
          jdInputs: nextMode === "MULTI_JD" ? jdEntries.filter((j) => j.jdText.trim()) : [],
        });
        setAnalysis(rep);
        setStatusNotice(`Updated benchmark for ${rep.targetRoleTitle}: ${rep.overallScore}/100 (Role Fit ${rep.roleFitScore}/100).`);
      }
      return;
    }

    setSubmitting(true);
    setStatusError(null);
    try {
      const { ok, data } = await safeFetchJson(
        `/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: nextMode,
            targetRoleKey: nextRole,
            jdInputs: nextMode === "MULTI_JD" ? jdEntries.filter((j) => j.jdText.trim()) : [],
          }),
        }
      );
      if (!ok) throw new Error(data.error || "Re-analysis failed");
      setAnalysis(data.analysis);
      setMatchedJobs(data.matchedJobs || []);
      setStatusNotice(
        `Updated ${data.analysis.targetRoleTitle || nextMode}: Readiness ${data.analysis.overallScore}/100 • Role Fit ${data.analysis.roleFitScore}/100.`
      );
    } catch (err: any) {
      setStatusError(err?.message || "Re-analysis failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBuilderVersion = async () => {
    if (!selectedDocId || !builderDraft || !isAuthenticated) {
      setStatusNotice("Sign in to persist Builder Snapshots in your Resume Vault.");
      return;
    }
    setSavingVersion(true);
    setStatusError(null);
    try {
      const { ok, data } = await safeFetchJson(
        `/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/versions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            templateId,
            draft: builderDraft,
            targetRoleKey: mode === "TARGET_ROLE" && targetRoleKey !== "AUTO" ? targetRoleKey : undefined,
          }),
        }
      );
      if (!ok) throw new Error(data.error || "Could not save draft snapshot.");
      setVersions((prev) => [data.version, ...prev]);
      if (data.analysis) setAnalysis((prev) => ({ ...(prev || {}), ...data.analysis }));
      setStatusNotice(
        `Saved ${data.version.label} (New ATS Score: ${data.version.scoreSnapshot}/100).`
      );
    } catch (err: any) {
      setStatusError(err?.message || "Save failed.");
    } finally {
      setSavingVersion(false);
    }
  };

  const handleExport = async (format: "pdf" | "docx" | "txt" | "json") => {
    if (!selectedDocId || !isAuthenticated) {
      if (builderDraft && format === "txt") {
        const text = renderResumePlainText(builderDraft, templateId);
        const blob = new Blob([text], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "veyrai_resume_preview.txt";
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
      setStatusNotice("Sign in to download verified binary PDF & OOXML DOCX resume packages.");
      return;
    }
    setExportingFormat(format);
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, templateId, draft: builderDraft }),
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(activeDoc?.title || "veyrai_resume").replace(/\s+/g, "_")}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setStatusError(err?.message || `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!confirm("Delete this resume document and its analysis history?")) return;
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(docId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== docId));
        if (selectedDocId === docId) {
          setSelectedDocId(null);
          setActiveDoc(null);
          setAnalysis(null);
        }
      }
    } catch {}
  };

  const stopAdvisorSession = useCallback(async () => {
    try { wsRef.current?.close(1000, "Advisor ended"); } catch {}
    wsRef.current = null;
    if (micCtxRef.current && micCtxRef.current.state !== "closed") {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    if (playCtxRef.current && playCtxRef.current.state !== "closed") {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setAdvisorAiSpeaking(false);

    if (selectedDocId && selectedDocId !== "preview" && advisorSessionId) {
      const dur = sessionStartRef.current
        ? Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000))
        : 0;
      await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/advisor`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: advisorSessionId,
          callId: advisorCallId,
          transcript: advisorTranscript,
          durationSeconds: dur,
        }),
      }).catch(() => {});
    }
    setAdvisorStatus("completed");
  }, [selectedDocId, advisorSessionId, advisorCallId, advisorTranscript]);

  useEffect(() => {
    return () => {
      try { wsRef.current?.close(1000, "Unmount"); } catch {}
      try { micCtxRef.current?.close(); } catch {}
      try { playCtxRef.current?.close(); } catch {}
    };
  }, []);

  const startAdvisorSession = async () => {
    if (!isAuthenticated) {
      setAdvisorError("Sign in to unlock real-time Cartesia Managed Agent voice resume coaching.");
      return;
    }
    if (!selectedDocId || selectedDocId === "preview") {
      setAdvisorError("Save your resume in the Vault first before starting voice coaching.");
      return;
    }
    if (!advisorConsent) {
      setAdvisorError("Please confirm voice processing and auto-redaction consent first.");
      return;
    }
    setAdvisorStatus("connecting");
    setAdvisorError(null);
    setAdvisorTranscript([]);

    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/advisor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consentAccepted: true,
          analysisId: analysis?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.advisorAvailable || !data.wsUrl) {
        throw new Error(data.reason || data.error || "Cartesia Resume Advisor unavailable.");
      }

      setAdvisorModel(data.modelDisplayName || data.modelId || "gpt-5.4-mini");
      setAdvisorSessionId(data.sessionId);
      if (data.callId) setAdvisorCallId(data.callId);
      sessionStartRef.current = Date.now();

      const ws = new WebSocket(data.wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify(data.sessionCreatePayload));
      };

      ws.onmessage = async (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === "session_ready") {
            setAdvisorStatus("active");
            if (msg.call_id) setAdvisorCallId(msg.call_id);
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1, sampleRate: 16000 },
              });
              const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
              const micCtx = new AudioCtx({ sampleRate: 16000 });
              micCtxRef.current = micCtx;
              const source = micCtx.createMediaStreamSource(stream);
              const proc = micCtx.createScriptProcessor(1024, 1, 1);
              proc.onaudioprocess = (ev) => {
                if (advisorMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
                const ch = ev.inputBuffer.getChannelData(0);
                const pcm = new Int16Array(ch.length);
                for (let i = 0; i < ch.length; i++) {
                  const s = Math.max(-1, Math.min(1, ch[i]));
                  pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
                }
                ws.send(JSON.stringify({ type: "audio_input", audio: arrayBufferToBase64(pcm.buffer) }));
              };
              source.connect(proc);
              proc.connect(micCtx.destination);
            } catch {
              setAdvisorError("Microphone permission blocked; listening to advisor audio output only.");
            }
          } else if (msg.type === "audio_output" && typeof msg.audio === "string") {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (!playCtxRef.current || playCtxRef.current.state === "closed") {
              playCtxRef.current = new AudioCtx({ sampleRate: 16000 });
              nextPlayRef.current = playCtxRef.current.currentTime;
            }
            const pCtx = playCtxRef.current;
            const pcm16 = base64ToInt16Array(msg.audio);
            const f32 = new Float32Array(pcm16.length);
            for (let i = 0; i < pcm16.length; i++) f32[i] = pcm16[i] / 32768;
            const buf = pCtx.createBuffer(1, f32.length, 16000);
            buf.copyToChannel(f32, 0);
            const src = pCtx.createBufferSource();
            src.buffer = buf;
            src.connect(pCtx.destination);
            setAdvisorAiSpeaking(true);
            src.onended = () => setAdvisorAiSpeaking(false);
            const startAt = Math.max(pCtx.currentTime, nextPlayRef.current);
            src.start(startAt);
            nextPlayRef.current = startAt + buf.duration;
          } else if (msg.type === "transcript" || msg.type === "user_transcript") {
            if (msg.is_final && msg.text) {
              setAdvisorTranscript((prev) => [...prev, { role: "candidate", text: String(msg.text) }]);
            }
          } else if (msg.type === "turn_ended" && msg.text) {
            setAdvisorTranscript((prev) => [...prev, { role: "advisor", text: String(msg.text) }]);
          }
        } catch {}
      };

      ws.onerror = () => {
        setAdvisorStatus("error");
        setAdvisorError("WebSocket connection to Cartesia Resume Advisor failed.");
      };
    } catch (err: any) {
      setAdvisorStatus("error");
      setAdvisorError(err?.message || "Failed to start Resume Advisor.");
    }
  };

  return (
    <main className="veyra-grain relative flex flex-col w-full min-h-screen overflow-x-hidden bg-[#06070d] text-white">
      {/* Flagship Radial Atmospheric Lighting matching Landing Page & Your Studio */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-80"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle at 75% 18%, rgba(255,229,127,0.08), transparent 45%), radial-gradient(circle at 22% 28%, rgba(129,140,248,0.09), transparent 52%)",
        }}
      />

      {/* Editorial Hero Header */}
      <section className="relative z-10 pt-24 sm:pt-28 pb-10 px-4 sm:px-6 lg:px-10 border-b border-white/10">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.26em] text-[#FFE57F]">
              VEYRAI RESUME INTELLIGENCE
            </div>
            <div className="space-y-1.5">
              <h1 className="text-3xl sm:text-5xl xl:text-[54px] font-black uppercase tracking-[-0.035em] leading-[0.96] text-white">
                YOUR CAREER STORY.
                <br />
                AUDITED WITHOUT NOISE.
              </h1>
              <p className="text-xl sm:text-3xl font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100 tracking-tight">
                Honest diagnostics, zero fabricated claims, live voice mentorship.
              </p>
            </div>
            <p className="text-sm sm:text-base text-slate-300 font-light leading-relaxed max-w-2xl">
              Run our 6-dimension deterministic ATS audit with prompt-injection firewalls, benchmark against 20 engineering role profiles or multiple Job Descriptions, refine weak bullets safely, and discuss gaps live with Elena Rostova via Cartesia Managed Agents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUploadFilename("Sample_Senior_Fullstack_Resume.txt");
                setPasteText(SAMPLE_RESUME_TEXT);
                setSelectedFile(null);
                runInstantPreview(SAMPLE_RESUME_TEXT, "Aarav Mehta (Sample Benchmark)");
              }}
              className="group inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors cursor-pointer"
            >
              <span>Try Sample Benchmark</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
            <Link
              href="/resumes"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-200 hover:text-white border border-white/20 hover:border-white/40 transition-colors"
            >
              <span>Classic Vault</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Workspace */}
      <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-8 space-y-6 flex-1">
        {/* Graceful Sign-In Prompt (replaces raw red Unauthorized bar) */}
        {isAuthenticated === false && (
          <div className="p-4 sm:p-5 rounded-2xl border border-[#FFE57F]/30 bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-[#FFE57F] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                <span className="font-semibold text-white">Preview Mode Active:</span> Paste any resume or load the sample above for an instant 6-dimension benchmark. Sign in free to persist files in your Vault, download binary PDF/DOCX exports, and speak with the Cartesia Voice Advisor.
              </div>
            </div>
            <Link
              href="/login?returnUrl=/resume-intelligence"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs uppercase tracking-wider shrink-0"
            >
              <span>Sign In Free</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {statusError && (
          <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}
        {statusNotice && (
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-[#FFE57F]/30 text-xs text-amber-100 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#FFE57F] shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Ingestion & Vault */}
          <div className="lg:col-span-4 space-y-6">
            <form
              onSubmit={handleUploadAnalyze}
              className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFE57F] flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Ingest &amp; Benchmark</span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setUploadFilename("Sample_Senior_Fullstack_Resume.txt");
                    setPasteText(SAMPLE_RESUME_TEXT);
                    setSelectedFile(null);
                  }}
                  className="text-[11px] font-mono text-slate-300 hover:text-[#FFE57F] underline cursor-pointer"
                >
                  Paste Sample
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                  PDF, DOCX, or TXT (Max 5 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedFile(f);
                    if (f) setUploadFilename(f.name);
                  }}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-white/20 file:bg-white/[0.06] file:text-white file:font-semibold hover:file:border-[#FFE57F]/50 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Or Paste Resume Text
                </label>
                <textarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste plain resume text for immediate scoring..."
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#FFE57F]/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    Evaluation Mode
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ResumeAnalysisMode)}
                    className="w-full rounded-lg bg-black/60 border border-white/15 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="GENERAL">Auto-Detect Role</option>
                    <option value="TARGET_ROLE">Target Role ({roleOptions.length})</option>
                    <option value="MULTI_JD">Multi-JD Match</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    Role Profile
                  </label>
                  <select
                    value={targetRoleKey}
                    onChange={(e) => {
                      setTargetRoleKey(e.target.value);
                      if (e.target.value !== "AUTO") setMode("TARGET_ROLE");
                    }}
                    className="w-full rounded-lg bg-black/60 border border-white/15 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="AUTO">Auto-Detect From Resume</option>
                    {roleOptions.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    Scanned PDF OCR Language
                  </label>
                  <select
                    value={ocrLanguage}
                    onChange={(e) => setOcrLanguage(e.target.value)}
                    className="w-full rounded-lg bg-black/60 border border-white/15 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="eng">English (Default)</option>
                    <option value="eng+hin">English + Hindi</option>
                    <option value="spa">Spanish</option>
                    <option value="fra">French</option>
                    <option value="deu">German</option>
                    <option value="por">Portuguese</option>
                  </select>
                </div>
              </div>

              {submitting && extractionProgress && (
                <div className="p-3.5 rounded-xl bg-black/60 border border-[#FFE57F]/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-[#FFE57F] truncate">{extractionProgress.message}</span>
                    <button
                      type="button"
                      onClick={handleCancelExtraction}
                      className="text-rose-300 hover:text-rose-200 underline shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#FFE57F] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(8, extractionProgress.percent || 20))}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-[#FFE57F] text-[#06070d] font-black uppercase tracking-wider text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? extractionProgress?.stage === "OCR_FALLBACK"
                    ? "Running Local OCR..."
                    : pipelineStage === "EXTRACTING"
                    ? "Extracting & Reconstructing..."
                    : "Classifying & Evaluating..."
                  : isAuthenticated === false
                  ? "Run Instant Benchmark"
                  : "Analyze & Save"}
              </button>
            </form>

            {/* Saved Documents Vault */}
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <h3 className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-300">
                  Saved Vault ({documents.length})
                </h3>
              </div>
              {loadingList ? (
                <p className="text-xs text-slate-500">Checking session vault...</p>
              ) : documents.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  {isAuthenticated === false
                    ? "Sign in above to keep versioned PDF/DOCX snapshots across devices."
                    : "No saved resumes yet. Upload a PDF/DOCX or paste text to begin."}
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {documents.map((doc) => {
                    const isSelected = selectedDocId === doc.id;
                    return (
                      <div
                        key={doc.id}
                        className={`p-3 rounded-xl border transition flex items-start justify-between gap-2 ${
                          isSelected
                            ? "bg-[#FFE57F]/10 border-[#FFE57F]/50"
                            : "bg-black/40 border-white/10 hover:border-white/25"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => loadDocumentDetail(doc.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-bold text-white truncate">{doc.title}</div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {doc.extractionMethod} • {doc.extractionQuality}% clarity
                          </div>
                          {doc.latestAnalysis && (
                            <div className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-mono text-[#FFE57F]">
                              <span>{doc.latestAnalysis.overallScore}/100</span>
                              <span className="text-slate-600">•</span>
                              <span>{doc.latestAnalysis.gradeLabel}</span>
                            </div>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          title="Delete document"
                          className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Clean Editorial Single-Row Tabs & Workspace */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex items-center gap-1 sm:gap-2 border-b border-white/10 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "diagnostics", label: "ATS Score", icon: ShieldCheck },
                  { id: "builder", label: "Rewrite & Builder", icon: FileText },
                  { id: "multi_jd", label: "Target Roles & JD", icon: Layers },
                  { id: "advisor", label: "Voice Advisor", icon: Mic },
                  { id: "roadmap", label: "Roadmap & Jobs", icon: Target },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-mono uppercase tracking-wider whitespace-nowrap border-b-2 transition cursor-pointer ${
                      active
                        ? "border-[#FFE57F] text-[#FFE57F] font-bold"
                        : "border-transparent text-slate-400 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {nonResumeDoc ? (
              <div className="p-6 sm:p-8 rounded-2xl border border-[#FFE57F]/40 bg-white/[0.03] space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFE57F]">
                      DOCUMENT CLASSIFIED • {nonResumeDoc.documentTypeLabel} ({nonResumeDoc.classificationConfidence}% confidence)
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      {nonResumeDoc.filename}
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-100 leading-relaxed">
                      {nonResumeDoc.nonResumeNotice}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono text-slate-300">
                    <span className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10">
                      Method: {nonResumeDoc.extractionMethod}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10">
                      Pages: {nonResumeDoc.pageCount || 1}
                    </span>
                    {nonResumeDoc.detectedLanguage && (
                      <span className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10">
                        Lang: {nonResumeDoc.detectedLanguage}
                      </span>
                    )}
                    {nonResumeDoc.ocrUsed && (
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-950/60 border border-indigo-400/30 text-indigo-200">
                        OCR Recovered
                      </span>
                    )}
                  </div>
                </div>

                {Array.isArray(nonResumeDoc.classificationSignals) && nonResumeDoc.classificationSignals.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {nonResumeDoc.classificationSignals.map((sig: string) => (
                      <span
                        key={sig}
                        className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] text-slate-300"
                      >
                        {sig}
                      </span>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Extracted Document Preview (Editable)</span>
                    <span>
                      {(nonResumeDoc.recoveryAttempted || []).join(", ") || "Clean Native Extraction"}
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={editableExtractedText}
                    onChange={(e) => setEditableExtractedText(e.target.value)}
                    className="w-full rounded-xl bg-black/60 border border-white/15 p-3.5 text-xs font-mono text-slate-200 leading-relaxed"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {nonResumeDoc.recommendedAction === "USE_AS_TARGET_JD" && (
                    <button
                      type="button"
                      onClick={() => {
                        setJdEntries([
                          {
                            jobTitle: nonResumeDoc.filename.replace(/\.[^.]+$/, ""),
                            companyName: "Target Employer",
                            jdText: editableExtractedText,
                          },
                        ]);
                        setMode("MULTI_JD");
                        setNonResumeDoc(null);
                        setActiveTab("multi_jd");
                        setStatusNotice("Loaded extracted Job Description into Multi-JD Matching.");
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Use as Target Job Description
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNonResumeDoc(null);
                      setSelectedFile(null);
                      setStatusNotice("Ready for your Résumé or CV upload.");
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white text-[#06070d] font-bold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Upload Résumé Instead
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUploadAnalyze(undefined, {
                        forceResumeScore: true,
                        customText: editableExtractedText,
                      })
                    }
                    className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs text-slate-200 font-mono cursor-pointer"
                  >
                    Score as Résumé Anyway
                  </button>
                </div>
              </div>
            ) : extractionFailure ? (
              <div className="p-8 sm:p-10 rounded-2xl border border-rose-500/40 bg-rose-950/20 space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-rose-300">
                      EXTRACTION GUARD • {extractionFailure.code || "EXTRACTION_FAILED"}
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      Could not score &ldquo;{extractionFailure.filename || "uploaded file"}&rdquo;
                    </h3>
                    <p className="text-xs sm:text-sm text-rose-100/90 leading-relaxed">
                      {extractionFailure.error}
                    </p>
                  </div>
                </div>
                {extractionFailure.preview && (
                  <div className="p-4 rounded-xl bg-black/60 border border-white/10 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      Raw Extraction Sample (Refused to Score Incorrectly)
                    </div>
                    <pre className="text-[11px] text-slate-400 font-mono whitespace-pre-wrap break-all max-h-32 overflow-y-auto">
                      {extractionFailure.preview.slice(0, 500)}
                    </pre>
                  </div>
                )}
                <p className="text-xs text-slate-300">
                  Tip: Paste your resume text on the left or export a standard UTF-8 PDF / DOCX to generate an accurate scorecard.
                </p>
              </div>
            ) : !activeDoc || !analysis ? (
              <div className="p-10 sm:p-14 rounded-2xl border border-white/10 bg-white/[0.02] text-center space-y-4">
                <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#FFE57F]">
                  AWAITING DOCUMENT
                </div>
                <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
                  Benchmarked to Recruiter Precision.
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 font-light max-w-lg mx-auto leading-relaxed">
                  Paste your resume on the left, upload a PDF or DOCX, or click &ldquo;Try Sample Benchmark&rdquo; above to inspect the full 6-dimension ATS audit and Cartesia Voice Career Advisor.
                </p>
              </div>
            ) : (
              <>
                {activeDoc.promptInjectionDetected && (
                  <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-100 flex items-start gap-3">
                    <ShieldAlert className="w-4 h-4 text-[#FFE57F] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-[#FFE57F]">Prompt-Injection Firewall Triggered:</strong>{" "}
                      Embedded manipulation directives ({(activeDoc.promptInjectionFlags || []).join(", ")}) were neutralized prior to scoring.
                    </div>
                  </div>
                )}

                {/* TAB 1: ATS SCORE & DIAGNOSTICS */}
                {activeTab === "diagnostics" && (
                  <div className="space-y-6">
                    <div className="p-6 sm:p-8 rounded-2xl border border-white/10 bg-white/[0.02] grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                      <div className="md:col-span-4 flex flex-col items-center justify-center p-6 rounded-2xl bg-black/50 border border-[#FFE57F]/25 text-center">
                        <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                          Readiness Index
                        </div>
                        <div className="text-5xl font-black text-[#FFE57F] mt-2 tracking-tight">
                          {analysis.overallScore}
                          <span className="text-lg text-slate-500 font-normal">/100</span>
                        </div>
                        <div className="mt-2 font-serif italic text-lg text-amber-100">
                          {analysis.gradeLabel}
                        </div>
                        <div className="mt-3 flex flex-wrap justify-center gap-2 text-[10px] font-mono text-slate-300">
                          <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10">
                            Parse: {analysis.parseability?.score ?? analysis.atsCompatibilityScore}%
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10">
                            Role Fit: {analysis.roleFitScore ?? analysis.overallScore}%
                          </span>
                        </div>
                        <div className="mt-2.5 text-[10px] font-mono text-slate-500">
                          {analysis.attribution?.evaluationSource}
                        </div>
                      </div>

                      <div className="md:col-span-8 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                          <div>
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                              Benchmark: {analysis.targetRoleTitle || analysis.mode}
                            </h3>
                            {analysis.autoSelectedRole && (
                              <div className="text-[11px] text-slate-400">
                                Auto-Detected Best Match: <span className="text-[#FFE57F]">{analysis.autoSelectedRole.title}</span> ({analysis.autoSelectedRole.confidencePercent}% confidence)
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowExtractionPreview((v) => !v)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-mono text-slate-200 cursor-pointer"
                            >
                              {showExtractionPreview ? "Hide Extracted Text" : "Extraction Preview"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const blob = new Blob([JSON.stringify({ document: activeDoc, analysis }, null, 2)], {
                                  type: "application/json",
                                });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement("a");
                                a.href = url;
                                a.download = `${(activeDoc?.title || "resume_diagnostic").replace(/\s+/g, "_")}_audit.json`;
                                a.click();
                                URL.revokeObjectURL(url);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#FFE57F]/15 hover:bg-[#FFE57F]/25 border border-[#FFE57F]/30 text-[10px] font-mono text-[#FFE57F] cursor-pointer"
                            >
                              JSON Audit
                            </button>
                          </div>
                        </div>

                        {showExtractionPreview && (activeDoc?.extractionPreview || activeDoc?.sanitizedText) && (
                          <div className="p-3.5 rounded-xl bg-black/60 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                              <span>EXTRACTED TEXT ({activeDoc.extractionMethod} • {activeDoc.extractionConfidence || "VERIFIED"})</span>
                              <span>{activeDoc.extractionQuality}% Clarity</span>
                            </div>
                            <pre className="text-[11px] text-slate-300 font-mono whitespace-pre-wrap max-h-44 overflow-y-auto">
                              {activeDoc.extractionPreview || String(activeDoc.sanitizedText || "").slice(0, 1400)}
                            </pre>
                          </div>
                        )}

                        {(analysis.detectedRoles || []).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1">
                              Confirm / Switch Role:
                            </span>
                            {analysis.detectedRoles.slice(0, 4).map((dr) => {
                              const isCurrent = dr.key === analysis.targetRoleKey;
                              return (
                                <button
                                  key={dr.key}
                                  type="button"
                                  onClick={() => {
                                    setTargetRoleKey(dr.key);
                                    setMode("TARGET_ROLE");
                                    handleReAnalyzeMode("TARGET_ROLE", dr.key);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border transition cursor-pointer ${
                                    isCurrent
                                      ? "bg-[#FFE57F]/20 border-[#FFE57F]/50 text-[#FFE57F] font-bold"
                                      : "bg-black/50 border-white/10 text-slate-300 hover:border-white/30"
                                  }`}
                                >
                                  {dr.title} ({dr.confidencePercent}%)
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="space-y-3">
                          {(analysis.dimensionScores || []).map((dim) => (
                            <div key={dim.key} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-200 font-medium">
                                  {dim.label}{" "}
                                  <span className="text-slate-500 font-mono text-[10px]">
                                    ({dim.weightPercent}%)
                                  </span>
                                </span>
                                <span className="font-mono font-bold text-[#FFE57F]">
                                  {dim.score}/100
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-black/70 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    dim.score >= 78
                                      ? "bg-emerald-400"
                                      : dim.score >= 58
                                      ? "bg-[#FFE57F]"
                                      : "bg-rose-400"
                                  }`}
                                  style={{ width: `${dim.score}%` }}
                                />
                              </div>
                              <p className="text-[11px] text-slate-400">{dim.guidance}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                        <h4 className="text-[11px] font-mono uppercase tracking-[0.2em] text-emerald-300">
                          Verified Skills Present ({analysis.matchedKeywords?.length || 0})
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysis.matchedKeywords || []).map((kw) => (
                            <span
                              key={kw}
                              className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-700/40 text-emerald-200 text-xs font-mono"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                        <h4 className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFE57F]">
                          Critical Role Gaps ({analysis.missingKeywords?.critical?.length || 0})
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysis.missingKeywords?.critical || []).map((kw) => (
                            <span
                              key={kw}
                              className="px-2.5 py-1 rounded-lg bg-[#FFE57F]/10 border border-[#FFE57F]/30 text-amber-100 text-xs font-mono"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {(analysis.demonstratedCapabilities || []).length > 0 && (
                      <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                        <h4 className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFE57F]">
                          Semantically Demonstrated Capabilities ({analysis.demonstratedCapabilities.length})
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {analysis.demonstratedCapabilities.map((cap) => (
                            <div key={cap.id} className="p-3.5 rounded-xl bg-black/50 border border-white/10 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white">{cap.capabilityName}</span>
                                <span className="text-[10px] font-mono text-emerald-300">{cap.category}</span>
                              </div>
                              <p className="text-[11px] text-slate-400">{cap.summaryDescription}</p>
                              <p className="text-[11px] font-mono text-amber-100/90 border-l-2 border-[#FFE57F]/40 pl-2">
                                &ldquo;{cap.evidenceQuote}&rdquo;
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(analysis.insufficientEvidenceFlags || []).length > 0 && (
                      <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-950/20 space-y-1.5 text-xs text-amber-100">
                        <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#FFE57F]">
                          Transparency &amp; Insufficient Evidence Notices
                        </div>
                        {analysis.insufficientEvidenceFlags.map((flag, i) => (
                          <div key={i} className="flex items-start gap-2 text-[11px]">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#FFE57F] shrink-0 mt-0.5" />
                            <span>{flag}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {analysis.subMetrics && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {(
                          [
                            ["Parseability", analysis.subMetrics.parseabilityScore],
                            ["Section Structure", analysis.subMetrics.structureCompletenessScore],
                            ["Keyword Coverage", analysis.subMetrics.keywordCoverageScore],
                            ["Semantic Alignment", analysis.subMetrics.semanticSkillAlignmentScore],
                            ["Quantified Impact", analysis.subMetrics.quantifiedImpactScore],
                            ["Action Verbs", analysis.subMetrics.actionVerbStrengthScore],
                            ["Clarity & Format", analysis.subMetrics.readabilityAndFormattingScore],
                            ["Role-Specific Fit", analysis.subMetrics.roleSpecificFitScore],
                          ] as const
                        ).map(([label, val]) => (
                          <div key={label} className="p-3.5 rounded-xl border border-white/10 bg-black/40">
                            <div className="text-[10px] font-mono uppercase text-slate-400">{label}</div>
                            <div className="text-xl font-black text-white mt-1">{val}<span className="text-xs text-slate-500 font-normal">/100</span></div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: REWRITE & BUILDER */}
                {activeTab === "builder" && (
                  <div className="space-y-6">
                    <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                          Non-Fabricating Bullet Coach
                        </h3>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#FFE57F]">
                          Replace placeholders only with true metrics
                        </span>
                      </div>
                      {(analysis.weakBulletRewrites || []).length === 0 ? (
                        <p className="text-xs text-emerald-300">
                          All parsed bullets demonstrate strong action verbs and verifiable detail.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {analysis.weakBulletRewrites.map((item, idx) => (
                            <div
                              key={idx}
                              className="p-4 rounded-xl bg-black/50 border border-white/10 space-y-2 text-xs"
                            >
                              <div className="text-rose-300">
                                <strong>Original:</strong> {item.original}
                              </div>
                              <div className="text-slate-400 text-[11px]">
                                <strong>Diagnostic:</strong> {item.issue}
                              </div>
                              <div className="text-emerald-300">
                                <strong>Suggested Structure:</strong> {item.suggestedTemplate}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {builderDraft && (
                      <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                          <div>
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                              ATS Resume Builder &amp; Export
                            </h3>
                            <p className="text-xs text-slate-400">
                              Download real PDF, OOXML DOCX, TXT, or JSON packages.
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={templateId}
                              onChange={(e) => setTemplateId(e.target.value as ResumeTemplateId)}
                              className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-2 text-xs text-white"
                            >
                              <option value="EXECUTIVE_GOLD">Executive Gold</option>
                              <option value="MINIMAL_ATS">Minimal ATS Parser-Safe</option>
                              <option value="TECHNICAL_ENGINEERING">Technical Engineering First</option>
                            </select>
                            <button
                              type="button"
                              onClick={handleSaveBuilderVersion}
                              disabled={savingVersion}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFE57F] text-[#06070d] text-xs font-bold uppercase tracking-wider cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingVersion ? "Saving..." : "Save Snapshot"}</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <input
                            value={builderDraft.fullName}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, fullName: e.target.value })}
                            placeholder="Full Name"
                            className="rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-white"
                          />
                          <input
                            value={builderDraft.headline}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, headline: e.target.value })}
                            placeholder="Target Headline"
                            className="rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-white"
                          />
                          <input
                            value={builderDraft.email}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, email: e.target.value })}
                            placeholder="Email"
                            className="rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-white"
                          />
                          <input
                            value={builderDraft.skills.join(", ")}
                            onChange={(e) =>
                              setBuilderDraft({
                                ...builderDraft,
                                skills: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="Technical skills (comma separated)"
                            className="rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-white"
                          />
                        </div>

                        <textarea
                          rows={2}
                          value={builderDraft.summary}
                          onChange={(e) => setBuilderDraft({ ...builderDraft, summary: e.target.value })}
                          placeholder="Professional Summary"
                          className="w-full rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                        />

                        <textarea
                          rows={4}
                          value={(builderDraft.experience[0]?.bullets || []).join("\n")}
                          onChange={(e) => {
                            const nextExp = [...builderDraft.experience];
                            nextExp[0] = {
                              ...(nextExp[0] || { role: "Engineer", company: "Company", period: "" }),
                              bullets: e.target.value.split("\n"),
                            };
                            setBuilderDraft({ ...builderDraft, experience: nextExp });
                          }}
                          className="w-full rounded-lg bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                        />

                        <div className="p-4 rounded-xl bg-black/60 border border-white/10 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                              Live ATS Plaintext Preview ({versions.length} snapshots)
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {(["pdf", "docx", "txt", "json"] as const).map((fmt) => (
                                <button
                                  key={fmt}
                                  type="button"
                                  onClick={() => handleExport(fmt)}
                                  disabled={exportingFormat === fmt}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-[11px] font-mono uppercase text-white cursor-pointer"
                                >
                                  <Download className="w-3 h-3 text-[#FFE57F]" />
                                  <span>{exportingFormat === fmt ? "..." : fmt}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                          <pre className="text-[11px] text-slate-300 font-mono whitespace-pre-wrap max-h-56 overflow-y-auto">
                            {renderResumePlainText(builderDraft, templateId)}
                          </pre>
                        </div>
                      </div>
                    )}

                      {analysis.coverLetterDraft && (
                        <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                            <div>
                              <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                                Honest Evidence-Based Cover Letter Template
                              </h3>
                              <p className="text-[11px] text-slate-400">
                                Uses only skills and capabilities verified in your resume. Fill bracketed placeholders accurately.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(analysis.coverLetterDraft);
                                setStatusNotice("Cover letter template copied to clipboard.");
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-[11px] font-mono text-white cursor-pointer"
                            >
                              Copy Draft
                            </button>
                          </div>
                          <pre className="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed p-4 rounded-xl bg-black/50 border border-white/10">
                            {analysis.coverLetterDraft}
                          </pre>
                        </div>
                      )}
                  </div>
                )}

                {/* TAB 3: MULTI-JD & 20 TARGET ROLES */}
                {activeTab === "multi_jd" && (
                  <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                          Multi-JD Comparison &amp; 20 Role Profiles
                        </h3>
                        <p className="text-xs text-slate-400">
                          Compare one resume across multiple target Job Descriptions cleanly.
                        </p>
                      </div>
                      <select
                        value={targetRoleKey}
                        onChange={(e) => {
                          setTargetRoleKey(e.target.value);
                          setMode("TARGET_ROLE");
                          handleReAnalyzeMode("TARGET_ROLE", e.target.value);
                        }}
                        className="rounded-lg bg-black/60 border border-white/15 px-3 py-2 text-xs text-white"
                      >
                        {roleOptions.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-3">
                      {jdEntries.map((jd, idx) => (
                        <div key={idx} className="p-4 rounded-xl bg-black/50 border border-white/10 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <input
                              value={jd.jobTitle}
                              onChange={(e) => {
                                const copy = [...jdEntries];
                                copy[idx].jobTitle = e.target.value;
                                setJdEntries(copy);
                              }}
                              placeholder="Job Title"
                              className="rounded-lg bg-black/60 border border-white/15 px-3 py-2 text-white"
                            />
                            <input
                              value={jd.companyName}
                              onChange={(e) => {
                                const copy = [...jdEntries];
                                copy[idx].companyName = e.target.value;
                                setJdEntries(copy);
                              }}
                              placeholder="Company Name"
                              className="rounded-lg bg-black/60 border border-white/15 px-3 py-2 text-white"
                            />
                          </div>
                          <textarea
                            rows={3}
                            value={jd.jdText}
                            onChange={(e) => {
                              const copy = [...jdEntries];
                              copy[idx].jdText = e.target.value;
                              setJdEntries(copy);
                            }}
                            placeholder="Paste Job Description requirements..."
                            className="w-full rounded-lg bg-black/60 border border-white/15 px-3 py-2 text-xs text-slate-200"
                          />
                        </div>
                      ))}

                      <div className="flex flex-wrap gap-2">
                        {jdEntries.length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              setJdEntries([...jdEntries, { jobTitle: "", companyName: "", jdText: "" }])
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-white/15 text-xs font-mono text-slate-200 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add JD</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMode("MULTI_JD");
                            handleReAnalyzeMode("MULTI_JD");
                          }}
                          disabled={submitting}
                          className="px-5 py-2 rounded-lg bg-white hover:bg-[#FFE57F] text-[#06070d] font-black uppercase tracking-wider text-xs cursor-pointer"
                        >
                          Compare JDs
                        </button>
                      </div>
                    </div>

                    {(analysis.multiJdComparisons || []).length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        {analysis.multiJdComparisons.map((row) => (
                          <div
                            key={row.index}
                            className="p-4 rounded-xl bg-black/50 border border-[#FFE57F]/25 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-bold text-white">{row.jobTitle}</div>
                                <div className="text-[11px] text-slate-400">{row.companyName}</div>
                              </div>
                              <div className="text-xl font-black text-[#FFE57F]">{row.matchScore}%</div>
                            </div>
                            <div className="text-[11px] text-emerald-300">
                              Matched: {row.matchedKeywords.join(", ") || "none"}
                            </div>
                            <div className="text-[11px] text-amber-200">
                              Gaps: {row.missingKeywords.join(", ") || "none"}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: TALK TO YOUR RESUME (CARTESIA MANAGED AGENT) */}
                {activeTab === "advisor" && (
                  <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-2 uppercase tracking-wide">
                          <Volume2 className="w-4 h-4 text-[#FFE57F]" />
                          <span>Talk to Your Resume</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Real-time voice mentorship powered by Cartesia Managed Agents grounded in your exact ATS report.
                        </p>
                      </div>
                      {advisorModel && (
                        <span className="px-3 py-1 rounded-lg bg-emerald-950/60 border border-emerald-700/50 text-[10px] font-mono text-emerald-300">
                          {advisorModel}
                        </span>
                      )}
                    </div>

                    <label className="flex items-start gap-2.5 p-4 rounded-xl bg-black/50 border border-white/10 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={advisorConsent}
                        onChange={(e) => setAdvisorConsent(e.target.checked)}
                        className="mt-0.5 accent-[#FFE57F]"
                      />
                      <span>
                        I consent to real-time voice coaching via Cartesia Managed Agents. External Cartesia call audio is automatically retrieved for your session summary and redacted upon completion.
                      </span>
                    </label>

                    {advisorError && (
                      <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
                        {advisorError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {advisorStatus !== "active" ? (
                        <button
                          type="button"
                          onClick={startAdvisorSession}
                          disabled={advisorStatus === "connecting"}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-[#FFE57F] text-[#06070d] font-black uppercase tracking-wider text-xs cursor-pointer disabled:opacity-50"
                        >
                          <Mic className="w-4 h-4" />
                          <span>
                            {advisorStatus === "connecting"
                              ? "Connecting Cartesia Agent..."
                              : "Start Voice Coaching"}
                          </span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setAdvisorMuted(!advisorMuted)}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-mono uppercase border cursor-pointer ${
                              advisorMuted
                                ? "bg-amber-950/60 border-amber-500/50 text-amber-200"
                                : "bg-black/60 border-white/20 text-white"
                            }`}
                          >
                            {advisorMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                            <span>{advisorMuted ? "Unmute" : "Mute"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={stopAdvisorSession}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                          >
                            <PhoneOff className="w-4 h-4" />
                            <span>End &amp; Redact</span>
                          </button>
                          <span className="text-xs font-mono text-[#FFE57F]">
                            {advisorAiSpeaking ? "Elena Speaking..." : "Listening on Cartesia WebSocket"}
                          </span>
                        </>
                      )}
                    </div>

                    {advisorTranscript.length > 0 && (
                      <div className="p-4 rounded-xl bg-black/50 border border-white/10 space-y-2 max-h-64 overflow-y-auto text-xs">
                        {advisorTranscript.map((turn, i) => (
                          <div key={i} className={turn.role === "advisor" ? "text-[#FFE57F]" : "text-slate-200"}>
                            <strong className="uppercase font-mono text-[10px] mr-2">
                              {turn.role === "advisor" ? "Elena:" : "You:"}
                            </strong>
                            <span>{turn.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: 7/30/90 ROADMAP & CAREER BRIDGES */}
                {activeTab === "roadmap" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-6 rounded-2xl border border-[#FFE57F]/30 bg-white/[0.02] space-y-3">
                        <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                          Practice Weak Areas Live
                        </h3>
                        <p className="text-xs text-slate-400">
                          Launch an adaptive voice &amp; coding mock interview targeting {analysis.recommendedRoles?.[0]?.title || "Software Engineer"}.
                        </p>
                        <Link
                          href={`/interviews/new?role=${encodeURIComponent(
                            analysis.recommendedRoles?.[0]?.title || "Software Engineer"
                          )}&source=resume-intelligence`}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-[#FFE57F] text-[#06070d] text-xs font-black uppercase tracking-wider"
                        >
                          <span>Start Mock Interview</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                        <h3 className="text-sm font-bold text-white uppercase tracking-wide flex items-center gap-2">
                          <Briefcase className="w-4 h-4 text-[#FFE57F]" />
                          <span>Top Fit Role Profiles</span>
                        </h3>
                        <div className="space-y-1.5 text-xs">
                          {(analysis.recommendedRoles || []).slice(0, 3).map((r) => (
                            <div key={r.key} className="flex items-center justify-between text-slate-300">
                              <span>{r.title}</span>
                              <span className="font-mono font-bold text-[#FFE57F]">{r.fitScore}% fit</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {[analysis.roadmap?.days7, analysis.roadmap?.days30, analysis.roadmap?.days90]
                        .filter(Boolean)
                        .map((m) => (
                          <div
                            key={m.horizon}
                            className="p-5 rounded-2xl border border-white/10 bg-white/[0.02] space-y-2.5"
                          >
                            <div className="text-xs font-bold font-mono uppercase text-[#FFE57F]">{m.title}</div>
                            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                              {m.actions.map((act, idx) => (
                                <li key={idx}>{act}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                    </div>

                    <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                      <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                        Matching Live Veyrai Jobs ({matchedJobs.length})
                      </h3>
                      {matchedJobs.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Explore live engineering &amp; internship openings on{" "}
                          <Link href="/jobs" className="text-[#FFE57F] underline">
                            Jobs &amp; Internships
                          </Link>
                          .
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {matchedJobs.map((job) => (
                            <Link
                              key={job.id}
                              href={`/jobs/${job.slug}`}
                              className="p-4 rounded-xl bg-black/50 border border-white/10 hover:border-[#FFE57F]/50 transition flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">{job.title}</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {job.company} • {job.location}
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                                {job.matchCount} match
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Ecosystem Preservation Bar (shown once inside authenticated workspace; public view uses Footer) */}
            {isAuthenticated !== false && (
              <div className="pt-2">
                <AIModelToolbar
                  title="Veyrai AI Ecosystem"
                  includePlanned={true}
                  showCaption={true}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {isAuthenticated === false && <Footer />}
    </main>
  );
}
