import React from "react";
import type { Metadata } from "next";
import { FileText, CheckCircle2 } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Terms of Service — Platform Usage & Candidate Terms",
  description:
    "Read the Terms of Service for Veyrai: terms and conditions governing the use of our autonomous AI human interviewer platform and sandbox environments.",
  alternates: {
    canonical: "https://veyrai.world/terms",
  },
  openGraph: {
    title: "Terms of Service — Platform Usage & Candidate Terms",
    description:
      "Read the Terms of Service for Veyrai: terms and conditions governing the use of our autonomous AI human interviewer platform and sandbox environments.",
    url: "https://veyrai.world/terms",
    type: "website",
  },
};

export default function TermsPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Terms of Service", path: "/terms" },
        ])}
      />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-8 text-xs sm:text-sm text-slate-300 leading-relaxed">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
            <FileText className="w-3.5 h-3.5 text-indigo-400" />
            <span>Terms of Service</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Terms of Service</h1>
          <p className="text-xs text-slate-400">Effective: September 2026</p>
        </div>

        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">1. Platform Scope &amp; Purpose</h2>
            <p>
              Veyrai provides autonomous, real-time AI human interviewer simulation for technical practice and organizational candidate evaluation assistance. The platform is designed to provide actionable evidence and structured feedback.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">2. Permitted Use</h2>
            <p>
              You agree to use Veyrai in compliance with all applicable laws. You shall not attempt to reverse engineer the conversational audio pipeline, inject adversarial prompts through resumes or repositories, or overload the sandboxed code execution cluster.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">3. Zero Fake Data Commitment</h2>
            <p>
              Veyrai commits to presenting honest evaluation metrics. We do not generate arbitrary single-number ratings without citing verbatim transcript evidence.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">4. Account Responsibility</h2>
            <p>
              You are responsible for maintaining the security of your account credentials and for any activity that occurs under your account.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
