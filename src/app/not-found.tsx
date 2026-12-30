import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Briefcase, Compass, Home, Search } from "lucide-react";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Page Not Found",
  description: "The requested Veyrai page could not be found. Explore AI mock interviews, verified jobs, or developer compilers.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-36 pb-24 flex flex-col items-center justify-center text-center space-y-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-300">
          <span>404 · Route Not Found</span>
        </div>

        <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
          This Page Could Not Be Found
        </h1>

        <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
          The link you followed may have moved or expired. Jump back to Veyrai&apos;s main hubs below to practice AI interviews, check ATS resume readiness, or browse open tech roles.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg text-left">
          <Link
            href="/"
            className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-400/50 transition flex items-center justify-between"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <Home className="w-4 h-4 text-indigo-400" />
              Veyrai Home
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
          <Link
            href="/jobs"
            className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-emerald-400/50 transition flex items-center justify-between"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <Briefcase className="w-4 h-4 text-emerald-400" />
              Jobs &amp; Internships
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
          <Link
            href="/ai-mock-interview"
            className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-400/50 transition flex items-center justify-between"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <Compass className="w-4 h-4 text-amber-300" />
              AI Mock Interviews
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
          <Link
            href="/resume-intelligence"
            className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-indigo-400/50 transition flex items-center justify-between"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <Search className="w-4 h-4 text-cyan-300" />
              Resume Intelligence
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
