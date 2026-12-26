"use client";

import React, { useState } from "react";
import {
  X,
  Building2,
  MapPin,
  Briefcase,
  Clock,
  Sparkles,
  ExternalLink,
  Laptop,
  Smartphone,
  Eye,
  CheckCircle2,
  Mail,
  Bell,
} from "lucide-react";
import { JobSectionConfig, getJobSectionIcon } from "@/lib/data/jobSections";
import {
  formatJobEmploymentType,
  formatJobExperience,
  formatJobWorkMode,
} from "@/lib/data/jobFormatters";

export interface JobDetailLivePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobData: {
    title: string;
    companyName: string;
    location: string;
    workMode: string;
    streetAddress?: string;
    addressLocality?: string;
    addressRegion?: string;
    postalCode?: string;
    addressCountry?: string;
    applicantLocationRequirements?: string;
    employmentType: string;
    experienceLevel: string;
    experienceRequirement?: string;
    salaryRange?: string;
    aboutRole: string;
    hasReferral?: boolean;
    referralNote?: string;
    applicationType?: string;
    applicationUrl?: string;
    applicationEmail?: string;
    logoUrl?: string;
    logoBackground?: string;
    sections: JobSectionConfig[];
  };
}

export function JobDetailLivePreviewModal({
  isOpen,
  onClose,
  jobData,
}: JobDetailLivePreviewModalProps) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  if (!isOpen) return null;

  const visibleSections = jobData.sections
    .filter((s) => s.isVisible)
    .filter((s) => {
      if (s.contentType === "text") return Boolean(s.content?.trim());
      return Array.isArray(s.items) && s.items.length > 0;
    })
    .sort((a, b) => a.order - b.order);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-5xl h-[92vh] bg-[#05070e] border border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Top Control Bar */}
        <div className="p-4 bg-slate-900/80 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">Live Job Preview</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-mono font-bold uppercase">
                  Data-Driven View
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Preview how this job opportunity and its custom sections appear to candidates
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Viewport switch */}
            <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-950 border border-white/10 rounded-xl">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewport === "desktop"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewport === "mobile"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center bg-[#070913]">
          <div
            className={`transition-all duration-300 w-full space-y-6 ${
              viewport === "mobile"
                ? "max-w-[420px] border border-slate-700/60 rounded-3xl p-4 bg-[#090b14]/90 shadow-2xl my-auto"
                : "max-w-4xl"
            }`}
          >
            {/* Header Hero Card */}
            <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-5 shadow-2xl relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {jobData.logoUrl && (
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center p-1 border overflow-hidden shrink-0 ${
                          jobData.logoBackground === "DARK"
                            ? "bg-[#090d16] border-white/20"
                            : jobData.logoBackground === "TRANSPARENT"
                            ? "bg-slate-900/40 border-white/10"
                            : "bg-white border-slate-200"
                        }`}
                      >
                        <img
                          src={jobData.logoUrl}
                          alt={jobData.companyName || "Logo"}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    )}
                    <span className="px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-bold">
                      {jobData.companyName || "Company Name"}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-medium">
                      {formatJobEmploymentType(jobData.employmentType).positionType}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-medium">
                      {formatJobWorkMode(jobData.workMode)}
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {jobData.title || "Job Title"}
                  </h1>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-1">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                      <span>{jobData.location || "Location Not Specified"}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{formatJobExperience({ experienceLevel: jobData.experienceLevel, experienceRequirement: jobData.experienceRequirement })}</span>
                    </span>
                    {jobData.salaryRange && (
                      <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                        <span>{jobData.salaryRange}</span>
                      </span>
                    )}
                    {jobData.workMode === "REMOTE" ? (
                      <span className="text-[11px] text-indigo-300 font-mono">
                        🌐 Remote ({jobData.applicantLocationRequirements || "India"})
                      </span>
                    ) : (jobData.addressRegion || jobData.streetAddress) ? (
                      <span className="text-[11px] text-slate-400 font-mono">
                        📍 {[jobData.streetAddress, jobData.addressLocality, jobData.addressRegion, jobData.postalCode].filter(Boolean).join(", ")}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Apply Button Simulation */}
                <div className="shrink-0">
                  {jobData.applicationType === "REFERRAL_ONLY" ? (
                    <button
                      type="button"
                      disabled
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/25 flex items-center gap-2 opacity-90 cursor-default"
                    >
                      <Bell className="w-3.5 h-3.5 fill-current" />
                      <span>Request Referral Pass</span>
                    </button>
                  ) : jobData.applicationType === "EMAIL" ? (
                    <button
                      type="button"
                      disabled
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center gap-2 opacity-90 cursor-default"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Apply via Email</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 flex items-center gap-2 opacity-90 cursor-default"
                    >
                      <span>Apply on Company Portal</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* About the Role */}
            {jobData.aboutRole?.trim() && (
              <section className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-4 shadow-xl">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-indigo-400" />
                  <span>About the Role</span>
                </h2>
                <div className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line space-y-3">
                  {jobData.aboutRole}
                </div>
              </section>
            )}

            {/* Dynamic Custom Sections in Saved Order */}
            {visibleSections.map((sec) => {
              const IconComp = getJobSectionIcon(sec.icon);

              return (
                <section
                  key={sec.id}
                  className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-4 shadow-xl"
                >
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <IconComp className="w-5 h-5 text-indigo-400" />
                    <span>{sec.title}</span>
                  </h2>

                  {/* List Content */}
                  {sec.contentType === "list" && (
                    <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
                      {sec.items.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2 shrink-0" />
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Tags Content */}
                  {sec.contentType === "tags" && (
                    <div className="flex flex-wrap gap-2">
                      {sec.items.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Text Content */}
                  {sec.contentType === "text" && (
                    <div className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line space-y-2">
                      {sec.content}
                    </div>
                  )}
                </section>
              );
            })}

            {visibleSections.length === 0 && !jobData.aboutRole?.trim() && (
              <div className="py-12 text-center text-slate-500 text-sm">
                No description sections authored yet. Add responsibilities or custom sections in the builder.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-900/80 border-t border-white/10 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <span>{visibleSections.length} visible sections rendered</span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition-colors cursor-pointer"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );
}
