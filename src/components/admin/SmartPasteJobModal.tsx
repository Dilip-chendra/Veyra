"use client";

import React, { useState, useMemo } from "react";
import {
  Sparkles,
  ClipboardPaste,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Building2,
  Globe,
  MapPin,
  DollarSign,
  Briefcase,
  Layers,
  Clock,
  ExternalLink,
  Mail,
  ShieldCheck,
  RefreshCw,
  X,
  Eye,
  FileText,
  AlertTriangle,
  HelpCircle,
  Upload,
  Link2,
  Trash2,
  Search,
} from "lucide-react";
import { parseJobDescription } from "@/lib/services/jobDescriptionParser";
import { mapParsedJobDescription, MappedJobData } from "@/lib/services/jobFieldMapper";
import { matchJobCategories, CategoryMatchResult } from "@/lib/services/jobCategoryMatcher";
import { detectDuplicateJob, DuplicateCheckResult } from "@/lib/services/jobDuplicateDetector";
import { JobSectionConfig, getDefaultEmptySections, syncSectionsToJobData } from "@/lib/data/jobSections";
import { getCompanyInitials } from "@/lib/data/jobFormatters";
import { JobSectionBuilder } from "./JobSectionBuilder";
import { JobDetailLivePreviewModal } from "./JobDetailLivePreviewModal";
import { LoadingButton } from "@/components/ui/loading";

export interface SmartPasteJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (job: any, message: string) => void;
  companies: Array<{ id: string; name: string; slug: string; logoUrl?: string | null; websiteUrl?: string | null }>;
  categories: Array<{ id: string; name: string; slug: string }>;
  existingJobs?: any[];
}

const EXAMPLE_JOB_DESCRIPTION = `Job Title: Senior Frontend Engineer
Company: Veyra Technologies
Company Website: https://veyrai.world
Category: Frontend Developer Jobs, Software Engineering Jobs, Remote Jobs
Work Mode: Remote
Employment Type: Full-Time
Experience Level: 3 - 5 Years
Location: Bengaluru, India / Remote
Salary: ₹18,00,000 - ₹28,00,000 / year
Official Application URL: https://veyrai.world/careers/apply

About the Role:
We are looking for an exceptional Senior Frontend Engineer to build high-performance, real-time voice and visual AI interfaces for our next-generation developer platform.

Key Responsibilities:
- Build and maintain responsive Next.js applications and WebGL avatars.
- Collaborate with backend engineers to integrate WebSockets and WebRTC audio streams.
- Optimize web application performance, core web vitals, and client-side caching.
- Architect reusable component libraries and ensure high code standards.

Required Qualifications & Eligibility:
- B.Tech/B.E in Computer Science or equivalent technical field.
- 3+ years of professional production experience with React and TypeScript.
- Strong proficiency in CSS3, TailwindCSS, state management, and modern browser APIs.

Required Technical Skills & Tools:
- React
- Next.js
- TypeScript
- TailwindCSS
- WebSockets
- GraphQL
- Jest / Playwright

Preferred Qualifications:
- Prior experience with real-time audio, Web Audio API, or WebRTC.
- Experience building AI-assisted developer tools or IDE extensions.

Benefits & Perks:
- Competitive compensation with equity options.
- 100% remote work flexibility.
- Comprehensive health insurance for employees and dependents.
- Annual learning, conference, and home-office equipment stipend.

Internship Duration / Note:
Permanent full-time role with immediate joining.`;

export function SmartPasteJobModal(props: SmartPasteJobModalProps) {
  if (!props.isOpen) return null;
  return <SmartPasteJobModalContent {...props} />;
}

function SmartPasteJobModalContent({
  isOpen,
  onClose,
  onSuccess,
  companies = [],
  categories = [],
  existingJobs = [],
}: SmartPasteJobModalProps) {
  // Step: "PASTE" (Paste Input) vs "REVIEW" (Form Review & Edit)
  const [step, setStep] = useState<"PASTE" | "REVIEW">("PASTE");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Review Form States
  const [mappedData, setMappedData] = useState<MappedJobData | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<DuplicateCheckResult | null>(null);
  const [categoryMatchInfo, setCategoryMatchInfo] = useState<CategoryMatchResult | null>(null);
  const [localCategories, setLocalCategories] = useState(categories);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesLoadError, setCategoriesLoadError] = useState<string | null>(null);
  const [categorySearch, setCategorySearch] = useState("");
  const [clientRequestId, setClientRequestId] = useState<string>(
    () => `job_req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  React.useEffect(() => {
    if (Array.isArray(categories) && categories.length > 0) {
      setLocalCategories(categories);
      setCategoriesLoadError(null);
    }
  }, [categories]);

  const reloadCategories = React.useCallback(async (): Promise<Array<{ id: string; name: string; slug: string }>> => {
    setCategoriesLoading(true);
    setCategoriesLoadError(null);
    try {
      const res = await fetch("/api/admin/jobs/metadata", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load categories (HTTP ${res.status})`);
      }
      const list = Array.isArray(data.categories) ? data.categories : [];
      setLocalCategories(list);
      if (list.length === 0) {
        setCategoriesLoadError(
          "No job categories exist in the database taxonomy. Run Baseline Integrity Repair in Founder Infrastructure."
        );
      }
      return list;
    } catch (err: any) {
      setCategoriesLoadError(err?.message || "Failed to load categories.");
      return [];
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (isOpen && categories.length === 0 && localCategories.length === 0 && !categoriesLoading) {
      reloadCategories().catch(() => {});
    }
  }, [isOpen, categories.length, localCategories.length, categoriesLoading, reloadCategories]);

  // Editable Form fields (never fabricate default location, workMode, batch year, or salary)
  const [form, setForm] = useState({
    title: "",
    companyId: "",
    newCompanyName: "",
    websiteUrl: "",
    logoUrl: "",
    location: "",
    workMode: "NOT_SPECIFIED" as "ONSITE" | "REMOTE" | "HYBRID" | "NOT_SPECIFIED",
    employmentType: "FULL_TIME" as "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP",
    experienceLevel: "NOT_SPECIFIED" as "FRESHER" | "ZERO_TO_ONE" | "ONE_TO_THREE" | "THREE_TO_FIVE" | "FIVE_PLUS" | "NOT_SPECIFIED",
    experienceRequirement: "",
    graduationYear: "",
    applicationDeadline: "",
    salaryRange: "",
    applicationType: "EXTERNAL" as "EXTERNAL" | "EMAIL" | "REFERRAL_ONLY",
    applicationUrl: "",
    applicationEmail: "",
    aboutRole: "",
    hasReferral: false,
    referralNote: "",
    logoBackground: "LIGHT" as "LIGHT" | "DARK" | "TRANSPARENT",
  });

  // Logo Discovery & Manual Upload States
  const [isFetchingLogo, setIsFetchingLogo] = useState(false);
  const [logoFetchMessage, setLogoFetchMessage] = useState<string | null>(null);
  const [showManualLogoInput, setShowManualLogoInput] = useState(false);
  const logoFileInputRef = React.useRef<HTMLInputElement>(null);

  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [sections, setSections] = useState<JobSectionConfig[]>(() => getDefaultEmptySections());

  // Logo Discovery Helper (Deterministic Safe Fetching)
  const triggerLogoDiscovery = async (params: {
    companyName?: string;
    websiteUrl?: string;
    jobUrl?: string;
    companyId?: string;
  }) => {
    const { companyName, websiteUrl, jobUrl, companyId } = params;
    if (!companyName && !websiteUrl && !jobUrl && !companyId) return;

    setIsFetchingLogo(true);
    setLogoFetchMessage("Auto-fetching logo...");

    try {
      const res = await fetch("/api/admin/jobs/discover-company-branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName || undefined,
          websiteUrl: websiteUrl || undefined,
          jobUrl: jobUrl || undefined,
          companyId: companyId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Logo discovery failed");

      if (data.company?.logoUrl) {
        setForm((prev) => ({
          ...prev,
          logoUrl: data.company.logoUrl,
          websiteUrl: prev.websiteUrl || data.company.websiteUrl || "",
        }));
        setLogoFetchMessage("✓ Logo auto-fetched");
      } else {
        setLogoFetchMessage("Logo not found. Paste URL or upload below.");
      }
    } catch (err: any) {
      console.warn("[SmartPaste] Logo discovery notice:", err.message);
      setLogoFetchMessage("Could not auto-fetch. Paste URL or upload below.");
    } finally {
      setIsFetchingLogo(false);
    }
  };

  const handleManualFetchLogo = () => {
    const activeCompany = companies.find((c) => c.id === form.companyId);
    const compName = activeCompany?.name || form.newCompanyName;
    triggerLogoDiscovery({
      companyName: compName || undefined,
      websiteUrl: form.websiteUrl || undefined,
      jobUrl: form.applicationUrl || undefined,
      companyId: form.companyId || undefined,
    });
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Instant local preview
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
      }
    };
    reader.readAsDataURL(file);

    const activeCompany = companies.find((c) => c.id === form.companyId);
    const compName = activeCompany?.name || form.newCompanyName || "Company";

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("companyName", compName);
      if (form.companyId) fd.append("companyId", form.companyId);

      const res = await fetch("/api/admin/jobs/upload-company-logo", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (data.logoUrl) {
        setForm((prev) => ({ ...prev, logoUrl: data.logoUrl }));
        setLogoFetchMessage("✓ Logo uploaded successfully");
      }
    } catch (err: any) {
      console.warn("[SmartPaste] Upload notice:", err.message);
    } finally {
      if (logoFileInputRef.current) logoFileInputRef.current.value = "";
    }
  };

  // Statistics on text
  const charCount = rawText.length;
  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0;

  // Field extraction counts for confidence summary
  const extractionStats = useMemo(() => {
    if (!mappedData?.fieldStatuses) return { success: 0, review: 0, missing: 0 };
    let success = 0;
    let review = 0;
    let missing = 0;
    Object.values(mappedData.fieldStatuses).forEach((s) => {
      if (s.status === "SUCCESS") success++;
      else if (s.status === "NEEDS_REVIEW") review++;
      else missing++;
    });
    return { success, review, missing };
  }, [mappedData]);

  // Handle Parse Trigger (Deterministic Zero-AI execution)
  const handleParse = async () => {
    try {
      if (!rawText.trim()) {
        setFormError("Please paste a job description first.");
        return;
      }
      setFormError(null);

      // 1. Deterministic Text Parsing
      const parsed = parseJobDescription(rawText);

      // 2. Deterministic Field Mapping
      const mapped = mapParsedJobDescription(parsed);
      setMappedData(mapped);

      // 3. Match Company against existing database records
      let matchedCompanyId = "";
      let matchedNewCompanyName = mapped.companyName || "";
      let matchedWebsiteUrl = mapped.websiteUrl || "";
      let matchedLogoUrl = "";
      let matchedLogoBg: "LIGHT" | "DARK" | "TRANSPARENT" = "LIGHT";

      if (mapped.companyName) {
        const compNameNorm = mapped.companyName.toLowerCase().trim();
        const existing = companies.find(
          (c) => c?.name && c.name.toLowerCase().trim() === compNameNorm
        );
        if (existing) {
          matchedCompanyId = existing.id;
          matchedNewCompanyName = "";
          if (!matchedWebsiteUrl && existing.websiteUrl) matchedWebsiteUrl = existing.websiteUrl;
          if (existing.logoUrl) matchedLogoUrl = existing.logoUrl;
        }
      }

      // 4. Intelligent Deterministic Category Detection
      let effectiveCategories = localCategories.length > 0 ? localCategories : categories;
      if (!effectiveCategories || effectiveCategories.length === 0) {
        effectiveCategories = await reloadCategories();
      }
      const categoryResult = matchJobCategories(
        mapped.categoryText || parsed.metadata?.category,
        rawText,
        effectiveCategories || []
      );
      setCategoryMatchInfo(categoryResult);
      setClientRequestId(`job_req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

      // 5. Duplicate Job Detection Check
      const dupResult = detectDuplicateJob(
        {
          title: mapped.title || "",
          companyId: matchedCompanyId || undefined,
          companyName: mapped.companyName || undefined,
          applicationUrl: mapped.applicationUrl || undefined,
        },
        existingJobs || []
      );
      setDuplicateWarning(dupResult.isDuplicate ? dupResult : null);

      // Populate Editable Form strictly from extracted evidence (no fabricated defaults)
      setForm({
        title: mapped.title || "",
        companyId: matchedCompanyId,
        newCompanyName: matchedNewCompanyName,
        websiteUrl: matchedWebsiteUrl,
        logoUrl: matchedLogoUrl,
        location: mapped.location || "",
        workMode: mapped.workMode,
        employmentType: mapped.employmentType,
        experienceLevel: mapped.experienceLevel,
        experienceRequirement: mapped.experienceRequirement || "",
        graduationYear: mapped.graduationYear || "",
        applicationDeadline: mapped.applicationDeadline || "",
        salaryRange: mapped.salaryRange || "",
        applicationType: mapped.applicationType,
        applicationUrl: mapped.applicationUrl || "",
        applicationEmail: mapped.applicationEmail || "",
        aboutRole: mapped.aboutRole || "",
        hasReferral: Boolean(mapped.hasReferral),
        referralNote: mapped.referralNote || "",
        logoBackground: matchedLogoBg,
      });

      setCategoryIds(categoryResult.matchedCategoryIds || []);
      setSections(mapped.sections || []);

      // If no logo from existing company, auto-discover it in the background!
      if (!matchedLogoUrl && (mapped.companyName || matchedWebsiteUrl || mapped.applicationUrl)) {
        triggerLogoDiscovery({
          companyName: mapped.companyName || matchedNewCompanyName,
          websiteUrl: matchedWebsiteUrl,
          jobUrl: mapped.applicationUrl,
          companyId: matchedCompanyId || undefined,
        });
      }

      // Advance to Review screen
      setStep("REVIEW");
    } catch (err: any) {
      console.error("[SMART_PASTE_PARSER_ERROR]", err);
      setFormError(err.message || "An unexpected error occurred while parsing. Please check the text format.");
    }
  };

  // Toggle Category selection
  const handleToggleCategory = (catId: string) => {
    setCategoryIds((prev) => {
      if (prev.includes(catId)) {
        return prev.filter((id) => id !== catId);
      } else {
        return [...prev, catId];
      }
    });
  };

  // Submit and Publish Job
  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (!form.title.trim()) {
      setFormError("Job title is required.");
      return;
    }

    if (!form.companyId && !form.newCompanyName.trim()) {
      setFormError("Please select an existing company or enter a new company name.");
      return;
    }

    if (categoryIds.length === 0) {
      setFormError("Please select at least one category.");
      return;
    }

    if (!form.aboutRole.trim()) {
      setFormError("About the Role / Job Description is required.");
      return;
    }

    if (form.applicationType === "EXTERNAL" && !form.applicationUrl.trim()) {
      setFormError("Official application URL is required for external career portal mode.");
      return;
    }

    if (form.applicationType === "EMAIL" && !form.applicationEmail.trim()) {
      setFormError("Application email address is required for direct email mode.");
      return;
    }

    setSubmitting(true);

    try {
      let finalCompanyId = form.companyId;

      // Create new company record if typed
      if (form.newCompanyName.trim() && !form.companyId) {
        const compRes = await fetch("/api/admin/jobs/metadata", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.newCompanyName.trim(),
            websiteUrl: form.websiteUrl || undefined,
            logoUrl: form.logoUrl || undefined,
            logoBackground: form.logoBackground,
          }),
        });
        const compData = await compRes.json();
        if (!compRes.ok) throw new Error(compData.error || "Failed to create company");
        finalCompanyId = compData.company.id;
      }

      const synced = syncSectionsToJobData(sections);

      const payload = {
        clientRequestId,
        title: form.title.trim(),
        companyId: finalCompanyId,
        logoUrl: form.logoUrl || undefined,
        categoryId: categoryIds[0],
        categoryIds: categoryIds,
        location: form.location.trim() || "Not Specified",
        workMode: form.workMode,
        employmentType: form.employmentType,
        experienceLevel: form.experienceLevel,
        experienceRequirement: form.experienceRequirement.trim() || undefined,
        graduationYear: form.graduationYear.trim() || undefined,
        applicationDeadline: form.applicationDeadline.trim() || undefined,
        salaryRange: form.salaryRange.trim() || undefined,
        applicationType: form.applicationType,
        applicationUrl: form.applicationType === "EXTERNAL" ? form.applicationUrl.trim() : undefined,
        applicationEmail: form.applicationType === "EMAIL" ? form.applicationEmail.trim() : undefined,
        aboutRole: form.aboutRole.trim(),
        customSections: sections,
        responsibilities: JSON.parse(synced.responsibilities),
        requiredQualifications: JSON.parse(synced.requiredQualifications),
        preferredQualifications: JSON.parse(synced.preferredQualifications),
        requiredSkills: JSON.parse(synced.requiredSkills),
        benefits: JSON.parse(synced.benefits),
        hasReferral: form.applicationType === "REFERRAL_ONLY" ? true : form.hasReferral,
        referralNote: form.referralNote?.trim() || null,
        status: "PUBLISHED",
        logoBackground: form.logoBackground,
      };

      const res = await fetch("/api/admin/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": clientRequestId,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to publish job");

      onSuccess(data.job, `Smart-Pasted job "${form.title}" published successfully!`);
      onClose();
    } catch (err: any) {
      setFormError(err.message || "Failed to publish job.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCompany = companies.find((c) => c.id === form.companyId);
  const displayCompanyName = selectedCompany?.name || form.newCompanyName || "Company";
  const displayLogoUrl = form.logoUrl || selectedCompany?.logoUrl || null;
  const initials = getCompanyInitials(displayCompanyName);

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/90 backdrop-blur-md flex justify-center p-3 sm:p-6 pt-16 sm:pt-20 pb-12">
      <div className="max-w-4xl w-full my-auto max-h-[calc(100vh-6rem)] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Sticky Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <ClipboardPaste className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <span>Create an Opportunity in Seconds</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-950 border border-indigo-800 text-indigo-300">
                  Zero AI • Deterministic
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Paste the complete job description once. Veyrai will automatically organize the information into the correct fields.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {step === "REVIEW" && (
              <button
                type="button"
                onClick={() => setStep("PASTE")}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Back to Raw Text
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition text-lg font-bold"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {formError && (
          <div className="mx-6 mt-4 p-3.5 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-300 text-xs flex items-center gap-2.5 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* STEP 1: PASTE INPUT SCREEN */}
        {step === "PASTE" && (
          <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
            {/* Zero AI / Privacy Assurance Pill */}
            <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-indigo-300">
              <div className="flex items-center gap-2 text-xs">
                <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="font-semibold">100% Local &amp; Deterministic</span>
                <span className="text-indigo-400/80 hidden sm:inline">•</span>
                <span className="text-slate-400 text-[11px]">
                  Zero AI inference calls, zero tokens, zero credit consumption. Runs locally in your browser.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRawText(EXAMPLE_JOB_DESCRIPTION)}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold underline underline-offset-2 shrink-0 text-left sm:text-right"
              >
                Load Example Template
              </button>
            </div>

            {/* Paste Text Area */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-slate-200 font-bold text-xs flex items-center gap-2">
                  <span>Paste Job Description</span>
                  <span className="text-slate-400 font-normal text-[11px]">
                    (Supports numbered 1-16, Markdown, key-values, or raw career page text)
                  </span>
                </label>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                  <span>{wordCount} words</span>
                  <span>•</span>
                  <span>{charCount} characters</span>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => setRawText("")}
                      className="text-rose-400 hover:text-rose-300 font-medium ml-1"
                    >
                      Clear Text
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={16}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Paste full job posting here. Supported variations:
1. Job Title: Software Engineer Intern
2. Company: Acme Technologies
3. Company Website: https://acme.com
4. Category: Internships, Software Engineering Jobs
5. Work Mode: Hybrid / Remote
6. Experience Level: Students / Freshers
7. Location: Bengaluru, India
8. Salary: ₹40,000 / month
9. Application Link: https://acme.com/careers/sde
10. About the Role: ...
11. Key Responsibilities:
  - Develop user-facing features...
12. Qualifications: ...
13. Technical Skills: React, Python, SQL...
14. Benefits: ...`}
                className="w-full bg-slate-950 border border-slate-700 rounded-2xl p-4 text-slate-200 font-mono text-xs focus:border-indigo-500 focus:outline-none leading-relaxed transition-colors resize-y"
              />
            </div>

            {/* Action Bar */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-800">
              <span className="text-[11px] text-slate-500">
                Next: You will review and edit every single extracted field before anything is published.
              </span>

              <button
                type="button"
                onClick={handleParse}
                disabled={!rawText.trim()}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Parse Opportunity</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: REVIEW & EDIT SCREEN */}
        {step === "REVIEW" && (
          <form onSubmit={handlePublish} className="flex-1 flex flex-col overflow-hidden">
            {/* Confidence & Duplicate Banner */}
            <div className="px-6 py-3 bg-slate-950/70 border-b border-slate-800 shrink-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-300">Extraction Summary:</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium text-[11px]">
                    ✓ {extractionStats.success} Extracted
                  </span>
                  {extractionStats.review > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium text-[11px]">
                      ⚠ {extractionStats.review} Review Recommended
                    </span>
                  )}
                  {extractionStats.missing > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 font-medium text-[11px]">
                      {extractionStats.missing} Not Provided
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-slate-400">
                  All fields remain 100% editable. Review and customize before publishing.
                </div>
              </div>

              {/* Duplicate Job Alert */}
              {duplicateWarning?.isDuplicate && (
                <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-600/40 text-amber-200 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{duplicateWarning.message}</span>
                  </div>
                  {duplicateWarning.matchedJob && (
                    <a
                      href={`/jobs/${duplicateWarning.matchedJob.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-400 hover:text-white underline font-semibold flex items-center gap-1 shrink-0"
                    >
                      <span>View Existing</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Scrollable Form Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Row 1: Title & Company */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold flex items-center justify-between">
                    <span>Job Title *</span>
                    {mappedData?.fieldStatuses?.title && (
                      <span className={`text-[10px] font-mono ${
                        mappedData.fieldStatuses.title.status === "SUCCESS" ? "text-emerald-400" : "text-amber-400"
                      }`}>
                        {mappedData.fieldStatuses.title.status}
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Senior Frontend Engineer"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold flex items-center justify-between">
                    <span>Company *</span>
                    <span className="text-[10px] text-slate-500">Pick existing or type new</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={form.companyId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const comp = companies.find((c) => c.id === cid);
                        setForm((prev) => ({
                          ...prev,
                          companyId: cid,
                          newCompanyName: "",
                          websiteUrl: comp?.websiteUrl || prev.websiteUrl,
                          logoUrl: comp?.logoUrl || prev.logoUrl,
                        }));
                        if (comp && !comp.logoUrl) {
                          triggerLogoDiscovery({
                            companyName: comp.name,
                            websiteUrl: comp.websiteUrl || undefined,
                            companyId: comp.id,
                          });
                        }
                      }}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs"
                    >
                      <option value="">Select Existing...</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Or enter new company..."
                      value={form.newCompanyName}
                      onChange={(e) => setForm((prev) => ({ ...prev, newCompanyName: e.target.value, companyId: "" }))}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: Website URL & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>Company Website URL</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleManualFetchLogo}
                      disabled={isFetchingLogo || (!form.websiteUrl && !form.newCompanyName && !form.companyId && !form.applicationUrl)}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-medium transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                      <span>{isFetchingLogo ? "Fetching..." : "Auto-Fetch Logo"}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="url"
                      value={form.websiteUrl}
                      onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                      placeholder="https://company.com"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none pr-24"
                    />
                    <button
                      type="button"
                      onClick={handleManualFetchLogo}
                      disabled={isFetchingLogo || (!form.websiteUrl && !form.newCompanyName && !form.companyId && !form.applicationUrl)}
                      className="absolute right-1.5 top-1.5 px-2 py-1 rounded-lg bg-indigo-950 border border-indigo-700/80 text-indigo-300 text-[10px] font-semibold flex items-center gap-1 hover:bg-indigo-900 disabled:opacity-40 transition-all cursor-pointer"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${isFetchingLogo ? "animate-spin" : ""}`} />
                      <span>Fetch Logo</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>Location (leave blank if unspecified)</span>
                  </label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Not Specified — enter city/region if stated"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 3: Work Mode, Employment Type, Experience Level */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Work Mode *</label>
                  <select
                    value={form.workMode}
                    onChange={(e) => setForm({ ...form, workMode: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs"
                  >
                    <option value="NOT_SPECIFIED">Work Mode Not Specified</option>
                    <option value="ONSITE">On-Site</option>
                    <option value="REMOTE">Remote</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Employment Type *</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs"
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="INTERNSHIP">Internship</option>
                    <option value="PART_TIME">Part-Time</option>
                    <option value="CONTRACT">Contract</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Experience Level *</label>
                  <select
                    value={form.experienceLevel}
                    onChange={(e) => setForm({ ...form, experienceLevel: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs"
                  >
                    <option value="NOT_SPECIFIED">Experience Not Specified</option>
                    <option value="FRESHER">Students / Freshers</option>
                    <option value="ZERO_TO_ONE">0 – 1 Years</option>
                    <option value="ONE_TO_THREE">1 – 3 Years</option>
                    <option value="THREE_TO_FIVE">3 – 5 Years</option>
                    <option value="FIVE_PLUS">5+ Years</option>
                  </select>
                </div>
              </div>

              {/* Optional Verified Metadata: Exact Eligibility, Graduation Batch, Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Experience / Eligibility Label</label>
                  <input
                    type="text"
                    value={form.experienceRequirement}
                    onChange={(e) => setForm({ ...form, experienceRequirement: e.target.value })}
                    placeholder="e.g. Students / Freshers"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Graduation Batch (Only if Stated)</label>
                  <input
                    type="text"
                    value={form.graduationYear}
                    onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                    placeholder="Leave blank if not stated"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Application Deadline (Optional)</label>
                  <input
                    type="date"
                    value={form.applicationDeadline}
                    onChange={(e) => setForm({ ...form, applicationDeadline: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Multi-Category Selector (Searchable, Primary-Ordered & Empty/Retry Safe) */}
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-slate-200 font-bold text-xs flex flex-wrap items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span>Categories *</span>
                    <span className="text-[11px] text-slate-400 font-normal">
                      (Matched {categoryIds.length} category tags • first selected is Primary)
                    </span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => reloadCategories()}
                      disabled={categoriesLoading}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${categoriesLoading ? "animate-spin" : ""}`} />
                      <span>{categoriesLoading ? "Loading..." : "Refresh"}</span>
                    </button>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {categoryIds.length} selected
                    </span>
                  </div>
                </div>

                {localCategories.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      placeholder="Filter categories (e.g. AI/ML, Generative AI, Internship)..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-white text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}

                {categoriesLoadError && (
                  <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-800/70 text-rose-200 text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <span>{categoriesLoadError}</span>
                    <button
                      type="button"
                      onClick={() => reloadCategories()}
                      className="px-2.5 py-1 rounded-lg bg-rose-900 hover:bg-rose-800 text-white font-semibold text-[10px] cursor-pointer"
                    >
                      Retry Loading Categories
                    </button>
                  </div>
                )}

                {categoryMatchInfo && categoryMatchInfo.unmatchedCategories.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-700/50 text-amber-200 text-[11px] space-y-1">
                    <div className="font-semibold">
                      Unmatched Explicit Category Labels: {categoryMatchInfo.unmatchedCategories.join(", ")}
                    </div>
                    <div className="text-amber-300/80 text-[10px]">
                      Recognized labels were auto-selected below. Map any remaining specialty tags manually if applicable.
                    </div>
                  </div>
                )}

                {categoriesLoading && localCategories.length === 0 ? (
                  <div className="py-4 text-center text-slate-400 text-xs">
                    Loading canonical job categories...
                  </div>
                ) : localCategories.length === 0 ? (
                  <div className="py-4 px-3 rounded-xl bg-slate-900 border border-slate-800 text-center space-y-2">
                    <p className="text-slate-300 text-xs">
                      No job categories available to select yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => reloadCategories()}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Retry Loading Categories
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1 max-h-48 overflow-y-auto">
                    {localCategories
                      .filter((c) => {
                        const q = categorySearch.trim().toLowerCase();
                        return !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
                      })
                      .map((c) => {
                        const isSelected = categoryIds.includes(c.id);
                        const isPrimary = categoryIds[0] === c.id;
                        return (
                          <button
                            type="button"
                            key={c.id}
                            onClick={() => handleToggleCategory(c.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? isPrimary
                                  ? "bg-amber-500/20 text-amber-200 border-amber-500/50 shadow-sm"
                                  : "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                                : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                            }`}
                          >
                            {isSelected && <span>✓</span>}
                            <span>{c.name}</span>
                            {isPrimary && (
                              <span className="text-[9px] uppercase tracking-wider px-1 py-0.5 rounded bg-amber-500/30 text-amber-100 font-bold">
                                Primary
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Row 4: Salary & Logo Background */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                      <span>Salary / Stipend</span>
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">Verbatim Extracted</span>
                  </label>
                  <input
                    type="text"
                    value={form.salaryRange}
                    onChange={(e) => setForm({ ...form, salaryRange: e.target.value })}
                    placeholder="e.g. ₹12,00,000 - ₹18,00,000 / year or ₹30,000 / month"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* Logo Background Contrast & Live Preview */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Company Logo &amp; Preview</span>
                    </label>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {displayLogoUrl ? "✓ Logo Ready" : "Initials Preview"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Live Logo Preview Box */}
                    <div
                      className={`relative w-12 h-12 rounded-xl flex items-center justify-center p-1.5 shrink-0 overflow-hidden border transition-all ${
                        form.logoBackground === "DARK"
                          ? "bg-[#090d16] border-white/20"
                          : form.logoBackground === "TRANSPARENT"
                          ? "bg-slate-900/40 border-white/10"
                          : "bg-white border-slate-200 shadow-sm"
                      }`}
                      title={displayLogoUrl ? `Logo for ${displayCompanyName}` : "Initials fallback"}
                    >
                      {isFetchingLogo ? (
                        <RefreshCw className="w-4 h-4 text-indigo-400 animate-spin" />
                      ) : displayLogoUrl ? (
                        <img
                          src={displayLogoUrl}
                          alt={displayCompanyName}
                          className="max-h-full max-w-full object-contain"
                          onError={() => {
                            setForm((prev) => ({ ...prev, logoUrl: "" }));
                            setLogoFetchMessage("Logo failed to load");
                          }}
                        />
                      ) : (
                        <span
                          className={`font-mono font-black text-xs ${
                            form.logoBackground === "LIGHT" ? "text-slate-800" : "text-slate-300"
                          }`}
                        >
                          {initials}
                        </span>
                      )}
                    </div>

                    {/* Background selector buttons */}
                    <div className="grid grid-cols-3 gap-1.5 flex-1">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoBackground: "LIGHT" })}
                        className={`px-2 py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          form.logoBackground === "LIGHT"
                            ? "bg-white text-slate-900 border-white shadow-md ring-2 ring-indigo-500/50"
                            : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-white border border-slate-400" />
                        <span>White</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoBackground: "DARK" })}
                        className={`px-2 py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          form.logoBackground === "DARK"
                            ? "bg-slate-950 text-white border-indigo-500 shadow-md ring-2 ring-indigo-500/50"
                            : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-black border border-slate-600" />
                        <span>Dark</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoBackground: "TRANSPARENT" })}
                        className={`px-2 py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          form.logoBackground === "TRANSPARENT"
                            ? "bg-indigo-950/60 text-indigo-300 border-indigo-500 shadow-md ring-2 ring-indigo-500/50"
                            : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-transparent border border-dashed border-slate-400" />
                        <span>Glass</span>
                      </button>
                    </div>
                  </div>

                  {/* Logo Discovery, Upload & Manual URL Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={handleManualFetchLogo}
                      disabled={isFetchingLogo || (!form.websiteUrl && !form.newCompanyName && !form.companyId && !form.applicationUrl)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-950/80 border border-indigo-800 hover:border-indigo-600 text-indigo-300 text-[11px] font-semibold flex items-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      <span>{isFetchingLogo ? "Fetching..." : "Auto-Fetch Logo"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => logoFileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600 text-slate-300 text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-slate-400" />
                      <span>Upload Logo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowManualLogoInput(!showManualLogoInput)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        showManualLogoInput
                          ? "bg-indigo-950 text-indigo-300 border-indigo-700"
                          : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <Link2 className="w-3 h-3 text-slate-400" />
                      <span>{showManualLogoInput ? "Hide URL" : "Paste URL"}</span>
                    </button>

                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, logoUrl: "" }));
                          setLogoFetchMessage("Logo cleared");
                        }}
                        className="px-2 py-1 rounded-lg bg-rose-950/40 border border-rose-900/60 hover:border-rose-600 text-rose-300 text-[10px] flex items-center gap-1 transition-all cursor-pointer"
                        title="Remove custom logo and revert to initials"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                        <span>Clear</span>
                      </button>
                    )}

                    {logoFetchMessage && (
                      <span className="text-[10px] text-slate-400 font-medium ml-auto">
                        {logoFetchMessage}
                      </span>
                    )}
                  </div>

                  {/* Manual Paste Logo URL input */}
                  {showManualLogoInput && (
                    <div className="pt-1">
                      <input
                        type="url"
                        value={form.logoUrl}
                        onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                        placeholder="Paste direct logo image URL (https://... or data:image/...)"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Hidden Logo File Input */}
                  <input
                    ref={logoFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp,image/x-icon"
                    className="hidden"
                    onChange={handleLogoFileUpload}
                  />
                </div>
              </div>

              {/* Row 5: Application Mode & Destination */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-slate-200 font-bold text-xs">Application Method</label>
                  <span className="text-[10px] text-slate-400">
                    Determined from parsed link/email
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, applicationType: "EXTERNAL" })}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      form.applicationType === "EXTERNAL"
                        ? "bg-indigo-600 text-white border-indigo-500 shadow-md"
                        : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600"
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Career Portal URL</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setForm({ ...form, applicationType: "EMAIL" })}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      form.applicationType === "EMAIL"
                        ? "bg-emerald-600 text-white border-emerald-500 shadow-md"
                        : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600"
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Direct Email Application</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setForm({ ...form, applicationType: "REFERRAL_ONLY", hasReferral: true })}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      form.applicationType === "REFERRAL_ONLY"
                        ? "bg-amber-500 text-slate-950 font-black border-amber-400 shadow-md"
                        : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Exclusive Referral Only</span>
                  </button>
                </div>

                {form.applicationType === "EXTERNAL" && (
                  <div className="space-y-1 pt-1">
                    <label className="text-slate-300 text-xs font-medium">Official Application Link *</label>
                    <input
                      type="url"
                      required
                      value={form.applicationUrl}
                      onChange={(e) => setForm({ ...form, applicationUrl: e.target.value })}
                      placeholder="https://company.com/careers/job-123"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}

                {form.applicationType === "EMAIL" && (
                  <div className="space-y-1 pt-1">
                    <label className="text-slate-300 text-xs font-medium">Hiring / Application Email *</label>
                    <input
                      type="email"
                      required
                      value={form.applicationEmail}
                      onChange={(e) => setForm({ ...form, applicationEmail: e.target.value })}
                      placeholder="careers@company.com"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Row 6: About the Role */}
              <div className="space-y-1.5">
                <label className="text-slate-300 font-semibold flex items-center justify-between">
                  <span>About the Role / Overview *</span>
                  <span className="text-[10px] text-slate-500 font-mono">Preserved verbatim</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={form.aboutRole}
                  onChange={(e) => setForm({ ...form, aboutRole: e.target.value })}
                  placeholder="Overview of the opportunity..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3.5 text-white text-xs focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Row 7: Dynamic Sections Builder (Responsibilities, Qualifications, Skills, Custom) */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-200 font-bold text-xs flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Dynamic Job Sections &amp; Custom Modules</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {sections.length} sections organized from description
                  </span>
                </div>

                <JobSectionBuilder
                  sections={sections}
                  onChange={setSections}
                />
              </div>
            </div>

            {/* Sticky Action Footer */}
            <div className="px-4 sm:px-6 py-4 border-t border-slate-800 bg-slate-900 shrink-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5 text-slate-400" />
                  <span>Live Preview</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep("PASTE")}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                >
                  Edit Paste Text
                </button>

                <LoadingButton
                  type="submit"
                  isLoading={submitting}
                  loadingText="Publishing..."
                  variant="primary"
                  className="px-6 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Publish Opportunity</span>
                </LoadingButton>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Live Preview Modal */}
      {showPreview && (
        <JobDetailLivePreviewModal
          isOpen={true}
          onClose={() => setShowPreview(false)}
          jobData={{
            title: form.title,
            companyName: selectedCompany?.name || form.newCompanyName || "Company",
            location: form.location.trim() || "Location Not Specified",
            workMode: form.workMode,
            employmentType: form.employmentType,
            experienceLevel: form.experienceLevel,
            salaryRange: form.salaryRange,
            aboutRole: form.aboutRole,
            hasReferral: form.hasReferral,
            referralNote: form.referralNote,
            applicationType: form.applicationType,
            applicationUrl: form.applicationUrl,
            applicationEmail: form.applicationEmail,
            logoUrl: form.logoUrl || selectedCompany?.logoUrl || undefined,
            logoBackground: form.logoBackground,
            sections: sections,
          }}
        />
      )}
    </div>
  );
}
