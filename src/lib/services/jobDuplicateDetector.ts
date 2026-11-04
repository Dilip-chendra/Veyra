/**
 * VEYRAI DETERMINISTIC DUPLICATE JOB DETECTOR
 *
 * Checks for potential duplicate job listings based on:
 * 1. Matching official application URL.
 * 2. Matching company ID/name + normalized title.
 */

export interface ExistingJobSummary {
  id: string;
  title?: string;
  slug?: string;
  companyId?: string;
  companyName?: string;
  company?: {
    id?: string;
    name?: string;
    slug?: string;
  };
  applicationUrl?: string | null;
  status?: string;
  createdAt?: string | Date;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchType?: "URL_MATCH" | "TITLE_AND_COMPANY_MATCH" | "EXACT_TITLE_AND_COMPANY";
  matchedJob?: ExistingJobSummary;
  message?: string;
}

/**
 * Normalize title for comparison
 */
export function normalizeTitleForComparison(title: string): string {
  return title
    .toLowerCase()
    .replace(/\b(intern|internship|fresher|junior|senior|lead)\b/gi, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/**
 * Normalize URL for comparison (strip trailing slashes, tracking query parameters)
 */
export function normalizeUrlForComparison(url?: string | null): string {
  if (!url) return "";
  try {
    const parsed = new URL(url.trim());
    // Remove UTM and common analytics tracking query params
    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((val, key) => {
      if (!key.toLowerCase().startsWith("utm_") && !["ref", "source", "fbclid", "gclid"].includes(key.toLowerCase())) {
        cleanParams.append(key, val);
      }
    });
    parsed.search = cleanParams.toString();
    return parsed.toString().replace(/\/+$/, "").toLowerCase();
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * Check if a prospective job matches any existing job records
 */
export function detectDuplicateJob(
  prospective: {
    title: string;
    companyId?: string;
    companyName?: string;
    applicationUrl?: string | null;
  },
  existingJobs: ExistingJobSummary[]
): DuplicateCheckResult {
  if (!existingJobs || existingJobs.length === 0) {
    return { isDuplicate: false };
  }

  const prospectiveTitleNorm = normalizeTitleForComparison(prospective.title);
  const prospectiveUrlNorm = normalizeUrlForComparison(prospective.applicationUrl);
  const prospectiveCompanyName = (prospective.companyName || "").toLowerCase().trim();

  for (const existing of existingJobs) {
    // 1. Exact Application URL Match
    if (prospectiveUrlNorm && existing.applicationUrl) {
      const existingUrlNorm = normalizeUrlForComparison(existing.applicationUrl);
      if (prospectiveUrlNorm === existingUrlNorm) {
        return {
          isDuplicate: true,
          matchType: "URL_MATCH",
          matchedJob: existing,
          message: `An active job with the identical application URL already exists: "${existing.title}" (${existing.status}).`,
        };
      }
    }

    // 2. Company + Title Match
    const existingCompId = existing.companyId || existing.company?.id;
    const existingCompName = (existing.companyName || existing.company?.name || "").toLowerCase().trim();
    const existingTitle = (existing.title || "").trim();
    const prospectiveTitle = (prospective.title || "").trim();

    const companyMatches =
      Boolean(prospective.companyId && existingCompId === prospective.companyId) ||
      Boolean(prospectiveCompanyName && existingCompName && existingCompName === prospectiveCompanyName);

    if (companyMatches) {
      // Exact title match
      if (prospectiveTitle && existingTitle && prospectiveTitle.toLowerCase() === existingTitle.toLowerCase()) {
        const displayCompName = existing.companyName || existing.company?.name || "this company";
        return {
          isDuplicate: true,
          matchType: "EXACT_TITLE_AND_COMPANY",
          matchedJob: existing,
          message: `"${existingTitle}" is already posted for ${displayCompName} (${existing.status || "ACTIVE"}).`,
        };
      }

      // Normalized title match
      const existingTitleNorm = normalizeTitleForComparison(existingTitle);
      if (prospectiveTitleNorm && existingTitleNorm && prospectiveTitleNorm === existingTitleNorm) {
        const displayCompName = existing.companyName || existing.company?.name || "this company";
        return {
          isDuplicate: true,
          matchType: "TITLE_AND_COMPANY_MATCH",
          matchedJob: existing,
          message: `A very similar opening "${existingTitle}" already exists for ${displayCompName}.`,
        };
      }
    }
  }

  return { isDuplicate: false };
}
