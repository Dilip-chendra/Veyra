"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Copy,
  FileCode2,
  KeyRound,
  Layers,
  Mail,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  BUILT_IN_PARTNER_TEMPLATES,
  PARTNER_COMMERCIAL_MODELS,
  PARTNER_WIZARD_STEPS,
  computeIllustrativePartnerEconomics,
  type CommercialModelCode,
} from "@/lib/partner/partnerBlueprints";
import { FounderEnterpriseControlSection } from "./FounderEnterpriseControlSection";

export function FounderPartnerStudioClient() {
  const [section, setSection] = useState<"portfolio" | "wizard" | "templates" | "calculator" | "emails" | "free_plan">("portfolio");
  const [loading, setLoading] = useState(true);
  const [freePlanEdit, setFreePlanEdit] = useState<any>(null);
  const [savingFreePlan, setSavingFreePlan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  // 10-step Partner Wizard State
  const [wizardStep, setWizardStep] = useState(1);
  const [wizOrgName, setWizOrgName] = useState("");
  const [wizSlug, setWizSlug] = useState("");
  const [wizTemplateKey, setWizTemplateKey] = useState("UNIVERSITY_PLACEMENT");
  const [wizOrgType, setWizOrgType] = useState("UNIVERSITY_COLLEGE");
  const [wizPartnerTier, setWizPartnerTier] = useState("UNIVERSITY_CAMPUS");
  const [wizDisplayName, setWizDisplayName] = useState("");
  const [wizLogoUrl, setWizLogoUrl] = useState("");
  const [wizPrimary, setWizPrimary] = useState("#D4AF37");
  const [wizSecondary, setWizSecondary] = useState("#FFE57F");
  const [wizCustomDomain, setWizCustomDomain] = useState("");
  const [wizInterviewer, setWizInterviewer] = useState("Elena Rostova");
  const [wizWelcome, setWizWelcome] = useState("");
  const [wizFeatures, setWizFeatures] = useState<string[]>([
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
    "RESUME_INTELLIGENCE",
  ]);
  const [wizAssessTitle, setWizAssessTitle] = useState("Campus Software Engineer Placement Round");
  const [wizAssessRole, setWizAssessRole] = useState("Software Development Engineer");
  const [wizAssessDuration, setWizAssessDuration] = useState(30);
  const [wizAssessPassing, setWizAssessPassing] = useState(65);
  const [wizCohortName, setWizCohortName] = useState("2026 Placement Batch");
  const [wizOwnerName, setWizOwnerName] = useState("");
  const [wizOwnerEmail, setWizOwnerEmail] = useState("");
  const [wizCommercialModel, setWizCommercialModel] = useState<CommercialModelCode>("MODEL_C_SEAT_SUBSCRIPTION");
  const [wizPlan, setWizPlan] = useState("PRO");
  const [wizMonthlyLimit, setWizMonthlyLimit] = useState(300);
  const [wizPilotDays, setWizPilotDays] = useState(14);
  const [wizRetentionDays, setWizRetentionDays] = useState(365);
  const [wizIssueSandbox, setWizIssueSandbox] = useState(true);
  const [wizBusy, setWizBusy] = useState(false);
  const [provisionResult, setProvisionResult] = useState<any>(null);

  // Illustrative Calculator State
  const [calcModel, setCalcModel] = useState<CommercialModelCode>("MODEL_C_SEAT_SUBSCRIPTION");
  const [calcVolume, setCalcVolume] = useState(250);
  const [calcDuration, setCalcDuration] = useState(30);
  const [calcCurrency, setCalcCurrency] = useState<"INR" | "USD">("INR");

  // Email Draft Generator State
  const [draftOrgId, setDraftOrgId] = useState("");
  const [draftType, setDraftType] = useState<"ONBOARDING_WELCOME" | "PILOT_MIDPOINT_REVIEW" | "API_INTEGRATION_KICKOFF">("ONBOARDING_WELCOME");
  const [draftPartnerName, setDraftPartnerName] = useState("");
  const [draftSlug, setDraftSlug] = useState("");
  const [draftContact, setDraftContact] = useState("");
  const [draftSaved, setDraftSaved] = useState<any>(null);

  // Template Clone State
  const [cloneBaseKey, setCloneBaseKey] = useState("UNIVERSITY_PLACEMENT");
  const [cloneName, setCloneName] = useState("");
  const [cloneDesc, setCloneDesc] = useState("");

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/partner-studio", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Founder access required.");
        return;
      }
      setData(json);
      if (json.freePlanConfig) setFreePlanEdit(json.freePlanConfig);
    } catch {
      setErrorMsg("Unable to load Partner Studio overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  const applyBlueprint = (key: string) => {
    setWizTemplateKey(key);
    const bp = BUILT_IN_PARTNER_TEMPLATES.find((t) => t.key === key);
    if (!bp) return;
    setWizOrgType(bp.organizationType);
    setWizPartnerTier(bp.partnerTier);
    setWizPrimary(bp.primaryColor);
    setWizSecondary(bp.secondaryColor);
    setWizInterviewer(bp.aiInterviewerName);
    setWizWelcome(bp.welcomeMessage);
    setWizFeatures(bp.enabledFeatures);
    setWizCommercialModel(bp.commercialModel);
    setWizPlan(bp.defaultPlan);
    setWizMonthlyLimit(bp.monthlyInterviewLimit);
    setWizRetentionDays(bp.privacyRetentionDays);
    setWizAssessTitle(bp.defaultAssessment.title);
    setWizAssessRole(bp.defaultAssessment.roleTitle);
    setWizAssessDuration(bp.defaultAssessment.durationMinutes);
    setWizAssessPassing(bp.defaultAssessment.passingThreshold);
    setWizCohortName(bp.defaultCohortName);
  };

  const submitWizardProvision = async (previewOnly = false) => {
    setWizBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/partner-studio/provision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewOnly,
          organizationName: wizOrgName,
          slug: wizSlug,
          templateKey: wizTemplateKey,
          organizationType: wizOrgType,
          partnerTier: wizPartnerTier,
          displayName: wizDisplayName || wizOrgName,
          logoUrl: wizLogoUrl || null,
          primaryColor: wizPrimary,
          secondaryColor: wizSecondary,
          customDomain: wizCustomDomain || null,
          aiInterviewerName: wizInterviewer,
          welcomeMessage: wizWelcome,
          enabledFeatures: wizFeatures,
          commercialModel: wizCommercialModel,
          plan: wizPlan,
          monthlyInterviewLimit: wizMonthlyLimit,
          pilotDays: wizPilotDays,
          privacyRetentionDays: wizRetentionDays,
          ownerName: wizOwnerName,
          ownerEmail: wizOwnerEmail,
          initialCohortName: wizCohortName,
          issueSandboxKey: wizIssueSandbox,
          defaultAssessment: {
            title: wizAssessTitle,
            roleTitle: wizAssessRole,
            durationMinutes: wizAssessDuration,
            passingThreshold: wizAssessPassing,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Provisioning failed.");
        return;
      }
      setProvisionResult(json);
      setStatusMsg(
        previewOnly
          ? `Dry-run validated: portal slug "${json.resolvedSlug}" is ${json.slugAvailable ? "available" : "in use (auto-suffixed)"}.`
          : `Provisioned partner portal ${json.organization?.displayName} at /p/${json.organization?.slug}`
      );
      if (!previewOnly) await loadStudio();
    } finally {
      setWizBusy(false);
    }
  };

  const updateLifecycle = async (orgId: string, patch: Record<string, any>) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/admin/partner-studio/lifecycle", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId, ...patch }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Lifecycle update failed.");
      return;
    }
    setStatusMsg(`Updated ${json.organization?.slug} -> ${json.organization?.status} (${json.organization?.pilotStatus})`);
    await loadStudio();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneName.trim()) return;
    setErrorMsg(null);
    const res = await fetch("/api/admin/partner-studio/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: cloneName,
        description: cloneDesc || "Custom cloned Partner Studio blueprint",
        cloneFromKey: cloneBaseKey,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Failed to save template.");
      return;
    }
    setStatusMsg(`Saved template "${json.key}" (v${json.version})`);
    setCloneName("");
    setCloneDesc("");
    await loadStudio();
  };

  const handleCreateEmailDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/admin/partner-studio/email-drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orgId: draftOrgId || undefined,
        templateKey: draftType,
        partnerName: draftPartnerName || "Partner Organization",
        contactName: draftContact || undefined,
        portalSlug: draftSlug || "your-org",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Failed to generate email draft.");
      return;
    }
    setDraftSaved(json.draft);
    setStatusMsg("Saved editable email draft (copy/review before sending externally).");
    await loadStudio();
  };

  const economics = computeIllustrativePartnerEconomics({
    monthlyAssessments: calcVolume,
    avgDurationMinutes: calcDuration,
    commercialModel: calcModel,
    currency: calcCurrency,
  });

  return (
    <div className="min-h-screen bg-[#06070d] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <Link href="/admin" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-2">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Founder Hub
            </Link>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white flex items-center gap-2.5">
              <Sparkles className="w-6 h-6 text-[#FFE57F]" />
              Veyrai Partner Studio
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Multi-tenant partner provisioning, 10-step white-label launcher, commercial models A–G, and Cartesia-first governance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/developers"
              className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#FFE57F]" /> Developer Portal &amp; OpenAPI
            </Link>
            <Link
              href="/admin/organisations"
              className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
            >
              <Building2 className="w-3.5 h-3.5" /> Org Requests &amp; CRM
            </Link>
            <button
              onClick={loadStudio}
              className="px-3.5 py-2 rounded-xl border border-[#FFE57F]/30 bg-[#FFE57F]/10 hover:bg-[#FFE57F]/20 text-xs font-medium text-[#FFE57F] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "portfolio", label: "Partner Portfolio & Kill-Switch", icon: Building2 },
            { id: "free_plan", label: "Free Plan & Security", icon: KeyRound },
            { id: "wizard", label: "10-Step Partner Wizard", icon: Sparkles },
            { id: "templates", label: "6 Config Templates", icon: Layers },
            { id: "calculator", label: "Commercial Simulator (Models A–G)", icon: Calculator },
            { id: "emails", label: "CRM Email Drafts", icon: Mail },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSection(tab.id as any)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition ${
                  active
                    ? "bg-[#FFE57F] text-slate-950 border-[#FFE57F]"
                    : "bg-[#0b0d17] text-slate-300 border-white/10 hover:border-white/25"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" /> {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
          </div>
        )}

        {/* PORTFOLIO & LIFECYCLE */}
        {section === "portfolio" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl border border-white/10 bg-[#0b0d17]">
                <p className="text-xs text-slate-400">Provisioned Partners</p>
                <p className="text-2xl font-semibold mt-1">{data?.organizations?.length ?? "—"}</p>
              </div>
              <div className="p-4 rounded-2xl border border-white/10 bg-[#0b0d17]">
                <p className="text-xs text-slate-400">Active Portals</p>
                <p className="text-2xl font-semibold mt-1 text-emerald-400">
                  {data?.organizations?.filter((o: any) => o.status === "ACTIVE").length ?? "—"}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-white/10 bg-[#0b0d17]">
                <p className="text-xs text-slate-400">Pending Applications</p>
                <p className="text-2xl font-semibold mt-1 text-[#FFE57F]">
                  {data?.requests?.filter((r: any) => r.status === "PENDING").length ?? "—"}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-white/10 bg-[#0b0d17]">
                <p className="text-xs text-slate-400">AI Governance Mode</p>
                <p className="text-sm font-mono mt-2 text-emerald-300">
                  {data?.aiPolicy?.cartesiaOnlyMode ? "CARTESIA_FIRST_STRICT" : "CUSTOM_ROUTER"}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b0d17] overflow-hidden">
              <div className="p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">Tenant Organizations &amp; Instant Kill Switch</h2>
                  <p className="text-xs text-slate-400">Suspending an organization immediately blocks portal launches, Partner REST API keys, and Cartesia tokens across Workers.</p>
                </div>
                <button
                  onClick={() => setSection("wizard")}
                  className="px-3.5 py-2 rounded-xl bg-[#FFE57F] text-slate-950 text-xs font-semibold"
                >
                  + Launch 10-Step Wizard
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Partner / Portal</th>
                      <th className="px-4 py-3">Model &amp; Pilot</th>
                      <th className="px-4 py-3">Usage ({data?.monthKey || "Month"})</th>
                      <th className="px-4 py-3">Studio Assets</th>
                      <th className="px-4 py-3">Lifecycle Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {(data?.organizations || []).map((org: any) => (
                      <tr key={org.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white flex items-center gap-1.5 flex-wrap">
                            {org.displayName || org.name}
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                              org.onboardingSource === "SELF_SERVICE" ? "bg-indigo-500/20 text-indigo-300" : "bg-white/10 text-slate-300"
                            }`}>
                              {org.onboardingSource === "SELF_SERVICE" ? "SELF-SERVICE" : "FOUNDER"}
                            </span>
                          </div>
                          <div className="text-slate-400 font-mono text-[11px]">/p/{org.slug} · {org.organizationType}</div>
                          {org.country && <div className="text-[10px] text-slate-500">{org.country}{org.expectedLearners ? ` · ${org.expectedLearners}` : ""}</div>}
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            org.status === "ACTIVE" ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                          }`}>
                            {org.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          <div>{org.commercialModel || org.plan}</div>
                          <div className="text-[11px] text-slate-400">Pilot: {org.pilotStatus || "NONE"}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300 font-mono">
                          {org.monthInterviewsCreated || 0} / {org.monthlyInterviewLimit} ivw
                          <div className="text-[11px] text-slate-500">{org.monthVoiceSeconds || 0}s Cartesia · ${Number(org.aiEstimatedCostUsd || 0).toFixed(2)} AI est</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {org.assessmentCount || 0} assessments · {org.cohortCount || 0} cohorts · {org.activeKeysCount || 0} keys
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {org.status === "ACTIVE" ? (
                              <button
                                onClick={() => updateLifecycle(org.id, { status: "SUSPENDED", lifecycleReason: "Founder manual pause" })}
                                className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 inline-flex items-center gap-1"
                              >
                                <PauseCircle className="w-3.5 h-3.5" /> Suspend
                              </button>
                            ) : (
                              <button
                                onClick={() => updateLifecycle(org.id, { status: "ACTIVE", lifecycleReason: "Founder reactivated" })}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 inline-flex items-center gap-1"
                              >
                                <PlayCircle className="w-3.5 h-3.5" /> Activate
                              </button>
                            )}
                            {org.pilotStatus === "PILOT_ACTIVE" && (
                              <button
                                onClick={() => updateLifecycle(org.id, { pilotStatus: "PILOT_CONVERTED" })}
                                className="px-2.5 py-1 rounded-lg bg-[#FFE57F]/15 hover:bg-[#FFE57F]/25 text-[#FFE57F]"
                              >
                                Convert Paid
                              </button>
                            )}
                              <Link
                                href={`/p/${org.slug}`}
                                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200"
                              >
                                View Portal
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <FounderEnterpriseControlSection
                organizations={data?.organizations || []}
                onRefresh={loadStudio}
              />
            </div>
          )}

        {/* FREE PLAN LIMITS & SECURITY EVENTS */}
        {section === "free_plan" && freePlanEdit && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingFreePlan(true);
                setErrorMsg(null);
                setStatusMsg(null);
                try {
                  const res = await fetch("/api/admin/partner-studio/free-plan", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(freePlanEdit),
                  });
                  const json = await res.json();
                  if (!res.ok) {
                    setErrorMsg(json.error || "Failed to update Free Plan limits.");
                    return;
                  }
                  setFreePlanEdit(json.freePlanConfig);
                  setStatusMsg("Self-Service Free Plan limits saved and enforced immediately across new signups & starter workspaces.");
                  await loadStudio();
                } finally {
                  setSavingFreePlan(false);
                }
              }}
              className="lg:col-span-6 p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-[#FFE57F]">Central Free Starter Plan Limits</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Adjust self-service onboarding allowances without a code change or redeploy.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Plan Display Name</label>
                  <input value={freePlanEdit.planName || ""} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, planName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Monthly Interviews Limit</label>
                  <input type="number" value={freePlanEdit.monthlyInterviewLimit} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, monthlyInterviewLimit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Sandbox API Calls / Month</label>
                  <input type="number" value={freePlanEdit.apiKeyMonthlyQuota} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, apiKeyMonthlyQuota: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Free Window (Days)</label>
                  <input type="number" value={freePlanEdit.freeAccessDays} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, freeAccessDays: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Cohorts / Org</label>
                  <input type="number" value={freePlanEdit.maxCohorts} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, maxCohorts: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Assessment Templates</label>
                  <input type="number" value={freePlanEdit.maxAssessmentTemplates} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, maxAssessmentTemplates: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Active Webhooks</label>
                  <input type="number" value={freePlanEdit.maxWebhooks} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, maxWebhooks: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Reg Rate Limit / User / Hr</label>
                  <input type="number" value={freePlanEdit.registrationRateLimitPerHour} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, registrationRateLimitPerHour: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
              </div>
              <button type="submit" disabled={savingFreePlan} className="px-5 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs disabled:opacity-50">
                {savingFreePlan ? "Saving…" : "Save Central Free Plan Limits"}
              </button>
            </form>

            <div className="lg:col-span-6 p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-3">
              <h2 className="text-base font-semibold">Recent Onboarding &amp; Security Events</h2>
              <p className="text-xs text-slate-400">Live audit stream of self-registered organizations, quota changes, and suspensions.</p>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {(data?.securityEvents || []).map((ev: any) => (
                  <div key={ev.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#FFE57F]">{ev.action}</span>
                      <span className="text-[10px] text-slate-500">{ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ""}</span>
                    </div>
                    <p className="text-slate-300">{ev.details}</p>
                  </div>
                ))}
                {(!data?.securityEvents || data.securityEvents.length === 0) && (
                  <p className="text-xs text-slate-400">No partner security events recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 10-STEP GRAPHIC WIZARD */}
        {section === "wizard" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#0b0d17] p-4 space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-[#FFE57F] mb-3">10-Step Creation Workflow</p>
              {PARTNER_WIZARD_STEPS.map((s) => (
                <button
                  key={s.step}
                  onClick={() => setWizardStep(s.step)}
                  className={`w-full text-left p-2.5 rounded-xl border transition flex items-start gap-2.5 ${
                    wizardStep === s.step
                      ? "border-[#FFE57F] bg-[#FFE57F]/10"
                      : "border-white/5 hover:border-white/20"
                  }`}
                >
                  <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    wizardStep === s.step ? "bg-[#FFE57F] text-slate-950" : "bg-white/10 text-slate-300"
                  }`}>
                    {s.step}
                  </span>
                  <div>
                    <div className="text-xs font-medium text-white">{s.title}</div>
                    <div className="text-[11px] text-slate-400">{s.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <span className="text-xs font-mono text-[#FFE57F]">STEP {wizardStep} OF 10</span>
                  <h2 className="text-lg font-semibold mt-0.5">{PARTNER_WIZARD_STEPS[wizardStep - 1]?.title}</h2>
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={wizardStep <= 1}
                    onClick={() => setWizardStep((w) => Math.max(1, w - 1))}
                    className="px-3 py-1.5 rounded-lg border border-white/15 text-xs disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    disabled={wizardStep >= 10}
                    onClick={() => setWizardStep((w) => Math.min(10, w + 1))}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {wizardStep === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Organization Legal / Display Name *</label>
                    <input value={wizOrgName} onChange={(e) => setWizOrgName(e.target.value)} placeholder="e.g. Apex Tech University" className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Portal URL Slug</label>
                    <input value={wizSlug} onChange={(e) => setWizSlug(e.target.value)} placeholder="apex-tech (auto-slugified)" className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Organization Category</label>
                    <select value={wizOrgType} onChange={(e) => setWizOrgType(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm">
                      <option value="UNIVERSITY_COLLEGE">University / College</option>
                      <option value="TRAINING_INSTITUTE">Training Academy / Bootcamp</option>
                      <option value="RECRUITMENT_AGENCY">Recruitment / Staffing Agency</option>
                      <option value="BUSINESS_COMPANY">Enterprise Engineering</option>
                      <option value="RESELLER_PARTNER">API / White-Label Reseller</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Partner Tier</label>
                    <input value={wizPartnerTier} onChange={(e) => setWizPartnerTier(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Portal Display Heading</label>
                    <input value={wizDisplayName} onChange={(e) => setWizDisplayName(e.target.value)} placeholder={wizOrgName || "Branded Portal Title"} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">HTTPS Logo URL (Optional, No SVGs)</label>
                    <input value={wizLogoUrl} onChange={(e) => setWizLogoUrl(e.target.value)} placeholder="https://example.com/logo.png" className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Primary Accent Hex</label>
                    <input type="text" value={wizPrimary} onChange={(e) => setWizPrimary(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Secondary Accent Hex</label>
                    <input type="text" value={wizSecondary} onChange={(e) => setWizSecondary(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm font-mono" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">Custom Hostname (Optional)</label>
                    <input value={wizCustomDomain} onChange={(e) => setWizCustomDomain(e.target.value)} placeholder="interviews.partnerdomain.com" className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm font-mono" />
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BUILT_IN_PARTNER_TEMPLATES.map((tpl) => (
                    <button
                      type="button"
                      key={tpl.key}
                      onClick={() => applyBlueprint(tpl.key)}
                      className={`p-4 rounded-xl border text-left transition ${
                        wizTemplateKey === tpl.key ? "border-[#FFE57F] bg-[#FFE57F]/10" : "border-white/10 bg-[#06070d]"
                      }`}
                    >
                      <div className="text-xs font-mono text-[#FFE57F]">{tpl.category}</div>
                      <div className="font-semibold text-sm mt-1">{tpl.name}</div>
                      <p className="text-xs text-slate-400 mt-1">{tpl.description}</p>
                    </button>
                  ))}
                </div>
              )}

              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Cartesia AI Interviewer Persona</label>
                    <select value={wizInterviewer} onChange={(e) => setWizInterviewer(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm">
                      <option value="Elena Rostova">Elena Rostova (Warm Technical Lead Voice)</option>
                      <option value="Marcus Vance">Marcus Vance (Principal Architect Voice)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Portal Welcome Greeting</label>
                    <textarea rows={3} value={wizWelcome} onChange={(e) => setWizWelcome(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                </div>
              )}

              {wizardStep === 5 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {["VOICE_INTERVIEWS", "LIVE_CODING", "SYSTEM_DESIGN", "SCORE_REPORTS", "RESUME_INTELLIGENCE"].map((feat) => {
                    const checked = wizFeatures.includes(feat);
                    return (
                      <label key={feat} className={`p-3.5 rounded-xl border flex items-center gap-3 cursor-pointer ${checked ? "border-[#FFE57F] bg-[#FFE57F]/10" : "border-white/10 bg-[#06070d]"}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setWizFeatures((prev) => e.target.checked ? [...prev, feat] : prev.filter((x) => x !== feat))}
                        />
                        <span className="text-sm font-medium">{feat}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {wizardStep === 6 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Starter Assessment Title</label>
                    <input value={wizAssessTitle} onChange={(e) => setWizAssessTitle(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Target Role Title</label>
                    <input value={wizAssessRole} onChange={(e) => setWizAssessRole(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Duration (Minutes)</label>
                    <input type="number" value={wizAssessDuration} onChange={(e) => setWizAssessDuration(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Passing Score Threshold (%)</label>
                    <input type="number" value={wizAssessPassing} onChange={(e) => setWizAssessPassing(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                </div>
              )}

              {wizardStep === 7 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">Initial Cohort Batch Name</label>
                    <input value={wizCohortName} onChange={(e) => setWizCohortName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Partner Primary Admin Name</label>
                    <input value={wizOwnerName} onChange={(e) => setWizOwnerName(e.target.value)} placeholder="Dr. Ananya Rao" className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Partner Admin Email (Auto-Grant or Invite)</label>
                    <input type="email" value={wizOwnerEmail} onChange={(e) => setWizOwnerEmail(e.target.value)} placeholder="dean@university.example" className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                </div>
              )}

              {wizardStep === 8 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Commercial Model (A–G)</label>
                    <select value={wizCommercialModel} onChange={(e) => setWizCommercialModel(e.target.value as CommercialModelCode)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm">
                      {PARTNER_COMMERCIAL_MODELS.map((m) => (
                        <option key={m.code} value={m.code}>{m.shortLabel}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Platform Plan Tier</label>
                    <select value={wizPlan} onChange={(e) => setWizPlan(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm">
                      <option value="FREE">FREE / PILOT</option>
                      <option value="PRO">PRO</option>
                      <option value="PREMIUM">PREMIUM</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Monthly Interview Quota Cap</label>
                    <input type="number" value={wizMonthlyLimit} onChange={(e) => setWizMonthlyLimit(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Pilot Window (Days, if Model A)</label>
                    <input type="number" value={wizPilotDays} onChange={(e) => setWizPilotDays(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                </div>
              )}

              {wizardStep === 9 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Privacy &amp; Audio Retention Window (Days)</label>
                    <input type="number" value={wizRetentionDays} onChange={(e) => setWizRetentionDays(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <label className="p-4 rounded-xl border border-white/10 bg-[#06070d] flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={wizIssueSandbox} onChange={(e) => setWizIssueSandbox(e.target.checked)} />
                    <div>
                      <div className="text-sm font-medium">Auto-Issue Initial Sandbox API Key (`vyk_test_...`)</div>
                      <p className="text-xs text-slate-400">Allows immediate testing in the Partner Developer Portal without billing activation.</p>
                    </div>
                  </label>
                </div>
              )}

              {wizardStep === 10 && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-white/10 bg-[#06070d] text-xs space-y-1.5">
                    <div><span className="text-slate-400">Organization:</span> <strong className="text-white">{wizOrgName || "(Required)"}</strong></div>
                    <div><span className="text-slate-400">Template:</span> {wizTemplateKey} · {wizCommercialModel}</div>
                    <div><span className="text-slate-400">Quota &amp; Features:</span> {wizMonthlyLimit}/mo · {wizFeatures.join(", ")}</div>
                    <div><span className="text-slate-400">Assessment:</span> {wizAssessTitle} ({wizAssessDuration}m, pass {wizAssessPassing}%)</div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      disabled={wizBusy}
                      onClick={() => submitWizardProvision(true)}
                      className="px-4 py-2.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-medium"
                    >
                      Dry-Run Preview
                    </button>
                    <button
                      disabled={wizBusy}
                      onClick={() => submitWizardProvision(false)}
                      className="px-5 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs inline-flex items-center gap-2"
                    >
                      <KeyRound className="w-4 h-4" />
                      {wizBusy ? "Provisioning..." : "Provision Live Partner Portal"}
                    </button>
                  </div>
                </div>
              )}

              {provisionResult && (
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs space-y-2">
                  <div className="font-semibold text-emerald-300">Provisioning Output</div>
                  {provisionResult.organization?.portalUrl && (
                    <div>Portal URL: <span className="font-mono text-white">{provisionResult.organization.portalUrl}</span></div>
                  )}
                  {provisionResult.sandboxApiKeyOnce && (
                    <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#FFE57F]/40 font-mono text-[#FFE57F] break-all">
                      Sandbox API Key (shown once): {provisionResult.sandboxApiKeyOnce}
                    </div>
                  )}
                  {provisionResult.ownerInviteUrl && (
                    <div className="font-mono text-slate-300 break-all">Owner Invite Link: {provisionResult.ownerInviteUrl}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 6 CONFIG TEMPLATES */}
        {section === "templates" && (
          <div className="space-y-6">
            <form onSubmit={handleSaveTemplate} className="p-5 rounded-2xl border border-white/10 bg-[#0b0d17] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Clone From Template</label>
                <select value={cloneBaseKey} onChange={(e) => setCloneBaseKey(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  {BUILT_IN_PARTNER_TEMPLATES.map((t) => (
                    <option key={t.key} value={t.key}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">New Custom Template Name</label>
                <input value={cloneName} onChange={(e) => setCloneName(e.target.value)} placeholder="AI Engineering Accelerator" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Description</label>
                <input value={cloneDesc} onChange={(e) => setCloneDesc(e.target.value)} placeholder="Custom rubric + strict coding" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs">
                Clone &amp; Version Blueprint
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(data?.templates || BUILT_IN_PARTNER_TEMPLATES).map((tpl: any) => (
                <div key={tpl.key} className="p-5 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-2.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[#FFE57F]">{tpl.category}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/10 text-slate-300">v{tpl.version || 1}</span>
                    </div>
                    <h3 className="text-base font-semibold mt-1">{tpl.name}</h3>
                    <p className="text-xs text-slate-400 mt-1">{tpl.description}</p>
                  </div>
                  <button
                    onClick={() => {
                      applyBlueprint(tpl.key);
                      setSection("wizard");
                      setWizardStep(1);
                    }}
                    className="mt-3 w-full py-2 rounded-xl border border-[#FFE57F]/40 text-[#FFE57F] hover:bg-[#FFE57F]/10 text-xs font-medium"
                  >
                    Start Wizard From Blueprint
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ILLUSTRATIVE COMMERCIAL CALCULATOR */}
        {section === "calculator" && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs font-medium">
              {economics.notice}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
                <h2 className="text-base font-semibold">Commercial Model Simulator (Models A–G)</h2>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Commercial Model</label>
                  <select value={calcModel} onChange={(e) => setCalcModel(e.target.value as CommercialModelCode)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-sm">
                    {PARTNER_COMMERCIAL_MODELS.map((m) => (
                      <option key={m.code} value={m.code}>{m.shortLabel}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Monthly Assessments</label>
                    <input type="number" value={calcVolume} onChange={(e) => setCalcVolume(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Avg Duration (Min)</label>
                    <input type="number" value={calcDuration} onChange={(e) => setCalcDuration(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Currency</label>
                    <select value={calcCurrency} onChange={(e) => setCalcCurrency(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-sm">
                      <option value="INR">INR (Rs)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-400">Indicative Monthly Tier</p>
                  <p className="text-2xl font-semibold text-[#FFE57F] mt-1">
                    {calcCurrency === "INR" ? `Rs ${economics.suggestedMonthlyInr.toLocaleString()}` : `$${economics.suggestedMonthlyUsd.toLocaleString()}`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Est. Cartesia Voice Minutes</p>
                  <p className="text-2xl font-semibold mt-1">{economics.estVoiceMinutes.toLocaleString()} min</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Est. Infra Cost Envelope</p>
                  <p className="text-lg font-mono text-slate-200 mt-1">
                    ${economics.estInfraCostUsd} (~Rs {economics.estInfraCostInr})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Illustrative Margin Buffer</p>
                  <p className="text-lg font-semibold text-emerald-400 mt-1">{economics.estimatedGrossMarginPct}%</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FREE PLAN LIMITS & SECURITY EVENTS */}
        {section === "free_plan" && freePlanEdit && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingFreePlan(true);
                setErrorMsg(null);
                setStatusMsg(null);
                try {
                  const res = await fetch("/api/admin/partner-studio/free-plan", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(freePlanEdit),
                  });
                  const json = await res.json();
                  if (!res.ok) {
                    setErrorMsg(json.error || "Failed to update Free Plan limits.");
                    return;
                  }
                  setFreePlanEdit(json.freePlanConfig);
                  setStatusMsg("Self-Service Free Plan limits saved and enforced immediately across new signups & starter workspaces.");
                  await loadStudio();
                } finally {
                  setSavingFreePlan(false);
                }
              }}
              className="lg:col-span-6 p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-[#FFE57F]">Central Free Starter Plan Limits</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Adjust self-service onboarding allowances without a code change or redeploy.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Plan Display Name</label>
                  <input value={freePlanEdit.planName || ""} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, planName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Monthly Interviews Limit</label>
                  <input type="number" value={freePlanEdit.monthlyInterviewLimit} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, monthlyInterviewLimit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Sandbox API Calls / Month</label>
                  <input type="number" value={freePlanEdit.apiKeyMonthlyQuota} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, apiKeyMonthlyQuota: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Free Window (Days)</label>
                  <input type="number" value={freePlanEdit.freeAccessDays} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, freeAccessDays: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Cohorts / Org</label>
                  <input type="number" value={freePlanEdit.maxCohorts} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, maxCohorts: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Assessment Templates</label>
                  <input type="number" value={freePlanEdit.maxAssessmentTemplates} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, maxAssessmentTemplates: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Active Webhooks</label>
                  <input type="number" value={freePlanEdit.maxWebhooks} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, maxWebhooks: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Reg Rate Limit / User / Hr</label>
                  <input type="number" value={freePlanEdit.registrationRateLimitPerHour} onChange={(e) => setFreePlanEdit({ ...freePlanEdit, registrationRateLimitPerHour: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15" />
                </div>
              </div>
              <button type="submit" disabled={savingFreePlan} className="px-5 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs disabled:opacity-50">
                {savingFreePlan ? "Saving…" : "Save Central Free Plan Limits"}
              </button>
            </form>

            <div className="lg:col-span-6 p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-3">
              <h2 className="text-base font-semibold">Recent Onboarding &amp; Security Events</h2>
              <p className="text-xs text-slate-400">Live audit stream of self-registered organizations, quota changes, and suspensions.</p>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {(data?.securityEvents || []).map((ev: any) => (
                  <div key={ev.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#FFE57F]">{ev.action}</span>
                      <span className="text-[10px] text-slate-500">{ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ""}</span>
                    </div>
                    <p className="text-slate-300">{ev.details}</p>
                  </div>
                ))}
                {(!data?.securityEvents || data.securityEvents.length === 0) && (
                  <p className="text-xs text-slate-400">No partner security events recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CRM EMAIL DRAFTS */}
        {section === "emails" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateEmailDraft} className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
              <h2 className="text-base font-semibold">Generate Editable Partner Email Draft</h2>
              <p className="text-xs text-slate-400">Drafts are saved for manual founder review and copy — never auto-blasted.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Partner Organization (Optional)</label>
                  <select value={draftOrgId} onChange={(e) => {
                    const oid = e.target.value;
                    setDraftOrgId(oid);
                    const found = (data?.organizations || []).find((o: any) => o.id === oid);
                    if (found) {
                      setDraftPartnerName(found.displayName || found.name);
                      setDraftSlug(found.slug);
                    }
                  }} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                    <option value="">Custom / Prospect</option>
                    {(data?.organizations || []).map((o: any) => (
                      <option key={o.id} value={o.id}>{o.displayName || o.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Draft Workflow</label>
                  <select value={draftType} onChange={(e) => setDraftType(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                    <option value="ONBOARDING_WELCOME">Onboarding Welcome</option>
                    <option value="PILOT_MIDPOINT_REVIEW">Pilot Midpoint Review</option>
                    <option value="API_INTEGRATION_KICKOFF">API Integration Kickoff</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Partner Name</label>
                  <input value={draftPartnerName} onChange={(e) => setDraftPartnerName(e.target.value)} placeholder="Acme University" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Contact Person</label>
                  <input value={draftContact} onChange={(e) => setDraftContact(e.target.value)} placeholder="Dr. Rao" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
                </div>
              </div>
              <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs">
                Generate &amp; Save Draft
              </button>
            </form>

            <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Latest Saved Draft</h3>
                {draftSaved && (
                  <button
                    onClick={() => navigator.clipboard?.writeText(`Subject: ${draftSaved.subject}\n\n${draftSaved.bodyMarkdown}`)}
                    className="px-3 py-1 rounded-lg bg-white/10 text-xs inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                )}
              </div>
              {draftSaved ? (
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#06070d] border border-white/10 font-medium">{draftSaved.subject}</div>
                  <pre className="p-3 rounded-lg bg-[#06070d] border border-white/10 whitespace-pre-wrap text-slate-300 font-sans leading-relaxed">{draftSaved.bodyMarkdown}</pre>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Generate a draft on the left to review and copy it safely.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
