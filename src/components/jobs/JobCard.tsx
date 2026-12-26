"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CompanyLogo } from "./CompanyLogo";
import { formatJobDate, formatJobExperience, formatJobEmploymentType, formatJobWorkMode } from "@/lib/data/jobFormatters";
import {
  MapPin,
  Briefcase,
  Clock,
  Bookmark,
  ExternalLink,
  Sparkles,
  Building2,
  CheckCircle2,
  Calendar,
  Share2,
  Bell,
} from "lucide-react";

export interface JobCardProps {
  job: {
    id: string;
    title: string;
    slug: string;
    location: string;
    workMode: string;
    employmentType: string;
    experienceLevel: string;
    experienceRequirement?: string | null;
    salaryRange?: string | null;
    applicationDeadline?: string | null;
    applicationType?: string;
    applicationUrl?: string | null;
    applicationEmail?: string | null;
    createdAt: string;
    requiredSkills?: string;
    categories?: string | null;
    logoBackground?: string | null;
    featured?: boolean;
    hasReferral?: boolean;
    referralNote?: string | null;
    company: {
      name: string;
      slug: string;
      logoUrl?: string | null;
      verified?: boolean;
    };
    category?: {
      id?: string;
      name: string;
      slug: string;
    };
  };
  isSaved?: boolean;
  onSaveToggle?: (jobId: string, slug: string) => Promise<boolean>;
  onAuthRequired?: (action: string, returnUrl: string) => void;
  isAuthenticated?: boolean;
}

export function JobCard({
  job,
  isSaved: initialSaved = false,
  onSaveToggle,
  onAuthRequired,
  isAuthenticated = false,
}: JobCardProps) {
  const [isSaved, setIsSaved] = useState(initialSaved);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  let skills: string[] = [];
  try {
    skills = JSON.parse(job.requiredSkills || "[]");
  } catch {
    skills = [];
  }

  let categoriesList: Array<{ id?: string; name: string; slug: string }> = [];
  if (job.categories) {
    try {
      const parsed = typeof job.categories === "string" ? JSON.parse(job.categories) : job.categories;
      if (Array.isArray(parsed) && parsed.length > 0) categoriesList = parsed;
    } catch {}
  }
  if (categoriesList.length === 0 && job.category) {
    categoriesList = [job.category];
  }

  const handleSave = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated && onAuthRequired) {
      onAuthRequired("Save Opportunity", `/jobs/${job.slug}`);
      return;
    }

    if (onSaveToggle) {
      setSaving(true);
      try {
        const nextState = await onSaveToggle(job.id, job.slug);
        setIsSaved(nextState);
      } finally {
        setSaving(false);
      }
    }
  };

  const handleShare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `${window.location.origin}/jobs/${job.slug}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const workModeLabel = formatJobWorkMode(job.workMode);
  const workModeBadge =
    job.workMode === "REMOTE"
      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
      : job.workMode === "HYBRID"
      ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
      : job.workMode === "NOT_SPECIFIED"
      ? "bg-slate-900 text-slate-400 border-white/10"
      : "bg-slate-800 text-slate-300 border-slate-700";

  const employmentInfo = formatJobEmploymentType(job.employmentType);
  const formattedExperience = formatJobExperience(job);

  return (
    <div
      className={`group relative flex flex-col justify-between rounded-2xl bg-[#090b14]/90 border transition-all duration-300 hover:border-indigo-500/40 hover:shadow-xl hover:shadow-indigo-500/5 min-w-0 max-w-full ${
        job.featured
          ? "border-amber-500/30 shadow-lg shadow-amber-500/5"
          : "border-white/10"
      } p-5 sm:p-6`}
    >
      {/* Featured Ribbon */}
      {job.featured && (
        <div className="absolute top-0 right-8 -translate-y-1/2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-md">
          Featured Opening
        </div>
      )}

      <div>
        {/* Top Header: Company Logo & Quick Actions */}
        <div className="flex items-start justify-between gap-4 mb-3.5">
          <div className="flex items-center gap-3">
            <Link
              href={`/jobs/company/${job.company.slug}`}
              className="shrink-0 group-hover:border-indigo-500/30 transition-colors"
            >
              <CompanyLogo company={job.company} background={job.logoBackground} size="md" />
            </Link>

            <div>
              <Link
                href={`/jobs/company/${job.company.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
              >
                <span>{job.company.name}</span>
                {job.company.verified && (
                  <span title="Verified Employer" className="inline-flex items-center">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                  </span>
                )}
              </Link>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate max-w-[180px] sm:max-w-[220px]">{job.location}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Save & Share Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleShare}
              title={copied ? "Link Copied!" : "Share Job Link"}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              title={isSaved ? "Saved" : "Save Job"}
              className={`p-2 rounded-lg transition-colors ${
                isSaved
                  ? "text-amber-400 bg-amber-500/10"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/80"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? "fill-amber-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* Title */}
        <Link href={`/jobs/${job.slug}`} className="block group/title">
          <h3 className="text-base sm:text-lg font-bold text-white group-hover/title:text-indigo-300 transition-colors line-clamp-2 leading-snug break-words">
            {job.title}
          </h3>
        </Link>

        {/* Badges Row */}
        <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
          {job.hasReferral && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gradient-to-r from-amber-500/20 via-violet-500/20 to-blue-500/20 border border-amber-400/40 text-amber-300 font-black shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>FREE LAUNCH OFFER</span>
            </span>
          )}
          {categoriesList.slice(0, 2).map((cat) => (
            <span
              key={cat.slug || cat.id}
              className="px-2.5 py-1 rounded-md bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 font-semibold"
            >
              {cat.name}
            </span>
          ))}
          <span className={`px-2.5 py-1 rounded-md border font-medium ${workModeBadge}`}>
            {workModeLabel}
          </span>
          <span className={`px-2.5 py-1 rounded-md border ${
            employmentInfo.isInternship
              ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30 font-semibold"
              : "bg-slate-900 border-white/10 text-slate-300"
          }`}>
            {employmentInfo.positionType}
          </span>
          {employmentInfo.scheduleBadge && (
            <span className="px-2.5 py-1 rounded-md bg-slate-900 border border-white/10 text-slate-400">
              {employmentInfo.scheduleBadge}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-md bg-slate-900 border border-white/10 text-slate-300">
            {formattedExperience}
          </span>
          {job.salaryRange && (
            <span className="px-2.5 py-1 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-semibold">
              {job.salaryRange}
            </span>
          )}
        </div>

        {/* Skills Chips */}
        {skills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-3.5 pt-3 border-t border-white/5">
            {skills.slice(0, 4).map((skill, idx) => (
              <span
                key={idx}
                className="text-[11px] px-2 py-0.5 rounded bg-slate-900/90 text-slate-400 border border-white/5"
              >
                {skill}
              </span>
            ))}
            {skills.length > 4 && (
              <span className="text-[11px] text-slate-500 font-medium pl-1">
                +{skills.length - 4} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card Footer: Deadline + Action CTAs */}
      <div className="mt-5 pt-3.5 border-t border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {job.applicationDeadline ? (
            <span>Closes {formatJobDate(job.applicationDeadline)}</span>
          ) : (
            <span>Actively Hiring</span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {job.hasReferral && (
            <Link
              href={`/jobs/${job.slug}#referral`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-amber-300 bg-gradient-to-r from-amber-500/20 via-violet-500/20 to-blue-500/20 hover:from-amber-500/30 hover:to-violet-500/30 border border-amber-400/40 text-xs font-black transition-all shadow-sm"
              title="100% Free Employee Referral Launch Offer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Free Referral</span>
            </Link>
          )}
          <Link
            href={`/jobs/${job.slug}?tab=prepare`}
            className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 font-semibold transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>AI Prep</span>
          </Link>
          <Link
            href={`/jobs/${job.slug}`}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-white bg-indigo-600 hover:bg-indigo-500 font-semibold shadow-md shadow-indigo-600/20 transition-all hover:shadow-indigo-600/30"
          >
            <span>View Role</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
