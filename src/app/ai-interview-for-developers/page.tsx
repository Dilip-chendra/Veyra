import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, Code, Shield, Layers, HelpCircle, GitBranch, Server } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "AI Interview for Developers — Technical Rigor for Mid & Senior Engineers | Veyra AI",
  description:
    "Interview practice designed for experienced software engineers. Defend distributed systems architectures, debug production concurrency, and master Staff-level technical rounds.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview-for-developers",
  },
  openGraph: {
    title: "AI Interview for Developers — Technical Rigor for Mid & Senior Engineers | Veyra AI",
    description:
      "Interview practice designed for experienced software engineers. Defend distributed systems architectures, debug production concurrency, and master Staff-level technical rounds.",
    url: "https://veyrai.world/ai-interview-for-developers",
    type: "website",
  },
};

export default function AiInterviewForDevelopersPage() {
  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "AI Interview",
        "item": "https://veyrai.world/ai-interview",
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": "For Developers",
        "item": "https://veyrai.world/ai-interview-for-developers",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "How does Veyra challenge Senior and Staff engineers differently than juniors?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "For senior engineers, the AI focuses less on trivial syntax and heavily on architectural trade-offs, operational failure modes, multi-region database replication, horizontal scaling bottlenecks, and organizational alignment.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I test my defense of real past production incidents?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. In the Project and Behavioral Defense rounds, the AI probes real incidents listed on your resume, challenging your root-cause analyses, blameless post-mortem conclusions, and preventative architecture changes.",
        },
      },
      {
        "@type": "Question",
        "name": "Does Veyra AI support system design and concurrency questions?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyra includes dedicated tracks for distributed caching, database sharding, event-driven pipelines, deadlock prevention, and thread-safety verification in code.",
        },
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, faqSchema]} />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-16">
        <nav className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Link href="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <Link href="/ai-interview" className="hover:text-white transition-colors">AI Interview</Link>
          <span>/</span>
          <span className="text-indigo-400">For Developers</span>
        </nav>

        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Server className="w-3.5 h-3.5" />
            <span>Senior SDE &amp; Staff Engineering</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            AI Interview for Developers: Senior Technical Rigor &amp; Architecture Defense
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Move beyond elementary algorithm puzzles. Spar with an autonomous Engineering Director who challenges distributed scalability, concurrency pitfalls, database index design, and operational resilience.
          </p>
          <div className="flex flex-wrap gap-4 items-center pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Developer Calibration Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/system-design-interview"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Explore Architecture Defense Track →
            </Link>
          </div>
        </header>

        {/* 3 Pillars of Senior Evaluation */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            What Sets Senior Engineering Interviews Apart
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Layers className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Operational Trade-offs</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Evaluating network latency vs. data consistency, write amplification in LSM-trees, and cost implications of cloud architecture choices.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <GitBranch className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Concurrency &amp; Failure Modes</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Explaining how systems behave during partial network partitions, split-brain conditions, cascading cache stampedes, and database deadlocks.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Code className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Production Code Quality</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Writing robust code with explicit error handling, bounded queues, graceful degradation, and resource cleanup under load.
              </p>
            </div>
          </div>
        </section>

        {/* Evaluator Persona Dynamic */}
        <section className="p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
          <h2 className="text-2xl font-bold text-white">
            Choose Your Evaluator Leadership Style
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <span className="text-xs font-mono text-indigo-400 font-bold">Pragmatic VP / Director</span>
              <h3 className="text-lg font-bold text-white">Marcus Vance</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Focuses on delivery timelines, technical debt management, ROI of architectural redesigns, and cross-team engineering execution.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <span className="text-xs font-mono text-purple-400 font-bold">Principal Systems Architect</span>
              <h3 className="text-lg font-bold text-white">Elena Rostova</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Unforgiving on distributed systems correctness, replication lag, memory alignment, and low-level algorithmic efficiency.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Developer FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How does Veyra challenge Senior and Staff engineers differently than juniors?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                For senior engineers, the AI focuses less on trivial syntax and heavily on architectural trade-offs, operational failure modes, multi-region database replication, horizontal scaling bottlenecks, and organizational alignment.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I test my defense of real past production incidents?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. In the Project and Behavioral Defense rounds, the AI probes real incidents listed on your resume, challenging your root-cause analyses, blameless post-mortem conclusions, and preventative architecture changes.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Does Veyra AI support system design and concurrency questions?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyra includes dedicated tracks for distributed caching, database sharding, event-driven pipelines, deadlock prevention, and thread-safety verification in code.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Calibrate Your Senior Engineering Depth</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Prepare for tier-1 Staff and Senior loops with realistic conversational pushback.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Developer Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
