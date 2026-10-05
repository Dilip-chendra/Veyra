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
      name: "Free Tier",
      price: "$0",
      description: "For engineers seeking authentic baseline interview preparation.",
      features: [
        "3 Full AI Human Interviews / month",
        "3D WebGL Photorealistic Avatar Engine",
        "Real-time voice turn-taking and interruptions",
        "Evidence-backed scorecard reports",
        "Basic live coding with Python & JavaScript",
      ],
      cta: "Get Started Free",
      href: "/signup",
      popular: false,
    },
    {
      name: "Professional",
      price: "$29",
      period: "/ month",
      description: "For candidates preparing for tier-1 tech and senior engineering roles.",
      features: [
        "Unlimited AI Human Interviews",
        "All 12 Interview Modes (System Design, Coding, Stress, Defense)",
        "Deep GitHub repository AST analysis & claim testing",
        "Synchronized video/audio replay with timeline jumps",
        "Personalized 5-part gap remediation training plans",
        "Monaco live coding in 7 languages via Piston sandboxes",
      ],
      cta: "Start Pro Plan",
      href: "/signup",
      popular: true,
    },
    {
      name: "Enterprise Teams",
      price: "$199",
      period: "/ month",
      description: "For hiring organizations seeking evidence-backed candidate screening.",
      features: [
        "Custom competency rubrics & job requisition builder",
        "Multi-candidate pipeline evaluation & comparison",
        "Live stealth recruiter join & AI human handoff",
        "Multi-tenant tenant isolation with audit logs",
        "Dedicated provider configuration (OpenAI, Tavus, ElevenLabs)",
      ],
      cta: "Contact Employer Sales",
      href: "/signup",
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
