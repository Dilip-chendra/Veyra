import React from "react";
import Link from "next/link";
import { CheckCircle2, Clock, CreditCard, Globe, ArrowRight } from "lucide-react";

interface PaymentMethodsVisibilitySectionProps {
  compact?: boolean;
}

/**
 * Customer-facing payment visibility panel matching the production launch policy:
 * - Displays active Domestic Payments (Razorpay · INR · Available)
 * - Displays International Payments visibility (Powered by Dodo Payments, pending activation · Coming soon)
 * - Strictly informational only: collects no international card details, exposes no sandbox checkout buttons,
 *   and grants zero entitlements.
 */
export function PaymentMethodsVisibilitySection({
  compact = false,
}: PaymentMethodsVisibilitySectionProps) {
  return (
    <section
      aria-labelledby="payment-methods-visibility-heading"
      className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#FFE57F]">
            PAYMENT METHODS &amp; GLOBAL BILLING ROADMAP
          </div>
          <h2
            id="payment-methods-visibility-heading"
            className="text-xl sm:text-2xl font-bold text-white tracking-tight"
          >
            Supported Payment Options
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            India INR billing via Razorpay is live today. International multi-currency checkout powered by Dodo Payments is on our product roadmap and visible below pending final merchant activation.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Domestic Payments — Razorpay INR (Available) */}
        <div className="rounded-2xl border border-emerald-500/30 bg-[#06070d] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
                <CreditCard className="w-4 h-4 text-indigo-400" />
                <span>Domestic Payments</span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Available
              </span>
            </div>

            <div className="text-lg sm:text-xl font-bold text-white">
              Razorpay · INR
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Live domestic checkout for individual credit packs (₹100 &amp; ₹300), monthly/annual subscriptions, and Indian institutional INR billing via UPI, NetBanking, and domestic cards.
            </p>
          </div>

          {!compact && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
              <a
                href="#one-time-packs"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
              >
                <span>View INR Plans</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
              <span className="text-[11px] font-mono text-slate-500">
                Instant INR settlement active
              </span>
            </div>
          )}
        </div>

        {/* International Payments — Powered by Dodo Payments, pending activation */}
        <div className="rounded-2xl border border-amber-400/30 bg-[#06070d] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
                <Globe className="w-4 h-4 text-[#FFE57F]" />
                <span>International Payments</span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-amber-400/35 bg-amber-500/15 text-[11px] font-semibold text-amber-200">
                <Clock className="w-3.5 h-3.5" />
                Coming soon
              </span>
            </div>

            <div className="text-lg sm:text-xl font-bold text-white">
              Powered by Dodo Payments, pending activation
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              International billing is being prepared. Contact our team to discuss global and institutional access.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-xl border border-white/10 bg-[#0b0d17] px-3.5 py-2.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  INDIVIDUAL PASSES · ROADMAP
                </div>
                <div className="text-xs font-semibold text-white mt-0.5">
                  USD / EUR / GBP Checkout
                </div>
                <div className="text-[11px] text-amber-200/80 mt-0.5">
                  Pending activation
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0b0d17] px-3.5 py-2.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  INSTITUTIONAL ACCESS
                </div>
                <div className="text-xs font-semibold text-white mt-0.5">
                  Global Cohort Agreements
                </div>
                <div className="text-[11px] text-emerald-300/90 mt-0.5">
                  Available via sales onboarding
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <Link
              href="/book-demo"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-white hover:bg-[#FFE57F] text-[#06070d] text-xs font-bold transition-colors"
            >
              <span>Contact our team</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <span className="text-[11px] font-mono text-slate-500">
              Online international checkout coming soon
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
