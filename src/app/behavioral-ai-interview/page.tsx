import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, MessageSquare, CheckCircle2, Shield, Mic, HelpCircle, Award, Compass, HeartHandshake } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Behavioral AI Interview Practice — Master the STAR Method",
  description:
    "Practice behavioral and leadership mock interviews with an autonomous voice AI interviewer. Master the STAR framework, handle tough follow-ups, and get actionable communication feedback.",
  alternates: {
    canonical: "https://veyrai.world/behavioral-ai-interview",
  },
  openGraph: {
    title: "Behavioral AI Interview Practice — Master the STAR Method",
    description:
      "Practice behavioral and leadership mock interviews with an autonomous voice AI interviewer. Master the STAR framework, handle tough follow-ups, and get actionable communication feedback.",
    url: "https://veyrai.world/behavioral-ai-interview",
    type: "website",
  },
};

export default function BehavioralAiInterviewPage() {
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
        "name": "Behavioral AI Interview",
        "item": "https://veyrai.world/behavioral-ai-interview",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        "name": "How does Veyrai evaluate behavioral answers?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Veyrai evaluates your verbal answers on the STAR structure (Situation, Task, Action, Result), personal ownership (saying 'I' instead of vague 'we'), conflict resolution maturity, and quantifiable business impact.",
        },
      },
      {
        "@type": "Question",
        "name": "Does the AI ask follow-up questions if my answer is too vague?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. If your answer lacks concrete actions or skips over what specifically failed, the AI prompts you: 'What specific trade-off did you make?', 'How did your team resolve the disagreement?', or 'What would you do differently in retrospect?'",
        },
      },
      {
        "@type": "Question",
        "name": "Can I practice company-specific behavioral frameworks like Amazon Leadership Principles?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai supports behavioral rubrics aligned with top tech standards, including Amazon's 16 Leadership Principles (Customer Obsession, Ownership, Bias for Action), Google's Googlyness & Leadership, and Meta's Be Fast & Bold values.",
        },
      },
      {
        "@type": "Question",
        "name": "Does the system analyze filler words and speech pacing?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. The post-interview scorecard tracks your speech rate (words per minute), pause cadence, and frequent filler words ('um', 'like', 'you know') to help you sound confident and concise under pressure.",
        },
      },
    ],
  };

  const pillars = [
    {
      icon: MessageSquare,
      title: "STAR Method Enforcement",
      desc: "Trains you to structure complex engineering stories cleanly into Situation, Task, Action, and Result without rambling.",
    },
    {
      icon: Mic,
      title: "Real-Time Spoken Interaction",
      desc: "Speak naturally through your microphone with sub-200ms voice response. Experience the real verbal pressure of human interviews.",
    },
    {
      icon: Award,
      title: "Leadership & Conflict Rubrics",
      desc: "Practice answering high-stakes scenarios: handling difficult stakeholders, recovering from production outages, and pushing back on unrealistic deadlines.",
    },
    {
      icon: HeartHandshake,
      title: "Ownership & Collaboration Scoring",
      desc: "Pinpoint whether you demonstrate individual agency while highlighting constructive collaboration and psychological safety within your team.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={breadcrumbsSchema} />
      <JsonLd data={faqSchema} />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-24">
        
        {/* Hero */}
        <div className="max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Spoken Behavioral &amp; Leadership Simulation</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight text-white">
            Behavioral AI Interview Practice: Master the STAR Method Under Pressure
          </h1>
          <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed max-w-3xl">
            More engineers fail behavioral and leadership rounds than coding tests. Practice out loud with an autonomous voice AI that asks tough follow-ups, exposes vague stories, and scores your STAR communication.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Behavioral Interview</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/ai-interview-practice"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-semibold text-sm bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10 transition-all"
            >
              <span>Explore All Interview Tracks</span>
            </Link>
          </div>
        </div>

        {/* Pillars Grid */}
        <div className="space-y-8">
          <div className="space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Master the Behavioral Pillars Top Companies Test
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              From FAANG leadership rounds to high-growth startup culture screens, Veyrai evaluates you on the exact competencies hiring committees look for.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pillars.map((item, idx) => {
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
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* STAR Framework Walkthrough */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-950/60 border border-white/10 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-mono text-indigo-400 uppercase tracking-widest font-semibold">
              The STAR Architecture
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              How Veyrai Dissects Your Behavioral Response
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <span className="text-xs font-mono font-bold text-indigo-400">01. Situation</span>
              <h4 className="text-base font-bold text-white">Set Context Briefly</h4>
              <p className="text-xs text-slate-400">Keep it under 30 seconds. State company scale, initial constraints, and the urgent problem.</p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <span className="text-xs font-mono font-bold text-indigo-400">02. Task</span>
              <h4 className="text-base font-bold text-white">Define Your Mandate</h4>
              <p className="text-xs text-slate-400">Clarify your explicit personal ownership versus what the broader team was tasked with.</p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <span className="text-xs font-mono font-bold text-indigo-400">03. Action</span>
              <h4 className="text-base font-bold text-white">Deep-Dive on Choices</h4>
              <p className="text-xs text-slate-400">Spend 60% of your time here. Explain the trade-offs, debugging, and negotiations you led.</p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <span className="text-xs font-mono font-bold text-indigo-400">04. Result</span>
              <h4 className="text-base font-bold text-white">Measure Business Impact</h4>
              <p className="text-xs text-slate-400">Cite concrete numbers: latency drop, cost saved, team velocity boost, or key lessons learned.</p>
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

        {/* CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-indigo-950/40 to-slate-900 border border-indigo-500/20 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-black text-white">
            Never Stumble on Behavioral Questions Again
          </h2>
          <p className="text-slate-300 text-sm max-w-xl mx-auto">
            Build muscle memory with real voice simulations. Speak your stories out loud, defend your actions, and enter your next interview fully prepared.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all"
            >
              <span>Practice Behavioral Interview Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
