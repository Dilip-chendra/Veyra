"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Globe2, Loader2, Sparkles } from "lucide-react";
import { trackAnalyticsEvent } from "@/lib/analytics";

export interface StudioDraftPayload {
  orgName: string;
  orgType: string;
  slug: string;
  primaryColor: string;
  secondaryColor: string;
  activeFeatures: string[];
  welcomeMessage?: string;
}

const STUDIO_MODULE_TO_ORG_FEATURE: Record<string, string> = {
  "ai-interviews": "VOICE_INTERVIEWS",
  "coding-tests": "LIVE_CODING",
  "skill-assessments": "SYSTEM_DESIGN",
  "feedback-reports": "SCORE_REPORTS",
};

const TEAM_SIZE_OPTIONS = ["1–50 Learners / Candidates", "51–250 Learners / Candidates", "251–1,000 Learners / Candidates", "1,000+ Enterprise Scale"];

function toCleanSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

function mapLabelToOrgType(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes("training")) return "TRAINING_INSTITUTE";
  if (lower.includes("college") || lower.includes("university")) return "COLLEGE_UNIVERSITY";
  if (lower.includes("recruitment") || lower.includes("staffing")) return "RECRUITMENT_AGENCY";
  if (lower.includes("startup") || lower.includes("entrepreneur")) return "ENTREPRENEUR_RESELLER";
  return "BUSINESS_COMPANY";
}

export const StudioPlatformRequestPanel: React.FC = () => {
  const [orgName, setOrgName] = useState("Apex College of Engineering");
  const [slug, setSlug] = useState("apex-college-of-engineering");
  const [orgTypeLabel, setOrgTypeLabel] = useState("College or University");
  const [primaryColor, setPrimaryColor] = useState("#4F46E5");
  const [secondaryColor, setSecondaryColor] = useState("#FFE57F");
  const [welcomeMessage, setWelcomeMessage] = useState(
    "Practice role-specific AI interviews, coding tests, and receive detailed scorecards under our official banner."
  );
  const [requestedFeatures, setRequestedFeatures] = useState<string[]>([
    "VOICE_INTERVIEWS",
    "LIVE_CODING",
    "SYSTEM_DESIGN",
    "SCORE_REPORTS",
    "CUSTOM_BRANDING",
  ]);
  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [teamSize, setTeamSize] = useState(TEAM_SIZE_OPTIONS[1]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedState, setSubmittedState] = useState<{
    mode: "org_request" | "contact_enquiry";
    portalPath: string;
    deduplicated?: boolean;
  } | null>(null);

  useEffect(() => {
    const applyDraft = (draft: StudioDraftPayload | null) => {
      if (!draft) return;
      if (draft.orgName) setOrgName(draft.orgName);
      if (draft.slug) setSlug(draft.slug);
      if (draft.orgType) setOrgTypeLabel(draft.orgType);
      if (draft.primaryColor) setPrimaryColor(draft.primaryColor);
      if (draft.secondaryColor) setSecondaryColor(draft.secondaryColor);
      if (typeof draft.welcomeMessage === "string" && draft.welcomeMessage.trim()) {
        setWelcomeMessage(draft.welcomeMessage);
      }
      if (Array.isArray(draft.activeFeatures) && draft.activeFeatures.length > 0) {
        const mapped = draft.activeFeatures
          .map((id) => STUDIO_MODULE_TO_ORG_FEATURE[id])
          .filter(Boolean);
        setRequestedFeatures(Array.from(new Set([...mapped, "CUSTOM_BRANDING"])));
      }
    };

    try {
      const saved = sessionStorage.getItem("veyrai_studio_draft");
      if (saved) applyDraft(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }

    const listener = (evt: Event) => {
      const custom = evt as CustomEvent<StudioDraftPayload>;
      applyDraft(custom.detail ?? null);
    };
    window.addEventListener("veyrai:studio-draft", listener);
    return () => window.removeEventListener("veyrai:studio-draft", listener);
  }, []);

  const cleanSlug = toCleanSlug(slug || orgName) || "your-organisation";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedState(null);

    if (orgName.trim().length < 2) {
      setErrorMsg("Please enter your organisation name.");
      return;
    }

    setSubmitting(true);
    try {
      const orgReqRes = await fetch("/api/org/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: orgName.trim(),
          organizationType: mapLabelToOrgType(orgTypeLabel),
          teamSize,
          message: notes.trim() || welcomeMessage.trim(),
          requestedSlug: cleanSlug,
          requestedFeatures,
          requestedBrand: {
            displayName: orgName.trim(),
            primaryColor,
            secondaryColor,
            welcomeMessage: welcomeMessage.trim(),
          },
        }),
      });

      if (orgReqRes.ok) {
        const data = (await orgReqRes.json()) as { deduplicated?: boolean };
        trackAnalyticsEvent("platform_request_submitted", {
          org_type: mapLabelToOrgType(orgTypeLabel),
          module_count: requestedFeatures.length,
        });
        setSubmittedState({
          mode: "org_request",
          portalPath: `/p/${cleanSlug}`,
          deduplicated: data.deduplicated,
        });
        return;
      }

      if (orgReqRes.status === 401) {
        if (requesterName.trim().length < 2 || !requesterEmail.includes("@")) {
          setErrorMsg("Please enter your full name and work email so our team can prepare your platform.");
          return;
        }
        const contactRes = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: requesterName.trim(),
            email: requesterEmail.trim(),
            category: "WHITE_LABEL_ENQUIRY",
            subject: `Branded Platform Request: ${orgName.trim()} (/p/${cleanSlug})`,
            message: [
              `Organisation: ${orgName.trim()} (${orgTypeLabel})`,
              `Requested Portal Path: /p/${cleanSlug}`,
              `Colours: ${primaryColor} / ${secondaryColor}`,
              `Selected Modules: ${requestedFeatures.join(", ")}`,
              `Cohort / Team Size: ${teamSize}`,
              `Welcome Banner: ${welcomeMessage.trim()}`,
              notes.trim() ? `Additional Notes: ${notes.trim()}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
            metadata: {
              source: "brand_studio_phase3",
              requestedSlug: cleanSlug,
              organizationType: mapLabelToOrgType(orgTypeLabel),
            },
          }),
        });

        const contactData = (await contactRes.json()) as { error?: string };
        if (!contactRes.ok) {
          setErrorMsg(contactData.error || "Could not submit your request. Please check your details.");
          return;
        }

        trackAnalyticsEvent("platform_request_submitted", {
          org_type: mapLabelToOrgType(orgTypeLabel),
          module_count: requestedFeatures.length,
        });
        setSubmittedState({
          mode: "contact_enquiry",
          portalPath: `/p/${cleanSlug}`,
        });
        return;
      }

      const errData = (await orgReqRes.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(errData.error || "Unable to submit platform request right now.");
    } catch {
      setErrorMsg("Network error while submitting request. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="studio-request-form"
      className="pt-10 border-t border-white/10 scroll-mt-24 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#FFE57F]">
            LAUNCH REQUEST · DIRECT PROVISIONING
          </div>
          <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
            Reserve <span className="font-serif italic font-normal text-[#FFE57F]">{orgName || "Your Brand"}</span> at /p/{cleanSlug}
          </h3>
          <p className="text-sm text-slate-300 font-light max-w-2xl">
            Signed-in accounts go straight to the Founder provisioning queue with your chosen logo palette, welcome message, and modules preserved.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 bg-[#0a0e18] text-xs font-mono text-slate-300">
          <Globe2 className="w-3.5 h-3.5 text-[#FFE57F]" />
          <span>veyrai.world/p/{cleanSlug}</span>
        </div>
      </div>

      {submittedState ? (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-300 font-bold text-base">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              {submittedState.deduplicated
                ? "Your platform request is already in our review queue."
                : "Platform configuration submitted."}
            </span>
          </div>
          <p className="text-sm text-slate-200 max-w-2xl">
            {submittedState.mode === "org_request"
              ? `We saved your branding preferences and reserved your requested path (${submittedState.portalPath}). Once approved by the Veyrai team, your Organisation Portal and Workspace go live automatically.`
              : `We received your enquiry for ${submittedState.portalPath}. To track live approval inside your account, sign in with your work email anytime.`}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/org"
              className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors"
            >
              Open Organisation Workspace
            </Link>
            <button
              type="button"
              onClick={() => setSubmittedState(null)}
              className="px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-wider border border-white/20 text-slate-200 hover:text-white cursor-pointer"
            >
              Adjust Details
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-4">
            <label htmlFor="req-org-name" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Organisation Name
            </label>
            <input
              id="req-org-name"
              type="text"
              required
              maxLength={100}
              value={orgName}
              onChange={(e) => {
                setOrgName(e.target.value);
                setSlug(toCleanSlug(e.target.value));
              }}
              className="w-full min-h-[44px] py-2 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm font-semibold text-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="req-slug" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Platform URL Path (/p/your-name)
            </label>
            <input
              id="req-slug"
              type="text"
              maxLength={48}
              value={slug}
              onChange={(e) => setSlug(toCleanSlug(e.target.value))}
              className="w-full min-h-[44px] py-2 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm font-mono text-amber-200 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="req-team-size" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Expected Learners / Candidates
            </label>
            <select
              id="req-team-size"
              value={teamSize}
              onChange={(e) => setTeamSize(e.target.value)}
              className="w-full min-h-[44px] py-2 bg-[#06070d] border-b border-white/20 focus:border-[#FFE57F] text-sm text-white focus:outline-none"
            >
              {TEAM_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="req-user-name" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Your Full Name (for enquiries)
            </label>
            <input
              id="req-user-name"
              type="text"
              maxLength={80}
              placeholder="e.g. Dr. Ramesh Kumar"
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              className="w-full min-h-[44px] py-2 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="req-user-email" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Work Email (auto-used if signed in)
            </label>
            <input
              id="req-user-email"
              type="email"
              maxLength={120}
              placeholder="name@organisation.org"
              value={requesterEmail}
              onChange={(e) => setRequesterEmail(e.target.value)}
              className="w-full min-h-[44px] py-2 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="req-notes" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Rollout Timeline or Goal (Optional)
            </label>
            <input
              id="req-notes"
              type="text"
              maxLength={300}
              placeholder="e.g. Starting campus placements next month"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] py-2 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-12">
            <label htmlFor="req-welcome-msg" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Candidate Welcome Message on Your Branded Portal
            </label>
            <input
              id="req-welcome-msg"
              type="text"
              maxLength={240}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              className="w-full min-h-[44px] py-2 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm text-slate-200 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div role="alert" className="md:col-span-12 text-xs text-rose-300 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-[#FFE57F]" />
              <span>No surprise fees · Manual agreement &amp; Founder onboarding support</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/book-demo?source=studio-request"
                className="px-5 py-3 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-200 border border-white/20 hover:border-white/40 hover:text-white transition-colors"
              >
                Book Architecture Call
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-lg transition-transform hover:scale-[1.01] disabled:opacity-60 cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                  textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Platform Request</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
