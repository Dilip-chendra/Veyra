import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, HelpCircle, ChevronDown } from "lucide-react";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Frequently Asked Questions — Platform & Pricing",
  description:
    "Common questions about Veyrai: voice latency, supported programming languages, system design evaluations, privacy safeguards, and pricing plans.",
  alternates: {
    canonical: "https://veyrai.world/faq",
  },
  openGraph: {
    title: "Frequently Asked Questions — Platform & Pricing",
    description:
      "Common questions about Veyrai: voice latency, supported programming languages, system design evaluations, privacy safeguards, and pricing plans.",
    url: "https://veyrai.world/faq",
    type: "website",
  },
};

export default function FaqPage() {
  const faqs = [
    {
      q: "What is Veyrai and how is it different from other interview tools?",
      a: "Veyrai is an autonomous AI human interviewer engineered for conversational realism. Unlike traditional mock test bots that run scripted question-and-answer forms, Veyrai conducts dynamic, low-latency spoken conversations. It listens attentively, asks probing follow-ups based on your specific claims, inspects live code, and compiles evidence-backed evaluations cited directly from the transcript.",
    },
    {
      q: "How does the real-time voice system achieve low latency?",
      a: "Veyrai utilizes streaming WebSockets paired directly with Cartesia Ink-2 speech-to-text and Sonic-3.6 speech synthesis. This yields sub-200ms turn-taking latency. You can speak naturally, pause without getting cut off, and interrupt the interviewer at any point just like a real person.",
    },
    {
      q: "What programming languages are supported in the live coding arena?",
      a: "Our coding arena features a full Monaco editor integrated with sandboxed Piston runtimes supporting Python 3, TypeScript, JavaScript, Go, Java, C++, Rust, and C. You can execute code against test cases in under 300ms.",
    },
    {
      q: "How does the interactive system design interview work?",
      a: "Candidates can sketch architectures on an interactive canvas with microservices, databases, load balancers, and message brokers. As you construct components, the AI interviewer queries capacity limits, partitioning strategies, cache eviction, and disaster recovery.",
    },
    {
      q: "How are candidate scores calculated? Does Veyrai invent ratings?",
      a: "Veyrai adheres to a strict Zero Fake Data policy. We do not generate arbitrary single-number scores. Every evaluated competency (algorithmic efficiency, architecture depth, communication clarity, problem decomposition) links to verbatim quotes and timestamps from the interview transcript.",
    },
    {
      q: "Is my personal data or interview audio private?",
      a: "Yes. All user data is partitioned within isolated database tenant boundaries. Your audio, video, transcripts, and code are private to your account and never sold or used to train public foundation models.",
    },
    {
      q: "Can I customize the interview to target specific roles and companies?",
      a: "Yes. During interview configuration, you can specify your target company (e.g., Tier-1 tech, early-stage startup), seniority level (Junior, Mid, Senior, Staff, Director), and focus area (Distributed Systems, Frontend Architecture, Algorithms, Behavioral Leadership).",
    },
    {
      q: "Is Veyrai free to try?",
      a: "Yes! Veyrai offers a free tier that allows anyone to experience full voice interviews, live coding, and evidence-backed scorecards without requiring a credit card.",
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map((f) => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": f.a,
      },
    })),
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      </head>
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Questions &amp; Answers</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            Frequently Asked Questions
          </h1>
          <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Everything you need to know about the Veyrai Human Interviewer platform, architecture, privacy, and preparation.
          </p>
        </div>

        {/* FAQs */}
        <div className="space-y-6">
          {faqs.map((item, idx) => (
            <div
              key={idx}
              className="p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all space-y-3"
            >
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-start justify-between gap-4">
                <span>{item.q}</span>
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {item.a}
              </p>
            </div>
          ))}
        </div>

        {/* Still have questions? */}
        <div className="p-8 sm:p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-white">Have a Question Not Listed Here?</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Our support and engineering team is available to assist you.
          </p>
          <div className="flex justify-center gap-4 pt-2">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white transition-all"
            >
              <span>Contact Support</span>
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
