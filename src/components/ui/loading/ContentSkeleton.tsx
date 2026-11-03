"use client";

import React from "react";

export interface SkeletonProps {
  className?: string;
}

export function SkeletonBox({ className = "", rounded = "rounded-xl" }: { className?: string; rounded?: string }) {
  return (
    <div
      className={`bg-slate-800/60 animate-shimmer ${rounded} ${className}`}
      aria-hidden="true"
    />
  );
}

export function SkeletonText({
  lines = 3,
  className = "",
  lastLineWidth = "60%",
}: {
  lines?: number;
  className?: string;
  lastLineWidth?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-3.5 bg-slate-800/60 rounded-md animate-shimmer"
          style={{ width: i === lines - 1 ? lastLineWidth : "100%" }}
        />
      ))}
    </div>
  );
}

export function JobCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-[#090b14]/70 border border-white/5 p-6 space-y-4 animate-shimmer"
        >
          {/* Company & Meta header */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-800/80 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="w-28 h-3.5 rounded bg-slate-800/80" />
              <div className="w-40 h-2.5 rounded bg-slate-850/80" />
            </div>
            <div className="w-8 h-8 rounded-lg bg-slate-800/50 shrink-0" />
          </div>

          {/* Title */}
          <div className="w-3/4 h-5 rounded-lg bg-slate-800/80" />

          {/* Badges */}
          <div className="flex flex-wrap gap-2 pt-1">
            <div className="w-20 h-5 rounded-md bg-slate-800/70" />
            <div className="w-24 h-5 rounded-md bg-slate-800/70" />
            <div className="w-16 h-5 rounded-md bg-slate-800/70" />
          </div>

          {/* Footer with experience and action button */}
          <div className="flex items-center justify-between pt-3 border-t border-white/5">
            <div className="w-32 h-3 rounded bg-slate-800/60" />
            <div className="w-24 h-7 rounded-lg bg-slate-800/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function JobDetailSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6 pt-24 pb-16 px-4" aria-hidden="true">
      {/* Top Banner Card */}
      <div className="rounded-3xl bg-[#090b14]/90 border border-white/10 p-6 sm:p-8 space-y-6 animate-shimmer">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl bg-slate-800/80 shrink-0" />
          <div className="space-y-2.5 flex-1">
            <div className="w-48 h-4 rounded bg-slate-800/80" />
            <div className="w-3/4 h-6 rounded bg-slate-800/90" />
            <div className="flex gap-2 pt-1">
              <div className="w-24 h-5 rounded bg-slate-800/60" />
              <div className="w-28 h-5 rounded bg-slate-800/60" />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-4 border-t border-white/5">
          <div className="w-36 h-10 rounded-xl bg-slate-800/80" />
          <div className="w-28 h-10 rounded-xl bg-slate-800/60" />
        </div>
      </div>

      {/* Sections */}
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-[#090b14]/80 border border-white/5 p-6 space-y-3 animate-shimmer">
            <div className="w-40 h-5 rounded bg-slate-800/80" />
            <div className="space-y-2 pt-2">
              <div className="w-full h-3 rounded bg-slate-800/60" />
              <div className="w-5/6 h-3 rounded bg-slate-800/60" />
              <div className="w-4/6 h-3 rounded bg-slate-800/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardStatsSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-hidden="true">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-3 animate-shimmer"
        >
          <div className="flex items-center justify-between">
            <div className="w-20 h-3 rounded bg-slate-800" />
            <div className="w-8 h-8 rounded-lg bg-slate-800/80" />
          </div>
          <div className="w-16 h-7 rounded-lg bg-slate-800" />
          <div className="w-28 h-2.5 rounded bg-slate-850" />
        </div>
      ))}
    </div>
  );
}

export function DashboardWidgetsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      {/* Top Welcome Banner Skeleton */}
      <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 space-y-4 animate-shimmer">
        <div className="w-36 h-4 rounded-full bg-slate-800" />
        <div className="w-72 h-8 rounded-xl bg-slate-800" />
        <div className="w-full max-w-xl h-4 rounded bg-slate-850" />
      </div>

      {/* Stats row */}
      <DashboardStatsSkeleton />

      {/* Main split sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-3xl bg-slate-900/80 border border-slate-800 p-6 space-y-4 animate-shimmer">
          <div className="flex items-center justify-between">
            <div className="w-44 h-5 rounded bg-slate-800" />
            <div className="w-20 h-4 rounded bg-slate-800" />
          </div>
          <div className="space-y-3 pt-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 rounded-xl bg-slate-950/60 border border-slate-800/60 p-3 flex items-center justify-between">
                <div className="space-y-2 flex-1">
                  <div className="w-36 h-3 rounded bg-slate-800" />
                  <div className="w-24 h-2.5 rounded bg-slate-850" />
                </div>
                <div className="w-16 h-6 rounded-lg bg-slate-800" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-6 space-y-4 animate-shimmer">
          <div className="w-36 h-5 rounded bg-slate-800" />
          <div className="space-y-3 pt-2">
            <div className="h-24 rounded-2xl bg-slate-950/60 border border-slate-800/60 p-4" />
            <div className="h-24 rounded-2xl bg-slate-950/60 border border-slate-800/60 p-4" />
          </div>
        </div>
      </div>
    </div>
  );
}
