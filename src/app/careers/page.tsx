import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Brain,
  Cpu,
  Layers,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  HelpCircle,
  Terminal,
  Activity,
  Workflow,
  Search,
} from "lucide-react";
import { CAREER_CONFIG, SELECTION_STAGES } from "@/lib/config/careerConfig";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Careers — Build the Future of AI Interviewing",
  description:
    "Join Veyrai and work on agentic AI, conversational intelligence, AI evaluation and the future of intelligent interviews.",
  alternates: {
    canonical: "https://veyrai.world/careers",
  },
  openGraph: {
    title: "Careers — Build the Future of AI Interviewing",
    description:
      "Join Veyrai and work on agentic AI, conversational intelligence, AI evaluation and the future of intelligent interviews.",
    url: "https://veyrai.world/careers",
    type: "website",
  },
};

export default function CareersPage() {
  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Careers", path: "/careers" },
        ])}
      />
      {/* Ambient background glow */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[1000px] h-[550px] bg-gradient-to-b from-indigo-600/15 via-violet-600/5 to-transparent blur-[120px]" />
        <div className="absolute top-[35%] right-[-10%] w-[500px] h-[500px] bg-indigo-500/5 blur-[100px]" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-24">
        {/* Hero Section */}
        <div className="space-y-6 max-w-4xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Sparkles className="w-3.5 h-3.5" />
            <span>CAREERS AT VEYRAI • AGENTIC AI INITIATIVE</span>
          </div>

          {/* Applications Closed Alert */}
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs sm:text-sm flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>Applications for the Agentic AI Engineer Intern role have concluded. Visit the Jobs portal for new opportunities.</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.1] break-words">
            Build the intelligence behind better interviews.
          </h1>

          <p className="text-lg sm:text-xl text-slate-300 leading-relaxed max-w-3xl">
            Veyrai is exploring how AI interviewers can become more adaptive, reliable, and human.
          </p>

          {/* Hero Metadata Badges */}
          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-slate-400">
            <span className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-white/5 font-medium">
              {CAREER_CONFIG.location}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 font-medium">
              Internship Cohort Closed
            </span>
          </div>

          {/* Hero CTAs */}
          <div className="flex flex-wrap items-center gap-4 pt-4">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shadow-indigo-600/25 hover:shadow-indigo-600/40"
            >
              <span>Explore Tech Jobs &amp; Internships</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/careers/agentic-ai-engineer-intern"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 font-semibold text-sm transition-all"
            >
              <span>View Closed Role Details</span>
            </Link>
          </div>
        </div>

        {/* Philosophy Section */}
        <section className="mt-28 pt-16 border-t border-white/5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
                Our Philosophy
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-white leading-tight">
                Build. Question. Improve.
              </h2>
            </div>
            <div className="lg:col-span-7 space-y-5 text-slate-300 leading-relaxed text-base">
              <p>
                Veyrai is building a new generation of AI-powered interviewing systems.
              </p>
              <p>
                We&apos;re looking for curious engineers who don&apos;t just use software — they investigate it.
              </p>
              <p>
                As an Agentic AI Engineer Intern, you&apos;ll explore Veyrai from the perspective of a real user, identify meaningful problems, understand why they happen, and think about how intelligent systems can solve them.
              </p>
              <p className="text-slate-200 font-medium">
                You don&apos;t need years of experience. You need curiosity, technical thinking, and the ability to look at a system and ask:
              </p>
              <blockquote className="pl-4 border-l-2 border-indigo-500 italic text-white font-serif text-lg">
                &ldquo;Why does it work this way — and how could it work better?&rdquo;
              </blockquote>
            </div>
          </div>
        </section>

        {/* Featured Role Spotlight Card */}
        <section className="mt-24">
          <div className="rounded-2xl p-8 sm:p-10 bg-slate-900/60 border border-indigo-500/20 backdrop-blur-sm relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none group-hover:bg-indigo-500/15 transition-all" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-white/5">
              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded text-[11px] font-mono uppercase tracking-wider bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 mb-3">
                  Open Role • High Impact
                </div>
                <h3 className="text-2xl sm:text-3xl font-bold text-white">
                  {CAREER_CONFIG.roleTitle}
                </h3>
                <p className="text-sm text-slate-400 mt-1 font-mono">
                  {CAREER_CONFIG.department}
                </p>
              </div>

              <Link
                href="/careers/agentic-ai-engineer-intern"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-md self-start md:self-auto"
              >
                <span>View Role &amp; Apply</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-8">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider font-mono">Experience</div>
                <div className="text-sm font-semibold text-slate-200 mt-1">0–1 years (None required)</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider font-mono">Eligibility</div>
                <div className="text-sm font-semibold text-slate-200 mt-1">Students &amp; Fresh Graduates</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider font-mono">Stipend</div>
                <div className="text-sm font-semibold text-slate-200 mt-1">₹30,000/month (Fixed)</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider font-mono">Format</div>
                <div className="text-sm font-semibold text-slate-200 mt-1">Investigation &amp; Engineering</div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/5 text-xs text-slate-400 flex flex-wrap gap-2">
              <span className="px-2.5 py-1 rounded bg-slate-800/80 border border-white/5">Agentic AI</span>
              <span className="px-2.5 py-1 rounded bg-slate-800/80 border border-white/5">LLM Evaluation</span>
              <span className="px-2.5 py-1 rounded bg-slate-800/80 border border-white/5">Conversational Intelligence</span>
              <span className="px-2.5 py-1 rounded bg-slate-800/80 border border-white/5">Product Intelligence</span>
              <span className="px-2.5 py-1 rounded bg-slate-800/80 border border-white/5">System Architecture</span>
            </div>
          </div>
        </section>

        {/* What is an Agent? Section */}
        <section className="mt-28">
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-16">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Engineering Foundations
            </span>
            <h2 className="text-3xl font-bold text-white">What is an Agent?</h2>
            <p className="text-slate-400 text-sm">
              Understanding how AI evolves from simple single-turn completion to autonomous multi-step reasoning.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Traditional AI */}
            <div className="p-8 rounded-2xl bg-slate-900/40 border border-white/5 space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                  Traditional AI
                </span>
                <span className="text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-400 font-mono">
                  Single-Turn
                </span>
              </div>

              <div className="py-4 px-5 rounded-xl bg-slate-950/70 border border-white/5 font-mono text-xs text-slate-300 flex items-center justify-center gap-3">
                <span>Input</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                <span>Model</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                <span>Output</span>
              </div>

              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                A static prompt produces a completion. If the output hallucinates or misses context, there is no verification, no external execution, and no self-correction.
              </p>
            </div>

            {/* Agentic AI */}
            <div className="p-8 rounded-2xl bg-slate-900/70 border border-indigo-500/30 space-y-6 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold flex items-center gap-1.5">
                  <Workflow className="w-3.5 h-3.5" />
                  Agentic AI
                </span>
                <span className="text-xs px-2.5 py-1 rounded bg-indigo-500/20 text-indigo-300 font-mono">
                  Autonomous Loop
                </span>
              </div>

              <div className="w-full min-w-0 max-w-full py-4 px-4 rounded-xl bg-slate-950/90 border border-indigo-500/20 font-mono text-xs text-indigo-200 overflow-x-auto whitespace-nowrap scrollbar-thin">
                Observe → Reason → Decide → Use Tools → Act → Evaluate → Continue
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                The agent inspects candidate responses, consults verified context, selects targeted follow-ups, calls tools (such as code sandboxes and rubrics), and self-corrects based on real-time feedback.
              </p>
            </div>
          </div>
        </section>

        {/* You Don't Need Experience Section */}
        <section className="mt-28">
          <div className="rounded-2xl p-8 sm:p-12 bg-gradient-to-b from-slate-900/80 to-slate-950/80 border border-white/10 space-y-10">
            <div className="max-w-2xl space-y-3">
              <span className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
                Zero Barrier to Entry
              </span>
              <h2 className="text-3xl font-bold text-white">You don&apos;t need experience.</h2>
              <p className="text-slate-400 text-sm">
                We believe exceptional engineering begins with raw curiosity and critical observation, not a list of previous titles.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
              <div className="space-y-3 border-l-2 border-slate-700 pl-6">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold">
                  What You Do NOT Need
                </div>
                <ul className="space-y-2 text-sm text-slate-400">
                  <li>• Previous corporate internships</li>
                  <li>• Prior AI engineering positions</li>
                  <li>• Published academic papers</li>
                  <li>• A massive GitHub portfolio</li>
                  <li>• Production deployment experience</li>
                </ul>
              </div>

              <div className="space-y-3 border-l-2 border-emerald-500 pl-6">
                <div className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  What Actually Matters
                </div>
                <ul className="space-y-2 text-sm text-slate-200">
                  <li>• Can you understand a real software product?</li>
                  <li>• Can you find bugs, defects, and UX flaws?</li>
                  <li>• Can you explain why they matter to the user?</li>
                  <li>• Can you propose realistic, pragmatic improvements?</li>
                  <li>• Can you learn rapidly and communicate clearly?</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Selection Process Roadmap */}
        <section id="selection-process" className="mt-28">
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-16">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Selection Architecture
            </span>
            <h2 className="text-3xl font-bold text-white">How Selection Works</h2>
            <p className="text-slate-400 text-sm">
              A transparent, six-stage holistic evaluation process focused on your thinking.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SELECTION_STAGES.map((s) => (
              <div
                key={s.stage}
                className="p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-3 hover:border-indigo-500/30 transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-indigo-400">
                    STAGE 0{s.stage}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white">{s.name}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{s.summary}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA Banner */}
        <section className="mt-28">
          <div className="p-10 sm:p-14 rounded-2xl bg-gradient-to-r from-indigo-950/40 via-slate-900/60 to-slate-900/40 border border-indigo-500/20 text-center space-y-6">
            <h2 className="text-3xl sm:text-4xl font-bold text-white">
              Ready to investigate?
            </h2>
            <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
              Complete a Veyrai interview. Explore the system. Find what others miss. Show us how you think.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href="/jobs"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shadow-indigo-600/25"
              >
                <span>Browse Verified Jobs &amp; Internships</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 font-semibold text-sm transition-all"
              >
                <span>Explore Veyrai Platform</span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
