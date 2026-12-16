"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2 } from "lucide-react";
import { ORGANIZATION_TYPES, STUDIO_FEATURES } from "@/components/whitelabel/InteractiveBrandingStudio";
import { trackAnalyticsEvent } from "@/lib/analytics";

const PEOPLE_COUNT_OPTIONS = [
  "Under 100 people",
  "100 – 500 people",
  "500 – 2,500 people",
  "More than 2,500 people",
] as const;

export const BusinessEnquiryForm: React.FC = () => {
  const searchParams = useSearchParams();
  const [step, setStep] = useState<1 | 2>(1);
  const [orgType, setOrgType] = useState<string>(ORGANIZATION_TYPES[0]);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([
    "ai-interviews",
    "coding-tests",
  ]);
  const [peopleCount, setPeopleCount] = useState<string>(PEOPLE_COUNT_OPTIONS[1]);
  const [organizationName, setOrganizationName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const source = searchParams.get("source");
    const org = searchParams.get("org");
    const type = searchParams.get("type");
    const primary = searchParams.get("primary");
    const secondary = searchParams.get("secondary");
    const modules = searchParams.get("modules");

    if (org) setOrganizationName(org);
    if (type && ORGANIZATION_TYPES.includes(type as (typeof ORGANIZATION_TYPES)[number])) {
      setOrgType(type);
    }
    if (modules) {
      const list = modules.split(",").filter(Boolean);
      if (list.length > 0) setSelectedGoals(list);
    }
    if (source === "branding-studio" && (org || modules)) {
      setMessage(
        [
          `Platform request from Brand Studio${org ? ` for ${org}` : ""}.`,
          modules ? `Selected features: ${modules}.` : "",
          primary ? `Colours: ${primary}${secondary ? ` / ${secondary}` : ""}.` : "",
        ]
          .filter(Boolean)
          .join(" ")
      );
    }
  }, [searchParams]);

  const toggleGoal = (id: string) => {
    setSelectedGoals((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const goalLabels = STUDIO_FEATURES.filter((f) => selectedGoals.includes(f.id))
        .map((f) => f.label)
        .join(", ");

      const finalMessage =
        message.trim().length >= 10
          ? message.trim()
          : `Veyrai Studio enquiry from ${organizationName || name} (${orgType}). Goals: ${goalLabels}. Expected audience size: ${peopleCount}.`;

      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          category: "WHITE_LABEL_ENQUIRY",
          subject: `[Veyrai Studio] ${organizationName || name} — ${orgType}`,
          message: finalMessage,
          honeypot,
          metadata: {
            organizationName,
            organizationType: orgType,
            estimatedUsers: peopleCount,
            requiredProducts: selectedGoals,
            whiteLabelInterest: true,
            studioSource: searchParams.get("source") || "book-demo",
          },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Please check your details and try again.");
        setSubmitting(false);
        return;
      }

      const submitDedupe = data.ticketId || `lead_${Date.now()}`;
      trackAnalyticsEvent("generate_lead", { category: "studio_enquiry" }, submitDedupe);
      trackAnalyticsEvent("demo_requested", { category: "studio_enquiry" }, submitDedupe);
      trackAnalyticsEvent("platform_enquiry_submitted", { goal_count: selectedGoals.length }, submitDedupe);
      setTicketId(data.ticketId || null);
      setSubmitted(true);
      setSubmitting(false);
    } catch {
      setErrorMsg("Unable to send your request right now. Please try again.");
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="py-10 border-t border-white/15 space-y-5">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-emerald-300">
          <CheckCircle2 className="w-4 h-4" />
          <span>REQUEST RECEIVED{ticketId ? ` · ${ticketId}` : ""}</span>
        </div>
        <h3 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
          WE WILL BE{" "}
          <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
            IN TOUCH SOON.
          </span>
        </h3>
        <p className="text-base text-slate-300 max-w-lg leading-relaxed">
          Thank you for your interest in Veyrai Studio. Our team has received your request and will contact you to discuss your requirements.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-9">
      {/* Hidden Honeypot */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="company-fax-field">Leave empty</label>
        <input
          id="company-fax-field"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {/* Step Indicator */}
      <div className="flex items-center gap-6 text-xs font-mono uppercase tracking-widest border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => setStep(1)}
          className={`cursor-pointer ${step === 1 ? "text-[#FFE57F] font-bold" : "text-slate-400 hover:text-white"}`}
        >
          01 · Your Organisation
        </button>
        <span className="text-white/20">/</span>
        <button
          type="button"
          onClick={() => setStep(2)}
          className={`cursor-pointer ${step === 2 ? "text-[#FFE57F] font-bold" : "text-slate-400 hover:text-white"}`}
        >
          02 · Your Contact Details
        </button>
      </div>

      {step === 1 ? (
        <div className="space-y-8">
          {/* Question 1 */}
          <div className="space-y-3">
            <label className="block text-sm font-bold text-white">
              What type of organisation do you run?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ORGANIZATION_TYPES.map((type) => {
                const active = orgType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOrgType(type)}
                    className={`text-left py-3.5 px-4 border-l-2 transition-colors cursor-pointer ${
                      active
                        ? "border-[#FFE57F] bg-white/[0.04] text-white font-semibold"
                        : "border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/30"
                    }`}
                  >
                    <span className="text-sm">{type}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question 2 */}
          <div className="space-y-3">
            <label className="block text-sm font-bold text-white">
              What would you like your AI platform to do?
            </label>
            <div className="flex flex-wrap gap-2.5">
              {STUDIO_FEATURES.map((feat) => {
                const active = selectedGoals.includes(feat.id);
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => toggleGoal(feat.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs transition-colors cursor-pointer border ${
                      active
                        ? "border-[#FFE57F] bg-[#FFE57F]/10 text-[#FFE57F] font-bold"
                        : "border-white/15 text-slate-400 hover:text-white"
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    <span>{feat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question 3 */}
          <div className="space-y-3">
            <label className="block text-sm font-bold text-white">
              How many people might use your platform?
            </label>
            <div className="flex flex-wrap gap-2.5">
              {PEOPLE_COUNT_OPTIONS.map((opt) => {
                const active = peopleCount === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPeopleCount(opt)}
                    className={`px-4 py-2 rounded-full text-xs font-mono transition-colors cursor-pointer border ${
                      active
                        ? "border-[#FFE57F] bg-[#FFE57F]/10 text-[#FFE57F] font-bold"
                        : "border-white/15 text-slate-400 hover:text-white"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="group inline-flex items-center gap-2.5 px-8 py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] transition-colors cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-7">
          {/* Question 4 */}
          <div>
            <label htmlFor="demo-org" className="block text-sm font-bold text-white mb-2">
              What is your organisation&apos;s name? *
            </label>
            <input
              id="demo-org"
              type="text"
              required
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="e.g. Apex College of Engineering"
              className="w-full py-2.5 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-base text-white placeholder-slate-600 focus:outline-none transition-colors"
            />
          </div>

          {/* Question 5 */}
          <div className="space-y-5">
            <div className="text-sm font-bold text-white">How can we contact you?</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label htmlFor="demo-name" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  Your Name *
                </label>
                <input
                  id="demo-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full py-2.5 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-base text-white placeholder-slate-600 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label htmlFor="demo-email" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  Email Address *
                </label>
                <input
                  id="demo-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@organisation.org"
                  className="w-full py-2.5 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-base text-white placeholder-slate-600 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="demo-message" className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                Tell Us About Your Goals (Optional)
              </label>
              <textarea
                id="demo-message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share anything helpful about your students, candidates, or platform goals..."
                className="w-full py-2.5 bg-transparent border-b border-white/20 focus:border-[#FFE57F] text-sm text-white placeholder-slate-600 focus:outline-none transition-colors resize-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="flex items-center gap-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-2 px-5 py-4 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-300 border border-white/15 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="group inline-flex items-center gap-2.5 px-8 py-4 rounded-xl font-black uppercase tracking-wider text-xs bg-white text-[#06070d] hover:bg-[#FFE57F] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span>Send My Request</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </form>
  );
};
