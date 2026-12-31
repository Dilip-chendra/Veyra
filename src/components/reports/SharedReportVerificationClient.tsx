"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, ShieldCheck, ShieldOff } from "lucide-react";
import { VeyraiSkillCard } from "@/components/reports/VeyraiSkillCard";
import type { AssessmentReportViewModel } from "@/lib/reports/assessmentReportViewModel";

interface SharedVerificationResponse {
  valid: boolean;
  status: "ACTIVE" | "REVOKED" | "EXPIRED" | "NOT_FOUND";
  error?: string;
  verificationNotice?: string;
  privacyNotice?: string;
  report?: {
    publicReportRef: string;
    candidateDisplayName: string;
    roleTitle: string;
    assessmentTypeLabel: string;
    assessedAtIso: string;
    assessedAtFormatted: string;
    durationMinutes: number;
    qualityState: AssessmentReportViewModel["qualityState"];
    statusBadgeLabel: string;
    authenticityLabel: string;
    hasVerifiedScore: boolean;
    overallScore: number | null;
    overallScoreDisplay: string;
    performanceBandLabel: string | null;
    evidenceCoveragePct: number | null;
    confidenceLabel: string | null;
    executiveSummary: string;
    competencies: Array<{
      id: string;
      name: string;
      status: string;
      isAssessed: boolean;
      score: number | null;
      ratingOutOf5: number | null;
      rationale: string;
    }>;
    strengths: string[];
    deltaIntegration: AssessmentReportViewModel["deltaIntegration"];
    branding: AssessmentReportViewModel["branding"];
    methodology: string;
    limitations: string;
    humanReviewRequired: boolean;
    disclosureFlags: {
      discloseName: boolean;
      discloseScores: boolean;
      discloseCompetencies: boolean;
      discloseSummary: boolean;
    };
    expiresAt: string;
    targetLabel: string;
  };
}

export function SharedReportVerificationClient({ token }: { token: string }) {
  const [data, setData] = useState<SharedVerificationResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      setData({ valid: false, status: "NOT_FOUND", error: "Missing verification token." });
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(`/api/reports/shared/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as SharedVerificationResponse | null;
        if (json) setData(json);
        else setData({ valid: false, status: "NOT_FOUND", error: "Unable to verify link." });
      })
      .catch(() => {
        setData({ valid: false, status: "NOT_FOUND", error: "Network error verifying assessment." });
      })
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#635BEE] border-t-transparent animate-spin" />
          <p className="text-sm text-[#94A3B8]">Verifying Veyrai assessment record...</p>
        </div>
      </div>
    );
  }

  if (!data || !data.valid || !data.report) {
    const isRevoked = data?.status === "REVOKED";
    const isExpired = data?.status === "EXPIRED";
    return (
      <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex flex-col">
        <header className="border-b border-white/10 px-4 sm:px-8 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/brand_logo.svg" alt="Veyrai" width={24} height={24} className="w-6 h-6" />
            <span className="text-sm font-bold tracking-[0.14em] uppercase">VEYRAI</span>
          </Link>
        </header>
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full rounded-2xl border border-white/15 bg-[#111827] p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full border border-white/15 bg-[#080C18] flex items-center justify-center">
              {isRevoked ? (
                <ShieldOff className="w-6 h-6 text-rose-400" />
              ) : isExpired ? (
                <Clock className="w-6 h-6 text-amber-400" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-[#94A3B8]" />
              )}
            </div>
            <h1 className="text-xl font-bold">
              {isRevoked
                ? "Verification Link Revoked"
                : isExpired
                ? "Verification Link Expired"
                : "Verification Link Not Found"}
            </h1>
            <p className="text-sm text-[#94A3B8]">
              {data?.error || "This assessment verification link is invalid or no longer active."}
            </p>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex px-5 py-2.5 rounded-xl bg-[#635BEE] text-white text-xs font-bold hover:bg-[#534BE0] transition-colors"
              >
                Explore Veyrai
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const r = data.report;
  const synthesizedVm: AssessmentReportViewModel = {
    publicReportRef: r.publicReportRef,
    internalSessionId: null,
    candidateDisplayName: r.candidateDisplayName,
    roleTitle: r.roleTitle,
    assessmentTypeLabel: r.assessmentTypeLabel,
    assessedAtIso: r.assessedAtIso,
    assessedAtFormatted: r.assessedAtFormatted,
    durationMinutes: r.durationMinutes,
    qualityState: r.qualityState,
    statusBadgeLabel: r.statusBadgeLabel,
    authenticityLabel: r.authenticityLabel,
    hasVerifiedScore: r.hasVerifiedScore,
    overallScore: r.overallScore,
    overallScoreDisplay: r.overallScoreDisplay,
    performanceBandLabel: r.performanceBandLabel,
    evidenceCoveragePct: r.evidenceCoveragePct,
    confidenceLabel: r.confidenceLabel,
    evidenceGateResult: null,
    missingEvidenceGuidance: [],
    executiveSummary: r.executiveSummary,
    competencies: r.competencies.map((c) => ({
      ...c,
      confidence: null,
      weight: null,
      supportingCitations: [],
      supportingQuestions: [],
    })),
    strengths: r.strengths,
    areasForDevelopment: [],
    supportingEvidence: [],
    questionBreakdown: [],
    roadmapRecommendations: [],
    trainingSummary: null,
    trainingExercises: [],
    projectEvaluation: null,
    integrityAndLimitations: {
      integrityMode: "VERIFIED_ASSESSMENT",
      integrityClassificationLabel: "Verification status summary",
      evidenceChecks: [],
      overallFlag: null,
      riskTier: null,
      adherenceScore: null,
      tabSwitches: 0,
      fullscreenExits: 0,
      blockedPastesCount: 0,
      pastesRecorded: 0,
      cameraAnomalies: 0,
      multiFaceEvents: 0,
      phoneDetections: 0,
      concurrentSessions: 0,
      codeSimilarityScore: 0,
      readingGlancesCount: 0,
      events: [],
      reviewerActions: [],
      limitations: r.limitations,
      humanReviewNotice: "",
      humanReviewRequired: r.humanReviewRequired,
    },
    methodology: r.methodology,
    deltaIntegration: r.deltaIntegration,
    branding: r.branding,
    questionsAskedCount: 0,
    questionsAnsweredCount: 0,
    technicalTasksCompleted: 0,
    technicalMetadata: {
      evaluationProvider: "",
      evaluationModel: "",
      rubricVersion: "",
      rubricCategory: "",
      evaluationTimestamp: null,
      fallbackActivated: false,
      fallbackLabel: null,
      wasRegenerated: false,
      regenerationHistory: [],
      internalSessionId: "",
    },
  };

  return (
    <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex flex-col">
      <header className="border-b border-white/10 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5">
          <img src="/brand_logo.svg" alt="Veyrai" width={24} height={24} className="w-6 h-6" />
          <span className="text-sm font-bold tracking-[0.14em] uppercase">VEYRAI</span>
        </Link>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#48D6A8]/30 bg-[#48D6A8]/10 px-3 py-1 text-xs font-semibold text-[#48D6A8]">
          <ShieldCheck className="w-3.5 h-3.5" />
          Report Authenticity Verification · {r.publicReportRef}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <VeyraiSkillCard
          viewModel={synthesizedVm}
          privacy={{
            showCandidateName: r.disclosureFlags.discloseName,
            showScoreDetails: r.disclosureFlags.discloseScores,
            showCompetencies: r.disclosureFlags.discloseCompetencies,
          }}
        />

        {r.disclosureFlags.discloseSummary && r.executiveSummary && (
          <section className="rounded-2xl border border-white/10 bg-[#111827] p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#B4A8FF]">
              Executive Assessment Summary
            </h2>
            <p className="text-sm text-[#E2E8F0] leading-relaxed">{r.executiveSummary}</p>
            {r.strengths.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <div className="text-xs font-semibold text-[#48D6A8]">Demonstrated Strengths</div>
                <ul className="space-y-1 text-xs text-[#CBD5E1] list-disc pl-4">
                  {r.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-white/10 bg-[#111827]/70 p-5 space-y-2.5 text-xs text-[#94A3B8]">
          <div className="font-semibold text-[#F8FAFC]">Verification & Scope Notice</div>
          <p>{data.verificationNotice}</p>
          <p>{r.limitations}</p>
          <p className="text-[11px] opacity-80">{data.privacyNotice}</p>
        </section>
      </main>
    </div>
  );
}
