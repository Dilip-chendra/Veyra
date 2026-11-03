import React from "react";
import Link from "next/link";
import { Briefcase, ArrowLeft, Search, CheckCircle2 } from "lucide-react";
import { formatJobDate } from "@/lib/data/jobFormatters";

export interface JobTombstoneViewProps {
  slug: string;
  jobTitle: string;
  reason?: string;
  deletedAt?: Date | string;
}

export function JobTombstoneView({ slug, jobTitle, reason, deletedAt }: JobTombstoneViewProps) {
  const formattedDate = deletedAt ? formatJobDate(deletedAt) : "recently";

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-[#06070d]">
      <div className="max-w-xl w-full text-center space-y-6 p-8 rounded-3xl bg-slate-900/60 border border-slate-800 shadow-2xl backdrop-blur-xl">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto shadow-inner">
          <Briefcase className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-[11px] font-mono font-bold tracking-wider uppercase">
            HTTP 410 &bull; Listing Retired
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Opportunity Closed
          </h1>
          <p className="text-sm text-slate-300">
            The opening for <strong className="text-white">&ldquo;{jobTitle}&rdquo;</strong> was filled or retired by the employer on {formattedDate}.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-xs text-slate-400 space-y-2 text-left">
          <div className="flex items-center gap-2 text-slate-300 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Looking for fresh opportunities?</span>
          </div>
          <p>
            Veyrai hosts curated and verified technical jobs, fresher roles, and internships with transparent salary benchmarks and 1-click AI mock interview prep.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/jobs"
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all"
          >
            <Search className="w-4 h-4" />
            <span>Explore Active Jobs &amp; Internships</span>
          </Link>
          <Link
            href="/"
            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
