import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/lib/data/blogPosts";
import { db } from "@/lib/db";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://veyrai.world";
  const now = new Date();

  // Core public landing and product pages
  const coreRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/jobs`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/refer-and-earn`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/ai-interviewer`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-mock-interview`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview-practice`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/technical-ai-interview`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/voice-ai-interviewer`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview-for-students`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview-for-developers`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview-for-ai-ml-engineers`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview-preparation`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/coding-interview`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/system-design-interview`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/interview-prep`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/resume-based-interview-practice`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/behavioral-ai-interview`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/ai-interview-feedback`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/interview-readiness-checklist`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/product`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/features`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/how-it-works`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/pricing`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/careers`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/careers/agentic-ai-engineer-intern`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/faq`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/blog`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
  ];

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
      "ai-ml",
      "data-science",
      "frontend",
      "backend",
      "full-stack",
      "graduate-trainee",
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
    ...coreRoutes,
    ...dynamicJobRoutes,
    ...dynamicCategoryRoutes,
    ...dynamicCompanyRoutes,
    ...blogRoutes,
  ]) {
    urlMap.set(entry.url, entry);
  }

  return Array.from(urlMap.values());
}
