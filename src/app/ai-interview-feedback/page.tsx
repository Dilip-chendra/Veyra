import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, BarChart3, CheckCircle2, Shield, FileCheck, Layers, HelpCircle, Code2, LineChart, Target } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Interview Feedback & Scorecards — Evidence-Based Analytics",
  description:
    "Explore Veyrai's comprehensive AI interview feedback engine. Multi-dimensional rubric scoring, verbatim transcript evidence, code execution verification, and personalized improvement plans.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview-feedback",
  },
  openGraph: {
    title: "AI Interview Feedback & Scorecards — Evidence-Based Analytics",
    description:
      "Explore Veyrai's comprehensive AI interview feedback engine. Multi-dimensional rubric scoring, verbatim transcript evidence, code execution verification, and personalized improvement plans.",
    url: "https://veyrai.world/ai-interview-feedback",
    type: "website",
  },
};

export default function AiInterviewFeedbackPage() {
  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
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
        "name": "AI Interview Feedback",
        "item": "https://veyrai.world/ai-interview-feedback",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        "name": "How does Veyrai generate objective feedback without hallucinating?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Every rating in a Veyrai scorecard links directly to verbatim timestamped citations from your verbal transcript or code execution output. The system strictly rejects unsupported scores or arbitrary numerical ratings.",
        },
      },
      {
        "@type": "Question",
        "name": "What dimensions are evaluated in the technical scorecard?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "The evaluation matrix assesses 5 core pillars: Problem Decomposition & Edge Case Discovery (25%), Technical Accuracy & Code Correctness (25%), Architectural Depth & Trade-offs (20%), Spoken Communication & Thought Articulation (15%), and Computational Efficiency / Big-O Analysis (15%).",
        },
      },
      {
        "@type": "Question",
        "name": "How fast do I receive my interview feedback report?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Your complete evaluation scorecard, audio breakdown, and personalized study roadmap are generated immediately upon completing your interview session, ready within 15–30 seconds.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I share my scorecard with recruiters or study peers?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Each completed interview generates a verified report URL that you can optionally keep private or share with mentors and hiring teams.",
        },
      },
    ],
  };

  const rubricDimensions = [
    {
      title: "Problem Decomposition & Edge Cases",
      weight: "25%",
      desc: "Did you clarify ambiguities before coding? Did you anticipate null inputs, boundary values, and race conditions?",
    },
    {
      title: "Technical Accuracy & Code Correctness",
      weight: "25%",
      desc: "Did your solution compile and pass test suites in the cloud sandbox? Was logic sound, idiomatic, and clean?",
    },
    {
      title: "Architectural Depth & Trade-offs",
      weight: "20%",
      desc: "Can you defend memory vs. speed trade-offs, caching invalidation, horizontal scaling, and consistency models?",
    },
    {
      title: "Communication & Spoken Articulation",
      weight: "15%",
      desc: "Did you talk through your thought process clearly out loud, or go silent? Was speech cadence and tone steady?",
    },
    {
      title: "Computational Efficiency (Big-O)",
      weight: "15%",
      desc: "Accurate analysis of asymptotic time and auxiliary space complexity across both average and worst-case scenarios.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={breadcrumbsSchema} />
      <JsonLd data={faqSchema} />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-24">
        
        {/* Hero */}
        <div className="max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Zero Fake Data • Evidence-Based Rubrics</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight text-white">
            AI Interview Feedback: Objective Scorecards &amp; Evidence-Based Reports
          </h1>
          <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed max-w-3xl">
            Human interviewers rarely give honest, actionable feedback. Veyrai delivers a comprehensive technical scorecard immediately after every session—complete with transcript citations, Big-O verification, and exact lines of improvement.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Get Your First Free Scorecard</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/ai-mock-interview"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-semibold text-sm bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10 transition-all"
            >
              <span>Explore AI Mock Interview</span>
            </Link>
          </div>
        </div>

        {/* 5-Dimensional Rubric Section */}
        <div className="space-y-8">
          <div className="space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              The 5-Dimensional Evaluation Rubric
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              Unlike generic pass/fail summaries, Veyrai evaluates you on a transparent 100-point matrix calibrated against senior engineering benchmarks.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rubricDimensions.map((item, idx) => (
              <div
                key={idx}
                className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-bold">
                    Weight: {item.weight}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}

            <div className="p-8 rounded-3xl bg-gradient-to-br from-indigo-950/40 to-slate-900 border border-indigo-500/30 flex flex-col justify-between space-y-4">
              <div>
                <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
                  Evidence First
                </span>
                <h3 className="text-lg font-bold text-white mt-1">Verbatim Transcript Citations</h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  Every score includes timestamped audio excerpts showing exactly where your explanation excelled or broke down.
                </p>
              </div>
              <div className="text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Zero fabricated ratings guarantee</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sample Scorecard Showcase */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-950/60 border border-white/10 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-mono text-indigo-400 uppercase tracking-widest font-semibold">
              Live Evaluation Artifact
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              What Inside a Veyrai Feedback Report Looks Like
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <Code2 className="w-6 h-6 text-indigo-400" />
              <h4 className="text-base font-bold text-white">Code &amp; Complexity Audit</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Analysis of execution time, auxiliary memory footprint, edge-case handling, and algorithmic optimization opportunities.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <BarChart3 className="w-6 h-6 text-indigo-400" />
              <h4 className="text-base font-bold text-white">Speech &amp; Delivery Metrics</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Detailed breakdowns of your words per minute, pause patterns, filler word count, and confidence articulation.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <Target className="w-6 h-6 text-indigo-400" />
              <h4 className="text-base font-bold text-white">Targeted Next-Step Plan</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Prioritized algorithmic drills, system design topics, and behavioral frameworks to study before your next mock.
              </p>
            </div>
          </div>
        </div>

        {/* FAQ Section */}
        <div className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {faqSchema.mainEntity.map((item, idx) => (
              <div key={idx} className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                <h3 className="font-semibold text-white text-base flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 text-indigo-400 shrink-0 mt-1" />
                  <span>{item.name}</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 pl-6 leading-relaxed">
                  {item.acceptedAnswer.text}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-indigo-950/40 to-slate-900 border border-indigo-500/20 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-black text-white">
            Stop Guessing How You Performed
          </h2>
          <p className="text-slate-300 text-sm max-w-xl mx-auto">
            Experience objective, evidence-backed evaluation that shows you exactly what hiring managers see.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all"
            >
              <span>Start Free Calibration Interview</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
