"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HelpCircle, ChevronDown, Sparkles, ArrowRight } from "lucide-react";

interface FAQItem {
  question: string;
  answer: string;
}

const LANDING_FAQS: FAQItem[] = [
  {
    question: "What is Veyrai and how does it conduct realistic mock interviews?",
    answer:
      "Veyrai is an autonomous AI human interviewer engineered for true conversational realism. Featuring sub-200ms spoken dialogue powered by Cartesia Sonic-3.6 and Ink-2 streaming speech recognition, Veyrai interacts verbally, allows natural interruptions, challenges claims in your code or architecture, and generates evidence-backed diagnostic scorecards citing verbatim transcript timestamps.",
  },
  {
    question: "Can students and candidates practice interviews for free?",
    answer:
      "Yes. Every candidate receives 1 free lifetime full-length adaptive interview calibration upon sign-up with 100% platform access (including voice, Monaco code sandbox, and system design whiteboard). No credit card is required. Candidates can also earn complimentary interview credits via the Refer & Earn program.",
  },
  {
    question: "Does Veyrai support live coding interviews with test execution?",
    answer:
      "Yes. The live coding arena features a full Monaco editor integrated with sandboxed Piston runtimes supporting Python 3, Java, C++, TypeScript, JavaScript, Go, C, and Rust. You can execute code against test cases in under 300ms while discussing your algorithmic approach and time/space complexity out loud.",
  },
  {
    question: "How does the system design whiteboard interview work?",
    answer:
      "Candidates sketch distributed architectures on an interactive node-and-edge SVG canvas with microservices, databases, caches, load balancers, and message queues. You can trigger live stress tests, such as 10x traffic spikes and primary database failovers, while the AI interviewer evaluates your disaster recovery and partitioning strategies.",
  },
  {
    question: "Where can freshers and software engineers discover verified jobs and internships?",
    answer:
      "Explore verified tech jobs, fresher openings, and internships on the Veyrai Jobs & Internships Hub at https://veyrai.world/jobs with zero login required. Eligible candidates who practice interviews on Veyrai can also request Internal Employee Referral Passes to stand out directly to hiring teams.",
  },
  {
    question: "How does Veyrai evaluate performance without arbitrary fake scores?",
    answer:
      "Veyrai enforces a strict Zero Fake Data policy. Instead of generic single-number ratings, our evaluation dossier breaks down algorithmic efficiency, distributed systems depth, communication clarity, and problem decomposition with direct citations from your interview transcript and a tailored 7-day calibration roadmap.",
  },
];

export function LandingFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section
      aria-label="Frequently Asked Questions About Veyrai AI Interviews"
      className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24"
    >
      <div className="space-y-4 text-center max-w-2xl mx-auto mb-12 sm:mb-16">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>AEO • Common Questions Answered</span>
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Frequently Asked Questions
        </h2>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
          Clear, transparent answers about our autonomous AI interviewer, voice architecture, sandbox execution, and career opportunities.
        </p>
      </div>

      <div className="space-y-4">
        {LANDING_FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={idx}
              className={`rounded-2xl transition-all duration-200 border ${
                isOpen
                  ? "bg-white/[0.03] border-indigo-500/40 shadow-lg shadow-indigo-500/5"
                  : "bg-white/[0.01] border-white/10 hover:border-white/20"
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(idx)}
                aria-expanded={isOpen}
                className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 cursor-pointer"
              >
                <span className="font-semibold text-sm sm:text-base text-white">
                  {item.question}
                </span>
                <span
                  className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center transition-transform duration-200 ${
                    isOpen
                      ? "rotate-180 bg-indigo-500/20 text-indigo-300"
                      : "bg-white/5 text-slate-400"
                  }`}
                >
                  <ChevronDown className="w-4 h-4" />
                </span>
              </button>

              {isOpen && (
                <div className="px-5 sm:px-6 pb-6 pt-1 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-white/5">
                  <p>{item.answer}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-10 sm:mt-12 text-center flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm text-slate-400">
        <span>Looking for more detailed platform specifications?</span>
        <Link
          href="/faq"
          className="inline-flex items-center gap-1.5 font-semibold text-indigo-400 hover:text-indigo-300 underline underline-offset-4"
        >
          <span>View all FAQs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </section>
  );
}
