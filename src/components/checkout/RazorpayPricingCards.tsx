"use client";

import React from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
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
  amountInPaise?: number; // e.g. 9500 = ₹95
}

export const RazorpayPricingCards: React.FC<{ tiers: PricingTier[] }> = ({ tiers }) => {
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
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
