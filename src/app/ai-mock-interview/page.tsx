import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeroVisual } from "@/components/marketing/MarketingHeroVisual";
import { Sparkles, ArrowRight, CheckCircle2, Shield, Play, HelpCircle, FileText, Zap } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Mock Interview Online — Realistic Spoken Simulations",
  description:
    "Simulate full 45-minute technical and behavioral mock interviews with a voice AI interviewer. Live code editor, adaptive pushback, and report cards.",
  alternates: {
    canonical: "https://veyrai.world/ai-mock-interview",
  },
  openGraph: {
    title: "AI Mock Interview Online — Realistic Spoken Simulations",
    description:
      "Simulate full 45-minute technical and behavioral mock interviews with a voice AI interviewer. Live code editor, adaptive pushback, and report cards.",
    url: "https://veyrai.world/ai-mock-interview",
    type: "website",
  },
};

export default function AiMockInterviewPage() {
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
        "name": "AI Mock Interview",
        "item": "https://veyrai.world/ai-mock-interview",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "How does an AI mock interview differ from a human peer mock interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Human peer mocks are unpredictable in quality, require days to schedule, cost up to $200 per session, and often produce subjective or superficial notes. Veyrai mock interviews are available 24/7, cost a fraction of human mocks, maintain rigorous standardized engineering rubrics, and deliver immediate timestamped transcript citations.",
        },
      },
      {
        "@type": "Question",
        "name": "Is the AI mock interview timed like a real interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Each session is structured around standard industry formats (e.g. 45-minute technical coding round, 60-minute system design defense, or 30-minute behavioral screening) with authentic time constraints.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I choose the interviewer persona and strictness?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Candidates can select between Marcus Vance (VP of Engineering / pragmatic director style) and Elena Rostova (Principal Distributed Systems Architect / rigorous analytical edge-case specialist) across varying difficulty tiers.",
        },
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, faqSchema]} />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-16">
        <nav className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Link href="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <Link href="/ai-interview" className="hover:text-white transition-colors">AI Interview</Link>
          <span>/</span>
          <span className="text-indigo-400">Mock Interview</span>
        </nav>

        <header className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
          <div className="space-y-6 max-w-3xl min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Zap className="w-3.5 h-3.5" />
            <span>Full-Fidelity Mock Simulation</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            AI Mock Interview Online: Experience Realistic 45-Minute Technical Screenings
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Stop paying $200+ for inconsistent human mock interviews. Veyrai provides 24/7 on-demand mock simulations with spoken dialogue, live code execution, adversarial edge-case inquiries, and comprehensive scorecards.
          </p>
          <div>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Take Your First AI Mock Interview Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          </div>
          <MarketingHeroVisual
            src="/images/marketing/individual-practice-hub.webp"
            alt="Learner practicing a mock interview, reviewing feedback, and repeating the practice cycle"
            width={1448}
            height={1086}
          />
        </header>

        {/* What Happens in a Simulation */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            What Happens During a Veyrai Mock Interview?
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-xs font-mono text-indigo-400 font-bold">Phase 1 (0–5 min)</span>
              <h3 className="text-sm font-bold text-white">Introduction &amp; Role Calibration</h3>
              <p className="text-xs text-slate-300">
                The AI introduces the scenario, reviews your resume history, and clarifies target level expectations.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-xs font-mono text-indigo-400 font-bold">Phase 2 (5–15 min)</span>
              <h3 className="text-sm font-bold text-white">Problem Scope &amp; Architecture</h3>
              <p className="text-xs text-slate-300">
                You ask clarifying questions, establish boundary constraints, and propose an initial approach before coding.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-xs font-mono text-indigo-400 font-bold">Phase 3 (15–35 min)</span>
              <h3 className="text-sm font-bold text-white">Live Execution &amp; Pushback</h3>
              <p className="text-xs text-slate-300">
                You implement solutions in the Monaco IDE. The AI interrogates edge cases, Big-O trade-offs, and failure modes.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <span className="text-xs font-mono text-indigo-400 font-bold">Phase 4 (35–45 min)</span>
              <h3 className="text-sm font-bold text-white">Instant Diagnostic Dossier</h3>
              <p className="text-xs text-slate-300">
                Receive an immediate evaluation report featuring radar charts, strengths, blind spots, and transcript citations.
              </p>
            </div>
          </div>
        </section>

        {/* AI Mock vs Human Mock Comparison */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            AI Mock Interviews vs. Human Peer Mocks
          </h2>
          <div className="overflow-x-auto w-full min-w-0 max-w-full rounded-2xl border border-white/10">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-white/5 border-b border-white/10 text-slate-300 font-mono text-[11px] uppercase">
                <tr>
                  <th className="p-4">Feature</th>
                  <th className="p-4 text-slate-400">Human Mock Interview (Pramp, Interviewing.io)</th>
                  <th className="p-4 text-indigo-300 bg-indigo-500/10">Veyrai Mock Interview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                <tr>
                  <td className="p-4 font-semibold text-white">Cost per Session</td>
                  <td className="p-4 text-slate-400">$150 – $300 USD</td>
                  <td className="p-4 text-indigo-200 font-medium">1 Free Interview / From ₹75–₹100 per session</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Availability</td>
                  <td className="p-4 text-slate-400">Requires 24–72 hours booking in advance</td>
                  <td className="p-4 text-indigo-200 font-medium">Instant, 24/7 on demand</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Feedback Precision</td>
                  <td className="p-4 text-slate-400">Subjective, brief, often inconsistent</td>
                  <td className="p-4 text-indigo-200 font-medium">Objective rubrics + timestamped transcript citations</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Psychological Safety</td>
                  <td className="p-4 text-slate-400">Risk of embarrassment or social anxiety</td>
                  <td className="p-4 text-indigo-200 font-medium">100% judgment-free environment</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Mock Interview FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How does an AI mock interview differ from a human peer mock interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Human peer mocks are unpredictable in quality, require days to schedule, cost up to $200 per session, and often produce subjective or superficial notes. Veyrai mock interviews are available 24/7, cost a fraction of human mocks, maintain rigorous standardized engineering rubrics, and deliver immediate timestamped transcript citations.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Is the AI mock interview timed like a real interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Each session is structured around standard industry formats (e.g. 45-minute technical coding round, 60-minute system design defense, or 30-minute behavioral screening) with authentic time constraints.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I choose the interviewer persona and strictness?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Candidates can select between Marcus Vance (VP of Engineering / pragmatic director style) and Elena Rostova (Principal Distributed Systems Architect / rigorous analytical edge-case specialist) across varying difficulty tiers.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Simulate Your Next High-Stakes Interview</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Experience realistic technical sparring that prepares you for Google, Meta, Amazon, and top startups.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free AI Mock Interview</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
