import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeroVisual } from "@/components/marketing/MarketingHeroVisual";
import { Sparkles, ArrowRight, Layers, Database, Cpu, Network, Shield, ArrowUpRight } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI System Design Interview — Architecture Whiteboard",
  description:
    "Master distributed system design interviews with Veyrai: interactive architecture whiteboard, capacity estimation, and spoken trade-off defense.",
  alternates: {
    canonical: "https://veyrai.world/system-design-interview",
  },
  openGraph: {
    title: "AI System Design Interview — Architecture Whiteboard",
    description:
      "Master distributed system design interviews with Veyrai: interactive architecture whiteboard, capacity estimation, and spoken trade-off defense.",
    url: "https://veyrai.world/system-design-interview",
    type: "website",
  },
};

export default function SystemDesignInterviewPage() {
  const topics = [
    {
      title: "Capacity Planning & Estimations",
      desc: "Calculate QPS, read/write ratios, network bandwidth, and storage tiers over a 5-year growth horizon.",
    },
    {
      title: "Data Modeling & Partitioning",
      desc: "Defend schema design, relational vs document models, composite partition keys, and hot shard mitigation.",
    },
    {
      title: "Caching & Consistency",
      desc: "Implement write-through vs cache-aside strategies, cache invalidation, stampede protection, and eviction algorithms.",
    },
    {
      title: "Message Streaming & Decoupling",
      desc: "Architect event-driven pipelines using Kafka or RabbitMQ, handling consumer group rebalances and idempotency.",
    },
    {
      title: "High Availability & Fault Tolerance",
      desc: "Design multi-region failover, circuit breakers, rate limiters, consensus mechanisms, and consensus protocols.",
    },
    {
      title: "Observability & SLA Defense",
      desc: "Establish distributed tracing, Prometheus metrics, SLI/SLO definitions, and automated recovery runbooks.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "AI Interview", path: "/ai-interview" },
          { name: "AI System Design Interview", path: "/system-design-interview" },
        ])}
      />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
        <div className="space-y-5 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-mono text-amber-400">
            <Layers className="w-3.5 h-3.5" />
            <span>High-Scale Architecture Defense</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            AI System Design Interview Practice — Interactive Canvas &amp; Deep Sparring
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            System design interviews at senior and staff levels require rigorous trade-off articulation. 
            Veyrai challenges your architecture diagram in real time, querying your data flow, failure modes, and scalability limits.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/30 transition-all"
            >
              <span>Practice System Design Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/system-design"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 transition-all"
            >
              <span>Open Architecture Canvas</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
        <MarketingHeroVisual
          src="/images/marketing/coding-system-design.webp"
          alt="Engineer reviewing a system architecture diagram alongside a live coding editor"
          width={1448}
          height={1086}
        />
        </div>

        {/* Topics Grid */}
        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Key Architecture Competencies Evaluated</h2>
            <p className="text-sm text-slate-400">Veyrai probes deeper than textbook definitions.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {topics.map((item, idx) => (
              <div
                key={idx}
                className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-amber-500/40 transition-all space-y-3"
              >
                <h3 className="text-lg font-bold text-white">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Whiteboard Capabilities */}
        <div className="p-8 sm:p-12 rounded-3xl bg-white/[0.02] border border-white/10 space-y-6">
          <h2 className="text-2xl font-bold text-white">Interactive Diagramming &amp; Spoken Evaluation</h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
            Place microservices, Redis caching layers, PostgreSQL sharded nodes, and Kafka streaming queues. 
            As you draw connections, Veyrai asks you why you chose asynchronous processing over synchronous gRPC, 
            how you handle network partitions between data centers, and what happens when the primary database crashes mid-transaction.
          </p>
        </div>

        {/* CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Level Up to Senior &amp; Staff Engineering</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Design, explain, and defend real-world distributed architectures with an AI interviewer that understands distributed systems.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/30 transition-all"
            >
              <span>Start System Design Interview</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
