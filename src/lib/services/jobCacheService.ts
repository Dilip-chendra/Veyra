/**
 * Authoritative Job Lifecycle & Multi-Layer Cache Invalidation Service
 *
 * Enforces consistent job visibility across SSR pages, public APIs, search,
 * sitemaps, CDN/edge caches, browser caches, and Next.js Full Route / Data Caches.
 */

import {
  type CanonicalJobStatus,
  DELETED_JOB_STATUSES,
  CLOSED_OR_ARCHIVED_JOB_STATUSES,
  NON_PUBLIC_JOB_STATUSES,
  NO_STORE_CACHE_HEADERS,
  isJobDeletedRecord,
  isJobPublicDetailVisible,
  isJobAcceptingApplications,
  getJobAvailabilityState,
} from "../jobs/jobVisibility.ts";

export {
  type CanonicalJobStatus,
  DELETED_JOB_STATUSES,
  CLOSED_OR_ARCHIVED_JOB_STATUSES,
  NON_PUBLIC_JOB_STATUSES,
  NO_STORE_CACHE_HEADERS,
  isJobDeletedRecord,
  isJobPublicDetailVisible,
  isJobAcceptingApplications,
  getJobAvailabilityState,
};

export const JOB_CACHE_TAGS = {
  list: "jobs:list",
  sitemap: "jobs:sitemap",
  metrics: "jobs:public-metrics",
  bySlug: (slug: string) => `job:${slug}`,
  byId: (id: string) => `job-id:${id}`,
  byCategory: (categorySlug: string) => `jobs:category:${categorySlug}`,
  byCompany: (companySlug: string) => `jobs:company:${companySlug}`,
};

/**
 * Tracks cache invalidation history in-process for telemetry and automated verification.
 */
const invalidationHistory: Array<{
  timestamp: string;
  paths: string[];
  tags: string[];
  reason: string;
}> = [];

const purgeCallbacks = new Set<() => void>();

export function registerJobCachePurgeHook(cb: () => void): void {
  purgeCallbacks.add(cb);
}

export function clearInProcessJobCaches(): void {
  for (const cb of purgeCallbacks) {
    try {
      cb();
    } catch {}
  }
}

export function getRecentJobCacheInvalidations(limit = 20) {
  return invalidationHistory.slice(-limit);
}

/**
 * Invalidate Next.js route caches, data cache tags, category/company listings,
 * public API caches, and sitemap whenever a job is created, updated, or deleted.
 */
export async function invalidateJobCaches(params: {
  id?: string | null;
  slug?: string | null;
  oldSlug?: string | null;
  categorySlug?: string | null;
  companySlug?: string | null;
  extraCategorySlugs?: string[];
  reason?: string;
}): Promise<{ paths: string[]; tags: string[] }> {
  const paths = new Set<string>([
    "/jobs",
    "/sitemap.xml",
    "/sitemap-index.xml",
    "/sitemap-jobs.xml",
    "/sitemap-categories.xml",
    "/sitemap-companies.xml",
    "/api/jobs",
    "/api/system/public-metrics",
  ]);
  const tags = new Set<string>([
    JOB_CACHE_TAGS.list,
    JOB_CACHE_TAGS.sitemap,
    JOB_CACHE_TAGS.metrics,
  ]);

  if (params.slug) {
    paths.add(`/jobs/${params.slug}`);
    paths.add(`/api/jobs/${params.slug}`);
    paths.add(`/api/jobs/${params.slug}/ai-prep`);
    paths.add(`/api/jobs/${params.slug}/referral-pass`);
    tags.add(JOB_CACHE_TAGS.bySlug(params.slug));
  }

  if (params.oldSlug && params.oldSlug !== params.slug) {
    paths.add(`/jobs/${params.oldSlug}`);
    paths.add(`/api/jobs/${params.oldSlug}`);
    tags.add(JOB_CACHE_TAGS.bySlug(params.oldSlug));
  }

  if (params.id) {
    paths.add(`/api/jobs/${params.id}`);
    tags.add(JOB_CACHE_TAGS.byId(params.id));
  }

  if (params.categorySlug) {
    paths.add(`/jobs/category/${params.categorySlug}`);
    tags.add(JOB_CACHE_TAGS.byCategory(params.categorySlug));
  }

  if (Array.isArray(params.extraCategorySlugs)) {
    for (const cs of params.extraCategorySlugs) {
      if (cs) {
        paths.add(`/jobs/category/${cs}`);
        tags.add(JOB_CACHE_TAGS.byCategory(cs));
      }
    }
  }

  if (params.companySlug) {
    paths.add(`/jobs/company/${params.companySlug}`);
    tags.add(JOB_CACHE_TAGS.byCompany(params.companySlug));
  }

  const pathList = Array.from(paths);
  const tagList = Array.from(tags);

  clearInProcessJobCaches();

  try {
    const nextCache = await import("next/cache");
    for (const p of pathList) {
      try {
        nextCache.revalidatePath(p);
      } catch {
        // Ignored outside Next.js request/build context (e.g., standalone CLI tests)
      }
    }
    try {
      nextCache.revalidatePath("/jobs/[slug]", "page");
      nextCache.revalidatePath("/jobs/category/[category]", "page");
      nextCache.revalidatePath("/jobs/company/[companySlug]", "page");
    } catch {
      // Ignored outside Next.js runtime
    }
    for (const t of tagList) {
      try {
        nextCache.revalidateTag(t);
      } catch {
        // Ignored outside Next.js runtime
      }
    }
  } catch {
    // Non-Next runtime fallback
  }

  invalidationHistory.push({
    timestamp: new Date().toISOString(),
    paths: pathList,
    tags: tagList,
    reason: params.reason || "JOB_MUTATION",
  });
  if (invalidationHistory.length > 100) {
    invalidationHistory.shift();
  }

  return { paths: pathList, tags: tagList };
}
