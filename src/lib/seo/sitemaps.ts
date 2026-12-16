import { BLOG_POSTS } from "@/lib/data/blogPosts";
import { db } from "@/lib/db";
import { buildCategoryCondition } from "@/lib/services/jobSearchHelpers";
import { registerJobCachePurgeHook } from "@/lib/services/jobCacheService";
import {
  SITE_BASE_URL,
  STATIC_CONTENT_LASTMOD,
  STATIC_CORE_PAGES,
  STATIC_TOOL_PAGES,
  getPageSitemapEntries,
  renderUrlSetXml,
  renderSitemapIndexXml,
  type SitemapEntry,
} from "./sitemapCore";

export {
  SITE_BASE_URL,
  STATIC_CONTENT_LASTMOD,
  STATIC_CORE_PAGES,
  STATIC_TOOL_PAGES,
  getPageSitemapEntries,
  renderUrlSetXml,
  renderSitemapIndexXml,
  type SitemapEntry,
};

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
