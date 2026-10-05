"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ArrowRight, Sparkles, CreditCard, Shield, Zap } from "lucide-react";
import { RazorpayCheckoutButton } from "./RazorpayCheckoutButton";

export interface PricingTier {
  name: string;
  price: string;
  period?: string;
  description: string;
  features: string[];
  cta: string;
  href: string;
  popular?: boolean;
  amountInPaise?: number; // e.g. 249900 = ₹2,499
}

export const RazorpayPricingCards: React.FC<{ tiers: PricingTier[] }> = ({ tiers }) => {
  const [testAmount, setTestAmount] = useState<number>(100); // 100 paise = ₹1.00 minimum
  const [lastPayment, setLastPayment] = useState<{
    order_id: string;
    payment_id: string;
  } | null>(null);

  return (
    <div className="space-y-12">
      {/* Pricing Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {tiers.map((t, idx) => (
          <div
            key={idx}
            className={`rounded-3xl p-8 flex flex-col justify-between space-y-6 transition-all ${
              t.popular
                ? "bg-slate-900 border-2 border-indigo-500 shadow-2xl shadow-indigo-500/10 ring-1 ring-indigo-500/40 relative"
                : "bg-slate-900/60 border border-slate-800"
            }`}
          >
            {t.popular && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-indigo-600 rounded-full text-[10px] font-bold uppercase tracking-wider text-white shadow">
                Most Popular
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-white">{t.name}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{t.description}</p>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-white font-mono">{t.price}</span>
                {t.period && <span className="text-xs text-slate-400">{t.period}</span>}
              </div>

              <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-xs text-slate-300">
                {t.features.map((f, fIdx) => (
                  <li key={fIdx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Action button */}
            {t.price === "₹0" || t.name.includes("Free") || t.price === "Custom" ? (
              <Link
                href={t.href}
                className="w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all"
              >
                <span>{t.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <div className="space-y-2">
                <RazorpayCheckoutButton
                  amount={t.amountInPaise || 9500}
                  planName={t.name}
                  buttonText={t.cta || `Unlock via Razorpay (${t.price})`}
                  onSuccess={(data) => setLastPayment(data)}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Razorpay Test & Sandbox Payment Panel */}
      <div className="p-8 rounded-3xl bg-slate-900/80 border border-indigo-500/30 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
              <CreditCard className="w-3.5 h-3.5" />
              <span>Razorpay Standard Web Checkout</span>
            </div>
            <h2 className="text-xl font-bold text-white">Interactive Payment Checkout Test</h2>
            <p className="text-xs text-slate-400">
              Test end-to-end order generation, checkout modal popup, and HMAC-SHA256 signature verification with test credentials.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Amount (paise):</span>
            <input
              type="number"
              min={100}
              step={100}
              value={testAmount}
              onChange={(e) => setTestAmount(Math.max(100, Number(e.target.value) || 100))}
              className="w-24 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white font-mono"
            />
            <span className="text-xs font-mono text-emerald-400">
              = ₹{(testAmount / 100).toFixed(2)}
            </span>
          </div>
        </div>

        <div className="max-w-md">
          <RazorpayCheckoutButton
            amount={testAmount}
            planName="Test Checkout"
            buttonText={`Pay ₹${(testAmount / 100).toFixed(2)} Test Order`}
            onSuccess={(data) => setLastPayment(data)}
          />
        </div>

        {lastPayment && (
          <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-800/60 text-xs text-emerald-200 space-y-1">
            <div className="font-bold flex items-center gap-2 text-emerald-400">
              <Shield className="w-4 h-4" />
              <span>Payment Verified Successfully by Backend!</span>
            </div>
            <p className="font-mono text-slate-300">
              Order ID: <span className="text-white">{lastPayment.order_id}</span>
            </p>
            <p className="font-mono text-slate-300">
              Payment ID: <span className="text-white">{lastPayment.payment_id}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
