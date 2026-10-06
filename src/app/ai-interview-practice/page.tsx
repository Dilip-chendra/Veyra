import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, CheckCircle2, Mic, Target, RefreshCw, BarChart3, HelpCircle } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "AI Interview Practice — Deliberate Voice & Technical Interview Preparation | Veyra AI",
  description:
    "Practice coding, system design, and behavioral interviews out loud with an intelligent voice AI interviewer. Get instant feedback on your reasoning, delivery, and trade-offs.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview-practice",
  },
  openGraph: {
    title: "AI Interview Practice — Deliberate Voice & Technical Interview Preparation | Veyra AI",
    description:
      "Practice coding, system design, and behavioral interviews out loud with an intelligent voice AI interviewer. Get instant feedback on your reasoning, delivery, and trade-offs.",
    url: "https://veyrai.world/ai-interview-practice",
    type: "website",
  },
};

export default function AiInterviewPracticePage() {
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
        "name": "AI Interview Practice",
        "item": "https://veyrai.world/ai-interview-practice",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Why is voice AI interview practice better than reading solutions?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Reading solutions creates an illusion of competence. In real interviews, you must vocalize your thoughts while writing code and managing conversational pressure. Practicing with an AI interviewer bridges the gap between knowing an algorithm and delivering it smoothly aloud.",
        },
      },
      {
        "@type": "Question",
        "name": "How many AI practice sessions should I do before an interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Most candidates see substantial improvement after 5 to 8 focused sessions. We recommend starting with 1 baseline diagnostic, followed by 3 to 4 targeted micro-drills on identified gaps, and 2 full-length timed simulations.",
        },
      },
      {
        "@type": "Question",
        "name": "Does Veyra AI provide coding feedback or just speech feedback?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Both. Veyra provides an integrated Monaco code editor and cloud execution sandbox that runs real unit tests against your solution, while simultaneously evaluating your spoken reasoning, Big-O complexity explanation, and trade-off defense.",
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
          <span className="text-indigo-400">Practice</span>
        </nav>

        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Target className="w-3.5 h-3.5" />
            <span>Deliberate Practice Framework</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            AI Interview Practice: Master Spoken Technical &amp; System Design Interviews
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Eliminate interview freeze by training in a real-time conversational arena. Veyra AI listens to your reasoning, interrogates assumptions, and scores your performance against industry engineering rubrics.
          </p>
          <div>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Practice Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </header>

        {/* 4 Pillars of Practice */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Why Deliberate Voice Practice Works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Mic className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Thinking Out Loud Under Pressure</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Train your brain to narrate trade-offs and edge cases simultaneously while typing code. Eliminate awkward silences and rambling answers.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <RefreshCw className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Instant Iteration Loops</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Receive instant diagnostic reports after each session. Drill down into specific architectural gaps without waiting days for human feedback.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <BarChart3 className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Objective Competency Tracking</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Measure your progression across 7 competency dimensions over time. Track whether your problem decomposition and vocal cadence improve.
              </p>
            </div>
          </div>
        </section>

        {/* Practice Tracks */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Curated Practice Tracks Available on Veyra
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-[11px] font-mono text-indigo-400">Track 01</span>
              <h3 className="text-base font-bold text-white">Frontend &amp; Fullstack Engineering</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                React rendering lifecycles, state management, SSR vs. hydration, WebSockets, bundle optimization, and API client design.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-[11px] font-mono text-indigo-400">Track 02</span>
              <h3 className="text-base font-bold text-white">Backend &amp; Distributed Systems</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Database indexing, ACID vs. BASE, caching strategies, rate limiters, message queues, and distributed consensus.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-[11px] font-mono text-indigo-400">Track 03</span>
              <h3 className="text-base font-bold text-white">AI, ML &amp; GenAI Engineering</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Transformers, attention mechanics, RAG pipelines, fine-tuning vs prompting, vector search, and agentic workflows.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-[11px] font-mono text-indigo-400">Track 04</span>
              <h3 className="text-base font-bold text-white">Leadership &amp; Behavioral Defense</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Production outage post-mortems, cross-functional engineering conflict, prioritization trade-offs, and technical mentorship.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Practice FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Why is voice AI interview practice better than reading solutions?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Reading solutions creates an illusion of competence. In real interviews, you must vocalize your thoughts while writing code and managing conversational pressure. Practicing with an AI interviewer bridges the gap between knowing an algorithm and delivering it smoothly aloud.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How many AI practice sessions should I do before an interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Most candidates see substantial improvement after 5 to 8 focused sessions. We recommend starting with 1 baseline diagnostic, followed by 3 to 4 targeted micro-drills on identified gaps, and 2 full-length timed simulations.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Does Veyra AI provide coding feedback or just speech feedback?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Both. Veyra provides an integrated Monaco code editor and cloud execution sandbox that runs real unit tests against your solution, while simultaneously evaluating your spoken reasoning, Big-O complexity explanation, and trade-off defense.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Ready to Practice Out Loud?</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Get 3 free interview calibrations. Select your target role and start practicing within seconds.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Launch Free Practice Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
