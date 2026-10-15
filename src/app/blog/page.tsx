import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, Clock, ArrowRight, BookOpen, User, Tag } from "lucide-react";
import { BLOG_POSTS } from "@/lib/data/blogPosts";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai Insights & Blog — Engineering & AI Interview Intelligence",
  description:
    "Authoritative guides, architectural breakdowns, and deliberate practice strategies for voice AI interviews, coding evaluations, and system design screenings.",
  alternates: {
    canonical: "https://veyrai.world/blog",
  },
  openGraph: {
    title: "Veyrai Insights & Blog — Engineering & AI Interview Intelligence",
    description:
      "Authoritative guides, architectural breakdowns, and deliberate practice strategies for voice AI interviews, coding evaluations, and system design screenings.",
    url: "https://veyrai.world/blog",
    type: "website",
  },
};

export default function BlogIndexPage() {
  const featuredPost = BLOG_POSTS[0];
  const regularPosts = BLOG_POSTS.slice(1);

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
        "name": "Blog & Insights",
        "item": "https://veyrai.world/blog",
      },
    ],
  };

  const blogCollectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Veyrai Insights & Blog",
    "url": "https://veyrai.world/blog",
    "description":
      "Authoritative engineering articles on AI interviews, voice latency, coding evaluation rubrics, and technical preparation.",
    "publisher": {
      "@type": "Organization",
      "name": "Veyrai",
      "url": "https://veyrai.world",
      "logo": "https://veyrai.world/logo.png",
    },
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, blogCollectionSchema]} />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-24 space-y-16">
        {/* Header */}
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Veyrai Insights &amp; Engineering</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08] text-white">
            Interview Intelligence, Voice AI &amp; Engineering Evaluation
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            In-depth guides, architectural analysis, and deliberate practice frameworks developed by senior engineering leaders to help developers master modern technical interviews.
          </p>
        </div>

        {/* Featured Post */}
        {featuredPost && (
          <div className="relative group p-8 sm:p-10 rounded-3xl bg-gradient-to-br from-indigo-950/30 via-slate-900/60 to-purple-950/20 border border-indigo-500/20 hover:border-indigo-500/40 transition-all shadow-2xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-4 max-w-2xl">
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Featured Guide
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {featuredPost.readTime}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white group-hover:text-indigo-300 transition-colors">
                  <Link href={`/blog/${featuredPost.slug}`}>
                    {featuredPost.title}
                  </Link>
                </h2>
                <p className="text-slate-300 text-sm leading-relaxed">
                  {featuredPost.excerpt}
                </p>
                <div className="flex items-center gap-3 pt-2">
                  <span className="text-xs text-slate-400">By {featuredPost.author.name} · {featuredPost.author.role}</span>
                </div>
              </div>

              <div className="shrink-0">
                <Link
                  href={`/blog/${featuredPost.slug}`}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
                >
                  <span>Read Article</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Article Grid */}
        <div className="space-y-8">
          <div className="border-b border-white/10 pb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold text-white tracking-tight">All Articles &amp; Research</h2>
            <span className="text-xs font-mono text-slate-400">{BLOG_POSTS.length} Published Guides</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {regularPosts.map((post) => (
              <article
                key={post.slug}
                className="flex flex-col justify-between p-6 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 hover:bg-white/[0.04] transition-all group"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-indigo-300 font-mono text-[11px]">
                      {post.category}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {post.readTime}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-white group-hover:text-indigo-300 transition-colors leading-snug">
                    <Link href={`/blog/${post.slug}`}>
                      {post.title}
                    </Link>
                  </h3>

                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>

                <div className="pt-6 border-t border-white/5 mt-6 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{post.author.name}</span>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 font-medium group-hover:translate-x-0.5 transition-transform"
                  >
                    <span>Read guide</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Hub Cross-Linking Bar */}
        <div className="p-8 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4">
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-mono">
            <Sparkles className="w-4 h-4" />
            <span>Targeted Interview Practice Tracks</span>
          </div>
          <h3 className="text-xl font-bold text-white">Explore Veyrai Practice Hubs</h3>
          <p className="text-sm text-slate-300 max-w-2xl">
            Dive into specialized landing pages built around your specific discipline and career stage:
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <Link href="/ai-interview" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              AI Interview Cornerstone Hub
            </Link>
            <Link href="/ai-interview-practice" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              AI Interview Practice
            </Link>
            <Link href="/ai-mock-interview" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              AI Mock Interview
            </Link>
            <Link href="/technical-ai-interview" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              Technical AI Interview
            </Link>
            <Link href="/voice-ai-interviewer" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              Voice AI Interviewer
            </Link>
            <Link href="/ai-interview-for-students" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              For Students &amp; Freshers
            </Link>
            <Link href="/ai-interview-for-developers" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              For Software Developers
            </Link>
            <Link href="/ai-interview-for-ai-ml-engineers" className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition-colors">
              For AI &amp; ML Engineers
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
