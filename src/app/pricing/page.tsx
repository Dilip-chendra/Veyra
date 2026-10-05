import React from "react";
import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { RazorpayPricingCards } from "@/components/checkout/RazorpayPricingCards";

export const metadata: Metadata = {
  title: "Pricing Plans — Veyra AI Human Interviewer",
  description:
    "Explore Veyra AI pricing: start with our free plan for realistic AI voice practice, or upgrade to Professional and Enterprise for unlimited interviews and custom rubrics.",
  alternates: {
    canonical: "https://veyrai.world/pricing",
  },
  openGraph: {
    title: "Pricing Plans — Veyra AI Human Interviewer",
    description:
      "Explore Veyra AI pricing: start with our free plan for realistic AI voice practice, or upgrade to Professional and Enterprise for unlimited interviews and custom rubrics.",
    url: "https://veyrai.world/pricing",
    type: "website",
  },
};

export default function PricingPage() {
  const tiers = [
    {
      name: "Free Trial",
      price: "₹0",
      description: "Every new account receives 3 lifetime full-length AI interviews.",
      features: [
        "3 Full AI Human Interviews (Lifetime)",
        "Elena Rostova & Marcus Vance interviewer personas",
        "Real-time voice turn-taking and speech synthesis",
        "Evidence-backed scorecard reports",
        "Live coding sandbox with code execution",
      ],
      cta: "Get 3 Free Interviews",
      href: "/signup",
      popular: false,
    },
    {
      name: "Single Session Pass",
      price: "₹95",
      period: "/ interview",
      amountInPaise: 9500,
      description: "Pay-as-you-go. Unlock 1 additional full-length session whenever you need.",
      features: [
        "1 Full-Length Adaptive AI Interview (up to 45 mins)",
        "All Modes: Technical, Live Coding, System Design, Behavioral",
        "Personalized questions anchored in Resume & GitHub projects",
        "Interactive whiteboard & Piston code execution",
        "Full diagnostic scorecard with gap remediation",
        "No recurring subscription • Lifetime credit until consumed",
      ],
      cta: "Unlock Interview (₹95)",
      href: "/interviews/new",
      popular: true,
    },
    {
      name: "Enterprise & Teams",
      price: "Custom",
      description: "For hiring organizations seeking evidence-backed candidate screening.",
      features: [
        "Custom competency rubrics & job requisition builder",
        "Multi-candidate pipeline evaluation & comparison",
        "Live stealth recruiter join & AI human handoff",
        "Multi-tenant isolation with audit logs",
        "Dedicated provider configuration (Gemini, Claude, OpenAI)",
      ],
      cta: "Contact Sales",
      href: "/contact",
      popular: false,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen">
      <div className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-12">
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          <span>Transparent Pricing</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
          Invest in Realistic Interview Scrutiny
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          No fake scores or superficial question banks. Practice across from an autonomous human interviewer that probes depth and remembers claims.
        </p>
      </div>

        <RazorpayPricingCards tiers={tiers} />
      </div>
      <Footer />
    </div>
  );
}
