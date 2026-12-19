import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Mail, Phone, MapPin } from "lucide-react";
import { CompactTechnologyTrust } from "@/components/trust/CompactTechnologyTrust";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import { PrivacyPreferencesControl } from "@/components/analytics/PrivacyPreferencesControl";

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-white/5 py-14 text-xs text-slate-400" style={{ background: "#06070d" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 mb-12">
          {/* Brand Col */}
          <div className="lg:col-span-3 space-y-3.5">
            <BrandLogo size={28} />
            <p className="text-slate-400 max-w-sm leading-relaxed text-xs">
              Veyrai is the conversational AI interview and technical assessment platform serving individual engineers, employers, universities, and custom brand partners.
            </p>

            {/* Social Links */}
            <div className="flex items-center gap-3 pt-2">
              <a
                href="https://www.linkedin.com/company/veyrai369"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Veyrai on LinkedIn"
                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white hover:border-indigo-500/50 hover:bg-indigo-500/10 transition-all"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                </svg>
              </a>
              <a
                href="https://x.com/Dilipchendra369"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Veyrai on X (formerly Twitter)"
                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white hover:border-indigo-500/50 hover:bg-indigo-500/10 transition-all"
              >
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
              </a>
              <a
                href="https://www.youtube.com/channel/UCa6Y_7i7XSMeP7noyN-_rDw"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Veyrai on YouTube"
                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white hover:border-indigo-500/50 hover:bg-indigo-500/10 transition-all"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                </svg>
              </a>
              <span
                aria-label="Veyrai on Instagram (Unlinked)"
                aria-disabled="true"
                className="w-8 h-8 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center text-slate-600 cursor-not-allowed select-none opacity-40"
              >
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                </svg>
              </span>
              <span
                aria-label="Veyrai on GitHub (Unlinked)"
                aria-disabled="true"
                className="w-8 h-8 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center text-slate-600 cursor-not-allowed select-none opacity-40"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
                </svg>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Dedicated Organisation Spaces
              </span>
              <span aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" /> Cartesia Sonic-3.6 Voice
              </span>
            </div>
          </div>

          <div className="lg:col-span-9 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-7">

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

          {/* Custom Brand & Business Solutions */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Solutions &amp; Your Brand</div>
            <ul className="space-y-2">
              <li><Link href="/students" className="text-cyan-300 hover:text-white font-medium transition-colors">For Individuals</Link></li>
              <li><Link href="/business" className="text-emerald-300 hover:text-white font-medium transition-colors">For Business</Link></li>
              <li><Link href="/white-label" className="text-amber-300 hover:text-white font-medium transition-colors">Your Own Branded Platform</Link></li>
              <li><Link href="/create-organization" className="text-white hover:text-[#FFE57F] font-medium transition-colors">Create Organization Free</Link></li>
              <li><Link href="/white-label/demo" className="hover:text-white transition-colors">Brand Studio Preview</Link></li>
              <li><Link href="/solutions/education" className="hover:text-white transition-colors">Universities &amp; Colleges</Link></li>
              <li><Link href="/solutions/recruitment" className="hover:text-white transition-colors">Recruitment Teams</Link></li>
              <li><Link href="/partners" className="hover:text-white transition-colors">Resellers &amp; Partners</Link></li>
              <li><Link href="/developers" className="hover:text-white transition-colors">Partner API &amp; Docs</Link></li>
            </ul>
          </div>

          {/* Jobs & Internships Hub */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Jobs &amp; Internships</div>
            <ul className="space-y-2">
              <li><Link href="/jobs" className="text-emerald-400 hover:text-white font-medium transition-colors">Jobs &amp; Internships Hub</Link></li>
              <li><Link href="/jobs/category/fresher-jobs" prefetch={false} className="hover:text-white transition-colors">Fresher Tech Jobs</Link></li>
              <li><Link href="/jobs/category/internships" prefetch={false} className="hover:text-white transition-colors">Student Internships</Link></li>
              <li><Link href="/jobs/category/software-engineering" prefetch={false} className="hover:text-white transition-colors">Software Engineering</Link></li>
              <li><Link href="/jobs/category/remote-jobs" prefetch={false} className="hover:text-white transition-colors">Remote Opportunities</Link></li>
              <li><Link href="/jobs/category/ai-ml-jobs" prefetch={false} className="hover:text-white transition-colors">AI / ML Positions</Link></li>
              <li><Link href="/refer-and-earn" className="text-amber-300 hover:text-white font-medium transition-colors">Refer &amp; Earn Free Mock</Link></li>
            </ul>
          </div>

          {/* Online Compilers & Sandbox */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Online Compilers</div>
            <ul className="space-y-2">
              <li><Link href="/tools" className="text-emerald-400 hover:text-white font-medium transition-colors">Developer Tools Hub</Link></li>
              <li><Link href="/tools/online-java-compiler" className="hover:text-white transition-colors">Java 22 Compiler</Link></li>
              <li><Link href="/tools/online-python-compiler" className="hover:text-white transition-colors">Python 3 Compiler</Link></li>
              <li><Link href="/tools/online-c-compiler" className="hover:text-white transition-colors">C (GCC 13.2) Compiler</Link></li>
              <li><Link href="/tools/online-cpp-compiler" className="hover:text-white transition-colors">C++20 Compiler</Link></li>
              <li><Link href="/tools/online-javascript-compiler" className="hover:text-white transition-colors">JavaScript Runner</Link></li>
              <li><Link href="/coding-interview" className="text-indigo-300 hover:text-white font-medium transition-colors">Coding Interview Hub</Link></li>
            </ul>
          </div>

          {/* Insights & Interview Prep */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Interview Guides</div>
            <ul className="space-y-2">
              <li><Link href="/blog" className="text-indigo-300 hover:text-white font-medium transition-colors">Engineering Blog</Link></li>
              <li><Link href="/blog/java-interview-questions" className="hover:text-white transition-colors">Java Interview Q&amp;A</Link></li>
              <li><Link href="/blog/python-interview-questions" className="hover:text-white transition-colors">Python Interview Q&amp;A</Link></li>
              <li><Link href="/blog/javascript-interview-questions" className="hover:text-white transition-colors">JavaScript Interview Q&amp;A</Link></li>
              <li><Link href="/blog/sql-interview-questions" className="hover:text-white transition-colors">SQL &amp; DB Questions</Link></li>
              <li><Link href="/interview-readiness-checklist" className="text-amber-300 hover:text-white font-medium transition-colors">Readiness Checklist</Link></li>
              <li><Link href="/coding-interview" className="hover:text-white transition-colors">Coding Interviews</Link></li>
            </ul>
          </div>

          {/* Company & Support */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">Company &amp; Trust</div>
            <ul className="space-y-2">
              <li><Link href="/about" className="hover:text-white transition-colors">About Veyrai</Link></li>
              <li><Link href="/book-demo" className="text-indigo-300 hover:text-white font-medium transition-colors">Request Demo</Link></li>
              <li><Link href="/careers" className="hover:text-white transition-colors">Careers &amp; Internships</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors">Pricing Plans</Link></li>
              <li><Link href="/faq" className="hover:text-white transition-colors">FAQ</Link></li>
              <li><Link href="/contact" className="hover:text-white transition-colors">Contact Support</Link></li>
              <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
            </ul>

            {/* Direct Contact Info */}
            <div className="pt-3 border-t border-white/5 space-y-1.5 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3 h-3 text-indigo-400 shrink-0" />
                <span>Hyderabad, Telangana, IN</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Phone className="w-3 h-3 text-indigo-400 shrink-0" />
                <a href="tel:+917075464029" className="hover:text-white transition-colors">+91 70754 64029</a>
              </div>
              <div className="flex items-center gap-1.5">
                <Mail className="w-3 h-3 text-indigo-400 shrink-0" />
                <a href="mailto:founder@veyrai.world" className="hover:text-white transition-colors">founder@veyrai.world</a>
              </div>
            </div>
          </div>
          </div>
        </div>

        {/* Technology Ecosystem Credibility Strip, Startup Programs & Multi-Provider Strip */}
        <div className="my-8 space-y-3">
          <CompactTechnologyTrust showStartupBadge={false} />
          <StartupProgramSupporters variant="horizontal" theme="dark" />
          <AIModelToolbar
            context="footer"
            title="Integrated AI Providers"
            includePlanned={false}
            interactive={false}
            showCaption={false}
          />
        </div>

        <div className="pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <div>© {new Date().getFullYear()} Veyrai (Veyrai Technologies). All rights reserved. Zero fake data policy.</div>
          <div className="flex flex-wrap items-center gap-4">
            <PrivacyPreferencesControl />
            <span>•</span>
            <span>Sub-200ms AI Voice Interviews</span>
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
