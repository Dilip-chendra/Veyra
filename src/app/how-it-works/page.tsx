import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, UserCheck, Mic, Brain, Code2, Award, CheckCircle2 } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "How It Works — Autonomous Spoken Interviewing",
  description:
    "Understand how Veyrai works: candidate blueprint calibration, low-latency spoken voice interactions, live code execution, and evidence-backed evaluation.",
  alternates: {
    canonical: "https://veyrai.world/how-it-works",
  },
  openGraph: {
    title: "How It Works — Autonomous Spoken Interviewing",
    description:
      "Understand how Veyrai works: candidate blueprint calibration, low-latency spoken voice interactions, live code execution, and evidence-backed evaluation.",
    url: "https://veyrai.world/how-it-works",
    type: "website",
  },
};

export default function HowItWorksPage() {
  const steps = [
    {
      num: "01",
      icon: UserCheck,
      title: "Context & Blueprint Extraction",
      description:
        "Upload your resume, specify your target role, level (Mid, Senior, Staff, Director), and connect GitHub repositories. Veyrai extracts key achievements, architectural claims, and tech stack proficiencies to tailor an authentic interview plan.",
    },
    {
      num: "02",
      icon: Mic,
      title: "Real-Time Spoken Dialogue",
      badge: "Sub-200ms Latency",
      description:
        "Join the session with your microphone enabled. Veyrai’s streaming voice pipeline uses Cartesia Ink-2 STT and Sonic-3.6 TTS. Speak naturally without awkward delays, and interrupt the interviewer anytime to clarify constraints.",
    },
    {
      num: "03",
      icon: Brain,
      title: "Dynamic Conversational Branching",
      description:
        "Veyrai doesn't follow a rigid script. If you provide a shallow answer, the interviewer asks probing follow-ups. If you demonstrate deep mastery of a topic, it escalates difficulty to test boundary conditions.",
    },
    {
      num: "04",
      icon: Code2,
      title: "Live Coding & Architecture Whiteboard",
      description:
        "When the interview shifts into practical execution, work inside the embedded Monaco editor or interactive whiteboard. Run code against test suites and justify your algorithmic trade-offs out loud.",
    },
    {
      num: "05",
      icon: Award,
      title: "Transcript-Backed Evaluation & Training Plan",
      description:
        "Receive an objective scorecard immediately after completion. Every score links to verbatim quotes and audio timestamps. You also get a personalized 5-part training roadmap to systematically eliminate weak points.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "How It Works", path: "/how-it-works" },
        ])}
      />
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Under The Hood</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            How Veyrai Conducts Autonomous Human Interviews
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            From initial resume calibration to real-time voice sparring and deep code analysis, explore how Veyrai delivers the most authentic technical interview simulation on the web.
          </p>
        </div>

        {/* Steps List */}
        <div className="space-y-6">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all flex flex-col md:flex-row items-start gap-6"
              >
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-3xl font-black text-indigo-500/40 font-mono">{step.num}</span>
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Icon className="w-6 h-6" />
                  </div>
                </div>

                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xl font-bold text-white">{step.title}</h2>
                    {step.badge && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-300">
                        {step.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Final CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Ready to Put Your Skills to the Test?</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Create your account in under 60 seconds and experience an interview that actually listens and adapts.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Get Started Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
