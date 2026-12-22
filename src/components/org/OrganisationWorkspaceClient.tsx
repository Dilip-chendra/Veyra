"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  Users,
  Mail,
  Palette,
  Sliders,
  FileCheck2,
  CreditCard,
  ShieldAlert,
  CheckCircle2,
  Copy,
  Ban,
  ArrowRight,
  Lock,
  Sparkles,
  Layers,
  Code2,
} from "lucide-react";
import { OrgActivationWizardAndSuccess } from "./OrgActivationWizardAndSuccess";
import { BulkInviteCsvPanel } from "./BulkInviteCsvPanel";
import { OrgPartnerStudioTabs } from "./OrgPartnerStudioTabs";
import { OrgDeltaWorkspaceTab } from "./OrgDeltaWorkspaceTab";
import { OrgEnterpriseGovernanceTab } from "./OrgEnterpriseGovernanceTab";
import { PaymentMethodsVisibilitySection } from "../checkout/PaymentMethodsVisibilitySection";
import { GlobalMonetisationPreviewSection } from "../checkout/GlobalMonetisationPreviewSection";
import { resolveFeatureControls } from "@/lib/config/featureControls";

type WorkspaceTab =
  | "overview"
  | "delta"
  | "enterprise"
  | "members"
  | "cohorts"
  | "assessments"
  | "branding"
  | "features"
  | "interviews"
  | "developers"
  | "billing";

interface WorkspaceResponse {
  authenticated: boolean;
  hasOrganization: boolean;
  activeOrgId: string | null;
  orgRole: string | null;
  permissions: string[];
  memberships: Array<{
    orgId: string;
    orgRole: string;
    status: string;
    organizationName: string;
    organizationSlug: string;
    organizationType: string;
  }>;
  organization: {
    id: string;
    name: string;
    slug: string;
    plan: string;
    organizationType: string;
    status: string;
    displayName: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    aiInterviewerName: string;
    welcomeMessage?: string | null;
    customDomain?: string | null;
    setupSkippedSteps?: string[];
    enabledFeatures: string[];
    monthlyInterviewLimit: number;
  } | null;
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
  members: Array<{
    id: string;
    userId: string;
    name: string;
    email: string;
    orgRole: string;
    status: string;
    joinedAt: string;
  }>;
  invitations: Array<{
    id: string;
    email: string;
    orgRole: string;
    status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
    expiresAt: string;
    cohortGroup?: string | null;
    resentCount?: number;
    createdAt: string;
  }>;
  interviews: Array<{
    id: string;
    title: string;
    role: string;
    status: string;
    overallScore: number | null;
    createdAt: string;
    candidateName?: string | null;
  }>;
  usage: {
    monthKey: string;
    interviewsCreated: number;
    interviewsCompleted: number;
    limit: number;
  } | null;
  billingAgreements: Array<{
    id: string;
    provider: string;
    billingMode: string;
    currency: string;
    contractAmountMinor: number;
    status: string;
    notes: string | null;
  }>;
}

const FEATURE_META: Record<string, { label: string; summary: string }> = {
  VOICE_INTERVIEWS: {
    label: "AI Voice Interviews",
    summary: "Real-time conversational interviews powered by Veyrai voice pipelines.",
  },
  LIVE_CODING: {
    label: "Live Coding Sandbox",
    summary: "Multi-language code execution and algorithmic evaluation.",
  },
  SYSTEM_DESIGN: {
    label: "System Design Canvas",
    summary: "Interactive architecture diagramming and defense.",
  },
  SCORE_REPORTS: {
    label: "Evidence Scorecards & PDF",
    summary: "Claim-linked transcripts and downloadable candidate scorecards.",
  },
  RESUME_INTELLIGENCE: {
    label: "Veyrai Resume Intelligence",
    summary: "6-dimension ATS readiness diagnostics, builder export, and Cartesia Voice Advisor.",
  },
  CUSTOM_BRANDING: {
    label: "Organisation Branding",
    summary: "Custom display title, palette tokens, interviewer persona, and raster logo.",
  },
  CUSTOM_DOMAIN: {
    label: "Custom Domain Foundation",
    summary: "Reserved external hostname slot (activated per founder agreement).",
  },
  BULK_COHORTS: {
    label: "Cohort & Batch Invitations",
    summary: "Structured campus & recruitment wave onboarding.",
  },
  BILLING_MANAGEMENT: {
    label: "Billing & Agreement Controls",
    summary: "Contract visibility, INR prepaid options, and global readiness.",
  },
};

const ROLE_LABELS: Record<string, string> = {
  ORG_OWNER: "Owner",
  ORG_ADMIN: "Administrator",
  TRAINER_RECRUITER: "Trainer / Recruiter",
  STUDENT_CANDIDATE: "Candidate / Student",
};

const ORG_TYPE_LABELS: Record<string, string> = {
  UNIVERSITY_COLLEGE: "University / College",
  TRAINING_INSTITUTE: "Training Institute",
  RECRUITMENT_AGENCY: "Recruitment Agency",
  BUSINESS_COMPANY: "Business / Company",
  RESELLER_PARTNER: "Partner / Reseller",
};

export function OrganisationWorkspaceClient() {
  const searchParams = useSearchParams();
  const inviteTokenParam = searchParams.get("inviteToken");
  const orgIdParam = searchParams.get("orgId");
  const tabParam = searchParams.get("tab") as WorkspaceTab | null;
  const createdParam = searchParams.get("created");

  const validTabs: WorkspaceTab[] = [
    "overview",
    "delta",
    "enterprise",
    "members",
    "cohorts",
    "assessments",
    "branding",
    "features",
    "interviews",
    "developers",
    "billing",
  ];
  const [tab, setTab] = useState<WorkspaceTab>(
    tabParam && validTabs.includes(tabParam) ? tabParam : "overview"
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(
    createdParam === "1"
      ? "Organization workspace provisioned and active. Your starter assessment template, cohort, and sandbox API key are ready."
      : null
  );
  const [workspace, setWorkspace] = useState<WorkspaceResponse | null>(null);
  const [unauthenticated, setUnauthenticated] = useState(false);

  // Forms
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("STUDENT_CANDIDATE");
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [submittingInvite, setSubmittingInvite] = useState(false);

  const [brandDisplayName, setBrandDisplayName] = useState("");
  const [brandPrimary, setBrandPrimary] = useState("#D4AF37");
  const [brandSecondary, setBrandSecondary] = useState("#4F46E5");
  const [brandInterviewer, setBrandInterviewer] = useState("Elena Rostova");
  const [brandWelcomeMessage, setBrandWelcomeMessage] = useState("");
  const [brandLogoUrl, setBrandLogoUrl] = useState("");
  const [savingBrand, setSavingBrand] = useState(false);

  const [reqOrgName, setReqOrgName] = useState("");
  const [reqOrgType, setReqOrgType] = useState("UNIVERSITY_COLLEGE");
  const [reqTeamSize, setReqTeamSize] = useState("50-200 candidates / month");
  const [reqMessage, setReqMessage] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadWorkspace = useCallback(async (selectedOrgId?: string | null) => {
    setLoading(true);
    setErrorMsg(null);
    setUnauthenticated(false);
    try {
      const targetOrg = selectedOrgId ?? orgIdParam;
      const url = targetOrg
        ? `/api/org/workspace?orgId=${encodeURIComponent(targetOrg)}`
        : "/api/org/workspace";
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        setUnauthenticated(true);
        setWorkspace(null);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to load organisation workspace.");
        return;
      }
      setWorkspace(data);
      if (data.organization) {
        setBrandDisplayName(data.organization.displayName || data.organization.name);
        setBrandPrimary(data.organization.primaryColor || "#D4AF37");
        setBrandSecondary(data.organization.secondaryColor || "#4F46E5");
        setBrandInterviewer(data.organization.aiInterviewerName || "Elena Rostova");
        setBrandWelcomeMessage(data.organization.welcomeMessage || "");
        setBrandLogoUrl(data.organization.logoUrl || "");
      }
    } catch {
      setErrorMsg("Network error while loading organisation workspace.");
    } finally {
      setLoading(false);
    }
  }, [orgIdParam]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleAcceptInvite = async () => {
    if (!inviteTokenParam) return;
    setErrorMsg(null);
    setStatusBanner(null);
    const res = await fetch("/api/org/invitations/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: inviteTokenParam }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to accept invitation.");
      return;
    }
    setStatusBanner(`Joined ${data.organizationName} as ${ROLE_LABELS[data.orgRole] || data.orgRole}.`);
    await loadWorkspace(data.orgId);
  };

  const handleSwitchOrg = async (newOrgId: string) => {
    setErrorMsg(null);
    setStatusBanner(null);
    const res = await fetch("/api/org/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId: newOrgId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to switch active organisation.");
      return;
    }
    setStatusBanner("Active organisation context switched.");
    await loadWorkspace(newOrgId);
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace?.organization) return;
    setSubmittingInvite(true);
    setErrorMsg(null);
    setStatusBanner(null);
    setLastInviteUrl(null);
    try {
      const res = await fetch("/api/org/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: workspace.organization.id,
          email: inviteEmail,
          orgRole: inviteRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not create invitation.");
        return;
      }
      setLastInviteUrl(data.inviteUrl);
      setInviteEmail("");
      setStatusBanner(`Invitation created for ${data.invitation.email}.`);
      await loadWorkspace(workspace.organization.id);
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!workspace?.organization) return;
    const res = await fetch(
      `/api/org/invitations?orgId=${encodeURIComponent(workspace.organization.id)}&invitationId=${encodeURIComponent(invitationId)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to revoke invitation.");
      return;
    }
    setStatusBanner("Invitation revoked.");
    await loadWorkspace(workspace.organization.id);
  };

  const handleResendInvite = async (invitationId: string) => {
    if (!workspace?.organization) return;
    setErrorMsg(null);
    setStatusBanner(null);
    const res = await fetch("/api/org/invitations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId: workspace.organization.id, invitationId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to resend invitation.");
      return;
    }
    setStatusBanner("Invitation expiry extended (+72h) and resend counter updated.");
    await loadWorkspace(workspace.organization.id);
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace?.organization) return;
    setSavingBrand(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/org/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: workspace.organization.id,
          displayName: brandDisplayName,
          primaryColor: brandPrimary,
          secondaryColor: brandSecondary,
          aiInterviewerName: brandInterviewer,
          welcomeMessage: brandWelcomeMessage,
          logoUrl: brandLogoUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save organisation branding.");
        return;
      }
      setStatusBanner("Organisation branding saved and active.");
      await loadWorkspace(workspace.organization.id);
    } finally {
      setSavingBrand(false);
    }
  };

  const handleToggleFeature = async (featureKey: string) => {
    if (!workspace?.organization) return;
    const current = new Set(workspace.organization.enabledFeatures);
    if (current.has(featureKey)) {
      current.delete(featureKey);
    } else {
      current.add(featureKey);
    }
    const next = Array.from(current);
    if (next.length === 0) return;
    setErrorMsg(null);
    setStatusBanner(null);
    const res = await fetch("/api/org/features", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orgId: workspace.organization.id,
        enabledFeatures: next,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to update features.");
      return;
    }
    setStatusBanner("Organisation feature settings updated.");
    await loadWorkspace(workspace.organization.id);
  };

  const handleSubmitOrgRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReq(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/org/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: reqOrgName,
          organizationType: reqOrgType,
          teamSize: reqTeamSize,
          message: reqMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to submit organisation onboarding request.");
        return;
      }
      setStatusBanner(
        data.deduplicated
          ? "Your onboarding request is already in the Founder approval queue."
          : "Organisation onboarding request submitted for Founder approval."
      );
      setReqOrgName("");
      setReqMessage("");
    } finally {
      setSubmittingReq(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-[#06070d] text-white flex items-center justify-center px-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#FFE57F] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Loading your organisation workspace…</p>
        </div>
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="min-h-[75vh] bg-[#06070d] text-white flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-2xl border border-white/10 bg-[#0b0d17] p-8 text-center space-y-5">
          <Building2 className="w-10 h-10 text-[#FFE57F] mx-auto" />
          <h1 className="text-2xl font-bold tracking-tight">
            Sign in to access{" "}
            <span className="font-display-serif italic text-[#FFE57F] font-normal">
              Veyrai for Organisations
            </span>
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Manage cohorts, invite trainers and candidates, configure approved branding, and track scoped interview reports.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href={`/login?returnUrl=${encodeURIComponent(inviteTokenParam ? `/org?inviteToken=${inviteTokenParam}` : "/org")}`}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-white text-[#06070d] font-semibold text-sm hover:bg-[#FFE57F] transition"
            >
              Sign In <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/white-label"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-white/15 text-slate-200 text-sm hover:border-[#FFE57F]/50 transition"
            >
              Explore Veyrai Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const perms = new Set(workspace?.permissions ?? []);
  const org = workspace?.organization ?? null;
  const canViewMembers = perms.has("org:view_members") || perms.has("org:view_invitations");
  const canViewBranding = perms.has("org:view_branding");
  const canManageBranding = perms.has("org:manage_branding");
  const canViewFeatures = perms.has("org:view_features");
  const canManageFeatures = perms.has("org:manage_features");
  const canViewUsage = perms.has("org:view_usage") && Boolean(workspace?.usage);
  const canViewBilling = perms.has("org:view_billing");
  const isCandidateOnly = workspace?.orgRole === "STUDENT_CANDIDATE";

  return (
    <div className="min-h-screen bg-[#06070d] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#FFE57F]">
              <Building2 className="w-3.5 h-3.5" />
              <span>Veyrai for Organisations</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {org?.logoUrl && (
                <img
                  src={org.logoUrl}
                  alt={org.displayName}
                  className="w-9 h-9 rounded-lg object-contain bg-white/5 border border-white/10 p-1"
                />
              )}
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {org ? org.displayName : "Organisation Workspace"}
              </h1>
              {org && workspace?.orgRole && (
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#FFE57F]/15 text-[#FFE57F] border border-[#FFE57F]/30">
                  {ROLE_LABELS[workspace.orgRole] || workspace.orgRole}
                </span>
              )}
            </div>
            {org && (
              <p className="text-sm text-slate-400">
                {ORG_TYPE_LABELS[org.organizationType] || org.organizationType} · Plan: {org.plan} · Status: {org.status}
              </p>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
            {workspace && workspace.memberships.length > 1 && !isCandidateOnly && (
              <select
                aria-label="Switch active organisation"
                value={workspace.activeOrgId || ""}
                onChange={(e) => handleSwitchOrg(e.target.value)}
                className="min-h-[44px] max-w-[260px] px-3.5 rounded-xl bg-[#0b0d17] border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFE57F]"
              >
                {workspace.memberships.map((m) => (
                  <option key={m.orgId} value={m.orgId}>
                    {m.organizationName} ({ROLE_LABELS[m.orgRole] || m.orgRole})
                  </option>
                ))}
              </select>
            )}
            {workspace && workspace.memberships.length > 1 && isCandidateOnly && (
              <select
                aria-label="Switch active organisation"
                value={workspace.activeOrgId || ""}
                onChange={(e) => handleSwitchOrg(e.target.value)}
                className="min-h-[44px] max-w-[260px] px-3.5 rounded-xl bg-[#0b0d17] border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFE57F]"
              >
                {workspace.memberships.map((m) => (
                  <option key={m.orgId} value={m.orgId}>
                    {m.organizationName}
                  </option>
                ))}
              </select>
            )}
            {org && (
              <Link
                href={`/p/${org.slug}`}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition whitespace-nowrap shrink-0 shadow"
                style={{
                  background: `linear-gradient(135deg, ${org.primaryColor}, ${org.secondaryColor})`,
                  textShadow: "0 1px 2px rgba(0,0,0,0.4)",
                }}
              >
                <span>View My Platform</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
            <Link
              href="/dashboard"
              className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl border border-white/15 text-sm text-slate-200 hover:border-white/30 transition whitespace-nowrap shrink-0"
            >
              Individual Dashboard
            </Link>
          </div>
        </div>

        {/* Invitation token banner */}
        {inviteTokenParam && (
          <div className="rounded-2xl border border-[#FFE57F]/40 bg-[#FFE57F]/10 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#FFE57F]">
                Organisation Invitation Ready
              </p>
              <p className="text-xs text-slate-200">
                Accept this invitation to link your existing Veyrai account to the inviting organisation.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAcceptInvite}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-semibold text-sm hover:opacity-90 transition shrink-0"
            >
              Accept Invitation
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-rose-300" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusBanner && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />
            <span>{statusBanner}</span>
          </div>
        )}

        {/* No active organisation membership yet */}
        {!org && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#FFE57F]/30 bg-[#0b0d17] p-7 space-y-4">
              <Sparkles className="w-6 h-6 text-[#FFE57F]" />
              <h2 className="text-xl font-semibold">Launch Your Organization Immediately</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Your personal Veyrai account remains active for individual practice and scorecards. Create a self-service organization workspace right now to unlock your isolated branded portal, starter assessments, cohort onboarding, and Sandbox API keys with zero manual approval wait.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  href="/create-organization"
                  className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-sm hover:opacity-90 transition"
                >
                  <span>Create Organization</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/developers"
                  className="min-h-[44px] inline-flex items-center px-4 py-2.5 rounded-xl border border-white/15 text-sm text-white hover:border-[#FFE57F]/50 transition"
                >
                  Explore Developer Docs
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-7 space-y-4">
              <Building2 className="w-6 h-6 text-indigo-400" />
              <h2 className="text-lg font-semibold">Optional Enterprise Consultation</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Already invited to an institution or team? Open your invitation link to join automatically. Need custom volume licensing, dedicated SLAs, or high-concurrency live production keys? Our team is happy to help.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  href="/book-demo"
                  className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-xl border border-white/15 text-sm text-white hover:border-[#FFE57F]/50 transition"
                >
                  Talk to Our Team / Request Demo
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Active Organisation Dashboard */}
        {org && workspace && (
          <>
            {isCandidateOnly && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-center gap-2.5">
                <Lock className="w-4 h-4 shrink-0 text-[#FFE57F]" />
                <span>
                  Restricted Candidate View: Organisation admin, member management, branding, and billing controls are hidden for your role.
                </span>
              </div>
            )}

            {/* Navigation Tabs */}
            <nav
              aria-label="Organisation navigation"
              className="flex flex-wrap gap-2 border-b border-white/10 pb-4"
            >
              {(
                [
                  { id: "overview", label: "Overview", icon: Building2, visible: true },
                  { id: "delta", label: "DELTA Assessments", icon: Sparkles, visible: canViewFeatures },
                  { id: "enterprise", label: "White-Label, Domains & Governance", icon: Building2, visible: !isCandidateOnly },
                  { id: "assessments", label: "Assessment Studio", icon: Layers, visible: canViewFeatures },
                  { id: "cohorts", label: "Cohorts & CSV", icon: Users, visible: canViewMembers },
                  { id: "members", label: "Team & Invites", icon: Users, visible: canViewMembers },
                  { id: "branding", label: "Branding", icon: Palette, visible: canViewBranding },
                  { id: "features", label: "Features & Usage", icon: Sliders, visible: canViewFeatures },
                  { id: "interviews", label: "Results", icon: FileCheck2, visible: true },
                  { id: "developers", label: "Developers & API", icon: Code2, visible: canViewBranding },
                  { id: "billing", label: "Billing", icon: CreditCard, visible: canViewBilling },
                ] as const
              )
                .filter((item) => item.visible)
                .map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
                        active
                          ? "bg-[#FFE57F] text-[#06070d]"
                          : "bg-[#0b0d17] text-slate-300 border border-white/10 hover:border-white/25"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </nav>

            {/* OVERVIEW TAB */}
            {tab === "overview" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                    <p className="text-xs text-slate-400">Interviews</p>
                    <p className="text-2xl font-bold mt-1">
                      {workspace.metrics?.totalInterviews ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                    <p className="text-xs text-slate-400">Completed Reports</p>
                    <p className="text-2xl font-bold mt-1">
                      {workspace.metrics?.completedInterviews ?? 0}
                    </p>
                  </div>
                  {canViewMembers && (
                    <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                      <p className="text-xs text-slate-400">Active Members</p>
                      <p className="text-2xl font-bold mt-1">
                        {workspace.metrics?.totalMembers ?? 0}
                      </p>
                    </div>
                  )}
                  {canViewUsage && (
                    <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-5">
                      <p className="text-xs text-slate-400">Monthly Usage ({workspace.usage?.monthKey})</p>
                      <p className="text-2xl font-bold mt-1">
                        {workspace.usage?.interviewsCreated ?? 0} / {org.monthlyInterviewLimit}
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono uppercase tracking-wider text-[#FFE57F]">
                      {isCandidateOnly ? "Your Progress & Recommended Next Action" : "Quick Organisation Actions"}
                    </div>
                    <h2 className="text-lg font-semibold text-white">
                      {isCandidateOnly
                        ? workspace.interviews.length === 0
                          ? `Begin your first ${org.displayName} assessment with ${org.aiInterviewerName}`
                          : `You have completed ${workspace.metrics?.completedInterviews ?? 0} of ${workspace.metrics?.totalInterviews ?? 0} organisation sessions`
                        : `${org.displayName} Portal Live at /p/${org.slug}`}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {org.welcomeMessage ||
                        (isCandidateOnly
                          ? "Complete your scheduled sessions to generate evidence-backed feedback and PDF reports."
                          : "Manage invitations, branding, active modules, and candidate reports from one control centre.")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {org.enabledFeatures.includes("VOICE_INTERVIEWS") && (
                      <Link
                        href={`/interviews/new?orgId=${encodeURIComponent(org.id)}`}
                        className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider text-white shadow"
                        style={{
                          background: `linear-gradient(135deg, ${org.primaryColor}, ${org.secondaryColor})`,
                          textShadow: "0 1px 2px rgba(0,0,0,0.4)",
                        }}
                      >
                        <span>Start Assessment</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                    <Link
                      href={`/p/${org.slug}`}
                      className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl border border-white/15 text-xs font-mono text-slate-200 hover:border-[#FFE57F]"
                    >
                      /p/{org.slug}
                    </Link>
                  </div>
                </div>

                <OrgActivationWizardAndSuccess
                  organization={org}
                  metrics={workspace.metrics}
                  customerSuccess={workspace.customerSuccess}
                  invitationsCount={workspace.invitations.length}
                  canManageSetup={canManageBranding}
                  isCandidateOnly={isCandidateOnly}
                  onJumpTab={(nextTab) => setTab(nextTab)}
                  onRefresh={() => loadWorkspace(org.id)}
                />

                {workspace.interviews.length === 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-8 text-center space-y-3">
                    <FileCheck2 className="w-8 h-8 text-slate-400 mx-auto" />
                    <h2 className="text-lg font-semibold">No Organisation Interviews Yet</h2>
                    <p className="text-sm text-slate-400 max-w-md mx-auto">
                      This workspace is freshly provisioned with clean empty-state tracking. Zero synthetic candidate records exist.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* MEMBERS & INVITES TAB */}
            {tab === "members" && canViewMembers && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <div className="lg:col-span-3 space-y-4">
                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                    <h2 className="text-lg font-semibold">Organisation Members</h2>
                    {workspace.members.length === 0 ? (
                      <p className="text-sm text-slate-400">No members listed for your permission level.</p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {workspace.members.map((m) => (
                          <div
                            key={m.id}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-white">{m.name}</p>
                              <p className="text-xs text-slate-400">{m.email}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg text-xs bg-white/5 border border-white/10 text-slate-200">
                                {ROLE_LABELS[m.orgRole] || m.orgRole}
                              </span>
                              <span className="text-xs text-slate-400">{m.status}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                    <h2 className="text-lg font-semibold">Invitations</h2>
                    {workspace.invitations.length === 0 ? (
                      <p className="text-sm text-slate-400">No invitations sent yet.</p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {workspace.invitations.map((inv) => (
                          <div
                            key={inv.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-white">
                                {inv.email}
                                {inv.cohortGroup && (
                                  <span className="ml-2 px-2 py-0.5 rounded bg-white/5 text-[11px] font-mono text-slate-300">
                                    {inv.cohortGroup}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-400">
                                {ROLE_LABELS[inv.orgRole] || inv.orgRole} · Status: {inv.status}
                                {typeof inv.resentCount === "number" && inv.resentCount > 0
                                  ? ` · Resent ×${inv.resentCount}`
                                  : ""}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {(inv.status === "PENDING" || inv.status === "EXPIRED") &&
                                (perms.has("org:manage_invitations") || perms.has("org:invite_candidates")) && (
                                  <button
                                    type="button"
                                    onClick={() => handleResendInvite(inv.id)}
                                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-white/20 text-xs text-slate-200 hover:border-[#FFE57F] cursor-pointer"
                                  >
                                    Resend
                                  </button>
                                )}
                              {inv.status === "PENDING" && perms.has("org:manage_invitations") && (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeInvite(inv.id)}
                                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-rose-500/30 text-xs text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" /> Revoke
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-2 space-y-6 h-fit">
                  <form
                    onSubmit={handleSendInvite}
                    className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4"
                  >
                  <div className="flex items-center gap-2 text-[#FFE57F]">
                    <Mail className="w-4 h-4" />
                    <h2 className="text-base font-semibold text-white">Invite Member</h2>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">Email Address</label>
                    <input
                      required
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="member@institution.edu"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">Role</label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white"
                    >
                      <option value="STUDENT_CANDIDATE">Candidate / Student</option>
                      {perms.has("org:manage_invitations") && (
                        <>
                          <option value="TRAINER_RECRUITER">Trainer / Recruiter</option>
                          <option value="ORG_ADMIN">Organisation Admin</option>
                          {workspace.orgRole === "ORG_OWNER" && (
                            <option value="ORG_OWNER">Organisation Owner</option>
                          )}
                        </>
                      )}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={submittingInvite}
                    className="w-full min-h-[44px] rounded-xl bg-white text-[#06070d] font-semibold text-sm hover:bg-[#FFE57F] transition"
                  >
                    {submittingInvite ? "Sending Link…" : "Invite Member"}
                  </button>

                  {lastInviteUrl && (
                    <div className="rounded-xl border border-white/15 bg-[#06070d] p-3 space-y-2">
                      <p className="text-xs text-[#FFE57F] font-medium">Copy Single-Use Invite Link</p>
                      <p className="text-xs text-slate-300 break-all">{lastInviteUrl}</p>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(lastInviteUrl)}
                        className="inline-flex items-center gap-1.5 text-xs text-white underline"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy URL
                      </button>
                    </div>
                  )}
                </form>

                  <BulkInviteCsvPanel
                    orgId={org.id}
                    canManageAllRoles={perms.has("org:manage_invitations")}
                    onCompleted={() => loadWorkspace(org.id)}
                  />
                </div>
              </div>
            )}

            {/* BRANDING TAB */}
            {tab === "branding" && canViewBranding && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleSaveBranding}
                  className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold">Your Brand</h2>
                    <span className="px-2.5 py-1 rounded-full text-xs bg-white/5 border border-white/10 text-slate-300">
                      {org.enabledFeatures.includes("CUSTOM_BRANDING")
                        ? "Active Feature"
                        : "Plan Locked"}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">Display Name</label>
                    <input
                      value={brandDisplayName}
                      onChange={(e) => setBrandDisplayName(e.target.value)}
                      disabled={!canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white disabled:opacity-50"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1.5">Primary Accent Hex</label>
                      <input
                        value={brandPrimary}
                        onChange={(e) => setBrandPrimary(e.target.value)}
                        disabled={!canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1.5">Secondary Accent Hex</label>
                      <input
                        value={brandSecondary}
                        onChange={(e) => setBrandSecondary(e.target.value)}
                        disabled={!canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white disabled:opacity-50"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">AI Interviewer Name</label>
                    <input
                      value={brandInterviewer}
                      onChange={(e) => setBrandInterviewer(e.target.value)}
                      disabled={!canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">Portal Welcome Message (shown at /p/{org.slug})</label>
                    <input
                      maxLength={280}
                      value={brandWelcomeMessage}
                      onChange={(e) => setBrandWelcomeMessage(e.target.value)}
                      placeholder="Welcome candidates with a tailored introduction..."
                      disabled={!canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      Raster Logo URL (PNG, JPG, WebP — SVG blocked for XSS safety)
                    </label>
                    <input
                      value={brandLogoUrl}
                      onChange={(e) => setBrandLogoUrl(e.target.value)}
                      placeholder="https://.../logo.png"
                      disabled={!canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#06070d] border border-white/15 text-sm text-white disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingBrand || !canManageBranding || !org.enabledFeatures.includes("CUSTOM_BRANDING")}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#06070d] font-semibold text-sm hover:bg-[#FFE57F] transition disabled:opacity-40"
                  >
                    {savingBrand ? "Saving…" : "Save Active Branding"}
                  </button>
                </form>

                <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                    Live Candidate Header Preview
                  </p>
                  <div
                    className="rounded-xl border border-white/15 p-5 space-y-3"
                    style={{ background: "#06070d" }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs text-[#06070d]"
                          style={{ backgroundColor: brandPrimary || "#D4AF37" }}
                        >
                          {(brandDisplayName || org.name).slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {brandDisplayName || org.name}
                          </p>
                          <p className="text-xs text-slate-400">
                            Lead AI Interviewer: {brandInterviewer || "Elena Rostova"}
                          </p>
                        </div>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-md text-xs font-medium text-white"
                        style={{ backgroundColor: brandSecondary || "#4F46E5" }}
                      >
                        Verified Portal
                      </span>
                    </div>
                    {brandWelcomeMessage && (
                      <p className="text-xs text-slate-300 border-t border-white/10 pt-2.5">
                        {brandWelcomeMessage}
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Notice: Any edits here remain preview-only until saved and persisted to your organisation record.
                  </p>
                </div>
              </div>
            )}

            {/* FEATURES & QUOTAS TAB */}
            {tab === "features" && canViewFeatures && (
              <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-5">
                <div>
                  <h2 className="text-lg font-semibold">Features &amp; Usage</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Disabled tools cannot be started. Your monthly usage limit is managed by the Veyrai team.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.entries(FEATURE_META).map(([key, meta]) => {
                    const enabled = org.enabledFeatures.includes(key);
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-white/10 bg-[#06070d] p-4 flex items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-sm font-medium text-white">{meta.label}</p>
                          <p className="text-xs text-slate-400 mt-0.5">{meta.summary}</p>
                        </div>
                        {canManageFeatures ? (
                          <button
                            type="button"
                            onClick={() => handleToggleFeature(key)}
                            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold shrink-0 transition ${
                              enabled
                                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/40"
                                : "bg-white/5 text-slate-300 border border-white/15"
                            }`}
                          >
                            {enabled ? "Enabled" : "Restricted"}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-300 shrink-0">
                            {enabled ? "Enabled" : "Restricted"}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {org.enabledFeatures.includes("RESUME_INTELLIGENCE") && (
                  <div className="rounded-xl border border-[#FFE57F]/25 bg-[#06070d] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[#FFE57F]">
                        Cohort Resume Intelligence &amp; Partner API Ready
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Organization members can benchmark resumes via /resume-intelligence, and admins can pull scoped cohort metrics at /api/org/resume-analytics or manage Partner keys at /api/org/partner-keys.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* INTERVIEWS & REPORTS TAB */}
            {tab === "interviews" && (
              <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
                <h2 className="text-lg font-semibold">Interviews</h2>
                {workspace.interviews.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No interviews recorded under this organisation yet.
                  </p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {workspace.interviews.map((iv) => (
                      <div
                        key={iv.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-white">{iv.title}</p>
                          <p className="text-xs text-slate-400">
                            {iv.candidateName || "Candidate"} · {iv.role} · {iv.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          {typeof iv.overallScore === "number" && (
                            <span className="text-xs font-semibold text-[#FFE57F]">
                              {Math.round(iv.overallScore)}/100
                            </span>
                          )}
                          <Link
                            href={`/interviews/${iv.id}/report`}
                            className="min-h-[40px] inline-flex items-center px-3.5 rounded-lg border border-white/15 text-xs text-white hover:border-[#FFE57F]"
                          >
                            View Report
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ENTERPRISE WHITE-LABEL, DOMAINS, ANALYTICS & PROCTORING TAB */}
            {tab === "enterprise" && !isCandidateOnly && (
              <OrgEnterpriseGovernanceTab
                orgId={org.id}
                orgSlug={org.slug}
                orgName={org.displayName}
                canManageBranding={canManageBranding}
                canManageDomains={canManageBranding}
                canManageByok={canManageBranding}
                canReviewProctoring={
                  workspace.orgRole === "ORG_OWNER" ||
                  workspace.orgRole === "ORG_ADMIN" ||
                  workspace.orgRole === "PLACEMENT_OFFICER" ||
                  workspace.orgRole === "TRAINER_RECRUITER"
                }
                canViewAnalytics={!isCandidateOnly}
                canExportReports={
                  workspace.orgRole === "ORG_OWNER" ||
                  workspace.orgRole === "ORG_ADMIN" ||
                  workspace.orgRole === "PLACEMENT_OFFICER"
                }
              />
            )}

            {/* BILLING TAB */}
            {tab === "billing" && canViewBilling && (
              <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-5">
                <div>
                  <h2 className="text-lg font-semibold">Commercial Billing Agreements</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Razorpay INR billing, Manual Founder Agreements, and Global Payment Provider slot readiness.
                  </p>
                </div>
                {workspace.billingAgreements.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No active commercial agreement attached yet (Manual Founder provisioning applies).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {workspace.billingAgreements.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-xl border border-white/10 bg-[#06070d] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {b.provider} · {b.billingMode}
                          </p>
                          <p className="text-xs text-slate-400">
                            Currency: {b.currency} · {b.notes || "Standard commercial agreement"}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-200 border border-emerald-500/30 w-fit">
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <PaymentMethodsVisibilitySection compact />

                {resolveFeatureControls({
                  hostname: typeof window !== "undefined" ? window.location.hostname : "",
                }).dodoSandboxPreview && (
                  <GlobalMonetisationPreviewSection orgId={workspace.organization?.id ?? null} compact />
                )}
              </div>
            )}

            {/* PARTNER STUDIO SUB-TABS: ASSESSMENTS, COHORTS/CSV, DEVELOPERS & WEBHOOKS */}
            {(tab === "assessments" || tab === "cohorts" || tab === "developers") && workspace.organization && (
              <OrgPartnerStudioTabs
                orgId={workspace.organization.id}
                orgSlug={workspace.organization.slug}
                orgName={workspace.organization.displayName || workspace.organization.name}
                activeSubTab={tab}
              />
            )}

            {/* DELTA ADAPTIVE VERIFICATION & INSTITUTIONAL SKILL INTELLIGENCE */}
            {tab === "delta" && workspace.organization && (
              <OrgDeltaWorkspaceTab
                orgId={workspace.organization.id}
                orgName={workspace.organization.displayName || workspace.organization.name}
                orgType={workspace.organization.organizationType}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
