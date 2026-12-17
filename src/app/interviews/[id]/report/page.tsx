"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Download,
  ArrowRight,
  TrendingUp,
  Brain,
  MessageSquare,
  Sparkles,
  BookOpen,
  X,
  ShieldCheck,
  ShieldAlert,
  Code2,
  Maximize2,
  Eye,
  Camera,
  Layers,
  Check,
  Clock,
  UserCheck,
} from "lucide-react";
import { GithubIcon } from "@/components/ui/GithubIcon";
import { MarkdownRenderer, renderInlineContent } from "@/components/ui/MarkdownRenderer";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";

export default function InterviewReportPage() {
  const params = useParams();
  const id =
    (params?.id as string) ||
    (typeof window !== "undefined"
      ? window.location.pathname.match(/^\/interviews\/([^/]+)\/report/)?.[1] || ""
      : "");

  const [report, setReport] = useState<any>(null);
  const [interview, setInterview] = useState<any>(null);
  const [trainingPlan, setTrainingPlan] = useState<any>(null);
  const [organizationBrand, setOrganizationBrand] = useState<{
    displayName: string;
    slug: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
  } | null>(null);
  const [candidateSummary, setCandidateSummary] = useState<{
    name: string;
    maskedEmail: string | null;
  } | null>(null);
  const [selectedExercise, setSelectedExercise] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Enterprise Adjudication & Viewer Role States
  const [viewerRole, setViewerRole] = useState<string | null>(null);
  const [adjudicating, setAdjudicating] = useState(false);
  const [adjudicationAction, setAdjudicationAction] = useState<
    "MARK_REVIEWED" | "DISMISS_FALSE_POSITIVE" | "REQUEST_FOLLOW_UP" | "CONFIRM_BREACH"
  >("MARK_REVIEWED");
  const [adjudicationNotes, setAdjudicationNotes] = useState("");
  const [adjudicationFeedback, setAdjudicationFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadReportData = React.useCallback(async () => {
    const r = await fetch(`/api/interviews/${id}/report-data`, { cache: "no-store" });
    if (!r.ok) {
      const errData = await r.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to load scorecard");
    }
    return r.json();
  }, [id]);

  const triggerEvaluation = React.useCallback(async (force = false) => {
    if (!id) return;
    setEvaluating(true);
    setEvalError(null);
    try {
      const evalRes = await fetch(
        `/api/interviews/${id}/evaluate${force ? "?force=true" : ""}`,
        { method: "POST", headers: { "Content-Type": "application/json" } }
      );
      if (!evalRes.ok) {
        const errData = await evalRes.json().catch(() => ({}));
        throw new Error(errData.error || "Evaluation service returned an error");
      }
      const fresh = await loadReportData();
      if (fresh) {
        setReport(fresh.report);
        setInterview(fresh.interview);
        setTrainingPlan(fresh.trainingPlan);
        setViewerRole(fresh.viewerRole || null);
        setOrganizationBrand(fresh.organizationBrand || null);
        setCandidateSummary(fresh.candidateSummary || null);
      }
    } catch (err: any) {
      setEvalError(err?.message || "Failed to generate scorecard. Please retry.");
    } finally {
      setEvaluating(false);
    }
  }, [id, loadReportData]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    loadReportData()
      .then(async (data) => {
        if (cancelled || !data) return;
        setReport(data.report);
        setInterview(data.interview);
        setTrainingPlan(data.trainingPlan);
        setViewerRole(data.viewerRole || null);
        setOrganizationBrand(data.organizationBrand || null);
        setCandidateSummary(data.candidateSummary || null);

        if (!data.report && data.interview?.status === "COMPLETED") {
          setLoading(false);
          await triggerEvaluation(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setErrorMsg(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, loadReportData, triggerEvaluation]);

  const handleAdjudicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    if (
      (adjudicationAction === "DISMISS_FALSE_POSITIVE" || adjudicationAction === "CONFIRM_BREACH") &&
      !adjudicationNotes.trim()
    ) {
      setAdjudicationFeedback({
        type: "error",
        message: "Rationale notes are required when dismissing false positives or confirming violations.",
      });
      return;
    }

    setAdjudicating(true);
    setAdjudicationFeedback(null);
    try {
      const res = await fetch(`/api/company/assessments/${id}/adjudicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: adjudicationAction,
          notes: adjudicationNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to record adjudication");
      }
      setAdjudicationFeedback({
        type: "success",
        message: `Adjudication successfully recorded: ${adjudicationAction.replace(/_/g, " ")}.`,
      });
      setAdjudicationNotes("");
      if (data.summary) {
        setReport((prev: any) => ({
          ...prev,
          integrityAudit: data.summary,
        }));
      }
    } catch (err: any) {
      setAdjudicationFeedback({
        type: "error",
        message: err.message || "Failed to submit adjudication.",
      });
    } finally {
      setAdjudicating(false);
    }
  };

  const handleExportPDF = async () => {
    if (!report || !interview) return;
    const jspdfMod: any = await import("jspdf");
    const JsPdfCtor = jspdfMod.jsPDF || jspdfMod.default;
    const doc = new JsPdfCtor({ orientation: "portrait", unit: "mm", format: "a4" });
    const marginX = 14;
    const maxWidth = 182;
    const pageBottom = 274;
    let y = 18;

    const sanitizeControlChars = (val: unknown) =>
      String(val ?? "")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
        .trim();

    const toWinAnsiSafe = (str: string) =>
      str
        .replace(/[\u2010-\u2015]/g, "-")
        .replace(/[•·]/g, "*")
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/\u2026/g, "...")
        .replace(/\u2192/g, "->")
        .replace(/\u2190/g, "<-")
        .replace(/\u2264/g, "<=")
        .replace(/\u2265/g, ">=")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\u00A0/g, " ")
        .replace(/₹/g, "INR ");

    const ensureSpace = (neededMm: number) => {
      if (y + neededMm > pageBottom) {
        doc.addPage();
        y = 18;
      }
    };

    const writeUnicodeCanvasBlock = (
      text: string,
      opts: { size?: number; style?: "normal" | "bold" | "italic"; gapAfter?: number; color?: [number, number, number] }
    ): boolean => {
      if (typeof document === "undefined") return false;
      try {
        const ptSize = opts.size ?? 9.5;
        const scale = 2;
        const pxWidth = 720;
        const pxFont = Math.round(ptSize * 1.45 * scale);
        const lineHeightPx = Math.round(pxFont * 1.38);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return false;
        const fontSpec = `${opts.style === "bold" ? "700" : opts.style === "italic" ? "italic" : "400"} ${pxFont}px "Segoe UI", "Noto Sans", system-ui, sans-serif`;
        ctx.font = fontSpec;

        const words = text.split(/\s+/);
        const lines: string[] = [];
        let cur = "";
        for (const w of words) {
          const cand = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(cand).width <= pxWidth * scale - 8) {
            cur = cand;
          } else {
            if (cur) lines.push(cur);
            cur = w;
          }
        }
        if (cur) lines.push(cur);
        if (lines.length === 0) return false;

        canvas.width = pxWidth * scale;
        canvas.height = lines.length * lineHeightPx + 10;
        ctx.font = fontSpec;
        ctx.textBaseline = "top";
        const [r, g, b] = opts.color || [25, 30, 42];
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        lines.forEach((ln, idx) => ctx.fillText(ln, 0, idx * lineHeightPx + 2));

        const mmHeight = (canvas.height / canvas.width) * maxWidth;
        ensureSpace(mmHeight + 1.5);
        doc.addImage(canvas.toDataURL("image/png"), "PNG", marginX, y - 2, maxWidth, mmHeight);
        y += mmHeight + (opts.gapAfter ?? 2.2);
        return true;
      } catch {
        return false;
      }
    };

    const writeWrapped = (
      rawText: string,
      opts: { size?: number; style?: "normal" | "bold" | "italic"; gapAfter?: number; color?: [number, number, number] } = {}
    ) => {
      const size = opts.size ?? 9.5;
      const style = opts.style ?? "normal";
      const gapAfter = opts.gapAfter ?? 2.5;
      const clean = sanitizeControlChars(rawText);
      if (!clean) return;

      const winAnsiCand = toWinAnsiSafe(clean);
      const hasNonWinAnsi = /[^\u0000-\u00FF]/.test(winAnsiCand);
      if (hasNonWinAnsi && writeUnicodeCanvasBlock(clean, opts)) {
        return;
      }

      const renderStr = hasNonWinAnsi ? winAnsiCand.replace(/[^\u0020-\u00FF]/g, "?") : winAnsiCand;
      doc.setFont("helvetica", style);
      doc.setFontSize(size);
      if (opts.color) doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
      else doc.setTextColor(25, 30, 42);
      const lines: string[] = doc.splitTextToSize(renderStr, maxWidth);
      const lineHeight = size * 0.44;
      for (const line of lines) {
        ensureSpace(lineHeight + 1.5);
        doc.text(line, marginX, y);
        y += lineHeight;
      }
      y += gapAfter;
    };

    const writeHeading = (heading: string) => {
      ensureSpace(12);
      y += 2;
      doc.setDrawColor(210, 214, 224);
      doc.line(marginX, y - 2, marginX + maxWidth, y - 2);
      writeWrapped(heading, { size: 11.5, style: "bold", gapAfter: 2, color: [30, 41, 82] });
    };

    const brandLabel = organizationBrand?.displayName || "Veyrai";
    writeWrapped(`${brandLabel} - Evidence-Based Assessment Scorecard`, { size: 16, style: "bold", gapAfter: 2 });
    writeWrapped(
      `Role: ${interview.role} | Type: ${interview.interviewType || "TECHNICAL"} | Duration: ${interview.durationMinutes} min | Date: ${new Date().toISOString().slice(0, 10)}`,
      { size: 9, color: [80, 90, 110], gapAfter: 1.5 }
    );
    writeWrapped(
      `Candidate: ${candidateSummary?.name || "Candidate"}${candidateSummary?.maskedEmail ? ` (${candidateSummary.maskedEmail})` : ""} | Session ID: ${interview.id || id}`,
      { size: 9, color: [60, 70, 90], gapAfter: 1.5 }
    );
    writeWrapped(
      `Evaluation Engine: ${report.evaluationProvider || "Veyrai Evaluator"} (${report.evaluationModel || report.rubricVersion || "v4.0"})`,
      { size: 8.5, color: [90, 100, 120], gapAfter: 2 }
    );
    if (report.fallbackActivated) {
      writeWrapped(
        `Fallback Notice: ${report.fallbackLabel || "Deterministic Rule-Based Evaluation - Primary AI Unavailable"}`,
        { size: 8.5, style: "bold", color: [155, 85, 10], gapAfter: 2 }
      );
    }

    const rScores = report.rubricScores || {};
    const finalDisplayScore = report.overallScore ?? rScores.overallScore ?? rScores.overallComposite ?? null;
    const isPendingReview =
      report.assessmentStatus === "ASSESSMENT_PENDING_REVIEW" ||
      (Boolean(report.fallbackActivated) && (finalDisplayScore === null || finalDisplayScore === undefined));
    const isInsufficient =
      !isPendingReview &&
      (report.assessmentStatus === "INSUFFICIENT_EVIDENCE" ||
        report.assessmentStatus === "INCOMPLETE_INSUFFICIENT_EVIDENCE" ||
        finalDisplayScore === null ||
        finalDisplayScore === undefined);

    writeHeading("Overall & Dimensional Scores (Zero Unexplained Scores Policy)");
    writeWrapped(
      isPendingReview
        ? "Composite Rubric Score: PENDING AI / HUMAN REVIEW (All recorded responses preserved — regenerate scorecard or review transcript before decision)"
        : isInsufficient
        ? "Composite Rubric Score: NOT AVAILABLE (Insufficient Technical Evidence - No invented or default score)"
        : `Composite Rubric Score: ${finalDisplayScore}/100 (Coverage: ${report.assessmentCoverage ?? 0}% | Confidence: ${report.scoreConfidence || "MEDIUM"})`,
      { size: 10.5, style: "bold", gapAfter: 2.5 }
    );

    const compDetailedArr = Array.isArray(report.competenciesDetailed) ? report.competenciesDetailed : [];
    if (compDetailedArr.length > 0) {
      for (const comp of compDetailedArr) {
        const compScoreText =
          typeof comp.scoreOutOf100 === "number"
            ? `${comp.scoreOutOf100}/100 (${comp.rating ?? "-"}/5)`
            : comp.rating === 0
            ? "0/100 (0/5)"
            : "Not Assessed";
        const metaLine = `* ${comp.name || "Competency"}: ${compScoreText} [${String(comp.status || "NOT_ASSESSED").replace(/_/g, " ")}, Confidence: ${comp.confidence || "MEDIUM"}]`;
        writeWrapped(metaLine, { size: 9, style: "bold", gapAfter: 1, color: [30, 41, 59] });
        if (comp.reasoning) {
          writeWrapped(`  Rationale: ${comp.reasoning}`, { size: 8.5, gapAfter: 1, color: [60, 70, 90] });
        }
        const firstEv = Array.isArray(comp.evidence) && comp.evidence[0]?.quote ? comp.evidence[0].quote : null;
        if (firstEv) {
          writeWrapped(`  Citation: "${firstEv}"`, { size: 8.2, style: "italic", gapAfter: 1.8, color: [20, 83, 45] });
        }
      }
    }

    const readDimScore = (v2Obj: any, v1Fallback: any): string => {
      if (v2Obj && typeof v2Obj === "object") {
        if (typeof v2Obj.score === "number") {
          return `${v2Obj.score}/100 (${String(v2Obj.status || "ASSESSED").replace(/_/g, " ")})`;
        }
        return String(v2Obj.status || "NOT_ASSESSED").replace(/_/g, " ");
      }
      if (typeof v1Fallback === "number") return `${v1Fallback}/100`;
      return "Not Assessed";
    };

    const dimEntries = [
      `Technical Correctness & Foundations: ${readDimScore(rScores.technicalCorrectness, rScores.technicalDepth)}`,
      `Problem Decomposition & Structure: ${readDimScore(rScores.problemDecomposition, rScores.problemSolving)}`,
      `Edge-Case & Resilience Handling: ${readDimScore(rScores.edgeCaseHandling, null)}`,
      `Algorithmic & Coding Efficiency: ${readDimScore(rScores.algorithmicEfficiency, rScores.codeQuality)}`,
      `Architectural Trade-Offs: ${readDimScore(rScores.architecturalTradeoffs, rScores.systemDesign)}`,
      `Reliability & Security Foundations: ${readDimScore(rScores.reliabilityAndSecurity, null)}`,
      `Communication Clarity & Pacing: ${readDimScore(rScores.communicationClarity, rScores.communication)}`,
    ];
    for (const dimLine of dimEntries) {
      writeWrapped(`- ${dimLine}`, { size: 8.5, color: [55, 65, 81], gapAfter: 1.2 });
    }
    y += 1.5;

    writeHeading("Executive Summary");
    writeWrapped(report.overallSummary || "No verified summary available.", { size: 9.5, gapAfter: 3 });

    writeHeading("Supporting Verbatim Technical Evidence");
    const evidenceList = typeof report.technicalEvidence === "string"
      ? (() => { try { return JSON.parse(report.technicalEvidence); } catch { return []; } })()
      : Array.isArray(report.technicalEvidence) ? report.technicalEvidence : [];
    const cleanedEvidence = evidenceList.filter((item: any) => sanitizeControlChars(item?.evidenceQuote || item?.quote || item?.summary || "").length > 0);
    if (cleanedEvidence.length === 0) {
      writeWrapped("No verified technical evidence quotes were recorded during this session.", { size: 9, style: "italic", gapAfter: 2 });
    } else {
      for (const item of cleanedEvidence.slice(0, 15)) {
        const label = sanitizeControlChars(item.competency || item.topic || "Verified Evidence");
        const quote = sanitizeControlChars(item.evidenceQuote || item.quote || item.summary || "");
        if (!quote) continue;
        writeWrapped(`* ${label}: "${quote.replace(/^"+|"+$/g, "")}"`, { size: 9, gapAfter: 1.8 });
      }
    }

    writeHeading("Areas Requiring Improvement & Knowledge Gaps");
    const gapsRaw = typeof report.gaps === "string"
      ? (() => { try { return JSON.parse(report.gaps); } catch { return [report.gaps]; } })()
      : Array.isArray(report.gaps) ? report.gaps : [];
    const cleanedGaps = gapsRaw
      .map((g: any) => {
        if (typeof g === "string") return sanitizeControlChars(g);
        if (!g || typeof g !== "object") return "";
        const area = sanitizeControlChars(g.area || g.topic || "");
        const detail = sanitizeControlChars(g.reason || g.description || g.detail || "");
        const impact = sanitizeControlChars(g.impact || "");
        return [area && detail ? `${area}: ${detail}` : area || detail, impact].filter(Boolean).join(" - ");
      })
      .filter((line: string) => line.length > 0);

    if (cleanedGaps.length === 0) {
      writeWrapped("No specific technical knowledge gaps itemized.", { size: 9, style: "italic", gapAfter: 2 });
    } else {
      for (const gapLine of cleanedGaps.slice(0, 12)) {
        writeWrapped(`* ${gapLine}`, { size: 9, gapAfter: 1.6 });
      }
    }

    writeHeading("Recommended Next Steps & Practice Exercises");
    const recArr = typeof report.recommendations === "string"
      ? (() => { try { return JSON.parse(report.recommendations); } catch { return []; } })()
      : Array.isArray(report.recommendations) ? report.recommendations : [];
    const cleanedRecs = recArr
      .map((rec: any) =>
        typeof rec === "string"
          ? sanitizeControlChars(rec)
          : [sanitizeControlChars(rec?.title || ""), sanitizeControlChars(rec?.description || "")].filter(Boolean).join(": ")
      )
      .filter((s: string) => s.length > 0);
    if (cleanedRecs.length === 0) {
      writeWrapped("Complete a focused follow-up interview with verified spoken and coding responses.", { size: 9, gapAfter: 2 });
    } else {
      for (const recLine of cleanedRecs.slice(0, 10)) {
        writeWrapped(`* ${recLine}`, { size: 9, gapAfter: 1.6 });
      }
    }

    const exercises = Array.isArray(trainingPlan?.exercises) ? trainingPlan.exercises : [];
    if (exercises.length > 0) {
      for (const ex of exercises.slice(0, 8)) {
        const line = [sanitizeControlChars(ex.title || "Practice Drill"), sanitizeControlChars(ex.focusArea || ""), sanitizeControlChars(ex.instructions || ex.prompt || "")].filter(Boolean).join(" - ");
        if (line) writeWrapped(`  > Drill: ${line}`, { size: 8.5, gapAfter: 1.5, color: [55, 65, 81] });
      }
    }

    const qBreakdown = Array.isArray(report.questionBreakdown) ? report.questionBreakdown : [];
    if (qBreakdown.length > 0) {
      writeHeading("Question-by-Question Evidence Breakdown");
      qBreakdown.forEach((qb: any, idx: number) => {
        const qText = sanitizeControlChars(qb.questionText || "");
        const cText = sanitizeControlChars(qb.candidateSummary || "No answer recorded.");
        const aText = sanitizeControlChars(qb.assessment || "");
        if (!qText && !cText) return;
        writeWrapped(`Q${idx + 1}: ${qText}`, { size: 9, style: "bold", gapAfter: 1, color: [30, 41, 59] });
        writeWrapped(`Candidate Response: ${cText}`, { size: 8.5, gapAfter: 1, color: [55, 65, 81] });
        if (aText) writeWrapped(`Assessment: ${aText}`, { size: 8.2, style: "italic", gapAfter: 2, color: [75, 85, 99] });
      });
    }

    writeHeading("Interview Integrity Observations & Limitations");
    const audit = report.integrityAudit || {};
    writeWrapped(
      `Signal Summary (Strictly Separate from Competency Score): Status=${audit.overallFlag || "NORMAL"} | Tab Switches=${audit.tabSwitches ?? 0} | Fullscreen Exits=${audit.fullscreenExits ?? 0} | Blocked Pastes=${audit.blockedPastesCount ?? 0} | Multi-Person Signals=${audit.multiFaceEvents ?? 0}`,
      { size: 8.5, gapAfter: 1.5 }
    );
    writeWrapped(
      `Limitations: ${sanitizeControlChars(report.limitations || "Evaluation covers only prompts attempted within this session.")}`,
      { size: 8.5, color: [75, 85, 99], gapAfter: 1.5 }
    );
    writeWrapped(
      "Governance & Human Review Notice: Observed browser/environment signals never automatically fail a candidate. For all employer, college, and consequential hiring assessments, human reviewer confirmation is required.",
      { size: 8.5, style: "bold", color: [40, 50, 75], gapAfter: 3 }
    );

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 130, 145);
      doc.text(`${brandLabel} Scorecard | Session ${interview.id || id} | Page ${p} of ${totalPages}`, marginX, 287);
    }

    const safeFilePrefix = sanitizeControlChars(organizationBrand?.slug || "Veyrai").replace(/[^A-Za-z0-9_-]/g, "_");
    const safeRole = sanitizeControlChars(interview.role || "Interview").replace(/\s+/g, "_").replace(/[^A-Za-z0-9_-]/g, "");
    doc.save(`${safeFilePrefix}_Scorecard_${safeRole}.pdf`);
  };

  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ interview, report, trainingPlan }, null, 2));
    const a = document.createElement("a");
    a.href = dataStr;
    a.download = `Veyra_Evidence_${id}.json`;
    a.click();
  };

  if (loading || evaluating) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 sm:p-12">
        <div className="max-w-md w-full bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-6 text-center space-y-3 shadow-xl">
          <Sparkles className="w-7 h-7 text-indigo-400 animate-spin mx-auto" />
          <h2 className="text-base font-bold text-white">
            {evaluating ? "Generating Evidence-Based Scorecard..." : "Loading Interview Assessment..."}
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {evaluating
              ? "Evaluating recorded candidate responses, technical artifacts, and rubric criteria."
              : "Retrieving interview session transcript and verification evidence."}
          </p>
        </div>
      </div>
    );
  }

  if (!report) {
    const isForbidden = errorMsg?.includes("Forbidden");
    const isCompletedPendingEval = interview?.status === "COMPLETED";

    return (
      <div className="flex-1 max-w-4xl mx-auto p-8 sm:p-12 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
        <h2 className="text-lg font-bold text-white">
          {isForbidden
            ? "Scorecard Access Restricted"
            : isCompletedPendingEval
            ? "Scorecard Generation Delayed"
            : "Scorecard Not Available"}
        </h2>
        <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          {evalError ||
            errorMsg ||
            (isCompletedPendingEval
              ? "Your interview is safely saved as completed, and we can generate your evaluation scorecard now."
              : "This session has not been concluded yet. Return to the live room to complete your interview.")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {!isForbidden && isCompletedPendingEval && (
            <button
              type="button"
              onClick={() => triggerEvaluation(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Retry Scorecard Generation</span>
            </button>
          )}
          <Link
            href={isForbidden || isCompletedPendingEval ? "/dashboard" : `/interviews/${id}/live`}
            className="inline-block px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition-colors"
          >
            {isForbidden || isCompletedPendingEval ? "Return to Dashboard" : "Return to Room"}
          </Link>
        </div>
      </div>
    );
  }

  const technicalEvidence = typeof report.technicalEvidence === "string" ? JSON.parse(report.technicalEvidence) : report.technicalEvidence || [];
  const gaps = typeof report.gaps === "string" ? JSON.parse(report.gaps) : report.gaps || [];
  const questions = typeof report.questionBreakdown === "string" ? JSON.parse(report.questionBreakdown) : report.questionBreakdown || [];
  const recommendations = typeof report.recommendations === "string" ? JSON.parse(report.recommendations) : report.recommendations || [];
  const comm = typeof report.communicationObservations === "string" ? JSON.parse(report.communicationObservations) : report.communicationObservations || {};
  const prob = typeof report.problemSolvingObservations === "string" ? JSON.parse(report.problemSolvingObservations) : report.problemSolvingObservations || {};

  let projectEvaluation = report.projectEvaluation;
  if (!projectEvaluation && report.projectDepthObservations) {
    try {
      const pdo = typeof report.projectDepthObservations === "string" ? JSON.parse(report.projectDepthObservations) : report.projectDepthObservations;
      if (pdo.projectEvaluation) projectEvaluation = pdo.projectEvaluation;
    } catch {}
  }

  let integrityAudit = report.integrityAudit;
  if (!integrityAudit && report.communicationObservations) {
    try {
      const commObs = typeof report.communicationObservations === "string" ? JSON.parse(report.communicationObservations) : report.communicationObservations;
      if (commObs.integrityAudit) integrityAudit = commObs.integrityAudit;
    } catch {}
  }
  if (!integrityAudit && interview?.integritySummary) {
    try {
      integrityAudit = typeof interview.integritySummary === "string" ? JSON.parse(interview.integritySummary) : interview.integritySummary;
    } catch {}
  }

  const rubricScores = report.rubricScores || prob.rubricScores || null;
  const evidenceSufficiency = report.evidenceSufficiency || comm.evidenceSufficiency || prob.evidenceSufficiency || null;
  const assessmentStatus = report.assessmentStatus || comm.assessmentStatus || null;
  const competenciesDetailed = report.competenciesDetailed || prob.competenciesDetailed || null;
  const strengthsList: string[] = report.strengths || prob.strengths || [];
  const evalProvider = report.evaluationProvider || comm.evaluationProvider || "Veyrai Evidence Evaluator";
  const evalModel = report.evaluationModel || comm.evaluationModel || comm.rubricVersion || "v4.0";
  const evalTimestamp = report.evaluationTimestamp || comm.evaluationTimestamp || report.createdAt;
  const evalCoverage =
    report.assessmentCoverage ??
    prob.assessmentCoverage ??
    evidenceSufficiency?.metrics?.evidenceCoveragePercentage ??
    0;
  const scoreConfidence = report.scoreConfidence || prob.scoreConfidence || (report.confidenceScore >= 0.8 ? "HIGH" : report.confidenceScore >= 0.55 ? "MEDIUM" : "LOW");
  const fallbackActivated = Boolean(report.fallbackActivated ?? comm.fallbackActivated);
  const fallbackLabel = report.fallbackLabel || comm.fallbackLabel || "Rule-Based Evaluation — AI Evaluation Unavailable";
  const questionsAskedCount = report.questionsAskedCount ?? prob.questionsAskedCount ?? evidenceSufficiency?.metrics?.questionsPresented ?? questions.length;
  const questionsAnsweredCount = report.questionsAnsweredCount ?? prob.questionsAnsweredCount ?? evidenceSufficiency?.metrics?.questionsAnswered ?? 0;
  const technicalTasksCompleted = report.technicalTasksCompleted ?? prob.technicalTasksCompleted ?? evidenceSufficiency?.metrics?.codingSubmissionsReceived ?? 0;
  const rubricCategory = report.rubricCategory || prob.rubricCategory || interview?.interviewType || "TECHNICAL";

  const finalScoreValue = report.overallScore ?? rubricScores?.overallScore ?? null;
  const isPendingReview =
    assessmentStatus === "ASSESSMENT_PENDING_REVIEW" ||
    (fallbackActivated && (finalScoreValue === null || finalScoreValue === undefined));

  const isInsufficientEvidence =
    !isPendingReview &&
    (evidenceSufficiency?.gateStatus === "INSUFFICIENT_EVIDENCE" ||
      assessmentStatus === "INCOMPLETE_INSUFFICIENT_EVIDENCE" ||
      rubricScores?.overallScore === null ||
      report.overallScore === null);

  const isLimitedEvidence =
    !isPendingReview &&
    !isInsufficientEvidence &&
    (evidenceSufficiency?.gateStatus === "LIMITED_EVIDENCE" ||
      assessmentStatus === "PARTIALLY_COMPLETED_LIMITED_EVIDENCE");

  const rubricDimensions = rubricScores ? [
    { key: "technicalCorrectness", name: "Technical Correctness & Foundations", data: rubricScores.technicalCorrectness },
    { key: "problemDecomposition", name: "Problem Decomposition & Structure", data: rubricScores.problemDecomposition },
    { key: "edgeCaseHandling", name: "Edge-Case & Resilience Handling", data: rubricScores.edgeCaseHandling },
    { key: "algorithmicEfficiency", name: "Algorithmic & Resource Efficiency", data: rubricScores.algorithmicEfficiency },
    { key: "architecturalTradeoffs", name: "Architectural & Operational Trade-Offs", data: rubricScores.architecturalTradeoffs },
    { key: "reliabilityAndSecurity", name: "Reliability & Security Foundations", data: rubricScores.reliabilityAndSecurity },
    { key: "communicationClarity", name: "Communication Clarity & Pacing", data: rubricScores.communicationClarity },
  ] : [];

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
        <div className="space-y-2">
          {isPendingReview ? (
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-700 text-[11px] font-mono text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>Assessment Pending AI / Human Review — Recorded Responses Preserved</span>
            </div>
          ) : isInsufficientEvidence ? (
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-rose-950/90 border border-rose-800 text-[11px] font-mono text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>Assessment Incomplete — Insufficient Technical Evidence</span>
            </div>
          ) : isLimitedEvidence ? (
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-800 text-[11px] font-mono text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>Partial Assessment — Limited Technical Evidence</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-800/80 text-[11px] font-mono text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Evidence Verification Complete</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {organizationBrand && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white w-fit">
                {organizationBrand.logoUrl && (
                  <img
                    src={organizationBrand.logoUrl}
                    alt={organizationBrand.displayName}
                    className="w-4 h-4 rounded object-contain"
                  />
                )}
                <span>{organizationBrand.displayName}</span>
                <span className="text-[10px] font-mono text-slate-400">· Powered by Veyrai</span>
              </div>
            )}
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {interview?.role} Scorecard
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            <span className="text-xs font-mono px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-indigo-400" />
              <span>Overall Competency Score:</span>
              {isPendingReview ? (
                <strong className="text-amber-300 font-bold">PENDING AI / HUMAN REVIEW</strong>
              ) : finalScoreValue !== null && finalScoreValue !== undefined && !isInsufficientEvidence ? (
                <strong className="text-emerald-400 font-bold">{finalScoreValue}/100</strong>
              ) : (
                <strong className="text-amber-400 font-bold">NOT AVAILABLE (INSUFFICIENT EVIDENCE)</strong>
              )}
            </span>
            <span className="text-xs font-mono px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
              Evidence Coverage:{" "}
              <strong className={evalCoverage >= 60 ? "text-emerald-300" : "text-amber-300"}>
                {evalCoverage}%
              </strong>
            </span>
            <span className="text-xs font-mono px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
              Confidence: <strong className="text-indigo-300">{scoreConfidence}</strong>
            </span>
            {evidenceSufficiency?.overallResult && (
              <span className="text-xs font-mono px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
                Status:{" "}
                <strong className={isInsufficientEvidence ? "text-rose-400 font-bold" : "text-emerald-400 font-bold"}>
                  {evidenceSufficiency.overallResult}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-1">
            <span>Questions Asked: <strong className="text-slate-200">{questionsAskedCount}</strong></span>
            <span>Answered: <strong className="text-slate-200">{questionsAnsweredCount}</strong></span>
            <span>Technical Tasks: <strong className="text-slate-200">{technicalTasksCompleted}</strong></span>
            <span>Rubric: <strong className="text-slate-200">{String(rubricCategory).replace(/_/g, " ")}</strong></span>
            <span>Engine: <strong className="text-indigo-300">{evalProvider} ({evalModel})</strong></span>
            {evalTimestamp && (
              <span>Evaluated: <strong className="text-slate-300">{new Date(evalTimestamp).toLocaleString()}</strong></span>
            )}
          </div>

          {fallbackActivated && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-amber-950/60 border border-amber-600/50 text-amber-200 text-xs flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{fallbackLabel}</span>
            </div>
          )}

          {report.wasRegenerated && Array.isArray(report.regenerationHistory) && report.regenerationHistory.length > 0 && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-indigo-950/50 border border-indigo-700/50 text-indigo-200 text-[11px] flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold uppercase tracking-wider text-indigo-300">Deliberately Regenerated</span>
              <span>
                ({report.regenerationHistory.length} prior evaluation record{report.regenerationHistory.length === 1 ? "" : "s"} preserved; latest prior score:{" "}
                <strong className="text-white">
                  {report.regenerationHistory[report.regenerationHistory.length - 1]?.previousScore ?? "Pending"}
                </strong>
                )
              </span>
            </div>
          )}

          <p className="text-xs text-slate-400 pt-1">
            Session ID: <strong className="text-slate-200">{id}</strong> • Mode: <strong className="text-slate-200">{interview?.interviewType}</strong> • Proctoring Integrity Independent of Competency Score
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isPendingReview && (
            <button
              onClick={() => triggerEvaluation(true)}
              disabled={evaluating}
              className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 rounded-xl text-xs font-semibold shadow-lg transition-all disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{evaluating ? "Regenerating..." : "Regenerate Scorecard"}</span>
            </button>
          )}
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/20 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Overall Assessment Summary & Demonstrated Strengths */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-400">Summary Findings</h2>
        <div className="text-xs sm:text-sm text-slate-200 leading-relaxed font-normal">
          {renderInlineContent(report.overallSummary || "")}
        </div>
        {strengthsList.length > 0 && (
          <div className="pt-2 space-y-1.5">
            <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider">Verified Strengths</h3>
            <ul className="space-y-1 text-xs text-slate-300 list-disc pl-5">
              {strengthsList.map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="text-[11px] text-slate-500 italic pt-2 border-t border-slate-800">
          <strong>Methodology:</strong> {report.methodology}
        </div>
        <div className="pt-2 space-y-2">
          <AIModelToolbar
            context="scorecard"
            title="Evidence Synthesis Stack (Scores Require Verified Transcript & Code Proof)"
            includePlanned={false}
            showCaption={true}
          />
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Scores are derived strictly from recorded transcript quotes and sandboxed code execution under 0–5 weighted rubrics. Proctoring integrity metrics remain strictly separate from technical ratings.
          </p>
        </div>
      </div>

      {/* Dynamic v4 Role-Specific Competency Breakdown (Primary when available) */}
      {Array.isArray(competenciesDetailed) && competenciesDetailed.length > 0 && (
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-400" />
                <h2 className="text-base font-bold text-white tracking-tight">
                  Dynamic Competency Breakdown ({String(rubricCategory).replace(/_/g, " ")})
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Each criterion shows weighted contribution (0–5 scale), verbatim transcript/code evidence, confidence, and gaps. Unassessed areas display NOT ASSESSED cleanly.
              </p>
            </div>
            <span className="text-xs font-mono px-3 py-1 rounded-full bg-indigo-950 border border-indigo-700 text-indigo-300">
              {report.rubricVersion || "v4.0-ai-evidence-grounded"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {competenciesDetailed.map((comp: any) => {
              const isAssessed = comp.status === "ASSESSED" && comp.rating !== null;
              return (
                <div
                  key={comp.id || comp.name}
                  className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-3 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-white block">{comp.name}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          Weight: {comp.weight}% • Confidence: {comp.confidence || "MEDIUM"}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 border ${
                          isAssessed
                            ? "bg-emerald-950/80 border-emerald-800 text-emerald-300"
                            : comp.status === "SKIPPED" || comp.status === "NOT_DEMONSTRATED"
                            ? "bg-rose-950/80 border-rose-800 text-rose-300"
                            : "bg-slate-900 border-slate-800 text-slate-400"
                        }`}
                      >
                        {String(comp.status || "NOT_ASSESSED").replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-white">
                        {isAssessed
                          ? `${comp.rating}/5 (${comp.scoreOutOf100}/100)`
                          : comp.rating === 0
                          ? "0/5 (0/100)"
                          : "NOT ASSESSED"}
                      </span>
                    </div>

                    {Array.isArray(comp.supportingQuestions) && comp.supportingQuestions.length > 0 && (
                      <div className="text-[10.5px] text-indigo-300/90">
                        <strong>Asked:</strong> {comp.supportingQuestions[0]}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-300 leading-relaxed">{comp.reasoning}</p>
                  </div>

                  {Array.isArray(comp.evidence) && comp.evidence.length > 0 && (
                    <div className="pt-2 border-t border-slate-900 space-y-1">
                      <span className="text-[10px] font-mono text-emerald-400 uppercase font-semibold">
                        Verified Verbatim Evidence:
                      </span>
                      <div className="text-[10.5px] text-emerald-200 font-mono italic bg-emerald-950/30 p-2 rounded-xl border border-emerald-900/40">
                        &ldquo;{comp.evidence[0].quote}&rdquo;
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Evidence-Grounded Competency Rubric (v3.0) Grid */}
      {rubricDimensions.length > 0 && (
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-400" />
                <h2 className="text-base font-bold text-white tracking-tight">
                  Evidence-Grounded Competency Rubric (v3.0)
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Rigorous evaluation across 7 core engineering competencies. Scores require transcript citations; unassessed or skipped areas receive no points.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono px-3 py-1 rounded-full bg-indigo-950 border border-indigo-700 text-indigo-300">
                Rubric v3.0 Evidence Grounded
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rubricDimensions.map((dim) => {
              const d = dim.data;
              if (!d) return null;
              const status = d.status || "NOT_ASSESSED";
              const isAssessed = d.score !== null && d.score !== undefined;

              return (
                <div
                  key={dim.key}
                  className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-3 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-slate-200 leading-tight">{dim.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 border ${
                          status === "DEMONSTRATED"
                            ? "bg-emerald-950/80 border-emerald-800 text-emerald-300"
                            : status === "PARTIALLY_DEMONSTRATED"
                            ? "bg-blue-950/80 border-blue-800 text-blue-300"
                            : status === "NOT_DEMONSTRATED"
                            ? "bg-amber-950/80 border-amber-800 text-amber-300"
                            : status === "INSUFFICIENT_EVIDENCE"
                            ? "bg-rose-950/80 border-rose-800 text-rose-300"
                            : "bg-slate-900 border-slate-800 text-slate-400"
                        }`}
                      >
                        {status.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-white">
                        {isAssessed ? `${d.score}/100` : "Not Assessed"}
                      </span>
                      {!isAssessed && (
                        <span className="text-[10px] text-slate-500 font-mono">(No valid technical turn)</span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {d.rationale}
                    </p>
                  </div>

                  {d.evidenceQuotes && d.evidenceQuotes.length > 0 && (
                    <div className="pt-2 border-t border-slate-900 space-y-1">
                      <span className="text-[10px] font-mono text-indigo-400 uppercase font-semibold">Verbatim Evidence:</span>
                      <div className="text-[10.5px] text-emerald-300/90 font-mono italic bg-emerald-950/30 p-2 rounded-xl border border-emerald-900/40 line-clamp-3">
                        {d.evidenceQuotes[0]?.quote}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Deep Project Defense & Intelligence Card */}
      {projectEvaluation && (
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-indigo-400" />
                <h2 className="text-base font-bold text-white tracking-tight">
                  Project Defense & Architectural Intelligence
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Target Project: <strong className="text-white">{projectEvaluation.projectName}</strong>
                {projectEvaluation.projectCategory && (
                  <span className="text-slate-500">
                    {" "}
                    • {String(projectEvaluation.projectCategory).replace(/_/g, " ")}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-indigo-950 border border-indigo-700 text-indigo-300">
                Defense Level {projectEvaluation.levelDemonstrated} / 5
              </span>
              {projectEvaluation.innovation?.noveltyLevel && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-medium bg-purple-950 border border-purple-800 text-purple-300">
                  {String(projectEvaluation.innovation.noveltyLevel).replace(/_/g, " ")}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Quadrant 1: Understanding & Motivation */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Level 1: Problem & Motivation</span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-300 font-mono text-[10px]">
                  {projectEvaluation.understanding.score}/100
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {projectEvaluation.understanding.summary}
              </p>
              {projectEvaluation.understanding.quotes && projectEvaluation.understanding.quotes.length > 0 && (
                <div className="text-[11px] text-emerald-300/90 font-mono italic bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-900/30">
                  Citation: {projectEvaluation.understanding.quotes[0]}
                </div>
              )}
            </div>

            {/* Quadrant 2: Implementation & Stack Verification */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Level 2: Implementation & Stack Verification</span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-300 font-mono text-[10px]">
                  {projectEvaluation.implementation.score}/100
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {projectEvaluation.implementation.summary}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {projectEvaluation.implementation.verifiedStack?.map((tech: string, tIdx: number) => (
                  <span
                    key={tIdx}
                    className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-emerald-950/50 border border-emerald-800/80 text-emerald-300 flex items-center gap-1"
                  >
                    <Check className="w-2.5 h-2.5 text-emerald-400" />
                    {tech}
                  </span>
                ))}
                {projectEvaluation.implementation.unverifiedClaims?.map((claim: string, cIdx: number) => (
                  <span
                    key={cIdx}
                    className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-900 border border-slate-800 text-slate-500"
                    title="Not verbally verified during technical probe"
                  >
                    {claim} (unverified)
                  </span>
                ))}
              </div>
            </div>

            {/* Quadrant 3: Engineering Depth & Scalability */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Level 3: Engineering Depth & Scale</span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-300 font-mono text-[10px]">
                  {projectEvaluation.engineeringDepth.score}/100
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {projectEvaluation.engineeringDepth.summary}
              </p>
              {projectEvaluation.engineeringDepth.bottlenecksIdentified?.length > 0 && (
                <div className="text-[11px] text-slate-300 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                  <strong className="text-slate-200">Bottlenecks Evaluated:</strong>{" "}
                  {projectEvaluation.engineeringDepth.bottlenecksIdentified[0]}
                </div>
              )}
            </div>

            {/* Quadrant 4: Ownership & Defence */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Level 4-5: Differentiation & Ownership</span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-300 font-mono text-[10px]">
                  {projectEvaluation.ownershipAndDefense.score}/100
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <strong className="text-slate-200">Personal Contribution:</strong>{" "}
                {projectEvaluation.ownershipAndDefense.candidateContribution}
              </p>
              <div className="text-[11px] text-purple-300/90 font-mono italic bg-purple-950/20 p-2.5 rounded-xl border border-purple-900/30">
                Resolved Incident: {projectEvaluation.ownershipAndDefense.nastiestBugRecounted}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Technical Evidence vs Gaps Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Demonstrated Evidence */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
          <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Demonstrated Technical Evidence</span>
          </h3>
          <div className="space-y-3">
            {technicalEvidence.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                No substantive technical answers or code solutions were submitted during this assessment to record demonstrated evidence.
              </div>
            ) : (
              technicalEvidence.map((item: any, idx: number) => (
                <div key={idx} className="p-3 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-200">{item.competency}</div>
                  <div className="text-[11px] text-emerald-300/90 font-mono italic bg-emerald-950/30 p-2 rounded-lg border border-emerald-900/40">
                    {item.evidenceQuote}
                  </div>
                  <div className="text-[10px] text-slate-500">{item.context}</div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Identified Gaps */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
          <h3 className="text-sm font-bold text-amber-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>Identified Competency Gaps</span>
          </h3>
          <div className="space-y-3">
            {gaps.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                {isInsufficientEvidence
                  ? "No technical answers were provided during this session to calibrate specific technical gaps. Re-take the assessment with full technical responses to identify targeted areas for development."
                  : "No critical technical gaps identified from demonstrated answers."}
              </div>
            ) : (
              gaps.map((item: any, idx: number) => (
                <div key={idx} className="p-3 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-200">{item.area}</div>
                  <p className="text-[11px] text-slate-400">{item.reason}</p>
                  <div className="text-[10px] text-amber-400/90 font-medium">Impact: {item.impact}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Independent Technical Verification Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              <h2 className="text-base font-bold text-white tracking-tight">
                Independent Technical Verification
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Evaluates whether the candidate demonstrated authentic, unassisted reasoning during live problem solving, interactive follow-up probes, and constraint mutations.
            </p>
          </div>
          {(() => {
            const verificationOutcome: "STRONG" | "PARTIAL" | "INSUFFICIENT" | "NOT_ASSESSED" =
              integrityAudit?.independentVerificationOutcome ||
              (report?.overallRecommendation === "STRONG_NO_HIRE" || report?.competencyAssessment?.overallConfidence === "LOW"
                ? "INSUFFICIENT"
                : (integrityAudit?.phoneDetections || 0) > 0 || (integrityAudit?.blockedPastesCount || 0) > 0
                ? "PARTIAL"
                : (report?.competencyAssessment?.overallConfidence === "HIGH" && (report?.technicalEvidenceGate?.passed ?? true))
                ? "STRONG"
                : "PARTIAL");
            return (
              <span
                className={`px-3.5 py-1.5 rounded-full text-xs font-mono font-bold border shrink-0 ${
                  verificationOutcome === "STRONG"
                    ? "bg-emerald-950 border-emerald-700 text-emerald-300"
                    : verificationOutcome === "PARTIAL"
                    ? "bg-amber-950 border-amber-700 text-amber-300"
                    : verificationOutcome === "INSUFFICIENT"
                    ? "bg-rose-950 border-rose-700 text-rose-300"
                    : "bg-slate-800 border-slate-700 text-slate-400"
                }`}
              >
                Verification: {verificationOutcome.replace("_", " ")}
              </span>
            );
          })()}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-[10px] uppercase font-mono text-slate-500">First-Principles Defense</span>
            <div className="text-sm font-bold text-white">
              {report?.competencyAssessment?.overallConfidence === "HIGH"
                ? "Substantiated"
                : "Evaluated via Probes"}
            </div>
            <p className="text-[10px] text-slate-400">Tested via adaptive algorithmic follow-up probes</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-[10px] uppercase font-mono text-slate-500">Code Development</span>
            <div className="text-sm font-bold text-white">
              {(integrityAudit?.blockedPastesCount || 0) > 0
                ? `${integrityAudit.blockedPastesCount} paste(s) blocked`
                : (integrityAudit?.pastesRecorded || 0) > 0
                ? `${integrityAudit.pastesRecorded} paste(s) audited`
                : "Authored Directly"}
            </div>
            <p className="text-[10px] text-slate-400">Solution authored in controlled assessment editor</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-[10px] uppercase font-mono text-slate-500">Live Challenge Mutation</span>
            <div className="text-sm font-bold text-white">Tested in Real Time</div>
            <p className="text-[10px] text-slate-400">Verified resilience to dynamic constraint shifts</p>
          </div>
        </div>
      </div>

      {/* Controlled Environment & Proctoring Audit Report Card */}
      {integrityAudit && (
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <h2 className="text-base font-bold text-white tracking-tight">
                  Assessment Environment & Proctoring Audit
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Objective telemetry recorded during live assessment. Independent of technical competence scoring.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {integrityAudit.riskTier && (
                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                    integrityAudit.riskTier === "LOW"
                      ? "bg-emerald-950 border-emerald-800 text-emerald-300"
                      : integrityAudit.riskTier === "MEDIUM"
                      ? "bg-blue-950 border-blue-800 text-blue-300"
                      : integrityAudit.riskTier === "HIGH"
                      ? "bg-amber-950 border-amber-800 text-amber-300"
                      : "bg-rose-950 border-rose-800 text-rose-300"
                  }`}
                >
                  Risk: {integrityAudit.riskTier}
                </span>
              )}

              <span
                className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                  integrityAudit.overallFlag === "NORMAL" || (integrityAudit.adherenceScore || 100) >= 80
                    ? "bg-emerald-950 border-emerald-800 text-emerald-300"
                    : integrityAudit.overallFlag === "NOTED_ANOMALIES" || (integrityAudit.adherenceScore || 100) >= 60
                    ? "bg-amber-950 border-amber-800 text-amber-300"
                    : "bg-rose-950 border-rose-800 text-rose-300"
                }`}
              >
                {integrityAudit.overallFlag === "NORMAL" || (integrityAudit.adherenceScore || 100) >= 80
                  ? `High Adherence (${integrityAudit.adherenceScore ?? 95}%)`
                  : integrityAudit.overallFlag === "NOTED_ANOMALIES"
                  ? `Noted Focus Shifts (${integrityAudit.adherenceScore}%)`
                  : `Manual Review Recommended (${integrityAudit.adherenceScore}%)`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-mono text-slate-500">Adherence Score</span>
              <div className="text-lg font-bold text-white">{integrityAudit.adherenceScore ?? 100}%</div>
              <div className="text-[10px] text-slate-400">Continuous presence</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-mono text-slate-500">Fullscreen Exits</span>
              <div className="text-lg font-bold text-white">{integrityAudit.fullscreenExits || 0}</div>
              <div className="text-[10px] text-slate-400">Window minimize</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-mono text-slate-500">Tab Switches</span>
              <div className="text-lg font-bold text-white">{integrityAudit.tabSwitches || 0}</div>
              <div className="text-[10px] text-slate-400">Visibility loss</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-mono text-slate-500">Pastes Audited</span>
              <div className="text-lg font-bold text-white">{integrityAudit.pastesRecorded || 0}</div>
              <div className="text-[10px] text-slate-400">Clipboard inserts</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-mono text-slate-500">Gaze Shifts</span>
              <div className="text-lg font-bold text-white">{integrityAudit.cameraAnomalies || 0}</div>
              <div className="text-[10px] text-slate-400">On-device vision</div>
            </div>
          </div>

          {/* Additional Multi-Signal Metrics if observed */}
          {((integrityAudit.multiFaceEvents || 0) > 0 ||
            (integrityAudit.concurrentSessions || 0) > 0 ||
            (integrityAudit.codeSimilarityScore || 0) > 0 ||
            (integrityAudit.phoneDetections || 0) > 0 ||
            (integrityAudit.blockedPastesCount || 0) > 0 ||
            (integrityAudit.readingGlancesCount || 0) > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {(integrityAudit.phoneDetections || 0) > 0 && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase text-rose-400 font-bold">Secondary Device</span>
                  <div className="text-sm font-bold text-white">{integrityAudit.phoneDetections} detection(s)</div>
                  <p className="text-[10px] text-slate-400">Mobile phone observed in camera view</p>
                </div>
              )}
              {(integrityAudit.blockedPastesCount || 0) > 0 && (
                <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/60 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase text-amber-400 font-bold">Blocked Pastes</span>
                  <div className="text-sm font-bold text-white">{integrityAudit.blockedPastesCount} attempt(s)</div>
                  <p className="text-[10px] text-slate-400">External paste blocked by strict policy</p>
                </div>
              )}
              {(integrityAudit.readingGlancesCount || 0) > 0 && (
                <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-800/60 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase text-blue-400 font-bold">Downward Reading Focus</span>
                  <div className="text-sm font-bold text-white">{integrityAudit.readingGlancesCount} glance(s)</div>
                  <p className="text-[10px] text-slate-400">Sustained downward reading posture noted</p>
                </div>
              )}
              {(integrityAudit.multiFaceEvents || 0) > 0 && (
                <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-800/40 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase text-purple-400 font-bold">Multi-Person Events</span>
                  <div className="text-sm font-bold text-white">{integrityAudit.multiFaceEvents} interval(s)</div>
                  <p className="text-[10px] text-slate-400">Multiple faces observed in frame</p>
                </div>
              )}
              {(integrityAudit.concurrentSessions || 0) > 0 && (
                <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/40 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase text-rose-400 font-bold">Concurrent Clients</span>
                  <div className="text-sm font-bold text-white">{integrityAudit.concurrentSessions} conflict(s)</div>
                  <p className="text-[10px] text-slate-400">Simultaneous sessions detected</p>
                </div>
              )}
              {(integrityAudit.codeSimilarityScore || 0) > 0 && (
                <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-800/40 text-xs space-y-1">
                  <span className="text-[10px] font-mono uppercase text-amber-400 font-bold">Benchmark Similarity</span>
                  <div className="text-sm font-bold text-white">{integrityAudit.codeSimilarityScore}% structural match</div>
                  <p className="text-[10px] text-slate-400">Evaluated against canonical solutions</p>
                </div>
              )}
            </div>
          )}

          {integrityAudit.events && integrityAudit.events.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <h4 className="text-xs font-bold text-slate-300">Recorded Focus Events</h4>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {integrityAudit.events.slice(-6).map((ev: any, eIdx: number) => (
                  <div
                    key={eIdx}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/60 flex items-center justify-between text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span className="font-mono text-indigo-400 text-[10px]">{ev.eventType}</span>
                      <span className="text-slate-300">
                        {ev.context ||
                          ev.details?.reason ||
                          (ev.durationMs ? `${Math.round(ev.durationMs / 1000)}s duration` : "Focus altered")}
                      </span>
                    </div>
                    <span className="text-slate-500 text-[10px] font-mono">
                      {new Date(ev.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Employer Adjudication & Integrity Review Panel */}
          {(viewerRole === "EMPLOYER" || viewerRole === "ADMIN" || viewerRole === "COFOUNDER") && (
            <div className="mt-6 pt-6 border-t border-slate-800/80 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Employer Adjudication & Decision Workflow</h3>
                </div>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800">
                  Authorized Reviewer ({viewerRole})
                </span>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                As a hiring manager or administrator, review the objective telemetry above. You have final authority to adjudicate flagged anomalies, dismiss false positives (e.g. dual monitor setups), or confirm violations.
              </p>

              {/* Existing Reviewer Actions History */}
              {integrityAudit.reviewerActions && integrityAudit.reviewerActions.length > 0 && (
                <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
                  <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">Prior Adjudication History</span>
                  <div className="space-y-1.5">
                    {integrityAudit.reviewerActions.map((act: any, aIdx: number) => (
                      <div key={aIdx} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              act.action === "MARK_REVIEWED" ? "bg-emerald-950 text-emerald-300 border border-emerald-800" :
                              act.action === "DISMISS_FALSE_POSITIVE" ? "bg-blue-950 text-blue-300 border border-blue-800" :
                              act.action === "REQUEST_FOLLOW_UP" ? "bg-amber-950 text-amber-300 border border-amber-800" :
                              "bg-rose-950 text-rose-300 border border-rose-800"
                            }`}>
                              {act.action.replace(/_/g, " ")}
                            </span>
                            <span className="text-slate-400 text-[11px]">by {act.reviewerEmail}</span>
                          </div>
                          <p className="text-[11px] text-slate-300">{act.notes}</p>
                        </div>
                        <span className="text-slate-500 text-[10px] font-mono whitespace-nowrap">
                          {new Date(act.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Adjudication Form */}
              <form onSubmit={handleAdjudicate} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">Select Reviewer Determination</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { action: "MARK_REVIEWED", label: "Mark Reviewed Clean" },
                      { action: "DISMISS_FALSE_POSITIVE", label: "Dismiss False Positive" },
                      { action: "REQUEST_FOLLOW_UP", label: "Request Follow-Up" },
                      { action: "CONFIRM_BREACH", label: "Confirm Violation" },
                    ].map((opt) => (
                      <button
                        key={opt.action}
                        type="button"
                        onClick={() => setAdjudicationAction(opt.action as any)}
                        className={`p-2.5 rounded-xl border text-xs font-medium text-left transition-all cursor-pointer ${
                          adjudicationAction === opt.action
                            ? "bg-indigo-600/20 border-indigo-500 text-white shadow-md shadow-indigo-600/20"
                            : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Reviewer Rationale & Audit Notes
                    {(adjudicationAction === "DISMISS_FALSE_POSITIVE" || adjudicationAction === "CONFIRM_BREACH") && (
                      <span className="text-rose-400 ml-1">*required</span>
                    )}
                  </label>
                  <textarea
                    rows={2}
                    value={adjudicationNotes}
                    onChange={(e) => setAdjudicationNotes(e.target.value)}
                    placeholder="Enter objective reviewer rationale (e.g., 'Candidate explained second monitor setup during verbal debrief; false positive dismissed.')"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                {adjudicationFeedback && (
                  <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                    adjudicationFeedback.type === "success"
                      ? "bg-emerald-950/60 border border-emerald-800 text-emerald-300"
                      : "bg-rose-950/60 border border-rose-800 text-rose-300"
                  }`}>
                    {adjudicationFeedback.type === "success" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{adjudicationFeedback.message}</span>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={adjudicating}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
                  >
                    {adjudicating ? "Recording..." : "Record Adjudication Decision"}
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
            <strong className="text-slate-300">Privacy & Calibration Policy:</strong> Integrity telemetry is recorded
            objectively to verify authentic examination engagement. Focus alterations can occur legitimately due to
            multi-monitor arrangements, operating system notifications, or peripheral interaction. Technical competence
            scores remain completely independent.
          </div>
        </div>
      )}

      {/* &ldquo;Why Did I Struggle?&rdquo; Actionable Diagnostics (Section 40) */}
      <div className="p-6 rounded-3xl bg-indigo-950/20 border border-indigo-800/40 space-y-4 shadow-xl">
        <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
          <Brain className="w-4 h-4 text-indigo-400" />
          <span>Why Did I Struggle? Pattern Analysis</span>
        </h3>
        <div className="text-xs text-slate-300 leading-relaxed">
          {renderInlineContent(`${prob.tradeoffReasoning || ""} ${comm.clarity || ""}`)}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {recommendations.map((rec: string, idx: number) => (
            <div key={idx} className="p-3 rounded-xl bg-slate-900 border border-indigo-900/40 text-xs text-slate-300 space-y-1">
              <span className="font-bold text-indigo-400 font-mono">0{idx + 1}.</span>
              <div className="text-[11px] text-slate-300 leading-relaxed">{renderInlineContent(rec)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Question-by-Question Deep Dive */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-indigo-400" />
          <span>Question-by-Question Breakdown & Verbatim Citations</span>
        </h3>
        <div className="space-y-4">
          {questions.map((q: any, idx: number) => (
            <div key={idx} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-indigo-400 uppercase">Question {idx + 1} • {q.stage}</span>
                <span className="text-slate-500 font-mono text-[10px]">{q.turnPacingSeconds}s response</span>
              </div>
              <div className="font-semibold text-slate-200">&ldquo;{q.question}&rdquo;</div>
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] space-y-1">
                <div className="text-slate-400 font-semibold">Answer Summary:</div>
                <div className="text-slate-300">{q.answerSummary}</div>
                <div className="text-indigo-300 font-mono text-[10px] pt-1">Citation: {q.verbatimQuote}</div>
              </div>
              <div className="flex flex-wrap gap-4 text-[11px] pt-1 border-t border-slate-900 text-slate-400">
                <span>Strength: <strong className="text-emerald-400">{q.demonstratedCompetency}</strong></span>
                <span>Recommendation: <strong className="text-slate-300">{q.recommendedPractice}</strong></span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Personalized Training Plan (Section 41) */}
      {trainingPlan && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-purple-400" />
              <span>Personalized Remediation Curriculum</span>
            </h3>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-purple-950 text-purple-300 rounded border border-purple-800">
              5-Part Gap Remediation
            </span>
          </div>
          <p className="text-xs text-slate-400">{trainingPlan.summary}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {(trainingPlan.exercises || []).map((ex: any, idx: number) => {
              const cleanSnippet = (ex.content || "")
                .replace(/^###\s+[^\n]+\n+/gm, "")
                .replace(/###\s+/g, "")
                .replace(/\*\*/g, "")
                .replace(/`+/g, "")
                .replace(/\n+/g, " ")
                .trim();

              return (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs flex flex-col justify-between hover:border-purple-500/40 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono font-bold text-purple-400 uppercase">
                      {ex.exerciseType.replace("_", " ")}
                    </div>
                    <div className="font-bold text-slate-200">{ex.title}</div>
                    <p className="text-[11px] text-slate-400 line-clamp-3 leading-relaxed">
                      {cleanSnippet}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedExercise(ex)}
                    className="pt-2 text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 transition-colors text-left"
                  >
                    <span>View Module Details</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Exercise Modal Detail Viewer */}
      {selectedExercise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#08090f] border border-white/10 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4 bg-white/[0.02]">
              <div className="space-y-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 text-[10px] font-mono uppercase font-bold">
                  {selectedExercise.exerciseType.replace("_", " ")}
                </span>
                <h3 className="text-lg font-bold text-white tracking-tight">
                  {selectedExercise.title}
                </h3>
              </div>
              <button
                onClick={() => setSelectedExercise(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body with MarkdownRenderer */}
            <div className="p-6 overflow-y-auto space-y-4">
              <MarkdownRenderer content={selectedExercise.content} />
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-white/10 flex items-center justify-end bg-white/[0.02]">
              <button
                onClick={() => setSelectedExercise(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
              >
                Done Reading
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
