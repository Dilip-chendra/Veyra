import React from "react";
import type { Metadata } from "next";
import { Sparkles, HelpCircle, Zap } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { RazorpayPricingCards } from "@/components/checkout/RazorpayPricingCards";
import { OneTimeInterviewCards } from "@/components/checkout/OneTimeInterviewCards";
import { FoundingAccessBanner } from "@/components/promotions/FoundingAccessBanner";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";
import { PaymentMethodsVisibilitySection } from "@/components/checkout/PaymentMethodsVisibilitySection";
import { GlobalMonetisationPreviewSection } from "@/components/checkout/GlobalMonetisationPreviewSection";
import { resolveFeatureControls } from "@/lib/config/featureControls";
import { JsonLd } from "@/components/seo/JsonLd";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: {
    absolute: "Veyrai Pricing — Free AI Mock Interview & Plans",
  },
  description:
    "Veyrai pricing: start with 1 free lifetime full-length AI mock interview, or select an affordable subscription or credit pack for interview practice.",
  alternates: {
    canonical: "https://veyrai.world/pricing",
  },
  openGraph: {
    title: "Veyrai Pricing — Free AI Mock Interview & Plans",
    description:
      "Veyrai pricing: start with 1 free lifetime full-length AI mock interview, or select an affordable subscription or credit pack for interview practice.",
    url: "https://veyrai.world/pricing",
    type: "website",
  },
};

const PRICING_FAQS = [
  {
    q: "How does the free lifetime interview work?",
    a: "Every new candidate receives exactly 1 full-length, unconstrained adaptive interview with full diagnostic scoring, code sandbox execution, and actionable gap analysis upon registration. No credit card is required to claim it.",
  },
  {
    q: "What happens when my subscription period renews?",
    a: "Subscription plans renew on a monthly or annual cadence. Your interview allowance refreshes automatically at the beginning of each billing cycle (e.g. 8 interviews for Starter, 25 for Pro, and 60 for Premium).",
  },
  {
    q: "Can I cancel or upgrade my subscription?",
    a: "Yes. You can upgrade, downgrade, or cancel anytime from your account settings. If you cancel, your account retains full access to your remaining interviews until the current billing period concludes.",
  },
  {
    q: "Are all interview modes included in every subscription?",
    a: "Yes. All paid tiers include technical screening, live coding with multi-language execution, system design architecture with whiteboarding, behavioral STAR sessions, and resume defense probing.",
  },
  {
    q: "Can I buy one-time interview credits instead of a subscription?",
    a: "Yes! If you only need targeted practice for an upcoming interview loop, you can purchase our Single Interview (₹100 for 1 credit) or our Interview Pack (₹300 for 4 credits at ₹75/interview). One-time credits never expire and incur zero recurring charges.",
  },
  {
    q: "Which payment methods are supported?",
    a: "We support all major payment methods via Razorpay, including UPI, NetBanking, Credit Cards, Debit Cards, and international cards.",
  },
];

export default function PricingPage() {
  const featureControls = resolveFeatureControls();
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PRICING_FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Pricing Plans",
        item: "https://veyrai.world/pricing",
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen">
      <JsonLd data={[faqSchema, breadcrumbsSchema]} />
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-16">
        {/* Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>Transparent Pricing & Plans</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            Invest in Continuous Interview Readiness
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Begin with 1 free lifetime full-length adaptive interview featuring 100% platform access. Subscribe to a recurring plan or purchase one-time credit packs for rigorous practice across all technical rounds.
          </p>
        </div>

        {/* Quick Plan Navigation Pills */}
        <div className="flex items-center justify-center">
          <div className="inline-flex items-center p-1.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-inner">
            <a
              href="#one-time-packs"
              className="px-4 sm:px-5 py-2 rounded-xl text-xs font-bold transition-all bg-indigo-600 text-white shadow-md shadow-indigo-600/30 flex items-center gap-2"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>One-Time Packs (₹100 & ₹300)</span>
            </a>
            <a
              href="#subscription-plans"
              className="px-4 sm:px-5 py-2 rounded-xl text-xs font-bold transition-all text-slate-400 hover:text-slate-200 flex items-center gap-2"
            >
              <span>Subscription Plans</span>
            </a>
          </div>
        </div>

        {/* VEYRAI FOUNDING ACCESS — 8 MONTHS FREE */}
        <FoundingAccessBanner />

        {/* TOP: Dedicated One-Time Interview Packs Section (Featured at top beside/with all plans) */}
        <div id="one-time-packs" className="scroll-mt-28">
          <OneTimeInterviewCards />
        </div>

        {/* Subscription Plans Section */}
        <div id="subscription-plans" className="pt-12 border-t border-slate-800/80 scroll-mt-28 space-y-8">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>Continuous Preparation • Monthly & Annual Cadence</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Recurring Subscription Plans
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Targeting extensive multi-round hiring loops? Choose an ongoing subscription with monthly refreshable interview credits.
            </p>
          </div>
          <RazorpayPricingCards />
        </div>

        {/* Domestic (Razorpay INR) & International (Dodo Payments Coming Soon) Payment Visibility */}
        <PaymentMethodsVisibilitySection />

        {/* Phase 5: Global Monetisation Preview — ONLY rendered in staging / authorized preview builds */}
        {featureControls.unapprovedInternationalPricing && <GlobalMonetisationPreviewSection />}

        {/* Business, Institutional & Custom Brand Enquiries */}
        <div className="border-t border-b border-white/10 py-10 px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-300">
              BUSINESS &amp; CUSTOM BRAND PACKAGES
            </div>
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
              Need Cohort Screening or{" "}
              <span className="font-serif italic font-normal text-[#FFE57F]">
                Your Own Branded Portal?
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Veyrai serves engineering colleges, training institutes, and hiring teams with custom cohort volume and branded platform deployments—without touching individual student pricing above.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="/white-label/demo"
              className="px-5 py-3 rounded-xl text-xs font-mono uppercase tracking-wider text-amber-200 border border-amber-400/30 hover:bg-amber-400/10 transition-colors"
            >
              Open Brand Studio
            </a>
            <a
              href="/book-demo"
              className="px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider text-[#06070d] bg-white hover:bg-[#FFE57F] transition-colors"
            >
              Book Session
            </a>
          </div>
        </div>

        {/* Technology & Startup Support Ecosystem */}
        <StartupProgramSupporters variant="horizontal" theme="dark" />

        {/* Pricing FAQ Section */}
        <div className="max-w-4xl mx-auto pt-8 border-t border-slate-800/80 space-y-8 w-full">
          <div className="text-center space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center justify-center gap-2">
              <HelpCircle className="w-5 h-5 text-indigo-400" />
              <span>Frequently Asked Questions</span>
            </h2>
            <p className="text-xs text-slate-400">Clear policies on allowances, renewals, and cancellations.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PRICING_FAQS.map((faq, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl bg-slate-900/50 border border-slate-800 space-y-1.5"
              >
                <h3 className="text-xs font-bold text-white">{faq.q}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
