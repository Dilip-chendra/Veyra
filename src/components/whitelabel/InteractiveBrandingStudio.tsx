"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Code2,
  Mic,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { trackAnalyticsEvent } from "@/lib/analytics";

export const ORGANIZATION_TYPES = [
  "College or University",
  "Training Institute",
  "Recruitment Agency",
  "Business",
  "Entrepreneur",
] as const;

export const STUDIO_FEATURES = [
  { id: "ai-interviews", label: "AI Interviews" },
  { id: "coding-tests", label: "Coding Tests" },
  { id: "skill-assessments", label: "Skill Assessments" },
  { id: "feedback-reports", label: "Feedback Reports" },
] as const;

const BRAND_COLOUR_PRESETS = [
  { name: "Warm Gold", primary: "#D97706", secondary: "#FFE57F" },
  { name: "Royal Blue", primary: "#4F46E5", secondary: "#818CF8" },
  { name: "Forest Green", primary: "#059669", secondary: "#34D399" },
  { name: "Crimson Red", primary: "#E11D48", secondary: "#FB7185" },
  { name: "Teal Cyan", primary: "#0891B2", secondary: "#22D3EE" },
];

type PreviewTab = "login" | "dashboard" | "interview" | "coding" | "system_design" | "results" | "pdf_report";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
const ALLOWED_EXTENSION_RE = /\.(png|jpe?g|webp)$/i;

export interface InteractiveBrandingStudioProps {
  compact?: boolean;
}

function getSafeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "VY";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ""}${words[1][0] || ""}`.toUpperCase();
}

export const InteractiveBrandingStudio: React.FC<InteractiveBrandingStudioProps> = () => {
  useEffect(() => {
    trackAnalyticsEvent("brand_studio_opened", { surface: "interactive_studio" }, "brand_studio_opened");
  }, []);
  const [orgName, setOrgName] = useState("Apex College of Engineering");
  const [orgType, setOrgType] = useState<string>(ORGANIZATION_TYPES[0]);
  const [primaryColor, setPrimaryColor] = useState("#4F46E5");
  const [secondaryColor, setSecondaryColor] = useState("#FFE57F");
  const [activeFeatures, setActiveFeatures] = useState<string[]>([
    "ai-interviews",
    "coding-tests",
    "skill-assessments",
    "feedback-reports",
  ]);
  const [activeTab, setActiveTab] = useState<PreviewTab>("interview");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFileName, setLogoFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewHighlighted, setPreviewHighlighted] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (logoUrl) {
        URL.revokeObjectURL(logoUrl);
      }
    };
  }, [logoUrl]);

  const safeOrgName = orgName.trim() || "Your Organisation";
  const safeSlug =
    safeOrgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "your-organisation";

  const toggleFeature = (id: string) => {
    setActiveFeatures((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((m) => m !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isSvg =
      file.type === "image/svg+xml" || lowerName.endsWith(".svg") || lowerName.endsWith(".svgz");

    if (isSvg) {
      setUploadError(
        "SVG uploads are disabled in preview mode for security. Please choose a PNG, JPG, or WebP logo."
      );
      e.target.value = "";
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(file.type) || !ALLOWED_EXTENSION_RE.test(lowerName)) {
      setUploadError("Please choose a PNG, JPG, or WebP image file.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setUploadError("Please choose an image smaller than 2 MB.");
      e.target.value = "";
      return;
    }

    const nextObjectUrl = URL.createObjectURL(file);
    setLogoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextObjectUrl;
    });
    setLogoFileName(file.name);
  };

  const emitStudioDraft = (overrides?: Partial<{
    orgName: string;
    orgType: string;
    primaryColor: string;
    secondaryColor: string;
    activeFeatures: string[];
  }>) => {
    const nextOrgName = (overrides?.orgName ?? safeOrgName).trim() || "Apex College of Engineering";
    const nextSlug = nextOrgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48);
    const payload = {
      orgName: nextOrgName,
      orgType: overrides?.orgType ?? orgType,
      slug: nextSlug || "your-organisation",
      primaryColor: overrides?.primaryColor ?? primaryColor,
      secondaryColor: overrides?.secondaryColor ?? secondaryColor,
      activeFeatures: overrides?.activeFeatures ?? activeFeatures,
    };
    try {
      sessionStorage.setItem("veyrai_studio_draft", JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent("veyrai:studio-draft", { detail: payload }));
  };

  const handlePreviewMyPlatform = () => {
    emitStudioDraft();
    setPreviewHighlighted(true);
    previewRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    import("@/lib/analytics")
      .then((m) => m.trackAnalyticsEvent("brand_preview_completed", { org_type: orgType }))
      .catch(() => null);
    setTimeout(() => setPreviewHighlighted(false), 1200);
  };

  const handleStartAgain = () => {
    setOrgName("Apex College of Engineering");
    setOrgType(ORGANIZATION_TYPES[0]);
    setPrimaryColor("#4F46E5");
    setSecondaryColor("#FFE57F");
    setActiveFeatures([
      "ai-interviews",
      "coding-tests",
      "skill-assessments",
      "feedback-reports",
    ]);
    setActiveTab("interview");
    setUploadError(null);
    setLogoFileName(null);
    setLogoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const demoHandoffHref = `/book-demo?${new URLSearchParams({
    source: "branding-studio",
    org: safeOrgName,
    type: orgType,
    primary: primaryColor,
    secondary: secondaryColor,
    modules: activeFeatures.join(","),
  }).toString()}`;

  const renderBrandMark = () => (
    <div className="flex items-center gap-3 min-w-0">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={`${safeOrgName} logo preview`}
          className="w-9 h-9 rounded-lg object-contain bg-white/10 p-1 shrink-0"
        />
      ) : (
        <div
          className="w-9 h-9 rounded-lg font-black text-xs text-white flex items-center justify-center shrink-0"
          style={{
            background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
          }}
        >
          {getSafeInitials(safeOrgName)}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-sm font-black uppercase tracking-tight text-white truncate">
          {safeOrgName}
        </div>
        <div className="text-[11px] font-mono text-slate-400 truncate">
          veyrai.world/p/{safeSlug}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-6">
      {/* Top Disclosure Line & 5 Preview View Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div
          role="note"
          className="inline-flex items-center gap-2 text-xs font-mono text-amber-200/90"
        >
          <ShieldCheck className="w-4 h-4 text-[#FFE57F] shrink-0" />
          <span>Demonstration preview only — this does not create a live platform automatically.</span>
        </div>

        <div
          role="tablist"
          aria-label="Platform preview pages"
          className="flex flex-wrap items-center gap-4 sm:gap-5"
        >
          {(
            [
              { id: "login", label: "Login Page" },
              { id: "dashboard", label: "Dashboard" },
              { id: "interview", label: "AI Interview" },
              { id: "coding", label: "Coding Test" },
              { id: "system_design", label: "System Design" },
              { id: "results", label: "Evaluation Report" },
              { id: "pdf_report", label: "PDF & Progress" },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] py-2 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06070d] ${
                  selected
                    ? "text-white border-[#FFE57F]"
                    : "text-slate-300 border-transparent hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Split Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-4 space-y-6">
          <div className="space-y-5">
            {/* Organisation Name */}
            <div>
              <label
                htmlFor="wl-org-name"
                className="block text-[11px] font-mono uppercase tracking-wider text-slate-300 mb-1"
              >
                Organisation Name
              </label>
              <input
                id="wl-org-name"
                type="text"
                maxLength={48}
                value={orgName}
                onChange={(e) => {
                  const val = e.target.value;
                  setOrgName(val);
                  emitStudioDraft({ orgName: val });
                }}
                placeholder="Enter your organisation name"
                className="w-full min-h-[44px] py-2.5 bg-transparent border-b border-white/25 focus:border-[#FFE57F] text-base font-bold text-white placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F]/70 rounded-sm transition-colors"
              />
            </div>

            {/* Upload Your Logo */}
            <div>
              <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-300 mb-2">
                Upload Your Logo
              </span>
              <label
                htmlFor="wl-logo-upload"
                className="min-h-[44px] flex items-center justify-between py-2.5 px-3 border-b border-white/25 hover:border-[#FFE57F] focus-within:ring-2 focus-within:ring-[#FFE57F] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs text-slate-300 truncate">
                  <Upload className="w-3.5 h-3.5 text-[#FFE57F] shrink-0" />
                  <span className="truncate">
                    {logoFileName ? logoFileName : "Choose PNG, JPG, or WebP (max 2 MB)"}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-indigo-300 shrink-0 ml-2">
                  Browse
                </span>
                <input
                  id="wl-logo-upload"
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
              {uploadError && (
                <div role="alert" className="mt-2 flex items-start gap-2 text-xs text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* Brand Colour & Secondary Colour */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                {BRAND_COLOUR_PRESETS.map((preset) => {
                  const active = primaryColor.toLowerCase() === preset.primary.toLowerCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      aria-label={`Apply ${preset.name} palette`}
                      onClick={() => {
                        setPrimaryColor(preset.primary);
                        setSecondaryColor(preset.secondary);
                        emitStudioDraft({ primaryColor: preset.primary, secondaryColor: preset.secondary });
                      }}
                      className={`w-9 h-9 rounded-full cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06070d] ${
                        active
                          ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#06070d]"
                          : "opacity-80 hover:opacity-100"
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                      }}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <label className="flex items-center justify-between py-2 border-b border-white/15 cursor-pointer">
                  <span className="text-[11px] font-mono uppercase text-slate-400">
                    Brand Colour
                  </span>
                  <input
                    type="color"
                    aria-label="Brand Colour"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between py-2 border-b border-white/15 cursor-pointer">
                  <span className="text-[11px] font-mono uppercase text-slate-400">
                    Secondary Colour
                  </span>
                  <input
                    type="color"
                    aria-label="Secondary Colour"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Organisation Type */}
            <div>
              <label
                htmlFor="wl-org-type"
                className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1"
              >
                Organisation Type
              </label>
              <select
                id="wl-org-type"
                value={orgType}
                onChange={(e) => {
                  const val = e.target.value;
                  setOrgType(val);
                  emitStudioDraft({ orgType: val });
                }}
                className="w-full py-2.5 bg-[#06070d] border-b border-white/20 focus:border-[#FFE57F] text-sm font-medium text-white focus:outline-none"
              >
                {ORGANIZATION_TYPES.map((type) => (
                  <option key={type} value={type} className="bg-[#090c14] text-white">
                    {type}
                  </option>
                ))}
              </select>
            </div>

            {/* Choose Your Features */}
            <div>
              <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                Choose Your Features
              </span>
              <div className="flex flex-wrap gap-2">
                {STUDIO_FEATURES.map((feat) => {
                  const active = activeFeatures.includes(feat.id);
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => {
                        toggleFeature(feat.id);
                        import("@/lib/analytics")
                          .then((m) => m.trackAnalyticsEvent("feature_selected", { feature_id: feat.id }))
                          .catch(() => null);
                      }}
                      aria-pressed={active}
                      className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F] ${
                        active
                          ? "border-white/35 bg-white/10 text-white font-semibold"
                          : "border-white/15 text-slate-300 hover:text-white"
                      }`}
                    >
                      {active && <Check className="w-3 h-3 text-[#FFE57F]" />}
                      <span>{feat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handlePreviewMyPlatform}
                className="min-h-[44px] py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-wider text-white border border-white/25 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F] transition-colors cursor-pointer"
              >
                Preview My Platform
              </button>
              <button
                type="button"
                onClick={handleStartAgain}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-200 border border-white/15 hover:text-white hover:border-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Start Again</span>
              </button>
            </div>

            <a
              href="#studio-request-form"
              onClick={() => emitStudioDraft()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-black uppercase tracking-wider text-xs text-white transition-transform hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE57F] shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                textShadow: "0 1px 2px rgba(0,0,0,0.45)",
              }}
            >
              <span>I Want This Platform</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Live Platform Demonstration Stage (8 cols) */}
        <div
          ref={previewRef}
          className={`lg:col-span-8 relative rounded-2xl border bg-[#080a12] overflow-hidden min-h-[440px] flex flex-col justify-between transition-all duration-300 ${
            previewHighlighted
              ? "border-[#FFE57F] shadow-[0_0_45px_rgba(255,229,127,0.18)]"
              : "border-white/12 shadow-2xl shadow-black/70"
          }`}
        >
          <div
            className="pointer-events-none absolute -top-32 right-0 w-96 h-96 rounded-full blur-[120px] opacity-25 transition-colors duration-500"
            style={{ backgroundColor: primaryColor }}
            aria-hidden="true"
          />

          {/* Clean Branded Header Bar */}
          <div className="relative z-10 px-6 sm:px-8 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4 bg-[#06070d]/70">
            {renderBrandMark()}
            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
              <span>{orgType}</span>
              <span className="text-white/20">•</span>
              <span style={{ color: secondaryColor }}>{activeFeatures.length} Selected</span>
            </div>
          </div>

          {/* 5 Interactive Views */}
          <div className="relative z-10 p-6 sm:p-10 flex-1 flex flex-col justify-between gap-6">
            {activeTab === "login" && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center my-auto">
                <div className="md:col-span-7 space-y-4">
                  <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-slate-400">
                    LOGIN PAGE PREVIEW
                  </div>
                  <h4 className="text-3xl sm:text-4xl font-black uppercase tracking-tight leading-[0.98] text-white">
                    SIGN IN TO{" "}
                    <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                      {safeOrgName}.
                    </span>
                  </h4>
                  <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                    {orgType.toLowerCase().includes("recruitment")
                      ? "Candidates sign in on your dedicated screening portal to complete technical rounds and coding checks for your clients."
                      : orgType.toLowerCase().includes("training")
                        ? "Learners sign in on your academy portal to take daily mock interviews, live coding practice, and trainer-reviewed feedback."
                        : "Students and candidates sign in directly on your branded portal to start practice interviews and skill assessments."}
                  </p>
                </div>

                <div className="md:col-span-5 space-y-4 border-t md:border-t-0 md:border-l border-white/10 pt-5 md:pt-0 md:pl-7">
                  <div className="py-2.5 border-b border-white/20 text-sm text-slate-300 font-mono">
                    student@{safeSlug}.org
                  </div>
                  <div
                    className="w-full py-3 rounded-lg text-center text-xs font-black uppercase tracking-wider text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Sign In With Email
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Powered by Veyrai
                  </div>
                </div>
              </div>
            )}

            {activeTab === "dashboard" && (
              <div className="space-y-6 my-auto">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/10">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
                      DASHBOARD PREVIEW
                    </div>
                    <h4 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white mt-1">
                      {safeOrgName}{" "}
                      <span className="font-serif italic font-normal text-[#FFE57F]">
                        Learning Hub
                      </span>
                    </h4>
                  </div>
                  <span
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Start Assessment
                  </span>
                </div>

                <div className="divide-y divide-white/10">
                  {STUDIO_FEATURES.filter((f) => activeFeatures.includes(f.id)).map((feat, i) => (
                    <div key={feat.id} className="py-3.5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-slate-500">0{i + 1}</span>
                        <span className="text-sm font-bold text-white">{feat.label}</span>
                      </div>
                      <span className="text-xs font-mono" style={{ color: secondaryColor }}>
                        Ready to explore
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "interview" && (
              <div className="space-y-7 my-auto">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs font-mono text-slate-300">
                    <span
                      className="w-2 h-2 rounded-full animate-pulse"
                      style={{ backgroundColor: secondaryColor }}
                    />
                    <span className="uppercase tracking-widest">
                      {safeOrgName} · AI Interviewer
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Natural Voice Conversation
                  </span>
                </div>

                <blockquote className="text-2xl sm:text-3xl font-black tracking-tight leading-[1.12] text-white max-w-2xl">
                  &ldquo;Walk me through a project you are proud of and tell me how you solved the hardest problem for{" "}
                  <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                    {safeOrgName}.
                  </span>
                  &rdquo;
                </blockquote>

                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
                  <Mic className="w-3.5 h-3.5" style={{ color: secondaryColor }} />
                  <span>Clear follow-up questions based on each candidate&apos;s answer</span>
                </div>
              </div>
            )}

            {activeTab === "coding" && (
              <div className="space-y-5 my-auto">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                  <span className="inline-flex items-center gap-2 text-white font-semibold">
                    <Code2 className="w-4 h-4" style={{ color: secondaryColor }} />
                    <span>Coding Test — {safeOrgName}</span>
                  </span>
                  <span>Python · Java · C++ · JavaScript</span>
                </div>

                <pre className="p-5 rounded-xl bg-black/55 border border-white/10 font-mono text-xs text-emerald-300 overflow-x-auto leading-relaxed">
{`# Sample Coding Assessment inside ${safeOrgName}
def first_unique_score(scores):
    counts = {}
    for value in scores:
        counts[value] = counts.get(value, 0) + 1
    return next((v for v in scores if counts[v] == 1), None)`}
                </pre>

                <div className="text-xs text-slate-400">
                  Candidates write and run real code while explaining their thinking clearly.
                </div>
              </div>
            )}

            {activeTab === "results" && (
              <div className="space-y-5 my-auto">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/10">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
                      INTERVIEW RESULTS PREVIEW
                    </div>
                    <h4 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white mt-1">
                      {safeOrgName}{" "}
                      <span className="font-serif italic font-normal text-[#FFE57F]">
                        Candidate Feedback
                      </span>
                    </h4>
                  </div>
                  <span className="text-xs font-mono" style={{ color: secondaryColor }}>
                    Sample Report Layout
                  </span>
                </div>

                <div className="divide-y divide-white/10">
                  {[
                    { num: "01", title: "Problem Solving & Logic", note: "Clear breakdown of core steps and edge cases." },
                    { num: "02", title: "Coding & Technical Knowledge", note: "Clean solution tested across sample inputs." },
                    { num: "03", title: "Communication Clarity", note: "Structured answers with practical examples." },
                  ].map((item) => (
                    <div key={item.num} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-slate-500">{item.num}</span>
                        <span className="text-sm font-bold text-white">{item.title}</span>
                      </div>
                      <span className="text-xs text-slate-400">{item.note}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "system_design" && (
              <div className="space-y-5 my-auto">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                  <span className="text-white font-semibold">System Design Canvas — {safeOrgName}</span>
                  <span>Interactive Architecture</span>
                </div>
                <div className="p-4 sm:p-5 rounded-xl bg-black/50 border border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-slate-400">API Gateway</div>
                    <div className="font-semibold text-white">Rate Limit &amp; Auth</div>
                  </div>
                  <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-slate-400">Worker Queue</div>
                    <div className="font-semibold text-white">Async Jobs &amp; Cache</div>
                  </div>
                  <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-slate-400">Database Tier</div>
                    <div className="font-semibold text-white">Read Replicas &amp; Shards</div>
                  </div>
                </div>
                <div className="text-xs text-slate-400">
                  Candidates sketch scaling trade-offs and defend bottlenecks with Elena Rostova or Marcus Vance.
                </div>
              </div>
            )}

            {activeTab === "pdf_report" && (
              <div className="space-y-4 my-auto">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400 border-b border-white/10 pb-3">
                  <span className="text-white font-semibold">Branded PDF Export &amp; Cohort Progress</span>
                  <span style={{ color: secondaryColor }}>{safeOrgName}_Scorecard.pdf</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-black/45 border border-white/10 space-y-1">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Transcript Proof</div>
                    <div className="text-white font-medium">Exact candidate quotes &amp; rubric ratings</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/45 border border-white/10 space-y-1">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Student Growth</div>
                    <div className="text-white font-medium">Before/after mock progression &amp; action steps</div>
                  </div>
                </div>
                <div className="text-xs text-slate-400">
                  Mentors and hiring leads download branded multi-page PDF reports with human review confirmation.
                </div>
              </div>
            )}
          </div>

          <div className="relative z-10 px-6 sm:px-8 py-3 border-t border-white/10 bg-[#06070d]/80 flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>Brand Preview Mode · Powered by Veyrai</span>
            <span>No live account or billing created here</span>
          </div>
        </div>
      </div>
    </div>
  );
};
