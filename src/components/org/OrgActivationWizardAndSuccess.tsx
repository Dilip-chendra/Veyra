"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  SkipForward,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface Props {
  organization: {
    id: string;
    name: string;
    slug: string;
    displayName: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    enabledFeatures: string[];
    setupSkippedSteps?: string[];
  };
  metrics?: {
    totalMembers: number | null;
    activeInvitations: number | null;
    totalInterviews: number;
    completedInterviews: number;
  };
  customerSuccess?: {
    completionRatePct: number;
    averageScore: number | null;
    pendingInvitationsCount: number | null;
    remainingQuota: number | null;
    commonSkillGaps: Array<{ gap: string; count: number }>;
    recommendedNextAction: { label: string; href: string; reason: string } | null;
  };
  invitationsCount: number;
  canManageSetup: boolean;
  isCandidateOnly: boolean;
  onJumpTab: (tab: "members" | "branding" | "features" | "interviews") => void;
  onRefresh: () => Promise<void>;
}

export const OrgActivationWizardAndSuccess: React.FC<Props> = ({
  organization,
  metrics,
  customerSuccess,
  invitationsCount,
  canManageSetup,
  isCandidateOnly,
  onJumpTab,
  onRefresh,
}) => {
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const skipped = new Set(organization.setupSkippedSteps || []);

  const steps = [
    {
      key: "org_name",
      title: "Set organisation name",
      done: Boolean(organization.displayName || organization.name),
      optional: false,
      action: () => onJumpTab("branding"),
    },
    {
      key: "upload_logo",
      title: "Upload your logo",
      done: Boolean(organization.logoUrl),
      optional: true,
      action: () => onJumpTab("branding"),
    },
    {
      key: "select_colors",
      title: "Select brand colours",
      done: Boolean(
        organization.primaryColor &&
          organization.primaryColor.toUpperCase() !== "#D4AF37"
      ),
      optional: true,
      action: () => onJumpTab("branding"),
    },
    {
      key: "choose_features",
      title: "Choose supported features",
      done: organization.enabledFeatures.length > 0,
      optional: false,
      action: () => onJumpTab("features"),
    },
    {
      key: "preview_portal",
      title: "Preview branded platform",
      done: skipped.has("preview_portal"),
      optional: true,
      href: `/p/${organization.slug}`,
    },
    {
      key: "configure_assessment",
      title: "Configure first assessment",
      done: (metrics?.totalInterviews ?? 0) > 0,
      optional: false,
      href: `/interviews/new?orgId=${encodeURIComponent(organization.id)}`,
    },
    {
      key: "invite_team",
      title: "Invite team & candidates",
      done: (metrics?.totalMembers ?? 1) > 1 || invitationsCount > 0,
      optional: true,
      action: () => onJumpTab("members"),
    },
    {
      key: "complete_first_assessment",
      title: "Complete first assessment",
      done: (metrics?.completedInterviews ?? 0) > 0,
      optional: true,
      href: `/interviews/new?orgId=${encodeURIComponent(organization.id)}`,
    },
  ];

  const verifiedDoneCount = steps.filter((s) => s.done).length;
  const resolvedCount = steps.filter((s) => s.done || skipped.has(s.key)).length;

  const handleSkipToggle = async (stepKey: string, isCurrentlySkipped: boolean) => {
    setBusyStep(stepKey);
    try {
      await fetch("/api/org/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: organization.id,
          ...(isCurrentlySkipped ? { unskipStep: stepKey } : { skipStep: stepKey }),
        }),
      });
      await onRefresh();
    } finally {
      setBusyStep(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Guided Activation Checklist (Visible for Owners/Admins/Trainers) */}
      {!isCandidateOnly && canManageSetup && (
        <section className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFE57F] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Organisation Launch Checklist</span>
              </div>
              <h2 className="text-lg font-semibold text-white">
                {verifiedDoneCount} of {steps.length} milestones verified in PostgreSQL
              </h2>
              <p className="text-xs text-slate-400">
                Progress updates automatically from real records. Non-essential steps can be skipped anytime.
              </p>
            </div>
            <div className="text-xs font-mono px-3 py-1.5 rounded-xl border border-white/10 bg-[#06070d] text-slate-200">
              {resolvedCount}/{steps.length} Ready
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {steps.map((step, idx) => {
              const isSkipped = !step.done && skipped.has(step.key);
              return (
                <div
                  key={step.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-white/10 bg-[#06070d]/80"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {step.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className={`text-xs font-medium truncate ${step.done ? "text-emerald-200" : isSkipped ? "text-slate-400 line-through" : "text-white"}`}>
                        {idx + 1}. {step.title}
                      </div>
                      {isSkipped && <div className="text-[10px] font-mono text-slate-500">Skipped</div>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!step.done && step.optional && (
                      <button
                        type="button"
                        disabled={busyStep === step.key}
                        onClick={() => handleSkipToggle(step.key, isSkipped)}
                        className="text-[11px] font-mono text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <SkipForward className="w-3 h-3" />
                        <span>{isSkipped ? "Unskip" : "Skip"}</span>
                      </button>
                    )}
                    {step.href ? (
                      <Link
                        href={step.href}
                        className="px-2.5 py-1 rounded-lg border border-white/15 text-[11px] font-mono text-slate-200 hover:border-[#FFE57F]"
                      >
                        Open
                      </Link>
                    ) : step.action ? (
                      <button
                        type="button"
                        onClick={step.action}
                        className="px-2.5 py-1 rounded-lg border border-white/15 text-[11px] font-mono text-slate-200 hover:border-[#FFE57F] cursor-pointer"
                      >
                        Configure
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Customer Success Metrics & Evidence-Based Insights (Section 9) */}
      {customerSuccess && (
        <section className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>Customer Success &amp; Outcome Summary</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-400">
              Verified DB assessment records only · zero predictive guesswork
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#06070d] border border-white/10">
              <div className="text-[11px] text-slate-400">Completion Rate</div>
              <div className="text-xl font-bold text-emerald-300 mt-0.5">
                {customerSuccess.completionRatePct}%
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#06070d] border border-white/10">
              <div className="text-[11px] text-slate-400">Mean Evaluated Score</div>
              <div className="text-xl font-bold text-white mt-0.5">
                {customerSuccess.averageScore !== null ? `${customerSuccess.averageScore}/100` : "No reports yet"}
              </div>
            </div>
            {customerSuccess.pendingInvitationsCount !== null && (
              <div className="p-3.5 rounded-xl bg-[#06070d] border border-white/10">
                <div className="text-[11px] text-slate-400">Pending Invitations</div>
                <div className="text-xl font-bold text-amber-300 mt-0.5">
                  {customerSuccess.pendingInvitationsCount}
                </div>
              </div>
            )}
            {customerSuccess.remainingQuota !== null && (
              <div className="p-3.5 rounded-xl bg-[#06070d] border border-white/10">
                <div className="text-[11px] text-slate-400">Remaining Monthly Quota</div>
                <div className="text-xl font-bold text-indigo-300 mt-0.5">
                  {customerSuccess.remainingQuota}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="p-4 rounded-xl bg-[#06070d] border border-white/10 space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Common Observed Skill Gaps
              </div>
              {customerSuccess.commonSkillGaps.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Observed skill gaps appear once completed interview evidence reports are evaluated.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-200">
                  {customerSuccess.commonSkillGaps.map((g) => (
                    <li key={g.gap} className="flex items-start justify-between gap-2">
                      <span className="flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>{g.gap}</span>
                      </span>
                      <span className="font-mono text-slate-400 shrink-0">×{g.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {customerSuccess.recommendedNextAction && (
              <div className="p-4 rounded-xl bg-[#06070d] border border-white/10 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono uppercase tracking-wider text-[#FFE57F]">
                    Recommended Next Action
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {customerSuccess.recommendedNextAction.label}
                  </div>
                  <p className="text-xs text-slate-400">
                    {customerSuccess.recommendedNextAction.reason}
                  </p>
                </div>
                {customerSuccess.recommendedNextAction.href === "#tab-members" ? (
                  <button
                    type="button"
                    onClick={() => onJumpTab("members")}
                    className="w-fit inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#06070d] text-xs font-bold hover:bg-[#FFE57F] cursor-pointer"
                  >
                    <span>{customerSuccess.recommendedNextAction.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <Link
                    href={customerSuccess.recommendedNextAction.href}
                    className="w-fit inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#06070d] text-xs font-bold hover:bg-[#FFE57F]"
                  >
                    <span>{customerSuccess.recommendedNextAction.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
