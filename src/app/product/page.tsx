import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, Mic, Code, Layers, Shield, Brain, CheckCircle2 } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Product Overview — Autonomous Spoken Interviewing",
  description:
    "Explore Veyrai: the autonomous voice AI interviewer featuring sub-200ms spoken conversation, adaptive follow-ups, live coding, and rubric scoring.",
  alternates: {
    canonical: "https://veyrai.world/product",
  },
  openGraph: {
    title: "Product Overview — Autonomous Spoken Interviewing",
    description:
      "Explore Veyrai: the autonomous voice AI interviewer featuring sub-200ms spoken conversation, adaptive follow-ups, live coding, and rubric scoring.",
    url: "https://veyrai.world/product",
    type: "website",
  },
};

export default function ProductPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Product", path: "/product" },
        ])}
      />
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-20">
        
        {/* Hero Section */}
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Autonomous Technical Interview Platform</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.08] text-white">
            The Autonomous AI Human Interviewer for Modern Engineering
          </h1>
          <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed">
            Veyrai replaces passive test questionnaires with an authentic conversational interviewer. 
            It listens, interrupts, probes technical trade-offs, inspects your live code, and compiles 
            an evidence-backed scorecard cited directly from the transcript.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-4">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl font-bold text-sm bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-indigo-600/25 transition-all"
            >
              <span>Start Free Practice Interview</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 transition-all"
            >
              <span>See How It Works</span>
            </Link>
          </div>
        </div>

        {/* 4 Architectural Pillars */}
        <div className="space-y-8">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Product Architecture & Capabilities</h2>
            <p className="text-sm text-slate-400">Engineered from first principles for sub-second conversational realism.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4 hover:border-indigo-500/40 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <Mic className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">Sub-200ms Spoken Turn-Taking</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Powered by direct streaming WebSockets with Cartesia Ink-2 speech-to-text and Sonic-3.6 speech synthesis. 
                Natural speech pauses, human-like cadence, and instant verbal interruption support when you speak mid-sentence.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4 hover:border-purple-500/40 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Brain className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">Contextual Memory &amp; Adaptive Branching</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Veyrai extracts candidate profile claims, tech stacks, and career milestones. If you mention designing 
                a high-throughput Kafka pipeline, the interviewer dives into partition rebalancing, backpressure, and exactly-once semantics.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4 hover:border-emerald-500/40 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Code className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">Live Code Execution &amp; Defense</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Integrated Monaco editor connected to isolated Piston execution clusters. 
                Write code in Python, TypeScript, Go, Java, C++, or Rust while the interviewer observes test passes and analyzes time/space complexity.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4 hover:border-amber-500/40 transition-all">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <Layers className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white">System Design Canvas</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Interactive architecture whiteboard allowing candidates to draw microservices, message queues, caches, and database replicas. 
                Veyrai tests your distributed consensus, failover models, and scaling bottlenecks in real time.
              </p>
            </div>
          </div>
        </div>

        {/* Evidence & Integrity */}
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-b from-white/[0.04] to-transparent border border-white/10 space-y-6">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase tracking-wider">
            <Shield className="w-4 h-4" />
            <span>Verifiable Accuracy Policy</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Zero Fake Data, Absolute Objectivity</h2>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            Generic interview tools produce arbitrary percentages with no justification. Veyrai operates on strict evidentiary principles: 
            every competency score links directly to timestamped audio clips and transcript excerpts, giving candidates actionable insights and employers defensible assessment records.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
            <div className="flex items-center gap-2.5 text-xs text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Timestamped Transcript Citations</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Multi-Tenant Data Isolation</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Algorithmic &amp; Behavioral Synthesis</span>
            </div>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
