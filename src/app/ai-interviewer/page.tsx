import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, Check, X, Shield, Mic, Brain, Code, Target, HelpCircle } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai Human Interviewer — Next-Gen Autonomous Voice Interviewing",
  description:
    "Veyrai is the autonomous AI human interviewer that listens, probes, and challenges you like a senior engineering leader with sub-200ms voice response times.",
  alternates: {
    canonical: "https://veyrai.world/ai-interviewer",
  },
  openGraph: {
    title: "Veyrai Human Interviewer — Autonomous Voice Technical Interviews",
    description:
      "Veyrai is the autonomous AI human interviewer that listens, probes, and challenges you like a senior engineering leader with sub-200ms voice response times.",
    url: "https://veyrai.world/ai-interviewer",
    type: "website",
  },
};

export default function AiInterviewerPage() {
  const comparisons = [
    {
      feature: "Spoken Response Latency",
      legacy: "2,000ms – 4,000ms awkward delays",
      veyrai: "Sub-200ms streaming turn-taking",
    },
    {
      feature: "Interview Strategy",
      legacy: "Rigid sequential question lists",
      veyrai: "Dynamic context-driven dialogue branching",
    },
    {
      feature: "Candidate Memory",
      legacy: "Resets every turn or question",
      veyrai: "Tracks claims, tech stacks & contradictions",
    },
    {
      feature: "Code & Architecture Evaluation",
      legacy: "Binary test pass/fail checkers",
      veyrai: "Real-time verbal trade-off & complexity defense",
    },
    {
      feature: "Scoring Integrity",
      legacy: "Opaque single-number ratings",
      veyrai: "Zero fake data — timestamped transcript citations",
    },
  ];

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
        "name": "AI Interviewer",
        "item": "https://veyrai.world/ai-interviewer",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What is an autonomous AI human interviewer?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "An autonomous AI human interviewer is an intelligent system capable of conducting bidirectional voice conversations, analyzing code syntax and execution, and probing engineering decisions like a human engineering manager.",
        },
      },
      {
        "@type": "Question",
        "name": "How does Veyrai achieve sub-200ms voice latency?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "By replacing batch audio conversion pipelines with bidirectional WebSockets, streaming LLM token generation, and real-time raw PCM synthesis powered by Cartesia Sonic-3.6.",
        },
      },
      {
        "@type": "Question",
        "name": "Does Veyrai remember what I said earlier in the interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai maintains a multi-turn conversational context graph across the entire interview session, detecting contradictions, checking resume claims, and following up on earlier statements.",
        },
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, faqSchema]} />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        {/* Navigation Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Link href="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <span className="text-indigo-400">AI Human Interviewer</span>
        </nav>

        {/* Hero */}
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Autonomous AI Interviewer</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.06] text-white">
            Veyrai Human Interviewer: Conversational Realism for Engineers
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Standard interview practice tools treat candidates like test-takers completing forms. 
            Veyrai interviews you like an experienced human interviewer: reacting to your reasoning, 
            questioning your assumptions, and pushing you to demonstrate true engineering depth.
          </p>
          <div className="pt-2 flex flex-wrap gap-4 items-center">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Practice With Veyrai Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/ai-interview"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Read the Complete AI Interview Guide →
            </Link>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Why Veyrai Outperforms Legacy Tools</h2>
            <p className="text-sm text-slate-400">Direct comparison against traditional mock interview chatbots.</p>
          </div>

          <div className="overflow-x-auto w-full min-w-0 max-w-full rounded-3xl border border-white/10 bg-white/[0.02]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 uppercase font-mono text-[11px] tracking-wider">
                  <th className="p-4 sm:p-6">Capability</th>
                  <th className="p-4 sm:p-6 text-slate-400">Legacy Mock Bots</th>
                  <th className="p-4 sm:p-6 text-indigo-300 bg-indigo-500/10">Veyrai Human Interviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {comparisons.map((item, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02]">
                    <td className="p-4 sm:p-6 font-semibold text-white">{item.feature}</td>
                    <td className="p-4 sm:p-6 text-slate-400 flex items-center gap-2">
                      <X className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>{item.legacy}</span>
                    </td>
                    <td className="p-4 sm:p-6 text-slate-200 bg-indigo-500/[0.05] font-medium">
                      <div className="flex items-center gap-2 text-indigo-200">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{item.veyrai}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Evaluator Personas */}
        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Autonomous Evaluator Personas</h2>
            <p className="text-sm text-slate-400">Choose the interview leadership style that matches your target company.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4">
              <span className="text-xs font-mono px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300">
                Engineering Director
              </span>
              <h3 className="text-xl font-bold text-white">Marcus Vance</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Direct, pragmatic, and focused on architectural viability, business alignment, and system resilience. 
                Marcus tests your engineering judgement, operational ownership, and conflict resolution under ambiguity.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4">
              <span className="text-xs font-mono px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300">
                Principal Systems Architect
              </span>
              <h3 className="text-xl font-bold text-white">Elena Rostova</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Rigorous, analytical, and uncompromising on distributed consensus, data modeling, and low-level concurrency. 
                Elena drills into edge cases, latency boundaries, and algorithmic complexity.
              </p>
            </div>
          </div>
        </div>

        {/* FAQs */}
        <div className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>AI Interviewer FAQs</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What is an autonomous AI human interviewer?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                An autonomous AI human interviewer is an intelligent system capable of conducting bidirectional voice conversations, analyzing code syntax and execution, and probing engineering decisions like a human engineering manager.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How does Veyrai achieve sub-200ms voice latency?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                By replacing batch audio conversion pipelines with bidirectional WebSockets, streaming LLM token generation, and real-time raw PCM synthesis powered by Cartesia Sonic-3.6.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Does Veyrai remember what I said earlier in the interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyrai maintains a multi-turn conversational context graph across the entire interview session, detecting contradictions, checking resume claims, and following up on earlier statements.
              </p>
            </div>
          </div>
        </div>

        {/* Final CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Meet Your Next Interviewer</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Experience realistic technical sparring that prepares you for top-tier technology companies.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Evaluation</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
