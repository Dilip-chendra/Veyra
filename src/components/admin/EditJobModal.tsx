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

export interface EditJobModalProps {
  job: any;
  companies: any[];
  categories: any[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedJob: any, message: string) => void;
}

export function EditJobModal({
  job,
  companies,
  categories,
  isOpen,
  onClose,
  onSuccess,
}: EditJobModalProps) {
  if (!isOpen || !job) return null;

  const [form, setForm] = useState({
    title: job.title || "",
    slug: job.slug || "",
    companyId: job.companyId || "",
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
    setForm({
      title: job.title || "",
      slug: job.slug || "",
      companyId: job.companyId || "",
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

    setLoading(true);
    setError(null);

    try {
      const synced = syncSectionsToJobData(sections);

      const payload: any = {
        title: form.title.trim(),
        slug: form.slug.trim(),
        companyId: form.companyId,
        categoryId: form.categoryId,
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
        applicationType: form.applicationType,
        applicationUrl: form.applicationUrl.trim() || null,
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
        hasReferral: form.hasReferral,
        referralNote: form.hasReferral ? form.referralNote.trim() || null : null,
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

          {/* Row 2: Company & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Category *</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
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
                <option value="ONSITE">Onsite</option>
                <option value="HYBRID">Hybrid</option>
                <option value="REMOTE">Remote</option>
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
                <option value="FRESHER">Fresher (0-1 yrs)</option>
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
                <option value="ARCHIVED">ARCHIVED</option>
                <option value="TRASH">TRASH</option>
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

          {/* Row 5: Application Journey & Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-slate-400 font-medium text-[11px]">Application Type</label>
              <select
                value={form.applicationType}
                onChange={(e) => setForm({ ...form, applicationType: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
              >
                <option value="EXTERNAL">External Employer Portal</option>
                <option value="DIRECT_VEYRAI">Direct On Veyrai (directApply)</option>
              </select>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="text-slate-400 font-medium text-[11px]">Application URL</label>
              <input
                type="url"
                placeholder="https://company.com/careers/job/..."
                value={form.applicationUrl}
                onChange={(e) => setForm({ ...form, applicationUrl: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasReferral}
                  onChange={(e) => setForm({ ...form, hasReferral: e.target.checked })}
                  className="rounded text-emerald-500 focus:ring-emerald-500"
                />
                <span className="text-emerald-300 font-semibold text-xs flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" />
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

          <button
            type="submit"
            form="edit-job-form"
            disabled={loading}
            className="px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </>
            )}
          </button>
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
            hasReferral: form.hasReferral,
            referralNote: form.referralNote,
            applicationType: form.applicationType,
            applicationUrl: form.applicationUrl,
            sections,
          }}
        />
      )}
    </div>
  );
}
