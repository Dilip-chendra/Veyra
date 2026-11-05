import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, HelpCircle } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Frequently Asked Questions — Platform, Interviews & Jobs",
  description:
    "Get clear answers about Veyrai: voice AI mock interviews, sub-200ms spoken conversation, free student calibration, live coding execution, system design whiteboarding, and verified jobs.",
  alternates: {
    canonical: "https://veyrai.world/faq",
  },
  openGraph: {
    title: "Frequently Asked Questions — Platform, Interviews & Jobs",
    description:
      "Get clear answers about Veyrai: voice AI mock interviews, sub-200ms spoken conversation, free student calibration, live coding execution, system design whiteboarding, and verified jobs.",
    url: "https://veyrai.world/faq",
    type: "website",
  },
};

export default function FaqPage() {
  const faqs = [
    {
      q: "What is Veyrai?",
      a: "Veyrai (https://veyrai.world) is an autonomous AI-powered career development and technical interview platform. It simulates real-world engineering interviews using low-latency voice dialogue, an interactive Monaco code sandbox, an SVG system design canvas, and verified tech job and internship opportunities.",
    },
    {
      q: "How does Veyrai AI interview practice work?",
      a: "Veyrai pairs you with an autonomous AI interviewer (such as Elena Rostova or Marcus Vance). The interviewer speaks aloud, listens to your spoken answers in real time, and probes technical claims adaptively. During coding rounds, you solve algorithmic problems in an interactive code editor with test verification; during architecture rounds, you sketch distributed systems on a whiteboard canvas. After the session, Veyrai generates a comprehensive diagnostic scorecard citing transcript evidence.",
    },
    {
      q: "Can students practise interviews for free?",
      a: "Yes. Every student and candidate receives 1 free lifetime full-length adaptive interview upon registration without entering a credit card. Candidates can also earn complimentary interview credits by inviting peers through the Refer & Earn program.",
    },
    {
      q: "Does Veyrai support voice interviews?",
      a: "Yes. Veyrai features sub-200ms turn-taking voice interviews powered by Cartesia Sonic-3.6 neural speech synthesis and Ink-2 real-time streaming speech recognition. You can speak naturally, pause to think, and interrupt the interviewer mid-sentence exactly like a human conversation.",
    },
    {
      q: "Can candidates practise coding interviews?",
      a: "Yes. Veyrai includes a full Monaco code editor connected to isolated Piston sandboxes. Candidates can write, compile, and execute code against test cases in Python 3, Java, C++, TypeScript, JavaScript, Go, C, and Rust with instant execution output.",
    },
    {
      q: "Does Veyrai support system design interviews?",
      a: "Yes. Candidates can design scalable distributed architectures on an interactive whiteboard canvas featuring services, databases, caches, message queues, and load balancers. Candidates can simulate realistic production stresses, including 10x traffic surges and primary database failovers.",
    },
    {
      q: "Where can freshers find internships?",
      a: "Freshers and students can discover verified internships and entry-level software engineering openings on the Veyrai Jobs & Internships Hub at https://veyrai.world/jobs. Users can search and filter by skill, experience level, and work mode with zero login required, and request Internal Employee Referral Passes.",
    },
    {
      q: "How can candidates improve their interview performance?",
      a: "Candidates improve by analyzing Veyrai's evidence-backed evaluation scorecards. Instead of arbitrary ratings, Veyrai identifies specific knowledge gaps, algorithmic trade-off omissions, and communication hesitations with verbatim transcript quotes and timestamps, supplemented by a personalized 7-day preparation roadmap.",
    },
    {
      q: "What AI interviewer personas are available on Veyrai?",
      a: "Veyrai provides multiple realistic personas, including Elena Rostova (VP of Engineering & Principal Technical Architect, focused on deep systems rigor and trade-offs) and Marcus Vance (Senior Engineering Leader, focused on practical algorithmic execution and communication). Candidates can select their preferred interviewer.",
    },
    {
      q: "Who founded Veyrai?",
      a: "Veyrai was founded by Dilip Chendra, an engineering leader focused on autonomous conversational intelligence, low-latency audio pipelines, and developer career acceleration. Company headquarters are in Hyderabad, Telangana, India.",
    },
    {
      q: "Is candidate interview audio and code private?",
      a: "Yes. All user data, transcripts, video frames, and code solutions are isolated within encrypted database tenant boundaries. Veyrai enforces a strict privacy policy: your interview sessions are private and are never sold or used to train public foundation models.",
    },
    {
      q: "What programming languages are supported in the online compilers?",
      a: "Veyrai provides public standalone online compilers and interview runtimes supporting Python 3.10, Java 22, C (GCC 13.2), C++20, JavaScript (Node.js 20), TypeScript, Go 1.22, and Rust.",
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Frequently Asked Questions",
        item: "https://veyrai.world/faq",
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[faqSchema, breadcrumbsSchema]} />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Questions &amp; Answers</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            Frequently Asked Questions
          </h1>
          <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Everything you need to know about the Veyrai Human Interviewer platform, voice architecture, privacy, coding sandbox, and career opportunities.
          </p>
        </div>

        {/* FAQs */}
        <div className="space-y-6">
          {faqs.map((item, idx) => (
            <article
              key={idx}
              className="p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all space-y-3"
            >
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-start justify-between gap-4">
                <span>{item.q}</span>
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {item.a}
              </p>
            </article>
          ))}
        </div>

        {/* Still have questions? */}
        <div className="p-8 sm:p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-white">Have a Question Not Listed Here?</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Our support and engineering team is available to assist you.
          </p>
          <div className="flex justify-center gap-4 pt-2">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white transition-all"
            >
              <span>Contact Support</span>
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Get Started Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
