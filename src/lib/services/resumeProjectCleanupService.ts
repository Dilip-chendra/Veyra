/**
 * Global Résumé Project Extraction Reset & Versioning Service (Edge & Node safe)
 *
 * Enforces `RESUME_PROJECT_EXTRACTION_VERSION = 2` across all APIs, caches,
 * and persistence layers so legacy automatically extracted résumé project
 * fragments ("or", "freelancers", "members", etc.) are permanently isolated,
 * filtered out if encountered from stale replicas/caches, and idempotently
 * removed without disturbing user accounts, raw PDF/DOCX résumés, manual
 * projects, GitHub repositories, historical interviews, or scorecards.
 */

export const RESUME_PROJECT_EXTRACTION_VERSION = 2;
export const RESUME_PROJECT_EXTRACTION_PIPELINE = "evidence-grounded-v2";

export interface MinimalProjectRowLike {
  id?: string;
  name?: string | null;
  description?: string | null;
  repoUrl?: string | null;
  architectureSummary?: string | null;
  claims?: string | null;
}

/**
 * Classifies whether a `Project` row originated from the defective legacy
 * automatic résumé project extractor (`version < 2` or unversioned `proj_*` claim JSON)
 * vs manual user entry or GitHub repository analysis.
 */
export function isLegacyAutoExtractedProjectRow(row: MinimalProjectRowLike): boolean {
  if (!row) return false;
  const repoUrl = String(row.repoUrl || "").trim();
  if (repoUrl.length > 0) {
    // GitHub/repository-linked projects are preserved unconditionally
    return false;
  }

  const desc = String(row.description || "").trim();
  const arch = String(row.architectureSummary || "").trim();
  if (
    desc === "Project extracted from resume" ||
    arch === "Project extracted from resume"
  ) {
    return true;
  }

  const claimsStr = String(row.claims || "").trim();
  if (!claimsStr || claimsStr === "[]") {
    // Plain manual project entries ("[]") or empty claims are manual creations
    return false;
  }

  try {
    const parsed = JSON.parse(claimsStr);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      if (Number(parsed.extractionVersion || 0) >= RESUME_PROJECT_EXTRACTION_VERSION) {
        return false;
      }
      if (typeof parsed.id === "string" && parsed.id.startsWith("proj_")) {
        return true;
      }
      if ("missingInformation" in parsed && "rawSnippet" in parsed) {
        return true;
      }
    }
  } catch {
    if (claimsStr.includes('"id":"proj_') && !claimsStr.includes(`"extractionVersion":${RESUME_PROJECT_EXTRACTION_VERSION}`)) {
      return true;
    }
  }

  return false;
}

/**
 * Filters a list of `Project` rows to remove legacy unversioned auto-extracted
 * résumé project junk before returning API responses to any client.
 */
export function filterOutLegacyAutoExtractedProjects<T extends MinimalProjectRowLike>(
  rows: T[]
): { projects: T[]; filteredCount: number } {
  const safeRows: T[] = [];
  let filteredCount = 0;
  for (const row of rows || []) {
    if (isLegacyAutoExtractedProjectRow(row)) {
      filteredCount += 1;
      continue;
    }
    safeRows.push(row);
  }
  return { projects: safeRows, filteredCount };
}

/**
 * Sanitizes a stored `Resume.parsedData` JSON string/object on read: if its
 * `extractionVersion` is missing or `< 2`, clears legacy `projects: []` in memory
 * so outdated extraction results can never be displayed or fed into interviews.
 */
export function sanitizeResumeParsedDataForVersion(rawParsedData: string | Record<string, any> | null | undefined): {
  parsed: Record<string, any>;
  hadLegacyProjects: boolean;
} {
  let obj: Record<string, any> = {};
  if (typeof rawParsedData === "string") {
    try {
      const p = JSON.parse(rawParsedData || "{}");
      if (p && typeof p === "object") obj = p;
    } catch {
      obj = {};
    }
  } else if (rawParsedData && typeof rawParsedData === "object") {
    obj = { ...rawParsedData };
  }

  const ver = Number(obj.extractionVersion || 0);
  const existingProjects = Array.isArray(obj.projects) ? obj.projects : [];
  if (ver < RESUME_PROJECT_EXTRACTION_VERSION && existingProjects.length > 0) {
    return {
      parsed: {
        ...obj,
        projects: [],
        legacyProjectsCleared: true,
      },
      hadLegacyProjects: true,
    };
  }

  return { parsed: obj, hadLegacyProjects: false };
}

/**
 * Produces an idempotently cleaned `Resume.parsedData` payload preserving
 * rawText, experience, education, technologies, skills, claims, and metrics
 * while clearing legacy extracted projects and stamping `extractionVersion: 2`.
 */
export function cleanupLegacyProjectsInParsedData(
  rawParsedData: string,
  clearedAtIso = new Date().toISOString()
): { changed: boolean; removedProjectsCount: number; nextJson: string } {
  let obj: Record<string, any> = {};
  try {
    const p = JSON.parse(rawParsedData || "{}");
    if (p && typeof p === "object") obj = p;
  } catch {
    return { changed: false, removedProjectsCount: 0, nextJson: rawParsedData };
  }

  const ver = Number(obj.extractionVersion || 0);
  const existingProjects = Array.isArray(obj.projects) ? obj.projects : [];
  if (ver >= RESUME_PROJECT_EXTRACTION_VERSION && existingProjects.length === 0) {
    return { changed: false, removedProjectsCount: 0, nextJson: rawParsedData };
  }
  if (ver >= RESUME_PROJECT_EXTRACTION_VERSION) {
    return { changed: false, removedProjectsCount: 0, nextJson: rawParsedData };
  }
  if (existingProjects.length === 0 && ver === RESUME_PROJECT_EXTRACTION_VERSION) {
    return { changed: false, removedProjectsCount: 0, nextJson: rawParsedData };
  }

  const removedProjectsCount = existingProjects.length;
  const cleanedObj: Record<string, any> = {
    ...obj,
    projects: [],
    extractionVersion: RESUME_PROJECT_EXTRACTION_VERSION,
    extractionPipeline: RESUME_PROJECT_EXTRACTION_PIPELINE,
    legacyProjectsClearedAt: clearedAtIso,
  };

  return {
    changed: removedProjectsCount > 0 || ver < RESUME_PROJECT_EXTRACTION_VERSION,
    removedProjectsCount,
    nextJson: JSON.stringify(cleanedObj),
  };
}
