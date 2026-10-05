import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://veyrai.world";
  const now = new Date();

  const publicRoutes = [
    { path: "", changeFrequency: "daily" as const, priority: 1.0 },
    { path: "/product", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ai-interviewer", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/features", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/how-it-works", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/coding-interview", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/system-design-interview", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/interview-prep", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/about", changeFrequency: "monthly" as const, priority: 0.7 },
    { path: "/careers", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/careers/agentic-ai-engineer-intern", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/faq", changeFrequency: "weekly" as const, priority: 0.7 },
    { path: "/pricing", changeFrequency: "monthly" as const, priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly" as const, priority: 0.6 },
    { path: "/privacy", changeFrequency: "yearly" as const, priority: 0.3 },
    { path: "/terms", changeFrequency: "yearly" as const, priority: 0.3 },
  ];

  return publicRoutes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
