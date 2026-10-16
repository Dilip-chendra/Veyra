import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Clock, ArrowLeft, ArrowRight, User, Calendar, BookOpen, Sparkles, CheckCircle2 } from "lucide-react";
import { BLOG_POSTS, type BlogPost } from "@/lib/data/blogPosts";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) return {};

  return {
    title: post.metaTitle.replace(/\s*\|\s*Veyrai$/i, ""),
    description: post.description,
    keywords: post.keywords,
    alternates: {
      canonical: `https://veyrai.world/blog/${post.slug}`,
    },
    openGraph: {
      title: post.title,
      description: post.description,
      url: `https://veyrai.world/blog/${post.slug}`,
      type: "article",
      publishedTime: post.publishedDate,
      authors: [post.author.name],
      tags: post.keywords,
      images: [
        {
          url: "/og-image.png",
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
      images: ["/og-image.png"],
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = BLOG_POSTS.find((p) => p.slug === slug);

  if (!post) {
    notFound();
  }

  const relatedPosts = BLOG_POSTS.filter((p) => post.relatedSlugs.includes(p.slug));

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
        "name": "Blog",
        "item": "https://veyrai.world/blog",
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": post.title,
        "item": `https://veyrai.world/blog/${post.slug}`,
      },
    ],
  };

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": post.title,
    "description": post.description,
    "datePublished": post.publishedDate,
    "dateModified": post.publishedDate,
    "author": {
      "@type": "Person",
      "name": post.author.name,
      "jobTitle": post.author.role,
    },
    "publisher": {
      "@type": "Organization",
      "name": "Veyrai",
      "url": "https://veyrai.world",
      "logo": {
        "@type": "ImageObject",
        "url": "https://veyrai.world/logo.png",
      },
    },
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `https://veyrai.world/blog/${post.slug}`,
    },
    "keywords": post.keywords.join(", "),
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[breadcrumbsSchema, articleSchema]} />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-20 space-y-12">
        {/* Navigation Breadcrumb Bar */}
        <nav className="flex items-center gap-2 text-xs text-slate-400 font-mono">
          <Link href="/blog" className="hover:text-white transition-colors flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Articles</span>
          </Link>
          <span>/</span>
          <span className="text-indigo-400">{post.category}</span>
        </nav>

        {/* Article Header */}
        <header className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <span className="px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300">
              {post.category}
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {post.publishedDate}
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {post.readTime}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white">
            {post.title}
          </h1>

          <p className="text-lg text-slate-300 font-light leading-relaxed">
            {post.description}
          </p>

          <div className="flex items-center gap-4 pt-2 border-t border-white/5 pb-2">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center font-bold text-sm text-white">
              {post.author.name.charAt(0)}
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{post.author.name}</div>
              <div className="text-xs text-slate-400">{post.author.role}</div>
            </div>
          </div>
        </header>

        {/* Table of Contents */}
        {post.tableOfContents.length > 0 && (
          <aside className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-bold">
              Table of Contents
            </div>
            <ul className="space-y-2 text-sm">
              {post.tableOfContents.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="text-slate-300 hover:text-white transition-colors"
                  >
                    {item.title}
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        )}

        {/* Article Body Content */}
        <article className="prose prose-invert prose-slate max-w-none space-y-6 text-slate-300 leading-relaxed text-base font-normal">
          {post.content.split("\n\n").map((block, idx) => {
            const trimmed = block.trim();
            if (!trimmed) return null;

            if (trimmed.startsWith("### ")) {
              const headingText = trimmed.replace("### ", "");
              const idMatch = post.tableOfContents.find(t => headingText.includes(t.title.split(": ")[1] || t.title));
              const id = idMatch?.id;
              return (
                <h3 key={idx} id={id} className="text-2xl font-bold text-white pt-6 pb-2 tracking-tight">
                  {headingText}
                </h3>
              );
            }

            if (trimmed.startsWith("#### ")) {
              return (
                <h4 key={idx} className="text-lg font-semibold text-indigo-200 pt-4 pb-1">
                  {trimmed.replace("#### ", "")}
                </h4>
              );
            }

            if (trimmed.startsWith("- ")) {
              const items = trimmed.split("\n").filter(l => l.startsWith("- "));
              return (
                <ul key={idx} className="space-y-2 pl-4 list-disc marker:text-indigo-400">
                  {items.map((item, i) => (
                    <li key={i} className="text-slate-300">
                      {item.replace("- ", "")}
                    </li>
                  ))}
                </ul>
              );
            }

            if (trimmed.startsWith("1. ")) {
              const items = trimmed.split("\n").filter(l => /^\d+\.\s/.test(l));
              return (
                <ol key={idx} className="space-y-2 pl-4 list-decimal marker:text-indigo-400">
                  {items.map((item, i) => (
                    <li key={i} className="text-slate-300">
                      {item.replace(/^\d+\.\s/, "")}
                    </li>
                  ))}
                </ol>
              );
            }

            if (trimmed.startsWith("> ")) {
              return (
                <blockquote key={idx} className="pl-4 border-l-2 border-indigo-500 italic text-slate-200 bg-white/[0.02] py-2 rounded-r-lg">
                  {trimmed.replace(/^>\s*/gm, "")}
                </blockquote>
              );
            }

            if (trimmed.startsWith("| ")) {
              // Table block
              const lines = trimmed.split("\n").filter(Boolean);
              if (lines.length >= 3) {
                const headerCells = lines[0].split("|").slice(1, -1).map(c => c.trim());
                const rows = lines.slice(2).map(r => r.split("|").slice(1, -1).map(c => c.trim()));
                return (
                  <div key={idx} className="overflow-x-auto my-6 rounded-xl border border-white/10">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-white/5 border-b border-white/10 text-slate-300 font-mono">
                        <tr>
                          {headerCells.map((h, i) => (
                            <th key={i} className="p-3 font-semibold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-white/[0.02]">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="p-3 text-slate-300">{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
            }

            return (
              <p key={idx} className="text-slate-300 leading-relaxed">
                {trimmed}
              </p>
            );
          })}
        </article>

        {/* Contextual In-Article Call to Action Banner */}
        <section className="p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-indigo-900/40 via-purple-900/30 to-slate-900 border border-indigo-500/30 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-mono">
            <Sparkles className="w-4 h-4" />
            <span>Practice This Live on Veyrai</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Put This Engineering Theory Into Spoken Practice
          </h2>
          <p className="text-slate-300 text-sm max-w-xl leading-relaxed">
            Reading about interview trade-offs is only half the battle. Face Marcus Vance or Elena Rostova in an adaptive voice interview with real-time code verification and zero judgment.
          </p>
          <div className="pt-2 flex flex-wrap gap-4 items-center">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
            >
              <span>Start Free Calibration (3 Credits)</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/ai-interview"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              Explore AI Interview Pillar Hub →
            </Link>
          </div>
        </section>

        {/* Related Articles Cross-Linking */}
        {relatedPosts.length > 0 && (
          <section className="space-y-6 pt-6 border-t border-white/10">
            <h2 className="text-xl font-bold text-white">Related Technical Guides</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {relatedPosts.map((related) => (
                <Link
                  key={related.slug}
                  href={`/blog/${related.slug}`}
                  className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 transition-all group space-y-2 block"
                >
                  <div className="text-[11px] font-mono text-indigo-400">{related.category} · {related.readTime}</div>
                  <h3 className="text-sm font-bold text-white group-hover:text-indigo-300 transition-colors">
                    {related.title}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-2">
                    {related.excerpt}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
