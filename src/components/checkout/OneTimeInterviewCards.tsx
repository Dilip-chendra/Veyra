"use client";

import React from "react";
import { Sparkles, Check, Zap, Layers, ShieldCheck } from "lucide-react";
import { RazorpayCheckoutButton } from "./RazorpayCheckoutButton";

export const OneTimeInterviewCards: React.FC = () => {
  return (
    <div className="space-y-6 w-full pt-4">
      {/* Header */}
      <div className="text-center space-y-2 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-950/80 border border-indigo-800/60 text-xs font-semibold text-indigo-300">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>Pay As You Go • No Recurring Subscription</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          One-Time Interview Packs
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
          Need focused practice without a recurring commitment? Buy one-time interview credits that never expire, with full access to code sandboxes, system design whiteboards, and diagnostic scorecards.
        </p>
      </div>

      {/* 2-Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
        {/* Card 1: Single Interview */}
        <div className="rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-6 bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-all relative">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Single Interview</h3>
                <p className="text-xs text-slate-400 mt-0.5">Quick calibration before your screen</p>
              </div>
              <div className="p-2 rounded-xl bg-indigo-950/60 border border-indigo-800/40 text-indigo-400">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>

            {/* Price */}
            <div className="pt-2 border-t border-slate-800/80">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-extrabold text-white font-mono">
                  ₹100
                </span>
                <span className="text-xs text-slate-400">/ one-time payment</span>
              </div>
              <p className="text-[11px] text-indigo-300 font-medium mt-1">
                1 full interview credit • No subscription • Never expires
              </p>
            </div>

            {/* Features */}
            <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-xs text-slate-300">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span><strong>1 Full-Length Adaptive AI Interview</strong> (Lifetime Credit)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>All Modes: Technical, Live Coding, System Design & Behavioral</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Live code sandbox execution in 8 programming languages</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Comprehensive instant diagnostic scorecard & gap analysis</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Zero recurring fees • One-time checkout</span>
              </li>
            </ul>
          </div>

          <div className="pt-2">
            <RazorpayCheckoutButton
              amount={10000}
              productId="single"
              planName="Single Interview"
              buttonText="Buy 1 Interview (₹100)"
            />
          </div>
        </div>

        {/* Card 2: Interview Pack */}
        <div className="rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-6 bg-slate-900 border-2 border-indigo-500 shadow-2xl shadow-indigo-500/10 ring-1 ring-indigo-500/40 relative">
          {/* Best Value Badge */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-gradient-to-r from-indigo-600 to-violet-600 rounded-full text-[10px] font-bold uppercase tracking-wider text-white shadow-lg flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Best Value • Save ₹100</span>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>Interview Pack</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    ₹75 / interview
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Comprehensive multi-round prep loop</p>
              </div>
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                <Layers className="w-4 h-4" />
              </div>
            </div>

            {/* Price */}
            <div className="pt-2 border-t border-slate-800/80">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-extrabold text-white font-mono">
                  ₹300
                </span>
                <span className="text-xs text-slate-400">/ one-time payment</span>
                <span className="text-xs text-slate-500 line-through ml-1">₹400</span>
              </div>
              <p className="text-[11px] text-emerald-300 font-medium mt-1">
                4 interview credits (₹75 each) • Save ₹100 • Never expires
              </p>
            </div>

            {/* Features */}
            <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-xs text-slate-300">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span><strong>4 Full-Length Adaptive AI Interviews</strong> (₹75/interview)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Practice across multiple rounds: Coding, System Design & Behavioral</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Interactive Monaco code editor & whiteboard architecture diagramming</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Candidate Intelligence trajectory & gap resolution tracking</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>100% flexible • Use credits whenever you need • No expiration</span>
              </li>
            </ul>
          </div>

          <div className="pt-2">
            <RazorpayCheckoutButton
              amount={30000}
              productId="pack"
              planName="Interview Pack (4 Interviews)"
              buttonText="Buy 4 Interviews (₹300)"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-slate-400 pt-2">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        <span>One-time payments are protected by Razorpay. Zero hidden recurring fees. Credits never expire.</span>
      </div>
    </div>
  );
};
