import React from "react";
import Link from "next/link";
import { Briefcase, ArrowLeft, Search } from "lucide-react";

export default function JobNotFoundPage() {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-[#06070d]">
      <div className="max-w-lg w-full text-center space-y-6 p-8 rounded-3xl bg-slate-900/60 border border-slate-800 shadow-2xl backdrop-blur-xl">
        <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700 text-slate-300 flex items-center justify-center mx-auto">
          <Briefcase className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-[11px] font-mono font-bold tracking-wider uppercase">
            HTTP 404 &bull; Job Not Found
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Job Posting Unavailable
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            This job opportunity does not exist or is no longer available on Veyrai Jobs.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/jobs"
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all"
          >
            <Search className="w-4 h-4" />
            <span>Browse Active Jobs</span>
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
