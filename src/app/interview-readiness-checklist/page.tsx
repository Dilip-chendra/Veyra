import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, CheckCircle2, Shield, HelpCircle, BookOpen, Layers, Target } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";
import { InterviewReadinessTool } from "@/components/seo/InterviewReadinessTool";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Technical Interview Readiness Checklist & Diagnostic Tool",
  description:
    "Evaluate your technical, system design, and behavioral interview readiness with our interactive diagnostic checklist. Get instant scoring and identify preparation gaps.",
  alternates: {
    canonical: "https://veyrai.world/interview-readiness-checklist",
  },
  openGraph: {
    title: "Technical Interview Readiness Checklist & Diagnostic Tool",
    description:
      "Evaluate your technical, system design, and behavioral interview readiness with our interactive diagnostic checklist. Get instant scoring and identify preparation gaps.",
    url: "https://veyrai.world/interview-readiness-checklist",
    type: "website",
  },
};

export default function InterviewReadinessChecklistPage() {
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
        "name": "Interview Readiness Checklist",
        "item": "https://veyrai.world/interview-readiness-checklist",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        "name": "How is the interview readiness score calculated?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "The readiness score weights 15 critical skills across 5 engineering competencies: Algorithms & Coding (20%), System Architecture (20%), Spoken Communication (20%), Resume Defense (20%), and Behavioral / STAR Structure (20%). It calculates your baseline readiness percentage from 0 to 100%.",
        },
      },
      {
        "@type": "Question",
        "name": "What score is recommended before scheduling real company interviews?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "A score of 85% or higher indicates strong multi-dimensional readiness. Candidates scoring below 70% typically experience elimination in round-one technical screenings due to either silent coding habits or weak project defense.",
        },
      },
      {
        "@type": "Question",
        "name": "Is this tool completely free to use?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. The diagnostic checklist is 100% free and open for software engineers, students, and job seekers preparing for technical interviews.",
        },
      },
      {
        "@type": "Question",
        "name": "How can I test my actual spoken performance against these criteria?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "You can start a calibrated voice mock interview on Veyrai. The autonomous AI interviewer will evaluate you across these exact criteria and produce a verified scorecard with verbatim transcript citations.",
        },
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={breadcrumbsSchema} />
      <JsonLd data={faqSchema} />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-20">
        
        {/* Header Hero */}
        <div className="max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Interactive Diagnostic Tool • 2026 Edition</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight text-white">
            Interactive Technical Interview Readiness Checklist &amp; Diagnostic Tool
          </h1>
          <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed max-w-3xl">
            Don&apos;t walk into technical screenings with blind spots. Assess your preparation across algorithms, system architecture, live spoken communication, and project defense with our interactive diagnostic tool.
          </p>
        </div>

        {/* Interactive Checklist Tool Component */}
        <InterviewReadinessTool />

        {/* Detailed Preparation Guide */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-950/60 border border-white/10 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-mono text-indigo-400 uppercase tracking-widest font-semibold">
              Preparation Methodology
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              The 3 Most Common Silent Failures in Technical Interviews
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <span className="text-xs font-mono font-bold text-rose-400">Failure #1</span>
              <h3 className="text-base font-bold text-white">Silent Coding</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Candidates stare at the code editor in silence for 5+ minutes. Even if the final code compiles, interviewers fail candidates because they cannot evaluate your problem-solving methodology or reasoning.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <span className="text-xs font-mono font-bold text-rose-400">Failure #2</span>
              <h3 className="text-base font-bold text-white">Shallow Project Defense</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Listing Kafka or Kubernetes on a resume without being able to explain cluster partitioning, dead-letter queues, or leader election under load immediately signals resume embellishment.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <span className="text-xs font-mono font-bold text-rose-400">Failure #3</span>
              <h3 className="text-base font-bold text-white">Rambling Behavioral Answers</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Answering leadership or conflict questions without the STAR structure leads to rambling 10-minute narratives that bury your personal contribution and bore the hiring manager.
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

      </main>
      <Footer />
    </div>
  );
}
