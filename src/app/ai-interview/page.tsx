import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Brain,
  Mic,
  Code,
  Layers,
  Shield,
  HelpCircle,
  TrendingUp,
  Cpu,
  Terminal,
  Activity,
  Users,
} from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Interview: Complete Guide to AI Interviewers & Practice (2026)",
  description:
    "Master the modern AI interview. Learn how voice AI interviewers work, adaptive questioning, real-time code execution, evaluation scoring rubrics, and deliberate practice strategies.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview",
  },
  openGraph: {
    title: "AI Interview: Complete Guide to AI Interviewers & Practice (2026)",
    description:
      "Master the modern AI interview. Learn how voice AI interviewers work, adaptive questioning, real-time code execution, evaluation scoring rubrics, and deliberate practice strategies.",
    url: "https://veyrai.world/ai-interview",
    type: "website",
  },
};

export default function AiInterviewPillarPage() {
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
        "name": "AI Interview Hub",
        "item": "https://veyrai.world/ai-interview",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What is an AI interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "An AI interview is a live technical, behavioral, or system design interview conducted by an autonomous artificial intelligence system. Modern platforms like Veyrai interact using real-time voice, analyze candidate code in sandbox environments, ask adaptive follow-up questions, and evaluate responses against objective industry rubrics.",
        },
      },
      {
        "@type": "Question",
        "name": "How does an AI interviewer work?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "An AI interviewer combines streaming speech-to-text, acoustic turn-taking classifiers, multi-turn memory graphs, large language model reasoning, and low-latency voice synthesis. It listens to candidate reasoning, interrogates assumptions, dynamically branches questions based on answers, and inspects code execution in real time.",
        },
      },
      {
        "@type": "Question",
        "name": "How is Veyrai different from a static question generator?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Static question generators spit out pre-scripted question lists without listening or adapting. Veyrai is an autonomous engineering evaluator: it operates with sub-200ms voice turn-taking, remembers earlier claims, pushes back on weak trade-offs, runs real unit tests against candidate code, and delivers an evidence-backed scorecard with timestamped transcript citations.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I practice technical coding and system design with an AI?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai provides an interactive Monaco code editor with an integrated sandbox supporting Python, TypeScript, Java, C++, and Go, alongside a system design canvas. The AI interviewer challenges your Big-O complexity, concurrency bugs, and architectural boundaries while you code.",
        },
      },
      {
        "@type": "Question",
        "name": "How does AI interview evaluation work?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "AI interview evaluation measures problem decomposition, code correctness, architectural scalability, edge-case anticipation, and communication clarity. Every score is directly tied to timestamped transcript citations and deterministic test runs—eliminating arbitrary black-box numbers.",
        },
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, faqSchema]} />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-20">
        {/* Navigation Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Link href="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <span className="text-indigo-400">AI Interview Cornerstone Hub</span>
        </nav>

        {/* Hero Section */}
        <header className="space-y-6 max-w-4xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>The Definitive Guide · Veyrai</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.06] text-white">
            What Is an AI Interview? Complete Guide to AI Interviewers &amp; Practice (2026)
          </h1>

          <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed">
            The interview landscape has undergone a seismic shift. Autonomous voice AI interviewers now conduct natural, adaptive technical and behavioral assessments with real-time code verification. Here is everything you need to know about how AI interviews operate, how evaluation engines score candidates, and how to practice deliberately to land tier-1 offers.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Practice Free with Veyrai</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="#how-it-works"
              className="px-6 py-3.5 rounded-xl font-medium text-sm bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition-colors"
            >
              How It Works ↓
            </Link>
          </div>
        </header>

        {/* Key Cluster Navigation Cards */}
        <section className="space-y-4">
          <h2 className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
            Explore Specialized AI Interview Tracks
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
            <Link href="/ai-interviewer" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">AI Interviewer</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Autonomous voice sparring</div>
            </Link>
            <Link href="/ai-interview-practice" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">Interview Practice</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Deliberate practice drills</div>
            </Link>
            <Link href="/ai-mock-interview" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">Mock Interviews</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Full-length 45m simulation</div>
            </Link>
            <Link href="/technical-ai-interview" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">Technical Interviews</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Live coding &amp; sandboxes</div>
            </Link>
            <Link href="/voice-ai-interviewer" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">Voice AI Engine</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Sub-200ms latency tech</div>
            </Link>
            <Link href="/ai-interview-for-students" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">For Students</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Freshers &amp; zero experience</div>
            </Link>
            <Link href="/ai-interview-for-developers" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">For Developers</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Senior IC &amp; Staff prep</div>
            </Link>
            <Link href="/ai-interview-for-ai-ml-engineers" className="p-3.5 rounded-xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all">
              <div className="font-semibold text-white">For AI/ML Engineers</div>
              <div className="text-slate-400 text-[11px] mt-0.5">LLMs, RAG &amp; Transformers</div>
            </Link>
          </div>
        </section>

        {/* Section 1: What is an AI Interview? */}
        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            1. What Is an AI Interview?
          </h2>
          <div className="prose prose-invert max-w-none text-slate-300 space-y-4 leading-relaxed text-sm sm:text-base">
            <p>
              An <strong>AI interview</strong> is an interactive evaluation conducted by an artificial intelligence platform acting in the role of an interviewer. Unlike simple questionnaires or video recorders that store candidate monologues for later human review, an autonomous AI interviewer <strong>listens, reasons, adapts, and converses</strong> in real time.
            </p>
            <p>
              When interviewing with an AI platform such as <strong>Veyrai</strong>, the session mirrors a meeting with an experienced engineering director:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
              <li>You speak via microphone with natural conversational turn-taking.</li>
              <li>The interviewer asks adaptive follow-up questions tailored to your specific statements and resume claims.</li>
              <li>You write and test actual code inside an integrated browser-based sandbox.</li>
              <li>You defend your architectural trade-offs (e.g., consistency vs. availability, cache invalidation, latency SLAs).</li>
              <li>You receive immediate, evidence-grounded feedback with timestamped transcript citations.</li>
            </ul>
          </div>
        </section>

        {/* Section 2: How Does an AI Interviewer Work? */}
        <section id="how-it-works" className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            2. How Does an AI Interviewer Work? The 5-Layer Engine
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Beneath the surface of a human-grade voice interview lies a complex distributed pipeline optimized for sub-200ms latency and high conceptual rigor:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-mono font-bold text-xs">
                01
              </div>
              <h3 className="text-lg font-bold text-white">Streaming Speech-to-Text &amp; Turn-Taking</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Raw audio is streamed via WebSocket to ultra-fast acoustic models. Acoustic turn-taking classifiers analyze vocal inflections and syntax to distinguish between mid-thought pauses and completed turns.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-mono font-bold text-xs">
                02
              </div>
              <h3 className="text-lg font-bold text-white">Conversational Memory Graph</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Every claim, technology stack, and architectural choice made across turns is mapped into an in-memory context graph. If you mention Redis in turn 3, the AI interviewer will remember to interrogate cache invalidation in turn 16.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-mono font-bold text-xs">
                03
              </div>
              <h3 className="text-lg font-bold text-white">Adaptive LLM Reasoning Core</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                The central orchestrator compares candidate explanations against industry engineering rubrics. It decides whether to accept an answer, challenge an unverified assumption, or introduce an adversarial edge case.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-mono font-bold text-xs">
                04
              </div>
              <h3 className="text-lg font-bold text-white">Sub-200ms Voice Synthesis (Cartesia)</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Rather than waiting for full sentences to generate, streaming text tokens are piped directly into raw PCM audio synthesizers, streaming lifelike spoken responses to the candidate in under 200ms.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3 md:col-span-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-mono font-bold text-xs">
                05
              </div>
              <h3 className="text-lg font-bold text-white">Sandbox Code Execution &amp; AST Analysis</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                When you write code in the Monaco IDE, the solution runs inside an isolated Piston sandbox across comprehensive test cases. The AI inspects syntax trees, detects recursion depth, and measures runtime efficiency.
              </p>
            </div>
          </div>
        </section>

        {/* Section 3: Adaptive Questioning vs Static Question Generators */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            3. Why Static Question Generators Fail (The Adaptive Difference)
          </h2>
          <div className="overflow-x-auto w-full min-w-0 max-w-full rounded-2xl border border-white/10">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-white/5 border-b border-white/10 text-slate-300 font-mono text-[11px] uppercase">
                <tr>
                  <th className="p-4">Capability</th>
                  <th className="p-4 text-slate-400">Static Question Generators / Chatbots</th>
                  <th className="p-4 text-indigo-300 bg-indigo-500/10">Veyrai Autonomous Interviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                <tr>
                  <td className="p-4 font-semibold text-white">Conversational Format</td>
                  <td className="p-4 text-slate-400">Text-only chat prompts</td>
                  <td className="p-4 text-indigo-200 font-medium">Real-time sub-200ms spoken voice</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Question Flow</td>
                  <td className="p-4 text-slate-400">Pre-scripted linear list (Q1 → Q2 → Q3)</td>
                  <td className="p-4 text-indigo-200 font-medium">Dynamic context-driven branching</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Contradiction Detection</td>
                  <td className="p-4 text-slate-400">Zero cross-turn memory</td>
                  <td className="p-4 text-indigo-200 font-medium">Flags discrepancies across all 30+ turns</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Code Verification</td>
                  <td className="p-4 text-slate-400">Unverified text pasting</td>
                  <td className="p-4 text-indigo-200 font-medium">Live sandbox compilation &amp; test suites</td>
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-white">Scoring Grounding</td>
                  <td className="p-4 text-slate-400">Arbitrary generic percentage</td>
                  <td className="p-4 text-indigo-200 font-medium">Timestamped transcript citations</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 4: Types of AI Interviews */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            4. Types of AI Interviews You Can Practice
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Code className="w-4 h-4" />
                <span>Technical Coding Interviews</span>
              </div>
              <h3 className="text-lg font-bold text-white">Data Structures &amp; Algorithmic Defense</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Practice implementing sliding windows, trees, graphs, and dynamic programming while narrating your computational complexity out loud to the interviewer.
              </p>
              <Link href="/technical-ai-interview" className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium">
                Learn about technical AI interviews →
              </Link>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Layers className="w-4 h-4" />
                <span>System Design &amp; Architecture</span>
              </div>
              <h3 className="text-lg font-bold text-white">Distributed Scalability &amp; Trade-offs</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Design rate limiters, distributed caches, and message queues on an interactive architectural canvas while defending failure modes and consistency guarantees.
              </p>
              <Link href="/system-design-interview" className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium">
                Explore system design interview prep →
              </Link>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Users className="w-4 h-4" />
                <span>Behavioral &amp; Leadership</span>
              </div>
              <h3 className="text-lg font-bold text-white">STAR Narratives &amp; Project Ownership</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Defend technical disagreements, production outage post-mortems, and prioritization trade-offs using structured STAR frameworks.
              </p>
              <Link href="/interview-prep" className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium">
                Review behavioral preparation →
              </Link>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Brain className="w-4 h-4" />
                <span>AI &amp; Machine Learning</span>
              </div>
              <h3 className="text-lg font-bold text-white">LLMs, RAG, Transformers &amp; MLOps</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Specialized tracks for AI Engineers covering transformer attention, LoRA fine-tuning, vector search indexing, and autonomous agent loops.
              </p>
              <Link href="/ai-interview-for-ai-ml-engineers" className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium">
                Explore AI/ML interview prep →
              </Link>
            </div>
          </div>
        </section>

        {/* Section 5: Benefits and Limitations */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            5. Benefits and Limitations of AI Interviews
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 space-y-3">
              <h3 className="text-lg font-bold text-emerald-300">Key Benefits</h3>
              <ul className="space-y-2 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Zero Judgment &amp; Anxiety Relief:</strong> Make mistakes freely in a private, low-stakes environment.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Instant Detailed Diagnostics:</strong> Receive timestamped transcript citations rather than vague rejection notes.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>100x Cost Reduction:</strong> Practice 20 sessions for a fraction of the cost of a single human mock.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>24/7 Availability:</strong> Calibrate your interview readiness anytime without booking days in advance.</span>
                </li>
              </ul>
            </div>

            <div className="p-6 rounded-2xl bg-amber-950/20 border border-amber-500/20 space-y-3">
              <h3 className="text-lg font-bold text-amber-300">Real Limitations</h3>
              <ul className="space-y-2 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold shrink-0 mt-0.5">•</span>
                  <span><strong>No Company Culture Politics:</strong> An AI cannot simulate the informal social rapport of an in-person lunch interview.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold shrink-0 mt-0.5">•</span>
                  <span><strong>Acoustic Hardware Requirements:</strong> Requires a working microphone and quiet room for high transcription accuracy.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold shrink-0 mt-0.5">•</span>
                  <span><strong>Probabilistic Edge Cases:</strong> Occasionally requires structured turn-taking to prevent conversational overlap.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section 6: Step-by-Step Guide: How to Practice Effectively */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            6. How to Practice Effectively with Veyrai
          </h2>
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <span className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">1</span>
              <div>
                <h3 className="text-sm font-bold text-white">Complete Diagnostic Baseline Calibration</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Start with a 45-minute baseline interview without notes. Identify whether your primary weakness is spoken articulation, algorithm speed, or distributed design.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <span className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">2</span>
              <div>
                <h3 className="text-sm font-bold text-white">Isolate Weak-Point Micro-Drills</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Dedicate 15-minute micro-drills to specific topics where you struggled (e.g., explaining database indexing out loud or narrating pointer movements in linked lists).
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <span className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">3</span>
              <div>
                <h3 className="text-sm font-bold text-white">Face High-Pressure Evaluator Personas</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Select <strong className="text-indigo-300">Marcus Vance</strong> (Engineering Director) for high-level pragmatic architectural vetting, or <strong className="text-purple-300">Elena Rostova</strong> (Principal Systems Architect) for rigorous algorithmic edge-case interrogation.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4">
              <span className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">4</span>
              <div>
                <h3 className="text-sm font-bold text-white">Audit Timestamped Transcript Citations</h3>
                <p className="text-xs text-slate-300 mt-1">
                  Review your evaluation report immediately after each session. Read the exact quotes flagged for improvement and implement the suggested 7-day remediation plan.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Frequently Asked Questions */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Frequently Asked Questions</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Common Questions About AI Interviews
          </h2>

          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What is an AI interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                An AI interview is a live technical, behavioral, or system design interview conducted by an autonomous artificial intelligence system. Modern platforms like Veyrai interact using real-time voice, analyze candidate code in sandbox environments, ask adaptive follow-up questions, and evaluate responses against objective industry rubrics.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How does an AI interviewer work?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                An AI interviewer combines streaming speech-to-text, acoustic turn-taking classifiers, multi-turn memory graphs, large language model reasoning, and low-latency voice synthesis. It listens to candidate reasoning, interrogates assumptions, dynamically branches questions based on answers, and inspects code execution in real time.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How is Veyrai different from a static question generator?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Static question generators spit out pre-scripted question lists without listening or adapting. Veyrai is an autonomous engineering evaluator: it operates with sub-200ms voice turn-taking, remembers earlier claims, pushes back on weak trade-offs, runs real unit tests against candidate code, and delivers an evidence-backed scorecard with timestamped transcript citations.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I practice technical coding and system design with an AI?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyrai provides an interactive Monaco code editor with an integrated sandbox supporting Python, TypeScript, Java, C++, and Go, alongside a system design canvas. The AI interviewer challenges your Big-O complexity, concurrency bugs, and architectural boundaries while you code.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">How does AI interview evaluation work?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                AI interview evaluation measures problem decomposition, code correctness, architectural scalability, edge-case anticipation, and communication clarity. Every score is directly tied to timestamped transcript citations and deterministic test runs—eliminating arbitrary black-box numbers.
              </p>
            </div>
          </div>
        </section>

        {/* Section 8: Final Call to Action */}
        <section className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-indigo-950/60 via-slate-900 to-purple-950/40 border border-indigo-500/30 text-center space-y-5 shadow-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-mono">
            <span>1 Free Lifetime Interview</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
            Experience the Future of Technical Sparring
          </h2>
          <p className="text-slate-300 text-sm max-w-xl mx-auto leading-relaxed">
            Stop guessing whether your interview answers sound convincing. Step into the arena with Veyrai and build unshakable engineering confidence.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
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
