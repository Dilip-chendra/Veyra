import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Code2,
  Terminal,
  Zap,
  ShieldCheck,
  ArrowRight,
  BookOpen,
  Sparkles,
  CheckCircle2,
  Cpu,
  Laptop,
} from "lucide-react";
import { COMPILER_LANGUAGES } from "@/lib/data/compilerLanguages";
import { Footer } from "@/components/layout/Footer";
import { MarketingHeroVisual } from "@/components/marketing/MarketingHeroVisual";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Online Compilers & Developer Tools | Veyrai" },
  description:
    "Free online compilers and developer tools for Java, Python, C, C++, and JavaScript. Write, compile, and run code in isolated cloud environments.",
  keywords: [
    "online compiler",
    "online code runner",
    "Java compiler",
    "Python compiler",
    "C compiler",
    "C++ compiler",
    "JavaScript online compiler",
    "developer tools",
  ],
  alternates: {
    canonical: "https://veyrai.world/tools",
  },
  openGraph: {
    title: "Online Compilers & Developer Tools | Veyrai",
    description:
      "Free online compilers for Java, Python, C, C++, and JavaScript with zero setup, standard input support, and isolated execution.",
    url: "https://veyrai.world/tools",
    siteName: "Veyrai",
    type: "website",
    images: [
      {
        url: "https://veyrai.world/veyrai-og-landing-2026.png",
        width: 1200,
        height: 630,
        alt: "Veyrai Online Compilers Hub",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Online Compilers & Developer Tools | Veyrai",
    description:
      "Run Java, Python, C, C++, and JavaScript code directly in your browser. Fast, isolated, zero setup.",
    images: ["https://veyrai.world/veyrai-og-landing-2026.png"],
    creator: "@Dilipchendra369",
  },
};

export default function ToolsHubPage() {
  const compilers = Object.values(COMPILER_LANGUAGES);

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
        name: "Online Compilers & Tools",
        item: "https://veyrai.world/tools",
      },
    ],
  };

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Veyrai Online Compilers & Developer Tools",
    url: "https://veyrai.world/tools",
    description:
      "Comprehensive directory of browser-based online compilers and developer sandboxes for Java, Python, C, C++, and JavaScript.",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: compilers.map((c, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `${c.name} Online Compiler`,
        url: `https://veyrai.world${c.route}`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-12">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono font-medium text-emerald-400">
            <Cpu className="w-3.5 h-3.5" />
            <span>Multi-Language Cloud Sandboxes Active</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight">
            Online Compilers &amp; Developer Tools
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Write, compile, and execute code instantly in your browser across five major languages.
            Powered by isolated Docker sandbox containers with standard input (stdin) support and zero setup required.
          </p>
        </div>

        <MarketingHeroVisual
          src="/images/marketing/online-compilers.webp"
          alt="Language-independent online code editor with selectable language, standard input, output, and isolated run controls"
          width={1600}
          height={900}
          className="mx-auto max-w-5xl"
        />

        {/* Feature Badges Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-slate-300">Sub-300ms Sandbox Response</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
            <Terminal className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="text-slate-300">Standard Input (stdin) Supported</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="text-slate-300">Isolated Container Execution</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
            <Laptop className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-slate-300">Monaco IDE &amp; Fast Editor</span>
          </div>
        </div>

        {/* 5 Compilers Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {compilers.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition p-6 flex flex-col justify-between space-y-5 group hover:shadow-2xl hover:shadow-indigo-950/20"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-mono font-bold text-sm text-indigo-400">
                      {c.name.slice(0, 2)}
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white group-hover:text-indigo-300 transition">
                        {c.name} Compiler
                      </h2>
                      <div className="text-[10px] text-slate-500 font-mono">{c.runtimeVersion}</div>
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Live
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  {c.metaDescription}
                </p>

                <div className="pt-2">
                  <pre className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 text-[10px] font-mono text-slate-400 overflow-hidden line-clamp-3">
                    {c.starterCode}
                  </pre>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <Link
                  href={c.route}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition"
                >
                  <span>Launch {c.name} Compiler</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>

                {c.relatedInterviewGuideUrl && (
                  <Link
                    href={c.relatedInterviewGuideUrl}
                    className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium text-slate-400 hover:text-indigo-300 transition"
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>{c.name} Interview Questions</span>
                  </Link>
                )}
              </div>
            </div>
          ))}

          {/* Card 6: Live Coding Arena & AI Interview Card */}
          <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/40 via-purple-950/20 to-slate-900/60 p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-white">Live AI Coding Arena</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Connect your code to autonomous voice evaluation. Have an AI Engineering Director inspect your actual syntax trees, test your edge cases, and ask you to defend your Big-O complexity out loud.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <Link
                href="/coding"
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-950 hover:bg-slate-200 transition"
              >
                <span>Open Coding Arena</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/ai-interview"
                className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium text-indigo-300 hover:text-white transition"
              >
                <span>Launch Voice Mock Interview</span>
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
