"use client";

import React from "react";
import Link from "next/link";
import { Lock, Sparkles, ArrowRight, X, Bookmark, Video, FileText } from "lucide-react";

export interface AuthActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionTitle?: string;
  actionDescription?: string;
  returnUrl?: string;
}

export function AuthActionModal({
  isOpen,
  onClose,
  actionTitle = "Your Next Opportunity Starts Here.",
  actionDescription = "Sign in to Veyrai to apply for this opportunity, access exclusive referrals, and take the next step in your career.",
  returnUrl = "/jobs",
}: AuthActionModalProps) {
  if (!isOpen) return null;

  const loginRedirectUrl = `/login?returnUrl=${encodeURIComponent(returnUrl)}`;
  const signupRedirectUrl = `/signup?returnUrl=${encodeURIComponent(returnUrl)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-md rounded-3xl bg-[#0b0e1a] border border-white/10 p-6 sm:p-8 shadow-2xl shadow-black/90 z-10 text-center animate-in fade-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon Badge */}
        <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4">
          <Sparkles className="w-6 h-6 text-amber-400" />
        </div>

        <h3 className="text-xl font-bold text-white tracking-tight">{actionTitle}</h3>
        <p className="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">
          {actionDescription}
        </p>

        {/* Benefits Pill */}
        <div className="my-5 p-3 rounded-xl bg-slate-900/80 border border-white/5 text-left space-y-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Bookmark className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>Apply to verified tech jobs &amp; track your status</span>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Access 100% Free Founder&apos;s Launch Offer referral passes</span>
          </div>
          <div className="flex items-center gap-2">
            <Video className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>Practice sub-200ms voice AI technical interviews</span>
          </div>
        </div>

        {/* CTAs */}
        <div className="flex flex-col gap-2.5">
          <Link
            href={loginRedirectUrl}
            className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2"
          >
            <span>Continue to Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            href={signupRedirectUrl}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white font-semibold text-xs border border-white/10 transition-colors"
          >
            <span>Create Your Free Account</span>
          </Link>
        </div>

        <p className="text-[11px] text-slate-500 mt-4">
          Browsing and exploring jobs and referrals is always 100% free with no login required.
        </p>
      </div>
    </div>
  );
}
