import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight, FileText, CheckCircle2, Shield, Layers, HelpCircle, UserCheck, Cpu, GitBranch } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Resume-Based AI Interview Practice — Defend Your Projects",
  description:
    "Practice realistic mock interviews tailored to your exact resume. Veyrai parses your tech stack, past work, and GitHub projects to ask challenging, role-specific technical questions.",
  alternates: {
    canonical: "https://veyrai.world/resume-based-interview-practice",
  },
  openGraph: {
    title: "Resume-Based AI Interview Practice — Defend Your Projects",
    description:
      "Practice realistic mock interviews tailored to your exact resume. Veyrai parses your tech stack, past work, and GitHub projects to ask challenging, role-specific technical questions.",
    url: "https://veyrai.world/resume-based-interview-practice",
    type: "website",
  },
};

export default function ResumeBasedInterviewPracticePage() {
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
        "name": "Resume-Based Interview Practice",
        "item": "https://veyrai.world/resume-based-interview-practice",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        "name": "How does Veyrai generate questions from my resume?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Veyrai parses your resume (PDF or text) to extract your stated skills, libraries, databases, and project achievements. It then formulates deep architectural and behavioral questions to test whether you genuinely understand the technologies and design decisions cited on your resume.",
        },
      },
      {
        "@type": "Question",
        "name": "Does the AI interviewer challenge metrics and claims on my resume?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Real hiring managers drill into claims such as 'reduced latency by 40%' or 'architected distributed pipeline'. Veyrai asks targeted follow-ups: What bottlenecks did you profile? What caching strategy did you select? What were the trade-offs?",
        },
      },
      {
        "@type": "Question",
        "name": "Is my resume data stored securely and kept private?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai enforces strict multi-tenant isolation. Your resume and interview recordings are encrypted, never sold, and never used to train public foundation models.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I target specific job descriptions alongside my resume?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. You can paste a target job description alongside your resume. Veyrai performs a gap analysis and focuses the mock interview on the overlap between your background and the target role requirements.",
        },
      },
    ],
  };

  const capabilities = [
    {
      icon: FileText,
      title: "Automated Skill & Stack Extraction",
      desc: "Instant parsing of programming languages, frameworks, cloud infrastructure, and databases mentioned across your work history.",
    },
    {
      icon: GitBranch,
      title: "Project Architecture Deep-Dives",
      desc: "The interviewer investigates your design choices: why PostgreSQL over MongoDB, how you handled eventual consistency, and how you isolated services.",
    },
    {
      icon: UserCheck,
      title: "Claim & Metric Verification",
      desc: "Prepare to explain your claimed achievements under pressure. The AI asks probing follow-ups on profiling tools, baseline metrics, and benchmarks.",
    },
    {
      icon: Cpu,
      title: "Role & Seniority Calibration",
      desc: "Interviews adapt dynamically to your experience level—probing core fundamentals for juniors, or distributed trade-offs and team leadership for staff engineers.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={breadcrumbsSchema} />
      <JsonLd data={faqSchema} />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-24">
        
        {/* Header Hero */}
        <div className="max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Resume-Tailored Technical Screening</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight text-white">
            Resume-Based AI Interview Practice: Defend Your Projects &amp; Experience
          </h1>
          <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed max-w-3xl">
            Generic interview questions don&apos;t prepare you for real technical screenings. Veyrai inspects your actual resume, detects your technical claims, and challenges you on architecture, implementation trade-offs, and design choices.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Upload Resume &amp; Start Free Practice</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/ai-mock-interview"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-semibold text-sm bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10 transition-all"
            >
              <span>Explore AI Mock Interview</span>
            </Link>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="space-y-8">
          <div className="space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Why Practice With Your Real Resume?
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              Hiring managers spend 80% of round-one technical screenings dissecting past projects. If you stumble when asked about your own architecture, the interview is over.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {capabilities.map((item, idx) => {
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

        {/* Comparison Section */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-950/60 border border-white/10 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-mono text-indigo-400 uppercase tracking-widest font-semibold">
              The Realism Difference
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Generic Question Banks vs. Veyrai Resume Defense
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <div className="text-rose-400 font-bold">Standard Mock Question Banks</div>
              <ul className="space-y-2 text-slate-400 text-xs sm:text-sm">
                <li>• Asks random trivia unrelated to your tech stack.</li>
                <li>• Ignores your actual work experience and past employers.</li>
                <li>• Cannot evaluate whether you actually built your listed projects.</li>
                <li>• Gives pass/fail checkmarks with no contextual evidence.</li>
              </ul>
            </div>

            <div className="p-6 rounded-2xl bg-indigo-950/30 border border-indigo-500/20 space-y-3">
              <div className="text-indigo-400 font-bold">Veyrai Resume-Driven Interviewer</div>
              <ul className="space-y-2 text-slate-300 text-xs sm:text-sm">
                <li>✔ Calibrates questions to your specific programming languages and tools.</li>
                <li>✔ Tests depth on libraries, microservices, and databases you claim to master.</li>
                <li>✔ Challenges performance claims with realistic engineering questions.</li>
                <li>✔ Delivers verbatim transcript feedback citing your verbal answers.</li>
              </ul>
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

        {/* Bottom CTA */}
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-indigo-950/40 to-slate-900 border border-indigo-500/20 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-black text-white">
            Ready to Defend Your Resume with Confidence?
          </h2>
          <p className="text-slate-300 text-sm max-w-xl mx-auto">
            Upload your resume, calibrate your target role, and experience a full spoken technical interview tailored to your actual engineering journey.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all"
            >
              <span>Start Free Calibration Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
