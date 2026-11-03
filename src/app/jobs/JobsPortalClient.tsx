"use client";

import React, { useState, useEffect, useCallback, useTransition } from "react";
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
  X,
  RotateCcw,
  MapPin,
  Tag,
  Loader2,
} from "lucide-react";
import { JobSearchBar } from "@/components/jobs/JobSearchBar";
import { JobFilters, JobFilterValues } from "@/components/jobs/JobFilters";
import { JobCard } from "@/components/jobs/JobCard";
import { AuthActionModal } from "@/components/jobs/AuthActionModal";
import { resilientFetch } from "@/lib/utils/resilientFetch";
import { ErrorNoticeInline, SectionFallback } from "@/components/ui/ErrorRecovery";

export interface JobsPortalClientProps {
  initialData: {
    jobs: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    categories: any[];
    totalCompanies: number;
    initialFetchFailed?: boolean;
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
  const [, startTransition] = useTransition();

  const [data, setData] = useState(
    initialData || {
      jobs: [],
      total: 0,
      page: 1,
      limit: 12,
      totalPages: 1,
      categories: [],
      totalCompanies: 0,
    }
  );

  const [filters, setFilters] = useState<JobFilterValues & { search?: string; location?: string }>(initialFilters);
  const [isLoading, setIsLoading] = useState(false);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; title?: string; desc?: string; returnUrl?: string }>({
    open: false,
  });

  const swrCache = React.useRef<Record<string, any>>({});
  const [isDegraded, setIsDegraded] = useState(Boolean(initialData?.initialFetchFailed));
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Background recovery on mount if server-side render experienced transient degraded connection
  useEffect(() => {
    if (initialData?.initialFetchFailed) {
      setIsLoading(true);
      const queryString = typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : "";
      resilientFetch(`/api/jobs${queryString ? `?${queryString}` : ""}`, { maxRetries: 3, timeoutMs: 10000 })
        .then((res) => (res.ok ? res.json() : null))
        .then((fresh) => {
          if (fresh && Array.isArray(fresh.jobs)) {
            setData(fresh);
            setIsDegraded(false);
            setFetchError(null);
            swrCache.current[queryString] = fresh;
          } else {
            setFetchError("initial_failed");
          }
        })
        .catch(() => {
          setFetchError("initial_failed");
        })
        .finally(() => {
          setIsLoading(false);
        });
    }
  }, [initialData?.initialFetchFailed]);

  const safeData = {
    jobs: Array.isArray(data?.jobs) ? data.jobs : [],
    total: typeof data?.total === "number" ? data.total : 0,
    page: data?.page || 1,
    limit: data?.limit || 12,
    totalPages: data?.totalPages || 1,
    categories: Array.isArray(data?.categories) ? data.categories : [],
    totalCompanies: typeof data?.totalCompanies === "number" ? data.totalCompanies : 0,
  };

  // Re-sync with URL searchParams when user navigates using Browser Back/Forward buttons
  useEffect(() => {
    const spSearch = (searchParams.get("search") || searchParams.get("q") || "").trim() || undefined;
    const spLocation = (searchParams.get("location") || searchParams.get("loc") || "").trim() || undefined;
    const spCategory = (searchParams.get("category") || "").trim() || undefined;
    const spWorkMode = (searchParams.get("workMode") || "ALL").toUpperCase();
    const spEmploymentType = (searchParams.get("employmentType") || "ALL").toUpperCase();
    const spExperience = (searchParams.get("experienceLevel") || searchParams.get("experience") || "ALL").toUpperCase();
    const spReferral =
      searchParams.get("hasReferral") === "true" || searchParams.get("referral") === "true" ? true : undefined;
    const spSort = (searchParams.get("sortBy") || searchParams.get("sort") || "newest") as any;

    setFilters((prev) => {
      if (
        prev.search === spSearch &&
        prev.location === spLocation &&
        prev.category === spCategory &&
        (prev.workMode || "ALL") === spWorkMode &&
        (prev.employmentType || "ALL") === spEmploymentType &&
        (prev.experienceLevel || "ALL") === spExperience &&
        prev.hasReferral === spReferral &&
        (prev.sortBy || "newest") === spSort
      ) {
        return prev;
      }
      return {
        search: spSearch,
        location: spLocation,
        category: spCategory,
        workMode: spWorkMode,
        employmentType: spEmploymentType,
        experienceLevel: spExperience,
        hasReferral: spReferral,
        sortBy: spSort,
      };
    });
  }, [searchParams]);

  // Execute filter update, synchronize URL, and fetch dataset
  const updateFilters = useCallback(
    (newFilters: Partial<JobFilterValues & { search?: string; location?: string; page?: number }>) => {
      setFilters((current) => {
        const updated = { ...current, ...newFilters };

        // Construct URL query parameters conforming to standard Next.js routing
        const params = new URLSearchParams();
        if (updated.search && updated.search.trim()) params.set("search", updated.search.trim());
        if (updated.location && updated.location.trim()) params.set("location", updated.location.trim());
        if (updated.category) params.set("category", updated.category);
        if (updated.workMode && updated.workMode !== "ALL") params.set("workMode", updated.workMode);
        if (updated.employmentType && updated.employmentType !== "ALL") params.set("employmentType", updated.employmentType);
        if (updated.experienceLevel && updated.experienceLevel !== "ALL") params.set("experienceLevel", updated.experienceLevel);
        if (updated.hasReferral) params.set("hasReferral", "true");
        if (updated.sortBy && updated.sortBy !== "newest") params.set("sortBy", updated.sortBy);
        if (updated.page && updated.page > 1) params.set("page", String(updated.page));

        const queryString = params.toString();
        const targetUrl = queryString ? `/jobs?${queryString}` : "/jobs";

        startTransition(() => {
          router.push(targetUrl, { scroll: false });
        });

        // Instant optimistic feedback from SWR cache if present
        if (swrCache.current[queryString]) {
          setData(swrCache.current[queryString]);
        }

        setIsLoading(true);
        setFetchError(null);

        resilientFetch(`/api/jobs${queryString ? `?${queryString}` : ""}`, { maxRetries: 2, timeoutMs: 8000 })
          .then((res) => (res.ok ? res.json() : null))
          .then((newData) => {
            if (newData && Array.isArray(newData.jobs)) {
              setData(newData);
              swrCache.current[queryString] = newData;
              setIsDegraded(false);
              setFetchError(null);
            } else {
              setIsDegraded(true);
              if (safeData.jobs.length === 0) {
                setFetchError("no_data");
              }
            }
          })
          .catch((err) => {
            console.warn("[JobsPortalClient fetch issue handled]:", err?.message);
            setIsDegraded(true);
            if (safeData.jobs.length === 0) {
              setFetchError("network_error");
            }
          })
          .finally(() => {
            setIsLoading(false);
          });

        return updated;
      });
    },
    [router, safeData.jobs.length]
  );

  const handleResetAll = useCallback(() => {
    updateFilters({
      search: undefined,
      location: undefined,
      category: undefined,
      workMode: "ALL",
      employmentType: "ALL",
      experienceLevel: "ALL",
      hasReferral: undefined,
      sortBy: "newest",
      page: 1,
    });
  }, [updateFilters]);

  const handleSaveToggle = async (jobId: string, slug: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/jobs/${slug}/save`, { method: "POST" });
      const resData = await res.json();
      return Boolean(resData.saved);
    } catch {
      return false;
    }
  };

  // Check active filters to render chips
  const activeFilterChips: { id: string; label: string; onRemove: () => void }[] = [];
  if (filters.search && filters.search.trim()) {
    activeFilterChips.push({
      id: "search",
      label: `Keyword: "${filters.search.trim()}"`,
      onRemove: () => updateFilters({ search: undefined, page: 1 }),
    });
  }
  if (filters.location && filters.location.trim()) {
    activeFilterChips.push({
      id: "location",
      label: `Location: "${filters.location.trim()}"`,
      onRemove: () => updateFilters({ location: undefined, page: 1 }),
    });
  }
  if (filters.category) {
    const matchedCategory = safeData.categories.find((c) => c.slug === filters.category);
    activeFilterChips.push({
      id: "category",
      label: `Category: ${matchedCategory?.name || filters.category}`,
      onRemove: () => updateFilters({ category: undefined, page: 1 }),
    });
  }
  if (filters.workMode && filters.workMode !== "ALL") {
    const modeLabels: Record<string, string> = {
      REMOTE: "Remote",
      HYBRID: "Hybrid",
      ONSITE: "Onsite",
    };
    activeFilterChips.push({
      id: "workMode",
      label: `Mode: ${modeLabels[filters.workMode] || filters.workMode}`,
      onRemove: () => updateFilters({ workMode: "ALL", page: 1 }),
    });
  }
  if (filters.employmentType && filters.employmentType !== "ALL") {
    const typeLabels: Record<string, string> = {
      FULL_TIME: "Full-Time",
      INTERNSHIP: "Internship",
      CONTRACT: "Contract",
      PART_TIME: "Part-Time",
    };
    activeFilterChips.push({
      id: "employmentType",
      label: `Type: ${typeLabels[filters.employmentType] || filters.employmentType}`,
      onRemove: () => updateFilters({ employmentType: "ALL", page: 1 }),
    });
  }
  if (filters.experienceLevel && filters.experienceLevel !== "ALL") {
    const expLabels: Record<string, string> = {
      FRESHER: "Fresher",
      ZERO_TO_ONE: "0–1 Years",
      ONE_TO_THREE: "1–3 Years",
      THREE_TO_FIVE: "3–5 Years",
      ZERO_TO_FIVE: "0–5 Years",
      FIVE_PLUS: "5+ Years",
    };
    activeFilterChips.push({
      id: "experienceLevel",
      label: `Exp: ${expLabels[filters.experienceLevel] || filters.experienceLevel}`,
      onRemove: () => updateFilters({ experienceLevel: "ALL", page: 1 }),
    });
  }
  if (filters.hasReferral) {
    activeFilterChips.push({
      id: "hasReferral",
      label: "Referral Openings Only",
      onRemove: () => updateFilters({ hasReferral: undefined, page: 1 }),
    });
  }

  // Summary headline for current results
  const resultSummary = filters.search
    ? `Showing ${safeData.total} ${safeData.total === 1 ? "opportunity" : "opportunities"} for "${filters.search}"${
        filters.location ? ` in ${filters.location}` : ""
      }`
    : `Showing ${safeData.jobs.length} of ${safeData.total} active listings`;

  return (
    <div className="min-h-screen pt-20 sm:pt-24 pb-20 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8 sm:space-y-12 w-full min-w-0 box-border">
      {/* 1. Hero Section */}
      <section className="text-center space-y-3 sm:space-y-4 max-w-4xl mx-auto pt-2 sm:pt-4 pb-2 w-full min-w-0 px-2 sm:px-4">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.2)] max-w-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="truncate">Veyrai Jobs &amp; Internships Hub</span>
          <span className="px-1.5 py-0.5 text-[9px] bg-emerald-500/30 text-emerald-200 rounded font-mono font-bold shrink-0">
            DISCOVERY ENGINE
          </span>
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
          onClear={handleResetAll}
        />
      </section>

      {/* 3. Category Discovery Pills */}
      <section className="space-y-3 w-full min-w-0">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <span>Explore Popular Career Categories</span>
            {isLoading && <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />}
          </h2>
          <span className="text-[11px] text-slate-500 font-mono">
            {safeData.total} Verified Openings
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

      {/* 4. Active Filter Chips Row */}
      {activeFilterChips.length > 0 && (
        <section className="flex flex-wrap items-center gap-2 pt-1 pb-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mr-1">
            <Tag className="w-3.5 h-3.5 text-indigo-400" />
            <span>Active Filters:</span>
          </div>

          {activeFilterChips.map((chip) => (
            <div
              key={chip.id}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-950/60 border border-indigo-700/60 text-indigo-300 text-xs font-medium"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                className="p-0.5 rounded-full hover:bg-indigo-800/80 text-indigo-300 hover:text-white transition-colors"
                title={`Remove ${chip.label}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={handleResetAll}
            className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold ml-2 underline underline-offset-4 flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear all</span>
          </button>
        </section>
      )}

      {/* 5. Main Body: Filter Sidebar + Job Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start w-full min-w-0">
        {/* Mobile Filter Trigger Button */}
        <div className="lg:hidden flex items-center justify-between pb-2 border-b border-white/10">
          <span className="text-xs text-slate-400 font-mono">{resultSummary}</span>
          <button
            onClick={() => setIsMobileFilterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5 text-indigo-400" />
            <span>Filters ({activeFilterChips.length})</span>
          </button>
        </div>

        {/* Filters Sidebar */}
        <JobFilters
          values={filters}
          categories={safeData.categories}
          onChange={(newVals) => updateFilters({ ...newVals, page: 1 })}
          onReset={handleResetAll}
          isOpenMobile={isMobileFilterOpen}
          onCloseMobile={() => setIsMobileFilterOpen(false)}
        />

        {/* Job Cards Container */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">
          {/* Degraded mode inline notice */}
          {isDegraded && (
            <ErrorNoticeInline
              message="Showing cached opportunities. We're reconnecting to fetch live updates."
              onRetry={() => updateFilters({})}
              isRetrying={isLoading}
              className="mb-2"
            />
          )}

          {/* Result Count and Status Headline */}
          <div className="hidden lg:flex items-center justify-between pb-2 border-b border-white/10 text-xs text-slate-400 font-mono">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{resultSummary}</span>
            </span>
            {isLoading && (
              <span className="text-indigo-400 flex items-center gap-1 text-[11px]">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Updating results...</span>
              </span>
            )}
          </div>

          {/* Skeleton Loaders while updating */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-[#090b14]/70 border border-white/5 p-6 space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-slate-800" />
                    <div className="space-y-2 flex-1">
                      <div className="w-24 h-3 rounded bg-slate-800" />
                      <div className="w-32 h-2 rounded bg-slate-850" />
                    </div>
                  </div>
                  <div className="w-3/4 h-5 rounded bg-slate-800" />
                  <div className="flex gap-2">
                    <div className="w-16 h-4 rounded bg-slate-800" />
                    <div className="w-20 h-4 rounded bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : fetchError && safeData.jobs.length === 0 ? (
            /* Contextual Section Fallback on Total Fetch Failure */
            <SectionFallback
              title="Career opportunities temporarily unavailable"
              description="We encountered a temporary connection issue fetching job listings. You can retry or adjust your search filters."
              onRetry={() => updateFilters({})}
              isRetrying={isLoading}
              actionText="Retry Listings"
            />
          ) : safeData.jobs.length === 0 ? (
            /* Empty State */
            <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-10 sm:p-14 text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto">
                <Briefcase className="w-7 h-7" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-white">No matching opportunities found</h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                Try changing your keywords, location or filters to explore more jobs.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-md shadow-indigo-600/30 transition-all flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear Filters</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleResetAll();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white font-semibold text-xs border border-white/10 transition-all"
                >
                  Browse All Openings
                </button>
              </div>
            </div>
          ) : (
            /* Job Grid */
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
                disabled={safeData.page <= 1 || isLoading}
                onClick={() => updateFilters({ page: safeData.page - 1 })}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 transition-colors"
              >
                Previous Page
              </button>

              <span className="text-slate-400 font-mono">
                Page {safeData.page} of {safeData.totalPages} ({safeData.total} Total)
              </span>

              <button
                disabled={safeData.page >= safeData.totalPages || isLoading}
                onClick={() => updateFilters({ page: safeData.page + 1 })}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 transition-colors"
              >
                Next Page
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 6. AI Preparation Banner Section */}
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
