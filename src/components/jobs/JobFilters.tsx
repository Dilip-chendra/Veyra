"use client";

import React from "react";
import { Filter, X, RotateCcw, Bell } from "lucide-react";

export interface JobFilterValues {
  category?: string;
  companySlug?: string;
  workMode?: string;
  employmentType?: string;
  experienceLevel?: string;
  hasReferral?: boolean;
  sortBy?: "newest" | "deadline" | "popular";
}

export interface JobFiltersProps {
  values: JobFilterValues;
  categories: { id: string; name: string; slug: string; _count?: { jobs: number } }[];
  onChange: (newValues: Partial<JobFilterValues>) => void;
  onReset: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export function JobFilters({
  values,
  categories,
  onChange,
  onReset,
  isOpenMobile = false,
  onCloseMobile,
}: JobFiltersProps) {
  const content = (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div className="flex items-center gap-2 text-white font-bold text-sm">
          <Filter className="w-4 h-4 text-indigo-400" />
          <span>Filter Opportunities</span>
        </div>
        <button
          onClick={onReset}
          className="text-xs text-slate-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Referral Opening Filter */}
      <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 border border-amber-500/30">
        <label className="flex items-center justify-between cursor-pointer">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Bell className="w-3.5 h-3.5 animate-bounce fill-amber-400/20" />
            </div>
            <div>
              <div className="text-xs font-bold text-amber-300">Referral Openings</div>
              <div className="text-[10px] text-amber-400/80">Alumni & employee referrals</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(values.hasReferral)}
            onChange={(e) => onChange({ hasReferral: e.target.checked ? true : undefined })}
            className="w-4 h-4 rounded bg-slate-900 border-amber-500/40 text-amber-500 focus:ring-0 cursor-pointer"
          />
        </label>
      </div>

      {/* Sort By */}
      <div className="space-y-2.5">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Sort By
        </label>
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900 border border-white/10">
          {[
            { id: "newest", label: "Newest" },
            { id: "deadline", label: "Deadline" },
            { id: "popular", label: "Popular" },
          ].map((sort) => (
            <button
              key={sort.id}
              onClick={() => onChange({ sortBy: sort.id as any })}
              className={`py-1.5 px-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all truncate ${
                values.sortBy === sort.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {sort.label}
            </button>
          ))}
        </div>
      </div>

      {/* Work Mode */}
      <div className="space-y-2.5">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Work Mode
        </label>
        <div className="space-y-1.5">
          {[
            { id: "ALL", label: "All Modes" },
            { id: "REMOTE", label: "Remote (Work From Anywhere)" },
            { id: "HYBRID", label: "Hybrid" },
            { id: "ONSITE", label: "Onsite" },
          ].map((mode) => (
            <button
              key={mode.id}
              onClick={() => onChange({ workMode: mode.id })}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                (values.workMode || "ALL") === mode.id
                  ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/30"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
              }`}
            >
              <span>{mode.label}</span>
              {(values.workMode || "ALL") === mode.id && (
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Employment Type */}
      <div className="space-y-2.5">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Employment Type
        </label>
        <div className="space-y-1.5">
          {[
            { id: "ALL", label: "All Types" },
            { id: "FULL_TIME", label: "Full-Time Roles" },
            { id: "INTERNSHIP", label: "Internships" },
            { id: "CONTRACT", label: "Contract" },
          ].map((type) => (
            <button
              key={type.id}
              onClick={() => onChange({ employmentType: type.id })}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                (values.employmentType || "ALL") === type.id
                  ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/30"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
              }`}
            >
              <span>{type.label}</span>
              {(values.employmentType || "ALL") === type.id && (
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Experience Level */}
      <div className="space-y-2.5">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Experience Level
        </label>
        <div className="space-y-1.5">
          {[
            { id: "ALL", label: "All Experience Levels" },
            { id: "FRESHER", label: "Fresher / 2025/2026 Batch" },
            { id: "ZERO_TO_ONE", label: "0 – 1 Years" },
            { id: "ONE_TO_THREE", label: "1 – 3 Years" },
            { id: "THREE_TO_FIVE", label: "3 – 5 Years" },
            { id: "ZERO_TO_FIVE", label: "0 – 5 Years" },
            { id: "FIVE_PLUS", label: "5+ Years" },
          ].map((exp) => (
            <button
              key={exp.id}
              onClick={() => onChange({ experienceLevel: exp.id })}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                (values.experienceLevel || "ALL") === exp.id
                  ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/30"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
              }`}
            >
              <span>{exp.label}</span>
              {(values.experienceLevel || "ALL") === exp.id && (
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Top Categories */}
      {categories.length > 0 && (
        <div className="space-y-2.5">
          <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Job Category
          </label>
          <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
            <button
              onClick={() => onChange({ category: undefined })}
              className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors ${
                !values.category
                  ? "bg-indigo-600/20 text-indigo-300 font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span>All Categories</span>
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => onChange({ category: c.slug })}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  values.category === c.slug
                    ? "bg-indigo-600/20 text-indigo-300 font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span className="truncate pr-2">{c.name}</span>
                {c._count && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-500">
                    {c._count.jobs}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Panel */}
      <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 w-full rounded-2xl bg-[#090b14]/90 border border-white/10 p-5 shadow-xl sticky top-24 self-start">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative w-full max-w-xs h-full bg-[#0a0c16] border-l border-white/10 p-6 overflow-y-auto z-10 shadow-2xl">
            <div className="flex justify-end mb-4">
              <button
                onClick={onCloseMobile}
                className="p-2 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {content}
          </div>
        </div>
      )}
    </>
  );
}
