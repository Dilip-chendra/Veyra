"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ArrowRight, Sparkles, Zap, Shield, Crown } from "lucide-react";
import { RazorpayCheckoutButton } from "./RazorpayCheckoutButton";

export interface SubscriptionTier {
  id: "free" | "starter" | "pro" | "premium";
  name: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  monthlyPaise: number;
  annualPaise: number;
  interviewAllowance: {
    monthly: number;
    annual: number;
  };
  description: string;
  features: string[];
  cta: string;
  href?: string;
  popular?: boolean;
}

const DEFAULT_TIERS: SubscriptionTier[] = [
  {
    id: "free",
    name: "Free Trial",
    monthlyPriceInr: 0,
    annualPriceInr: 0,
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    monthlyPaise: 0,
    annualPaise: 0,
    interviewAllowance: {
      monthly: 1,
      annual: 1,
    },
    description: "Full platform experience for any new candidate. No credit card required.",
    features: [
      "1 Full-Length Adaptive AI Interview (Lifetime Entitlement)",
      "All Modes: Technical, Live Coding, System Design, Behavioral",
      "Elena Rostova & Marcus Vance photorealistic personas",
      "Resume & GitHub repository grounded questions",
      "Interactive Monaco editor with live execution in 8 languages",
      "Real-time low-latency voice synthesis & dialogue turns",
      "Complete diagnostic scorecard & gap remediation rubric",
      "Zero feature handicaps • 100% platform access",
    ],
    cta: "Start Free Interview",
    href: "/signup",
    popular: false,
  },
  {
    id: "starter",
    name: "Starter",
    monthlyPriceInr: 499,
    annualPriceInr: 4990,
    monthlyPriceUsd: 9,
    annualPriceUsd: 90,
    monthlyPaise: 49900,
    annualPaise: 499000,
    interviewAllowance: {
      monthly: 8,
      annual: 96,
    },
    description: "Consistent practice for candidates targeting upcoming technical screens.",
    features: [
      "Up to 8 Full-Length Adaptive AI Interviews per month",
      "All Interview Modes: Technical, Coding, System Design, Behavioral",
      "Deep Resume & GitHub architecture defense probing",
      "Monaco editor with sandboxed execution in 8 languages",
      "Rubric diagnostic scorecards & gap remediation roadmap",
      "Interview turn history & replay review",
      "Standard LLM & low-latency voice AI pipeline",
    ],
    cta: "Subscribe to Starter",
    popular: false,
  },
  {
    id: "pro",
    name: "Pro",
    monthlyPriceInr: 999,
    annualPriceInr: 9990,
    monthlyPriceUsd: 19,
    annualPriceUsd: 190,
    monthlyPaise: 99900,
    annualPaise: 999000,
    interviewAllowance: {
      monthly: 25,
      annual: 300,
    },
    description: "Comprehensive preparation for active multi-round hiring loops.",
    features: [
      "Up to 25 Full-Length Adaptive AI Interviews per month",
      "All Interview Modes + System Design & Project Defense",
      "Executive interviewer personas (Elena Rostova & Marcus Vance)",
      "Interactive whiteboard architecture diagramming",
      "Candidate Intelligence memory & skill trajectory tracking",
      "Targeted micro-drills & answer repair feedback loops",
      "Priority inference compute with lowest latency voice turns",
      "Exportable comprehensive diagnostic PDF reports",
    ],
    cta: "Upgrade to Pro",
    popular: true,
  },
  {
    id: "premium",
    name: "Premium",
    monthlyPriceInr: 1999,
    annualPriceInr: 19990,
    monthlyPriceUsd: 39,
    annualPriceUsd: 390,
    monthlyPaise: 199900,
    annualPaise: 1999000,
    interviewAllowance: {
      monthly: 60,
      annual: 720,
    },
    description: "Maximum scrutiny for staff-level engineers, career shifts, and team leads.",
    features: [
      "Up to 60 Full-Length Adaptive AI Interviews per month",
      "Full multi-round interview simulations (Panel, Stress, Case)",
      "Custom company interview rubrics (Google, Meta, Amazon style)",
      "Unlimited behavioral STAR & system architecture drills",
      "Automated job description gap analysis for every target job",
      "Dedicated high-speed voice and LLM streaming bandwidth",
      "Full career intelligence graph & weakness resolution tracking",
      "Direct priority technical support & feature access",
    ],
    cta: "Choose Premium",
    popular: false,
  },
];

export const RazorpayPricingCards: React.FC = () => {
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");

  return (
    <div className="space-y-10 w-full">
      {/* One-time credits reminder banner */}
      <div className="max-w-2xl mx-auto p-3.5 rounded-2xl bg-indigo-950/40 border border-indigo-800/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">Prefer one-time interview credits with zero recurring fees?</p>
            <p className="text-[11px] text-slate-400">Single Interview (₹100) and Interview Pack (₹300) never expire.</p>
          </div>
        </div>
        <a
          href="#one-time-packs"
          className="shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow cursor-pointer"
        >
          View One-Time Packs
        </a>
      </div>

      {/* Interval Toggle */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <div className="inline-flex items-center p-1.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-inner">
          <button
            type="button"
            onClick={() => setInterval("monthly")}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              interval === "monthly"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Monthly Billing
          </button>
          <button
            type="button"
            onClick={() => setInterval("yearly")}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              interval === "yearly"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <span>Annual Billing</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              2 Months Free
            </span>
          </button>
        </div>
      </div>

      {/* Pricing Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {DEFAULT_TIERS.map((tier) => {
          const isYearly = interval === "yearly";
          const priceInr = isYearly ? tier.annualPriceInr : tier.monthlyPriceInr;
          const priceUsd = isYearly ? tier.annualPriceUsd : tier.monthlyPriceUsd;
          const allowance = isYearly ? tier.interviewAllowance.annual : tier.interviewAllowance.monthly;
          const amountPaise = isYearly ? tier.annualPaise : tier.monthlyPaise;

          return (
            <div
              key={tier.id}
              className={`rounded-3xl p-6 flex flex-col justify-between space-y-6 transition-all relative ${
                tier.popular
                  ? "bg-slate-900 border-2 border-indigo-500 shadow-2xl shadow-indigo-500/10 ring-1 ring-indigo-500/40"
                  : "bg-slate-900/60 border border-slate-800 hover:border-slate-700"
              }`}
            >
              {tier.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-indigo-600 rounded-full text-[10px] font-bold uppercase tracking-wider text-white shadow">
                  Most Popular
                </div>
              )}

              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-white">{tier.name}</h3>
                    {tier.id === "pro" && <Crown className="w-4 h-4 text-amber-400" />}
                    {tier.id === "premium" && <Zap className="w-4 h-4 text-indigo-400" />}
                    {tier.id === "free" && <Shield className="w-4 h-4 text-emerald-400" />}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed min-h-[36px]">
                    {tier.description}
                  </p>
                </div>

                {/* Price Display */}
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-white font-mono">
                      {tier.id === "free" ? "₹0" : `₹${priceInr.toLocaleString()}`}
                    </span>
                    <span className="text-xs text-slate-400">
                      {tier.id === "free" ? "/ lifetime" : isYearly ? "/ year" : "/ month"}
                    </span>
                  </div>
                  {tier.id !== "free" && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Approx. ${priceUsd} USD {isYearly ? "/ year" : "/ mo"}
                    </p>
                  )}
                  {/* Allowance pill */}
                  <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-950/60 border border-indigo-800/50 text-[11px] font-semibold text-indigo-300">
                    <Sparkles className="w-3 h-3 text-indigo-400" />
                    <span>
                      {tier.id === "free"
                        ? "1 Lifetime Full Interview"
                        : `${allowance} Interviews ${isYearly ? "per year" : "per month"}`}
                    </span>
                  </div>
                </div>

                {/* Feature List */}
                <ul className="space-y-2 pt-4 border-t border-slate-800 text-xs text-slate-300">
                  {tier.features.map((feature, fIdx) => {
                    let displayFeature = feature;
                    if (tier.id !== "free" && fIdx === 0) {
                      displayFeature = isYearly
                        ? `Up to ${allowance} Full-Length Adaptive AI Interviews per year (${tier.interviewAllowance.monthly} / month)`
                        : `Up to ${allowance} Full-Length Adaptive AI Interviews per month`;
                    }

                    return (
                      <li key={fIdx} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="leading-tight">{displayFeature}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Action Button */}
              {tier.id === "free" ? (
                <Link
                  href={tier.href || "/signup"}
                  className="w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-750 text-slate-200 transition-all cursor-pointer"
                >
                  <span>{tier.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <div className="space-y-2">
                  <RazorpayCheckoutButton
                    amount={amountPaise}
                    planId={tier.id}
                    interval={interval}
                    planName={`${tier.name} Plan`}
                    buttonText={`${tier.cta} (₹${priceInr.toLocaleString()})`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Enterprise callout card */}
      <div className="p-8 rounded-3xl bg-slate-900/40 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-1 text-center md:text-left">
          <h4 className="text-base font-bold text-white">Need Custom Team or Enterprise Interview Screening?</h4>
          <p className="text-xs text-slate-400 max-w-2xl">
            Custom competency rubrics, multi-tenant recruiter stealth listening, dedicated provider isolation (OpenAI, Claude, Gemini), and custom volume candidate screening pipelines.
          </p>
        </div>
        <Link
          href="/contact"
          className="shrink-0 px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all border border-slate-700"
        >
          Contact Enterprise Sales
        </Link>
      </div>
    </div>
  );
};
