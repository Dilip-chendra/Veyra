"use client";

import React, { useState } from "react";
import Link from "next/link";
import { X, Sparkles, Shield, Check, Loader2, ArrowRight, Zap, Crown } from "lucide-react";
import { RazorpayCheckoutButton } from "@/components/checkout/RazorpayCheckoutButton";

interface InterviewPaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  subtitle?: string;
  isDeviceLimit?: boolean;
}

export function InterviewPaywallModal({
  isOpen,
  onClose,
  onSuccess,
  title,
  subtitle,
  isDeviceLimit = false,
}: InterviewPaywallModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<"starter" | "pro">("pro");
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");

  if (!isOpen) return null;

  const isYearly = interval === "yearly";
  const planPrice = selectedPlan === "pro" ? (isYearly ? 9990 : 999) : (isYearly ? 4990 : 499);
  const planPaise = selectedPlan === "pro" ? (isYearly ? 999000 : 99900) : (isYearly ? 499000 : 49900);
  const planAllowance = selectedPlan === "pro" ? (isYearly ? 300 : 25) : (isYearly ? 96 : 8);

  const displayTitle =
    title ||
    (isDeviceLimit
      ? "You've reached the free-trial limit on this device."
      : "Unlock Unlimited Interview Practice");

  const displaySubtitle =
    subtitle ||
    (isDeviceLimit
      ? "A free trial has already been used on this device. Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial. Choose a plan to continue using Veyrai."
      : "You've completed your 1 free calibration interview. Subscribe to Starter or Pro to continue practicing with realistic AI scrutiny.");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl p-6 md:p-8 text-zinc-100 overflow-hidden">
        {/* Ambient glow */}
        <div className="absolute -top-24 -right-24 w-52 h-52 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-52 h-52 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-zinc-400 hover:text-zinc-200 rounded-lg hover:bg-zinc-800/60 transition cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Badge */}
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-3 border ${
            isDeviceLimit
              ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
              : "bg-indigo-500/10 text-indigo-400 border-indigo-500/20"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isDeviceLimit ? "Device Free-Trial Limit Reached" : "Subscription Access"}</span>
        </div>

        {/* Title & Subtitle */}
        <h2 className="text-xl md:text-2xl font-bold tracking-tight text-white mb-2">
          {displayTitle}
        </h2>
        <p className="text-xs text-zinc-400 mb-5 leading-relaxed">
          {displaySubtitle}
        </p>

        {isDeviceLimit && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs mb-5 leading-relaxed">
            <span className="font-semibold">Notice:</span> A free trial has already been used on this device. Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial. <span className="text-white font-bold underline">Choose a plan to continue using Veyrai.</span>
          </div>
        )}

        {/* Interval Selector */}
        <div className="flex items-center justify-center mb-5">
          <div className="inline-flex p-1 rounded-xl bg-zinc-900 border border-zinc-800 text-xs">
            <button
              type="button"
              onClick={() => setInterval("monthly")}
              className={`px-4 py-1.5 rounded-lg font-semibold transition ${
                interval === "monthly" ? "bg-indigo-600 text-white shadow" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval("yearly")}
              className={`px-4 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 ${
                interval === "yearly" ? "bg-indigo-600 text-white shadow" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span>Annual</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                2 Mo Free
              </span>
            </button>
          </div>
        </div>

        {/* Plan Cards Selector */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {/* Starter Plan Option */}
          <div
            onClick={() => setSelectedPlan("starter")}
            className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${
              selectedPlan === "starter"
                ? "bg-indigo-950/40 border-indigo-500 ring-1 ring-indigo-500/30"
                : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Starter</span>
                <Zap className="w-3.5 h-3.5 text-indigo-400" />
              </div>
              <div className="mt-1">
                <span className="text-lg font-extrabold text-white font-mono">
                  ₹{isYearly ? "4,990" : "499"}
                </span>
                <span className="text-[11px] text-zinc-400"> {isYearly ? "/yr" : "/mo"}</span>
              </div>
            </div>
            <p className="text-[11px] text-indigo-300 font-medium mt-2">
              {isYearly ? "96 interviews / yr" : "8 interviews / mo"}
            </p>
          </div>

          {/* Pro Plan Option (Recommended) */}
          <div
            onClick={() => setSelectedPlan("pro")}
            className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between relative ${
              selectedPlan === "pro"
                ? "bg-indigo-950/40 border-indigo-500 ring-1 ring-indigo-500/30 shadow-lg"
                : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
            }`}
          >
            <div className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-indigo-600 text-white">
              Recommended
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Pro Plan</span>
                <Crown className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="mt-1">
                <span className="text-lg font-extrabold text-white font-mono">
                  ₹{isYearly ? "9,990" : "999"}
                </span>
                <span className="text-[11px] text-zinc-400"> {isYearly ? "/yr" : "/mo"}</span>
              </div>
            </div>
            <p className="text-[11px] text-amber-300 font-medium mt-2">
              {isYearly ? "300 interviews / yr" : "25 interviews / mo"}
            </p>
          </div>
        </div>

        {/* Selected Plan Details */}
        <div className="space-y-2 text-xs text-zinc-300 mb-6 bg-zinc-900/40 p-3.5 rounded-xl border border-zinc-850">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Includes up to <strong className="text-white">{planAllowance} Full-Length Adaptive Interviews</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Technical, Live Coding, System Design, Behavioral & Defense modes</span>
          </div>
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Full diagnostic scorecards, gap analysis & replay reviews</span>
          </div>
        </div>

        {/* Checkout Button */}
        <RazorpayCheckoutButton
          amount={planPaise}
          planId={selectedPlan}
          interval={interval}
          planName={`${selectedPlan.toUpperCase()} Plan`}
          buttonText={`Subscribe & Unlock (${selectedPlan === "pro" ? "Pro" : "Starter"} — ₹${planPrice.toLocaleString()})`}
          onSuccess={onSuccess}
        />

        <div className="mt-4 flex items-center justify-between text-[11px] text-zinc-500">
          <div className="flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-zinc-400" />
            <span>Secured by Razorpay • UPI & Cards</span>
          </div>
          <Link href="/pricing" onClick={onClose} className="text-indigo-400 hover:text-indigo-300 underline">
            View all plans & Premium tier
          </Link>
        </div>
      </div>
    </div>
  );
}
