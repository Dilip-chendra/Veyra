import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/lib/data/blogPosts";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://veyrai.world";
  const now = new Date();

  const publicRoutes = [
    { path: "", changeFrequency: "daily" as const, priority: 1.0 },
    { path: "/ai-interview", changeFrequency: "daily" as const, priority: 1.0 },
    { path: "/ai-interviewer", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-mock-interview", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interview-practice", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/technical-ai-interview", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/voice-ai-interviewer", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interview-for-students", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interview-for-developers", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interview-for-ai-ml-engineers", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interview-preparation", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/coding-interview", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/system-design-interview", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/interview-prep", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/product", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/features", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/how-it-works", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/pricing", changeFrequency: "monthly" as const, priority: 0.8 },
    { path: "/careers", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/careers/agentic-ai-engineer-intern", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/about", changeFrequency: "monthly" as const, priority: 0.7 },
    { path: "/faq", changeFrequency: "weekly" as const, priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly" as const, priority: 0.6 },
    { path: "/privacy", changeFrequency: "yearly" as const, priority: 0.3 },
    { path: "/terms", changeFrequency: "yearly" as const, priority: 0.3 },
    { path: "/blog", changeFrequency: "daily" as const, priority: 0.9 },
    { path: "/resume-based-interview-practice", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/behavioral-ai-interview", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interview-feedback", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/interview-readiness-checklist", changeFrequency: "weekly" as const, priority: 0.9 },
  ];

  const blogRoutes = BLOG_POSTS.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.publishedDate),
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const standardRoutes = publicRoutes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  return [...standardRoutes, ...blogRoutes];
}
