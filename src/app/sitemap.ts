import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/lib/data/blogPosts";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://veyrai.world";
  const now = new Date();

  // Core public landing and product pages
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
    { path: "/coding-interview", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/system-design-interview", changeFrequency: "weekly" as const, priority: 0.9 },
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
    { path: "/jobs", changeFrequency: "daily" as const, priority: 1.0 },
    { path: "/refer-and-earn", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/tools", changeFrequency: "daily" as const, priority: 1.0 },
    { path: "/tools/online-java-compiler", changeFrequency: "daily" as const, priority: 0.9 },
    { path: "/tools/online-c-compiler", changeFrequency: "daily" as const, priority: 0.9 },
    { path: "/tools/online-python-compiler", changeFrequency: "daily" as const, priority: 0.9 },
    { path: "/tools/online-javascript-compiler", changeFrequency: "daily" as const, priority: 0.9 },
    { path: "/tools/online-cpp-compiler", changeFrequency: "daily" as const, priority: 0.9 },
  ];

  const standardRoutes: MetadataRoute.Sitemap = publicRoutes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  // Blog post entries
  const blogRoutes: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.publishedDate),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  // Dynamic jobs, company pages, and categories from PostgreSQL
  let dynamicJobRoutes: MetadataRoute.Sitemap = [];
  let dynamicCategoryRoutes: MetadataRoute.Sitemap = [];
  let dynamicCompanyRoutes: MetadataRoute.Sitemap = [];

  try {
    const [publishedJobs, categoriesWithJobs, companiesWithJobs] = await Promise.all([
      db.job.findMany({
        where: {
          status: "PUBLISHED",
          deletedAt: null,
          OR: [
            { applicationDeadline: null },
            { applicationDeadline: { gte: now } },
          ],
        },
        select: {
          slug: true,
          updatedAt: true,
          createdAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 1000,
      }),
      db.jobCategory.findMany({
        where: {
          jobs: {
            some: {
              status: "PUBLISHED",
              deletedAt: null,
            },
          },
        },
        select: {
          slug: true,
          updatedAt: true,
        },
      }),
      db.company.findMany({
        where: {
          jobs: {
            some: {
              status: "PUBLISHED",
              deletedAt: null,
            },
          },
        },
        select: {
          slug: true,
          updatedAt: true,
        },
        take: 200,
      }),
    ]);

    dynamicJobRoutes = publishedJobs.map((job) => ({
      url: `${baseUrl}/jobs/${job.slug}`,
      lastModified: job.updatedAt || job.createdAt || now,
      changeFrequency: "daily",
      priority: 0.9,
    }));

    dynamicCategoryRoutes = categoriesWithJobs.map((cat) => ({
      url: `${baseUrl}/jobs/category/${cat.slug}`,
      lastModified: cat.updatedAt || now,
      changeFrequency: "daily",
      priority: 0.9,
    }));

    dynamicCompanyRoutes = companiesWithJobs.map((comp) => ({
      url: `${baseUrl}/jobs/company/${comp.slug}`,
      lastModified: comp.updatedAt || now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
  } catch (err) {
    console.warn("[Sitemap] Could not query database during build, falling back to curated routes:", err);
    // Curated fallback categories if DB unavailable
    const fallbackCategories = [
      "internships",
      "fresher-jobs",
      "software-engineering",
      "remote-jobs",
      "ai-ml-jobs",
      "data-science-jobs",
      "frontend-developer-jobs",
      "backend-developer-jobs",
      "full-stack-developer-jobs",
      "graduate-trainee-jobs",
    ];
    dynamicCategoryRoutes = fallbackCategories.map((slug) => ({
      url: `${baseUrl}/jobs/category/${slug}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    }));
  }

  // De-duplicate by URL to guarantee valid sitemap output
  const urlMap = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const entry of [
    ...standardRoutes,
    ...dynamicJobRoutes,
    ...dynamicCategoryRoutes,
    ...dynamicCompanyRoutes,
    ...blogRoutes,
  ]) {
    urlMap.set(entry.url, entry);
  }

  return Array.from(urlMap.values());
}
