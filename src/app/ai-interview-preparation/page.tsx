import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, CheckCircle2, Shield, BookOpen, HelpCircle, CheckSquare, AlertCircle } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "AI Interview Preparation — How to Prepare for AI-Led & Technical Screenings | Veyra AI",
  description:
    "Complete preparation guide for AI-led interviews and technical screenings. Learn what AI evaluators listen for, how to structure responses, and how to avoid critical errors.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview-preparation",
  },
  openGraph: {
    title: "AI Interview Preparation — How to Prepare for AI-Led & Technical Screenings | Veyra AI",
    description:
      "Complete preparation guide for AI-led interviews and technical screenings. Learn what AI evaluators listen for, how to structure responses, and how to avoid critical errors.",
    url: "https://veyrai.world/ai-interview-preparation",
    type: "website",
  },
};

export default function AiInterviewPreparationPage() {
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
        "name": "AI Interview Preparation",
        "item": "https://veyrai.world/ai-interview-preparation",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What should I do if an AI interviewer mishears me?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Simply clarify your statement in the next turn: 'To clarify my previous point, I was referring to Redis clustering, not Postgres replication.' Modern AI interviewers re-evaluate and update their context graph immediately.",
        },
      },
      {
        "@type": "Question",
        "name": "Is keyword stuffing effective during an AI interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "No. Modern conversational AI interviewers analyze semantic coherence, trade-offs, and logical decomposition. Repeating buzzwords without explaining architectural implications flags your response as low-depth.",
        },
      },
      {
        "@type": "Question",
        "name": "What audio setup is recommended for an AI interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Use a standard wired or low-latency Bluetooth headset in a quiet room with minimal echo. A clean audio input ensures 99%+ transcription fidelity and prevents turn-taking misclassifications.",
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
          <span className="text-indigo-400">Preparation</span>
        </nav>

        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Candidate Preparation Guide</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            AI Interview Preparation: How to Ace AI-Powered Hiring Rounds
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Whether your upcoming interview is conducted by an AI screening agent or you are using AI to prepare for human FAANG rounds, learn the exact frameworks required to communicate engineering depth under pressure.
          </p>
          <div>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Test Your Readiness with Veyra AI</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </header>

        {/* What AI Evaluators Listen For */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            What Modern AI Evaluators Listen For
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <h3 className="text-base font-bold text-white">1. Structured Problem Decomposition</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Clarifying ambiguous scope, validating assumptions upfront, and decomposing monolithic problems into manageable sub-components before writing code.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <h3 className="text-base font-bold text-white">2. Trade-off Articulation</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Explaining why Solution A was chosen over Solution B in terms of time complexity, memory allocation, network latency, and operational cost.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <h3 className="text-base font-bold text-white">3. Verified Claim Ownership</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Defending specific technical claims from your resume with authentic firsthand knowledge of edge cases, failure recoveries, and implementation details.
              </p>
            </div>
          </div>
        </section>

        {/* 5-Step Preparation Checklist */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Pre-Interview Preparation Checklist
          </h2>
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <CheckSquare className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-white">Acoustic &amp; Environment Setup</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Use a wired headset or noise-cancelling microphone. Position yourself in a quiet room with minimal background echo.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <CheckSquare className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-white">Practice Thinking Aloud</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Never sit in total silence for more than 5 seconds. Vocalize your thought process: &quot;I&apos;m evaluating whether a min-heap or sorting is more efficient for this constraint...&quot;
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <CheckSquare className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-white">Standardize STAR Behavioral Stories</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Prepare 4 core project narratives structured as Situation, Task, Action, and Quantified Result to defend technical leadership.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <CheckSquare className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-white">Simulate Under Authentic Time Pressure</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Complete at least two full 45-minute timed sessions on <Link href="/ai-mock-interview" className="text-indigo-400 underline">Veyra AI</Link> to acclimate to conversational turn-taking.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Preparation FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What should I do if an AI interviewer mishears me?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Simply clarify your statement in the next turn: &apos;To clarify my previous point, I was referring to Redis clustering, not Postgres replication.&apos; Modern AI interviewers re-evaluate and update their context graph immediately.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Is keyword stuffing effective during an AI interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                No. Modern conversational AI interviewers analyze semantic coherence, trade-offs, and logical decomposition. Repeating buzzwords without explaining architectural implications flags your response as low-depth.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What audio setup is recommended for an AI interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Use a standard wired or low-latency Bluetooth headset in a quiet room with minimal echo. A clean audio input ensures 99%+ transcription fidelity and prevents turn-taking misclassifications.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Calibrate Your Interview Readiness</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Find your blind spots before your real hiring rounds begin. Start free with Veyra AI today.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Calibration Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
