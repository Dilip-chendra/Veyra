import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, Code, Terminal, Layers, Cpu, CheckCircle2, HelpCircle } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Technical AI Interview — Code, System Design & Architecture Defense | Veyrai",
  description:
    "Practice technical coding and system design interviews with an AI interviewer. Live code editor, Piston cloud execution, Big-O complexity challenge, and trade-off defense.",
  alternates: {
    canonical: "https://veyrai.world/technical-ai-interview",
  },
  openGraph: {
    title: "Technical AI Interview — Code, System Design & Architecture Defense | Veyrai",
    description:
      "Practice technical coding and system design interviews with an AI interviewer. Live code editor, Piston cloud execution, Big-O complexity challenge, and trade-off defense.",
    url: "https://veyrai.world/technical-ai-interview",
    type: "website",
  },
};

export default function TechnicalAiInterviewPage() {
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
        "name": "Technical AI Interview",
        "item": "https://veyrai.world/technical-ai-interview",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What programming languages are supported in Veyrai technical interviews?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Veyrai supports Python, TypeScript, JavaScript, Java, C++, and Go inside the integrated Monaco editor, with real-time compilation and execution via a cloud sandbox.",
        },
      },
      {
        "@type": "Question",
        "name": "Does the AI interviewer review my code while I am writing it?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. The AI observes your syntax, checks test execution outputs, interrogates recursion boundaries, and prompts you to explain time and space complexity as you implement.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I practice system design diagrams and architecture?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai includes an interactive system design whiteboard where you can map load balancers, caching tiers, message brokers, and databases while verbally defending trade-offs.",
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
          <span className="text-indigo-400">Technical Interview</span>
        </nav>

        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Code className="w-3.5 h-3.5" />
            <span>Interactive Technical Sparring</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            Technical AI Interview: Code, Execute &amp; Defend Engineering Decisions
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Standard LeetCode practice prepares you to type solutions in silence. Veyrai trains you to write production code while verbally explaining algorithms, data structures, and system scalability trade-offs to senior evaluators.
          </p>
          <div className="flex flex-wrap gap-4 items-center pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Technical Practice Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/coding-interview"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Explore Coding Interview Arena →
            </Link>
          </div>
        </header>

        {/* Technical Features Grid */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            The Veyrai Technical Interview Environment
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Terminal className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Integrated Monaco Editor</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Full-featured IDE with syntax highlighting, autocomplete, and multi-language support (Python, TypeScript, Go, Java, C++).
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Cpu className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Piston Sandbox Execution</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Real code compilation and execution in secure isolated sandboxes. Test boundary cases and inspect runtime logs instantly.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Layers className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-white">Verbal Big-O &amp; Trade-off Defense</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                The AI stops you when you allocate redundant memory, asking you to defend space complexity and propose optimizations out loud.
              </p>
            </div>
          </div>
        </section>

        {/* System Design Arena */}
        <section className="p-8 rounded-3xl bg-gradient-to-br from-indigo-950/40 via-slate-900 to-purple-950/20 border border-white/10 space-y-4">
          <div className="text-xs font-mono text-indigo-400 font-bold uppercase tracking-wider">
            Architecture &amp; System Design
          </div>
          <h2 className="text-2xl font-bold text-white">
            Interactive System Design Canvas
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            Draw microservice architectures, partition databases, configure Redis caches, and explain message delivery semantics. The AI interviewer challenges your single points of failure and network partitions.
          </p>
          <div className="pt-2">
            <Link
              href="/system-design-interview"
              className="inline-flex items-center gap-1.5 text-xs text-indigo-300 hover:text-white font-semibold"
            >
              <span>Explore System Design Interview Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Technical FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What programming languages are supported in Veyrai technical interviews?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Veyrai supports Python, TypeScript, JavaScript, Java, C++, and Go inside the integrated Monaco editor, with real-time compilation and execution via a cloud sandbox.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Does the AI interviewer review my code while I am writing it?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. The AI observes your syntax, checks test execution outputs, interrogates recursion boundaries, and prompts you to explain time and space complexity as you implement.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I practice system design diagrams and architecture?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyrai includes an interactive system design whiteboard where you can map load balancers, caching tiers, message brokers, and databases while verbally defending trade-offs.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Test Your Technical Depth Live</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Step into the Code Arena and write code while an autonomous engineering director evaluates your problem-solving flow.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Launch Free Technical Interview</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
