"use client";

import React, { useState, useEffect } from "react";
import { Search, MapPin, Briefcase, ChevronRight, X } from "lucide-react";
import { LoadingButton } from "@/components/ui/loading";

export interface JobSearchBarProps {
  initialSearch?: string;
  initialLocation?: string;
  initialExperience?: string;
  initialCategory?: string;
  categories?: { id: string; name: string; slug: string }[];
  isSearching?: boolean;
  onSearch: (filters: {
    search?: string;
    location?: string;
    experienceLevel?: string;
    category?: string;
  }) => void;
  onClear?: () => void;
}

export function JobSearchBar({
  initialSearch = "",
  initialLocation = "",
  initialExperience = "ALL",
  initialCategory = "",
  categories = [],
  isSearching = false,
  onSearch,
  onClear,
}: JobSearchBarProps) {
  const [search, setSearch] = useState(initialSearch);
  const [location, setLocation] = useState(initialLocation);
  const [experienceLevel, setExperienceLevel] = useState(initialExperience);
  const [category, setCategory] = useState(initialCategory);

  // Synchronize internal state whenever incoming props change (e.g. from sidebar, pills, reset, or back/forward)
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch({
      search: search.trim() || undefined,
      location: location.trim() || undefined,
      experienceLevel: experienceLevel && experienceLevel !== "ALL" ? experienceLevel : undefined,
      category: category || undefined,
    });
  };

  const handleClear = () => {
    setSearch("");
    setLocation("");
    setExperienceLevel("ALL");
    setCategory("");
    if (onClear) {
      onClear();
    } else {
      onSearch({
        search: undefined,
        location: undefined,
        experienceLevel: undefined,
        category: undefined,
      });
    }
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
    location.trim() ||
    (experienceLevel && experienceLevel !== "ALL") ||
    category
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-5xl mx-auto rounded-2xl bg-[#090b14]/90 border border-white/10 p-2 sm:p-2.5 shadow-2xl shadow-black/80 backdrop-blur-xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 sm:gap-2.5 items-center">
        {/* Search Input: Title / Keyword */}
        <div className="md:col-span-4 relative flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Role, skills (e.g. Full Stack, Python, SDE)..."
            className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-900/90 border border-white/10 text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-indigo-500 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 p-1 rounded-full text-slate-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Location Input */}
        <div className="md:col-span-3 relative flex items-center">
          <MapPin className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location (e.g. Hyderabad, Remote)..."
            className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-900/90 border border-white/10 text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-indigo-500 transition-colors"
          />
          {location && (
            <button
              type="button"
              onClick={() => setLocation("")}
              className="absolute right-3 p-1 rounded-full text-slate-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Experience Dropdown */}
        <div className="md:col-span-2 relative">
          <select
            value={experienceLevel}
            onChange={(e) => setExperienceLevel(e.target.value)}
            className="w-full px-3 py-3 rounded-xl bg-slate-900/90 border border-white/10 text-white text-xs sm:text-sm focus:outline-none focus:border-indigo-500 transition-colors cursor-pointer appearance-none"
          >
            <option value="ALL">All Experience</option>
            <option value="FRESHER">Fresher / 2025/2026 Batch</option>
            <option value="ZERO_TO_ONE">0 – 1 Years</option>
            <option value="ONE_TO_THREE">1 – 3 Years</option>
            <option value="THREE_TO_FIVE">3 – 5 Years</option>
            <option value="ZERO_TO_FIVE">0 – 5 Years</option>
            <option value="FIVE_PLUS">5+ Years</option>
          </select>
        </div>

        {/* Category Dropdown & Submit */}
        <div className="md:col-span-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {categories.length > 0 && (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-w-0 px-3 py-3 rounded-xl bg-slate-900/90 border border-white/10 text-white text-xs sm:text-sm focus:outline-none focus:border-indigo-500 transition-colors cursor-pointer appearance-none truncate"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {/* Submit Button */}
          <LoadingButton
            type="submit"
            isLoading={isSearching}
            loadingText="Searching..."
            variant="primary"
            className="w-full sm:w-auto px-5 py-3 rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5 shrink-0"
          >
            <span>Search</span>
            <ChevronRight className="w-4 h-4" />
          </LoadingButton>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-between px-2 pt-2.5 mt-1 border-t border-white/5 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Active search filters applied</span>
          </span>
          <button
            type="button"
            onClick={handleClear}
            className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear search filters</span>
          </button>
        </div>
      )}
    </form>
  );
}
