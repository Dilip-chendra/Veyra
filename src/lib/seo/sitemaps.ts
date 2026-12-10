import { BLOG_POSTS } from "@/lib/data/blogPosts";
import { db } from "@/lib/db";
import { buildCategoryCondition } from "@/lib/services/jobSearchHelpers";
import { registerJobCachePurgeHook } from "@/lib/services/jobCacheService";

export const SITE_BASE_URL = "https://veyrai.world";

/**
 * Fixed content revision timestamp for static product/landing pages so <lastmod>
 * remains truthful and never mutates artificially on every HTTP request.
 */
export const STATIC_CONTENT_LASTMOD = new Date("2026-12-05T00:00:00.000Z");

export interface SitemapEntry {
  url: string;
  lastModified: Date;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
}

export const STATIC_CORE_PAGES: Array<{
  path: string;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
}> = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/ai-interview", changeFrequency: "daily", priority: 1.0 },
  { path: "/ai-interviewer", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-mock-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-practice", changeFrequency: "weekly", priority: 0.9 },
  { path: "/technical-ai-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/voice-ai-interviewer", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-for-students", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-for-developers", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-for-ai-ml-engineers", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-preparation", changeFrequency: "weekly", priority: 0.8 },
  { path: "/coding-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/system-design-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/interview-prep", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product", changeFrequency: "weekly", priority: 0.8 },
  { path: "/features", changeFrequency: "weekly", priority: 0.8 },
  { path: "/how-it-works", changeFrequency: "weekly", priority: 0.8 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.8 },
  { path: "/careers", changeFrequency: "weekly", priority: 0.8 },
  { path: "/careers/agentic-ai-engineer-intern", changeFrequency: "weekly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "weekly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/resume-based-interview-practice", changeFrequency: "weekly", priority: 0.9 },
  { path: "/behavioral-ai-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-feedback", changeFrequency: "weekly", priority: 0.8 },
  { path: "/interview-readiness-checklist", changeFrequency: "weekly", priority: 0.9 },
  { path: "/jobs", changeFrequency: "daily", priority: 1.0 },
  { path: "/refer-and-earn", changeFrequency: "weekly", priority: 0.9 },
];

export const STATIC_TOOL_PAGES: Array<{
  path: string;
  changeFrequency: "daily" | "weekly";
  priority: number;
}> = [
  { path: "/blog", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools", changeFrequency: "daily", priority: 1.0 },
  { path: "/tools/online-java-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-c-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-python-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-javascript-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-cpp-compiler", changeFrequency: "daily", priority: 0.9 },
];

export function getPageSitemapEntries(): SitemapEntry[] {
  return STATIC_CORE_PAGES.map((r) => ({
    url: `${SITE_BASE_URL}${r.path}`,
    lastModified: STATIC_CONTENT_LASTMOD,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}

export function getResourceSitemapEntries(): SitemapEntry[] {
  const toolEntries: SitemapEntry[] = STATIC_TOOL_PAGES.map((t) => ({
    url: `${SITE_BASE_URL}${t.path}`,
    lastModified: STATIC_CONTENT_LASTMOD,
    changeFrequency: t.changeFrequency,
    priority: t.priority,
  }));

  const blogEntries: SitemapEntry[] = BLOG_POSTS.map((post) => ({
    url: `${SITE_BASE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.publishedDate),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  return [...toolEntries, ...blogEntries];
}

const SITEMAP_CACHE_TTL_MS = 300_000; // 5 minutes, cleared immediately on job mutation
let cachedJobSitemap: { expiresAt: number; entries: SitemapEntry[] } | null = null;
let cachedCatSitemap: { expiresAt: number; entries: SitemapEntry[] } | null = null;
let cachedCompSitemap: { expiresAt: number; entries: SitemapEntry[] } | null = null;

registerJobCachePurgeHook(() => {
  cachedJobSitemap = null;
  cachedCatSitemap = null;
  cachedCompSitemap = null;
});

export async function getJobSitemapEntries(): Promise<SitemapEntry[]> {
  if (cachedJobSitemap && cachedJobSitemap.expiresAt > Date.now()) {
    return cachedJobSitemap.entries;
  }
  const now = new Date();
  const [jobs, tombstones] = await Promise.all([
    db.job.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
      },
      select: { slug: true, updatedAt: true, createdAt: true },
      orderBy: { updatedAt: "desc" },
      take: 2000,
    }),
    db.deletedJobSlug.findMany({ select: { slug: true } }).catch(() => []),
  ]);

  const deletedSet = new Set(tombstones.map((t) => t.slug));
  const entries = jobs
    .filter((j) => j.slug && !deletedSet.has(j.slug))
    .map((job) => ({
      url: `${SITE_BASE_URL}/jobs/${job.slug}`,
      lastModified: job.updatedAt || job.createdAt || STATIC_CONTENT_LASTMOD,
      changeFrequency: "daily" as const,
      priority: 0.9,
    }));
  cachedJobSitemap = { expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS, entries };
  return entries;
}

export async function getCategorySitemapEntries(): Promise<SitemapEntry[]> {
  if (cachedCatSitemap && cachedCatSitemap.expiresAt > Date.now()) {
    return cachedCatSitemap.entries;
  }
  const now = new Date();
  const categories = await db.jobCategory.findMany({
    select: { slug: true, updatedAt: true },
    orderBy: { order: "asc" },
  });

  const results = await Promise.all(
    categories.map(async (cat) => {
      const latestJob = await db.job.findFirst({
        where: {
          AND: [
            { status: "PUBLISHED" },
            { deletedAt: null },
            { OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }] },
            buildCategoryCondition(cat.slug),
          ],
        },
        select: { updatedAt: true },
        orderBy: { updatedAt: "desc" },
      });

      if (!latestJob) return null;
      return {
        url: `${SITE_BASE_URL}/jobs/category/${cat.slug}`,
        lastModified: latestJob.updatedAt || cat.updatedAt || STATIC_CONTENT_LASTMOD,
        changeFrequency: "daily" as const,
        priority: 0.9,
      };
    })
  );

  const entries = results.filter((r): r is NonNullable<typeof r> => r !== null);
  cachedCatSitemap = { expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS, entries };
  return entries;
}

export async function getCompanySitemapEntries(): Promise<SitemapEntry[]> {
  if (cachedCompSitemap && cachedCompSitemap.expiresAt > Date.now()) {
    return cachedCompSitemap.entries;
  }
  const now = new Date();
  const companies = await db.company.findMany({
    where: {
      jobs: {
        some: {
          status: "PUBLISHED",
          deletedAt: null,
          OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
        },
      },
    },
    select: {
      slug: true,
      updatedAt: true,
      jobs: {
        where: {
          status: "PUBLISHED",
          deletedAt: null,
          OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
        },
        select: { updatedAt: true },
        orderBy: { updatedAt: "desc" },
        take: 1,
      },
    },
    take: 500,
  });

  const entries = companies.map((comp) => ({
    url: `${SITE_BASE_URL}/jobs/company/${comp.slug}`,
    lastModified: comp.jobs[0]?.updatedAt || comp.updatedAt || STATIC_CONTENT_LASTMOD,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));
  cachedCompSitemap = { expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS, entries };
  return entries;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderUrlSetXml(entries: SitemapEntry[]): string {
  const deduped = new Map<string, SitemapEntry>();
  for (const e of entries) deduped.set(e.url, e);

  const items = Array.from(deduped.values())
    .map((entry) => {
      const lastmodIso = (entry.lastModified instanceof Date && !isNaN(entry.lastModified.getTime())
        ? entry.lastModified
        : STATIC_CONTENT_LASTMOD
      ).toISOString();
      return [
        "  <url>",
        `    <loc>${escapeXml(entry.url)}</loc>`,
        `    <lastmod>${lastmodIso}</lastmod>`,
        `    <changefreq>${entry.changeFrequency}</changefreq>`,
        `    <priority>${entry.priority.toFixed(1)}</priority>`,
        "  </url>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    items,
    "</urlset>",
  ].join("\n");
}

export function renderSitemapIndexXml(sitemaps: Array<{ url: string; lastModified: Date }>): string {
  const items = sitemaps
    .map((s) =>
      [
        "  <sitemap>",
        `    <loc>${escapeXml(s.url)}</loc>`,
        `    <lastmod>${s.lastModified.toISOString()}</lastmod>`,
        "  </sitemap>",
      ].join("\n")
    )
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    items,
    "</sitemapindex>",
  ].join("\n");
}
