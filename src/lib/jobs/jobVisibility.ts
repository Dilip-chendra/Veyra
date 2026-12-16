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

/**
 * Checks whether a job record has been soft-deleted or marked DELETED/TRASH.
 */
export function isJobDeletedRecord(
  job: { status?: string | null; deletedAt?: Date | string | null } | null | undefined
): boolean {
  if (!job) return true;
  if (job.deletedAt !== null && job.deletedAt !== undefined) return true;
  const status = String(job.status || "").toUpperCase();
  return status === "DELETED" || status === "TRASH";
}

/**
 * Checks whether a job may be resolved via public detail URLs or public APIs.
 * DELETED, TRASH, DRAFT, and soft-deleted rows MUST NEVER be publicly accessible.
 */
export function isJobPublicDetailVisible(
  job: { status?: string | null; deletedAt?: Date | string | null } | null | undefined
): boolean {
  if (!job || isJobDeletedRecord(job)) return false;
  const status = String(job.status || "").toUpperCase();
  if (status === "DRAFT") return false;
  return ["PUBLISHED", "PAUSED", "CLOSED", "EXPIRED", "ARCHIVED"].includes(status);
}

/**
 * Checks whether a job is currently active and accepting applications/actions.
 */
export function isJobAcceptingApplications(
  job: {
    status?: string | null;
    deletedAt?: Date | string | null;
    applicationDeadline?: Date | string | null;
  } | null | undefined
): boolean {
  return getJobAvailabilityState(job).canAcceptApplications;
}

/**
 * Computes status-specific presentation and application eligibility for non-deleted jobs.
 */
export function getJobAvailabilityState(
  job: {
    status?: string | null;
    deletedAt?: Date | string | null;
    applicationDeadline?: Date | string | null;
  } | null | undefined
): {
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
