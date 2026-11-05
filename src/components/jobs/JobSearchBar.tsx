"use client";

import React, { useState, useEffect } from "react";
import {
  Search,
  MapPin,
  Briefcase,
  ChevronDown,
  X,
  Sparkles,
  Layers,
  ArrowRight,
  Filter,
} from "lucide-react";

export interface JobSearchBarProps {
  initialSearch?: string;
  initialLocation?: string;
  initialExperience?: string;
  initialCategory?: string;
  initialWorkMode?: string;
  initialEmploymentType?: string;
  initialHasReferral?: boolean;
  categories?: { id: string; name: string; slug: string }[];
  isSearching?: boolean;
  onSearch: (filters: {
    search?: string;
    location?: string;
    experienceLevel?: string;
    category?: string;
    workMode?: string;
    employmentType?: string;
    hasReferral?: boolean;
  }) => void;
  onClear?: () => void;
}

export function JobSearchBar({
  initialSearch = "",
  initialLocation = "",
  initialExperience = "ALL",
  initialCategory = "",
  initialWorkMode = "ALL",
  initialEmploymentType = "ALL",
  initialHasReferral = false,
  categories = [],
  isSearching = false,
  onSearch,
  onClear,
}: JobSearchBarProps) {
  const [search, setSearch] = useState(initialSearch || "");
  const [location, setLocation] = useState(initialLocation || "");
  const [experienceLevel, setExperienceLevel] = useState(initialExperience || "ALL");
  const [category, setCategory] = useState(initialCategory || "");
  const [workMode, setWorkMode] = useState(initialWorkMode || "ALL");
  const [employmentType, setEmploymentType] = useState(initialEmploymentType || "ALL");
  const [hasReferral, setHasReferral] = useState(Boolean(initialHasReferral));

  // Synchronize internal state when props change externally
  useEffect(() => {
    setSearch(initialSearch || "");
  }, [initialSearch]);

  useEffect(() => {
    setLocation(initialLocation || "");
  }, [initialLocation]);

  useEffect(() => {
    setExperienceLevel(initialExperience || "ALL");
  }, [initialExperience]);

  useEffect(() => {
    setCategory(initialCategory || "");
  }, [initialCategory]);

  useEffect(() => {
    setWorkMode(initialWorkMode || "ALL");
  }, [initialWorkMode]);

  useEffect(() => {
    setEmploymentType(initialEmploymentType || "ALL");
  }, [initialEmploymentType]);

  useEffect(() => {
    setHasReferral(Boolean(initialHasReferral));
  }, [initialHasReferral]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSearch({
      search: search.trim() || undefined,
      location: location.trim() || undefined,
      experienceLevel: experienceLevel && experienceLevel !== "ALL" ? experienceLevel : undefined,
      category: category || undefined,
      workMode: workMode && workMode !== "ALL" ? workMode : undefined,
      employmentType: employmentType && employmentType !== "ALL" ? employmentType : undefined,
      hasReferral: hasReferral ? true : undefined,
    });
  };

  const handleClear = () => {
    setSearch("");
    setLocation("");
    setExperienceLevel("ALL");
    setCategory("");
    setWorkMode("ALL");
    setEmploymentType("ALL");
    setHasReferral(false);

    if (onClear) {
      onClear();
    } else {
      onSearch({
        search: undefined,
        location: undefined,
        experienceLevel: undefined,
        category: undefined,
        workMode: undefined,
        employmentType: undefined,
        hasReferral: undefined,
      });
    }
  };

  const handleQuickFilter = (type: "referral" | "remote" | "internship" | "fresher" | "ai") => {
    let nextSearch = search;
    let nextLocation = location;
    let nextExp = experienceLevel;
    let nextCat = category;
    let nextWorkMode = workMode;
    let nextEmpType = employmentType;
    let nextRef = hasReferral;

    if (type === "referral") {
      // Toggle referral flag cleanly without polluting text search
      nextRef = !hasReferral;
      setHasReferral(nextRef);
    } else if (type === "remote") {
      // Toggle remote workMode cleanly
      nextWorkMode = workMode === "REMOTE" ? "ALL" : "REMOTE";
      setWorkMode(nextWorkMode);
    } else if (type === "internship") {
      // Toggle internship employment type
      const isCurrentlyIntern = employmentType === "INTERNSHIP";
      nextEmpType = isCurrentlyIntern ? "ALL" : "INTERNSHIP";
      setEmploymentType(nextEmpType);
    } else if (type === "fresher") {
      // Toggle fresher experience level
      nextExp = experienceLevel === "FRESHER" ? "ALL" : "FRESHER";
      setExperienceLevel(nextExp);
    } else if (type === "ai") {
      // Find AI/ML category or toggle AI keyword
      const aiCat = categories.find((c) => c.slug.includes("ai") || c.slug.includes("ml"));
      if (aiCat) {
        nextCat = category === aiCat.slug ? "" : aiCat.slug;
        setCategory(nextCat);
      } else {
        const isAiSearch = search.trim().toLowerCase() === "ai" || search.trim().toLowerCase() === "ai/ml";
        nextSearch = isAiSearch ? "" : "AI";
        setSearch(nextSearch);
      }
    }

    onSearch({
      search: nextSearch.trim() || undefined,
      location: nextLocation.trim() || undefined,
      experienceLevel: nextExp && nextExp !== "ALL" ? nextExp : undefined,
      category: nextCat || undefined,
      workMode: nextWorkMode && nextWorkMode !== "ALL" ? nextWorkMode : undefined,
      employmentType: nextEmpType && nextEmpType !== "ALL" ? nextEmpType : undefined,
      hasReferral: nextRef ? true : undefined,
    });
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
      location.trim() ||
      (experienceLevel && experienceLevel !== "ALL") ||
      category ||
      (workMode && workMode !== "ALL") ||
      (employmentType && employmentType !== "ALL") ||
      hasReferral
  );

  const isAiActive =
    (category && (category.includes("ai") || category.includes("ml"))) ||
    search.trim().toLowerCase() === "ai" ||
    search.trim().toLowerCase() === "ai/ml";

  return (
    <div className="w-full max-w-5xl mx-auto space-y-3">
      {/* Main Glassmorphic Command Search Bar */}
      <form
        onSubmit={handleSubmit}
        className="relative rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-slate-700/70 p-2 sm:p-2.5 shadow-2xl shadow-indigo-950/20 backdrop-blur-2xl ring-1 ring-white/10 hover:border-slate-600/80 transition-all duration-300"
      >
        {/* Subtle Ambient Top Glow */}
        <div className="absolute -top-px left-8 right-8 h-px bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent pointer-events-none" />

        {/* Responsive Grid / Flex Container */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          {/* Segment 1: Role / Keyword */}
          <div className="md:col-span-4 relative flex items-center bg-slate-950/70 rounded-xl sm:rounded-2xl border border-slate-800/80 hover:border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all px-3 py-2.5 sm:py-3">
            <Search className="w-4 h-4 text-indigo-400 shrink-0 mr-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Role, skills (e.g. SDE, React, Python)..."
              className="w-full bg-transparent text-white placeholder-slate-400 text-xs sm:text-sm font-medium focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Clear role search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Segment 2: Location */}
          <div className="md:col-span-3 relative flex items-center bg-slate-950/70 rounded-xl sm:rounded-2xl border border-slate-800/80 hover:border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all px-3 py-2.5 sm:py-3">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mr-2.5" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (e.g. Bengaluru, Remote)..."
              className="w-full bg-transparent text-white placeholder-slate-400 text-xs sm:text-sm font-medium focus:outline-none"
            />
            {location && (
              <button
                type="button"
                onClick={() => setLocation("")}
                className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Clear location"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Segment 3: Experience Dropdown */}
          <div className="md:col-span-2 relative flex items-center bg-slate-950/70 rounded-xl sm:rounded-2xl border border-slate-800/80 hover:border-slate-700/80 focus-within:border-indigo-500 transition-all px-3 py-2.5 sm:py-3 cursor-pointer">
            <Briefcase className="w-4 h-4 text-purple-400 shrink-0 mr-2" />
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full bg-transparent text-white text-xs sm:text-sm font-medium focus:outline-none cursor-pointer appearance-none pr-5 truncate"
            >
              <option value="ALL" className="bg-slate-900 text-white">All Experience</option>
              <option value="FRESHER" className="bg-slate-900 text-white">Fresher / 2025-26</option>
              <option value="ZERO_TO_ONE" className="bg-slate-900 text-white">0 – 1 Years</option>
              <option value="ONE_TO_THREE" className="bg-slate-900 text-white">1 – 3 Years</option>
              <option value="THREE_TO_FIVE" className="bg-slate-900 text-white">3 – 5 Years</option>
              <option value="ZERO_TO_FIVE" className="bg-slate-900 text-white">0 – 5 Years</option>
              <option value="FIVE_PLUS" className="bg-slate-900 text-white">5+ Years</option>
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 shrink-0" />
          </div>

          {/* Segment 4: Category Dropdown & Submit Button */}
          <div className="md:col-span-3 flex flex-col sm:flex-row items-stretch gap-2">
            {categories.length > 0 && (
              <div className="relative flex-1 flex items-center bg-slate-950/70 rounded-xl sm:rounded-2xl border border-slate-800/80 hover:border-slate-700/80 focus-within:border-indigo-500 transition-all px-3 py-2.5 sm:py-3 cursor-pointer min-w-0">
                <Layers className="w-4 h-4 text-amber-400 shrink-0 mr-2" />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-transparent text-white text-xs sm:text-sm font-medium focus:outline-none cursor-pointer appearance-none pr-5 truncate"
                >
                  <option value="" className="bg-slate-900 text-white">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug} className="bg-slate-900 text-white">
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 shrink-0" />
              </div>
            )}

            {/* Gradient Search Action CTA */}
            <button
              type="submit"
              disabled={isSearching}
              className="relative px-6 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 hover:shadow-indigo-500/40 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              <span>{isSearching ? "Searching..." : "Search"}</span>
              <ArrowRight className="w-3.5 h-3.5 text-indigo-200" />
            </button>
          </div>
        </div>

        {/* Active Filter Clear Bar */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between px-3 pt-2.5 mt-2 border-t border-slate-800 text-xs text-slate-400">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-300 font-medium">Filter active</span>
              {search && <span className="text-slate-500 hidden sm:inline">&ldquo;{search}&rdquo;</span>}
              {location && <span className="text-slate-500 hidden sm:inline">in {location}</span>}
              {hasReferral && <span className="text-amber-400 font-semibold">• Referral Only</span>}
              {workMode === "REMOTE" && <span className="text-emerald-400 font-semibold">• Remote</span>}
              {employmentType === "INTERNSHIP" && <span className="text-indigo-400 font-semibold">• Internship</span>}
            </span>
            <button
              type="button"
              onClick={handleClear}
              className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1.5 transition-colors py-0.5 px-2 rounded-lg hover:bg-indigo-500/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear filters</span>
            </button>
          </div>
        )}
      </form>

      {/* Modern Quick-Discovery Filter Chips with Toggle & Active State */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-1">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
          <Filter className="w-3 h-3 text-indigo-400" />
          <span>Quick:</span>
        </span>

        <button
          type="button"
          onClick={() => handleQuickFilter("referral")}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all hover:scale-[1.02] cursor-pointer ${
            hasReferral
              ? "bg-amber-400 text-slate-950 font-bold border border-amber-300 ring-2 ring-amber-400/50 shadow-md shadow-amber-500/30"
              : "bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-sm"
          }`}
        >
          <span>✨ 100% Free Referrals</span>
          {hasReferral && <span className="text-[10px] ml-0.5">✓</span>}
        </button>

        <button
          type="button"
          onClick={() => handleQuickFilter("remote")}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all hover:scale-[1.02] cursor-pointer ${
            workMode === "REMOTE"
              ? "bg-emerald-400 text-slate-950 font-bold border border-emerald-300 ring-2 ring-emerald-400/50 shadow-md shadow-emerald-500/30"
              : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-sm"
          }`}
        >
          <span>🌐 Remote Roles</span>
          {workMode === "REMOTE" && <span className="text-[10px] ml-0.5">✓</span>}
        </button>

        <button
          type="button"
          onClick={() => handleQuickFilter("internship")}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all hover:scale-[1.02] cursor-pointer ${
            employmentType === "INTERNSHIP"
              ? "bg-indigo-500 text-white font-bold border border-indigo-400 ring-2 ring-indigo-400/50 shadow-md shadow-indigo-500/30"
              : "bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shadow-sm"
          }`}
        >
          <span>⚡ SDE Internships</span>
          {employmentType === "INTERNSHIP" && <span className="text-[10px] ml-0.5">✓</span>}
        </button>

        <button
          type="button"
          onClick={() => handleQuickFilter("fresher")}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all hover:scale-[1.02] cursor-pointer ${
            experienceLevel === "FRESHER"
              ? "bg-purple-500 text-white font-bold border border-purple-400 ring-2 ring-purple-400/50 shadow-md shadow-purple-500/30"
              : "bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 shadow-sm"
          }`}
        >
          <span>🎓 Fresher (2025/2026)</span>
          {experienceLevel === "FRESHER" && <span className="text-[10px] ml-0.5">✓</span>}
        </button>

        <button
          type="button"
          onClick={() => handleQuickFilter("ai")}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all hover:scale-[1.02] cursor-pointer ${
            isAiActive
              ? "bg-cyan-400 text-slate-950 font-bold border border-cyan-300 ring-2 ring-cyan-400/50 shadow-md shadow-cyan-500/30"
              : "bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm"
          }`}
        >
          <span>🤖 AI & ML</span>
          {isAiActive && <span className="text-[10px] ml-0.5">✓</span>}
        </button>
      </div>
    </div>
  );
}
