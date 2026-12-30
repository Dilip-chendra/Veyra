import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeroVisual } from "@/components/marketing/MarketingHeroVisual";
import { Sparkles, ArrowRight, Code, Terminal, CheckCircle2, Zap, Shield, Play } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Coding Interview Practice — Live Code Execution",
  description:
    "Practice coding interviews with Veyrai: live multi-language execution, spoken constraint clarification, complexity analysis, and edge case probing.",
  alternates: {
    canonical: "https://veyrai.world/coding-interview",
  },
  openGraph: {
    title: "AI Coding Interview Practice — Live Code Execution",
    description:
      "Practice coding interviews with Veyrai: live multi-language execution, spoken constraint clarification, complexity analysis, and edge case probing.",
    url: "https://veyrai.world/coding-interview",
    type: "website",
  },
};

export default function CodingInterviewPage() {
  const languages = ["Python 3", "TypeScript / JS", "Go", "Java", "C++", "Rust"];
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Veyrai", path: "/" },
    { name: "AI Interview", path: "/ai-interview" },
    { name: "AI Coding Interview", path: "/coding-interview" },
  ]);

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={breadcrumbs} />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
        <div className="space-y-5 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-400">
            <Code className="w-3.5 h-3.5" />
            <span>Interactive Algorithmic Arena</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            AI Coding Interview Practice — Defend Your Code in Real Time
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Interviews at tier-1 tech companies aren’t just about getting a green checkmark. 
            They evaluate how you communicate tradeoffs, handle edge cases, and reason through time and space complexity out loud.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 transition-all"
            >
              <span>Practice Coding Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/coding"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 transition-all"
            >
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span>Launch Live Code Sandbox</span>
            </Link>
          </div>
        </div>
        <MarketingHeroVisual
          src="/images/marketing/coding-system-design.webp"
          alt="Engineer working through a live coding editor and a system architecture diagram"
          width={1448}
          height={1086}
        />
        </div>

        {/* Capabilities Grid */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Live Coding Interview Capabilities
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Terminal className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Full Monaco Editor</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Syntax highlighting, automatic indentation, autocomplete, and seamless keybindings in the same editor powering VS Code.
            </p>
          </div>

          <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Play className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Isolated Piston Runtime</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Your code compiles and executes securely against automated test suites in dedicated sandboxed containers within 300ms.
            </p>
          </div>

          <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Real-Time Complexity Analysis</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Veyrai analyzes your algorithmic loops, recursion depth, and memory allocations, challenging you on O(n log n) vs O(n) improvements.
            </p>
          </div>
          </div>
        </section>

        {/* Supported Languages */}
        <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4">
          <h2 className="text-base font-bold text-white uppercase font-mono tracking-wider text-xs">Supported Languages &amp; Environments</h2>
          <div className="flex flex-wrap gap-2.5">
            {languages.map((lang, idx) => (
              <span key={idx} className="px-3.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-mono text-slate-200">
                {lang}
              </span>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Sharpen Your Coding Interview Skills</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Experience an interviewer that asks why you picked a hash map over a trie.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 transition-all"
            >
              <span>Start Coding Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
