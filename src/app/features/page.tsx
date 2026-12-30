import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  Mic,
  Brain,
  Code,
  Layers,
  FileText,
  Shield,
  Zap,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Platform Features — Voice AI & Code Sandbox",
  description:
    "Explore Veyrai features: low-latency voice turn-taking, contextual memory, Monaco editor, system design canvas, and evidence-backed evaluation.",
  alternates: {
    canonical: "https://veyrai.world/features",
  },
  openGraph: {
    title: "Platform Features — Voice AI & Code Sandbox",
    description:
      "Explore Veyrai features: low-latency voice turn-taking, contextual memory, Monaco editor, system design canvas, and evidence-backed evaluation.",
    url: "https://veyrai.world/features",
    type: "website",
  },
};

export default function FeaturesPage() {
  const featureList = [
    {
      icon: Mic,
      title: "Real-Time Streaming Voice Engine",
      badge: "Sub-200ms Turn-Taking",
      description:
        "Direct WebSocket stream powered by Cartesia Ink-2 STT and Sonic-3.6 TTS. Candidates experience immediate spoken feedback with natural prosody and seamless mid-sentence interruption capability.",
    },
    {
      icon: Brain,
      title: "Dynamic Contextual Memory",
      badge: "Deep Claim Tracking",
      description:
        "Veyrai tracks claims across the entire conversation. If a candidate claims expertise in optimizing PostgreSQL query plans early on, the interviewer dynamically challenges them with real indexing and locking scenarios later.",
    },
    {
      icon: Code,
      title: "Isolated Code Execution Arena",
      badge: "7 Languages Supported",
      description:
        "Embedded Monaco editor connected to Piston multi-language execution runtimes. Test solutions in Python, TypeScript, Go, Java, C++, Rust, and C with automated complexity profiling.",
    },
    {
      icon: Layers,
      title: "Interactive System Design Canvas",
      badge: "Distributed Architecture",
      description:
        "Drag-and-drop architecture whiteboard to design complex distributed backends. Veyrai evaluates cache eviction strategies, database partitioning, API gateway design, and failure modes.",
    },
    {
      icon: FileText,
      title: "Evidence-Backed Scorecard & Training Plan",
      badge: "Zero Hallucinated Metrics",
      description:
        "Every evaluation metric cites verbatim timestamped transcript excerpts. Includes a structured 5-part remediation training plan pinpointing exact conceptual gaps.",
    },
    {
      icon: Lock,
      title: "Enterprise Multi-Tenant Security",
      badge: "Complete Isolation",
      description:
        "Strict row-level tenant isolation across PostgreSQL databases. Your interview recordings, transcripts, and code snippets are strictly private and never used to train public foundation models.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Platform Features", path: "/features" },
        ])}
      />
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-20">
        
        {/* Header */}
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Platform Capabilities</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            Veyrai Features — Built for Conversational Depth &amp; Technical Rigor
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Every feature in Veyrai is designed to recreate the nuance, challenge, and intelligence of sitting with a senior engineering director.
          </p>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featureList.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-white/[0.05] border border-white/10 text-slate-300">
                      {item.badge}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white">{item.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* CTA Banner */}
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-slate-900 border border-indigo-500/30 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center sm:text-left">
            <h2 className="text-2xl font-bold text-white">Experience Veyrai Firsthand</h2>
            <p className="text-sm text-slate-300">Test your skills in our live voice and coding arena.</p>
          </div>
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all shrink-0"
          >
            <span>Start Practice Session</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

      </main>
      <Footer />
    </div>
  );
}
