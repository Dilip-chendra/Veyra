import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-white/5 py-14 text-xs text-slate-400" style={{ background: "#06070d" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 mb-12">
          {/* Brand Col */}
          <div className="col-span-2 space-y-3.5">
            <BrandLogo size={28} />
            <p className="text-slate-400 max-w-sm leading-relaxed text-xs">
              Veyrai is the intelligent voice-based AI interviewer. Conducting natural spoken interviews with adaptive follow-up questioning, multi-turn memory, real-time code verification, and evidence-backed candidate evaluations.
            </p>
            <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5 text-slate-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Multi-tenant Isolation
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 text-slate-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" /> Cartesia Sonic-3.6 Voice
              </span>
            </div>
          </div>

          {/* AI Interview Hub */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">AI Interviews</div>
            <ul className="space-y-2">
              <li><Link href="/ai-interview" className="text-indigo-300 hover:text-white font-medium transition-colors">AI Interview Hub</Link></li>
              <li><Link href="/ai-mock-interview" className="hover:text-white transition-colors">AI Mock Interview</Link></li>
              <li><Link href="/ai-interview-practice" className="hover:text-white transition-colors">Interview Practice</Link></li>
              <li><Link href="/behavioral-ai-interview" className="hover:text-white transition-colors">Behavioral AI Interview</Link></li>
              <li><Link href="/technical-ai-interview" className="hover:text-white transition-colors">Technical AI Interview</Link></li>
              <li><Link href="/resume-based-interview-practice" className="hover:text-white transition-colors">Resume-Based Practice</Link></li>
              <li><Link href="/ai-interview-feedback" className="hover:text-white transition-colors">Scorecards &amp; Feedback</Link></li>
            </ul>
          </div>

          {/* Candidate Tracks */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Target Tracks</div>
            <ul className="space-y-2">
              <li><Link href="/interview-readiness-checklist" className="text-indigo-300 hover:text-white font-medium transition-colors">Readiness Checklist Tool</Link></li>
              <li><Link href="/ai-interview-for-students" className="hover:text-white transition-colors">For Students &amp; Freshers</Link></li>
              <li><Link href="/ai-interview-for-developers" className="hover:text-white transition-colors">For Software Developers</Link></li>
              <li><Link href="/ai-interview-for-ai-ml-engineers" className="hover:text-white transition-colors">For AI &amp; ML Engineers</Link></li>
              <li><Link href="/coding-interview" className="hover:text-white transition-colors">Coding Interviews</Link></li>
              <li><Link href="/system-design-interview" className="hover:text-white transition-colors">System Design Interviews</Link></li>
            </ul>
          </div>

          {/* Insights & Blog */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Insights &amp; Blog</div>
            <ul className="space-y-2">
              <li><Link href="/blog" className="text-indigo-300 hover:text-white font-medium transition-colors">Engineering Blog</Link></li>
              <li><Link href="/blog/what-is-an-ai-interview" className="hover:text-white transition-colors">What is an AI Interview</Link></li>
              <li><Link href="/blog/ai-interview-vs-mock-interview" className="hover:text-white transition-colors">AI vs Human Mock</Link></li>
              <li><Link href="/blog/how-to-prepare-for-an-ai-ml-interview" className="hover:text-white transition-colors">AI/ML Prep Guide</Link></li>
              <li><Link href="/blog/ai-interview-questions" className="hover:text-white transition-colors">Top 25 AI Questions</Link></li>
              <li><Link href="/blog/common-ai-interview-mistakes" className="hover:text-white transition-colors">10 Common Mistakes</Link></li>
            </ul>
          </div>

          {/* Company & Trust */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Company &amp; Trust</div>
            <ul className="space-y-2">
              <li><Link href="/about" className="hover:text-white transition-colors">About Veyrai</Link></li>
              <li><Link href="/careers" className="hover:text-white transition-colors">Careers &amp; Internships</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors">Pricing Plans</Link></li>
              <li><Link href="/faq" className="hover:text-white transition-colors">FAQ</Link></li>
              <li><Link href="/contact" className="hover:text-white transition-colors">Contact Support</Link></li>
              <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <div>© {new Date().getFullYear()} Veyrai (Veyrai Technologies Inc.). All rights reserved. Zero fake data policy.</div>
          <div className="flex items-center gap-4">
            <span>Sub-200ms Voice Core</span>
            <span>•</span>
            <span>Piston Code Sandbox</span>
            <span>•</span>
            <span>Evidence-Based Rubrics</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
