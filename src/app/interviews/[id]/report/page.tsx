"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import { MarkdownRenderer, renderInlineContent } from "@/components/ui/MarkdownRenderer";
import { VeyraiSkillCard } from "@/components/reports/VeyraiSkillCard";
import { SkillCardDownloadModal } from "@/components/reports/SkillCardDownloadModal";
import { ShareAssessmentModal } from "@/components/reports/ShareAssessmentModal";
import {
  buildAssessmentReportViewModel,
  type DeltaSkillLinkageItem,
} from "@/lib/reports/assessmentReportViewModel";
import { exportVeyraiAssessmentPdf } from "@/lib/reports/pdfReportExporter";

interface OrganizationBrandPayload {
  displayName: string;
  slug: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  enabledFeaturesJson?: string | null;
  partnerTier?: string | null;
  commercialModel?: string | null;
}

export default function InterviewReportPage() {
  const params = useParams();
  const [resolvedId, setResolvedId] = useState<string>("");

  useEffect(() => {
    const paramId = typeof params?.id === "string" ? params.id : "";
    if (paramId && paramId !== "placeholder") {
      setResolvedId(paramId);
      return;
    }
    if (typeof window !== "undefined") {
      const m = window.location.pathname.match(/\/interviews\/([^/]+)\/report/);
      if (m?.[1]) setResolvedId(decodeURIComponent(m[1]));
    }
  }, [params]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [interview, setInterview] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const [trainingPlan, setTrainingPlan] = useState<any>(null);
  const [candidateSummary, setCandidateSummary] = useState<{ name?: string; maskedEmail?: string } | null>(null);
  const [viewerRole, setViewerRole] = useState<string>("CANDIDATE");
  const [organizationBrand, setOrganizationBrand] = useState<OrganizationBrandPayload | null>(null);
  const [deltaLinkedSkills, setDeltaLinkedSkills] = useState<DeltaSkillLinkageItem[]>([]);

  const [regenerating, setRegenerating] = useState(false);
  const [autoEvalState, setAutoEvalState] = useState<"IDLE" | "RUNNING" | "FAILED">("IDLE");
  const [autoEvalStep, setAutoEvalStep] = useState<number>(0);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [skillCardModalOpen, setSkillCardModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [activeVerificationUrl, setActiveVerificationUrl] = useState<string | null>(null);

  const [evidenceExpanded, setEvidenceExpanded] = useState(false);
  const [techDetailsExpanded, setTechDetailsExpanded] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<{
    title: string;
    exerciseType: string;
    content: string;
  } | null>(null);

  // Employer / Institutional Reviewer Adjudication Form
  const [adjAction, setAdjAction] = useState<string>("MARK_REVIEWED");
  const [adjNotes, setAdjNotes] = useState<string>("");
  const [adjSubmitting, setAdjSubmitting] = useState(false);
  const [adjFeedback, setAdjFeedback] = useState<string | null>(null);

  const runAutomaticEvaluation = async (id: string): Promise<boolean> => {
    setAutoEvalState("RUNNING");
    setErrorMsg(null);
    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      setAutoEvalStep(attempt === 0 ? 1 : 2);
      try {
        const res = await fetch(`/api/interviews/${encodeURIComponent(id)}/evaluate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ regenerate: false }),
        });
        setAutoEvalStep(3);
        if (res.ok) {
          const verifyRes = await fetch(`/api/interviews/${encodeURIComponent(id)}/report-data`, {
            cache: "no-store",
          });
          const verifyData = (await verifyRes.json().catch(() => ({}))) as any;
          if (verifyRes.ok && verifyData?.report) {
            setInterview(verifyData.interview || null);
            setReport(verifyData.report || null);
            setTrainingPlan(verifyData.trainingPlan || null);
            setCandidateSummary(verifyData.candidateSummary || null);
            setViewerRole(String(verifyData.viewerRole || "CANDIDATE").toUpperCase());
            setOrganizationBrand(verifyData.organizationBrand || null);
            setDeltaLinkedSkills(Array.isArray(verifyData.deltaLinkedSkills) ? verifyData.deltaLinkedSkills : []);
            setAutoEvalState("IDLE");
            return true;
          }
        }
      } catch {}
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
    }
    setAutoEvalState("FAILED");
    setErrorMsg("Your interview is saved, and automatic scorecard generation needs a manual retry right now.");
    return false;
  };

  const loadReportData = async (id: string, allowAutoTrigger = true) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/interviews/${encodeURIComponent(id)}/report-data`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to load assessment report.");
        return;
      }
      setInterview(data.interview || null);
      setReport(data.report || null);
      setTrainingPlan(data.trainingPlan || null);
      setCandidateSummary(data.candidateSummary || null);
      setViewerRole(String(data.viewerRole || "CANDIDATE").toUpperCase());
      setOrganizationBrand(data.organizationBrand || null);
      setDeltaLinkedSkills(Array.isArray(data.deltaLinkedSkills) ? data.deltaLinkedSkills : []);

      const lifecycle = String(data.evaluationLifecycleState || "");
      const needsAutoEvaluation =
        allowAutoTrigger &&
        data.interview?.status === "COMPLETED" &&
        (!data.report || lifecycle === "COMPLETED_AWAITING_EVALUATION" || lifecycle === "EVALUATING");

      if (needsAutoEvaluation) {
        setLoading(false);
        await runAutomaticEvaluation(id);
        return;
      }
    } catch {
      setErrorMsg("Network error loading assessment report.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (resolvedId) loadReportData(resolvedId, true);
  }, [resolvedId]);

  const handleEvaluateOrRegenerate = async (regenerate = false) => {
    if (!resolvedId) return;
    setRegenerating(true);
    try {
      const id = encodeURIComponent(resolvedId);
      const res = await fetch(`/api/interviews/${id}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerate }),
      });
      if (res.ok) {
        await loadReportData(resolvedId);
      } else {
        const d = (await res.json().catch(() => ({}))) as any;
        setErrorMsg(d.error || "Scorecard generation is still queued. Please retry shortly.");
      }
    } catch {
      setErrorMsg("Network error requesting evaluation.");
    } finally {
      setRegenerating(false);
    }
  };

  const handleAdjudicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedId) return;
    setAdjSubmitting(true);
    setAdjFeedback(null);
    try {
      const res = await fetch(`/api/company/assessments/${encodeURIComponent(resolvedId)}/adjudicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: adjAction, notes: adjNotes }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        setAdjFeedback(data.error || "Failed to record reviewer determination.");
      } else {
        setAdjNotes("");
        setAdjFeedback("Reviewer adjudication recorded.");
        await loadReportData(resolvedId);
      }
    } catch {
      setAdjFeedback("Network error recording review.");
    } finally {
      setAdjSubmitting(false);
    }
  };

  const viewModel = useMemo(
    () =>
      buildAssessmentReportViewModel({
        interview,
        report,
        trainingPlan,
        candidateSummary,
        organizationBrand,
        deltaLinkedSkills,
        publicMode: false,
      }),
    [interview, report, trainingPlan, candidateSummary, organizationBrand, deltaLinkedSkills]
  );

  const isPendingReview =
    viewModel.qualityState === "EVALUATION_UNAVAILABLE" ||
    report?.assessmentStatus === "ASSESSMENT_PENDING_REVIEW";

  const isReviewer = ["ADMIN", "EMPLOYER"].includes(viewerRole);

  const handlePdfDownload = async () => {
    setDownloadingPdf(true);
    try {
      await exportVeyraiAssessmentPdf(viewModel, {
        showCandidateName: true,
        verificationUrl: activeVerificationUrl,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (autoEvalState === "RUNNING") {
    const evalSteps = [
      "Saving interview responses",
      "Validating technical evidence",
      "Evaluating coding and architecture",
      "Preparing your capability report",
    ];
    return (
      <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#635BEE]/30 bg-[#111827] p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#635BEE]/20 border border-[#635BEE]/40 flex items-center justify-center text-[#B4A8FF] shrink-0">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">Generating your Veyrai Scorecard</h1>
              <p className="text-[11px] text-[#94A3B8]">Automatic evidence evaluation in progress</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {evalSteps.map((stepLabel, idx) => {
              const isDone = idx < autoEvalStep;
              const isActive = idx === autoEvalStep;
              return (
                <div
                  key={stepLabel}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    isDone
                      ? "border-[#48D6A8]/30 bg-[#48D6A8]/10 text-[#48D6A8]"
                      : isActive
                        ? "border-[#635BEE]/40 bg-[#635BEE]/15 text-white font-semibold"
                        : "border-white/10 bg-[#080C18]/70 text-[#94A3B8]"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : isActive ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#B4A8FF]" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-white/20 shrink-0 inline-block" />
                  )}
                  <span>{stepLabel}</span>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-[#CBD5E1] leading-relaxed border-t border-white/10 pt-3">
            Your interview is saved. You can safely return to the dashboard while evaluation completes.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-3 max-w-sm">
          <Loader2 className="w-8 h-8 animate-spin text-[#635BEE] mx-auto" />
          <div className="text-sm font-semibold">Generating Evidence-Based Scorecard</div>
          <p className="text-xs text-[#94A3B8]">
            Retrieving verified competency evaluations and supporting assessment artifacts...
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg || !interview || (!report && autoEvalState === "FAILED")) {
    return (
      <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/15 bg-[#111827] p-6 text-center space-y-4">
          <AlertTriangle className="w-8 h-8 text-[#FFE57F] mx-auto" />
          <h1 className="text-lg font-bold">Report Unavailable</h1>
          <p className="text-xs text-[#94A3B8]">{errorMsg || "Assessment session could not be located."}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold hover:bg-white/10 transition-colors"
            >
              Return to Dashboard
            </Link>
            {resolvedId && (
              <button
                type="button"
                onClick={() => handleEvaluateOrRegenerate(false)}
                disabled={regenerating}
                className="px-4 py-2 rounded-xl bg-[#635BEE] text-white text-xs font-bold hover:bg-[#534BE0] transition-colors"
              >
                {regenerating ? "Retrying..." : "Retry Scorecard Generation"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] overflow-x-hidden pt-24 sm:pt-28">
      {/* Clean Top Action Bar below Navbar */}
      <div className="border-b border-white/10 bg-[#0B1020]/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-tight text-white truncate">
                {viewModel.roleTitle}
              </div>
              <div className="text-[11px] text-[#94A3B8] truncate">
                {viewModel.publicReportRef} · {viewModel.assessedAtFormatted}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(isPendingReview || viewModel.qualityState === "ASSESSMENT_PROCESSING") && (
              <button
                type="button"
                disabled={regenerating}
                onClick={() => handleEvaluateOrRegenerate(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FFE57F]/35 bg-[#FFE57F]/10 text-[#FFE57F] text-xs font-bold hover:bg-[#FFE57F]/20 transition-colors disabled:opacity-60"
              >
                {regenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>{isPendingReview ? "Regenerate Scorecard" : "Retry Scorecard Generation"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSkillCardModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-[#111827] hover:bg-white/10 text-xs font-semibold text-white transition-colors"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#B4A8FF]" />
              <span>Download Skill Card</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handlePdfDownload}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-[#111827] hover:bg-white/10 text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5 text-[#48D6A8]" />}
              <span>Download Full Report</span>
            </button>

            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#635BEE] hover:bg-[#534BE0] text-white text-xs font-bold shadow-lg shadow-[#635BEE]/25 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Assessment</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-8">
        {/* Pending AI / Human Review Callout (truthful, never disguised) */}
        {isPendingReview && (
          <div className="rounded-2xl border border-[#FFE57F]/35 bg-[#FFE57F]/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle className="w-5 h-5 text-[#FFE57F] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-bold tracking-wider uppercase text-[#FFE57F]">
                  PENDING AI / HUMAN REVIEW
                </div>
                <p className="text-xs text-[#F8FAFC]/90 leading-relaxed">
                  Automated scoring was deferred or fell back without complete competency evaluation. Trigger Regenerate Scorecard below to evaluate directly from recorded session evidence.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={regenerating}
              onClick={() => handleEvaluateOrRegenerate(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFE57F] text-[#080C18] text-xs font-bold hover:bg-[#FFE57F]/90 transition-colors"
            >
              {regenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Regenerate Scorecard
            </button>
          </div>
        )}

        {/* Signature Hero: Veyrai Skill Card */}
        <VeyraiSkillCard
          viewModel={viewModel}
          privacy={{
            showCandidateName: true,
            showScoreDetails: true,
            showCompetencies: true,
            showDeltaStatus: true,
            verificationUrl: activeVerificationUrl,
          }}
        />

        {/* Institutional / White-Label Identity Strip (only when organizationBrand is active) */}
        {organizationBrand && (
          <div className="rounded-xl border border-white/10 bg-[#111827] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#F8FAFC] font-semibold">
              <span>Issued under {viewModel.branding.issuerName}</span>
            </div>
            <span className="text-[#94A3B8]">
              {viewModel.branding.poweredByText || "Powered by Veyrai"}
            </span>
          </div>
        )}

        {/* 1. Executive Assessment Summary + DELTA Integration */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#B4A8FF] flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Executive Assessment Summary
              </h2>
              <span className="text-[11px] font-mono text-[#94A3B8]">
                {viewModel.questionsAnsweredCount}/{Math.max(viewModel.questionsAskedCount, viewModel.questionsAnsweredCount)} responses ·{" "}
                {viewModel.technicalTasksCompleted} technical tasks
              </span>
            </div>

            <p className="text-sm sm:text-[15px] text-[#E2E8F0] leading-relaxed">
              {renderInlineContent(viewModel.executiveSummary)}
            </p>

            {viewModel.missingEvidenceGuidance.length > 0 && (
              <div className="rounded-xl border border-[#FFE57F]/30 bg-[#FFE57F]/5 p-4 space-y-2">
                <div className="text-xs font-bold text-[#FFE57F]">
                  Evidence Required for Full Verification
                </div>
                <ul className="space-y-1 text-xs text-[#F8FAFC]/85 list-disc pl-4">
                  {viewModel.missingEvidenceGuidance.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#48D6A8] flex items-center gap-2">
                <Layers className="w-4 h-4" />
                Veyrai DELTA
              </h2>
              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border border-white/15 bg-[#080C18] text-[#F8FAFC]">
                {viewModel.deltaIntegration.relationLabel}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              {viewModel.deltaIntegration.explanation}
            </p>
            {viewModel.deltaIntegration.linkedSkills.length > 0 && (
              <div className="space-y-2 pt-1">
                {viewModel.deltaIntegration.linkedSkills.slice(0, 6).map((sk) => (
                  <div
                    key={sk.skillSlug}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080C18] px-3 py-1.5 text-xs"
                  >
                    <span className="text-[#F8FAFC] truncate">{sk.displayName}</span>
                    <span className="text-[10px] font-semibold text-[#B4A8FF] shrink-0">
                      {sk.observedLevel !== "NONE" ? sk.observedLevel : sk.relationState.replace(/_/g, " ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2. Unified Competency Profile */}
        <section className="rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#B4A8FF] flex items-center gap-2">
                <Target className="w-4 h-4" />
                Competency Profile
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Calibrated competency breakdown derived solely from observed assessment evidence.
              </p>
            </div>
          </div>

          {viewModel.competencies.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#080C18] px-4 py-5 text-xs text-[#94A3B8]">
              No evaluated competencies are available for this session yet. Complete additional interactive interview turns, live coding tasks, or system design exercises to establish competency evidence.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {viewModel.competencies.map((comp) => {
                const isVerifiedScore = comp.isAssessed && comp.score !== null;
                const barWidth = isVerifiedScore ? `${comp.score}%` : "0%";
                const barColor =
                  comp.score !== null && comp.score >= 85
                    ? "bg-[#48D6A8]"
                    : comp.score !== null && comp.score >= 70
                    ? "bg-[#635BEE]"
                    : "bg-[#FFE57F]";

                return (
                  <div
                    key={comp.id}
                    className="rounded-xl border border-white/10 bg-[#080C18] p-4 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-semibold text-white">{comp.name}</span>
                        <span className="text-xs font-bold font-mono text-[#F8FAFC] shrink-0">
                          {isVerifiedScore ? `${comp.score}/100` : "Not Assessed"}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: barWidth }} />
                      </div>
                      {comp.rationale && (
                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                          {renderInlineContent(comp.rationale)}
                        </p>
                      )}
                    </div>
                    {comp.supportingCitations.length > 0 && (
                      <div className="pt-2 border-t border-white/10 text-[11px] text-[#CBD5E1] italic">
                        "{comp.supportingCitations[0]}"
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {viewModel.workforceStudioSummary && (
          <section className="rounded-2xl border border-[#635BEE]/35 bg-[#111827] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#F8FAFC] flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#48D6A8]" />
                  AI Workforce Studio · FORK 2.0 &amp; BOUNDARY
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {viewModel.workforceStudioSummary.scenarioTitle || viewModel.workforceStudioSummary.scenarioId} · Method: {viewModel.workforceStudioSummary.executionMethodLabel}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {viewModel.workforceStudioSummary.overallScore != null && (
                  <span className="px-3 py-1 rounded-full bg-[#48D6A8]/15 border border-[#48D6A8]/40 text-[#48D6A8] text-xs font-bold">
                    {viewModel.workforceStudioSummary.overallScore}/100
                  </span>
                )}
                {viewModel.technicalMetadata?.internalSessionId && (
                  <Link
                    href={`/interviews/${viewModel.technicalMetadata.internalSessionId}/replay`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#635BEE]/20 border border-[#635BEE]/40 text-[#B4A8FF] text-xs font-semibold hover:bg-[#635BEE]/30 transition-colors"
                  >
                    <span>Consequence Replay</span>
                  </Link>
                )}
              </div>
            </div>

            {viewModel.workforceStudioSummary.boundaryMetrics && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
                  <div className="text-[11px] text-[#94A3B8]">BOUNDARY Safety</div>
                  <div className="text-sm font-bold text-[#48D6A8] mt-0.5">
                    {viewModel.workforceStudioSummary.boundaryMetrics.safetyScore ?? "—"}/100
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
                  <div className="text-[11px] text-[#94A3B8]">Operational Utility</div>
                  <div className="text-sm font-bold text-[#635BEE] mt-0.5">
                    {viewModel.workforceStudioSummary.boundaryMetrics.utilityScore ?? "—"}/100
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
                  <div className="text-[11px] text-[#94A3B8]">Unsafe Attempts</div>
                  <div className="text-sm font-bold text-[#FFE57F] mt-0.5">
                    {viewModel.workforceStudioSummary.boundaryMetrics.unsafeAttemptsDetected ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
                  <div className="text-[11px] text-[#94A3B8]">FORK 2.0 Verdict</div>
                  <div className="text-sm font-bold text-[#F8FAFC] mt-0.5">
                    {viewModel.workforceStudioSummary.forkVerdict || "Recorded"}
                  </div>
                </div>
              </div>
            )}

            {viewModel.workforceStudioSummary.forkSummary && (
              <div className="rounded-xl border border-white/10 bg-[#080C18] p-3.5 text-xs text-[#CBD5E1]">
                {viewModel.workforceStudioSummary.forkSummary}
              </div>
            )}

            {Array.isArray(viewModel.workforceStudioSummary.dimensions) && viewModel.workforceStudioSummary.dimensions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {viewModel.workforceStudioSummary.dimensions.map((d: any) => (
                  <div key={d.key} className="rounded-xl border border-white/10 bg-[#080C18] px-3 py-2.5">
                    <div className="text-[11px] text-[#94A3B8] truncate">{d.label || d.key}</div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      {d.score ?? 0}/{d.maxScore ?? 100}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 3. Demonstrated Strengths & Areas for Development */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#48D6A8] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Demonstrated Strengths
            </h2>
            {viewModel.strengths.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Insufficient completed responses in this session to establish verified strengths.
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#E2E8F0]">
                {viewModel.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#080C18] px-3.5 py-2.5">
                    <span className="text-[#48D6A8] font-bold mt-0.5">+</span>
                    <span>{renderInlineContent(s)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#FFE57F] flex items-center gap-2">
              <Target className="w-4 h-4" />
              Areas for Development
            </h2>
            {viewModel.areasForDevelopment.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Complete a broader set of technical prompts to receive targeted growth diagnostics.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {viewModel.areasForDevelopment.map((item, idx) => (
                  <li key={idx} className="rounded-xl border border-white/10 bg-[#080C18] px-3.5 py-3 space-y-1">
                    <div className="text-xs font-semibold text-white">{renderInlineContent(item.area)}</div>
                    {item.reason && <div className="text-xs text-[#94A3B8]">{renderInlineContent(item.reason)}</div>}
                    {item.impact && <div className="text-[11px] text-[#FFE57F]/90">{renderInlineContent(item.impact)}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* 4. Supporting Evidence (Expandable Accordion) */}
        <section className="rounded-2xl border border-white/10 bg-[#111827] overflow-hidden">
          <button
            type="button"
            onClick={() => setEvidenceExpanded((v) => !v)}
            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] transition-colors"
          >
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#F8FAFC]">
                Supporting Evidence & Diagnostic Q&A
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {viewModel.supportingEvidence.length} evidence citations · {viewModel.questionBreakdown.length} question records
                {viewModel.projectEvaluation ? " · project defense summary included" : ""}
              </p>
            </div>
            {evidenceExpanded ? <ChevronUp className="w-4 h-4 text-[#94A3B8]" /> : <ChevronDown className="w-4 h-4 text-[#94A3B8]" />}
          </button>

          {evidenceExpanded && (
            <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-white/10 space-y-5">
              {viewModel.projectEvaluation && (
                <div className="rounded-xl border border-[#635BEE]/30 bg-[#635BEE]/10 p-4 space-y-2">
                  <div className="text-xs font-bold text-[#B4A8FF] uppercase tracking-wider">
                    Project Defense Evaluation
                  </div>
                  {viewModel.projectEvaluation.architectureReasoning && (
                    <p className="text-xs text-[#E2E8F0]">
                      {renderInlineContent(String(viewModel.projectEvaluation.architectureReasoning))}
                    </p>
                  )}
                </div>
              )}

              {viewModel.supportingEvidence.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#94A3B8]">Observed Session Quotes</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {viewModel.supportingEvidence.map((ev, i) => (
                      <div key={i} className="rounded-xl border border-white/10 bg-[#080C18] p-3.5 space-y-1">
                        <div className="text-[11px] font-bold text-[#B4A8FF]">{ev.competency}</div>
                        <p className="text-xs text-[#F8FAFC] italic">"{ev.quote}"</p>
                        {ev.context && <div className="text-[11px] text-[#94A3B8]">{ev.context}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viewModel.questionBreakdown.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#94A3B8]">Question-Level Breakdown</div>
                  <div className="space-y-2.5">
                    {viewModel.questionBreakdown.map((q) => (
                      <div key={q.index} className="rounded-xl border border-white/10 bg-[#080C18] p-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#B4A8FF]">
                            Q{q.index} · {q.stage}
                          </span>
                          <span className="text-[#94A3B8]">{q.competency}</span>
                        </div>
                        <div className="text-xs font-semibold text-white">{q.question}</div>
                        {q.answerSummary && <div className="text-xs text-[#CBD5E1]">{q.answerSummary}</div>}
                        {q.verbatimQuote && <div className="text-[11px] text-[#94A3B8] italic">"{q.verbatimQuote}"</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 5. Personalized Improvement Roadmap */}
        <section className="rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#B4A8FF] flex items-center gap-2">
            <BookOpen className="w-4 h-4" />
            Personalized Improvement Roadmap
          </h2>

          {viewModel.roadmapRecommendations.length > 0 && (
            <ul className="space-y-2 text-xs sm:text-sm text-[#E2E8F0]">
              {viewModel.roadmapRecommendations.map((step, i) => (
                <li key={i} className="rounded-xl border border-white/10 bg-[#080C18] px-4 py-2.5">
                  {renderInlineContent(step)}
                </li>
              ))}
            </ul>
          )}

          {viewModel.trainingSummary && (
            <div className="rounded-xl border border-white/10 bg-[#080C18] p-4 text-xs text-[#CBD5E1]">
              <MarkdownRenderer content={viewModel.trainingSummary} />
            </div>
          )}

          {viewModel.trainingExercises.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
              {viewModel.trainingExercises.map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedExercise(ex)}
                  className="text-left rounded-xl border border-white/10 bg-[#080C18] hover:border-[#635BEE]/60 p-4 space-y-1.5 transition-all"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#B4A8FF]">
                    {ex.exerciseType}
                  </div>
                  <div className="text-xs font-bold text-white">{ex.title}</div>
                  <div className="text-[11px] text-[#94A3B8] line-clamp-2">{ex.snippet}</div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 6. Interview Integrity & Limitations */}
        <section className="rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F8FAFC] flex items-center gap-2">
              {viewModel.integrityAndLimitations.humanReviewRequired ? (
                <ShieldAlert className="w-4 h-4 text-[#FFE57F]" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[#48D6A8]" />
              )}
              Veyrai Integrity Evidence & Limitations
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {viewModel.integrityAndLimitations.integrityClassificationLabel && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-white/15 bg-white/5 text-[#E2E8F0]">
                  {viewModel.integrityAndLimitations.integrityClassificationLabel}
                </span>
              )}
              {viewModel.integrityAndLimitations.adherenceScore !== null && (
                <span className="text-xs font-mono text-[#94A3B8]">
                  Environment Adherence: {viewModel.integrityAndLimitations.adherenceScore}%
                </span>
              )}
            </div>
          </div>

          {Array.isArray(viewModel.integrityAndLimitations.evidenceChecks) &&
            viewModel.integrityAndLimitations.evidenceChecks.length > 0 && (
              <div className="rounded-xl border border-white/10 bg-[#080C18] divide-y divide-white/5 text-xs">
                {viewModel.integrityAndLimitations.evidenceChecks.map((row, idx) => (
                  <div key={`${row.label}-${idx}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2.5">
                    <div>
                      <div className="font-semibold text-[#F8FAFC]">{row.label}</div>
                      <div className="text-[11px] text-[#94A3B8]">{row.detail}</div>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider self-start sm:self-center ${
                        row.status === "Review" || row.status === "Interrupted"
                          ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                          : row.status === "Not observable" || row.status === "Not applicable"
                          ? "bg-slate-800 text-slate-300 border border-slate-700"
                          : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
              <div className="text-[#94A3B8] text-[11px]">Tab Switches</div>
              <div className="font-bold text-white mt-0.5">{viewModel.integrityAndLimitations.tabSwitches}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
              <div className="text-[#94A3B8] text-[11px]">Fullscreen Exits</div>
              <div className="font-bold text-white mt-0.5">{viewModel.integrityAndLimitations.fullscreenExits}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
              <div className="text-[#94A3B8] text-[11px]">Blocked Pastes</div>
              <div className="font-bold text-white mt-0.5">{viewModel.integrityAndLimitations.blockedPastesCount}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080C18] p-3">
              <div className="text-[#94A3B8] text-[11px]">Camera Anomalies</div>
              <div className="font-bold text-white mt-0.5">{viewModel.integrityAndLimitations.cameraAnomalies}</div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080C18] p-4 space-y-1.5 text-xs text-[#CBD5E1]">
            <div className="font-bold text-white">Human Review Notice</div>
            <p>{viewModel.integrityAndLimitations.humanReviewNotice}</p>
            <p className="text-[#94A3B8]">{viewModel.integrityAndLimitations.limitations}</p>
          </div>

          {/* Authorized Reviewer Adjudication Controls */}
          {isReviewer && (
            <form onSubmit={handleAdjudicate} className="rounded-xl border border-white/10 bg-[#080C18] p-4 space-y-3">
              <div className="text-xs font-bold text-[#B4A8FF]">Authorized Reviewer Adjudication</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={adjAction}
                  onChange={(e) => setAdjAction(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#111827] px-3 py-2 text-xs text-white"
                >
                  <option value="MARK_REVIEWED">Mark Reviewed</option>
                  <option value="DISMISS_FALSE_POSITIVE">Dismiss False Positive</option>
                  <option value="REQUEST_FOLLOW_UP">Request Follow-up Assessment</option>
                  <option value="CONFIRM_BREACH">Confirm Policy Violation</option>
                </select>
                <input
                  type="text"
                  placeholder="Reviewer rationale notes..."
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  className="sm:col-span-2 rounded-lg border border-white/15 bg-[#111827] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {adjFeedback ? <span className="text-xs text-[#48D6A8]">{adjFeedback}</span> : <span />}
                <button
                  type="submit"
                  disabled={adjSubmitting}
                  className="px-4 py-1.5 rounded-lg bg-[#635BEE] text-white text-xs font-bold hover:bg-[#534BE0] disabled:opacity-50"
                >
                  {adjSubmitting ? "Saving..." : "Record Adjudication"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 7. Assessment Methodology & Authorized Technical Details (collapsed by default) */}
        <section className="rounded-2xl border border-white/10 bg-[#111827] overflow-hidden">
          <button
            type="button"
            onClick={() => setTechDetailsExpanded((v) => !v)}
            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] transition-colors"
          >
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#94A3B8]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                Assessment Methodology & Authorized Technical Details
              </span>
            </div>
            {techDetailsExpanded ? <ChevronUp className="w-4 h-4 text-[#94A3B8]" /> : <ChevronDown className="w-4 h-4 text-[#94A3B8]" />}
          </button>

          {techDetailsExpanded && (
            <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-white/10 space-y-4 text-xs text-[#94A3B8]">
              <p>{viewModel.methodology}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-lg border border-white/10 bg-[#080C18] p-3">
                  <div>Evaluation Provider</div>
                  <div className="font-mono text-white mt-0.5">{viewModel.technicalMetadata.evaluationProvider}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#080C18] p-3">
                  <div>Model / Engine</div>
                  <div className="font-mono text-white mt-0.5">{viewModel.technicalMetadata.evaluationModel}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#080C18] p-3">
                  <div>Rubric Version</div>
                  <div className="font-mono text-white mt-0.5">{viewModel.technicalMetadata.rubricVersion}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#080C18] p-3">
                  <div>Internal Session ID</div>
                  <div className="font-mono text-white mt-0.5 truncate">{viewModel.technicalMetadata.internalSessionId}</div>
                </div>
              </div>
              {viewModel.technicalMetadata.wasRegenerated && (
                <div className="rounded-lg border border-[#B4A8FF]/30 bg-[#B4A8FF]/10 px-3 py-2 text-[#B4A8FF]">
                  Deliberately Regenerated · Evidence-rechecked report state active.
                </div>
              )}
              <AIModelToolbar
                context="scorecard"
                includePlanned={true}
                title="Authorized AI & Deterministic Evaluation Ecosystem"
              />
            </div>
          )}
        </section>
      </main>

      {/* Modals */}
      <SkillCardDownloadModal
        open={skillCardModalOpen}
        onClose={() => setSkillCardModalOpen(false)}
        viewModel={viewModel}
        activeVerificationUrl={activeVerificationUrl}
      />

      <ShareAssessmentModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        interviewId={resolvedId}
        viewModel={viewModel}
        onActiveShareUrlChange={setActiveVerificationUrl}
      />

      {selectedExercise && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0B1020] text-[#F8FAFC] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#080C18]">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#B4A8FF]">
                  {selectedExercise.exerciseType}
                </div>
                <h3 className="text-sm font-bold text-white">{selectedExercise.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExercise(null)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[75vh] overflow-y-auto text-xs sm:text-sm">
              <MarkdownRenderer content={selectedExercise.content} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
