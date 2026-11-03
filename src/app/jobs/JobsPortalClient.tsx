"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Briefcase,
  Sparkles,
  Search,
  Filter,
  PlusCircle,
  GraduationCap,
  BookOpen,
  Code,
  Brain,
  Globe,
  Award,
  Layers,
  Building2,
  ChevronRight,
  TrendingUp,
  Clock,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { JobSearchBar } from "@/components/jobs/JobSearchBar";
import { JobFilters, JobFilterValues } from "@/components/jobs/JobFilters";
import { JobCard } from "@/components/jobs/JobCard";
import { AuthActionModal } from "@/components/jobs/AuthActionModal";

export interface JobsPortalClientProps {
  initialData: {
    jobs: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    categories: any[];
    totalCompanies: number;
  };
  initialFilters: JobFilterValues & { search?: string; location?: string };
  isAuthenticated: boolean;
}

export function JobsPortalClient({
  initialData,
  initialFilters,
  isAuthenticated,
}: JobsPortalClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState(initialData || {
    jobs: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    categories: [],
    totalCompanies: 0,
  });

  const safeData = {
    jobs: Array.isArray(data?.jobs) ? data.jobs : [],
    total: typeof data?.total === "number" ? data.total : 0,
    page: data?.page || 1,
    limit: data?.limit || 20,
    totalPages: data?.totalPages || 1,
    categories: Array.isArray(data?.categories) ? data.categories : [],
    totalCompanies: typeof data?.totalCompanies === "number" ? data.totalCompanies : 0,
  };
  const [filters, setFilters] = useState(initialFilters);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; title?: string; desc?: string; returnUrl?: string }>({
    open: false,
  });

  const updateFilters = (newFilters: Partial<JobFilterValues & { search?: string; location?: string; page?: number }>) => {
    const updated = { ...filters, ...newFilters };
    setFilters(updated);

    const params = new URLSearchParams();
    if (updated.search) params.set("search", updated.search);
    if (updated.category) params.set("category", updated.category);
    if (updated.workMode && updated.workMode !== "ALL") params.set("workMode", updated.workMode);
    if (updated.employmentType && updated.employmentType !== "ALL") params.set("employmentType", updated.employmentType);
    if (updated.experienceLevel && updated.experienceLevel !== "ALL") params.set("experienceLevel", updated.experienceLevel);
    if (updated.location) params.set("location", updated.location);
    if (updated.hasReferral) params.set("hasReferral", "true");
    if (updated.sortBy && updated.sortBy !== "newest") params.set("sortBy", updated.sortBy);
    if (updated.page && updated.page > 1) params.set("page", String(updated.page));

    router.push(`/jobs?${params.toString()}`, { scroll: false });

    // Fetch updated dataset
    fetch(`/api/jobs?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((newData) => {
        if (newData) setData(newData);
      })
      .catch((e) => console.error(e));
  };

  const handleSaveToggle = async (jobId: string, slug: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/jobs/${slug}/save`, { method: "POST" });
      const resData = await res.json();
      return Boolean(resData.saved);
    } catch {
      return false;
    }
  };

  return (
    <div className="min-h-screen pt-20 sm:pt-24 pb-20 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8 sm:space-y-12 w-full min-w-0 box-border">
      {/* 1. Hero Section */}
      <section className="text-center space-y-3 sm:space-y-4 max-w-4xl mx-auto pt-2 sm:pt-4 pb-2 w-full min-w-0 px-2 sm:px-4">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.2)] max-w-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="truncate">Veyrai Jobs &amp; Internships Hub</span>
          <span className="px-1.5 py-0.5 text-[9px] bg-emerald-500/30 text-emerald-200 rounded font-mono font-bold shrink-0">NEW</span>
        </div>

        <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase leading-tight break-words">
          Explore Jobs &amp; Internships{" "}
          <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
            Starts Here.
          </span>
        </h1>

        <p className="text-slate-300 text-xs sm:text-sm md:text-base max-w-2xl mx-auto font-normal leading-relaxed">
          Discover verified internships, fresher openings, and high-impact engineering opportunities with employee referral access. Zero forced login required.
        </p>

        {/* Quick Refer & Earn Action */}
        <div className="flex items-center justify-center pt-2 w-full max-w-md mx-auto">
          <Link
            href="/refer-and-earn"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Refer &amp; Earn Free Interviews</span>
          </Link>
        </div>
      </section>

      {/* 2. Interactive Search Bar */}
      <section className="w-full min-w-0">
        <JobSearchBar
          initialSearch={filters.search}
          initialLocation={filters.location}
          initialExperience={filters.experienceLevel}
          initialCategory={filters.category}
          categories={safeData.categories}
          onSearch={(newSearch) => updateFilters({ ...newSearch, page: 1 })}
        />
      </section>

      {/* 3. Category Discovery Pills */}
      <section className="space-y-3 w-full min-w-0">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Explore Popular Career Categories
          </h2>
          <span className="text-[11px] text-slate-500 font-mono">
            {safeData.total} Active Openings
          </span>
        </div>

        <div className="w-full min-w-0 max-w-full overflow-x-auto pb-2 scrollbar-thin flex items-center gap-2">
          <Link
            href="/jobs"
            onClick={(e) => {
              e.preventDefault();
              updateFilters({ category: undefined, page: 1 });
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all ${
              !filters.category
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                : "bg-[#090b14] border border-white/10 text-slate-400 hover:text-white hover:border-white/20"
            }`}
          >
            All Openings ({safeData.total})
          </Link>

          {safeData.categories.map((c) => (
            <Link
              key={c.id}
              href={`/jobs/category/${c.slug}`}
              onClick={(e) => {
                e.preventDefault();
                updateFilters({ category: c.slug, page: 1 });
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${
                filters.category === c.slug
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "bg-[#090b14] border border-white/10 text-slate-400 hover:text-white hover:border-white/20"
              }`}
            >
              <span>{c.name}</span>
              {c._count && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/10">
                  {c._count.jobs}
                </span>
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Main Body: Filter Sidebar + Job Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start w-full min-w-0">
        {/* Mobile Filter Trigger Button */}
        <div className="lg:hidden flex items-center justify-between pb-2 border-b border-white/10">
          <span className="text-xs text-slate-400 font-mono">
            Showing {safeData.jobs.length} of {safeData.total} listings
          </span>
          <button
            onClick={() => setIsMobileFilterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5 text-indigo-400" />
            <span>Filters</span>
          </button>
        </div>

        {/* Filters Sidebar */}
        <JobFilters
          values={filters}
          categories={safeData.categories}
          onChange={(newVals) => updateFilters({ ...newVals, page: 1 })}
          onReset={() => updateFilters({ search: "", location: "", category: undefined, workMode: "ALL", employmentType: "ALL", experienceLevel: "ALL", sortBy: "newest", page: 1 })}
          isOpenMobile={isMobileFilterOpen}
          onCloseMobile={() => setIsMobileFilterOpen(false)}
        />

        {/* Job Cards Container */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">
          {safeData.jobs.length === 0 ? (
            <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-12 text-center space-y-4 shadow-xl">
              <Briefcase className="w-12 h-12 text-slate-500 mx-auto" />
              <h3 className="text-lg font-bold text-white">No Matching Job Openings Found</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Try adjusting your search keywords, location or experience filter. You can also submit an opening to our moderation queue.
              </p>
              <button
                onClick={() => updateFilters({ search: "", location: "", category: undefined, workMode: "ALL", employmentType: "ALL", experienceLevel: "ALL" })}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-xs shadow-md shadow-indigo-600/20"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {safeData.jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onSaveToggle={handleSaveToggle}
                  onAuthRequired={(action, returnUrl) => {
                    setAuthModal({
                      open: true,
                      title: action,
                      desc: "Create your free account to save this opportunity and organize your applications.",
                      returnUrl,
                    });
                  }}
                  isAuthenticated={isAuthenticated}
                />
              ))}
            </div>
          )}

          {/* Pagination Controls */}
          {safeData.totalPages > 1 && (
            <div className="flex items-center justify-between pt-6 border-t border-white/10 text-xs">
              <button
                disabled={safeData.page <= 1}
                onClick={() => updateFilters({ page: safeData.page - 1 })}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 transition-colors"
              >
                Previous Page
              </button>

              <span className="text-slate-400 font-mono">
                Page {safeData.page} of {safeData.totalPages}
              </span>

              <button
                disabled={safeData.page >= safeData.totalPages}
                onClick={() => updateFilters({ page: safeData.page + 1 })}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 transition-colors"
              >
                Next Page
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 5. AI Preparation Banner Section */}
      <section className="rounded-3xl bg-gradient-to-r from-indigo-950/80 via-purple-950/50 to-slate-900 border border-indigo-500/30 p-8 sm:p-10 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center md:text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Veyrai AI Mock Interview Advantage</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Don&apos;t just apply. Prepare with voice AI.
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
            Every job on Veyrai connects to our live technical interview engine. Practice realistic verbal sparring, write code under real-time scrutiny, and enter your next interview fully confident.
          </p>
        </div>

        <Link
          href="/interviews/new"
          className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-xl shadow-indigo-600/30 transition-all flex items-center gap-2 shrink-0"
        >
          <span>Start AI Interview Now</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* Modals */}
      <AuthActionModal
        isOpen={authModal.open}
        onClose={() => setAuthModal({ open: false })}
        actionTitle={authModal.title}
        actionDescription={authModal.desc}
        returnUrl={authModal.returnUrl}
      />
    </div>
  );
}
