"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import type { AssessmentReportViewModel } from "@/lib/reports/assessmentReportViewModel";
import { QrCodeSvg } from "@/components/reports/QrCodeSvg";

export interface SkillCardPrivacyOptions {
  showCandidateName?: boolean;
  candidatePhotoDataUrl?: string | null;
  showScoreDetails?: boolean;
  showCompetencies?: boolean;
  showDeltaStatus?: boolean;
  verificationUrl?: string | null;
}

interface Props {
  viewModel: AssessmentReportViewModel;
  privacy?: SkillCardPrivacyOptions;
  compact?: boolean;
  className?: string;
}

export function VeyraiSkillCard({ viewModel, privacy, compact = false, className = "" }: Props) {
  const showName = privacy?.showCandidateName !== false;
  const photoUrl = privacy?.candidatePhotoDataUrl || null;
  const showScoreDetails = privacy?.showScoreDetails !== false;
  const showCompetencies = privacy?.showCompetencies !== false;
  const showDeltaStatus = privacy?.showDeltaStatus !== false;
  const verificationUrl = privacy?.verificationUrl || null;

  const displayCandidateName = showName ? viewModel.candidateDisplayName : "Candidate";
  const initials = displayCandidateName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "VC";

  const hasScore = viewModel.hasVerifiedScore && viewModel.overallScore !== null && showScoreDetails;
  const scoreVal = hasScore ? viewModel.overallScore! : null;

  // Circular score arc math (r = 44 -> circumference ~276.46)
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const arcOffset = scoreVal !== null ? circumference * (1 - scoreVal / 100) : circumference;

  const isWarningState =
    viewModel.qualityState === "INSUFFICIENT_EVIDENCE" ||
    viewModel.qualityState === "EVALUATION_UNAVAILABLE" ||
    viewModel.qualityState === "HUMAN_REVIEW_REQUIRED";

  const ringStroke =
    scoreVal === null
      ? "#475569"
      : scoreVal >= 85
      ? "#48D6A8"
      : scoreVal >= 70
      ? "#635BEE"
      : "#FFE57F";

  const topCompetencies = viewModel.competencies.slice(0, compact ? 4 : 6);

  return (
    <div
      data-testid="veyrai-skill-card"
      className={`relative w-full rounded-2xl border border-white/15 bg-[#080C18] text-[#F8FAFC] overflow-hidden shadow-2xl ${className}`}
    >
      {/* Restrained hairline violet accent bar */}
      <div className="h-1 w-full bg-[#635BEE]" />

      <div className={`p-5 sm:p-7 ${compact ? "lg:p-7" : "lg:p-8"} space-y-6`}>
        {/* Top Institutional Identity & Authenticity Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/brand_logo.svg"
              alt="Veyrai official logo"
              width={28}
              height={28}
              className="w-7 h-7 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold tracking-[0.14em] uppercase text-[#F8FAFC]">
                  VEYRAI
                </span>
                {viewModel.branding.mode !== "VEYRAI" && (
                  <span className="text-xs text-[#94A3B8] truncate">
                    · {viewModel.branding.issuerName}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#94A3B8] truncate">
                {viewModel.branding.mode === "INSTITUTION_POWERED_BY_VEYRAI"
                  ? `${viewModel.branding.issuerName} · Powered by Veyrai`
                  : viewModel.branding.mode === "WHITE_LABEL"
                  ? `${viewModel.branding.issuerName} Credential Portal`
                  : "Evidence-Based Assessment Record"}
              </div>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-medium ${
              viewModel.qualityState === "COMPLETED"
                ? "border-[#48D6A8]/40 bg-[#48D6A8]/10 text-[#48D6A8]"
                : viewModel.qualityState === "ASSESSMENT_PROCESSING"
                ? "border-[#B4A8FF]/40 bg-[#635BEE]/15 text-[#B4A8FF]"
                : isWarningState
                ? "border-[#FFE57F]/40 bg-[#FFE57F]/10 text-[#FFE57F]"
                : "border-white/15 bg-[#111827] text-[#F8FAFC]"
            }`}
          >
            {viewModel.qualityState === "COMPLETED" ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : viewModel.qualityState === "ASSESSMENT_PROCESSING" ? (
              <Clock className="w-3.5 h-3.5 shrink-0" />
            ) : isWarningState ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#48D6A8]" />
            )}
            <span>{viewModel.authenticityLabel}</span>
          </div>
        </div>

        {/* Main Identity + Circular Score Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Identity Block */}
          <div className="lg:col-span-7 flex items-start gap-4 min-w-0">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={`${displayCandidateName} portrait`}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border border-white/20 shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#111827] border border-[#635BEE]/50 flex items-center justify-center text-base sm:text-lg font-semibold text-[#B4A8FF] shrink-0"
              >
                {initials}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#B4A8FF]">
                {viewModel.assessmentTypeLabel}
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-[#F8FAFC] break-words leading-snug">
                {displayCandidateName}
              </h1>
              <div className="text-sm sm:text-base font-medium text-[#FFE57F] break-words">
                {viewModel.roleTitle}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[#94A3B8]">
                <span>Assessed: <strong className="text-[#F8FAFC] font-medium">{viewModel.assessedAtFormatted}</strong></span>
                <span>Duration: <strong className="text-[#F8FAFC] font-medium">{viewModel.durationMinutes} min</strong></span>
                <span>Ref: <strong className="text-[#B4A8FF] font-mono">{viewModel.publicReportRef}</strong></span>
              </div>
            </div>
          </div>

          {/* Right Circular Overall Score & Sufficiency */}
          <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#111827] p-4 sm:p-5 flex items-center gap-4 sm:gap-5">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="7"
                />
                {scoreVal !== null ? (
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={arcOffset}
                    className="transition-all duration-500"
                  />
                ) : (
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="#475569"
                    strokeWidth="5"
                    strokeDasharray="4 6"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
                {scoreVal !== null ? (
                  <>
                    <span className="text-2xl font-bold tracking-tight text-[#F8FAFC] leading-none">
                      {scoreVal}
                    </span>
                    <span className="text-[10px] text-[#94A3B8] mt-1 font-medium">/ 100</span>
                  </>
                ) : (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#FFE57F] leading-tight px-1">
                    {viewModel.qualityState === "EVALUATION_UNAVAILABLE" ? "Pending" : "N/A"}
                  </span>
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-1.5 flex-1">
              <div className="text-xs font-semibold text-[#F8FAFC]">
                {scoreVal !== null
                  ? viewModel.performanceBandLabel || "Calibrated Assessment"
                  : viewModel.qualityState === "EVALUATION_UNAVAILABLE"
                  ? "Score Pending Review"
                  : "Score Not Available"}
              </div>
              <div className="text-[11px] text-[#94A3B8] leading-snug">
                {viewModel.statusBadgeLabel}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] text-[#94A3B8]">
                {viewModel.evidenceCoveragePct !== null && (
                  <span>
                    Coverage:{" "}
                    <strong className="text-[#F8FAFC] font-semibold">
                      {viewModel.evidenceCoveragePct}%
                    </strong>
                  </span>
                )}
                {viewModel.confidenceLabel && (
                  <span>
                    Confidence:{" "}
                    <strong className="text-[#B4A8FF] font-semibold">
                      {viewModel.confidenceLabel}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Competency Highlights Grid inside Skill Card */}
        {showCompetencies && topCompetencies.length > 0 && (
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-[#94A3B8] font-medium">
              <span>Key Competency Profile</span>
              {viewModel.competencies.length > topCompetencies.length && (
                <span>Showing {topCompetencies.length} of {viewModel.competencies.length}</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {topCompetencies.map((comp) => {
                const assessed = comp.isAssessed && comp.score !== null;
                const fillPct = assessed ? comp.score! : 0;
                const barColor = !assessed
                  ? "bg-slate-700"
                  : fillPct >= 80
                  ? "bg-[#48D6A8]"
                  : fillPct >= 65
                  ? "bg-[#635BEE]"
                  : "bg-[#FFE57F]";

                return (
                  <div key={comp.id} className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#F8FAFC] font-medium truncate">{comp.name}</span>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          assessed ? "text-[#F8FAFC] font-semibold" : "text-[#94A3B8]"
                        }`}
                      >
                        {assessed ? `${comp.score}/100` : "Not Assessed"}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#111827] border border-white/5 overflow-hidden">
                      {assessed && (
                        <div
                          className={`h-full rounded-full ${barColor} transition-all duration-500`}
                          style={{ width: `${Math.max(4, fillPct)}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer Provenance, Optional DELTA Status & Verification QR */}
        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            {showDeltaStatus && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#B4A8FF] font-semibold">DELTA Passport:</span>
                <span className="text-[#F8FAFC]">{viewModel.deltaIntegration.relationLabel}</span>
              </div>
            )}
            <div className="text-[11px] text-[#94A3B8]">
              {viewModel.branding.website} · Evidence-grounded assessment record
            </div>
          </div>

          {verificationUrl && (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-[#B4A8FF] font-semibold">
                  Verify Record
                </div>
                <div className="text-[10px] text-[#94A3B8] font-mono">
                  {viewModel.publicReportRef}
                </div>
              </div>
              <QrCodeSvg value={verificationUrl} size={64} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
