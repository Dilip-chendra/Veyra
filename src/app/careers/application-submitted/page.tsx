"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Check,
  ArrowRight,
  ShieldCheck,
  Video,
  LayoutDashboard,
  Compass,
  AlertTriangle,
  Share2,
  Mail,
} from "lucide-react";

function ApplicationSuccessContent() {
  const searchParams = useSearchParams();
  const applicationId = searchParams.get("id") || "VAI-2026-SUBMITTED";
  const verified = searchParams.get("verified") || "PENDING";
  const count = searchParams.get("count") || "0";
  const method = searchParams.get("method") || "";
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(applicationId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-8">
        {/* Status Icon & Header */}
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center shadow-lg shadow-emerald-500/10">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Application received.
            </h1>
            <p className="text-base sm:text-lg text-slate-300">
              Thank you for applying to Veyrai.
            </p>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
              Your product investigation has been submitted successfully to the engineering review queue.
            </p>
          </div>
        </div>

        {/* Application Reference ID Box */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-white/10 backdrop-blur-sm space-y-4 text-center">
          <span className="text-[11px] font-mono uppercase tracking-widest text-slate-500 font-bold">
            Application Reference ID
          </span>

          <div className="flex items-center justify-center gap-3">
            <span className="text-xl sm:text-2xl font-mono font-bold text-indigo-300 tracking-wider">
              {applicationId}
            </span>
            <button
              onClick={handleCopy}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all border border-white/5"
              title="Copy ID"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="pt-2 flex items-center justify-center gap-2 text-xs">
            {verified === "VERIFIED" ? (
              method === "AI_INTERVIEW_AND_SOCIAL_PROOF" || (method !== "SOCIAL_MEDIA_PROOF" && parseInt(count) > 0) ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified via Social Proof &amp; AI Interview ({count} Completed)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verified via Profile &amp; Social Media Advocacy (Interview Exempted)</span>
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Verification Status: Pending Completion of Profile or Social Proof</span>
              </span>
            )}
          </div>
        </div>

        {/* Verified Confirmation Banner */}
        {verified === "VERIFIED" && (
          <div className="p-6 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 backdrop-blur-sm space-y-3">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Share2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Application Verified &amp; Routed to Review</h3>
                <p className="text-xs sm:text-sm text-emerald-200/90 leading-relaxed">
                  Your candidate profile and social media post proof have been verified. An AI interview is optional and not required for admission to our engineering review queue. If you want free mock interview practice, you can still take an interview anytime! Your candidacy is now in active engineering review for the <strong>₹30,000/month fixed stipend</strong> role.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Action Required Alert Box if neither interview nor social proof completed */}
        {verified !== "VERIFIED" && (
          <div className="p-6 sm:p-7 rounded-2xl bg-amber-950/30 border border-amber-500/30 backdrop-blur-sm space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Action Required: Complete Your Verification</h3>
                <p className="text-xs sm:text-sm text-amber-200/90 leading-relaxed">
                  Your application form has been logged, but our system detected <strong className="text-white">0 completed interviews</strong> and no attached social media proof for your email.
                  To complete your candidacy and qualify for shortlisting for the <strong className="text-white">₹30,000/month stipend</strong> role, please complete either of the two pathways below:
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-4 rounded-xl bg-slate-900/80 border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-white font-semibold text-xs font-mono uppercase">
                  <Video className="w-4 h-4 text-indigo-400" />
                  <span>Pathway 1: AI Interview (Optional)</span>
                </div>
                <p className="text-xs text-slate-300">
                  Take 1 free 10-minute AI interview on Veyrai using your application email.
                </p>
                <Link
                  href="/interviews/new?role=Agentic+AI+Engineer+Intern"
                  className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/20"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Start 10-Min Free Interview &rarr;</span>
                </Link>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/80 border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-white font-semibold text-xs font-mono uppercase">
                  <Share2 className="w-4 h-4 text-emerald-400" />
                  <span>Pathway 2: Social Media Post</span>
                </div>
                <p className="text-xs text-slate-300">
                  Post about Veyrai (https://veyrai.world) on LinkedIn or X and email the post link &amp; proof screenshot to us:
                </p>
                <a
                  href={`mailto:founder@veyrai.world,dilip.madagari@gmail.com?subject=Internship%20Social%20Media%20Proof%20-%20${applicationId}&body=Hello%20Veyrai%20Team%2C%0A%0AHere%20is%20my%20social%20media%20proof%20for%20Application%20Reference%20ID%3A%20${applicationId}%0A%0APost%20URL%3A%20%0A%0APlease%20find%20attached%20my%20proof%20screenshot.%0A%0AThank%20you!`}
                  className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-all shadow-md shadow-emerald-600/20"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email Social Proof Link &rarr;</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* What Happens Next */}
        <div className="p-6 sm:p-8 rounded-2xl bg-slate-950/60 border border-white/5 space-y-5">
          <h2 className="text-base font-semibold text-white">What Happens Next</h2>

          <div className="space-y-4 text-xs sm:text-sm text-slate-300">
            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600/20 text-indigo-300 flex items-center justify-center font-mono font-semibold text-xs shrink-0 mt-0.5">
                1
              </span>
              <div>
                <strong className="text-white">Investigation Review:</strong> Our engineering team reviews your defect log, root-cause observations, and technical proposals.
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600/20 text-indigo-300 flex items-center justify-center font-mono font-semibold text-xs shrink-0 mt-0.5">
                2
              </span>
              <div>
                <strong className="text-white">Profile &amp; Proof Verification:</strong> We confirm your candidate profile registration, social media advocacy post, and any optional completed interview sessions.
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600/20 text-indigo-300 flex items-center justify-center font-mono font-semibold text-xs shrink-0 mt-0.5">
                3
              </span>
              <div>
                <strong className="text-white">Technical Discussion:</strong> Shortlisted candidates will be contacted via email for an in-depth discussion on agentic workflows and product findings.
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm transition-all shadow-md"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Go to Dashboard</span>
          </Link>

          <Link
            href="/interviews/new"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 font-semibold text-xs sm:text-sm transition-all"
          >
            <Video className="w-4 h-4" />
            <span>Practice Another Interview</span>
          </Link>

          <Link
            href="/careers"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 font-semibold text-xs sm:text-sm transition-all"
          >
            <Compass className="w-4 h-4" />
            <span>Back to Careers</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ApplicationSubmittedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#06070d] flex items-center justify-center text-slate-400 font-mono text-sm">
          Loading submission details...
        </div>
      }
    >
      <ApplicationSuccessContent />
    </Suspense>
  );
}
