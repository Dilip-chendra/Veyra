import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, GraduationCap, CheckCircle2, Shield, HelpCircle, Code, Award } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Interview for Students & Freshers — Campus Placement Prep",
  description:
    "Prepare for campus placements and software engineering internships with Veyrai. Learn to defend college projects, master core CS fundamentals, and build interview confidence.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview-for-students",
  },
  openGraph: {
    title: "AI Interview for Students & Freshers — Campus Placement Prep",
    description:
      "Prepare for campus placements and software engineering internships with Veyrai. Learn to defend college projects, master core CS fundamentals, and build interview confidence.",
    url: "https://veyrai.world/ai-interview-for-students",
    type: "website",
  },
};

export default function AiInterviewForStudentsPage() {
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
        "name": "For Students & Freshers",
        "item": "https://veyrai.world/ai-interview-for-students",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Can I practice on Veyrai if I have zero professional experience?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai is specifically tailored to evaluate students and freshers based on core computer science foundations, problem-solving reasoning, academic coursework, and personal project defense rather than corporate experience.",
        },
      },
      {
        "@type": "Question",
        "name": "How does Veyrai evaluate student projects?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "The AI reads the projects listed on your profile or resume and asks probing questions about your exact technical contributions, technology choices, trade-offs, and how you verified your implementations.",
        },
      },
      {
        "@type": "Question",
        "name": "Is there a free trial for college students?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Every new eligible account automatically receives 1 free full-length interview session upon signup, allowing students to diagnose their readiness without requiring a credit card.",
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
          <span className="text-indigo-400">For Students</span>
        </nav>

        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Campus Placements &amp; Internships</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            AI Interview for Students &amp; Freshers: Launch Your Tech Career with Confidence
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Transition smoothly from academic coursework to industry interviews. Practice data structures, basic system architecture, and project defense in a zero-judgment environment with real-time feedback.
          </p>
          <div className="flex flex-wrap gap-4 items-center pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Get 1 Free Student Calibration</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/careers"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Check Veyrai Internship Opportunities →
            </Link>
          </div>
        </header>

        {/* The Student Challenges */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Overcoming the 3 Biggest Student Interview Hurdles
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <h3 className="text-lg font-bold text-white">1. Defending College Projects</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Recruiters easily spot tutorial clones. Veyrai trains you to explain your individual contribution, design choices, and real challenges faced in your personal repos.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <h3 className="text-lg font-bold text-white">2. Interview Room Freeze</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Many students blank out during their first real interview. Regular low-stakes voice sparring eliminates physiological nervousness and builds vocal composure.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <h3 className="text-lg font-bold text-white">3. Explaining CS Fundamentals</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Move past textbook rote memorization. Learn to explain concurrency, indexing, and memory allocation in terms of practical software engineering trade-offs.
              </p>
            </div>
          </div>
        </section>

        {/* Campus Placement Prep Plan */}
        <section className="p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="text-xs font-mono text-indigo-400 font-bold uppercase tracking-wider">
            Curated Placement Roadmap
          </div>
          <h2 className="text-2xl font-bold text-white">
            The 14-Day Placement Readiness Plan
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-300 pt-2">
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
              <span className="font-mono text-indigo-300 font-bold">Days 1–4: Core DSA &amp; Vocalization</span>
              <p>Practice Arrays, Strings, Two Pointers, and Trees while speaking time/space complexity aloud.</p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
              <span className="font-mono text-indigo-300 font-bold">Days 5–8: Project Deep Dive</span>
              <p>Practice defending your major project against questions on database choice, API design, and bottlenecks.</p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
              <span className="font-mono text-indigo-300 font-bold">Days 9–11: CS Fundamentals Defense</span>
              <p>Practice explaining Operating Systems, DBMS transactions, and Computer Networks conversationally.</p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
              <span className="font-mono text-indigo-300 font-bold">Days 12–14: Full-Length Mocks</span>
              <p>Complete 2 full 45-minute simulations under strict timer and rubric constraints.</p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Student FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I practice on Veyrai if I have zero professional experience?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyrai is specifically tailored to evaluate students and freshers based on core computer science foundations, problem-solving reasoning, academic coursework, and personal project defense rather than corporate experience.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How does Veyrai evaluate student projects?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                The AI reads the projects listed on your profile or resume and asks probing questions about your exact technical contributions, technology choices, trade-offs, and how you verified your implementations.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Is there a free trial for college students?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Every new eligible account automatically receives 1 free full-length interview session upon signup, allowing students to diagnose their readiness without requiring a credit card.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Ace Your Campus Placements</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Build unshakeable confidence before your first company visit. Start practicing free today.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Student Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
