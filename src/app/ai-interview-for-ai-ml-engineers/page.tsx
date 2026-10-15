import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, Brain, Cpu, Database, Network, HelpCircle, Bot } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Interview for AI/ML Engineers — LLMs, RAG & System Defense",
  description:
    "Prepare for Machine Learning and Generative AI interviews. Defend transformer attention, fine-tuning (LoRA), vector search, and agentic workflows under live voice evaluation.",
  alternates: {
    canonical: "https://veyrai.world/ai-interview-for-ai-ml-engineers",
  },
  openGraph: {
    title: "AI Interview for AI/ML Engineers — LLMs, RAG & System Defense",
    description:
      "Prepare for Machine Learning and Generative AI interviews. Defend transformer attention, fine-tuning (LoRA), vector search, and agentic workflows under live voice evaluation.",
    url: "https://veyrai.world/ai-interview-for-ai-ml-engineers",
    type: "website",
  },
};

export default function AiInterviewForAiMlEngineersPage() {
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
        "name": "For AI/ML Engineers",
        "item": "https://veyrai.world/ai-interview-for-ai-ml-engineers",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What topics are covered in the AI/ML interview track?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "The track covers Transformer Attention (MHA, GQA, RoPE), Fine-Tuning (LoRA, QLoRA, RLHF, DPO), RAG architectures (hybrid retrieval, rerankers, semantic chunking), and Agentic tool use (ReAct loops, structured decoding).",
        },
      },
      {
        "@type": "Question",
        "name": "Can I practice defending my personal LLM or ML projects?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai extracts your exact project claims, prompting you to defend your chunking strategies, embedding dimensions, loss functions, evaluation benchmarks, and GPU inference latencies.",
        },
      },
      {
        "@type": "Question",
        "name": "Does Veyrai test ML system design or mathematical foundations?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Both. You will be evaluated on the mathematical rationale behind loss functions and attention scaling, as well as production ML system design (caching embeddings, handling model drift, and optimizing KV-cache throughput).",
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
          <span className="text-indigo-400">For AI/ML Engineers</span>
        </nav>

        <header className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Brain className="w-3.5 h-3.5" />
            <span>AI, ML &amp; GenAI Engineering Specialization</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            AI Interview for AI/ML Engineers: Transformers, RAG &amp; Agentic Systems
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Prepare for applied scientist and generative AI engineering loops. Defend model architectures, mathematical formulas, inference optimizations, and production RAG pipelines under live voice interrogation.
          </p>
          <div className="flex flex-wrap gap-4 items-center pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free AI/ML Calibration</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/blog/how-to-prepare-for-an-ai-ml-interview"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Read AI/ML Interview Preparation Guide →
            </Link>
          </div>
        </header>

        {/* 4 Core Competency Pillars */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Core AI/ML Interview Dimensions Evaluated
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Cpu className="w-4 h-4" />
                <span>Foundations &amp; Attention</span>
              </div>
              <h3 className="text-lg font-bold text-white">Transformers &amp; Sequence Models</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Scaled dot-product attention, FlashAttention kernel memory fusion, RoPE positional encodings, and KV-cache optimization during autoregressive generation.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Database className="w-4 h-4" />
                <span>Retrieval Systems</span>
              </div>
              <h3 className="text-lg font-bold text-white">Advanced RAG &amp; Vector Search</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Hybrid search (dense vector embeddings + BM25 lexical with Reciprocal Rank Fusion), cross-encoder reranking, and semantic chunking boundary strategies.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Network className="w-4 h-4" />
                <span>Fine-Tuning &amp; Adaptation</span>
              </div>
              <h3 className="text-lg font-bold text-white">LoRA, QLoRA &amp; Alignment</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Parameter-efficient fine-tuning low-rank matrices, 4-bit NormalFloat quantization, and preference alignment via DPO (Direct Preference Optimization).
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs font-semibold">
                <Bot className="w-4 h-4" />
                <span>Autonomous Systems</span>
              </div>
              <h3 className="text-lg font-bold text-white">Agentic Loops &amp; Tool Calling</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                ReAct loop design, JSON schema constrained decoding, multi-step error recovery, infinite loop termination guards, and LLM evaluation benchmarks.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>AI/ML FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What topics are covered in the AI/ML interview track?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                The track covers Transformer Attention (MHA, GQA, RoPE), Fine-Tuning (LoRA, QLoRA, RLHF, DPO), RAG architectures (hybrid retrieval, rerankers, semantic chunking), and Agentic tool use (ReAct loops, structured decoding).
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I practice defending my personal LLM or ML projects?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyrai extracts your exact project claims, prompting you to defend your chunking strategies, embedding dimensions, loss functions, evaluation benchmarks, and GPU inference latencies.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Does Veyrai test ML system design or mathematical foundations?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Both. You will be evaluated on the mathematical rationale behind loss functions and attention scaling, as well as production ML system design (caching embeddings, handling model drift, and optimizing KV-cache throughput).
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Prepare for Modern AI Engineering Loops</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Test your grasp of transformers, embeddings, and agentic workflows before your hiring round.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free AI/ML Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
