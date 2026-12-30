import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, BookOpen, CheckCircle2, TrendingUp, Target, Brain, Award } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Technical Interview Preparation — Practice Playbook",
  description:
    "Prepare for engineering interviews with Veyrai: practice coding rounds, system design defense, and behavioral leadership with immediate feedback.",
  alternates: {
    canonical: "https://veyrai.world/interview-prep",
  },
  openGraph: {
    title: "Technical Interview Preparation — Practice Playbook",
    description:
      "Prepare for engineering interviews with Veyrai: practice coding rounds, system design defense, and behavioral leadership with immediate feedback.",
    url: "https://veyrai.world/interview-prep",
    type: "website",
  },
};

export default function InterviewPrepPage() {
  const prepPillars = [
    {
      icon: Target,
      title: "1. Spoken Technical Articulation",
      description:
        "The number one reason candidates fail technical rounds is not knowing how to speak while thinking. Veyrai trains you to communicate assumptions, outline solutions before writing code, and speak clearly under time pressure.",
    },
    {
      icon: Brain,
      title: "2. Algorithmic Depth & Defense",
      description:
        "Beyond memorizing patterns, Veyrai challenges your logic. When you write a solution, the AI interviewer probes boundary conditions, empty inputs, duplicate keys, and memory tradeoffs.",
    },
    {
      icon: BookOpen,
      title: "3. Large-Scale Architecture Mastery",
      description:
        "Practice sketching distributed architectures under realistic constraints. Learn to articulate CAP theorem tradeoffs, calculate read/write capacity, and select the right database engines.",
    },
    {
      icon: Award,
      title: "4. Behavioral & Leadership Scenarios",
      description:
        "Demonstrate ownership, dealing with ambiguous requirements, resolving technical disagreements, and leading post-mortems using structured STAR-method storytelling.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Interview Preparation", path: "/interview-prep" },
        ])}
      />
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Candidate Acceleration</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            Technical Interview Preparation — The AI-Powered Playbook
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Stop doing passive practice problems in silence. 
            Veyrai puts you through realistic conversational simulations so you walk into real interviews confident, articulate, and prepared.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Your Prep Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Pillars Grid */}
        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">The Four Dimensions of Interview Mastery</h2>
            <p className="text-sm text-slate-400">What top technology companies actually look for in candidates.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {prepPillars.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all space-y-4"
                >
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-white">{item.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actionable Training Plan Callout */}
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-r from-purple-950/30 via-indigo-950/20 to-slate-900 border border-purple-500/30 space-y-5">
          <div className="flex items-center gap-2 text-purple-400 text-xs font-mono uppercase tracking-wider">
            <TrendingUp className="w-4 h-4" />
            <span>Personalized Training Roadmap</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Instant Feedback &amp; 5-Part Remediation</h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
            After every interview session, Veyrai generates a detailed scorecard citing your exact spoken words, 
            pointing out moments of hesitation or conceptual gaps, and assembling a customized 5-part study schedule 
            to help you improve fast.
          </p>
        </div>

        {/* CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Begin Your Preparation Today</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Test your readiness across coding, architecture, and system engineering with Veyrai.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Create Free Account</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
