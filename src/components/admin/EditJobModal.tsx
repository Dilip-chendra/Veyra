"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Save,
  Building2,
  Calendar,
  DollarSign,
  MapPin,
  Link as LinkIcon,
  Bell,
  Star,
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  Eye,
  Mail,
  Sparkles,
} from "lucide-react";
import {
  parseJobSections,
  syncSectionsToJobData,
  JobSectionConfig,
} from "@/lib/data/jobSections";
import {
  INDIAN_STATES,
  isValidPostalCode,
} from "@/lib/data/jobPostalAddress";
import { JobSectionBuilder } from "./JobSectionBuilder";
import { JobDetailLivePreviewModal } from "./JobDetailLivePreviewModal";
import { LoadingButton } from "@/components/ui/loading";

export interface EditJobModalProps {
  job: any;
  companies: any[];
  categories: any[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedJob: any, message: string) => void;
}

function getInitialCategoryIds(j: any): string[] {
  if (j?.categories) {
    try {
      const parsed = typeof j.categories === "string" ? JSON.parse(j.categories) : j.categories;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((c: any) => c.id || c).filter(Boolean);
      }
    } catch {}
  }
  return j?.categoryId ? [j.categoryId] : [];
}

export function EditJobModal(props: EditJobModalProps) {
  if (!props.isOpen || !props.job) return null;
  return <EditJobModalContent {...props} job={props.job} />;
}

function EditJobModalContent({
  job,
  companies,
  categories,
  isOpen,
  onClose,
  onSuccess,
}: EditJobModalProps) {
  const [categoryIds, setCategoryIds] = useState<string[]>(() => getInitialCategoryIds(job));

  const [form, setForm] = useState({
    title: job.title || "",
    slug: job.slug || "",
    companyId: job.companyId || "",
    logoBackground: job.logoBackground || job.company?.logoBackground || "LIGHT",
    categoryId: job.categoryId || "",
    location: job.location || "",
    workMode: job.workMode || "ONSITE",
    streetAddress: job.streetAddress || "",
    addressLocality: job.addressLocality || "",
    addressRegion: job.addressRegion || "",
    postalCode: job.postalCode || "",
    addressCountry: job.addressCountry || "IN",
    applicantLocationRequirements: job.applicantLocationRequirements || "India",
    employmentType: job.employmentType || "FULL_TIME",
    experienceLevel: job.experienceLevel || "FRESHER",
    experienceRequirement: job.experienceRequirement || "",
    salaryRange: job.salaryRange || "",
    salaryCurrency: job.salaryCurrency || "INR",
    applicationType: job.applicationType || "EXTERNAL",
    applicationUrl: job.applicationUrl || "",
    applicationEmail: job.applicationEmail || "",
    applicationDeadline: job.applicationDeadline
      ? new Date(job.applicationDeadline).toISOString().split("T")[0]
      : "",
    aboutRole: job.aboutRole || "",
    responsibilitiesText: "",
    skillsText: "",
    qualificationsText: "",
    preferredQualsText: "",
    benefitsText: "",
    status: job.status || "PUBLISHED",
    featured: Boolean(job.featured),
    hasReferral: Boolean(job.hasReferral),
    referralNote: job.referralNote || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sections, setSections] = useState<JobSectionConfig[]>(() =>
    parseJobSections(job, { includeEmpty: true })
  );
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    setSections(parseJobSections(job, { includeEmpty: true }));
    setCategoryIds(getInitialCategoryIds(job));
    setForm({
      title: job.title || "",
      slug: job.slug || "",
      companyId: job.companyId || "",
      logoBackground: job.logoBackground || job.company?.logoBackground || "LIGHT",
      categoryId: job.categoryId || "",
      location: job.location || "",
      workMode: job.workMode || "ONSITE",
      streetAddress: job.streetAddress || "",
      addressLocality: job.addressLocality || "",
      addressRegion: job.addressRegion || "",
      postalCode: job.postalCode || "",
      addressCountry: job.addressCountry || "IN",
      applicantLocationRequirements: job.applicantLocationRequirements || "India",
      employmentType: job.employmentType || "FULL_TIME",
      experienceLevel: job.experienceLevel || "FRESHER",
      experienceRequirement: job.experienceRequirement || "",
      salaryRange: job.salaryRange || "",
      salaryCurrency: job.salaryCurrency || "INR",
      applicationType: job.applicationType || "EXTERNAL",
      applicationUrl: job.applicationUrl || "",
      applicationEmail: job.applicationEmail || "",
      applicationDeadline: job.applicationDeadline
        ? new Date(job.applicationDeadline).toISOString().split("T")[0]
        : "",
      aboutRole: job.aboutRole || "",
      responsibilitiesText: "",
      skillsText: "",
      qualificationsText: "",
      preferredQualsText: "",
      benefitsText: "",
      status: job.status || "PUBLISHED",
      featured: Boolean(job.featured),
      hasReferral: Boolean(job.hasReferral),
      referralNote: job.referralNote || "",
    });
    setError(null);
  }, [job]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.aboutRole.trim()) {
      setError("Job Title and About the Role are required.");
      return;
    }

    const finalCategoryIds = categoryIds.length > 0 ? categoryIds : (form.categoryId ? [form.categoryId] : []);
    if (finalCategoryIds.length === 0) {
      setError("Please select at least one category for this job.");
      return;
    }

    if (form.applicationType === "EXTERNAL" && !form.applicationUrl.trim()) {
      setError("Please provide the external application URL, or switch to Direct Email or Exclusive Referral mode.");
      return;
    }

    if (form.applicationType === "EMAIL" && !form.applicationEmail.trim()) {
      setError("Please provide the application email address.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const synced = syncSectionsToJobData(sections);

      const payload: any = {
        title: form.title.trim(),
        slug: form.slug.trim(),
        companyId: form.companyId,
        categoryId: finalCategoryIds[0],
        categoryIds: finalCategoryIds,
        location: form.location.trim(),
        workMode: form.workMode,
        streetAddress: form.streetAddress.trim() || null,
        addressLocality: form.addressLocality.trim() || null,
        addressRegion: form.addressRegion.trim() || null,
        postalCode: form.postalCode.trim() || null,
        addressCountry: form.addressCountry.trim() || "IN",
        applicantLocationRequirements: form.applicantLocationRequirements.trim() || "India",
        employmentType: form.employmentType,
        experienceLevel: form.experienceLevel,
        experienceRequirement: form.experienceRequirement.trim() || null,
        salaryRange: form.salaryRange.trim() || null,
        salaryCurrency: form.salaryCurrency,
        logoBackground: form.logoBackground,
        applicationType: form.applicationType,
        applicationUrl: form.applicationType === "EXTERNAL" ? form.applicationUrl.trim() || null : null,
        applicationEmail: form.applicationType === "EMAIL" ? form.applicationEmail.trim() || null : null,
        applicationDeadline: form.applicationDeadline ? form.applicationDeadline : null,
        aboutRole: form.aboutRole.trim(),
        customSections: sections,
        responsibilities: JSON.parse(synced.responsibilities),
        requiredQualifications: JSON.parse(synced.requiredQualifications),
        preferredQualifications: JSON.parse(synced.preferredQualifications),
        requiredSkills: JSON.parse(synced.requiredSkills),
        benefits: JSON.parse(synced.benefits),
        status: form.status,
        featured: form.featured,
        hasReferral: form.applicationType === "REFERRAL_ONLY" ? true : form.hasReferral,
        referralNote: form.applicationType === "REFERRAL_ONLY" || form.hasReferral ? form.referralNote.trim() || null : null,
      };

      const res = await fetch(`/api/admin/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update job details.");
      }

      onSuccess(
        data.job,
        `Job "${form.title}" updated successfully! Changes synced to SEO index.`
      );
      onClose();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-6">
      <div className="max-w-3xl w-full my-auto max-h-[92vh] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900 shrink-0">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <span>Edit Job Opportunity</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-950 border border-indigo-800 text-indigo-300">
                {job.company?.name || "Company"}
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Update details, application rules, deadline, or status. URL slug changes create 301 redirects automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition text-lg font-bold"
          >
            &times;
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-300 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form
          id="edit-job-form"
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto space-y-5 flex-1 text-xs"
        >
          {/* Row 1: Title & Slug */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Job Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold flex items-center justify-between">
                <span>URL Slug *</span>
                <span className="text-[10px] text-slate-500 font-mono">301 Redirect Guard</span>
              </label>
              <input
                type="text"
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white font-mono text-xs"
              />
            </div>
          </div>

          {/* Row 2: Company */}
          <div className="space-y-1.5">
            <label className="text-slate-300 font-semibold">Company *</label>
            <select
              value={form.companyId}
              onChange={(e) => setForm({ ...form, companyId: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Company Logo Background Setting */}
          <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Company Logo Background</span>
                </label>
                <p className="text-[11px] text-slate-400">
                  Select background contrast to ensure logos are clearly visible (e.g. White for dark logos like BINOCS, Dark for white logos like Atlassian).
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-1">
              {/* 3-Option Toggle Buttons */}
              <div className="grid grid-cols-3 gap-2 flex-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoBackground: "LIGHT" })}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    form.logoBackground === "LIGHT"
                      ? "bg-white text-slate-900 border-white shadow-md ring-2 ring-indigo-500/50"
                      : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-400" />
                  <span>White</span>
                </button>

                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoBackground: "DARK" })}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    form.logoBackground === "DARK"
                      ? "bg-slate-950 text-white border-indigo-500 shadow-md ring-2 ring-indigo-500/50"
                      : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-black border border-slate-600" />
                  <span>Dark</span>
                </button>

                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoBackground: "TRANSPARENT" })}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    form.logoBackground === "TRANSPARENT"
                      ? "bg-indigo-950/60 text-indigo-300 border-indigo-500 shadow-md ring-2 ring-indigo-500/50"
                      : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-transparent border border-dashed border-slate-400" />
                  <span>Glass</span>
                </button>
              </div>

              {/* Live Preview of the Logo */}
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
                <span className="text-[11px] text-slate-400 font-medium">Preview:</span>
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center p-1.5 overflow-hidden transition-all duration-200 ${
                    form.logoBackground === "DARK"
                      ? "bg-[#090d16] border-white/10"
                      : form.logoBackground === "TRANSPARENT"
                      ? "bg-slate-900/40 border-white/5"
                      : "bg-white border-slate-200 shadow-sm"
                  }`}
                >
                  {(companies.find((c) => c.id === form.companyId)?.logoUrl || job.company?.logoUrl) ? (
                    <img
                      src={companies.find((c) => c.id === form.companyId)?.logoUrl || job.company?.logoUrl}
                      alt={companies.find((c) => c.id === form.companyId)?.name || job.company?.name || "Logo"}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span
                      className={`font-black text-xs ${
                        form.logoBackground === "LIGHT" ? "text-slate-900" : "text-white"
                      }`}
                    >
                      {(companies.find((c) => c.id === form.companyId)?.name || job.company?.name || "CO").slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Category Selection */}
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                  <span>Categories *</span>
                  <span className="text-slate-400 font-normal text-[11px]">(Click tags to select multiple)</span>
                </label>
                <p className="text-[11px] text-slate-400">
                  Tag this opening across multiple categories. The first selected tag is primary.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono text-[10px]">
                {categoryIds.length} Selected
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {categories.map((cat) => {
                const isSelected = categoryIds.includes(cat.id);
                const isPrimary = categoryIds[0] === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryIds((prev) => {
                        if (prev.includes(cat.id)) {
                          if (prev.length === 1) return prev;
                          const updated = prev.filter((id) => id !== cat.id);
                          setForm((f) => ({ ...f, categoryId: updated[0] || "" }));
                          return updated;
                        } else {
                          const updated = [...prev, cat.id];
                          setForm((f) => ({ ...f, categoryId: updated[0] || cat.id }));
                          return updated;
                        }
                      });
                    }}
                    className={`px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? isPrimary
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
                          : "bg-indigo-600/30 text-indigo-200 border border-indigo-500/40"
                        : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-white hover:border-slate-700"
                    }`}
                  >
                    {isSelected && (
                      <span className={`w-1.5 h-1.5 rounded-full ${isPrimary ? "bg-amber-400" : "bg-indigo-400"}`} />
                    )}
                    <span>{cat.name}</span>
                    {isPrimary && (
                      <span className="text-[9px] uppercase tracking-wider px-1 py-0.2 rounded bg-amber-500/30 text-amber-200 ml-0.5 font-bold">
                        Primary
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Work Mode, Employment Type, Experience Level, Status */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-slate-400 font-medium text-[11px]">Work Mode</label>
              <select
                value={form.workMode}
                onChange={(e) => setForm({ ...form, workMode: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
              >
                <option value="ONSITE">On-site</option>
                <option value="HYBRID">Hybrid</option>
                <option value="REMOTE">Remote</option>
                <option value="NOT_SPECIFIED">Work Mode Not Specified</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 font-medium text-[11px]">Employment Type</label>
              <select
                value={form.employmentType}
                onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
              >
                <option value="FULL_TIME">Full Time</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="PART_TIME">Part Time</option>
                <option value="CONTRACT">Contract</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 font-medium text-[11px]">Experience</label>
              <select
                value={form.experienceLevel}
                onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
              >
                <option value="FRESHER">Students / Freshers</option>
                <option value="ZERO_TO_ONE">0–1 Years</option>
                <option value="ONE_TO_THREE">1–3 Years</option>
                <option value="THREE_TO_FIVE">3–5 Years</option>
                <option value="FIVE_PLUS">5+ Years</option>
                <option value="NOT_SPECIFIED">Experience Not Specified</option>
                <option value="ENTRY">Entry (1-3 yrs)</option>
                <option value="MID">Mid (3-5 yrs)</option>
                <option value="SENIOR">Senior (5+ yrs)</option>
                <option value="LEAD">Lead / Architect</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 font-medium text-[11px]">Listing Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-emerald-400 font-bold"
              >
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="PAUSED">PAUSED</option>
                <option value="CLOSED">CLOSED</option>
                <option value="ARCHIVED">ARCHIVED</option>
                <option value="DELETED">DELETED</option>
              </select>
            </div>
          </div>

          {/* Row 4: Location & Structured Address Card (Google JobPosting Compliance) */}
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Location & Structured Address
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-medium">
                  Google JobPosting
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {form.workMode === "REMOTE" ? "100% Remote / Telecommute" : "Onsite / Hybrid Workplace"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-300 text-[11px] font-semibold">Display Location *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bengaluru, India or Remote, India"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                />
                <p className="text-[10px] text-slate-500">Summary location shown on cards and page header.</p>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 text-[11px] font-semibold">Salary / Stipend</label>
                <input
                  type="text"
                  placeholder="e.g. ₹12,00,000 - ₹18,00,000 / year"
                  value={form.salaryRange}
                  onChange={(e) => setForm({ ...form, salaryRange: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            {form.workMode === "REMOTE" ? (
              <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/20 space-y-2">
                <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Google Remote JobPosting Schema (TELECOMMUTE)</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Per Google Search Central guidelines, 100% remote listings omit physical street addresses and emit <code className="text-indigo-300 bg-indigo-950/60 px-1 py-0.5 rounded">jobLocationType: "TELECOMMUTE"</code> with applicant country requirements.
                </p>
                <div className="pt-1">
                  <label className="text-slate-300 text-[11px] font-medium block mb-1">
                    Applicant Country / Region Requirement
                  </label>
                  <input
                    type="text"
                    placeholder="India"
                    value={form.applicantLocationRequirements}
                    onChange={(e) => setForm({ ...form, applicantLocationRequirements: e.target.value })}
                    className="w-full max-w-xs bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-1 border-t border-slate-800/80">
                <div className="text-[11px] text-slate-400">
                  PostalAddress properties for Google Search Console (resolves missing streetAddress, addressRegion, postalCode):
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 text-[11px] font-medium flex items-center justify-between">
                    <span>Street Address (Optional — only if official building/campus is known)</span>
                    <span className="text-slate-500 text-[10px]">Leave blank if unverified</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. John F. Welch Technology Centre, EPIP Phase II, Whitefield"
                    value={form.streetAddress}
                    onChange={(e) => setForm({ ...form, streetAddress: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-300 text-[11px] font-medium">City / Locality</label>
                    <input
                      type="text"
                      placeholder="e.g. Bengaluru"
                      value={form.addressLocality}
                      onChange={(e) => setForm({ ...form, addressLocality: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-300 text-[11px] font-medium">State / Region</label>
                    <input
                      type="text"
                      placeholder="e.g. Karnataka"
                      list="indian-states-list-edit"
                      value={form.addressRegion}
                      onChange={(e) => setForm({ ...form, addressRegion: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                    <datalist id="indian-states-list-edit">
                      {INDIAN_STATES.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-300 text-[11px] font-medium flex items-center justify-between">
                      <span>Postal / PIN Code</span>
                      {form.postalCode && !isValidPostalCode(form.postalCode, form.addressCountry) && (
                        <span className="text-amber-400 text-[10px]">Must be 6 digits</span>
                      )}
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      placeholder="e.g. 560066"
                      value={form.postalCode}
                      onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                      className={`w-full bg-slate-950 border rounded-xl px-3 py-1.5 text-xs text-white ${
                        form.postalCode && !isValidPostalCode(form.postalCode, form.addressCountry)
                          ? "border-amber-500"
                          : "border-slate-700"
                      }`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>Country: <strong className="text-slate-300">{form.addressCountry || "IN"}</strong></span>
                  <span className="text-emerald-400/90 font-mono text-[10px]">
                    Structured: {[form.streetAddress, form.addressLocality, form.addressRegion, form.postalCode, form.addressCountry || "IN"].filter(Boolean).join(", ") || "City & Region"}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Row 5: Application Flow Mode & Destination */}
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
            <div>
              <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                <span>Application Mode & Flow *</span>
              </label>
              <p className="text-[11px] text-slate-400">
                Configure how candidates apply: external career URL, direct email, or exclusive Veyrai referral.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setForm({ ...form, applicationType: "EXTERNAL" })}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  form.applicationType === "EXTERNAL"
                    ? "bg-indigo-600/20 border-indigo-500 text-white shadow-sm"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-indigo-300 mb-0.5">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Career Portal URL</span>
                </div>
                <p className="text-[10px] text-slate-400">External ATS or site</p>
              </button>

              <button
                type="button"
                onClick={() => setForm({ ...form, applicationType: "EMAIL" })}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  form.applicationType === "EMAIL"
                    ? "bg-emerald-600/20 border-emerald-500 text-white shadow-sm"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-300 mb-0.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>Direct Email</span>
                </div>
                <p className="text-[10px] text-slate-400">Apply via mailto</p>
              </button>

              <button
                type="button"
                onClick={() => setForm({ ...form, applicationType: "REFERRAL_ONLY", hasReferral: true })}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  form.applicationType === "REFERRAL_ONLY"
                    ? "bg-amber-600/20 border-amber-500 text-white shadow-sm"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-amber-300 mb-0.5">
                  <Bell className="w-3.5 h-3.5" />
                  <span>Exclusive Referral</span>
                </div>
                <p className="text-[10px] text-slate-400">Veyrai Referral Pass</p>
              </button>
            </div>

            {form.applicationType === "EXTERNAL" && (
              <div className="space-y-1">
                <label className="text-slate-300 font-semibold text-xs flex items-center justify-between">
                  <span>Application URL *</span>
                  <span className="text-[10px] text-slate-400">ATS or career link</span>
                </label>
                <input
                  type="url"
                  placeholder="https://company.com/careers/job/..."
                  value={form.applicationUrl}
                  onChange={(e) => setForm({ ...form, applicationUrl: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
                />
              </div>
            )}

            {form.applicationType === "EMAIL" && (
              <div className="space-y-1">
                <label className="text-slate-300 font-semibold text-xs flex items-center justify-between">
                  <span>Application Email *</span>
                  <span className="text-[10px] text-slate-400">Resumes sent here</span>
                </label>
                <input
                  type="email"
                  placeholder="careers@company.com"
                  value={form.applicationEmail}
                  onChange={(e) => setForm({ ...form, applicationEmail: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
                />
              </div>
            )}

            {form.applicationType === "REFERRAL_ONLY" && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-semibold mb-0.5">Exclusive Referral Opportunity Flow:</strong>
                  <span>External redirect is disabled. Candidates will review requirements and apply directly through Veyrai&apos;s verified Referral Pass flow.</span>
                </div>
              </div>
            )}
          </div>

          {/* Row 6: Application Deadline (Google SEO compliant) */}
          <div className="space-y-1">
            <label className="text-slate-300 font-semibold flex items-center justify-between">
              <span>Application Deadline (Optional)</span>
              <span className="text-[10px] text-amber-400">Used as validThrough in Google Jobs</span>
            </label>
            <input
              type="date"
              value={form.applicationDeadline}
              onChange={(e) => setForm({ ...form, applicationDeadline: e.target.value })}
              className="w-full sm:w-1/2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
            />
          </div>

          {/* Row 7: About the Role */}
          <div className="space-y-1.5">
            <label className="text-slate-300 font-semibold">About the Role *</label>
            <textarea
              required
              rows={4}
              value={form.aboutRole}
              onChange={(e) => setForm({ ...form, aboutRole: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white text-xs leading-relaxed"
            />
          </div>

          {/* Dynamic Job Description Builder & Custom Sections */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Job Description Sections &amp; Custom Icons</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-mono">
                    {sections.length} Sections
                  </span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Configure responsibilities, qualifications, custom sections, and custom icons specifically for this role.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Live Preview</span>
              </button>
            </div>

            <JobSectionBuilder sections={sections} onChange={setSections} />
          </div>

          {/* Row 10: Referral & Featured Controls */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            {form.applicationType === "REFERRAL_ONLY" ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-amber-300 font-semibold text-xs">
                    Exclusive Referral Opportunity Active (Direct Veyrai Referral Pass)
                  </span>
                </div>
                <div>
                  <label className="text-slate-400 font-medium block mb-1 text-[11px]">
                    Referral Instructions or Screen Notes (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Direct senior engineer referral available on request"
                    value={form.referralNote}
                    onChange={(e) => setForm({ ...form, referralNote: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.hasReferral}
                      onChange={(e) => setForm({ ...form, hasReferral: e.target.checked })}
                      className="rounded text-emerald-500 focus:ring-emerald-500"
                    />
                    <span className="text-emerald-300 font-semibold text-xs flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Referral Active / Alarm Badge</span>
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="rounded text-amber-500 focus:ring-amber-500"
                    />
                    <span className="text-amber-300 font-semibold text-xs flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      <span>Featured Opening</span>
                    </span>
                  </label>
                </div>

                {form.hasReferral && (
                  <div>
                    <label className="text-slate-400 font-medium block mb-1 text-[11px]">
                      Referral Note / Guidance
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Direct senior engineer referral available on request"
                      value={form.referralNote}
                      onChange={(e) => setForm({ ...form, referralNote: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </form>

        {/* Sticky Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="px-4 py-2 rounded-xl bg-indigo-950 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>

          <LoadingButton
            type="submit"
            form="edit-job-form"
            isLoading={loading}
            loadingText="Saving Changes..."
            variant="primary"
            size="sm"
            icon={Save}
            className="px-6 py-2 font-bold text-xs shadow-md shadow-indigo-600/30"
          >
            Save Changes
          </LoadingButton>
        </div>
      </div>

      {/* Live Preview Modal */}
      {isPreviewOpen && (
        <JobDetailLivePreviewModal
          isOpen={true}
          onClose={() => setIsPreviewOpen(false)}
          jobData={{
            title: form.title,
            companyName: job.company?.name || "Company",
            location: form.location,
            workMode: form.workMode,
            streetAddress: form.streetAddress,
            addressLocality: form.addressLocality,
            addressRegion: form.addressRegion,
            postalCode: form.postalCode,
            addressCountry: form.addressCountry,
            applicantLocationRequirements: form.applicantLocationRequirements,
            employmentType: form.employmentType,
            experienceLevel: form.experienceLevel,
            experienceRequirement: form.experienceRequirement,
            salaryRange: form.salaryRange,
            aboutRole: form.aboutRole,
            hasReferral: form.applicationType === "REFERRAL_ONLY" ? true : form.hasReferral,
            referralNote: form.referralNote,
            applicationType: form.applicationType,
            applicationUrl: form.applicationType === "EXTERNAL" ? form.applicationUrl : undefined,
            applicationEmail: form.applicationType === "EMAIL" ? form.applicationEmail : undefined,
            sections,
          }}
        />
      )}
    </div>
  );
}
