import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Cpu,
  Layers,
  Sparkles,
  ShieldCheck,
  Code2,
  Workflow,
  Search,
  AlertCircle,
  HelpCircle,
  ChevronRight,
  TrendingUp,
  FileCheck,
  Compass,
} from "lucide-react";
import {
  CAREER_CONFIG,
  EVALUATION_MATRIX,
  INTERN_RESPONSIBILITIES,
  INTERN_CORE_VALUES,
  OBSERVATION_COMPARISONS,
  SELECTION_STAGES,
} from "@/lib/config/careerConfig";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Agentic AI Engineer Intern | Careers at Veyrai" },
  description:
    "Join Veyrai as an Agentic AI Engineer Intern: analyze product metrics, evaluate conversational AI models, and engineer autonomous interview systems.",
  alternates: {
    canonical: "https://veyrai.world/careers/agentic-ai-engineer-intern",
  },
  openGraph: {
    title: "Agentic AI Engineer Intern | Careers at Veyrai",
    description:
      "Join Veyrai as an Agentic AI Engineer Intern: analyze product metrics, evaluate conversational AI models, and engineer autonomous interview systems.",
    url: "https://veyrai.world/careers/agentic-ai-engineer-intern",
    type: "website",
  },
};

export default function InternshipDetailPage() {
  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Careers", path: "/careers" },
          { name: "Agentic AI Engineer Intern", path: "/careers/agentic-ai-engineer-intern" },
        ])}
      />
      {/* Background accents */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[1100px] h-[550px] bg-gradient-to-b from-indigo-600/15 via-violet-600/5 to-transparent blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-24 space-y-20">
        {/* Breadcrumb & Header */}
        <div className="space-y-6 pt-4">
          <nav className="flex items-center gap-2 text-xs font-mono text-slate-400">
            <Link href="/careers" className="hover:text-white transition-colors">
              Careers
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
            <span className="text-slate-200 font-medium">Agentic AI Engineer Intern</span>
          </nav>

          {/* Applications Closed Notice */}
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-3.5 text-amber-300">
            <AlertCircle className="w-5 h-5 shrink-0 text-amber-400" />
            <div className="text-xs sm:text-sm">
              <span className="font-bold">Applications Closed: </span>
              This internship role is no longer accepting new applications. Thank you to everyone who applied.
            </div>
          </div>

          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-300 border border-rose-500/20">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              <span>STATUS: APPLICATIONS PERMANENTLY CLOSED</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              {CAREER_CONFIG.roleTitle}
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Explore Veyrai as a candidate, investigate the product, evaluate conversational agent behavior, and help us engineer more adaptive, reliable AI interviewers.
            </p>
          </div>

          {/* Quick Specifications Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-6 rounded-2xl bg-slate-900/60 border border-white/5 backdrop-blur-sm">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Status</div>
              <div className="text-xs sm:text-sm font-semibold text-rose-400 mt-1">Closed</div>
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Department</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-200 mt-1">{CAREER_CONFIG.department}</div>
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Employment</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-200 mt-1">{CAREER_CONFIG.employmentType}</div>
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">Stipend</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-200 mt-1">₹30,000/month (Fixed)</div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              disabled
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-800 text-slate-500 font-semibold text-sm cursor-not-allowed border border-white/5"
            >
              <span>Applications Closed</span>
            </button>

            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shadow-indigo-600/25"
            >
              <span>Explore Tech Jobs &amp; Internships</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* The Role & Responsibilities */}
        <section className="space-y-8 pt-6 border-t border-white/5">
          <div className="space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Core Responsibilities
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">
              Agentic AI Engineer Intern — Responsibilities
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-3xl">
              As an intern, you will explore Veyrai like a real candidate, uncover friction points, share your findings, and collaborate with our engineering team to make our AI interviewers more adaptive and reliable.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {INTERN_RESPONSIBILITIES.map((item, idx) => (
              <div
                key={idx}
                className="p-5 sm:p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-2 hover:border-indigo-500/30 transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0 group-hover:bg-indigo-500/20 transition-colors">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pl-9">
                  {item.description}
                </p>
              </div>
            ))}
          </div>

          {/* Technical Scope Expansion Card */}
          <div className="p-6 rounded-2xl bg-slate-900/30 border border-white/5 space-y-4">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-2">
              <Brain className="w-4 h-4 text-indigo-400" />
              <span>Advanced Engineering Scope (Post-Selection)</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              After initial product testing and audits, your work expands into engineering autonomous interviewer agents:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                <span>Testing AI interview flows &amp; multi-turn conversational responses</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                <span>Identifying failure modes, hallucinations, and stale context triggers</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                <span>Designing AI evaluation scenarios and benchmark datasets</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                <span>Investigating agent tool calling and code execution sandboxes</span>
              </div>
            </div>
          </div>
        </section>

        {/* What Matters Most & Experience Required */}
        <section className="p-8 sm:p-10 rounded-2xl bg-gradient-to-b from-indigo-950/30 to-slate-900/60 border border-indigo-500/20 space-y-6">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
              Core Alignment &amp; Eligibility
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">What Matters Most to Us</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="p-6 rounded-xl bg-slate-950/70 border border-white/5 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <h3 className="text-xs font-mono uppercase tracking-wider text-indigo-300 font-bold">
                  What Matters Most
                </h3>
              </div>
              <p className="text-slate-200 text-sm sm:text-base leading-relaxed">
                {INTERN_CORE_VALUES.whatMattersMost}
              </p>
            </div>

            <div className="p-6 rounded-xl bg-slate-950/70 border border-white/5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-mono uppercase tracking-wider text-emerald-300 font-bold">
                  Experience Required
                </h3>
              </div>
              <p className="text-slate-200 text-sm sm:text-base leading-relaxed">
                {INTERN_CORE_VALUES.experienceRequired}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-white/5 text-sm">
            <div className="p-4 rounded-xl bg-slate-950/50 border border-white/5 space-y-1">
              <span className="text-indigo-400 font-semibold font-mono text-xs">01 CURIOSITY</span>
              <p className="text-slate-300 text-xs">Explore how complex AI systems operate under the hood.</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/50 border border-white/5 space-y-1">
              <span className="text-indigo-400 font-semibold font-mono text-xs">02 ATTENTION TO DETAIL</span>
              <p className="text-slate-300 text-xs">Spot subtle UX glitches, audio delays, and state desyncs.</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/50 border border-white/5 space-y-1">
              <span className="text-indigo-400 font-semibold font-mono text-xs">03 HONEST FEEDBACK</span>
              <p className="text-slate-300 text-xs">Deliver candid, authentic critique rather than hollow praise.</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-950/50 border border-white/5 space-y-1">
              <span className="text-indigo-400 font-semibold font-mono text-xs">04 CLEAR COMMUNICATION</span>
              <p className="text-slate-300 text-xs">Explain bugs and propose fixes with clarity and structure.</p>
            </div>
          </div>
        </section>

        {/* Skills Section */}
        <section className="space-y-6">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Skill Alignment
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Skills &amp; Curiosity</h2>
            <p className="text-slate-400 text-sm">
              We look for foundational curiosity rather than deep specialization.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Core Skills */}
            <div className="p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-4">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-400" />
                <span>Core Mindset</span>
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                <li>• Problem identification and defect logging</li>
                <li>• Analytical thinking and deductive reasoning</li>
                <li>• Clear, structured technical communication</li>
                <li>• Product empathy and candidate user experience</li>
                <li>• Debugging mindset: dissecting why code or models fail</li>
              </ul>
            </div>

            {/* AI Fundamentals */}
            <div className="p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-4">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Brain className="w-4 h-4 text-indigo-400" />
                <span>AI Fundamentals</span>
              </h3>
              <p className="text-xs text-slate-400">Basic conceptual familiarity with:</p>
              <div className="flex flex-wrap gap-2 text-xs">
                {["LLMs", "Prompting", "Embeddings", "RAG", "AI Agents", "Tool Calling", "Context Windows", "Memory", "AI Evaluation"].map((tag) => (
                  <span key={tag} className="px-2.5 py-1 rounded bg-slate-800 border border-white/5 text-slate-300 font-mono">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Technical Fundamentals */}
            <div className="p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-4">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigo-400" />
                <span>Technical Basics</span>
              </h3>
              <p className="text-xs text-slate-400">Basic knowledge of one or more:</p>
              <div className="flex flex-wrap gap-2 text-xs">
                {["Python", "JavaScript / TypeScript", "REST APIs", "JSON", "Git / GitHub", "Databases", "Web Architecture"].map((tag) => (
                  <span key={tag} className="px-2.5 py-1 rounded bg-slate-800 border border-white/5 text-slate-300 font-mono">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* AI Tools */}
            <div className="p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-4">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Workflow className="w-4 h-4 text-indigo-400" />
                <span>AI Tool Fluency</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Comfort experimenting with ChatGPT, Claude, Gemini, Cursor, or Copilot. What matters is knowing <strong className="text-white">when to use an AI tool, how to verify its output, and how to use it responsibly</strong>.
              </p>
            </div>
          </div>
        </section>

        {/* Step-by-Step Timeline Before Applying */}
        <section className="space-y-8">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Candidate Roadmap
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">What You Must Do Before Applying</h2>
            <p className="text-slate-400 text-sm">
              The application itself evaluates your firsthand investigation of Veyrai. Follow these 6 steps:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                title: "Create Your Profile",
                text: "Sign up for Veyrai and complete your candidate profile, target roles, and resume details.",
              },
              {
                step: "02",
                title: "Explore the System",
                text: "Navigate through the dashboard, coding arena, system design canvas, and settings.",
              },
              {
                step: "03",
                title: "Complete 1 Interview or Social Post",
                text: "Experience at least one free AI interview session, OR post about Veyrai on LinkedIn/X with proof photo to get accepted without an interview.",
              },
              {
                step: "04",
                title: "Investigate Deficits",
                text: "Actively look for UX friction, latency, repetitive questions, missing features, and failure modes.",
              },
              {
                step: "05",
                title: "Analyze Root Causes",
                text: "Document what happened, why it matters, who is affected, and what Veyrai should do instead.",
              },
              {
                step: "06",
                title: "Submit Findings",
                text: "Fill out the comprehensive application form and submit your structured product investigation.",
              },
            ].map((item) => (
              <div key={item.step} className="p-6 rounded-xl bg-slate-900/40 border border-white/5 space-y-3">
                <div className="text-xs font-mono font-bold text-indigo-400">STEP {item.step}</div>
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Observation Assessment: Weak vs Strong */}
        <section className="space-y-6">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Assessment Standards
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Weak vs. Strong Observation</h2>
            <p className="text-slate-400 text-sm">
              We are not asking &ldquo;Can you find something wrong?&rdquo; We are asking{" "}
              <strong className="text-white">&ldquo;Can you understand why something is wrong?&rdquo;</strong>
            </p>
          </div>

          <div className="space-y-6">
            {OBSERVATION_COMPARISONS.map((comp, idx) => (
              <div key={idx} className="p-6 sm:p-8 rounded-2xl bg-slate-900/60 border border-white/5 space-y-6">
                <h3 className="text-base font-semibold text-white">{comp.title}</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Weak */}
                  <div className="p-5 rounded-xl bg-rose-950/20 border border-rose-500/20 space-y-2">
                    <span className="text-xs font-mono font-bold text-rose-400 uppercase tracking-wider">
                      Weak Observation
                    </span>
                    <p className="text-xs sm:text-sm text-slate-300 italic">&ldquo;{comp.weak}&rdquo;</p>
                  </div>

                  {/* Strong */}
                  <div className="p-5 rounded-xl bg-emerald-950/20 border border-emerald-500/20 space-y-2">
                    <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
                      Strong Observation
                    </span>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">&ldquo;{comp.strong}&rdquo;</p>
                  </div>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed bg-slate-950/40 p-4 rounded-xl border border-white/5">
                  <strong className="text-slate-300">Why this matters:</strong> {comp.whyItMatters}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Evaluation Matrix */}
        <section className="space-y-6">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
              Transparent Rubric
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">What We Will Evaluate</h2>
            <p className="text-slate-400 text-sm">
              Every application is scored holistically across seven core dimensions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EVALUATION_MATRIX.map((item, idx) => (
              <div key={idx} className="p-5 rounded-xl bg-slate-900/40 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{item.category}</h3>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                    {item.weight}%
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.focusAreas.map((f, i) => (
                    <span key={i} className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stipend Policy */}
        <section className="p-6 sm:p-8 rounded-2xl bg-slate-900/50 border border-white/10 space-y-4">
          <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">
            Compensation Model
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-white">Fixed Stipend: ₹30,000 / month</h2>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            {CAREER_CONFIG.stipendDescription}
          </p>
        </section>

        {/* Sticky Apply Banner */}
        <div className="p-8 rounded-2xl bg-gradient-to-r from-slate-900/90 to-slate-950/90 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center sm:text-left">
            <h3 className="text-xl font-bold text-white">Applications are now closed</h3>
            <p className="text-xs text-slate-400">
              The application window for the Agentic AI Engineer Internship has officially concluded.
            </p>
          </div>

          <Link
            href="/jobs"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shrink-0"
          >
            <span>View Open Opportunities</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
