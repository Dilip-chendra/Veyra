import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeroVisual } from "@/components/marketing/MarketingHeroVisual";
import { Sparkles, ArrowRight, Mic, Volume2, Activity, Zap, CheckCircle2, HelpCircle } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Voice AI Interviewer — Sub-200ms Conversational Realism",
  description:
    "Experience the world's most responsive voice AI interviewer. Sub-200ms spoken latency, Cartesia streaming speech synthesis, and acoustic turn-taking for engineering interviews.",
  alternates: {
    canonical: "https://veyrai.world/voice-ai-interviewer",
  },
  openGraph: {
    title: "Voice AI Interviewer — Sub-200ms Conversational Realism",
    description:
      "Experience the world's most responsive voice AI interviewer. Sub-200ms spoken latency, Cartesia streaming speech synthesis, and acoustic turn-taking for engineering interviews.",
    url: "https://veyrai.world/voice-ai-interviewer",
    type: "website",
  },
};

export default function VoiceAiInterviewerPage() {
  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "AI Interview",
        "item": "https://veyrai.world/ai-interview",
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": "Voice AI Interviewer",
        "item": "https://veyrai.world/voice-ai-interviewer",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Why is voice latency critical in an AI interview?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Human conversation occurs with turn-taking latency around 200–300ms. When an AI bot takes 2,000–4,000ms to respond, it causes awkward pauses, broken trains of thought, and speaking collisions. Veyrai achieves sub-200ms streaming responses for authentic human conversational flow.",
        },
      },
      {
        "@type": "Question",
        "name": "What voice synthesis technology powers Veyrai?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Veyrai utilizes Cartesia Sonic-3.6 and Ink-2 ultra-fast streaming voice models, converting first-token text outputs directly into raw PCM audio packets over WebSockets.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I interrupt the AI interviewer while it is speaking?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Veyrai supports full-duplex conversational audio streaming with acoustic barge-in. If you speak to clarify or correct a point, the interviewer yields the turn naturally.",
        },
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, faqSchema]} />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-16">
        <nav className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Link href="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <Link href="/ai-interview" className="hover:text-white transition-colors">AI Interview</Link>
          <span>/</span>
          <span className="text-indigo-400">Voice AI</span>
        </nav>

        <header className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
          <div className="space-y-6 max-w-3xl min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Mic className="w-3.5 h-3.5" />
            <span>Ultra-Low Latency Conversational Audio</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            Voice AI Interviewer: Sub-200ms Streaming Speech &amp; Conversational Realism
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Experience conversational realism without awkward delays. Veyrai replaces clunky chatbot prompts with streaming voice interaction powered by Cartesia Sonic-3.6, acoustic turn-taking, and active listening.
          </p>
          <div>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Hear It Live in Free Practice</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          </div>
          <MarketingHeroVisual
            src="/images/marketing/ai-voice-interviews.webp"
            alt="Candidate speaking with an AI interviewer, with a live waveform and adaptive follow-up question"
            width={1448}
            height={1086}
          />
        </header>

        {/* Latency Comparison */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            The Latency Revolution in AI Interviewing
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-rose-950/20 border border-rose-500/20 space-y-3">
              <span className="text-xs font-mono text-rose-400 font-bold">Legacy Chatbot / Video Screening</span>
              <h3 className="text-xl font-bold text-white">2,000ms – 4,000ms Delay</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Candidates stare at loading spinners. The long pauses create artificial anxiety, interrupt the natural rhythm of speech, and cause frequent conversational collisions.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-indigo-950/30 border border-indigo-500/40 space-y-3 shadow-lg shadow-indigo-500/10">
              <span className="text-xs font-mono text-indigo-400 font-bold">Veyrai Voice Engine</span>
              <h3 className="text-xl font-bold text-white">Sub-200ms Streaming Audio</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Tokens stream directly into raw PCM audio chunks over WebSockets. The interviewer responds immediately as you finish speaking, mimicking human dialogue speed.
              </p>
            </div>
          </div>
        </section>

        {/* How Full Duplex Works */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Acoustic Turn-Taking &amp; Active Listening
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Activity className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-white">Acoustic Inflection Analysis</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Analyzes pitch cadence to understand whether you are pausing to think through an algorithm or have completed your thought.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Volume2 className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-white">Distinct Evaluator Personalities</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Choose between Marcus Vance (decisive, pragmatic VP of Engineering) and Elena Rostova (sharp, analytical Principal Systems Architect).
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                <Zap className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-white">Full-Duplex Interruption</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Yields the conversational turn naturally if you start speaking to correct a point, eliminating rigid automated monologue clashes.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <div className="flex items-center gap-2 text-indigo-400 font-mono text-xs">
            <HelpCircle className="w-4 h-4" />
            <span>Voice AI FAQs</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Why is voice latency critical in an AI interview?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Human conversation occurs with turn-taking latency around 200–300ms. When an AI bot takes 2,000–4,000ms to respond, it causes awkward pauses, broken trains of thought, and speaking collisions. Veyrai achieves sub-200ms streaming responses for authentic human conversational flow.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">What voice synthesis technology powers Veyrai?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Veyrai utilizes Cartesia Sonic-3.6 and Ink-2 ultra-fast streaming voice models, converting first-token text outputs directly into raw PCM audio packets over WebSockets.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
              <h3 className="text-base font-bold text-white">Can I interrupt the AI interviewer while it is speaking?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Yes. Veyrai supports full-duplex conversational audio streaming with acoustic barge-in. If you speak to clarify or correct a point, the interviewer yields the turn naturally.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="p-8 sm:p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Experience Sub-200ms Conversational Realism</h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Try a live voice interview session and experience why engineering leaders call Veyrai the closest simulation to human sparring.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Voice Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
