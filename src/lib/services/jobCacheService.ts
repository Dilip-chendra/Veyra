/**
 * Authoritative Job Lifecycle & Multi-Layer Cache Invalidation Service
 *
 * Enforces consistent job visibility across SSR pages, public APIs, search,
 * sitemaps, CDN/edge caches, browser caches, and Next.js Full Route / Data Caches.
 */

export type CanonicalJobStatus = "DRAFT" | "PUBLISHED" | "PAUSED" | "CLOSED" | "DELETED";

export const DELETED_JOB_STATUSES = ["DELETED", "TRASH"] as const;
export const CLOSED_OR_ARCHIVED_JOB_STATUSES = ["CLOSED", "ARCHIVED", "EXPIRED"] as const;
export const NON_PUBLIC_JOB_STATUSES = ["DRAFT", "DELETED", "TRASH"] as const;

export const NO_STORE_CACHE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "Surrogate-Control": "no-store",
  Pragma: "no-cache",
  Expires: "0",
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
 * Checks whether a job record has been soft-deleted or marked DELETED/TRASH.
 */
export function isJobDeletedRecord(job: { status?: string | null; deletedAt?: Date | string | null } | null | undefined): boolean {
  if (!job) return true;
  if (job.deletedAt !== null && job.deletedAt !== undefined) return true;
  const status = String(job.status || "").toUpperCase();
  return status === "DELETED" || status === "TRASH";
}

/**
 * Checks whether a job may be resolved via public detail URLs or public APIs.
 * DELETED, TRASH, DRAFT, and soft-deleted rows MUST NEVER be publicly accessible.
 */
export function isJobPublicDetailVisible(job: { status?: string | null; deletedAt?: Date | string | null } | null | undefined): boolean {
  if (!job || isJobDeletedRecord(job)) return false;
  const status = String(job.status || "").toUpperCase();
  if (status === "DRAFT") return false;
  return ["PUBLISHED", "PAUSED", "CLOSED", "EXPIRED", "ARCHIVED"].includes(status);
}

/**
 * Checks whether a job is currently active and accepting applications/actions.
 */
export function isJobAcceptingApplications(job: {
  status?: string | null;
  deletedAt?: Date | string | null;
  applicationDeadline?: Date | string | null;
} | null | undefined): boolean {
  return getJobAvailabilityState(job).canAcceptApplications;
}

/**
 * Computes status-specific presentation and application eligibility for non-deleted jobs.
 */
export function getJobAvailabilityState(job: {
  status?: string | null;
  deletedAt?: Date | string | null;
  applicationDeadline?: Date | string | null;
} | null | undefined): {
  isDeleted: boolean;
  isDraft: boolean;
  isPublished: boolean;
  isPaused: boolean;
  isClosed: boolean;
  isDeadlinePassed: boolean;
  canAcceptApplications: boolean;
} {
  if (!job || isJobDeletedRecord(job)) {
    return {
      isDeleted: true,
      isDraft: false,
      isPublished: false,
      isPaused: false,
      isClosed: true,
      isDeadlinePassed: false,
      canAcceptApplications: false,
    };
  }

  const status = String(job.status || "").toUpperCase();
  const isDraft = status === "DRAFT";
  const isPaused = status === "PAUSED";
  const isDeadlinePassed = Boolean(
    job.applicationDeadline && new Date(job.applicationDeadline).getTime() < Date.now()
  );
  const isClosed =
    status === "CLOSED" ||
    status === "ARCHIVED" ||
    status === "EXPIRED" ||
    isDeadlinePassed;
  const isPublished = status === "PUBLISHED";

  return {
    isDeleted: false,
    isDraft,
    isPublished,
    isPaused,
    isClosed,
    isDeadlinePassed,
    canAcceptApplications: isPublished && !isPaused && !isClosed && !isDraft,
  };
}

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
