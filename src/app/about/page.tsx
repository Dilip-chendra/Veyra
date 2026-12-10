import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, Shield, Cpu, Brain, CheckCircle2, ArrowRight } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { CONTACT_CONFIG } from "@/lib/config/contactConfig";
import { CompactTechnologyTrust } from "@/components/trust/CompactTechnologyTrust";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "About Us — Mission, Architecture & Story",
  description:
    "Learn about Veyrai: building the autonomous AI human interviewer platform for technical candidates and modern engineering organizations.",
  alternates: {
    canonical: "https://veyrai.world/about",
  },
  openGraph: {
    title: "About Us — Mission, Architecture & Story",
    description:
      "Learn about Veyrai: building the autonomous AI human interviewer platform for technical candidates and modern engineering organizations.",
    url: "https://veyrai.world/about",
    type: "website",
  },
};

export default function AboutPage() {
  const aboutSchema = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: "About Veyrai",
    description:
      "Veyrai is an autonomous AI human interviewer engineered for conversational realism, sub-200ms voice dialogue, live code execution, and verified tech opportunities.",
    url: "https://veyrai.world/about",
    mainEntity: {
      "@type": "Organization",
      name: "Veyrai Technologies",
      url: "https://veyrai.world",
      logo: "https://veyrai.world/logo.png",
      founder: {
        "@type": "Person",
        name: "Dilip Chendra",
        jobTitle: "Founder & CEO",
        url: "https://x.com/Dilipchendra369",
        sameAs: [
          "https://x.com/Dilipchendra369",
          "https://www.linkedin.com/company/veyrai369"
        ]
      },
      foundingLocation: {
        "@type": "PostalAddress",
        addressLocality: "Hyderabad",
        addressRegion: "Telangana",
        addressCountry: "IN"
      }
    }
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
        name: "About Veyrai",
        item: "https://veyrai.world/about",
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[aboutSchema, breadcrumbsSchema]} />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-12 text-slate-300 text-xs sm:text-sm leading-relaxed">
        
        {/* Header */}
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Product Mission</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-white tracking-tight">About Veyrai</h1>
          <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Re-engineering technical interviews as genuine conversational sparring sessions.
          </p>
        </div>

        {/* Core Thesis */}
        <div className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4">
          <h2 className="text-lg font-bold text-white">The Founding Thesis</h2>
          <p>
            Most mock interview products fail because they treat an interview as a sequence of disconnected questions: &ldquo;Question 1 → answer → Question 2 → answer.&rdquo; In reality, an interview is an interactive conversational sparring session where the interviewer listens attentively, notices hesitations, probes claims, and tests the candidate&apos;s depth under pressure.
          </p>
          <p>
            <strong>Veyrai</strong> was engineered to build the closest practical web experience to sitting across from a seasoned engineering lead. By combining real-time streaming voice activity detection, dynamic claim cross-referencing, live Monaco code execution, and interactive system design canvases, Veyrai conducts authentic technical, behavioral, and architecture interviews.
          </p>
        </div>

        {/* 3 Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
            <Cpu className="w-6 h-6 text-indigo-400" />
            <h3 className="font-bold text-white text-base">Conversational Presence</h3>
            <p className="text-slate-400 text-xs leading-relaxed">
              Sub-200ms turn-taking latency with Cartesia Ink-2 speech-to-text and Sonic-3.6 speech synthesis. Natural pauses and fluid mid-sentence interruptions.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
            <Brain className="w-6 h-6 text-purple-400" />
            <h3 className="font-bold text-white text-base">Continuous Memory</h3>
            <p className="text-slate-400 text-xs leading-relaxed">
              Remembers what you said earlier in the interview and cross-references claims to verify depth and consistency across all rounds.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
            <Shield className="w-6 h-6 text-emerald-400" />
            <h3 className="font-bold text-white text-base">Zero Fake Data</h3>
            <p className="text-slate-400 text-xs leading-relaxed">
              No dummy metrics or arbitrary scores. Every evaluation cites verbatim transcript evidence with timestamps.
            </p>
          </div>
        </div>

        {/* Technology Ecosystem Trust & Global Startup Program Recognition */}
        <div className="space-y-4">
          <CompactTechnologyTrust variant="card" showStartupBadge={false} />
          <StartupProgramSupporters variant="card" theme="dark" />
        </div>

        {/* Organization / Contact Link */}
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <h2 className="text-lg font-bold text-white">Company Information</h2>
          <p className="text-slate-300">
            Veyrai Technologies Inc. is headquartered on the web at <a href="https://veyrai.world" className="text-indigo-400 underline underline-offset-4">Veyrai.world</a>. 
            For inquiries, partnerships, or support, visit our <Link href="/contact" className="text-indigo-400 underline underline-offset-4">Contact page</Link> or email our leadership directly at <a href={`mailto:${CONTACT_CONFIG.primaryEmail}`} className="font-mono text-indigo-400 hover:underline">{CONTACT_CONFIG.primaryEmail}</a> (secondary: <a href={`mailto:${CONTACT_CONFIG.secondaryEmail}`} className="font-mono text-indigo-400 hover:underline">{CONTACT_CONFIG.secondaryEmail}</a>).
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-xs sm:text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-all"
            >
              <span>Get Started With Veyrai</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
